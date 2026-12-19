import { PlanningStreakCard } from "@/components/dashboard/planning-streak-card";
import { StreakGroupManager } from "@/components/streaks/streak-group-manager";

export default function StreaksPage() {
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
        <h1 className="text-xl font-semibold tracking-tight">
          Giữ lửa mỗi ngày 🔥
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Choose an activity or group to track. To extend your streak, complete the required tasks on their scheduled day. Opening the app alone doesn’t count.
        </p>
        <StreakGroupManager />
        <PlanningStreakCard />
      </div>
    </div>
  );
}
