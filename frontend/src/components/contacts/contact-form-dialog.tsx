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
  ContactOption,
  ContactOptionType,
  ContactOptions,
  ContactPayload,
} from "@/services/contacts";

interface ContactFormDialogProps {
  contact: Contact | null;
  errorMessage: string;
  isOpen: boolean;
  isSaving: boolean;
  canCreateInstitution: boolean;
  canAssignOwnerInstitution: boolean;
  options: ContactOptions;
  titleOptions: string[];
  onOpenChange: (open: boolean) => void;
  onCreateOption: (
    type: ContactOptionType,
    name: string
  ) => Promise<ContactOption>;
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
  owner_institution: string;
}

function normalizeFirstName(value: string) {
  return value
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("tr-TR")
    .split(/([\s'-]+)/)
    .map((part) =>
      /^[\s'-]+$/.test(part)
        ? part
        : part.charAt(0).toLocaleUpperCase("tr-TR") + part.slice(1)
    )
    .join("");
}

function normalizeLastName(value: string) {
  return value.trim().replace(/\s+/g, " ").toLocaleUpperCase("tr-TR");
}

function getInitialValues(contact: Contact | null): ContactFormState {
  return {
    first_name: normalizeFirstName(contact?.first_name ?? ""),
    last_name: normalizeLastName(contact?.last_name ?? ""),
    title: contact?.title?.trim() ?? "",
    email: contact?.email ?? "",
    phone: contact?.phone ?? "",
    mobile_phone: contact?.mobile_phone ?? "",
    notes: contact?.notes ?? "",
    is_favorite: contact?.is_favorite ?? false,
    is_active: contact?.is_active ?? true,
    category: contact?.category?.toString() ?? "",
    institution: contact?.institution?.toString() ?? "",
    owner_institution: contact?.owner_institution?.toString() ?? "",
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
  canCreateInstitution,
  canAssignOwnerInstitution,
  options,
  titleOptions,
  onOpenChange,
  onCreateOption,
  onSave,
}: ContactFormDialogProps) {
  const [values, setValues] = useState<ContactFormState>(() =>
    getInitialValues(contact)
  );
  const [validationMessage, setValidationMessage] = useState("");
  const [isCustomTitle, setIsCustomTitle] = useState(false);
  const [newOptionType, setNewOptionType] = useState<ContactOptionType | null>(
    null
  );
  const [newOptionName, setNewOptionName] = useState("");
  const [optionError, setOptionError] = useState("");
  const [isCreatingOption, setIsCreatingOption] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const firstName = values.first_name.trim();

    if (!firstName) {
      setValidationMessage("Ad alanı zorunludur.");
      return;
    }

    setValidationMessage("");
    void onSave({
      first_name: normalizeFirstName(firstName),
      last_name: getNullableValue(normalizeLastName(values.last_name)),
      title: getNullableValue(values.title),
      email: getNullableValue(values.email),
      phone: getNullableValue(values.phone),
      mobile_phone: getNullableValue(values.mobile_phone),
      notes: getNullableValue(values.notes),
      is_favorite: values.is_favorite,
      is_active: values.is_active,
      category: values.category ? Number(values.category) : null,
      institution: values.institution ? Number(values.institution) : null,
      ...(canAssignOwnerInstitution
        ? {
            owner_institution: values.owner_institution
              ? Number(values.owner_institution)
              : null,
          }
        : {}),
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
    if (!isSaving && !isCreatingOption) {
      onOpenChange(open);
    }
  }

  async function handleCreateOption() {
    if (!newOptionType) {
      return;
    }

    const name = newOptionName.trim();
    if (!name) {
      setOptionError("Yeni kayıt adı zorunludur.");
      return;
    }

    setIsCreatingOption(true);
    setOptionError("");
    try {
      const option = await onCreateOption(newOptionType, name);
      updateTextField(newOptionType, option.id.toString());
      setNewOptionType(null);
      setNewOptionName("");
    } catch (error: unknown) {
      setOptionError(
        error instanceof Error
          ? error.message
          : "Yeni kayıt eklenemedi. Lütfen tekrar deneyin."
      );
    } finally {
      setIsCreatingOption(false);
    }
  }

  function renderOptionCreator(type: ContactOptionType, label: string) {
    return (
      <div className="space-y-2">
        <button
          className="text-xs font-semibold text-[#16877F] transition hover:text-[#116d66] disabled:opacity-50"
          disabled={isSaving || isCreatingOption}
          onClick={() => {
            setNewOptionType(type);
            setNewOptionName("");
            setOptionError("");
          }}
          type="button"
        >
          + Yeni {label.toLocaleLowerCase("tr-TR")} ekle
        </button>
        {newOptionType === type && (
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex gap-2">
              <Input
                autoFocus
                aria-label={`Yeni ${label.toLocaleLowerCase("tr-TR")} adı`}
                maxLength={type === "category" ? 100 : 255}
                onChange={(event) => setNewOptionName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void handleCreateOption();
                  }
                }}
                placeholder={`${label} adını girin`}
                value={newOptionName}
              />
              <Button
                disabled={isSaving || isCreatingOption}
                onClick={() => void handleCreateOption()}
                type="button"
                variant="secondary"
              >
                {isCreatingOption ? "Ekleniyor..." : "Ekle"}
              </Button>
            </div>
            <button
              className="text-xs text-slate-500 hover:text-slate-700"
              disabled={isCreatingOption}
              onClick={() => {
                setNewOptionType(null);
                setOptionError("");
              }}
              type="button"
            >
              Vazgeç
            </button>
            {optionError && (
              <p className="text-sm text-red-700" role="alert">
                {optionError}
              </p>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent
        className="flex max-h-[90vh] flex-col overflow-hidden sm:max-w-2xl"
        showCloseButton={!isSaving && !isCreatingOption}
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
                  onBlur={(event) =>
                    updateTextField(
                      "first_name",
                      normalizeFirstName(event.target.value)
                    )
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
                  onBlur={(event) =>
                    updateTextField(
                      "last_name",
                      normalizeLastName(event.target.value)
                    )
                  }
                  value={values.last_name}
                />
              </label>

              <div className="space-y-2">
                <label
                  className="block space-y-2 text-sm font-medium text-slate-700"
                  htmlFor="contact-title"
                >
                  <span>Ünvan</span>
                  <select
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-none transition focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                    id="contact-title"
                    onChange={(event) => {
                      const value = event.target.value;
                      setIsCustomTitle(value === "__custom__");
                      if (value !== "__custom__") {
                        updateTextField("title", value);
                      }
                    }}
                    value={isCustomTitle ? "__custom__" : values.title}
                  >
                    <option value="">Ünvan seçin</option>
                    {titleOptions.map((title) => (
                      <option key={title} value={title}>
                        {title}
                      </option>
                    ))}
                    <option value="__custom__">
                      Listede yok, yeni ünvan gir
                    </option>
                  </select>
                </label>
                {isCustomTitle && (
                  <div className="space-y-1">
                    <Input
                      aria-label="Yeni ünvan"
                      autoFocus
                      maxLength={100}
                      onChange={(event) =>
                        updateTextField("title", event.target.value)
                      }
                      placeholder="Ünvanı yazın"
                      value={values.title}
                    />
                    <button
                      className="text-xs font-medium text-[#16877F] hover:text-[#116d66]"
                      onClick={() => {
                        setIsCustomTitle(false);
                        updateTextField("title", "");
                      }}
                      type="button"
                    >
                      Listeden seç
                    </button>
                  </div>
                )}
              </div>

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

              <div className="space-y-2">
                <label
                  className="block space-y-2 text-sm font-medium text-slate-700"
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
                {canCreateInstitution &&
                  renderOptionCreator("institution", "Kurum")}
              </div>

              {canAssignOwnerInstitution && (
                <label
                  className="space-y-2 text-sm font-medium text-slate-700"
                  htmlFor="contact-owner-institution"
                >
                  <span>Kayıt sahibi kurum</span>
                  <select
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-none transition focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                    id="contact-owner-institution"
                    onChange={(event) =>
                      updateTextField("owner_institution", event.target.value)
                    }
                    value={values.owner_institution}
                  >
                    <option value="">Yalnızca Sistem Yöneticisi</option>
                    {options.institutions.map((institution) => (
                      <option key={institution.id} value={institution.id}>
                        {institution.name}
                        {institution.is_active === false ? " (Pasif)" : ""}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div className="space-y-2">
                <label
                  className="block space-y-2 text-sm font-medium text-slate-700"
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
                {renderOptionCreator("category", "Kategori")}
              </div>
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
              disabled={isSaving || isCreatingOption}
              onClick={() => onOpenChange(false)}
              type="button"
              variant="outline"
            >
              Vazgeç
            </Button>
            <Button disabled={isSaving || isCreatingOption} type="submit">
              {isSaving ? "Kaydediliyor..." : contact ? "Değişiklikleri kaydet" : "Kişiyi ekle"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
