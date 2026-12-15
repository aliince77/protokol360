"use client";

import { useState, type FormEvent } from "react";
import { ClipboardList, Users } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type {
  Task,
  TaskAssignee,
  TaskPayload,
  TaskPriority,
  TaskStatus,
} from "@/services/tasks";

interface TaskFormDialogProps {
  task: Task | null;
  assignees: TaskAssignee[];
  lockAssigneeToUserId?: number | null;
  defaultDueDate?: string;
  errorMessage: string;
  isOpen: boolean;
  isSaving: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (payload: TaskPayload) => Promise<void>;
}

const PRIORITY_OPTIONS: { value: TaskPriority; label: string }[] = [
  { value: "low", label: "Düşük" },
  { value: "medium", label: "Orta" },
  { value: "high", label: "Yüksek" },
  { value: "critical", label: "Kritik" },
];

const STATUS_OPTIONS: { value: Exclude<TaskStatus, "cancelled">; label: string }[] = [
  { value: "pending", label: "Beklemede" },
  { value: "in_progress", label: "Devam Ediyor" },
  { value: "completed", label: "Tamamlandı" },
];

export function TaskFormDialog({
  task,
  assignees,
  lockAssigneeToUserId,
  defaultDueDate,
  errorMessage,
  isOpen,
  isSaving,
  onOpenChange,
  onSubmit,
}: TaskFormDialogProps) {
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [assignedTo, setAssignedTo] = useState<string>(
    task?.assigned_to
      ? String(task.assigned_to)
      : lockAssigneeToUserId
        ? String(lockAssigneeToUserId)
        : ""
  );
  const [priority, setPriority] = useState<TaskPriority>(
    task?.priority ?? "medium"
  );
  const [status, setStatus] = useState<Exclude<TaskStatus, "cancelled">>(
    task && task.status !== "cancelled" ? task.status : "pending"
  );
  const [dueDate, setDueDate] = useState(
    task?.due_date ?? defaultDueDate ?? ""
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await onSubmit({
      title: title.trim(),
      description: description.trim(),
      assigned_to: assignedTo ? Number(assignedTo) : null,
      priority,
      status,
      due_date: dueDate || null,
    });
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !isSaving && onOpenChange(open)}>
      <DialogContent className="max-h-[90vh] overflow-x-hidden overflow-y-auto sm:max-w-lg" showCloseButton={!isSaving}>
        <DialogHeader>
          <DialogTitle>{task ? "Görevi düzenle" : "Yeni görev oluştur"}</DialogTitle>
          <DialogDescription>
            Görev bilgilerini, sorumlu personeli ve öncelik durumunu belirleyin.
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-4" onSubmit={(e) => void handleSubmit(e)}>
          <div className="space-y-3 rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4">
            <div className="flex items-center gap-2 border-b border-slate-200/80 pb-2 text-xs font-semibold uppercase tracking-wider text-slate-600">
              <ClipboardList className="size-4 text-[#16877F]" />
              <span>Görev Detayı</span>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-800" htmlFor="task-title">
                Görev Başlığı
              </label>
              <Input
                id="task-title"
                className="bg-white"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Örn: Valilik haftalık brifing dosyası"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-800" htmlFor="task-description">
                Açıklama
              </label>
              <textarea
                id="task-description"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Görev detayları ve beklentiler..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400"
              />
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border border-teal-200/80 bg-teal-50/30 p-4">
            <div className="flex items-center gap-2 border-b border-teal-200/70 pb-2 text-xs font-semibold uppercase tracking-wider text-teal-900">
              <Users className="size-4 text-[#16877F]" />
              <span>Öncelik, Durum ve Sorumlu</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-slate-800" htmlFor="task-priority">
                  Öncelik
                </label>
                <select
                  id="task-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
                >
                  {PRIORITY_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium text-slate-800" htmlFor="task-status">
                  Durum
                </label>
                <select
                  id="task-status"
                  value={status}
                  onChange={(e) =>
                    setStatus(e.target.value as Exclude<TaskStatus, "cancelled">)
                  }
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
                >
                  {STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium text-slate-800" htmlFor="task-assignee">
                  Atanan Kişi
                </label>
                <select
                  id="task-assignee"
                  disabled={Boolean(lockAssigneeToUserId)}
                  value={assignedTo}
                  onChange={(e) => setAssignedTo(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900 disabled:bg-slate-50 disabled:text-slate-600"
                >
                  {!lockAssigneeToUserId && <option value="">Atanmamış</option>}
                  {assignees.map((person) => {
                    const fullName = `${person.first_name} ${person.last_name}`.trim();
                    return (
                      <option key={person.id} value={person.id}>
                        {fullName || person.username}
                      </option>
                    );
                  })}
                </select>
                {lockAssigneeToUserId && (
                  <p className="text-xs text-slate-500">
                    Kendi iş takibiniz için görev yalnızca size atanır.
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium text-slate-800" htmlFor="task-due-date">
                  Son Tarih
                </label>
                <Input
                  id="task-due-date"
                  className="bg-white"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </div>
            </div>
          </div>

          {errorMessage && (
            <p className="text-sm text-red-700" role="alert">
              {errorMessage}
            </p>
          )}

          <DialogFooter>
            <Button
              disabled={isSaving}
              onClick={() => onOpenChange(false)}
              type="button"
              variant="outline"
            >
              Vazgeç
            </Button>
            <Button disabled={isSaving} type="submit">
              {isSaving ? "Kaydediliyor..." : task ? "Güncelle" : "Oluştur"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
