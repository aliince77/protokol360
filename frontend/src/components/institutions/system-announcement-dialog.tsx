"use client";

import { useState, type FormEvent } from "react";
import { Megaphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useStatusBar } from "@/components/layout/status-context";
import type { Institution } from "@/services/institutions";
import { sendSystemBroadcastNotification } from "@/services/notifications";

interface SystemAnnouncementDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  institutions: Institution[];
}

const ANNOUNCEMENT_TEMPLATES = [
  {
    label: "Yeni Versiyon & İyileştirmeler",
    title: "Protokol360 Yeni Versiyon Yayında",
    message:
      "Sistemimiz güncellenmiştir. Kurum içi mesajlaşma, tema seçenekleri ve görev ilerleme takibi özellikleri aktif edilmiştir.",
  },
  {
    label: "Bildirilen Sorun Çözüldü",
    title: "Bildirdiğiniz Sorun Çözüldü",
    message:
      "Kurumunuz tarafından iletilen teknik talep incelenerek çözüme kavuşturulmuştur. Bilgilerinize sunarız.",
  },
  {
    label: "Planlı Bakım Duyurusu",
    title: "Planlı Sistem Bakım Duyurusu",
    message:
      "Sistemimizde kısa süreli performans iyileştirme çalışması yapılacaktır.",
  },
] as const;

export function SystemAnnouncementDialog({
  open,
  onOpenChange,
  institutions,
}: SystemAnnouncementDialogProps) {
  const { setStatusMessage } = useStatusBar();
  const [targetScope, setTargetScope] = useState<"all" | "selected">("all");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const activeInstitutions = institutions.filter((inst) => inst.is_active);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || !message.trim()) {
      setErrorMessage("Başlık ve mesaj alanları zorunludur.");
      return;
    }
    if (targetScope === "selected" && selectedIds.length === 0) {
      setErrorMessage("Lütfen en az bir kurum seçin.");
      return;
    }

    setIsSending(true);
    setErrorMessage("");
    try {
      const res = await sendSystemBroadcastNotification({
        title: title.trim(),
        message: message.trim(),
        target_scope: targetScope,
        ...(targetScope === "selected" ? { institution_ids: selectedIds } : {}),
      });
      setTitle("");
      setMessage("");
      setSelectedIds([]);
      onOpenChange(false);
      setStatusMessage(
        `${res.institution_count} kurumdaki ${res.sent_count} kullanıcıya sistem bildirimi gönderildi.`,
        "success"
      );
    } catch {
      setErrorMessage("Sistem bildirimi gönderilemedi.");
    } finally {
      setIsSending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !isSending && onOpenChange(next)}>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto sm:max-w-xl"
        showCloseButton={!isSending}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Megaphone className="size-4 text-[#16877F]" />
            Sistem Bildirimi / Duyuru Gönder
          </DialogTitle>
          <DialogDescription>
            Tüm aktif kurumlara veya seçeceğiniz kurumlara sürüm notu, bilgilendirme
            ya da sorun çözüm bildirimi gönderin.
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-4" onSubmit={(e) => void handleSubmit(e)}>
          <div className="space-y-2">
            <span className="text-xs font-medium text-slate-700">
              Hedef Kurumlar
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setTargetScope("all")}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                  targetScope === "all"
                    ? "border-[#16877F] bg-teal-50 text-[#16877F]"
                    : "border-slate-200 text-slate-600"
                }`}
              >
                Tüm Aktif Kurumlar ({activeInstitutions.length})
              </button>
              <button
                type="button"
                onClick={() => setTargetScope("selected")}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                  targetScope === "selected"
                    ? "border-[#16877F] bg-teal-50 text-[#16877F]"
                    : "border-slate-200 text-slate-600"
                }`}
              >
                Seçili Kurumlar ({selectedIds.length})
              </button>
            </div>
          </div>

          {targetScope === "selected" && (
            <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2.5">
              {activeInstitutions.map((inst) => {
                const checked = selectedIds.includes(inst.id);
                return (
                  <label
                    key={inst.id}
                    className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedIds((prev) =>
                          checked
                            ? prev.filter((id) => id !== inst.id)
                            : [...prev, inst.id]
                        )
                      }
                    />
                    <span className="text-slate-800">{inst.name}</span>
                  </label>
                );
              })}
              {activeInstitutions.length === 0 && (
                <p className="text-xs text-slate-500">Aktif kurum bulunamadı.</p>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-600">
              Hazır Şablonlar
            </span>
            <div className="flex flex-wrap gap-1.5">
              {ANNOUNCEMENT_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => {
                    setTitle(tpl.title);
                    setMessage(tpl.message);
                  }}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 hover:border-slate-300"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="sys-ann-title"
              className="text-sm font-medium text-slate-800"
            >
              Bildirim Başlığı *
            </label>
            <Input
              id="sys-ann-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Örn: Yeni Versiyon ve İyileştirmeler"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="sys-ann-msg"
              className="text-sm font-medium text-slate-800"
            >
              Bildirim Mesajı *
            </label>
            <textarea
              id="sys-ann-msg"
              rows={3}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Kurum kullanıcılarına iletilecek açıklamayı yazın..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400"
            />
          </div>

          {errorMessage && (
            <p className="text-sm text-red-700" role="alert">
              {errorMessage}
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isSending}
              onClick={() => onOpenChange(false)}
            >
              Vazgeç
            </Button>
            <Button type="submit" disabled={isSending}>
              {isSending ? "Gönderiliyor..." : "Bildirimi Gönder"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
