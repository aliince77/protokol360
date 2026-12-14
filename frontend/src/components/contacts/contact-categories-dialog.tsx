"use client";

import axios from "axios";
import { useEffect, useState, type FormEvent } from "react";
import { Check, Pencil, Plus, Tag, Trash2, X } from "lucide-react";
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
import { normalizeTurkishTitle } from "@/lib/text";
import {
  createContactCategory,
  deleteContactCategory,
  getContactCategories,
  updateContactCategory,
  type ContactCategoryItem,
} from "@/services/contacts";

interface ContactCategoriesDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged: () => Promise<void> | void;
}

function getApiErrorMessage(error: unknown, fallback: string): string {
  if (!axios.isAxiosError(error)) {
    return fallback;
  }
  const data = error.response?.data;
  if (!data || typeof data !== "object") {
    return fallback;
  }
  if ("detail" in data && typeof data.detail === "string") {
    return data.detail;
  }
  if ("name" in data) {
    const val = data.name;
    if (Array.isArray(val) && typeof val[0] === "string") {
      return val[0];
    }
    if (typeof val === "string") {
      return val;
    }
  }
  return fallback;
}

export function ContactCategoriesDialog({
  isOpen,
  onOpenChange,
  onChanged,
}: ContactCategoriesDialogProps) {
  const [categories, setCategories] = useState<ContactCategoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingName, setEditingName] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function loadCategories() {
    setIsLoading(true);
    setErrorMessage("");
    try {
      const list = await getContactCategories();
      setCategories(
        [...list].sort((a, b) => a.name.localeCompare(b.name, "tr-TR"))
      );
    } catch (error) {
      setErrorMessage(
        getApiErrorMessage(error, "Kategoriler yüklenemedi. Lütfen tekrar deneyin.")
      );
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    if (!isOpen) return;
    const t = window.setTimeout(() => {
      setNewName("");
      setEditingId(null);
      setEditingName("");
      setConfirmDeleteId(null);
      setErrorMessage("");
      void loadCategories();
    }, 0);
    return () => window.clearTimeout(t);
  }, [isOpen]);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formatted = normalizeTurkishTitle(newName);
    if (!formatted) {
      setErrorMessage("Kategori adı boş olamaz.");
      return;
    }
    setIsBusy(true);
    setErrorMessage("");
    try {
      const created = await createContactCategory(formatted);
      setCategories((prev) =>
        [...prev, created].sort((a, b) => a.name.localeCompare(b.name, "tr-TR"))
      );
      setNewName("");
      await onChanged();
    } catch (error) {
      setErrorMessage(
        getApiErrorMessage(error, "Kategori eklenemedi.")
      );
    } finally {
      setIsBusy(false);
    }
  }

  async function handleSaveEdit(id: number) {
    const formatted = normalizeTurkishTitle(editingName);
    if (!formatted) {
      setErrorMessage("Kategori adı boş olamaz.");
      return;
    }
    setIsBusy(true);
    setErrorMessage("");
    try {
      const updated = await updateContactCategory(id, formatted);
      setCategories((prev) =>
        prev
          .map((cat) => (cat.id === id ? updated : cat))
          .sort((a, b) => a.name.localeCompare(b.name, "tr-TR"))
      );
      setEditingId(null);
      setEditingName("");
      await onChanged();
    } catch (error) {
      setErrorMessage(
        getApiErrorMessage(error, "Kategori güncellenemedi.")
      );
    } finally {
      setIsBusy(false);
    }
  }

  async function handleDelete(id: number) {
    setIsBusy(true);
    setErrorMessage("");
    try {
      await deleteContactCategory(id);
      setCategories((prev) => prev.filter((cat) => cat.id !== id));
      setConfirmDeleteId(null);
      await onChanged();
    } catch (error) {
      setErrorMessage(
        getApiErrorMessage(error, "Kategori silinemedi.")
      );
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Tag className="size-5 text-[#16877F]" aria-hidden="true" />
            Rehber Kategorileri
          </DialogTitle>
          <DialogDescription>
            Kategorileri ekleyin, düzenleyin veya silin. Bir kategori
            silindiğinde bağlı kişilerin sadece kategori alanı temizlenir.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleCreate} className="flex items-center gap-2">
          <Input
            aria-label="Yeni kategori adı"
            maxLength={100}
            placeholder="Yeni kategori adı (örn. Mütevelli Heyeti)..."
            value={newName}
            disabled={isBusy}
            onChange={(e) => {
              setNewName(e.target.value);
              setErrorMessage("");
            }}
          />
          <Button type="submit" disabled={isBusy || !newName.trim()} className="shrink-0 gap-1.5">
            <Plus className="size-4" aria-hidden="true" />
            Ekle
          </Button>
        </form>

        {errorMessage && (
          <p
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            {errorMessage}
          </p>
        )}

        <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white">
          {isLoading ? (
            <p className="p-4 text-center text-sm text-slate-500">
              Kategoriler yükleniyor...
            </p>
          ) : categories.length === 0 ? (
            <p className="p-4 text-center text-sm text-slate-500">
              Henüz kayıtlı kategori bulunmuyor.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {categories.map((category) => {
                const isEditing = editingId === category.id;
                const isConfirmingDelete = confirmDeleteId === category.id;

                return (
                  <li
                    key={category.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 hover:bg-slate-50/70"
                  >
                    {isEditing ? (
                      <div className="flex flex-1 items-center gap-1.5">
                        <Input
                          aria-label="Kategori adını düzenle"
                          className="h-8 text-sm"
                          maxLength={100}
                          value={editingName}
                          disabled={isBusy}
                          autoFocus
                          onChange={(e) => setEditingName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void handleSaveEdit(category.id);
                            } else if (e.key === "Escape") {
                              setEditingId(null);
                              setEditingName("");
                            }
                          }}
                        />
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          disabled={isBusy}
                          aria-label="Kaydet"
                          onClick={() => void handleSaveEdit(category.id)}
                        >
                          <Check className="size-4 text-emerald-600" />
                        </Button>
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          disabled={isBusy}
                          aria-label="İptal"
                          onClick={() => {
                            setEditingId(null);
                            setEditingName("");
                          }}
                        >
                          <X className="size-4 text-slate-500" />
                        </Button>
                      </div>
                    ) : isConfirmingDelete ? (
                      <div className="flex flex-1 flex-wrap items-center justify-between gap-2 rounded-lg bg-rose-50 px-2.5 py-1.5">
                        <span className="text-xs text-rose-800">
                          <strong>{category.name}</strong> silinsin mi?
                          {category.contact_count > 0
                            ? ` (${category.contact_count} kişi kategorisiz kalacak)`
                            : ""}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            className="h-7 px-2 text-xs"
                            disabled={isBusy}
                            onClick={() => void handleDelete(category.id)}
                          >
                            Evet, Sil
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            Vazgeç
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="truncate text-sm font-medium text-slate-800">
                            {category.name}
                          </span>
                          <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                            {category.contact_count} kişi
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-0.5">
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            disabled={isBusy}
                            aria-label={`${category.name} kategorisini düzenle`}
                            onClick={() => {
                              setConfirmDeleteId(null);
                              setEditingId(category.id);
                              setEditingName(category.name);
                              setErrorMessage("");
                            }}
                          >
                            <Pencil className="size-3.5 text-slate-600" />
                          </Button>
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            disabled={isBusy}
                            aria-label={`${category.name} kategorisini sil`}
                            onClick={() => {
                              setEditingId(null);
                              setConfirmDeleteId(category.id);
                              setErrorMessage("");
                            }}
                          >
                            <Trash2 className="size-3.5 text-red-600" />
                          </Button>
                        </div>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Kapat
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
