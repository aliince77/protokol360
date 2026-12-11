"use client";

import axios from "axios";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { canManageOperationsRole } from "@/services/users";
import {
  Check,
  CheckCircle2,
  ClipboardList,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PaginationControls } from "@/components/ui/pagination-controls";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useCurrentUser } from "@/components/layout/current-user-context";
import { TaskCancelDialog } from "@/components/tasks/task-cancel-dialog";
import { TaskCommentsDialog } from "@/components/tasks/task-comments-dialog";
import { TaskFormDialog } from "@/components/tasks/task-form-dialog";
import { isAuthenticated } from "@/lib/auth";
import {
  acceptTask,
  cancelTask,
  createTask,
  getTaskAssignees,
  getTasksPage,
  updateTask,
  updateTaskStatus,
  type Task,
  type TaskAssignee,
  type TaskPayload,
  type TaskPriority,
  type TaskStatus,
} from "@/services/tasks";

function getErrorMessage(error: unknown, fallback: string) {
  if (!axios.isAxiosError(error)) {
    return fallback;
  }
  const data = error.response?.data;
  if (typeof data !== "object" || data === null) {
    return fallback;
  }
  const detail = "detail" in data ? data.detail : undefined;
  if (typeof detail === "string") {
    return detail;
  }
  const fieldMessage = Object.values(data)
    .flatMap((value) => (Array.isArray(value) ? value : [value]))
    .find((value): value is string => typeof value === "string");
  return fieldMessage ?? fallback;
}

function getStatusLabel(status: TaskStatus) {
  switch (status) {
    case "pending":
      return "Beklemede";
    case "in_progress":
      return "Devam Ediyor";
    case "completed":
      return "Tamamlandı";
    case "cancelled":
      return "İptal Edildi";
  }
}

function getStatusClassName(status: TaskStatus) {
  switch (status) {
    case "pending":
      return "bg-amber-50 text-amber-800 border-amber-200";
    case "in_progress":
      return "bg-sky-50 text-sky-800 border-sky-200";
    case "completed":
      return "bg-emerald-50 text-emerald-800 border-emerald-200";
    case "cancelled":
      return "bg-slate-100 text-slate-600 border-slate-200";
  }
}

function getPriorityLabel(priority: TaskPriority) {
  switch (priority) {
    case "low":
      return "Düşük";
    case "medium":
      return "Orta";
    case "high":
      return "Yüksek";
    case "critical":
      return "Kritik";
  }
}

function getPriorityClassName(priority: TaskPriority) {
  switch (priority) {
    case "low":
      return "bg-slate-100 text-slate-700 border-slate-200";
    case "medium":
      return "bg-blue-50 text-blue-700 border-blue-200";
    case "high":
      return "bg-orange-50 text-orange-800 border-orange-200";
    case "critical":
      return "bg-red-50 text-red-700 border-red-200";
  }
}

export default function TasksPage() {
  const router = useRouter();
  const { user: currentUser } = useCurrentUser();

  const [tasks, setTasks] = useState<Task[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [assignees, setAssignees] = useState<TaskAssignee[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [onlyMine, setOnlyMine] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [formErrorMessage, setFormErrorMessage] = useState("");
  const [cancelErrorMessage, setCancelErrorMessage] = useState("");

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [cancellingTask, setCancellingTask] = useState<Task | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);

  const [commentsTask, setCommentsTask] = useState<Task | null>(null);
  const [updatingStatusTaskId, setUpdatingStatusTaskId] = useState<number | null>(
    null
  );

  const canManageTasks = canManageOperationsRole(currentUser?.role);

  useEffect(() => {
    if (!isAuthenticated()) {
      router.replace("/auth/login");
      return;
    }

    let isMounted = true;

    async function loadData() {
      setIsLoading(true);
      setErrorMessage("");
      try {
        const [tasksPage, assigneesData] = await Promise.all([
          getTasksPage({
            page,
            search: searchQuery.trim() || undefined,
            status: statusFilter !== "all" ? statusFilter : undefined,
            priority: priorityFilter !== "all" ? priorityFilter : undefined,
            assigned_to: onlyMine ? "me" : undefined,
          }),
          getTaskAssignees(),
        ]);
        if (!isMounted) return;
        setTasks(tasksPage.results);
        setTotalCount(tasksPage.count);
        setAssignees(assigneesData);
      } catch (error) {
        if (!isMounted) return;
        if (axios.isAxiosError(error) && error.response?.status === 401) {
          router.replace("/auth/login");
          return;
        }
        setErrorMessage(
          getErrorMessage(error, "Görev listesi yüklenemedi.")
        );
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    void loadData();

    const interval = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      getTasksPage({
        page,
        search: searchQuery.trim() || undefined,
        status: statusFilter !== "all" ? statusFilter : undefined,
        priority: priorityFilter !== "all" ? priorityFilter : undefined,
        assigned_to: onlyMine ? "me" : undefined,
      })
        .then((tasksPage) => {
          if (!isMounted) return;
          setTasks(tasksPage.results);
          setTotalCount(tasksPage.count);
        })
        .catch(() => {
          // Ignore silent background refresh errors
        });
    }, 15_000);

    return () => {
      isMounted = false;
      window.clearInterval(interval);
    };
  }, [router, page, searchQuery, statusFilter, priorityFilter, onlyMine]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((task) => {
      if (statusFilter !== "all" && task.status !== statusFilter) return false;
      if (priorityFilter !== "all" && task.priority !== priorityFilter)
        return false;
      if (onlyMine && task.assigned_to !== currentUser?.id) return false;
      if (!q) return true;
      return (
        task.title.toLowerCase().includes(q) ||
        (task.description ?? "").toLowerCase().includes(q) ||
        (task.assigned_to_name ?? "").toLowerCase().includes(q)
      );
    });
  }, [tasks, searchQuery, statusFilter, priorityFilter, onlyMine, currentUser]);

  const pendingCount = useMemo(
    () => tasks.filter((t) => t.status === "pending").length,
    [tasks]
  );

  function openCreateDialog() {
    setEditingTask(null);
    setFormErrorMessage("");
    setIsFormOpen(true);
  }

  function openEditDialog(task: Task) {
    setEditingTask(task);
    setFormErrorMessage("");
    setIsFormOpen(true);
  }

  async function handleFormSubmit(payload: TaskPayload) {
    setIsSaving(true);
    setFormErrorMessage("");
    try {
      if (editingTask) {
        const updated = await updateTask(editingTask.id, payload);
        setTasks((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
        );
      } else {
        const created = await createTask(payload);
        setTasks((prev) => [created, ...prev]);
      }
      setIsFormOpen(false);
    } catch (error) {
      setFormErrorMessage(
        getErrorMessage(error, "Görev kaydedilirken bir hata oluştu.")
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function handleConfirmCancel() {
    if (!cancellingTask) return;
    setIsCancelling(true);
    setCancelErrorMessage("");
    try {
      const updated = await cancelTask(cancellingTask.id);
      setTasks((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      setCancellingTask(null);
    } catch (error) {
      setCancelErrorMessage(
        getErrorMessage(error, "Görev iptal edilirken bir hata oluştu.")
      );
    } finally {
      setIsCancelling(false);
    }
  }

  async function handleQuickStatusChange(
    task: Task,
    nextStatus: Exclude<TaskStatus, "cancelled">
  ) {
    setUpdatingStatusTaskId(task.id);
    setErrorMessage("");
    try {
      const updated = await updateTaskStatus(task.id, nextStatus);
      setTasks((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
    } catch (error) {
      setErrorMessage(
        getErrorMessage(error, "Görev durumu güncellenemedi.")
      );
    } finally {
      setUpdatingStatusTaskId(null);
    }
  }

  async function handleAcceptTask(task: Task) {
    setUpdatingStatusTaskId(task.id);
    setErrorMessage("");
    try {
      const updated = await acceptTask(task.id);
      setTasks((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
    } catch (error) {
      setErrorMessage(
        getErrorMessage(error, "Görev kabul edilemedi.")
      );
    } finally {
      setUpdatingStatusTaskId(null);
    }
  }

  function handleCommentAdded(taskId: number, progressPercent?: number | null) {
    setTasks((prev) =>
      prev.map((item) =>
        item.id === taskId
          ? {
              ...item,
              comments_count: item.comments_count + 1,
              ...(progressPercent !== null && progressPercent !== undefined
                ? { progress_percent: progressPercent }
                : {}),
            }
          : item
      )
    );
    setCommentsTask((prev) =>
      prev && prev.id === taskId
        ? {
            ...prev,
            comments_count: prev.comments_count + 1,
            ...(progressPercent !== null && progressPercent !== undefined
              ? { progress_percent: progressPercent }
              : {}),
          }
        : prev
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Görevler
          </h1>
          <p className="text-sm text-slate-600">
            Kurum içi görev atamaları, öncelik ve ilerleme takibi.
          </p>
        </div>

        <Button onClick={openCreateDialog}>
          <Plus className="mr-2 size-4" />
          Yeni Görev
        </Button>
      </div>

      <Card className="overflow-hidden border-slate-200/80 shadow-sm">
        <CardHeader className="border-b border-teal-100/80 bg-gradient-to-r from-teal-50/80 via-white to-slate-50/70 pb-4">
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
                  <ClipboardList className="size-4 text-[#16877F]" />
                  Hızlı Arama ve Görev Listesi
                </CardTitle>
                <CardDescription>
                  Toplam {totalCount.toLocaleString("tr-TR")} görev •{" "}
                  {pendingCount} beklemede
                </CardDescription>
              </div>
              {(searchQuery || statusFilter !== "all" || priorityFilter !== "all" || onlyMine) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setStatusFilter("all");
                    setPriorityFilter("all");
                    setOnlyMine(false);
                    setPage(1);
                  }}
                  className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-teal-300 hover:text-teal-700"
                >
                  Filtreleri Temizle
                </button>
              )}
            </div>

            <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#16877F]" />
                <Input
                  aria-label="Görevlerde ara"
                  className="h-11 rounded-xl border-2 border-teal-200/90 bg-white pl-10 text-sm shadow-xs placeholder:text-slate-400 focus-visible:border-[#16877F] focus-visible:ring-teal-500/20"
                  placeholder="Görevlerde ara: Başlık, açıklama veya ilgili kişi..."
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Durum filtresi"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus-visible:border-[#16877F]"
                >
                  <option value="all">Tüm Durumlar</option>
                  <option value="pending">Beklemede</option>
                  <option value="in_progress">Devam Ediyor</option>
                  <option value="completed">Tamamlandı</option>
                  <option value="cancelled">İptal Edildi</option>
                </select>

                <select
                  aria-label="Öncelik filtresi"
                  value={priorityFilter}
                  onChange={(e) => {
                    setPriorityFilter(e.target.value);
                    setPage(1);
                  }}
                  className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus-visible:border-[#16877F]"
                >
                  <option value="all">Tüm Öncelikler</option>
                  <option value="low">Düşük</option>
                  <option value="medium">Orta</option>
                  <option value="high">Yüksek</option>
                  <option value="critical">Kritik</option>
                </select>

                <Button
                  type="button"
                  variant={onlyMine ? "default" : "outline"}
                  className={`h-11 rounded-xl px-3.5 ${
                    onlyMine
                      ? "bg-[#16877F] text-white hover:bg-[#127069]"
                      : "border-slate-200 bg-white text-slate-700"
                  }`}
                  onClick={() => {
                    setOnlyMine((prev) => !prev);
                    setPage(1);
                  }}
                >
                  Bana Atananlar
                </Button>
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {errorMessage && (
            <div
              className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
              role="alert"
            >
              {errorMessage}
            </div>
          )}

          {isLoading ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Görevler yükleniyor...
            </p>
          ) : filteredTasks.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Kriterlere uygun görev bulunamadı.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Görev</TableHead>
                  <TableHead>Atanan Kişi</TableHead>
                  <TableHead>Son Tarih</TableHead>
                  <TableHead>Öncelik</TableHead>
                  <TableHead>Durum</TableHead>
                  <TableHead className="text-right">İşlemler</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredTasks.map((task) => {
                  const isAssignedToCurrentUser =
                    currentUser?.id != null &&
                    task.assigned_to === currentUser.id;
                  const isOwnCreatedTask =
                    currentUser?.id != null &&
                    task.created_by === currentUser.id;
                  const canUpdateStatus =
                    task.status !== "cancelled" &&
                    (canManageTasks ||
                      isAssignedToCurrentUser ||
                      isOwnCreatedTask);
                  const canCommentOnTask =
                    canManageTasks ||
                    isAssignedToCurrentUser ||
                    isOwnCreatedTask;
                  const canEditOrCancel =
                    task.status !== "cancelled" &&
                    (canManageTasks || isOwnCreatedTask);

                  return (
                    <TableRow key={task.id}>
                      <TableCell className="min-w-[260px] max-w-md whitespace-normal align-top">
                        {canEditOrCancel ? (
                          <button
                            type="button"
                            onClick={() => openEditDialog(task)}
                            className="group w-full text-left focus:outline-none"
                            title="Görevi düzenlemek için tıklayın"
                          >
                            <div className="font-medium text-slate-900 transition group-hover:text-[#16877F] group-hover:underline">
                              {task.title}
                            </div>
                            {task.description && (
                              <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-500">
                                {task.description}
                              </p>
                            )}
                          </button>
                        ) : (
                          <div>
                            <div className="font-medium text-slate-900">
                              {task.title}
                            </div>
                            {task.description && (
                              <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-500">
                                {task.description}
                              </p>
                            )}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-sm text-slate-700">
                        {task.assigned_to_name ?? "Atanmamış"}
                      </TableCell>
                      <TableCell className="text-sm text-slate-600">
                        {task.due_date
                          ? new Date(`${task.due_date}T00:00:00`).toLocaleDateString(
                              "tr-TR"
                            )
                          : "—"}
                      </TableCell>
                      <TableCell>
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${getPriorityClassName(
                            task.priority
                          )}`}
                        >
                          {getPriorityLabel(task.priority)}
                        </span>
                      </TableCell>
                      <TableCell>
                        {canUpdateStatus ? (
                          <select
                            aria-label={`${task.title} durumu`}
                            disabled={updatingStatusTaskId === task.id}
                            value={task.status}
                            onChange={(e) =>
                              void handleQuickStatusChange(
                                task,
                                e.target.value as Exclude<
                                  TaskStatus,
                                  "cancelled"
                                >
                              )
                            }
                            className={`rounded-full border px-2 py-0.5 text-xs font-medium ${getStatusClassName(
                              task.status
                            )}`}
                          >
                            <option value="pending">Beklemede</option>
                            <option value="in_progress">Devam Ediyor</option>
                            <option value="completed">Tamamlandı</option>
                          </select>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${getStatusClassName(
                              task.status
                            )}`}
                          >
                            {task.status === "completed" && (
                              <CheckCircle2 className="size-3" />
                            )}
                            {getStatusLabel(task.status)}
                          </span>
                        )}
                        {task.accepted_at && (
                          <p className="mt-1 text-[11px] font-medium text-emerald-700">
                            {task.accepted_by_name ?? "Kullanıcı"} tarafından kabul edildi (
                            {new Date(task.accepted_at).toLocaleString("tr-TR", {
                              day: "2-digit",
                              month: "2-digit",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                            )
                          </p>
                        )}
                        {(task.progress_percent > 0 || task.status === "in_progress") && (
                          <div className="mt-1.5 flex items-center gap-2">
                            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-200">
                              <div
                                className="h-full rounded-full bg-[#16877F] transition-all"
                                style={{
                                  width: `${Math.min(100, Math.max(0, task.progress_percent ?? 0))}%`,
                                }}
                              />
                            </div>
                            <span className="text-[11px] font-semibold text-[#16877F]">
                              %{task.progress_percent ?? 0}
                            </span>
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1">
                          {task.status === "pending" && isAssignedToCurrentUser && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={updatingStatusTaskId === task.id}
                              onClick={() => void handleAcceptTask(task)}
                              className="mr-1 h-7 gap-1 border-teal-300 bg-teal-50/70 px-2.5 text-xs font-semibold text-[#16877F] hover:bg-teal-100"
                            >
                              <Check className="size-3.5" aria-hidden="true" />
                              Görevi Kabul Et
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setCommentsTask(task)}
                            title={
                              canCommentOnTask
                                ? "Yorumları görüntüle / ekle"
                                : "Yorumları görüntüle"
                            }
                          >
                            <MessageSquare className="mr-1 size-4" />
                            <span className="text-xs">
                              {task.comments_count}
                            </span>
                          </Button>

                          {canEditOrCancel && (
                            <>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => openEditDialog(task)}
                                title="Düzenle"
                              >
                                <Pencil className="size-4" />
                              </Button>
                              {task.status !== "completed" && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="text-red-600 hover:text-red-700"
                                  onClick={() => {
                                    setCancelErrorMessage("");
                                    setCancellingTask(task);
                                  }}
                                  title="İptal Et"
                                >
                                  <XCircle className="size-4" />
                                </Button>
                              )}
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
          <PaginationControls
            page={page}
            pageSize={20}
            totalCount={totalCount}
            onPageChange={setPage}
          />
        </CardContent>
      </Card>

      <TaskFormDialog
        key={`${editingTask?.id ?? "new"}-${isFormOpen ? "open" : "closed"}`}
        task={editingTask}
        assignees={assignees}
        lockAssigneeToUserId={!canManageTasks ? (currentUser?.id ?? null) : null}
        errorMessage={formErrorMessage}
        isOpen={isFormOpen}
        isSaving={isSaving}
        onOpenChange={setIsFormOpen}
        onSubmit={handleFormSubmit}
      />

      <TaskCancelDialog
        taskTitle={cancellingTask?.title ?? null}
        errorMessage={cancelErrorMessage}
        isCancelling={isCancelling}
        isOpen={cancellingTask !== null}
        onConfirm={handleConfirmCancel}
        onOpenChange={(open) => {
          if (!open) setCancellingTask(null);
        }}
      />

      <TaskCommentsDialog
        task={commentsTask}
        canComment={
          commentsTask !== null &&
          (canManageTasks ||
            commentsTask.assigned_to === currentUser?.id ||
            commentsTask.created_by === currentUser?.id)
        }
        isManager={canManageTasks}
        isOpen={commentsTask !== null}
        onOpenChange={(open) => {
          if (!open) setCommentsTask(null);
        }}
        onCommentAdded={handleCommentAdded}
        onCommentsSynced={(taskId, commentsCount, latestProgress) => {
          setTasks((prev) =>
            prev.map((item) =>
              item.id === taskId
                ? {
                    ...item,
                    comments_count: commentsCount,
                    ...(latestProgress !== null && latestProgress !== undefined
                      ? { progress_percent: latestProgress }
                      : {}),
                  }
                : item
            )
          );
          setCommentsTask((prev) =>
            prev && prev.id === taskId
              ? {
                  ...prev,
                  comments_count: commentsCount,
                  ...(latestProgress !== null && latestProgress !== undefined
                    ? { progress_percent: latestProgress }
                    : {}),
                }
              : prev
          );
        }}
      />
    </div>
  );
}
