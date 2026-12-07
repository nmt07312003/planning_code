/**
 * Work sessions routes for Open Sunsama API
 * When tasks were actually worked on, from their timers, for the calendar.
 */
import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import {
  getDb,
  eq,
  and,
  lt,
  gt,
  isNotNull,
  ne,
  tasks,
  users,
  workSessions,
} from "@open-sunsama/database";
import { withTimerTransition } from "../lib/timer-service.js";
import { timerSeconds } from "../lib/timer.js";
import { correctedSessionFields } from "../lib/session-correction.js";
import {
  NotFoundError,
  ValidationError,
  uuidSchema,
} from "@open-sunsama/utils";
import { dateSchema } from "@open-sunsama/utils";
import { auth, requireScopes, type AuthVariables } from "../middleware/auth.js";
import { localDayWindow } from "../lib/calendar-day-window.js";

const workSessionsRouter = new Hono<{ Variables: AuthVariables }>();
workSessionsRouter.use("*", auth);

const rangeQuerySchema = z
  .object({
    // ISO instants, or one YYYY-MM-DD day in the user's timezone.
    from: z.iso.datetime({ offset: true }).optional(),
    to: z.iso.datetime({ offset: true }).optional(),
    date: dateSchema.optional(),
    taskId: uuidSchema.optional(),
  })
  .refine(
    (q) =>
      q.date
        ? !q.from && !q.to
        : (!!q.from && !!q.to) || (!!q.taskId && !q.from && !q.to),
    {
      error: "Pass either date, or both from and to",
    }
  );

/**
 * GET /work-sessions?from=&to= or ?date=
 * Sessions that overlap the range, plus any timer running now (ending now).
 */
workSessionsRouter.get(
  "/",
  requireScopes("tasks:read"),
  zValidator("query", rangeQuerySchema),
  async (c) => {
    const userId = c.get("userId");
    const query = c.req.valid("query");
    const db = getDb();

    const [user] = await db
      .select({ timezone: users.timezone })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    const day = query.date
      ? localDayWindow(query.date, query.date, user?.timezone || "UTC")
      : null;
    const from = day
      ? day.start
      : new Date(query.from ?? "1970-01-01T00:00:00Z");
    const to = day ? day.end : new Date(query.to ?? Date.now());
    if (from >= to) throw new ValidationError("Khoảng thời gian không hợp lệ.");

    const finished = await db
      .select({
        id: workSessions.id,
        taskId: workSessions.taskId,
        taskTitle: tasks.title,
        startedAt: workSessions.startedAt,
        endedAt: workSessions.endedAt,
      })
      .from(workSessions)
      .innerJoin(tasks, eq(workSessions.taskId, tasks.id))
      .where(
        and(
          eq(workSessions.userId, userId),
          ...(query.taskId ? [eq(workSessions.taskId, query.taskId)] : []),
          lt(workSessions.startedAt, to),
          gt(workSessions.endedAt, from)
        )
      );

    const now = new Date();
    const running = await db
      .select({
        taskId: tasks.id,
        taskTitle: tasks.title,
        startedAt: tasks.timerStartedAt,
      })
      .from(tasks)
      .where(
        and(
          eq(tasks.userId, userId),
          ...(query.taskId ? [eq(tasks.id, query.taskId)] : []),
          isNotNull(tasks.timerStartedAt),
          lt(tasks.timerStartedAt, to)
        )
      );

    // A running timer covers startedAt → now, so it only shows when the
    // range starts before now.
    const runningSessions =
      now > from
        ? running.map((r) => ({
            id: `running:${r.taskId}`,
            taskId: r.taskId,
            taskTitle: r.taskTitle,
            startedAt: r.startedAt!,
            endedAt: now,
            isRunning: true,
          }))
        : [];

    const sessions = [
      ...finished.map((s) => ({ ...s, isRunning: false })),
      ...runningSessions,
    ];

    return c.json({
      success: true,
      data: sessions,
      meta: { timezone: day?.timezone ?? user?.timezone ?? "UTC" },
    });
  }
);

/** Correct one saved run; keep the task total and all reports in sync. */
workSessionsRouter.patch(
  "/:id",
  requireScopes("tasks:write"),
  zValidator("param", z.object({ id: uuidSchema })),
  zValidator(
    "json",
    z.object({
      durationSeconds: z.number().int().min(0).max(86400),
      taskId: uuidSchema.optional(),
    })
  ),
  async (c) => {
    const userId = c.get("userId");
    const { id } = c.req.valid("param");
    const { durationSeconds, taskId: destinationId } = c.req.valid("json");
    return withTimerTransition(getDb(), userId, async (db, emit) => {
      const [session] = await db
        .select()
        .from(workSessions)
        .where(and(eq(workSessions.id, id), eq(workSessions.userId, userId)))
        .limit(1);
      if (!session) throw new NotFoundError("Work session", id);
      const [task] = await db
        .select()
        .from(tasks)
        .where(and(eq(tasks.id, session.taskId), eq(tasks.userId, userId)))
        .limit(1);
      if (!task) throw new NotFoundError("Task", session.taskId);
      if (task.timerStartedAt)
        throw new ValidationError(
          "Hãy tạm dừng việc này trước khi sửa thời gian."
        );
      const moving = !!destinationId && destinationId !== task.id;
      let destination = task;
      if (moving) {
        const [found] = await db
          .select()
          .from(tasks)
          .where(and(eq(tasks.id, destinationId!), eq(tasks.userId, userId)))
          .limit(1);
        if (!found) throw new NotFoundError("Task", destinationId!);
        if (found.timerStartedAt)
          throw new ValidationError(
            "Hãy tạm dừng ca nhận trước khi chuyển phiên."
          );
        destination = found;
      }
      const fields = correctedSessionFields(
        session,
        durationSeconds,
        timerSeconds(task)
      );
      // Extending a run must not invent work in the future or overlap another run.
      if (fields.endedAt > new Date())
        throw new ValidationError("Thời gian kết thúc không thể ở tương lai.");
      if (fields.endedAt > session.endedAt) {
        const [overlap] = await db
          .select({ id: workSessions.id })
          .from(workSessions)
          .where(
            and(
              eq(workSessions.userId, userId),
              ne(workSessions.id, id),
              lt(workSessions.startedAt, fields.endedAt),
              gt(workSessions.endedAt, session.endedAt)
            )
          )
          .limit(1);
        const [running] = await db
          .select({ id: tasks.id })
          .from(tasks)
          .where(
            and(
              eq(tasks.userId, userId),
              isNotNull(tasks.timerStartedAt),
              lt(tasks.timerStartedAt, fields.endedAt)
            )
          )
          .limit(1);
        if (overlap || running)
          throw new ValidationError(
            "Khoảng thời gian này trùng một phiên tập trung khác."
          );
      }
      await db
        .update(workSessions)
        .set({
          endedAt: fields.endedAt,
          ...(moving ? { taskId: destination.id } : {}),
        })
        .where(and(eq(workSessions.id, id), eq(workSessions.userId, userId)));
      const sourceSeconds = moving
        ? correctedSessionFields(session, 0, timerSeconds(task)).totalSeconds
        : fields.totalSeconds;
      const [updatedTask] = await db
        .update(tasks)
        .set({
          actualMins: Math.ceil(sourceSeconds / 60),
          timerAccumulatedSeconds: sourceSeconds,
          updatedAt: new Date(),
        })
        .where(and(eq(tasks.id, task.id), eq(tasks.userId, userId)))
        .returning();
      let movedTask;
      if (moving) {
        const seconds = timerSeconds(destination) + durationSeconds;
        [movedTask] = await db
          .update(tasks)
          .set({
            actualMins: Math.ceil(seconds / 60),
            timerAccumulatedSeconds: seconds,
            updatedAt: new Date(),
          })
          .where(and(eq(tasks.id, destination.id), eq(tasks.userId, userId)))
          .returning();
        emit(userId, "task:updated", {
          taskId: destination.id,
          scheduledDate: destination.scheduledDate,
        });
      }
      emit(userId, "task:updated", {
        taskId: task.id,
        scheduledDate: task.scheduledDate,
      });
      emit(userId, "timer:stopped", {
        taskId: task.id,
        actualMins: updatedTask!.actualMins,
      });
      return c.json({ success: true, data: { task: updatedTask, movedTask } });
    });
  }
);

export { workSessionsRouter };
