import * as React from "react";
import { format } from "date-fns";
import { Repeat, Check, Clock, X } from "lucide-react";
import type {
  RecurrenceType,
  DayOfWeek,
  CreateTaskSeriesInput,
} from "@open-sunsama/types";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Input,
  Label,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui";
import { cn } from "@/lib/utils";
import { uses24HourClock } from "@/lib/time-format";

/**
 * Convert 24h time (HH:MM) to the user's clock style for display
 */
export function formatTimeOfDay(time24: string): string {
  if (!time24) return "";
  const [hours, minutes] = time24.split(":").map(Number);
  if (hours === undefined || minutes === undefined) return "";
  if (uses24HourClock()) {
    return `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}`;
  }
  const period = hours >= 12 ? "PM" : "AM";
  const hours12 = hours % 12 || 12;
  return `${hours12}:${minutes.toString().padStart(2, "0")} ${period}`;
}

/**
 * Parse flexible time input to 24h format (HH:MM)
 * Accepts: "9am", "9:30am", "9:30 AM", "14:00", "2pm", etc.
 */
function parseTimeInput(input: string): string | null {
  if (!input) return null;
  const cleaned = input.trim().toLowerCase();

  // Try parsing 24h format first (HH:MM)
  const match24 = cleaned.match(/^(\d{1,2}):(\d{2})$/);
  if (match24) {
    const h = parseInt(match24[1]!, 10);
    const m = parseInt(match24[2]!, 10);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;
    }
  }

  // Try parsing 12h format (with or without minutes)
  const match12 = cleaned.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/);
  if (match12) {
    let h = parseInt(match12[1]!, 10);
    const m = match12[2] ? parseInt(match12[2], 10) : 0;
    const period = match12[3];

    if (h >= 1 && h <= 12 && m >= 0 && m <= 59) {
      if (period === "pm" && h !== 12) h += 12;
      if (period === "am" && h === 12) h = 0;
      return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;
    }
  }

  return null;
}

/**
 * Optional time input with AM/PM support
 */
interface TimeInputProps {
  value: string; // 24h format or empty
  onChange: (value: string) => void;
  placeholder?: string;
}

function TimeInput({
  value,
  onChange,
  placeholder = uses24HourClock() ? "e.g. 09:00, 14:30" : "vd: 9am, 14:30",
}: TimeInputProps) {
  const [inputValue, setInputValue] = React.useState(() =>
    value ? formatTimeOfDay(value) : ""
  );
  const [isEditing, setIsEditing] = React.useState(false);

  // Update input when external value changes
  React.useEffect(() => {
    if (!isEditing) {
      setInputValue(value ? formatTimeOfDay(value) : "");
    }
  }, [value, isEditing]);

  const handleBlur = () => {
    setIsEditing(false);
    if (!inputValue.trim()) {
      onChange("");
      return;
    }
    const parsed = parseTimeInput(inputValue);
    if (parsed) {
      onChange(parsed);
      setInputValue(formatTimeOfDay(parsed));
    } else {
      // Reset to previous valid value
      setInputValue(value ? formatTimeOfDay(value) : "");
    }
  };

  const handleClear = () => {
    onChange("");
    setInputValue("");
  };

  return (
    <div className="relative">
      <div className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
        <Clock className="h-4 w-4" />
      </div>
      <Input
        value={inputValue}
        onChange={(e) => {
          setIsEditing(true);
          setInputValue(e.target.value);
        }}
        onBlur={handleBlur}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            (e.target as HTMLInputElement).blur();
          }
        }}
        placeholder={placeholder}
        className="pl-9 pr-8"
      />
      {inputValue && (
        <button
          type="button"
          onClick={handleClear}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-1"
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}

/**
 * Recurrence type options with labels
 */
const RECURRENCE_TYPE_OPTIONS: { value: RecurrenceType; label: string }[] = [
  { value: "daily", label: "Hằng ngày" },
  { value: "weekdays", label: "Ngày trong tuần (T2–T6)" },
  { value: "weekly", label: "Hằng tuần" },
  { value: "monthly_date", label: "Hằng tháng vào ngày..." },
  { value: "monthly_weekday", label: "Hằng tháng vào thứ ... đầu tiên" },
  { value: "yearly", label: "Hằng năm" },
];

/**
 * Day of week options
 */
const DAY_OF_WEEK_OPTIONS: { value: DayOfWeek; label: string }[] = [
  { value: 0, label: "Chủ nhật" },
  { value: 1, label: "Thứ Hai" },
  { value: 2, label: "Thứ Ba" },
  { value: 3, label: "Thứ Tư" },
  { value: 4, label: "Thứ Năm" },
  { value: 5, label: "Thứ Sáu" },
  { value: 6, label: "Thứ Bảy" },
];

/**
 * Week frequency options
 */
const WEEK_FREQUENCY_OPTIONS = [
  { value: 1, label: "Mỗi tuần" },
  { value: 2, label: "2 tuần một lần" },
  { value: 3, label: "3 tuần một lần" },
  { value: 4, label: "4 tuần một lần" },
  { value: 6, label: "6 tuần một lần" },
];

/**
 * Month frequency options
 */
const MONTH_FREQUENCY_OPTIONS = [
  { value: 1, label: "Mỗi tháng" },
  { value: 2, label: "2 tháng một lần" },
  { value: 3, label: "3 tháng một lần" },
  { value: 6, label: "6 tháng một lần" },
];

/**
 * Week of month options for monthly_weekday
 */
const WEEK_OF_MONTH_OPTIONS = [
  { value: 1, label: "đầu tiên" },
  { value: 2, label: "thứ hai" },
  { value: 3, label: "thứ ba" },
  { value: 4, label: "thứ tư" },
  { value: 5, label: "cuối cùng" },
];

interface RepeatConfigPopoverProps {
  /**
   * Task title for display
   */
  title: string;
  /**
   * Optional initial configuration
   */
  initialConfig?: Partial<CreateTaskSeriesInput>;
  /**
   * Called when user saves the configuration
   */
  onSave: (config: CreateTaskSeriesInput) => void;
  /**
   * Optional trigger element (defaults to a button with repeat icon)
   */
  trigger?: React.ReactNode;
  /**
   * Whether the popover is open (controlled)
   */
  open?: boolean;
  /**
   * Called when open state changes
   */
  onOpenChange?: (open: boolean) => void;
}

export function RepeatConfigPopover({
  title,
  initialConfig,
  onSave,
  trigger,
  open,
  onOpenChange,
}: RepeatConfigPopoverProps) {
  // Form state
  const [recurrenceType, setRecurrenceType] = React.useState<RecurrenceType>(
    initialConfig?.recurrenceType ?? "weekly"
  );
  const [daysOfWeek, setDaysOfWeek] = React.useState<DayOfWeek[]>(
    initialConfig?.daysOfWeek ?? [new Date().getDay() as DayOfWeek]
  );
  const [frequency, setFrequency] = React.useState(
    initialConfig?.frequency ?? 1
  );
  const [startTime, setStartTime] = React.useState(
    initialConfig?.startTime ?? ""
  );
  const [dayOfMonth, setDayOfMonth] = React.useState(
    initialConfig?.dayOfMonth ?? new Date().getDate()
  );
  const [weekOfMonth, setWeekOfMonth] = React.useState(
    initialConfig?.weekOfMonth ?? 1
  );
  const [dayOfWeekMonthly, setDayOfWeekMonthly] = React.useState<DayOfWeek>(
    initialConfig?.dayOfWeekMonthly ?? (new Date().getDay() as DayOfWeek)
  );

  const handleDayToggle = (day: DayOfWeek) => {
    setDaysOfWeek((prev) => {
      if (prev.includes(day)) {
        // Don't allow removing the last day
        if (prev.length === 1) return prev;
        return prev.filter((d) => d !== day);
      }
      return [...prev, day].sort((a, b) => a - b);
    });
  };

  const handleSave = () => {
    const config: CreateTaskSeriesInput = {
      title,
      recurrenceType,
      frequency,
      startDate: format(new Date(), "yyyy-MM-dd"),
    };

    // Only include startTime if it's set
    if (startTime) {
      config.startTime = startTime;
    }

    // Add type-specific fields
    if (recurrenceType === "weekly") {
      config.daysOfWeek = daysOfWeek;
    } else if (recurrenceType === "monthly_date") {
      config.dayOfMonth = dayOfMonth;
    } else if (recurrenceType === "monthly_weekday") {
      config.weekOfMonth = weekOfMonth as 1 | 2 | 3 | 4 | 5;
      config.dayOfWeekMonthly = dayOfWeekMonthly;
    }

    onSave(config);
    onOpenChange?.(false);
  };

  // Get frequency options based on recurrence type
  const frequencyOptions =
    recurrenceType === "weekly"
      ? WEEK_FREQUENCY_OPTIONS
      : recurrenceType?.startsWith("monthly")
        ? MONTH_FREQUENCY_OPTIONS
        : WEEK_FREQUENCY_OPTIONS;

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        {trigger ?? (
          <Button variant="ghost" size="sm" className="gap-2">
            <Repeat className="h-4 w-4" />
            Lặp lại
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent className="w-80 p-4" align="start">
        <div className="space-y-4">
          {/* Recurrence Type */}
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground uppercase tracking-wider">
              Lặp lại
            </Label>
            <Select
              value={recurrenceType}
              onValueChange={(v) => setRecurrenceType(v as RecurrenceType)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {RECURRENCE_TYPE_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Weekly: Day Selection */}
          {recurrenceType === "weekly" && (
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground uppercase tracking-wider">
                Vào
              </Label>
              <div className="space-y-1">
                {DAY_OF_WEEK_OPTIONS.map((day) => (
                  <button
                    key={day.value}
                    type="button"
                    onClick={() => handleDayToggle(day.value)}
                    className={cn(
                      "flex w-full items-center justify-between rounded-md px-3 py-2 text-sm",
                      "hover:bg-accent transition-colors",
                      daysOfWeek.includes(day.value) && "bg-accent"
                    )}
                  >
                    <span>{day.label}</span>
                    {daysOfWeek.includes(day.value) && (
                      <Check className="h-4 w-4 text-primary" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Monthly by Date */}
          {recurrenceType === "monthly_date" && (
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground uppercase tracking-wider">
                Vào ngày
              </Label>
              <Input
                type="number"
                min={1}
                max={31}
                value={dayOfMonth}
                onChange={(e) => setDayOfMonth(parseInt(e.target.value) || 1)}
              />
            </div>
          )}

          {/* Monthly by Weekday */}
          {recurrenceType === "monthly_weekday" && (
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground uppercase tracking-wider">
                Vào
              </Label>
              <div className="flex gap-2">
                <Select
                  value={String(weekOfMonth)}
                  onValueChange={(v) =>
                    setWeekOfMonth(parseInt(v) as 1 | 2 | 3 | 4 | 5)
                  }
                >
                  <SelectTrigger className="w-28">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {WEEK_OF_MONTH_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={String(opt.value)}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={String(dayOfWeekMonthly)}
                  onValueChange={(v) =>
                    setDayOfWeekMonthly(parseInt(v) as DayOfWeek)
                  }
                >
                  <SelectTrigger className="flex-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DAY_OF_WEEK_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={String(opt.value)}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          {/* Frequency (only for weekly/monthly) */}
          {(recurrenceType === "weekly" ||
            recurrenceType?.startsWith("monthly")) && (
            <div className="space-y-2">
              <Select
                value={String(frequency)}
                onValueChange={(v) => setFrequency(parseInt(v))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {frequencyOptions.map((opt) => (
                    <SelectItem key={opt.value} value={String(opt.value)}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Start Time (optional) */}
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground uppercase tracking-wider">
              At roughly (optional)
            </Label>
            <TimeInput value={startTime} onChange={setStartTime} />
          </div>

          {/* Save Button */}
          <Button onClick={handleSave} className="w-full">
            Lưu
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/**
 * Shared form content for repeat configuration
 */
interface RepeatConfigFormProps {
  title: string;
  initialConfig?: Partial<CreateTaskSeriesInput>;
  onSave: (config: CreateTaskSeriesInput) => void;
  onCancel?: () => void;
}

function RepeatConfigForm({
  title,
  initialConfig,
  onSave,
  onCancel,
}: RepeatConfigFormProps) {
  // Form state
  const [recurrenceType, setRecurrenceType] = React.useState<RecurrenceType>(
    initialConfig?.recurrenceType ?? "weekly"
  );
  const [daysOfWeek, setDaysOfWeek] = React.useState<DayOfWeek[]>(
    initialConfig?.daysOfWeek ?? [new Date().getDay() as DayOfWeek]
  );
  const [frequency, setFrequency] = React.useState(
    initialConfig?.frequency ?? 1
  );
  const [startTime, setStartTime] = React.useState(
    initialConfig?.startTime ?? ""
  );
  const [dayOfMonth, setDayOfMonth] = React.useState(
    initialConfig?.dayOfMonth ?? new Date().getDate()
  );
  const [weekOfMonth, setWeekOfMonth] = React.useState(
    initialConfig?.weekOfMonth ?? 1
  );
  const [dayOfWeekMonthly, setDayOfWeekMonthly] = React.useState<DayOfWeek>(
    initialConfig?.dayOfWeekMonthly ?? (new Date().getDay() as DayOfWeek)
  );

  const handleDayToggle = (day: DayOfWeek) => {
    setDaysOfWeek((prev) => {
      if (prev.includes(day)) {
        if (prev.length === 1) return prev;
        return prev.filter((d) => d !== day);
      }
      return [...prev, day].sort((a, b) => a - b);
    });
  };

  const handleSave = () => {
    const config: CreateTaskSeriesInput = {
      title,
      recurrenceType,
      frequency,
      startDate: format(new Date(), "yyyy-MM-dd"),
    };

    // Only include startTime if it's set
    if (startTime) {
      config.startTime = startTime;
    }

    if (recurrenceType === "weekly") {
      config.daysOfWeek = daysOfWeek;
    } else if (recurrenceType === "monthly_date") {
      config.dayOfMonth = dayOfMonth;
    } else if (recurrenceType === "monthly_weekday") {
      config.weekOfMonth = weekOfMonth as 1 | 2 | 3 | 4 | 5;
      config.dayOfWeekMonthly = dayOfWeekMonthly;
    }

    onSave(config);
  };

  const frequencyOptions =
    recurrenceType === "weekly"
      ? WEEK_FREQUENCY_OPTIONS
      : recurrenceType?.startsWith("monthly")
        ? MONTH_FREQUENCY_OPTIONS
        : WEEK_FREQUENCY_OPTIONS;

  return (
    <div className="space-y-4">
      {/* Recurrence Type */}
      <div className="space-y-2">
        <Label className="text-xs text-muted-foreground uppercase tracking-wider">
          Lặp lại
        </Label>
        <Select
          value={recurrenceType}
          onValueChange={(v) => setRecurrenceType(v as RecurrenceType)}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {RECURRENCE_TYPE_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Weekly: Day Selection */}
      {recurrenceType === "weekly" && (
        <div className="space-y-2">
          <Label className="text-xs text-muted-foreground uppercase tracking-wider">
            Vào
          </Label>
          <div className="space-y-1">
            {DAY_OF_WEEK_OPTIONS.map((day) => (
              <button
                key={day.value}
                type="button"
                onClick={() => handleDayToggle(day.value)}
                className={cn(
                  "flex w-full items-center justify-between rounded-md px-3 py-2 text-sm",
                  "hover:bg-accent transition-colors",
                  daysOfWeek.includes(day.value) && "bg-accent"
                )}
              >
                <span>{day.label}</span>
                {daysOfWeek.includes(day.value) && (
                  <Check className="h-4 w-4 text-primary" />
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Monthly by Date */}
      {recurrenceType === "monthly_date" && (
        <div className="space-y-2">
          <Label className="text-xs text-muted-foreground uppercase tracking-wider">
            Vào ngày
          </Label>
          <Input
            type="number"
            min={1}
            max={31}
            value={dayOfMonth}
            onChange={(e) => setDayOfMonth(parseInt(e.target.value) || 1)}
          />
        </div>
      )}

      {/* Monthly by Weekday */}
      {recurrenceType === "monthly_weekday" && (
        <div className="space-y-2">
          <Label className="text-xs text-muted-foreground uppercase tracking-wider">
            Vào
          </Label>
          <div className="flex gap-2">
            <Select
              value={String(weekOfMonth)}
              onValueChange={(v) =>
                setWeekOfMonth(parseInt(v) as 1 | 2 | 3 | 4 | 5)
              }
            >
              <SelectTrigger className="w-28">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {WEEK_OF_MONTH_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={String(opt.value)}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={String(dayOfWeekMonthly)}
              onValueChange={(v) =>
                setDayOfWeekMonthly(parseInt(v) as DayOfWeek)
              }
            >
              <SelectTrigger className="flex-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DAY_OF_WEEK_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={String(opt.value)}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      )}

      {/* Frequency (only for weekly/monthly) */}
      {(recurrenceType === "weekly" ||
        recurrenceType?.startsWith("monthly")) && (
        <div className="space-y-2">
          <Select
            value={String(frequency)}
            onValueChange={(v) => setFrequency(parseInt(v))}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {frequencyOptions.map((opt) => (
                <SelectItem key={opt.value} value={String(opt.value)}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {/* Start Time (optional) */}
      <div className="space-y-2">
        <Label className="text-xs text-muted-foreground uppercase tracking-wider">
          At roughly (optional)
        </Label>
        <TimeInput value={startTime} onChange={setStartTime} />
      </div>

      {/* Buttons */}
      <div className="flex gap-2">
        {onCancel && (
          <Button variant="outline" onClick={onCancel} className="flex-1">
            Hủy
          </Button>
        )}
        <Button onClick={handleSave} className={onCancel ? "flex-1" : "w-full"}>
          Lưu
        </Button>
      </div>
    </div>
  );
}

/**
 * Dialog version of repeat config - use this in context menus
 */
interface RepeatConfigDialogProps {
  title: string;
  initialConfig?: Partial<CreateTaskSeriesInput>;
  onSave: (config: CreateTaskSeriesInput) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function RepeatConfigDialog({
  title,
  initialConfig,
  onSave,
  open,
  onOpenChange,
}: RepeatConfigDialogProps) {
  const handleSave = (config: CreateTaskSeriesInput) => {
    onSave(config);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Repeat className="h-5 w-5" />
            Thiết lập lặp lại
          </DialogTitle>
        </DialogHeader>
        <RepeatConfigForm
          title={title}
          initialConfig={initialConfig}
          onSave={handleSave}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

/**
 * Format days of week for display
 */
export function formatDaysOfWeek(days: DayOfWeek[]): string {
  if (!days || days.length === 0) return "";
  if (days.length === 7) return "Mỗi ngày";
  if (
    days.length === 5 &&
    [1, 2, 3, 4, 5].every((d) => days.includes(d as DayOfWeek))
  ) {
    return "Ngày trong tuần (T2–T6)";
  }
  const dayNames = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
  return days.map((d) => dayNames[d]).join(", ");
}

/**
 * Get a human-readable schedule description
 */
export function getScheduleDescription(config: {
  recurrenceType: RecurrenceType;
  frequency: number;
  daysOfWeek?: DayOfWeek[];
  dayOfMonth?: number;
  weekOfMonth?: number;
  dayOfWeekMonthly?: DayOfWeek;
}): string {
  const {
    recurrenceType,
    frequency,
    daysOfWeek,
    dayOfMonth,
    weekOfMonth,
    dayOfWeekMonthly,
  } = config;
  const weekNames = ["", "đầu tiên", "thứ hai", "thứ ba", "thứ tư", "cuối cùng"];
  const dayNames = [
    "Chủ nhật",
    "Thứ Hai",
    "Thứ Ba",
    "Thứ Tư",
    "Thứ Năm",
    "Thứ Sáu",
    "Thứ Bảy",
  ];

  let desc = "";
  const every = (unit: string) =>
    frequency === 1 ? `mỗi ${unit}` : `${frequency} ${unit} một lần`;

  switch (recurrenceType) {
    case "daily":
      desc = every("ngày");
      break;
    case "weekdays":
      desc = "mỗi ngày trong tuần (T2–T6)";
      break;
    case "weekly":
      if (daysOfWeek && daysOfWeek.length > 0) {
        const days = formatDaysOfWeek(daysOfWeek);
        desc = `${every("tuần")}, vào ${days}`;
      } else {
        desc = every("tuần");
      }
      break;
    case "monthly_date": {
      desc = `${every("tháng")}, vào ngày ${dayOfMonth}`;
      break;
    }
    case "monthly_weekday":
      if (weekOfMonth && dayOfWeekMonthly !== undefined) {
        desc = `${every("tháng")}, vào ${dayNames[dayOfWeekMonthly]} ${weekNames[weekOfMonth]}`;
      }
      break;
    case "yearly":
      desc = every("năm");
      break;
  }

  return desc.charAt(0).toUpperCase() + desc.slice(1);
}
