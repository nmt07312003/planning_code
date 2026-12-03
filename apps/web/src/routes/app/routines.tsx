import * as React from "react";
import { format } from "date-fns";
import { vi } from "date-fns/locale";
import {
  Repeat,
  Square,
  Trash2,
  MoreHorizontal,
  Search,
} from "lucide-react";
import {
  Button,
  Input,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui";
import {
  useTaskSeriesList,
  useStopTaskSeries,
  useDeleteTaskSeriesInstances,
} from "@/hooks/useTaskSeries";
import { getScheduleDescription } from "@/components/kanban/repeat-config-popover";
import type { TaskSeriesWithMeta } from "@open-sunsama/types";

export default function RoutinesPage() {
  const [searchQuery, setSearchQuery] = React.useState("");
  const [confirmDialogOpen, setConfirmDialogOpen] = React.useState(false);
  const [confirmAction, setConfirmAction] = React.useState<{
    type: "stop" | "delete";
    series: TaskSeriesWithMeta;
  } | null>(null);

  const { data: seriesList = [], isLoading } = useTaskSeriesList({
    isActive: true,
    titleSearch: searchQuery || undefined,
  });

  const stopSeries = useStopTaskSeries();
  const deleteSeries = useDeleteTaskSeriesInstances();

  const handleStopRepeating = (series: TaskSeriesWithMeta) => {
    setConfirmAction({ type: "stop", series });
    setConfirmDialogOpen(true);
  };

  const handleDeleteInstances = (series: TaskSeriesWithMeta) => {
    setConfirmAction({ type: "delete", series });
    setConfirmDialogOpen(true);
  };

  const handleConfirmAction = () => {
    if (!confirmAction) return;

    if (confirmAction.type === "stop") {
      stopSeries.mutate(confirmAction.series.id);
    } else if (confirmAction.type === "delete") {
      deleteSeries.mutate(confirmAction.series.id);
    }

    setConfirmDialogOpen(false);
    setConfirmAction(null);
  };

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-4xl mx-auto px-4 py-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-xl font-semibold">Thói quen</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Quản lý công việc lặp lại
            </p>
          </div>
        </div>

        {/* Search */}
        <div className="relative mb-4">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Tìm thói quen..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>

        {/* Routines List */}
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-20 rounded-lg bg-muted/50 animate-pulse"
              />
            ))}
          </div>
        ) : seriesList.length === 0 ? (
          <div className="text-center py-12">
            <Repeat className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
            <h3 className="text-lg font-medium mb-2">Chưa có thói quen nào</h3>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              Tạo công việc lặp lại bằng cách bấm chuột phải vào công việc và chọn "Lặp lại..."
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {seriesList.map((series) => (
              <RoutineRow
                key={series.id}
                series={series}
                onStop={() => handleStopRepeating(series)}
                onDelete={() => handleDeleteInstances(series)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Confirmation Dialog */}
      <Dialog open={confirmDialogOpen} onOpenChange={setConfirmDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {confirmAction?.type === "stop"
                ? "Ngừng lặp lại?"
                : "Ngừng và xóa?"}
            </DialogTitle>
            <DialogDescription>
              {confirmAction?.type === "stop"
                ? `"${confirmAction.series.title}" sẽ ngừng lặp lại. Các lần đã tạo vẫn được giữ.`
                : `"${confirmAction?.series.title}" sẽ ngừng lặp lại và mọi lần chưa xong sẽ bị xóa.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setConfirmDialogOpen(false)}
            >
              Hủy
            </Button>
            <Button
              onClick={handleConfirmAction}
              variant={
                confirmAction?.type === "delete" ? "destructive" : "default"
              }
            >
              {confirmAction?.type === "stop"
                ? "Ngừng lặp lại"
                : "Ngừng và xóa"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

interface RoutineRowProps {
  series: TaskSeriesWithMeta;
  onStop: () => void;
  onDelete: () => void;
}

function RoutineRow({ series, onStop, onDelete }: RoutineRowProps) {
  const scheduleDesc = getScheduleDescription({
    recurrenceType: series.recurrenceType,
    frequency: series.frequency,
    daysOfWeek: series.daysOfWeek ?? undefined,
    dayOfMonth: series.dayOfMonth ?? undefined,
    weekOfMonth: series.weekOfMonth ?? undefined,
    dayOfWeekMonthly: series.dayOfWeekMonthly ?? undefined,
  });

  const startDate = new Date(series.startDate);
  const startTime = series.startTime || "Bất kỳ lúc nào";

  return (
    <div className="flex items-center gap-4 p-4 rounded-lg border bg-card hover:bg-accent/5 transition-colors">
      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Repeat className="h-5 w-5" />
      </div>

      <div className="flex-1 min-w-0">
        <h3 className="font-medium truncate">{series.title}</h3>
        <p className="text-sm text-muted-foreground">
          {scheduleDesc} ·{" "}
          {startTime !== "Bất kỳ lúc nào" ? `at ${startTime}` : startTime}
        </p>
      </div>

      <div className="flex items-center gap-4 text-sm text-muted-foreground">
        <div className="text-right">
          <div>Bắt đầu</div>
          <div className="font-medium text-foreground">
            {format(startDate, "d/M/yyyy", { locale: vi })}
          </div>
        </div>

        {series.instanceCount !== undefined && (
          <div className="text-right">
            <div>Số lần</div>
            <div className="font-medium text-foreground">
              {series.instanceCount}
            </div>
          </div>
        )}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem onClick={onStop}>
              <Square className="mr-2 h-4 w-4" />
              Ngừng lặp lại
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={onDelete}
              className="text-destructive focus:text-destructive"
            >
              <Trash2 className="mr-2 h-4 w-4" />
              Ngừng và xóa
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
