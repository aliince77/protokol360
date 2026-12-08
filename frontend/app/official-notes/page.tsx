"use client";

import axios from "axios";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  BellRing,
  CheckCircle2,
  Pencil,
  Pin,
  Plus,
  Search,
  StickyNote,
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
import { useCurrentUser } from "@/components/layout/current-user-context";
import { clearAuthTokens, isAuthenticated } from "@/lib/auth";
import {
  createOfficialNote,
  deleteOfficialNote,
  getOfficialNotesPage,
  toggleOfficialNotePin,
  toggleOfficialNoteResolve,
  updateOfficialNote,
  type OfficialNote,
  type OfficialNotePayload,
  type OfficialNotePriority,
} from "@/services/official-notes";

type ResolvedFilter = "pending" | "resolved" | "all";

function toLocalInputValue(iso: string | null) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

export default function OfficialNotesPage() {
  const router = useRouter();
  const { user } = useCurrentUser();

  const [notes, setNotes] = useState<OfficialNote[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [search, setSearch] = useState("");
  const [resolvedFilter, setResolvedFilter] =
    useState<ResolvedFilter>("pending");
  const [onlyUrgent, setOnlyUrgent] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [actionId, setActionId] = useState<number | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<OfficialNote | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [priority, setPriority] = useState<OfficialNotePriority>("normal");
  const [remindAt, setRemindAt] = useState("");
  const [isPinned, setIsPinned] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const canManage =
    user?.role === "Sistem Yöneticisi" ||
    user?.role === "Kurum Yöneticisi" ||
    user?.role === "Kurum Sistem Admini" ||
    user?.role === "Özel Kalem";

  const loadNotes = useCallback(async () => {
    const res = await getOfficialNotesPage({
      page,
      search: search.trim() || undefined,
      priority: onlyUrgent ? "urgent" : undefined,
      is_resolved:
        resolvedFilter === "all"
          ? undefined
          : resolvedFilter === "resolved",
    });
    setNotes(res.results);
    setTotalCount(res.count);
    setErrorMessage("");
  }, [page, search, onlyUrgent, resolvedFilter]);

  useEffect(() => {
    if (!isAuthenticated()) {
      router.replace("/auth/login");
      return;
    }

    let isMounted = true;
    getOfficialNotesPage({
      page,
      search: search.trim() || undefined,
      priority: onlyUrgent ? "urgent" : undefined,
      is_resolved:
        resolvedFilter === "all"
          ? undefined
          : resolvedFilter === "resolved",
    })
      .then((res) => {
        if (!isMounted) return;
        setNotes(res.results);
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
        setErrorMessage("Makam notları yüklenemedi.");
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [page, search, onlyUrgent, resolvedFilter, router]);

  function openCreate() {
    setEditingNote(null);
    setTitle("");
    setContent("");
    setPriority("normal");
    setRemindAt("");
    setIsPinned(false);
    setFormError("");
    setIsFormOpen(true);
  }

  function openEdit(note: OfficialNote) {
    setEditingNote(note);
    setTitle(note.title);
    setContent(note.content);
    setPriority(note.priority);
    setRemindAt(toLocalInputValue(note.remind_at));
    setIsPinned(note.is_pinned);
    setFormError("");
    setIsFormOpen(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || !content.trim()) {
      setFormError("Başlık ve not içeriği zorunludur.");
      return;
    }
    setIsSaving(true);
    setFormError("");

    const payload: OfficialNotePayload = {
      title: title.trim(),
      content: content.trim(),
      priority,
      is_pinned: isPinned,
      remind_at: remindAt ? new Date(remindAt).toISOString() : null,
    };

    try {
      if (editingNote) {
        await updateOfficialNote(editingNote.id, payload);
      } else {
        await createOfficialNote(payload);
      }
      setIsFormOpen(false);
      await loadNotes();
    } catch {
      setFormError("Makam notu kaydedilemedi.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleTogglePin(note: OfficialNote) {
    setActionId(note.id);
    try {
      await toggleOfficialNotePin(note.id);
      await loadNotes();
    } finally {
      setActionId(null);
    }
  }

  async function handleToggleResolve(note: OfficialNote) {
    setActionId(note.id);
    try {
      await toggleOfficialNoteResolve(note.id);
      await loadNotes();
    } finally {
      setActionId(null);
    }
  }

  async function handleDelete(note: OfficialNote) {
    setActionId(note.id);
    try {
      await deleteOfficialNote(note.id);
      await loadNotes();
    } finally {
      setActionId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Notlar ve Hatırlatmalar
          </h1>
          <p className="text-sm text-slate-600">
            Kurum içi notlar, acil hatırlatmalar, toplantı ve brifing maddeleri.
          </p>
        </div>

        {Boolean(user) && (
          <Button onClick={openCreate}>
            <Plus className="mr-2 size-4" />
            Yeni Not / Hatırlatma
          </Button>
        )}
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <StickyNote className="size-4 text-[#C5A66A]" />
                Notlar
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
                  placeholder="Notlarda ara..."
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
                    { id: "resolved", label: "İletilenler" },
                    { id: "all", label: "Tümü" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setResolvedFilter(tab.id);
                      setPage(1);
                    }}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                      resolvedFilter === tab.id
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <Button
                type="button"
                size="sm"
                variant={onlyUrgent ? "destructive" : "outline"}
                onClick={() => {
                  setOnlyUrgent((prev) => !prev);
                  setPage(1);
                }}
              >
                <BellRing className="mr-1.5 size-3.5" />
                Acil
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-3">
          {errorMessage && (
            <div
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
              role="alert"
            >
              {errorMessage}
            </div>
          )}

          {isLoading ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Makam notları yükleniyor...
            </p>
          ) : notes.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">
              Seçili kriterlere uygun makam notu bulunmuyor.
            </p>
          ) : (
            <div className="grid gap-3">
              {notes.map((note) => (
                <div
                  key={note.id}
                  className={`rounded-xl border p-4 transition-colors ${
                    note.is_resolved
                      ? "border-slate-200/70 bg-slate-50/70 opacity-75"
                      : note.priority === "urgent"
                        ? "border-red-200 bg-red-50/30"
                        : note.is_pinned
                          ? "border-amber-200 bg-amber-50/30"
                          : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {note.is_pinned && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                            <Pin className="size-3" />
                            Sabitli
                          </span>
                        )}
                        {note.priority === "urgent" && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700">
                            <BellRing className="size-3" />
                            Acil
                          </span>
                        )}
                        {note.is_resolved && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                            <CheckCircle2 className="size-3" />
                            İletildi
                          </span>
                        )}
                        <h3
                          className={`text-base font-semibold ${
                            note.is_resolved
                              ? "text-slate-500 line-through"
                              : "text-slate-900"
                          }`}
                        >
                          {note.title}
                        </h3>
                      </div>

                      <p className="whitespace-pre-wrap text-sm text-slate-700">
                        {note.content}
                      </p>

                      <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-slate-500">
                        <span>Ekleyen: {note.created_by_name ?? "Kullanıcı"}</span>
                        {note.remind_at && (
                          <span className="font-medium text-[#16877F]">
                            Hatırlatma:{" "}
                            {new Date(note.remind_at).toLocaleString("tr-TR", {
                              dateStyle: "short",
                              timeStyle: "short",
                            })}
                          </span>
                        )}
                      </div>
                    </div>

                    {(canManage || note.created_by === user?.id) && (
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          size="sm"
                          variant={note.is_pinned ? "secondary" : "ghost"}
                          disabled={actionId === note.id}
                          onClick={() => void handleTogglePin(note)}
                          title={note.is_pinned ? "Sabitlemeyi kaldır" : "Sabitle"}
                        >
                          <Pin className="size-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant={note.is_resolved ? "secondary" : "ghost"}
                          disabled={actionId === note.id}
                          onClick={() => void handleToggleResolve(note)}
                          title={
                            note.is_resolved
                              ? "Tekrar beklemeye al"
                              : "İletildi olarak işaretle"
                          }
                        >
                          <CheckCircle2 className="size-4 text-emerald-700" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={actionId === note.id}
                          onClick={() => openEdit(note)}
                          title="Düzenle"
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-red-600 hover:text-red-700"
                          disabled={actionId === note.id}
                          onClick={() => void handleDelete(note)}
                          title="Sil"
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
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
              {editingNote ? "Not / Hatırlatmayı Düzenle" : "Yeni Not / Hatırlatma"}
            </DialogTitle>
            <DialogDescription>
              Kurum içi not, hatırlatma veya gündem maddesini kaydedin.
            </DialogDescription>
          </DialogHeader>

          <form className="space-y-4" onSubmit={(e) => void handleSubmit(e)}>
            <div className="space-y-1.5">
              <label
                htmlFor="note-title"
                className="text-sm font-medium text-slate-800"
              >
                Başlık
              </label>
              <Input
                id="note-title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Örn: Kaymakam Bey'e Hatırlat"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="note-content"
                className="text-sm font-medium text-slate-800"
              >
                Not İçeriği
              </label>
              <textarea
                id="note-content"
                rows={4}
                required
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Yarın saat 14:00 Muhtarlar toplantısında su deposu konusu gündeme alınacak."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="note-priority"
                  className="text-sm font-medium text-slate-800"
                >
                  Öncelik
                </label>
                <select
                  id="note-priority"
                  value={priority}
                  onChange={(e) =>
                    setPriority(e.target.value as OfficialNotePriority)
                  }
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
                >
                  <option value="normal">Normal</option>
                  <option value="urgent">Acil</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="note-remind"
                  className="text-sm font-medium text-slate-800"
                >
                  Hatırlatma Zamanı
                </label>
                <Input
                  id="note-remind"
                  type="datetime-local"
                  value={remindAt}
                  onChange={(e) => setRemindAt(e.target.value)}
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={isPinned}
                onChange={(e) => setIsPinned(e.target.checked)}
                className="size-4 accent-[#16877F]"
              />
              Üstte sabitle
            </label>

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
                {isSaving ? "Kaydediliyor..." : editingNote ? "Güncelle" : "Kaydet"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
