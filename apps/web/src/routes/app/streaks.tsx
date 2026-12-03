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
          Chọn hoạt động hoặc nhóm việc muốn duy trì. Hoàn thành đủ việc đã lên
          kế hoạch trong đúng ngày mới được nối chuỗi; chỉ mở ứng dụng sẽ không
          được tính.
        </p>
        <StreakGroupManager />
        <PlanningStreakCard />
      </div>
    </div>
  );
}
