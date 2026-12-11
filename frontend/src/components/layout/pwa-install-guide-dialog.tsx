"use client";

import { useEffect, useState } from "react";
import { Download, MoreVertical, Share, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface PwaInstallGuideDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function PwaInstallGuideDialog({
  open,
  onOpenChange,
}: PwaInstallGuideDialogProps) {
  const [tab, setTab] = useState<"ios" | "android">(() => {
    if (typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent)) {
      return "android";
    }
    return "ios";
  });
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    function handleBeforeInstall(event: Event) {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    }
    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
    };
  }, []);

  async function handleDirectInstall() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Smartphone className="size-5 text-[#16877F]" />
            Telefon Ana Ekranına Ekle
          </DialogTitle>
          <DialogDescription>
            Protokol360&apos;ı telefonunuza uygulama simgesiyle ekleyip tam ekran
            kullanabilirsiniz.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {deferredPrompt && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50/70 p-3">
              <div className="text-xs text-teal-900">
                <p className="font-semibold">Tek Tıkla Kurulum Hazır</p>
                <p className="mt-0.5 text-teal-800/80">
                  Cihazınız doğrudan uygulama kurulumunu destekliyor.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => void handleDirectInstall()}
                className="shrink-0 gap-1.5"
              >
                <Download className="size-3.5" />
                Yükle
              </Button>
            </div>
          )}

          <div className="inline-flex w-full rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs">
            <button
              type="button"
              onClick={() => setTab("ios")}
              className={`flex-1 cursor-pointer rounded-lg py-1.5 font-semibold transition-colors ${
                tab === "ios"
                  ? "bg-[#10243A] text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              iPhone / iPad (Safari)
            </button>
            <button
              type="button"
              onClick={() => setTab("android")}
              className={`flex-1 cursor-pointer rounded-lg py-1.5 font-semibold transition-colors ${
                tab === "android"
                  ? "bg-[#16877F] text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Android (Chrome)
            </button>
          </div>

          {tab === "ios" ? (
            <div className="space-y-2.5 rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4 text-xs text-slate-700">
              <div className="flex items-start gap-2.5">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#10243A] text-[11px] font-bold text-white">
                  1
                </span>
                <p>
                  Sayfayı mutlaka <strong>Safari</strong> tarayıcısında açın.{" "}
                  <span className="text-slate-500">
                    (WhatsApp veya Mail içinden açtıysanız sağ alttaki pusula
                    ikonundan <strong>&ldquo;Safari&apos;de Aç&rdquo;</strong>{" "}
                    seçin.)
                  </span>
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#10243A] text-[11px] font-bold text-white">
                  2
                </span>
                <p className="flex flex-wrap items-center gap-1">
                  Alt ortadaki{" "}
                  <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-semibold text-slate-900">
                    <Share className="size-3 text-sky-600" />
                    Paylaş
                  </span>{" "}
                  butonuna dokunun.
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#10243A] text-[11px] font-bold text-white">
                  3
                </span>
                <p>
                  Menüyü aşağı kaydırıp <strong>Ana Ekrana Ekle</strong>&apos;ye
                  basın. Açılan pencerede{" "}
                  <strong>&ldquo;Web Uygulaması Olarak Aç&rdquo;</strong>{" "}
                  anahtarı açıkken sağ üstten <strong>Ekle</strong>&apos;ye
                  dokunun.
                </p>
              </div>
              <p className="rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-2 text-[11px] text-amber-900">
                <strong>İpucu:</strong> Gizli sekmede (Private) ekleme
                görünmeyebilir; normal Safari sekmesi kullanın.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 rounded-2xl border border-teal-200/80 bg-teal-50/30 p-4 text-xs text-slate-700">
              <div className="flex items-start gap-2.5">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#16877F] text-[11px] font-bold text-white">
                  1
                </span>
                <p>
                  Sayfayı <strong>Google Chrome</strong> tarayıcısında açın.
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#16877F] text-[11px] font-bold text-white">
                  2
                </span>
                <p className="flex flex-wrap items-center gap-1">
                  Sağ üstteki{" "}
                  <span className="inline-flex items-center gap-0.5 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-semibold text-slate-900">
                    <MoreVertical className="size-3" />
                    Menü
                  </span>{" "}
                  simgesine dokunun.
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#16877F] text-[11px] font-bold text-white">
                  3
                </span>
                <p>
                  <strong>Uygulamayı yükle</strong> veya{" "}
                  <strong>Ana ekrana ekle</strong> seçeneğine dokunup onaylayın.
                </p>
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button type="button" onClick={() => onOpenChange(false)}>
            Anladım
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
