"use client";

import { useState, type FormEvent } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import type {
  Contact,
  ContactOptions,
  ContactPayload,
} from "@/services/contacts";

interface ContactFormDialogProps {
  contact: Contact | null;
  errorMessage: string;
  isOpen: boolean;
  isSaving: boolean;
  options: ContactOptions;
  onOpenChange: (open: boolean) => void;
  onSave: (payload: ContactPayload) => Promise<void>;
}

interface ContactFormState {
  first_name: string;
  last_name: string;
  title: string;
  email: string;
  phone: string;
  mobile_phone: string;
  notes: string;
  is_favorite: boolean;
  is_active: boolean;
  category: string;
  institution: string;
}

function getInitialValues(contact: Contact | null): ContactFormState {
  return {
    first_name: contact?.first_name ?? "",
    last_name: contact?.last_name ?? "",
    title: contact?.title ?? "",
    email: contact?.email ?? "",
    phone: contact?.phone ?? "",
    mobile_phone: contact?.mobile_phone ?? "",
    notes: contact?.notes ?? "",
    is_favorite: contact?.is_favorite ?? false,
    is_active: contact?.is_active ?? true,
    category: contact?.category?.toString() ?? "",
    institution: contact?.institution?.toString() ?? "",
  };
}

function getNullableValue(value: string) {
  return value.trim() || null;
}

export function ContactFormDialog({
  contact,
  errorMessage,
  isOpen,
  isSaving,
  options,
  onOpenChange,
  onSave,
}: ContactFormDialogProps) {
  const [values, setValues] = useState<ContactFormState>(() =>
    getInitialValues(contact)
  );
  const [validationMessage, setValidationMessage] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const firstName = values.first_name.trim();

    if (!firstName) {
      setValidationMessage("Ad alanı zorunludur.");
      return;
    }

    setValidationMessage("");
    void onSave({
      first_name: firstName,
      last_name: getNullableValue(values.last_name),
      title: getNullableValue(values.title),
      email: getNullableValue(values.email),
      phone: getNullableValue(values.phone),
      mobile_phone: getNullableValue(values.mobile_phone),
      notes: getNullableValue(values.notes),
      is_favorite: values.is_favorite,
      is_active: values.is_active,
      category: values.category ? Number(values.category) : null,
      institution: values.institution ? Number(values.institution) : null,
    });
  }

  function updateTextField(
    field: Exclude<keyof ContactFormState, "is_favorite" | "is_active">,
    value: string
  ) {
    setValues((current) => ({ ...current, [field]: value }));
    setValidationMessage("");
  }

  function handleOpenChange(open: boolean) {
    if (!isSaving) {
      onOpenChange(open);
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent
        className="flex max-h-[90vh] flex-col overflow-hidden sm:max-w-2xl"
        showCloseButton={!isSaving}
      >
        <DialogHeader className="shrink-0">
          <DialogTitle>
            {contact ? "Kişi bilgilerini düzenle" : "Yeni kişi ekle"}
          </DialogTitle>
          <DialogDescription>
            Rehber kaydının iletişim ve kurum bilgilerini girin.
          </DialogDescription>
        </DialogHeader>

        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={handleSubmit}
        >
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto py-1 pr-1">
            <div className="grid gap-4 sm:grid-cols-2">
              <label
                className="space-y-2 text-sm font-medium text-slate-700"
                htmlFor="contact-first-name"
              >
                <span>Ad <span className="text-red-600">*</span></span>
                <Input
                  autoComplete="given-name"
                  id="contact-first-name"
                  maxLength={100}
                  onChange={(event) =>
                    updateTextField("first_name", event.target.value)
                  }
                  required
                  value={values.first_name}
                />
              </label>

              <label
                className="space-y-2 text-sm font-medium text-slate-700"
                htmlFor="contact-last-name"
              >
                <span>Soyad</span>
                <Input
                  autoComplete="family-name"
                  id="contact-last-name"
                  maxLength={100}
                  onChange={(event) =>
                    updateTextField("last_name", event.target.value)
                  }
                  value={values.last_name}
                />
              </label>

              <label
                className="space-y-2 text-sm font-medium text-slate-700"
                htmlFor="contact-title"
              >
                <span>Ünvan</span>
                <Input
                  id="contact-title"
                  maxLength={100}
                  onChange={(event) =>
                    updateTextField("title", event.target.value)
                  }
                  value={values.title}
                />
              </label>

              <label
                className="space-y-2 text-sm font-medium text-slate-700"
                htmlFor="contact-email"
              >
                <span>E-posta</span>
                <Input
                  autoComplete="email"
                  id="contact-email"
                  maxLength={254}
                  onChange={(event) =>
                    updateTextField("email", event.target.value)
                  }
                  type="email"
                  value={values.email}
                />
              </label>

              <label
                className="space-y-2 text-sm font-medium text-slate-700"
                htmlFor="contact-phone"
              >
                <span>Telefon</span>
                <Input
                  autoComplete="tel"
                  id="contact-phone"
                  maxLength={20}
                  onChange={(event) =>
                    updateTextField("phone", event.target.value)
                  }
                  type="tel"
                  value={values.phone}
                />
              </label>

              <label
                className="space-y-2 text-sm font-medium text-slate-700"
                htmlFor="contact-mobile-phone"
              >
                <span>Cep telefonu</span>
                <Input
                  autoComplete="tel-national"
                  id="contact-mobile-phone"
                  maxLength={20}
                  onChange={(event) =>
                    updateTextField("mobile_phone", event.target.value)
                  }
                  type="tel"
                  value={values.mobile_phone}
                />
              </label>

              <label
                className="space-y-2 text-sm font-medium text-slate-700"
                htmlFor="contact-institution"
              >
                <span>Kurum</span>
                <select
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-none transition focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  id="contact-institution"
                  onChange={(event) =>
                    updateTextField("institution", event.target.value)
                  }
                  value={values.institution}
                >
                  <option value="">Kurum seçin</option>
                  {options.institutions.map((institution) => (
                    <option key={institution.id} value={institution.id}>
                      {institution.name}
                      {institution.is_active === false ? " (Pasif)" : ""}
                    </option>
                  ))}
                </select>
              </label>

              <label
                className="space-y-2 text-sm font-medium text-slate-700"
                htmlFor="contact-category"
              >
                <span>Kategori</span>
                <select
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-none transition focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  id="contact-category"
                  onChange={(event) =>
                    updateTextField("category", event.target.value)
                  }
                  value={values.category}
                >
                  <option value="">Kategori seçin</option>
                  {options.categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label
              className="block space-y-2 text-sm font-medium text-slate-700"
              htmlFor="contact-notes"
            >
              <span>Notlar</span>
              <textarea
                className="min-h-24 w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-800 outline-none transition placeholder:text-slate-400 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                id="contact-notes"
                onChange={(event) =>
                  updateTextField("notes", event.target.value)
                }
                value={values.notes}
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-3">
                <input
                  checked={values.is_favorite}
                  className="mt-1 size-4 accent-[#16877F]"
                  onChange={(event) =>
                    setValues((current) => ({
                      ...current,
                      is_favorite: event.target.checked,
                    }))
                  }
                  type="checkbox"
                />
                <span>
                  <span className="block text-sm font-medium text-slate-800">
                    Favori kişi
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500">
                    Bu kişiyi favori listenizde öne çıkarın.
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-3">
                <input
                  checked={values.is_active}
                  className="mt-1 size-4 accent-[#16877F]"
                  onChange={(event) =>
                    setValues((current) => ({
                      ...current,
                      is_active: event.target.checked,
                    }))
                  }
                  type="checkbox"
                />
                <span>
                  <span className="block text-sm font-medium text-slate-800">
                    Aktif kayıt
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500">
                    Pasif kişiler silinmeden rehberde tutulur.
                  </span>
                </span>
              </label>
            </div>

            {(validationMessage || errorMessage) && (
              <p className="text-sm text-red-700" role="alert">
                {validationMessage || errorMessage}
              </p>
            )}
          </div>

          <DialogFooter className="mx-0 mb-0 mt-4 shrink-0 rounded-none border-t border-slate-100 bg-transparent px-0 pt-4 pb-0">
            <Button
              disabled={isSaving}
              onClick={() => onOpenChange(false)}
              type="button"
              variant="outline"
            >
              Vazgeç
            </Button>
            <Button disabled={isSaving} type="submit">
              {isSaving ? "Kaydediliyor..." : contact ? "Değişiklikleri kaydet" : "Kişiyi ekle"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
