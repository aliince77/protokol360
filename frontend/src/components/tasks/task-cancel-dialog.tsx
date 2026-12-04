"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface TaskCancelDialogProps {
  taskTitle: string | null;
  errorMessage: string;
  isCancelling: boolean;
  isOpen: boolean;
  onConfirm: () => Promise<void>;
  onOpenChange: (open: boolean) => void;
}

export function TaskCancelDialog({
  taskTitle,
  errorMessage,
  isCancelling,
  isOpen,
  onConfirm,
  onOpenChange,
}: TaskCancelDialogProps) {
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => !isCancelling && onOpenChange(open)}
    >
      <DialogContent className="sm:max-w-md" showCloseButton={!isCancelling}>
        <DialogHeader>
          <DialogTitle>Görevi iptal et</DialogTitle>
          <DialogDescription>
            {taskTitle
              ? `“${taskTitle}” iptal edildi olarak işaretlenecek. Kayıt geçmişte korunur.`
              : "Görev iptal edildi olarak işaretlenecek. Kayıt geçmişte korunur."}
          </DialogDescription>
        </DialogHeader>

        {errorMessage && (
          <p className="text-sm text-red-700" role="alert">
            {errorMessage}
          </p>
        )}

        <DialogFooter>
          <Button
            disabled={isCancelling}
            onClick={() => onOpenChange(false)}
            type="button"
            variant="outline"
          >
            Vazgeç
          </Button>
          <Button
            disabled={isCancelling}
            onClick={() => void onConfirm()}
            type="button"
            variant="destructive"
          >
            {isCancelling ? "İptal ediliyor..." : "Görevi iptal et"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
