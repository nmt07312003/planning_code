import { format, formatDistanceToNow } from "date-fns";
import { vi } from "date-fns/locale";
import { Key, MoreVertical, Trash2 } from "lucide-react";
import {
  Card,
  CardContent,
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui";
import { cn } from "@/lib/utils";
import type { ApiKey } from "@open-sunsama/types";

interface ApiKeyCardProps {
  apiKey: ApiKey;
  onRevoke: (apiKey: ApiKey) => void;
}

/**
 * Display card for a single API key
 * Shows key name, masked prefix, dates, and status
 */
export function ApiKeyCard({ apiKey, onRevoke }: ApiKeyCardProps) {
  const isExpired = apiKey.expiresAt && new Date(apiKey.expiresAt) < new Date();
  const isActive = !isExpired;

  const formatLastUsed = (date: Date | null) => {
    if (!date) return "Chưa dùng";
    return `Dùng lần cuối ${formatDistanceToNow(new Date(date), { addSuffix: true, locale: vi })}`;
  };

  const formatCreatedDate = (date: Date) => {
    return format(new Date(date), "d/M/yyyy", { locale: vi });
  };

  return (
    <Card className={cn(!isActive && "opacity-60")}>
      <CardContent className="flex items-start justify-between gap-2 p-3 sm:p-4">
        <div className="flex min-w-0 items-start gap-3 sm:items-center sm:gap-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted sm:h-10 sm:w-10">
            <Key className="h-5 w-5 text-muted-foreground" />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-medium">{apiKey.name}</span>
              {isActive ? (
                <Badge variant="success">Đang hoạt động</Badge>
              ) : (
                <Badge variant="warning">Đã hết hạn</Badge>
              )}
            </div>
            {/* Stack the prefix above the dates so they don't cram onto one
                row on narrow screens. */}
            <div className="space-y-0.5 text-xs text-muted-foreground">
              <code className="inline-block rounded bg-muted px-1.5 py-0.5 font-mono">
                {apiKey.keyPrefix}...
              </code>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span>Tạo ngày {formatCreatedDate(apiKey.createdAt)}</span>
                <span className="text-muted-foreground/40">·</span>
                <span>{formatLastUsed(apiKey.lastUsedAt)}</span>
              </div>
            </div>
            {apiKey.scopes.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-1">
                {apiKey.scopes.map((scope) => (
                  <Badge key={scope} variant="outline" className="text-xs">
                    {scope}
                  </Badge>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {isActive && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon">
                  <MoreVertical className="h-4 w-4" />
                  <span className="sr-only">Thêm tùy chọn</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onClick={() => onRevoke(apiKey)}
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Thu hồi khóa
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
