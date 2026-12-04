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

interface ContactDeleteDialogProps {
  contactName: string | null;
  errorMessage: string;
  isDeleting: boolean;
  isOpen: boolean;
  onConfirm: () => Promise<void>;
  onOpenChange: (open: boolean) => void;
}

export function ContactDeleteDialog({
  contactName,
  errorMessage,
  isDeleting,
  isOpen,
  onConfirm,
  onOpenChange,
}: ContactDeleteDialogProps) {
  function handleOpenChange(open: boolean) {
    if (!isDeleting) {
      onOpenChange(open);
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md" showCloseButton={!isDeleting}>
        <DialogHeader>
          <DialogTitle>Kişi kaydını sil</DialogTitle>
          <DialogDescription>
            {contactName
              ? `${contactName} rehberden kalıcı olarak silinecek. Bu işlem geri alınamaz.`
              : "Bu kişi rehberden kalıcı olarak silinecek. Bu işlem geri alınamaz."}
          </DialogDescription>
        </DialogHeader>

        {errorMessage && (
          <p className="text-sm text-red-700" role="alert">
            {errorMessage}
          </p>
        )}

        <DialogFooter>
          <Button
            disabled={isDeleting}
            onClick={() => onOpenChange(false)}
            type="button"
            variant="outline"
          >
            Vazgeç
          </Button>
          <Button
            disabled={isDeleting}
            onClick={() => void onConfirm()}
            type="button"
            variant="destructive"
          >
            {isDeleting ? "Siliniyor..." : "Kalıcı olarak sil"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
