import {
  ArrowLeft,
  CircleHelp,
  ArrowUpRight,
  House,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useState } from "react";
import {
  Link,
  useCanGoBack,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

const screens = {
  "/app/dashboard": {
    title: "Tổng quan",
    description: "Lên kế hoạch và xếp giờ cho tuần của bạn",
  },
  "/app/calendar": {
    title: "Lịch chi tiết",
    description: "Xem theo ngày, kéo giờ và điều chỉnh thời lượng",
  },
  "/app/board": {
    title: "Bảng công việc",
    description: "Tick hoàn thành, sửa chi tiết và chia việc con",
  },
  "/app/tasks": {
    title: "Danh sách công việc",
    description: "Tìm, lọc và xem tất cả công việc",
  },
  "/app/activities": {
    title: "Thư viện việc",
    description: "Tạo mẫu để thêm vào nhiều ngày",
  },
  "/app/focus": {
    title: "Tập trung",
    description: "Chọn việc theo ngày và xem lịch sử tập trung",
  },
  "/app/analytics": {
    title: "Thống kê",
    description: "Nhìn lại tiến độ và thời gian của bạn",
  },
  "/app/review": {
    title: "Nhìn lại & giải trình",
    description: "Ghi lý do cho những cam kết bị bỏ lỡ",
  },
  "/app/streaks": {
    title: "Giữ chuỗi",
    description: "Theo dõi những điều bạn muốn duy trì",
  },
  "/app/nbteaa": {
    title: "Dành cho nbteaa",
    description: "Kế hoạch riêng và khu vườn của bạn",
  },
  "/app/ideas": {
    title: "Lộ trình",
    description: "Chia mục tiêu lớn thành những bước nhỏ",
  },
  "/app/more": {
    title: "Thêm",
    description: "Các góc khác trong không gian của bạn",
  },
} as const;
const steps = [
  {
    to: "/app/activities",
    title: "1. Tạo mẫu trong Thư viện việc",
    text: "Lưu việc hay làm như học tiếng Anh, rồi chọn những ngày muốn thêm.",
  },
  {
    to: "/app/dashboard",
    title: "2. Xếp kế hoạch ở Tổng quan",
    text: "Chọn việc cho ngày, kéo vào giờ trống. Nút thùng rác dùng để xóa việc đã xếp.",
  },
  {
    to: "/app/board",
    title: "3. Làm và tick ở Bảng công việc",
    text: "Một tuần hiển thị từ Thứ Hai đến Chủ Nhật; dùng mũi tên để đổi tuần. Chọn Một ngày để tập trung vào ngày đã chọn. Mở việc để ghi chú, chia việc con hoặc bắt đầu tập trung.",
  },
  {
    to: "/app/calendar",
    title: "Cần xem kỹ giờ? Mở Lịch chi tiết",
    text: "Đây là cùng dữ liệu với Tổng quan và Bảng công việc. Sửa ở đâu cũng được cập nhật.",
  },
  {
    to: "/app/ideas",
    title: "Theo dõi từng bước trong Lộ trình",
    text: "Bấm vòng tròn cạnh tên để hoàn thành. Tên được gạch, ghi chú vẫn giữ; bấm lại để mở lại bước đó.",
  },
  {
    to: "/app/streaks",
    title: "Giữ chuỗi cho một nhóm thói quen",
    text: "Gộp Reading, Listening vào Học tiếng Anh hoặc nhiều bài tập vào Tập gym. Hoàn thành đủ mục tiêu trong đúng ngày mới tính chuỗi; mở app không tự cộng.",
  },
  {
    to: "/app/analytics",
    title: "Tự check hành trình 30 ngày",
    text: "Ở cuối Thống kê, bấm Bắt đầu hành trình rồi tự check từng ngày. Độc lập với công việc và Giữ chuỗi; bấm lại một ô để bỏ check.",
  },
] as const;

export function PlannerNavigation() {
  const [helpOpen, setHelpOpen] = useState(false);
  const path = useRouterState({ select: (state) => state.location.pathname });
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const screen = screens[path as keyof typeof screens];
  if (!screen) return null;
  return (
    <div className="flex min-h-11 shrink-0 items-center gap-3 border-b border-border/50 bg-canvas px-3 py-1.5 text-xs lg:mr-1.5 lg:mt-1.5 lg:rounded-t-lg">
      <button
        type="button"
        onClick={() =>
          canGoBack
            ? router.history.back()
            : void router.navigate({ to: "/app/dashboard" })
        }
        className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
        title="Quay lại màn hình vừa xem"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Quay lại
      </button>
      <div className="min-w-0 border-l border-border pl-3">
        <p className="truncate font-semibold">{screen.title}</p>
        <p className="hidden truncate text-muted-foreground sm:block">
          {screen.description}
        </p>
      </div>
      <a
        href="/finance/"
        aria-label="Chuyển sang Thu chi"
        title="Chuyển sang Thu chi"
        className="ml-auto inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-lg bg-primary/10 px-2.5 font-medium text-primary hover:bg-primary/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
      >
        <Wallet className="h-4 w-4" />
        <span className="hidden sm:inline">Chuyển sang Thu chi</span>
      </a>
      <a
        href="/investment/"
        aria-label="Chuyển sang Đầu tư"
        title="Chuyển sang Đầu tư"
        className="inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-lg bg-primary/10 px-2.5 font-medium text-primary hover:bg-primary/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
      >
        <TrendingUp className="h-4 w-4" />
        <span className="hidden sm:inline">Đầu tư</span>
      </a>
      <Link
        to="/"
        aria-label="Trang chọn chức năng"
        title="Chọn Lịch, Thu chi hoặc Đầu tư"
        className="inline-flex min-h-8 shrink-0 items-center justify-center rounded-lg px-2 text-muted-foreground hover:bg-accent hover:text-foreground"
      >
        <House className="h-4 w-4" />
      </Link>
      <Popover open={helpOpen} onOpenChange={setHelpOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-lg bg-primary/5 px-2.5 font-medium text-primary hover:bg-primary/10"
          >
            <CircleHelp className="h-3.5 w-3.5" /> Cách dùng
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          className="max-h-[80dvh] w-[min(360px,calc(100vw-24px))] overflow-y-auto rounded-2xl p-4"
        >
          <p className="mb-3 text-sm font-semibold">
            Một ngày nhẹ nhàng hơn 🌱
          </p>
          <div className="space-y-1">
            {steps.map((step) => (
              <Link
                key={step.to}
                to={step.to}
                search={path === step.to ? true : undefined}
                replace={path === step.to}
                onClick={() => setHelpOpen(false)}
                className="block rounded-xl p-2.5 transition-colors hover:bg-primary/5"
              >
                <span className="flex items-center justify-between gap-2 text-xs font-semibold">
                  {step.title}
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-primary" />
                </span>
                <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                  {step.text}
                </span>
              </Link>
            ))}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
