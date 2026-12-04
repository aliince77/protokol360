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

interface MeetingCancelDialogProps {
  meetingTitle: string | null;
  errorMessage: string;
  isCancelling: boolean;
  isOpen: boolean;
  onConfirm: () => Promise<void>;
  onOpenChange: (open: boolean) => void;
}

export function MeetingCancelDialog({
  meetingTitle,
  errorMessage,
  isCancelling,
  isOpen,
  onConfirm,
  onOpenChange,
}: MeetingCancelDialogProps) {
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => !isCancelling && onOpenChange(open)}
    >
      <DialogContent className="sm:max-w-md" showCloseButton={!isCancelling}>
        <DialogHeader>
          <DialogTitle>Toplantıyı iptal et</DialogTitle>
          <DialogDescription>
            {meetingTitle
              ? `“${meetingTitle}” iptal edildi olarak işaretlenecek. Kayıt geçmişte tutulur.`
              : "Toplantı iptal edildi olarak işaretlenecek. Kayıt geçmişte tutulur."}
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
            {isCancelling ? "İptal ediliyor..." : "Toplantıyı iptal et"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
