"use client";

import { useState, type FormEvent } from "react";
import { Building2, FileText, Phone, UserRound } from "lucide-react";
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
import { formatPhoneNumber } from "@/lib/phone";
import { normalizeTurkishTitle, normalizeTurkishUpper } from "@/lib/text";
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
  canAssignOwnerInstitution: boolean;
  options: ContactOptions;
  titleOptions: string[];
  institutionSuggestions?: string[];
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
  institution_name: string;
  owner_institution: string;
}

function getInitialValues(contact: Contact | null): ContactFormState {
  return {
    first_name: normalizeTurkishTitle(contact?.first_name ?? ""),
    last_name: normalizeTurkishUpper(contact?.last_name ?? ""),
    title: normalizeTurkishTitle(contact?.title ?? ""),
    email: contact?.email ?? "",
    phone: formatPhoneNumber(contact?.phone),
    mobile_phone: formatPhoneNumber(contact?.mobile_phone),
    notes: contact?.notes ?? "",
    is_favorite: contact?.is_favorite ?? false,
    is_active: contact?.is_active ?? true,
    category: contact?.category?.toString() ?? "",
    institution_name: normalizeTurkishTitle(contact?.institution_name ?? ""),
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
  canAssignOwnerInstitution,
  options,
  titleOptions,
  institutionSuggestions = [],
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
      first_name: normalizeTurkishTitle(firstName),
      last_name: getNullableValue(normalizeTurkishUpper(values.last_name)),
      title: getNullableValue(normalizeTurkishTitle(values.title)),
      email: getNullableValue(values.email),
      phone: getNullableValue(formatPhoneNumber(values.phone)),
      mobile_phone: getNullableValue(formatPhoneNumber(values.mobile_phone)),
      notes: getNullableValue(values.notes),
      is_favorite: values.is_favorite,
      is_active: values.is_active,
      category: values.category ? Number(values.category) : null,
      institution_name: getNullableValue(
        normalizeTurkishTitle(values.institution_name)
      ),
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
      if (newOptionType === "category") {
        updateTextField("category", option.id.toString());
      }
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
        className="flex max-h-[90vh] flex-col overflow-hidden sm:max-w-xl"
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
          className="flex min-h-0 min-w-0 flex-1 flex-col"
          onSubmit={handleSubmit}
        >
          <div className="min-h-0 min-w-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto py-1 pr-1">
            <div className="space-y-3.5 rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4">
              <div className="flex items-center gap-2 border-b border-slate-200/80 pb-2 text-xs font-semibold uppercase tracking-wider text-slate-600">
                <UserRound className="size-4 text-[#16877F]" />
                <span>Kimlik ve Kurum Bilgileri</span>
              </div>
              <div className="grid gap-3.5 sm:grid-cols-2">
                <label
                  className="space-y-1.5 text-sm font-medium text-slate-700"
                  htmlFor="contact-first-name"
                >
                  <span>Ad <span className="text-red-600">*</span></span>
                  <Input
                    autoComplete="given-name"
                    className="bg-white"
                    id="contact-first-name"
                    maxLength={100}
                    onChange={(event) =>
                      updateTextField("first_name", event.target.value)
                    }
                    onBlur={(event) =>
                      updateTextField(
                        "first_name",
                        normalizeTurkishTitle(event.target.value)
                      )
                    }
                    required
                    value={values.first_name}
                  />
                </label>

                <label
                  className="space-y-1.5 text-sm font-medium text-slate-700"
                  htmlFor="contact-last-name"
                >
                  <span>Soyad</span>
                  <Input
                    autoComplete="family-name"
                    className="bg-white"
                    id="contact-last-name"
                    maxLength={100}
                    onChange={(event) =>
                      updateTextField("last_name", event.target.value)
                    }
                    onBlur={(event) =>
                      updateTextField(
                        "last_name",
                        normalizeTurkishUpper(event.target.value)
                      )
                    }
                    value={values.last_name}
                  />
                </label>

                <div className="space-y-1.5">
                  <label
                    className="block space-y-1.5 text-sm font-medium text-slate-700"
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
                        className="bg-white"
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
                  className="space-y-1.5 text-sm font-medium text-slate-700"
                  htmlFor="contact-institution-name"
                >
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="size-3.5 text-slate-400" />
                    Çalıştığı Kurum / Kuruluş
                  </span>
                  <Input
                    className="bg-white"
                    id="contact-institution-name"
                    list="contact-institution-suggestions"
                    maxLength={255}
                    onBlur={(event) =>
                      updateTextField(
                        "institution_name",
                        normalizeTurkishTitle(event.target.value)
                      )
                    }
                    onChange={(event) =>
                      updateTextField("institution_name", event.target.value)
                    }
                    placeholder="Örn: Ankara Valiliği, ABC A.Ş."
                    value={values.institution_name}
                  />
                  {institutionSuggestions.length > 0 && (
                    <datalist id="contact-institution-suggestions">
                      {institutionSuggestions.map((name) => (
                        <option key={name} value={name} />
                      ))}
                    </datalist>
                  )}
                </label>

                <div className="space-y-1.5">
                  <label
                    className="block space-y-1.5 text-sm font-medium text-slate-700"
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

                {canAssignOwnerInstitution && (
                  <label
                    className="space-y-1.5 text-sm font-medium text-slate-700"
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
              </div>
            </div>

            <div className="space-y-3.5 rounded-2xl border border-teal-200/80 bg-teal-50/30 p-4">
              <div className="flex items-center gap-2 border-b border-teal-200/70 pb-2 text-xs font-semibold uppercase tracking-wider text-teal-900">
                <Phone className="size-4 text-[#16877F]" />
                <span>İletişim Bilgileri</span>
              </div>
              <div className="grid gap-3.5 sm:grid-cols-3">
                <label
                  className="space-y-1.5 text-sm font-medium text-slate-700"
                  htmlFor="contact-mobile-phone"
                >
                  <span>Cep telefonu</span>
                  <Input
                    autoComplete="tel-national"
                    className="bg-white"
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
                  className="space-y-1.5 text-sm font-medium text-slate-700"
                  htmlFor="contact-phone"
                >
                  <span>Telefon</span>
                  <Input
                    autoComplete="tel"
                    className="bg-white"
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
                  className="space-y-1.5 text-sm font-medium text-slate-700"
                  htmlFor="contact-email"
                >
                  <span>E-posta</span>
                  <Input
                    autoComplete="email"
                    className="bg-white"
                    id="contact-email"
                    maxLength={254}
                    onChange={(event) =>
                      updateTextField("email", event.target.value)
                    }
                    type="email"
                    value={values.email}
                  />
                </label>
              </div>
            </div>

            <div className="space-y-3.5 rounded-2xl border border-amber-200/70 bg-amber-50/25 p-4">
              <div className="flex items-center gap-2 border-b border-amber-200/60 pb-2 text-xs font-semibold uppercase tracking-wider text-amber-900">
                <FileText className="size-4 text-amber-600" />
                <span>Notlar ve Kayıt Durumu</span>
              </div>

              <label
                className="block space-y-1.5 text-sm font-medium text-slate-700"
                htmlFor="contact-notes"
              >
                <span>Notlar</span>
                <textarea
                  className="min-h-20 w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-800 outline-none transition placeholder:text-slate-400 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  id="contact-notes"
                  onChange={(event) =>
                    updateTextField("notes", event.target.value)
                  }
                  value={values.notes}
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-2.5">
                  <input
                    checked={values.is_favorite}
                    className="mt-0.5 size-4 accent-[#16877F]"
                    onChange={(event) =>
                      setValues((current) => ({
                        ...current,
                        is_favorite: event.target.checked,
                      }))
                    }
                    type="checkbox"
                  />
                  <span>
                    <span className="block text-xs font-semibold text-slate-800">
                      Favori kişi
                    </span>
                    <span className="mt-0.5 block text-[11px] text-slate-500">
                      Favori listenizde öne çıkarın.
                    </span>
                  </span>
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-2.5">
                  <input
                    checked={values.is_active}
                    className="mt-0.5 size-4 accent-[#16877F]"
                    onChange={(event) =>
                      setValues((current) => ({
                        ...current,
                        is_active: event.target.checked,
                      }))
                    }
                    type="checkbox"
                  />
                  <span>
                    <span className="block text-xs font-semibold text-slate-800">
                      Aktif kayıt
                    </span>
                    <span className="mt-0.5 block text-[11px] text-slate-500">
                      Pasif kişiler silinmeden tutulur.
                    </span>
                  </span>
                </label>
              </div>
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
