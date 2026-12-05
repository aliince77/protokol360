"use client";

import axios from "axios";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  CheckCircle2,
  Pencil,
  Plus,
  Search,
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
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { clearAuthTokens, isAuthenticated } from "@/lib/auth";
import {
  createAgendaItem,
  deleteAgendaItem,
  getAgendasPage,
  toggleAgendaItem,
  updateAgendaItem,
  type AgendaItem,
  type AgendaItemPayload,
  type AgendaPriority,
} from "@/services/agendas";

type CompletionFilter = "pending" | "completed" | "all";

function toLocalInputValue(iso: string | null) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function getPriorityLabel(priority: AgendaPriority) {
  switch (priority) {
    case "low":
      return "Düşük";
    case "medium":
      return "Orta";
    case "high":
      return "Yüksek";
  }
}

function getPriorityClass(priority: AgendaPriority) {
  switch (priority) {
    case "low":
      return "bg-slate-100 text-slate-700 border-slate-200";
    case "medium":
      return "bg-blue-50 text-blue-700 border-blue-200";
    case "high":
      return "bg-amber-50 text-amber-800 border-amber-200";
  }
}

export default function AgendasPage() {
  const router = useRouter();
  const { user } = useCurrentUser();

  const [items, setItems] = useState<AgendaItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [search, setSearch] = useState("");
  const [completedFilter, setCompletedFilter] =
    useState<CompletionFilter>("pending");

  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [actionId, setActionId] = useState<number | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<AgendaItem | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startDatetime, setStartDatetime] = useState("");
  const [endDatetime, setEndDatetime] = useState("");
  const [priority, setPriority] = useState<AgendaPriority>("medium");
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const canManage =
    user?.role === "Sistem Yöneticisi" ||
    user?.role === "Kurum Yöneticisi" ||
    user?.role === "Özel Kalem";

  const refreshAgendas = useCallback(async () => {
    const res = await getAgendasPage({
      page,
      search: search.trim() || undefined,
      completed:
        completedFilter === "all"
          ? undefined
          : completedFilter === "completed",
    });
    setItems(res.results);
    setTotalCount(res.count);
  }, [page, search, completedFilter]);

  useEffect(() => {
    if (!isAuthenticated()) {
      router.replace("/auth/login");
      return;
    }

    let isMounted = true;
    getAgendasPage({
      page,
      search: search.trim() || undefined,
      completed:
        completedFilter === "all"
          ? undefined
          : completedFilter === "completed",
    })
      .then((res) => {
        if (!isMounted) return;
        setItems(res.results);
        setTotalCount(res.count);
        setErrorMessage("");
      })
      .catch((error: unknown) => {
        if (!isMounted) return;
        if (axios.isAxiosError(error) && error.response?.status === 401) {
          clearAuthTokens();
          router.replace("/auth/login");
          return;
        }
        setErrorMessage("Ajanda kayıtları yüklenemedi.");
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [page, search, completedFilter, router]);

  function openCreate() {
    const now = new Date();
    now.setMinutes(0, 0, 0);
    setEditingItem(null);
    setTitle("");
    setDescription("");
    setStartDatetime(toLocalInputValue(now.toISOString()));
    setEndDatetime("");
    setPriority("medium");
    setFormError("");
    setIsFormOpen(true);
  }

  function openEdit(item: AgendaItem) {
    setEditingItem(item);
    setTitle(item.title);
    setDescription(item.description ?? "");
    setStartDatetime(toLocalInputValue(item.start_datetime));
    setEndDatetime(toLocalInputValue(item.end_datetime));
    setPriority(item.priority);
    setFormError("");
    setIsFormOpen(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || !startDatetime) {
      setFormError("Başlık ve başlangıç zamanı zorunludur.");
      return;
    }
    setIsSaving(true);
    setFormError("");

    const payload: AgendaItemPayload = {
      title: title.trim(),
      description: description.trim(),
      start_datetime: new Date(startDatetime).toISOString(),
      end_datetime: endDatetime ? new Date(endDatetime).toISOString() : null,
      priority,
    };

    try {
      if (editingItem) {
        await updateAgendaItem(editingItem.id, payload);
      } else {
        await createAgendaItem(payload);
      }
      setIsFormOpen(false);
      await refreshAgendas();
    } catch {
      setFormError("Ajanda kaydı kaydedilemedi.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleToggle(item: AgendaItem) {
    setActionId(item.id);
    try {
      await toggleAgendaItem(item.id);
      await refreshAgendas();
    } finally {
      setActionId(null);
    }
  }

  async function handleDelete(item: AgendaItem) {
    setActionId(item.id);
    try {
      await deleteAgendaItem(item.id);
      await refreshAgendas();
    } finally {
      setActionId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Ajanda
          </h1>
          <p className="text-sm text-slate-600">
            Kurumsal programlar, hatırlatmalar ve yönetici ajanda kayıtları.
          </p>
        </div>

        {canManage && (
          <Button onClick={openCreate}>
            <Plus className="mr-2 size-4" />
            Yeni Ajanda Kaydı
          </Button>
        )}
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <CalendarDays className="size-4 text-[#16877F]" />
                Ajanda Listesi
              </CardTitle>
              <CardDescription>
                Toplam {totalCount.toLocaleString("tr-TR")} kayıt
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-slate-400" />
                <Input
                  className="pl-8"
                  placeholder="Ajanda ara..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
              </div>

              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                {(
                  [
                    { id: "pending", label: "Bekleyenler" },
                    { id: "completed", label: "Tamamlananlar" },
                    { id: "all", label: "Tümü" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setCompletedFilter(tab.id);
                      setPage(1);
                    }}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                      completedFilter === tab.id
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent className="px-0 pb-0">
          {errorMessage && (
            <div
              className="mx-6 mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
              role="alert"
            >
              {errorMessage}
            </div>
          )}

          {isLoading ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Ajanda kayıtları yükleniyor...
            </p>
          ) : items.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">
              Kriterlere uygun ajanda kaydı bulunamadı.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="px-6">Başlık</TableHead>
                  <TableHead>Tarih / Saat</TableHead>
                  <TableHead>Öncelik</TableHead>
                  <TableHead>Durum</TableHead>
                  {canManage && (
                    <TableHead className="px-6 text-right">İşlemler</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="max-w-xs px-6">
                      <div
                        className={`font-medium ${
                          item.completed
                            ? "text-slate-400 line-through"
                            : "text-slate-900"
                        }`}
                      >
                        {item.title}
                      </div>
                      {item.description && (
                        <p className="line-clamp-1 text-xs text-slate-500">
                          {item.description}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-slate-600">
                      <div>
                        {new Date(item.start_datetime).toLocaleString("tr-TR", {
                          dateStyle: "short",
                          timeStyle: "short",
                        })}
                      </div>
                      {item.end_datetime && (
                        <div className="text-slate-400">
                          Bitiş:{" "}
                          {new Date(item.end_datetime).toLocaleTimeString(
                            "tr-TR",
                            {
                              hour: "2-digit",
                              minute: "2-digit",
                            }
                          )}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${getPriorityClass(
                          item.priority
                        )}`}
                      >
                        {getPriorityLabel(item.priority)}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          item.completed
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {item.completed ? "Tamamlandı" : "Bekliyor"}
                      </span>
                    </TableCell>
                    {canManage && (
                      <TableCell className="px-6 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={actionId === item.id}
                            onClick={() => void handleToggle(item)}
                            title={
                              item.completed
                                ? "Beklemeye al"
                                : "Tamamlandı olarak işaretle"
                            }
                          >
                            <CheckCircle2 className="size-4 text-emerald-700" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={actionId === item.id}
                            onClick={() => openEdit(item)}
                            title="Düzenle"
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-red-600 hover:text-red-700"
                            disabled={actionId === item.id}
                            onClick={() => void handleDelete(item)}
                            title="Sil"
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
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

      <Dialog
        open={isFormOpen}
        onOpenChange={(open) => !isSaving && setIsFormOpen(open)}
      >
        <DialogContent className="sm:max-w-lg" showCloseButton={!isSaving}>
          <DialogHeader>
            <DialogTitle>
              {editingItem ? "Ajanda Kaydını Düzenle" : "Yeni Ajanda Kaydı"}
            </DialogTitle>
            <DialogDescription>
              Ajanda başlığı, tarih/saat ve öncelik bilgilerini belirleyin.
            </DialogDescription>
          </DialogHeader>

          <form className="space-y-4" onSubmit={(e) => void handleSubmit(e)}>
            <div className="space-y-1.5">
              <label
                htmlFor="agenda-item-title"
                className="text-sm font-medium text-slate-800"
              >
                Başlık
              </label>
              <Input
                id="agenda-item-title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Örn: Haftalık değerlendirme"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="agenda-item-start"
                  className="text-sm font-medium text-slate-800"
                >
                  Başlangıç
                </label>
                <Input
                  id="agenda-item-start"
                  type="datetime-local"
                  required
                  value={startDatetime}
                  onChange={(e) => setStartDatetime(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="agenda-item-end"
                  className="text-sm font-medium text-slate-800"
                >
                  Bitiş
                </label>
                <Input
                  id="agenda-item-end"
                  type="datetime-local"
                  value={endDatetime}
                  onChange={(e) => setEndDatetime(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="agenda-item-priority"
                className="text-sm font-medium text-slate-800"
              >
                Öncelik
              </label>
              <select
                id="agenda-item-priority"
                value={priority}
                onChange={(e) =>
                  setPriority(e.target.value as AgendaPriority)
                }
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
              >
                <option value="low">Düşük</option>
                <option value="medium">Orta</option>
                <option value="high">Yüksek</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="agenda-item-desc"
                className="text-sm font-medium text-slate-800"
              >
                Açıklama
              </label>
              <textarea
                id="agenda-item-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ajanda notları..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400"
              />
            </div>

            {formError && (
              <p className="text-sm text-red-700" role="alert">
                {formError}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isSaving}
                onClick={() => setIsFormOpen(false)}
              >
                Vazgeç
              </Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving
                  ? "Kaydediliyor..."
                  : editingItem
                    ? "Güncelle"
                    : "Kaydet"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
