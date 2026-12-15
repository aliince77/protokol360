"use client";

import { useMemo, useState, type FormEvent } from "react";
import { CalendarDays, FileText, MapPin, Plus, Search, Sparkles, Users, X } from "lucide-react";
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
import { formatPhoneNumber } from "@/lib/phone";
import { normalizeTurkishTitle, normalizeTurkishUpper } from "@/lib/text";
import {
  createContact,
  type Contact,
  type ContactOption,
} from "@/services/contacts";
import {
  MEETING_STATUSES,
  type Meeting,
  type MeetingEntryType,
  type MeetingPayload,
  type MeetingStatus,
} from "@/services/meetings";

interface MeetingFormDialogProps {
  meeting: Meeting | null;
  contacts: Contact[];
  categories?: ContactOption[];
  institutions: ContactOption[];
  locations?: string[];
  isSystemAdmin: boolean;
  defaultDate?: string;
  errorMessage: string;
  isOpen: boolean;
  isSaving: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (payload: MeetingPayload) => Promise<void>;
  onContactCreated?: (contact: Contact) => void;
}

interface MeetingFormState {
  entry_type: MeetingEntryType;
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

function getDefaultValues(
  meeting: Meeting | null,
  defaultDate?: string
): MeetingFormState {
  if (meeting) {
    return {
      entry_type: meeting.entry_type ?? "meeting",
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

  const start = defaultDate ? new Date(`${defaultDate}T09:00:00`) : new Date();
  if (!defaultDate) {
    start.setDate(start.getDate() + 1);
    start.setHours(9, 0, 0, 0);
  }
  const end = new Date(start.getTime() + 60 * 60 * 1000);

  return {
    entry_type: "meeting",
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
  categories = [],
  institutions,
  locations = [],
  isSystemAdmin,
  defaultDate,
  errorMessage,
  isOpen,
  isSaving,
  onOpenChange,
  onSave,
  onContactCreated,
}: MeetingFormDialogProps) {
  const [values, setValues] = useState<MeetingFormState>(() =>
    getDefaultValues(meeting, defaultDate)
  );
  const [isCustomLocation, setIsCustomLocation] = useState(() => {
    const initialLoc = meeting?.location ?? "";
    return Boolean(initialLoc) && !locations.includes(initialLoc);
  });
  const [addedContacts, setAddedContacts] = useState<Contact[]>([]);
  const [participantSearch, setParticipantSearch] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [categorySearch, setCategorySearch] = useState("");
  const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState(false);
  const [removalSelection, setRemovalSelection] = useState<string[]>([]);
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [quickFirstName, setQuickFirstName] = useState("");
  const [quickLastName, setQuickLastName] = useState("");
  const [quickTitle, setQuickTitle] = useState("");
  const [quickMobilePhone, setQuickMobilePhone] = useState("");
  const [isCreatingContact, setIsCreatingContact] = useState(false);
  const [quickAddError, setQuickAddError] = useState("");
  const [validationMessage, setValidationMessage] = useState("");
  const [participantsChanged, setParticipantsChanged] = useState(false);

  const locationOptions = useMemo(() => {
    const set = new Set(locations);
    if (meeting?.location) {
      set.add(meeting.location);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "tr"));
  }, [locations, meeting]);

  const mergedContacts = useMemo(() => {
    const seen = new Set(contacts.map((c) => c.id));
    return [...addedContacts.filter((c) => !seen.has(c.id)), ...contacts];
  }, [addedContacts, contacts]);

  const categoryNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const cat of categories) {
      map.set(cat.id, cat.name);
    }
    return map;
  }, [categories]);

  const scopedContacts = useMemo(() => {
    return !isSystemAdmin || !values.institution
      ? mergedContacts
      : mergedContacts.filter(
          (contact) =>
            contact.owner_institution === Number(values.institution)
        );
  }, [mergedContacts, isSystemAdmin, values.institution]);

  const categoryBulkOptions = useMemo(() => {
    const selectedSet = new Set(values.participants);
    const grouped = new Map<
      number,
      { id: number; name: string; contactIds: string[]; selectedCount: number }
    >();

    for (const contact of scopedContacts) {
      if (!contact.category || contact.is_active === false) {
        continue;
      }
      const catName = categoryNameById.get(contact.category);
      if (!catName) {
        continue;
      }
      let entry = grouped.get(contact.category);
      if (!entry) {
        entry = {
          id: contact.category,
          name: catName,
          contactIds: [],
          selectedCount: 0,
        };
        grouped.set(contact.category, entry);
      }
      const contactId = contact.id.toString();
      entry.contactIds.push(contactId);
      if (selectedSet.has(contactId)) {
        entry.selectedCount += 1;
      }
    }

    return Array.from(grouped.values()).sort((a, b) =>
      a.name.localeCompare(b.name, "tr")
    );
  }, [scopedContacts, categoryNameById, values.participants]);

  const selectedCategoryGroup = useMemo(() => {
    if (!selectedCategoryId) {
      return null;
    }
    return (
      categoryBulkOptions.find(
        (group) => group.id.toString() === selectedCategoryId
      ) ?? null
    );
  }, [categoryBulkOptions, selectedCategoryId]);

  const filteredCategoryOptions = useMemo(() => {
    const query = categorySearch.trim().toLocaleLowerCase("tr-TR");
    if (!query) {
      return categoryBulkOptions;
    }
    return categoryBulkOptions.filter((group) =>
      group.name.toLocaleLowerCase("tr-TR").includes(query)
    );
  }, [categoryBulkOptions, categorySearch]);

  const selectedParticipantItems = useMemo(() => {
    const byId = new Map<string, { id: string; name: string; title: string }>();
    for (const contact of mergedContacts) {
      byId.set(contact.id.toString(), {
        id: contact.id.toString(),
        name: getParticipantName(contact),
        title: contact.title ?? "",
      });
    }
    for (const participant of meeting?.participant_contacts ?? []) {
      const key = participant.id.toString();
      if (!byId.has(key)) {
        byId.set(key, {
          id: key,
          name: [participant.first_name, participant.last_name]
            .filter(Boolean)
            .join(" "),
          title: participant.title ?? "",
        });
      }
    }
    return values.participants
      .map((id) => byId.get(id))
      .filter((item): item is { id: string; name: string; title: string } =>
        Boolean(item)
      );
  }, [mergedContacts, meeting, values.participants]);

  const activeRemovalSelection = useMemo(() => {
    const participantSet = new Set(values.participants);
    return removalSelection.filter((id) => participantSet.has(id));
  }, [removalSelection, values.participants]);

  const availableContacts = useMemo(() => {
    const query = participantSearch.trim().toLocaleLowerCase("tr-TR");
    if (!query) {
      return scopedContacts;
    }
    return scopedContacts.filter((contact) => {
      const fullName = getParticipantName(contact).toLocaleLowerCase("tr-TR");
      const title = (contact.title ?? "").toLocaleLowerCase("tr-TR");
      const instName = (contact.institution_name ?? "").toLocaleLowerCase("tr-TR");
      const catName = contact.category
        ? (categoryNameById.get(contact.category) ?? "").toLocaleLowerCase("tr-TR")
        : "";
      const phone = (contact.phone ?? "").toLocaleLowerCase("tr-TR");
      const mobile = (contact.mobile_phone ?? "").toLocaleLowerCase("tr-TR");
      return (
        fullName.includes(query) ||
        title.includes(query) ||
        instName.includes(query) ||
        catName.includes(query) ||
        phone.includes(query) ||
        mobile.includes(query)
      );
    });
  }, [scopedContacts, participantSearch, categoryNameById]);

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

  function removeParticipantsByIds(idsToRemove: string[]) {
    if (idsToRemove.length === 0) {
      return;
    }
    const removeSet = new Set(idsToRemove);
    setValues((current) => ({
      ...current,
      participants: current.participants.filter((id) => !removeSet.has(id)),
    }));
    setRemovalSelection((current) =>
      current.filter((id) => !removeSet.has(id))
    );
    setValidationMessage("");
    setParticipantsChanged(true);
  }

  function toggleRemovalSelection(contactId: string) {
    setRemovalSelection((current) =>
      current.includes(contactId)
        ? current.filter((id) => id !== contactId)
        : [...current, contactId]
    );
  }

  function handleApplyCategory(mode: "add" | "remove") {
    if (!selectedCategoryGroup) {
      return;
    }
    const targetIds = new Set(selectedCategoryGroup.contactIds);
    setValues((current) => {
      if (mode === "add") {
        const nextSet = new Set(current.participants);
        for (const id of targetIds) {
          nextSet.add(id);
        }
        return { ...current, participants: Array.from(nextSet) };
      }
      return {
        ...current,
        participants: current.participants.filter((id) => !targetIds.has(id)),
      };
    });
    setValidationMessage("");
    setParticipantsChanged(true);
  }

  async function handleQuickCreateContact() {
    const formattedFirstName = normalizeTurkishTitle(quickFirstName);
    if (!formattedFirstName) {
      setQuickAddError("Kişi adı zorunludur.");
      return;
    }
    const formattedLastName = normalizeTurkishUpper(quickLastName);
    const formattedTitle = normalizeTurkishTitle(quickTitle);
    const formattedPhone = formatPhoneNumber(quickMobilePhone);

    setIsCreatingContact(true);
    setQuickAddError("");
    try {
      const created = await createContact({
        first_name: formattedFirstName,
        last_name: formattedLastName || null,
        title: formattedTitle || null,
        email: null,
        phone: null,
        mobile_phone: formattedPhone || null,
        notes: null,
        is_favorite: false,
        is_active: true,
        category: null,
        institution_name: null,
        ...(isSystemAdmin && values.institution
          ? { owner_institution: Number(values.institution) }
          : {}),
      });
      setAddedContacts((prev) => [created, ...prev]);
      setValues((current) => ({
        ...current,
        participants: [...current.participants, created.id.toString()],
      }));
      setParticipantsChanged(true);
      onContactCreated?.(created);
      setQuickFirstName("");
      setQuickLastName("");
      setQuickTitle("");
      setQuickMobilePhone("");
      setIsQuickAddOpen(false);
    } catch {
      setQuickAddError("Kişi rehbere eklenemedi.");
    } finally {
      setIsCreatingContact(false);
    }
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
      entry_type: values.entry_type,
      title: normalizeTurkishTitle(values.title),
      location: normalizeTurkishTitle(values.location),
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
        className="flex max-h-[90vh] flex-col overflow-hidden sm:max-w-xl"
        showCloseButton={!isSaving}
      >
        <DialogHeader className="shrink-0">
          <DialogTitle>
            {meeting
              ? values.entry_type === "event"
                ? "Etkinliği düzenle"
                : "Toplantıyı düzenle"
              : values.entry_type === "event"
                ? "Yeni etkinlik"
                : "Yeni toplantı"}
          </DialogTitle>
          <DialogDescription>
            {values.entry_type === "event"
              ? "Etkinlik programını, saatini ve yerini belirleyin."
              : "Toplantı bilgilerini ve katılımcılarını belirleyin."}
          </DialogDescription>
        </DialogHeader>

        <form className="flex min-h-0 min-w-0 flex-1 flex-col" onSubmit={handleSubmit}>
          <div className="min-h-0 min-w-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto py-1 pr-1">
            <fieldset className="min-w-0 space-y-2">
              <legend className="text-sm font-medium text-slate-700">
                Kayıt Türü
              </legend>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {(
                  [
                    {
                      id: "meeting",
                      label: "Toplantı",
                      description: "Kurum içi veya dışı resmi toplantı",
                      icon: CalendarDays,
                    },
                    {
                      id: "event",
                      label: "Etkinlik / Program",
                      description: "Tören, davet, açılış veya ziyaret",
                      icon: Sparkles,
                    },
                  ] as const
                ).map((option) => {
                  const Icon = option.icon;
                  const isSelected = values.entry_type === option.id;
                  return (
                    <label
                      key={option.id}
                      className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-all ${
                        isSelected
                          ? "border-[#16877F] bg-teal-50/70 ring-1 ring-[#16877F]/30"
                          : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60"
                      }`}
                    >
                      <input
                        type="radio"
                        name="meeting-entry-type"
                        value={option.id}
                        checked={isSelected}
                        onChange={() => updateField("entry_type", option.id)}
                        className="mt-1 size-4 accent-[#16877F]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <Icon
                            className={`size-4 shrink-0 ${
                              isSelected ? "text-[#16877F]" : "text-slate-400"
                            }`}
                          />
                          <span
                            className={`text-sm font-semibold ${
                              isSelected ? "text-slate-900" : "text-slate-700"
                            }`}
                          >
                            {option.label}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {option.description}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <div className="space-y-4 rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4">
              <div className="flex items-center gap-2 border-b border-slate-200/80 pb-2 text-xs font-semibold uppercase tracking-wider text-slate-600">
                <CalendarDays className="size-4 text-[#16877F]" />
                <span>Temel Bilgiler ve Zamanlama</span>
              </div>

              <label className="block space-y-2 text-sm font-medium text-slate-700">
                Başlık <span className="text-red-600">*</span>
                <Input
                  autoFocus
                  className="bg-white"
                  maxLength={255}
                  onChange={(event) => updateField("title", event.target.value)}
                  onBlur={(event) =>
                    updateField("title", normalizeTurkishTitle(event.target.value))
                  }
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
                      setSelectedCategoryId("");
                      setCategorySearch("");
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
                <label className="block min-w-0 space-y-2 text-sm font-medium text-slate-700">
                  Başlangıç
                  <Input
                    className="min-w-0 max-w-full bg-white"
                    onChange={(event) => {
                      const nextStart = event.target.value;
                      const parsedStart = new Date(nextStart);
                      setValues((current) => {
                        if (Number.isNaN(parsedStart.getTime())) {
                          return { ...current, start_time: nextStart };
                        }
                        const nextEnd = new Date(
                          parsedStart.getTime() + 60 * 60 * 1000
                        );
                        return {
                          ...current,
                          meeting_date: formatLocalDate(parsedStart),
                          start_time: nextStart,
                          end_time: formatLocalDateTime(nextEnd.toISOString()),
                        };
                      });
                      setValidationMessage("");
                    }}
                    required
                    type="datetime-local"
                    value={values.start_time}
                  />
                </label>
                <label className="block min-w-0 space-y-2 text-sm font-medium text-slate-700">
                  Bitiş
                  <Input
                    className="min-w-0 max-w-full bg-white"
                    onChange={(event) =>
                      updateField("end_time", event.target.value)
                    }
                    required
                    type="datetime-local"
                    value={values.end_time}
                  />
                </label>
              </div>
            </div>

            <div className="space-y-4 rounded-2xl border border-indigo-200/70 bg-indigo-50/30 p-4">
              <div className="flex items-center gap-2 border-b border-indigo-200/60 pb-2 text-xs font-semibold uppercase tracking-wider text-indigo-800">
                <MapPin className="size-4 text-indigo-600" />
                <span>Durum ve {values.entry_type === "event" ? "Etkinlik" : "Toplantı"} Yeri</span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block min-w-0 space-y-2 text-sm font-medium text-slate-700">
                  Durum
                  <select
                    className="h-10 w-full min-w-0 max-w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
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

                <div className="min-w-0 space-y-2">
                  <label
                    htmlFor="meeting-location-select"
                    className="block text-sm font-medium text-slate-700"
                  >
                    {values.entry_type === "event" ? "Etkinlik Yeri" : "Toplantı Yeri"}
                  </label>
                  <select
                    id="meeting-location-select"
                    className="h-10 w-full min-w-0 max-w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                    value={isCustomLocation ? "__new__" : values.location}
                    onChange={(event) => {
                      const selected = event.target.value;
                      if (selected === "__new__") {
                        setIsCustomLocation(true);
                        updateField("location", "");
                      } else {
                        setIsCustomLocation(false);
                        updateField("location", selected);
                      }
                    }}
                  >
                    <option value="">Yer seçin</option>
                    {locationOptions.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                    <option value="__new__">+ Yeni yer ekle...</option>
                  </select>
                </div>
              </div>

              {isCustomLocation && (
                <Input
                  autoFocus
                  className="bg-white"
                  maxLength={255}
                  placeholder="Yeni yer adını yazın..."
                  onChange={(event) =>
                    updateField("location", event.target.value)
                  }
                  onBlur={(event) =>
                    updateField(
                      "location",
                      normalizeTurkishTitle(event.target.value)
                    )
                  }
                  value={values.location}
                />
              )}
            </div>

            <fieldset className="min-w-0 space-y-3 rounded-2xl border border-teal-200/80 bg-teal-50/30 p-4">
              <div className="flex items-center justify-between gap-2 border-b border-teal-200/70 pb-2">
                <legend className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal-900">
                  <Users className="size-4 text-[#16877F]" />
                  <span>Katılımcılar</span>
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold normal-case tracking-normal ${
                      values.participants.length > 0
                        ? "bg-[#16877F] text-white"
                        : "bg-white text-slate-600 border border-slate-200"
                    }`}
                  >
                    {values.participants.length} kişi seçili
                  </span>
                </legend>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 bg-white px-2.5 text-xs"
                  onClick={() => {
                    setQuickAddError("");
                    setIsQuickAddOpen((prev) => !prev);
                  }}
                >
                  <Plus className="mr-1 size-3.5" />
                  {isQuickAddOpen ? "Kapat" : "Yeni Kişi Ekle"}
                </Button>
              </div>

              {isQuickAddOpen && (
                <div className="space-y-2.5 rounded-xl border border-teal-200 bg-teal-50/40 p-3">
                  <p className="text-xs font-medium text-slate-700">
                    Rehbere hızlı kişi ekle (otomatik katılımcı olarak seçilir)
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input
                      placeholder="Ad *"
                      value={quickFirstName}
                      onChange={(e) => setQuickFirstName(e.target.value)}
                      onBlur={(e) =>
                        setQuickFirstName(normalizeTurkishTitle(e.target.value))
                      }
                    />
                    <Input
                      placeholder="Soyad"
                      value={quickLastName}
                      onChange={(e) => setQuickLastName(e.target.value)}
                      onBlur={(e) =>
                        setQuickLastName(normalizeTurkishUpper(e.target.value))
                      }
                    />
                    <Input
                      placeholder="Ünvan"
                      value={quickTitle}
                      onChange={(e) => setQuickTitle(e.target.value)}
                      onBlur={(e) =>
                        setQuickTitle(normalizeTurkishTitle(e.target.value))
                      }
                    />
                    <Input
                      placeholder="0 (5XX) XXX XX XX"
                      value={quickMobilePhone}
                      onChange={(e) => setQuickMobilePhone(e.target.value)}
                      onBlur={(e) =>
                        setQuickMobilePhone(formatPhoneNumber(e.target.value))
                      }
                    />
                  </div>
                  {quickAddError && (
                    <p className="text-xs text-red-700" role="alert">
                      {quickAddError}
                    </p>
                  )}
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={isCreatingContact}
                      onClick={() => setIsQuickAddOpen(false)}
                    >
                      Vazgeç
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={isCreatingContact}
                      onClick={() => void handleQuickCreateContact()}
                    >
                      {isCreatingContact ? "Ekleniyor..." : "Rehbere Ekle"}
                    </Button>
                  </div>
                </div>
              )}

              {categoryBulkOptions.length > 0 && (
                <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 sm:flex-row sm:items-center">
                  <div className="relative flex min-w-0 flex-1 items-center gap-2">
                    <Users className="size-4 shrink-0 text-teal-700" />
                    <div className="relative min-w-0 flex-1">
                      <input
                        type="text"
                        aria-label="Kategoriye göre toplu katılımcı ekle"
                        placeholder="Kategori yazın veya seçin (örn. Mütevelli Heyeti)..."
                        className="h-8 w-full rounded-lg border border-slate-200 bg-white pr-7 pl-2.5 text-xs text-slate-800 outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
                        value={categorySearch}
                        onFocus={() => setIsCategoryDropdownOpen(true)}
                        onBlur={() => {
                          window.setTimeout(() => setIsCategoryDropdownOpen(false), 150);
                        }}
                        onChange={(e) => {
                          setCategorySearch(e.target.value);
                          setSelectedCategoryId("");
                          setIsCategoryDropdownOpen(true);
                        }}
                      />
                      {(categorySearch || selectedCategoryId) && (
                        <button
                          type="button"
                          aria-label="Kategori seçimini temizle"
                          onClick={() => {
                            setCategorySearch("");
                            setSelectedCategoryId("");
                            setIsCategoryDropdownOpen(false);
                          }}
                          className="absolute top-1/2 right-1.5 -translate-y-1/2 cursor-pointer rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                        >
                          <X className="size-3.5" />
                        </button>
                      )}
                      {isCategoryDropdownOpen && (
                        <div className="absolute z-30 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
                          {filteredCategoryOptions.length > 0 ? (
                            filteredCategoryOptions.map((group) => {
                              const isSelected =
                                group.id.toString() === selectedCategoryId;
                              return (
                                <button
                                  key={group.id}
                                  type="button"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    setSelectedCategoryId(group.id.toString());
                                    setCategorySearch(group.name);
                                    setIsCategoryDropdownOpen(false);
                                  }}
                                  className={`flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-1.5 text-left text-xs transition-colors ${
                                    isSelected
                                      ? "bg-teal-50 font-semibold text-teal-800"
                                      : "text-slate-700 hover:bg-slate-50"
                                  }`}
                                >
                                  <span className="truncate">{group.name}</span>
                                  <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                                    {group.contactIds.length} kişi
                                    {group.selectedCount > 0
                                      ? ` · ${group.selectedCount} seçili`
                                      : ""}
                                  </span>
                                </button>
                              );
                            })
                          ) : (
                            <p className="px-3 py-2 text-xs text-slate-500">
                              Eşleşen kategori bulunamadı.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="h-8 px-2.5 text-xs"
                      disabled={
                        !selectedCategoryGroup ||
                        selectedCategoryGroup.selectedCount ===
                          selectedCategoryGroup.contactIds.length
                      }
                      onClick={() => handleApplyCategory("add")}
                    >
                      Kategoriyi Ekle
                    </Button>
                    {selectedCategoryGroup &&
                      selectedCategoryGroup.selectedCount > 0 && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-8 px-2 text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                          onClick={() => handleApplyCategory("remove")}
                        >
                          Çıkar
                        </Button>
                      )}
                  </div>
                </div>
              )}

              {selectedParticipantItems.length > 0 && (
                <div className="space-y-2 rounded-xl border border-teal-200/80 bg-teal-50/40 p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700">
                      Seçili Katılımcılar ({selectedParticipantItems.length} kişi)
                    </span>
                    <div className="flex items-center gap-2">
                      {activeRemovalSelection.length > 0 && (
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          className="h-7 px-2.5 text-xs"
                          onClick={() =>
                            removeParticipantsByIds(activeRemovalSelection)
                          }
                        >
                          Seçilenleri Çıkar ({activeRemovalSelection.length})
                        </Button>
                      )}
                      <button
                        type="button"
                        onClick={() => removeParticipantsByIds(values.participants)}
                        className="cursor-pointer text-xs font-medium text-rose-600 hover:underline"
                      >
                        Tümünü Çıkar
                      </button>
                    </div>
                  </div>
                  <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
                    {selectedParticipantItems.map((item) => {
                      const isMarked = activeRemovalSelection.includes(item.id);
                      return (
                        <div
                          key={item.id}
                          title={item.title || item.name}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs transition-colors ${
                            isMarked
                              ? "border-rose-300 bg-rose-50 text-rose-800"
                              : "border-teal-200 bg-white text-slate-700"
                          }`}
                        >
                          <input
                            type="checkbox"
                            aria-label={`${item.name} çıkarılmak üzere seç`}
                            checked={isMarked}
                            onChange={() => toggleRemovalSelection(item.id)}
                            className="size-3.5 accent-rose-600"
                          />
                          <span className="max-w-[180px] truncate font-medium">
                            {item.name}
                          </span>
                          <button
                            type="button"
                            aria-label={`${item.name} katılımcısını çıkar`}
                            onClick={() => removeParticipantsByIds([item.id])}
                            className="cursor-pointer rounded p-0.5 text-slate-400 hover:bg-rose-100 hover:text-rose-700"
                          >
                            <X className="size-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-[#16877F]" />
                <Input
                  className="h-9 border-teal-200 bg-white pl-9 text-sm focus-visible:border-[#16877F]"
                  placeholder="Rehberde kişi, ünvan, kurum veya telefon ara..."
                  value={participantSearch}
                  onChange={(e) => setParticipantSearch(e.target.value)}
                />
              </div>

              <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5">
                {availableContacts.length > 0 ? (
                  <div className="divide-y divide-slate-100">
                    {availableContacts.map((contact) => {
                      const contactId = contact.id.toString();
                      const isSelected = values.participants.includes(contactId);

                      return (
                        <label
                          key={contact.id}
                          className={`flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 transition-colors ${
                            isSelected ? "bg-teal-50/70" : "hover:bg-slate-50"
                          }`}
                        >
                          <input
                            checked={isSelected}
                            className="size-3.5 shrink-0 accent-[#16877F]"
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
                          <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-1.5 gap-y-0.5 leading-tight">
                            <span className="text-[13px] font-medium text-slate-800">
                              {getParticipantName(contact)}
                            </span>
                            <span className="truncate text-[11px] text-slate-500">
                              {contact.title || "Ünvan belirtilmemiş"}
                              {contact.institution_name
                                ? ` · ${contact.institution_name}`
                                : ""}
                              {contact.category &&
                              categoryNameById.get(contact.category)
                                ? ` · ${categoryNameById.get(contact.category)}`
                                : ""}
                              {!contact.is_active ? " · Pasif" : ""}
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
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                <span className="font-medium text-slate-700">
                  Toplam Katılımcı:{" "}
                  <span className="font-semibold text-teal-700">
                    {values.participants.length} kişi
                  </span>
                </span>
                {values.participants.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setValues((current) => ({
                        ...current,
                        participants: [],
                      }));
                      setValidationMessage("");
                      setParticipantsChanged(true);
                    }}
                    className="cursor-pointer font-medium text-rose-600 hover:underline"
                  >
                    Tümünü Temizle
                  </button>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Katılımcı listesi toplantının kayıt sahibi kurumuyla eşleşen
                rehber kayıtlarıyla sınırlandırılır.
              </p>
            </fieldset>

            <div className="space-y-4 rounded-2xl border border-amber-200/70 bg-amber-50/25 p-4">
              <div className="flex items-center gap-2 border-b border-amber-200/60 pb-2 text-xs font-semibold uppercase tracking-wider text-amber-900">
                <FileText className="size-4 text-amber-600" />
                <span>{values.entry_type === "event" ? "Program Detayı ve Notlar" : "Gündem ve Notlar"}</span>
              </div>

              <label className="block space-y-2 text-sm font-medium text-slate-700">
                {values.entry_type === "event" ? "Program Detayı" : "Gündem"}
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
              {isSaving
                ? "Kaydediliyor..."
                : meeting
                  ? "Değişiklikleri kaydet"
                  : values.entry_type === "event"
                    ? "Etkinliği oluştur"
                    : "Toplantıyı oluştur"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
