"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { CornerDownRight, Reply, Smile, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  createTaskComment,
  getTaskComments,
  type Task,
  type TaskComment,
} from "@/services/tasks";

interface TaskCommentsDialogProps {
  task: Task | null;
  canComment: boolean;
  isManager?: boolean;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onCommentAdded: (taskId: number, progressPercent?: number | null) => void;
  onCommentsSynced?: (
    taskId: number,
    commentsCount: number,
    latestProgress?: number | null
  ) => void;
}

const PROGRESS_PRESETS = [0, 25, 50, 75, 100] as const;

const ASSIGNEE_TEMPLATES = [
  "İşe başladım, gelişmeleri paylaşacağım.",
  "Yaklaşık %25'lik kısmını tamamladım.",
  "Şu an dışarıdayım, dönünce devam edeceğim.",
  "İş tamamlandı, kontrolünüze sunuyorum.",
] as const;

const MANAGER_TEMPLATES = [
  "Tamam, devam et teşekkürler.",
  "Bugün mutlaka bu iş bitmeli, hızlanalım.",
  "Durum hakkında güncel bilgi paylaşır mısın?",
] as const;

const EMOJI_PALETTE = [
  "👍",
  "👏",
  "✅",
  "🙏",
  "👌",
  "🚀",
  "⏳",
  "⚠️",
  "📌",
  "😊",
  "💪",
  "🔥",
] as const;

const QUICK_REPLY_EMOJIS = ["👍", "👏", "✅", "🙏"] as const;

export function TaskCommentsDialog({
  task,
  canComment,
  isManager = false,
  isOpen,
  onOpenChange,
  onCommentAdded,
  onCommentsSynced,
}: TaskCommentsDialogProps) {
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [loadedTaskId, setLoadedTaskId] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [selectedProgress, setSelectedProgress] = useState<number | null>(null);
  const [replyTo, setReplyTo] = useState<TaskComment | null>(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const onCommentsSyncedRef = useRef(onCommentsSynced);
  useEffect(() => {
    onCommentsSyncedRef.current = onCommentsSynced;
  }, [onCommentsSynced]);

  const isLoading = isOpen && task !== null && loadedTaskId !== task.id;
  const activeTaskId = task?.id ?? null;

  useEffect(() => {
    if (!isOpen || !activeTaskId) {
      return;
    }

    const currentTaskId = activeTaskId;
    let isMounted = true;

    function fetchLatest(isInitial: boolean) {
      getTaskComments(currentTaskId)
        .then((data) => {
          if (!isMounted) return;
          setComments(data);
          setErrorMessage("");
          if (isInitial) {
            setReplyTo(null);
            setSelectedProgress(null);
            setLoadedTaskId(currentTaskId);
          } else {
            const latestWithProgress = data.find(
              (c) => c.progress_percent !== null && c.progress_percent !== undefined
            );
            onCommentsSyncedRef.current?.(
              currentTaskId,
              data.length,
              latestWithProgress?.progress_percent ?? null
            );
          }
        })
        .catch(() => {
          if (isMounted && isInitial) {
            setErrorMessage("Durum güncellemeleri yüklenemedi.");
            setLoadedTaskId(currentTaskId);
          }
        });
    }

    fetchLatest(true);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchLatest(false);
      }
    }, 3_000);

    function handleVisibility() {
      if (document.visibilityState === "visible") {
        fetchLatest(false);
      }
    }
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      isMounted = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [isOpen, activeTaskId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!task || !commentText.trim()) return;

    setIsSubmitting(true);
    setErrorMessage("");
    try {
      const created = await createTaskComment(task.id, {
        comment: commentText.trim(),
        ...(selectedProgress !== null
          ? { progress_percent: selectedProgress }
          : {}),
        ...(replyTo ? { parent: replyTo.id } : {}),
      });
      setComments((prev) => [created, ...prev]);
      setCommentText("");
      setReplyTo(null);
      setSelectedProgress(null);
      setShowEmojiPicker(false);
      onCommentAdded(task.id, created.progress_percent ?? null);
    } catch {
      setErrorMessage("Açıklama gönderilemedi.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleQuickEmojiReply(parentItem: TaskComment, emoji: string) {
    if (!task || isSubmitting) return;
    setIsSubmitting(true);
    setErrorMessage("");
    try {
      const created = await createTaskComment(task.id, {
        comment: emoji,
        parent: parentItem.id,
      });
      setComments((prev) => [created, ...prev]);
      onCommentAdded(task.id, created.progress_percent ?? null);
    } catch {
      setErrorMessage("Emoji yanıtı gönderilemedi.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const currentProgress = task?.progress_percent ?? 0;
  const templates = isManager ? MANAGER_TEMPLATES : ASSIGNEE_TEMPLATES;

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Görev İlerleme ve Bildirim Akışı</DialogTitle>
          <DialogDescription>
            {task ? task.title : "Görev durum güncellemeleri ve yönetici yanıtları"}
          </DialogDescription>
        </DialogHeader>

        {task && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-700">
              <span>Mevcut İlerleme Durumu</span>
              <span className="font-semibold text-[#16877F]">
                %{currentProgress}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-[#16877F] transition-all"
                style={{ width: `${Math.min(100, Math.max(0, currentProgress))}%` }}
              />
            </div>
          </div>
        )}

        <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
          {isLoading ? (
            <p className="text-sm text-slate-500">Güncellemeler yükleniyor...</p>
          ) : comments.length === 0 ? (
            <p className="text-sm text-slate-500">
              Henüz durum açıklaması veya yanıt eklenmemiş.
            </p>
          ) : (
            comments.map((item) => {
              const isManagerCard =
                item.author_role === "Sistem Yöneticisi" ||
                item.author_role === "Kurum Yöneticisi" ||
                item.author_role === "Kurum Sistem Admini" ||
                (task !== null &&
                  item.author === task.created_by &&
                  item.author !== task.assigned_to);

              return (
              <div
                key={item.id}
                className={`rounded-lg border border-l-4 p-3 text-sm ${
                  isManagerCard
                    ? "border-indigo-200 border-l-indigo-500 bg-indigo-50/60 dark:border-indigo-800 dark:bg-indigo-950/35"
                    : "border-teal-200/80 border-l-[#16877F] bg-teal-50/40 dark:border-teal-900 dark:bg-teal-950/30"
                }`}
              >
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-slate-800">
                      {item.author_name ?? "Kullanıcı"}
                    </span>
                    {item.author_role && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          isManagerCard
                            ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-200"
                            : "bg-teal-100/80 text-teal-900 dark:bg-teal-900/50 dark:text-teal-200"
                        }`}
                      >
                        {item.author_role}
                      </span>
                    )}
                    {item.progress_percent !== null &&
                      item.progress_percent !== undefined && (
                        <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-[#16877F]">
                          %{item.progress_percent} tamamlandı
                        </span>
                      )}
                  </div>
                  <span>
                    {new Date(item.created_at).toLocaleString("tr-TR", {
                      dateStyle: "short",
                      timeStyle: "short",
                    })}
                  </span>
                </div>

                {item.parent_summary && (
                  <div className="mb-2 flex items-start gap-1.5 rounded border-l-2 border-[#16877F] bg-white/80 px-2.5 py-1.5 text-xs text-slate-600">
                    <CornerDownRight className="mt-0.5 size-3 shrink-0 text-[#16877F]" />
                    <span className="line-clamp-2">
                      <strong>{item.parent_summary.author_name ?? "Kullanıcı"}:</strong>{" "}
                      {item.parent_summary.comment}
                    </span>
                  </div>
                )}

                <p className="whitespace-pre-wrap text-slate-700">{item.comment}</p>

                {canComment && (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      {QUICK_REPLY_EMOJIS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => void handleQuickEmojiReply(item, emoji)}
                          title={`${emoji} ile yanıtla`}
                          className="rounded-md border border-slate-200/80 bg-white/80 px-1.5 py-0.5 text-xs transition-transform hover:scale-110 hover:border-slate-300 disabled:opacity-50"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setReplyTo(item)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#16877F] hover:underline"
                    >
                      <Reply className="size-3" />
                      Yanıtla
                    </button>
                  </div>
                )}
              </div>
              );
            })
          )}
        </div>

        {errorMessage && (
          <p className="text-sm text-red-700" role="alert">
            {errorMessage}
          </p>
        )}

        {canComment && (
          <form className="space-y-3 border-t border-slate-200 pt-3" onSubmit={(e) => void handleSubmit(e)}>
            {replyTo && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-teal-200 bg-teal-50/70 px-3 py-1.5 text-xs text-slate-700">
                <span className="truncate">
                  <strong>Yanıtlanıyor ({replyTo.author_name ?? "Kullanıcı"}):</strong>{" "}
                  {replyTo.comment}
                </span>
                <button
                  type="button"
                  onClick={() => setReplyTo(null)}
                  className="rounded p-0.5 text-slate-500 hover:bg-white"
                  aria-label="Yanıtı iptal et"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            )}

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-slate-600">
                İlerleme Yüzdesi (isteğe bağlı)
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedProgress(null)}
                  className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                    selectedProgress === null
                      ? "border-[#16877F] bg-teal-50 text-[#16877F]"
                      : "border-slate-200 text-slate-600 hover:border-slate-300"
                  }`}
                >
                  Değiştirme
                </button>
                {PROGRESS_PRESETS.map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setSelectedProgress(pct)}
                    className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                      selectedProgress === pct
                        ? "border-[#16877F] bg-teal-50 text-[#16877F]"
                        : "border-slate-200 text-slate-600 hover:border-slate-300"
                    }`}
                  >
                    %{pct}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {templates.map((tpl) => (
                <button
                  key={tpl}
                  type="button"
                  onClick={() => setCommentText(tpl)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-600 hover:border-slate-300 hover:bg-slate-100"
                >
                  {tpl}
                </button>
              ))}
            </div>

            <textarea
              rows={2}
              required
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder={
                replyTo
                  ? "Yanıtınızı veya emojinizi yazın..."
                  : "Durum açıklaması, ilerleme notu veya emoji yazın..."
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400"
            />
            {showEmojiPicker && (
              <div className="flex flex-wrap gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2">
                {EMOJI_PALETTE.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() =>
                      setCommentText((prev) =>
                        prev ? `${prev}${prev.endsWith(" ") ? "" : " "}${emoji}` : emoji
                      )
                    }
                    className="rounded-md px-2 py-1 text-base transition-transform hover:scale-110 hover:bg-white"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowEmojiPicker((prev) => !prev)}
                className="gap-1.5"
              >
                <Smile className="size-4" />
                Emoji Ekle
              </Button>
              <Button disabled={isSubmitting || !commentText.trim()} size="sm" type="submit">
                {isSubmitting
                  ? "Gönderiliyor..."
                  : replyTo
                    ? "Yanıt Gönder"
                    : "Durum / Bildirim Gönder"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
