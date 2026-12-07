/** Change one run only, preserving every other run and task's exact seconds. */
export function correctedSessionFields(
  session: { startedAt: Date; endedAt: Date },
  durationSeconds: number,
  taskSeconds: number
) {
  const previous = Math.max(
    0,
    Math.round((session.endedAt.getTime() - session.startedAt.getTime()) / 1000)
  );
  const totalSeconds = Math.max(0, taskSeconds - previous + durationSeconds);
  return {
    endedAt: new Date(session.startedAt.getTime() + durationSeconds * 1000),
    totalSeconds,
    actualMins: Math.ceil(totalSeconds / 60),
  };
}
