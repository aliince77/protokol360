"use client";

import { useEffect, useState, type FormEvent } from "react";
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
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onCommentAdded: (taskId: number) => void;
}

export function TaskCommentsDialog({
  task,
  canComment,
  isOpen,
  onOpenChange,
  onCommentAdded,
}: TaskCommentsDialogProps) {
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [loadedTaskId, setLoadedTaskId] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const isLoading = isOpen && task !== null && loadedTaskId !== task.id;

  useEffect(() => {
    if (!isOpen || !task) {
      return;
    }

    const currentTaskId = task.id;
    let isMounted = true;

    getTaskComments(currentTaskId)
      .then((data) => {
        if (isMounted) {
          setComments(data);
          setErrorMessage("");
          setLoadedTaskId(currentTaskId);
        }
      })
      .catch(() => {
        if (isMounted) {
          setErrorMessage("Yorumlar yüklenemedi.");
          setLoadedTaskId(currentTaskId);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, task]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!task || !commentText.trim()) return;

    setIsSubmitting(true);
    setErrorMessage("");
    try {
      const created = await createTaskComment(task.id, commentText.trim());
      setComments((prev) => [created, ...prev]);
      setCommentText("");
      onCommentAdded(task.id);
    } catch {
      setErrorMessage("Yorum eklenemedi.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Görev Yorumları</DialogTitle>
          <DialogDescription>
            {task ? task.title : "Görev notları ve ilerleme yorumları"}
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
          {isLoading ? (
            <p className="text-sm text-slate-500">Yorumlar yükleniyor...</p>
          ) : comments.length === 0 ? (
            <p className="text-sm text-slate-500">Henüz yorum eklenmemiş.</p>
          ) : (
            comments.map((item) => (
              <div
                key={item.id}
                className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm"
              >
                <div className="mb-1 flex items-center justify-between text-xs text-slate-500">
                  <span className="font-medium text-slate-800">
                    {item.author_name ?? "Kullanıcı"}
                  </span>
                  <span>
                    {new Date(item.created_at).toLocaleString("tr-TR", {
                      dateStyle: "short",
                      timeStyle: "short",
                    })}
                  </span>
                </div>
                <p className="whitespace-pre-wrap text-slate-700">{item.comment}</p>
              </div>
            ))
          )}
        </div>

        {errorMessage && (
          <p className="text-sm text-red-700" role="alert">
            {errorMessage}
          </p>
        )}

        {canComment && (
          <form className="space-y-2 pt-2" onSubmit={(e) => void handleSubmit(e)}>
            <textarea
              rows={2}
              required
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="İlerleme notu veya yorum yazın..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400"
            />
            <div className="flex justify-end">
              <Button disabled={isSubmitting || !commentText.trim()} size="sm" type="submit">
                {isSubmitting ? "Gönderiliyor..." : "Yorum Ekle"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
