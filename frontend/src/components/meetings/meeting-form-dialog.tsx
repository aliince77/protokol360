"use client";

import { useMemo, useState, type FormEvent } from "react";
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
import type { Contact, ContactOption } from "@/services/contacts";
import {
  MEETING_STATUSES,
  type Meeting,
  type MeetingPayload,
  type MeetingStatus,
} from "@/services/meetings";

interface MeetingFormDialogProps {
  meeting: Meeting | null;
  contacts: Contact[];
  institutions: ContactOption[];
  isSystemAdmin: boolean;
  errorMessage: string;
  isOpen: boolean;
  isSaving: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (payload: MeetingPayload) => Promise<void>;
}

interface MeetingFormState {
  title: string;
  institution: string;
  location: string;
  agenda: string;
  notes: string;
  meeting_date: string;
  start_time: string;
  end_time: string;
  status: MeetingStatus;
  participants: string[];
}

function formatLocalDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatLocalDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 16);
}

function getDefaultValues(meeting: Meeting | null): MeetingFormState {
  if (meeting) {
    return {
      title: meeting.title,
      institution: meeting.institution?.toString() ?? "",
      location: meeting.location ?? "",
      agenda: meeting.agenda ?? "",
      notes: meeting.notes ?? "",
      meeting_date: meeting.meeting_date,
      start_time: formatLocalDateTime(meeting.start_time),
      end_time: formatLocalDateTime(meeting.end_time),
      status: meeting.status,
      participants: meeting.participant_contacts.map((contact) =>
        contact.id.toString()
      ),
    };
  }

  const start = new Date();
  start.setDate(start.getDate() + 1);
  start.setHours(9, 0, 0, 0);
  const end = new Date(start.getTime() + 60 * 60 * 1000);

  return {
    title: "",
    institution: "",
    location: "",
    agenda: "",
    notes: "",
    meeting_date: formatLocalDate(start),
    start_time: formatLocalDateTime(start.toISOString()),
    end_time: formatLocalDateTime(end.toISOString()),
    status: "planned",
    participants: [],
  };
}

function getParticipantName(contact: Contact) {
  return [contact.first_name, contact.last_name].filter(Boolean).join(" ");
}

function isMeetingStatus(value: string): value is MeetingStatus {
  return MEETING_STATUSES.some((status) => status === value);
}

export function MeetingFormDialog({
  meeting,
  contacts,
  institutions,
  isSystemAdmin,
  errorMessage,
  isOpen,
  isSaving,
  onOpenChange,
  onSave,
}: MeetingFormDialogProps) {
  const [values, setValues] = useState<MeetingFormState>(() =>
    getDefaultValues(meeting)
  );
  const [validationMessage, setValidationMessage] = useState("");
  const [participantsChanged, setParticipantsChanged] = useState(false);

  const availableContacts = useMemo(() => {
    if (!isSystemAdmin || !values.institution) {
      return contacts;
    }

    return contacts.filter(
      (contact) => contact.owner_institution === Number(values.institution)
    );
  }, [contacts, isSystemAdmin, values.institution]);

  const institutionOptions = institutions.filter(
    (institution) =>
      institution.is_active !== false ||
      institution.id === meeting?.institution
  );

  function updateField<K extends keyof MeetingFormState>(
    field: K,
    value: MeetingFormState[K]
  ) {
    setValues((current) => ({ ...current, [field]: value }));
    setValidationMessage("");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const start = new Date(values.start_time);
    const end = new Date(values.end_time);

    if (!values.title.trim()) {
      setValidationMessage("Toplantı başlığı zorunludur.");
      return;
    }
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      setValidationMessage("Başlangıç ve bitiş zamanı geçerli olmalıdır.");
      return;
    }
    if (end <= start) {
      setValidationMessage("Bitiş zamanı başlangıç zamanından sonra olmalıdır.");
      return;
    }
    if (isSystemAdmin && !values.institution) {
      setValidationMessage("Toplantı için kurum seçin.");
      return;
    }

    const payload: MeetingPayload = {
      title: values.title.trim(),
      location: values.location.trim(),
      agenda: values.agenda.trim(),
      notes: values.notes.trim(),
      meeting_date: values.meeting_date,
      start_time: start.toISOString(),
      end_time: end.toISOString(),
      status: values.status,
      ...(isSystemAdmin
        ? { institution: Number(values.institution) }
        : {}),
      ...(!meeting || participantsChanged
        ? { participants: values.participants.map(Number) }
        : {}),
    };
    void onSave(payload);
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !isSaving && onOpenChange(open)}>
      <DialogContent
        className="flex max-h-[90vh] flex-col overflow-hidden sm:max-w-2xl"
        showCloseButton={!isSaving}
      >
        <DialogHeader className="shrink-0">
          <DialogTitle>
            {meeting ? "Toplantıyı düzenle" : "Yeni toplantı"}
          </DialogTitle>
          <DialogDescription>
            Toplantı bilgilerini ve katılımcılarını belirleyin.
          </DialogDescription>
        </DialogHeader>

        <form className="flex min-h-0 flex-1 flex-col" onSubmit={handleSubmit}>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto py-1 pr-1">
            <label className="block space-y-2 text-sm font-medium text-slate-700">
              Başlık <span className="text-red-600">*</span>
              <Input
                autoFocus
                maxLength={255}
                onChange={(event) => updateField("title", event.target.value)}
                required
                value={values.title}
              />
            </label>

            {isSystemAdmin && (
              <label className="block space-y-2 text-sm font-medium text-slate-700">
                Kurum <span className="text-red-600">*</span>
                <select
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  onChange={(event) => {
                    setValues((current) => ({
                      ...current,
                      institution: event.target.value,
                      participants: [],
                    }));
                      setValidationMessage("");
                    setParticipantsChanged(true);
                  }}
                  required
                  value={values.institution}
                >
                  <option value="">Kurum seçin</option>
                  {institutionOptions.map((institution) => (
                    <option key={institution.id} value={institution.id}>
                      {institution.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block space-y-2 text-sm font-medium text-slate-700">
                Tarih
                <Input
                  onChange={(event) =>
                    updateField("meeting_date", event.target.value)
                  }
                  required
                  type="date"
                  value={values.meeting_date}
                />
              </label>
              <label className="block space-y-2 text-sm font-medium text-slate-700">
                Durum
                <select
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  onChange={(event) => {
                    if (isMeetingStatus(event.target.value)) {
                      updateField("status", event.target.value);
                    }
                  }}
                  value={values.status}
                >
                  {MEETING_STATUSES.filter((status) => status !== "cancelled").map((status) => (
                    <option key={status} value={status}>
                      {status === "planned"
                        ? "Planlandı"
                        : status === "in_progress"
                          ? "Devam ediyor"
                          : status === "completed"
                            ? "Tamamlandı"
                            : "İptal edildi"}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-2 text-sm font-medium text-slate-700">
                Başlangıç
                <Input
                  onChange={(event) =>
                    updateField("start_time", event.target.value)
                  }
                  required
                  type="datetime-local"
                  value={values.start_time}
                />
              </label>
              <label className="block space-y-2 text-sm font-medium text-slate-700">
                Bitiş
                <Input
                  onChange={(event) =>
                    updateField("end_time", event.target.value)
                  }
                  required
                  type="datetime-local"
                  value={values.end_time}
                />
              </label>
            </div>

            <label className="block space-y-2 text-sm font-medium text-slate-700">
              Konum
              <Input
                maxLength={255}
                onChange={(event) => updateField("location", event.target.value)}
                value={values.location}
              />
            </label>

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-slate-700">
                Katılımcılar
              </legend>
              <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2">
                {availableContacts.length > 0 ? (
                  <div className="space-y-1">
                    {availableContacts.map((contact) => {
                      const contactId = contact.id.toString();
                      const isSelected = values.participants.includes(contactId);

                      return (
                        <label
                          key={contact.id}
                          className="flex cursor-pointer items-start gap-3 rounded-lg px-2.5 py-2 hover:bg-slate-50"
                        >
                          <input
                            checked={isSelected}
                            className="mt-0.5 size-4 accent-[#16877F]"
                            onChange={(event) => {
                              setValues((current) => ({
                                ...current,
                                participants: event.target.checked
                                  ? [...current.participants, contactId]
                                  : current.participants.filter(
                                      (id) => id !== contactId
                                    ),
                              }));
                              setValidationMessage("");
                              setParticipantsChanged(true);
                            }}
                            type="checkbox"
                          />
                          <span className="min-w-0">
                            <span className="block text-sm font-medium text-slate-800">
                              {getParticipantName(contact)}
                            </span>
                            <span className="mt-0.5 block text-xs text-slate-500">
                              {contact.title || "Ünvan belirtilmemiş"}
                              {!contact.is_active ? " · Pasif kayıt" : ""}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <p className="px-3 py-4 text-sm text-slate-500">
                    Bu kurumda toplantıya eklenebilecek rehber kişisi bulunmuyor.
                  </p>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Katılımcı listesi toplantının kayıt sahibi kurumuyla eşleşen
                rehber kayıtlarıyla sınırlandırılır.
              </p>
            </fieldset>

            <label className="block space-y-2 text-sm font-medium text-slate-700">
              Gündem
              <textarea
                className="min-h-24 w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-800 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                onChange={(event) => updateField("agenda", event.target.value)}
                value={values.agenda}
              />
            </label>

            <label className="block space-y-2 text-sm font-medium text-slate-700">
              Notlar
              <textarea
                className="min-h-20 w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-800 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                onChange={(event) => updateField("notes", event.target.value)}
                value={values.notes}
              />
            </label>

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
              {isSaving
                ? "Kaydediliyor..."
                : meeting
                  ? "Değişiklikleri kaydet"
                  : "Toplantıyı oluştur"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
