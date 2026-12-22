"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Image as ImageIcon,
  Lightbulb,
  MessageSquareWarning,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  deleteSupportFeedback,
  getSupportFeedbacks,
  updateSupportFeedback,
  type FeedbackStatus,
  type SupportFeedbackItem,
} from "@/services/institutions";

const STATUS_BADGE: Record<FeedbackStatus, string> = {
  new: "bg-sky-50 text-sky-700 border-sky-200",
  reviewing: "bg-amber-50 text-amber-800 border-amber-200",
  resolved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  dismissed: "bg-slate-100 text-slate-600 border-slate-200",
};

const TYPE_BADGE: Record<string, string> = {
  request: "bg-teal-50 text-teal-800 border-teal-200",
  suggestion: "bg-amber-50 text-amber-800 border-amber-200",
  complaint: "bg-red-50 text-red-700 border-red-200",
};

export function SupportFeedbacksPanel() {
  const [items, setItems] = useState<SupportFeedbackItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | FeedbackStatus>("all");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<number, string>>({});
  const [sentReplyId, setSentReplyId] = useState<number | null>(null);

  useEffect(() => {
    let isMounted = true;
    getSupportFeedbacks()
      .then((data) => {
        if (isMounted) setItems(data);
      })
      .catch(() => {
        // ignore silent error
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  async function handleStatusChange(
    item: SupportFeedbackItem,
    nextStatus: FeedbackStatus
  ) {
    setBusyId(item.id);
    try {
      const updated = await updateSupportFeedback(item.id, {
        status: nextStatus,
      });
      setItems((prev) => prev.map((x) => (x.id === item.id ? updated : x)));
      setSentReplyId(item.id);
    } finally {
      setBusyId(null);
    }
  }

  async function handleSendReply(item: SupportFeedbackItem) {
    const draft = (noteDrafts[item.id] ?? item.admin_note ?? "").trim();
    if (!draft) return;
    setBusyId(item.id);
    try {
      const nextStatus: FeedbackStatus =
        item.status === "new" ? "resolved" : item.status;
      const updated = await updateSupportFeedback(item.id, {
        status: nextStatus,
        admin_note: draft,
      });
      setItems((prev) => prev.map((x) => (x.id === item.id ? updated : x)));
      setSentReplyId(item.id);
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(item: SupportFeedbackItem) {
    setBusyId(item.id);
    try {
      await deleteSupportFeedback(item.id);
      setItems((prev) => prev.filter((x) => x.id !== item.id));
    } finally {
      setBusyId(null);
    }
  }

  const visibleItems =
    filter === "all" ? items : items.filter((item) => item.status === filter);
  const newCount = items.filter((item) => item.status === "new").length;

  return (
    <>
      <Card className="border-slate-200/80 shadow-sm">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Lightbulb className="size-4 text-amber-500" />
              Gelen İstek, Öneri ve Şikayetler
              {newCount > 0 && (
                <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-semibold text-sky-800">
                  {newCount} yeni
                </span>
              )}
            </CardTitle>
            <CardDescription>
              Kullanıcıların uygulama geliştirme talepleri, önerileri ve hata
              bildirimleri (ekran görüntüsü dahil).
            </CardDescription>
          </div>
          <div className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
            {(
              [
                { id: "all", label: `Tümü (${items.length})` },
                { id: "new", label: "Yeni" },
                { id: "reviewing", label: "İnceleniyor" },
                { id: "resolved", label: "Çözüldü" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors ${
                  filter === tab.id
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="py-6 text-center text-sm text-slate-500">
              Geri bildirimler yükleniyor...
            </p>
          ) : visibleItems.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              Seçili filtrede geri bildirim bulunmuyor.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {visibleItems.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                          TYPE_BADGE[item.feedback_type] ||
                          "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {item.feedback_type === "complaint" ? (
                          <MessageSquareWarning className="size-3" />
                        ) : item.feedback_type === "request" ? (
                          <Sparkles className="size-3" />
                        ) : (
                          <Lightbulb className="size-3" />
                        )}
                        {item.feedback_type_label}
                      </span>
                      <span className="text-sm font-semibold text-slate-900">
                        {item.subject}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                          STATUS_BADGE[item.status]
                        }`}
                      >
                        {item.status_label}
                      </span>
                    </div>
                    <p className="whitespace-pre-line text-sm text-slate-700">
                      {item.description}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                      <span>
                        {item.author_name}
                        {item.institution_name
                          ? ` • ${item.institution_name}`
                          : ""}
                      </span>
                      <span>
                        {new Date(item.created_at).toLocaleString("tr-TR", {
                          day: "2-digit",
                          month: "2-digit",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                      {item.screenshot && (
                        <button
                          type="button"
                          onClick={() => setPreviewUrl(item.screenshot)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-[#16877F] hover:bg-teal-50"
                        >
                          <ImageIcon className="size-3.5" />
                          Ekran Görüntüsünü Gör
                        </button>
                      )}
                    </div>
                    <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                      <input
                        type="text"
                        maxLength={1000}
                        value={noteDrafts[item.id] ?? item.admin_note ?? ""}
                        onChange={(e) => {
                          const val = e.target.value;
                          setNoteDrafts((prev) => ({
                            ...prev,
                            [item.id]: val,
                          }));
                          if (sentReplyId === item.id) setSentReplyId(null);
                        }}
                        placeholder="Kullanıcıya yanıt yazın (örn: Sorununuz çözüldü, ilginiz için teşekkür ederiz)..."
                        className="h-8 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 outline-none focus:border-[#16877F]"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={
                          busyId === item.id ||
                          !(noteDrafts[item.id] ?? item.admin_note ?? "").trim()
                        }
                        onClick={() => void handleSendReply(item)}
                        className="h-8 shrink-0 gap-1.5 px-2.5 text-xs text-[#16877F] hover:bg-teal-50"
                      >
                        <Send className="size-3" />
                        Yanıtla & Bildir
                      </Button>
                    </div>
                    {sentReplyId === item.id && (
                      <p className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                        <CheckCircle2 className="size-3.5" />
                        Kullanıcıya bildirim gönderildi.
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <select
                      aria-label="Geri bildirim durumu"
                      disabled={busyId === item.id}
                      value={item.status}
                      onChange={(e) =>
                        void handleStatusChange(
                          item,
                          e.target.value as FeedbackStatus
                        )
                      }
                      className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 outline-none focus:border-[#16877F]"
                    >
                      <option value="new">Yeni</option>
                      <option value="reviewing">İnceleniyor</option>
                      <option value="resolved">Çözüldü</option>
                      <option value="dismissed">Reddedildi</option>
                    </select>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      disabled={busyId === item.id}
                      onClick={() => void handleDelete(item)}
                      aria-label="Geri bildirimi sil"
                      className="size-8 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={previewUrl !== null}
        onOpenChange={(open) => {
          if (!open) setPreviewUrl(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Ekran Görüntüsü</DialogTitle>
          </DialogHeader>
          {previewUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt="Kullanıcı ekran görüntüsü"
              className="max-h-[75vh] w-full rounded-xl border border-slate-200 object-contain"
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
