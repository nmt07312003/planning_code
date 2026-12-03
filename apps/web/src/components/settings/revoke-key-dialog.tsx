import { AlertTriangle, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Button,
} from "@/components/ui";
import type { ApiKey } from "@open-sunsama/types";

interface RevokeKeyDialogProps {
  apiKey: ApiKey | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  isLoading?: boolean;
}

/**
 * Confirmation dialog for revoking an API key
 * Emphasizes the permanent nature of the action
 */
export function RevokeKeyDialog({
  apiKey,
  open,
  onOpenChange,
  onConfirm,
  isLoading = false,
}: RevokeKeyDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-destructive/10">
              <AlertTriangle className="h-5 w-5 text-destructive" />
            </div>
            <div>
              <DialogTitle>Thu hồi khóa API</DialogTitle>
              <DialogDescription>
                Không thể hoàn tác
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <p className="text-sm text-muted-foreground">
            Bạn chắc chắn muốn thu hồi khóa API này? Mọi ứng dụng đang dùng khóa sẽ mất quyền truy cập ngay.
          </p>

          {apiKey && (
            <div className="rounded-lg border bg-muted/50 p-3">
              <p className="font-medium">{apiKey.name}</p>
              <code className="text-xs text-muted-foreground">
                {apiKey.keyPrefix}...
              </code>
            </div>
          )}

          <div className="rounded-lg border border-destructive/20 bg-destructive/5 p-3">
            <p className="text-sm font-medium text-destructive">
              Cảnh báo: thao tác này là vĩnh viễn
            </p>
            <p className="text-xs text-destructive/80">
              Khóa đã thu hồi không thể kích hoạt lại. Bạn sẽ phải tạo khóa mới và cập nhật mọi ứng dụng đang dùng khóa này.
            </p>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isLoading}
          >
            Hủy
          </Button>
          <Button
            variant="destructive"
            onClick={onConfirm}
            disabled={isLoading}
          >
            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Thu hồi khóa
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
