"use client";

import axios from "axios";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { canManageOperationsRole, isSystemAdminRole } from "@/services/users";
import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  MapPin,
  Pencil,
  Plus,
  Search,
  UsersRound,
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
import { MeetingCancelDialog } from "@/components/meetings/meeting-cancel-dialog";
import { MeetingFormDialog } from "@/components/meetings/meeting-form-dialog";
import { useCurrentUser } from "@/components/layout/current-user-context";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { clearAuthTokens, isAuthenticated } from "@/lib/auth";
import {
  cancelMeeting,
  createMeeting,
  getMeetingLocations,
  getMeetingsPage,
  updateMeeting,
  type Meeting,
  type MeetingEntryType,
  type MeetingPayload,
  type MeetingStatus,
} from "@/services/meetings";
import { getContacts, getContactOptions, type Contact, type ContactOption } from "@/services/contacts";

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

function getParticipantName(firstName: string, lastName: string | null) {
  return [firstName, lastName].filter(Boolean).join(" ");
}

function getStatusLabel(status: MeetingStatus) {
  switch (status) {
    case "planned":
      return "Planlandı";
    case "in_progress":
      return "Devam ediyor";
    case "completed":
      return "Tamamlandı";
    case "cancelled":
      return "İptal edildi";
  }
}

function getStatusClassName(status: MeetingStatus) {
  switch (status) {
    case "planned":
      return "bg-sky-50 text-sky-700";
    case "in_progress":
      return "bg-amber-50 text-amber-700";
    case "completed":
      return "bg-emerald-50 text-emerald-700";
    case "cancelled":
      return "bg-slate-100 text-slate-500";
  }
}

function formatMeetingDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString("tr-TR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatMeetingTime(value: string) {
  return new Date(value).toLocaleTimeString("tr-TR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function MeetingsPage() {
  const router = useRouter();
  const { user } = useCurrentUser();
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [categories, setCategories] = useState<ContactOption[]>([]);
  const [institutions, setInstitutions] = useState<ContactOption[]>([]);
  const [locations, setLocations] = useState<string[]>([]);
  const [entryTypeFilter, setEntryTypeFilter] = useState<"all" | MeetingEntryType>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | MeetingStatus>("active");
  const [search, setSearch] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [formError, setFormError] = useState("");
  const [cancelError, setCancelError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [updatingStatusId, setUpdatingStatusId] = useState<number | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formInstance, setFormInstance] = useState(0);
  const [selectedMeeting, setSelectedMeeting] = useState<Meeting | null>(null);
  const [meetingToCancel, setMeetingToCancel] = useState<Meeting | null>(null);
  const canManageMeetings = canManageOperationsRole(user?.role);
  const isSystemAdmin = isSystemAdminRole(user?.role);

  useEffect(() => {
    if (!isAuthenticated()) {
      router.replace("/auth/login");
      return;
    }

    let isMounted = true;

    async function loadMeetings() {
      try {
        const [meetingPage, contactList, contactOptions, locationList] =
          await Promise.all([
            getMeetingsPage({
              page,
              search: search.trim() || undefined,
              entry_type:
                entryTypeFilter === "all" ? undefined : entryTypeFilter,
              status: statusFilter === "all" ? undefined : statusFilter,
            }),
            getContacts(),
            getContactOptions(),
            getMeetingLocations(),
          ]);
        if (isMounted) {
          setMeetings(meetingPage.results);
          setTotalCount(meetingPage.count);
          setContacts(contactList);
          setCategories(contactOptions.categories);
          setInstitutions(contactOptions.institutions);
          setLocations(locationList);
        }
      } catch (error: unknown) {
        if (!isMounted) {
          return;
        }

        if (axios.isAxiosError(error) && error.response?.status === 401) {
          clearAuthTokens();
          router.replace("/auth/login");
          return;
        }

        setErrorMessage(
          getErrorMessage(
            error,
            "Toplantı verileri yüklenemedi. Lütfen tekrar deneyin."
          )
        );
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    void loadMeetings();
    return () => {
      isMounted = false;
    };
  }, [router, page, search, entryTypeFilter, statusFilter]);

  function openCreateForm() {
    setSelectedMeeting(null);
    setFormError("");
    setFormInstance((current) => current + 1);
    setIsFormOpen(true);
  }

  function openEditForm(meeting: Meeting) {
    setSelectedMeeting(meeting);
    setFormError("");
    setFormInstance((current) => current + 1);
    setIsFormOpen(true);
  }

  function handleFormOpenChange(open: boolean) {
    if (isSaving) {
      return;
    }
    setIsFormOpen(open);
    if (!open) {
      setSelectedMeeting(null);
      setFormError("");
    }
  }

  async function handleQuickStatusChange(
    meeting: Meeting,
    nextStatus: Exclude<MeetingStatus, "cancelled">
  ) {
    if (meeting.status === nextStatus || meeting.status === "cancelled") {
      return;
    }
    setUpdatingStatusId(meeting.id);
    setErrorMessage("");
    try {
      const updated = await updateMeeting(meeting.id, { status: nextStatus });
      setMeetings((current) =>
        current.map((item) => (item.id === updated.id ? updated : item))
      );
    } catch (error: unknown) {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        clearAuthTokens();
        router.replace("/auth/login");
        return;
      }
      setErrorMessage(
        getErrorMessage(error, "Toplantı durumu güncellenemedi.")
      );
    } finally {
      setUpdatingStatusId(null);
    }
  }

  async function handleSaveMeeting(payload: MeetingPayload) {
    setIsSaving(true);
    setFormError("");
    try {
      const savedMeeting = selectedMeeting
        ? await updateMeeting(selectedMeeting.id, payload)
        : await createMeeting(payload);
      setMeetings((current) =>
        [...current.filter((meeting) => meeting.id !== savedMeeting.id), savedMeeting]
          .sort(
            (first, second) =>
              first.meeting_date.localeCompare(second.meeting_date) ||
              first.start_time.localeCompare(second.start_time)
          )
      );
      setIsFormOpen(false);
      setSelectedMeeting(null);
    } catch (error: unknown) {
      setFormError(
        getErrorMessage(error, "Toplantı kaydedilemedi. Lütfen tekrar deneyin.")
      );
    } finally {
      setIsSaving(false);
    }
  }

  function handleCancelOpenChange(open: boolean) {
    if (isCancelling) {
      return;
    }
    if (!open) {
      setMeetingToCancel(null);
      setCancelError("");
    }
  }

  async function handleCancelMeeting() {
    if (!meetingToCancel) {
      return;
    }
    setIsCancelling(true);
    setCancelError("");
    try {
      const cancelledMeeting = await cancelMeeting(meetingToCancel.id);
      setMeetings((current) =>
        current.map((meeting) =>
          meeting.id === cancelledMeeting.id ? cancelledMeeting : meeting
        )
      );
      setMeetingToCancel(null);
    } catch (error: unknown) {
      setCancelError(
        getErrorMessage(error, "Toplantı iptal edilemedi. Lütfen tekrar deneyin.")
      );
    } finally {
      setIsCancelling(false);
    }
  }

  const filteredMeetings = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("tr-TR");
    if (!query) {
      return meetings;
    }

    return meetings.filter((meeting) =>
      [
        meeting.title,
        meeting.location ?? "",
        meeting.agenda ?? "",
        meeting.notes ?? "",
        meeting.institution_name ?? "",
        ...meeting.participant_contacts.map((contact) =>
          getParticipantName(contact.first_name, contact.last_name)
        ),
      ].some((value) => value.toLocaleLowerCase("tr-TR").includes(query))
    );
  }, [meetings, search]);

  if (isLoading) {
    return (
      <div className="space-y-5" aria-busy="true">
        <div className="h-8 w-52 animate-pulse rounded bg-slate-200" />
        <Card>
          <CardContent className="space-y-4 py-5">
            {Array.from({ length: 5 }, (_, index) => (
              <div
                key={index}
                className="h-14 animate-pulse rounded-lg bg-slate-100"
              />
            ))}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (errorMessage) {
    return (
      <Card className="border-red-200">
        <CardHeader>
          <CardTitle className="text-red-800">Toplantılar yüklenemedi</CardTitle>
          <CardDescription role="alert">{errorMessage}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-semibold text-[#16877F]">Planlama</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#10243A]">
            Toplantı &amp; Etkinlik
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Toplantıları, etkinlik programlarını ve katılımcıları yönetin.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-600 shadow-sm">
            <CalendarDays aria-hidden="true" className="size-4 text-[#16877F]" />
            {totalCount.toLocaleString("tr-TR")} kayıt
          </span>
          {canManageMeetings && (
            <Button className="gap-2" onClick={openCreateForm} type="button">
              <Plus aria-hidden="true" />
              Yeni Toplantı / Etkinlik
            </Button>
          )}
        </div>
      </header>

      <Card className="overflow-hidden border-slate-200/80 shadow-sm">
        <CardHeader className="border-b border-teal-100/80 bg-gradient-to-r from-teal-50/80 via-white to-slate-50/70 pb-4">
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <CardTitle className="text-base font-semibold text-slate-900">
                  Hızlı Arama ve Toplantı Listesi
                </CardTitle>
                <CardDescription>
                  Başlık, kurum, konum veya katılımcıya göre arayın.
                </CardDescription>
              </div>
              {(search || statusFilter !== "active" || entryTypeFilter !== "all") && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setStatusFilter("active");
                    setEntryTypeFilter("all");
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
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#16877F]"
                />
                <Input
                  aria-label="Toplantılarda ara"
                  className="h-11 rounded-xl border-2 border-teal-200/90 bg-white pl-10 text-sm shadow-xs placeholder:text-slate-400 focus-visible:border-[#16877F] focus-visible:ring-teal-500/20"
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                  placeholder="Toplantılarda ara: Başlık, kurum, konum veya katılımcı..."
                  type="search"
                  value={search}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex h-11 items-center rounded-xl border border-slate-200 bg-white p-1 text-xs">
                  {(
                    [
                      { id: "all", label: "Tümü" },
                      { id: "meeting", label: "Toplantılar" },
                      { id: "event", label: "Etkinlikler" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setEntryTypeFilter(tab.id);
                        setPage(1);
                      }}
                      className={`h-8 cursor-pointer rounded-lg px-3 font-medium transition-colors ${
                        entryTypeFilter === tab.id
                          ? "bg-[#16877F] text-white shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <div className="inline-flex h-11 items-center rounded-xl border border-slate-200 bg-white p-1 text-xs">
                  {(
                    [
                      { id: "active", label: "Aktif / Planlanan" },
                      { id: "completed", label: "Tamamlananlar" },
                      { id: "all", label: "Tümü" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setStatusFilter(tab.id);
                        setPage(1);
                      }}
                      className={`h-8 cursor-pointer rounded-lg px-3 font-medium transition-colors ${
                        statusFilter === tab.id
                          ? "bg-[#10243A] text-white shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent className="px-0 pb-0">
          <Table className="min-w-[780px] text-left">
            <TableHeader className="border-y border-slate-200 bg-slate-100/90">
              <TableRow className="hover:bg-transparent">
                <TableHead className="px-5 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                  Toplantı / Etkinlik
                </TableHead>
                <TableHead className="py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                  Tarih ve saat
                </TableHead>
                {isSystemAdmin && (
                  <TableHead className="py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    Kurum
                  </TableHead>
                )}
                <TableHead className="py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                  Katılımcılar
                </TableHead>
                <TableHead className="py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                  Durum
                </TableHead>
                {canManageMeetings && (
                  <TableHead className="px-5 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    İşlemler
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-slate-100">
              {filteredMeetings.map((meeting) => (
                <TableRow key={meeting.id} className="hover:bg-slate-50/70">
                  <TableCell className="px-5 py-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          meeting.entry_type === "event"
                            ? "bg-amber-50 text-amber-800"
                            : "bg-teal-50 text-[#16877F]"
                        }`}
                      >
                        {meeting.entry_type === "event"
                          ? "Etkinlik"
                          : "Toplantı"}
                      </span>
                      {canManageMeetings ? (
                        <button
                          type="button"
                          onClick={() => openEditForm(meeting)}
                          className="cursor-pointer text-left font-semibold text-slate-800 transition-colors hover:text-[#16877F] hover:underline focus-visible:outline-none focus-visible:underline"
                        >
                          {meeting.title}
                        </button>
                      ) : (
                        <p className="font-semibold text-slate-800">
                          {meeting.title}
                        </p>
                      )}
                    </div>
                    {meeting.location && (
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                        <MapPin aria-hidden="true" className="size-3" />
                        {meeting.location}
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="py-2.5">
                    <p className="font-medium text-slate-700">
                      {formatMeetingDate(meeting.meeting_date)}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                      <Clock3 aria-hidden="true" className="size-3" />
                      {formatMeetingTime(meeting.start_time)}–{formatMeetingTime(meeting.end_time)}
                    </p>
                  </TableCell>
                  {isSystemAdmin && (
                    <TableCell className="py-2.5 text-slate-600">
                      {meeting.institution_name || "Sistem yöneticisi"}
                    </TableCell>
                  )}
                  <TableCell className="py-2.5">
                    {meeting.participant_contacts.length > 0 ? (
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5">
                          <UsersRound
                            aria-hidden="true"
                            className="size-4 shrink-0 text-teal-700"
                          />
                          <span className="inline-flex items-center rounded-full bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-700">
                            {meeting.participant_contacts.length} kişi
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">
                          {meeting.participant_contacts
                            .slice(0, 2)
                            .map((contact) =>
                              getParticipantName(
                                contact.first_name,
                                contact.last_name
                              )
                            )
                            .join(", ")}
                          {meeting.participant_contacts.length > 2 &&
                            ` +${meeting.participant_contacts.length - 2}`}
                        </p>
                      </div>
                    ) : (
                      <span className="text-sm text-slate-400">Katılımcı yok</span>
                    )}
                  </TableCell>
                  <TableCell className="py-4">
                    {canManageMeetings && meeting.status !== "cancelled" ? (
                      <select
                        aria-label={`${meeting.title} durumu`}
                        disabled={updatingStatusId === meeting.id}
                        value={meeting.status}
                        onChange={(event) =>
                          void handleQuickStatusChange(
                            meeting,
                            event.target.value as Exclude<
                              MeetingStatus,
                              "cancelled"
                            >
                          )
                        }
                        className={`cursor-pointer rounded-full border border-transparent px-2.5 py-1 text-xs font-semibold outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 ${getStatusClassName(meeting.status)}`}
                      >
                        <option value="planned">Planlandı</option>
                        <option value="in_progress">Devam ediyor</option>
                        <option value="completed">Tamamlandı</option>
                      </select>
                    ) : (
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusClassName(meeting.status)}`}
                      >
                        {getStatusLabel(meeting.status)}
                      </span>
                    )}
                  </TableCell>
                  {canManageMeetings && (
                    <TableCell className="px-6 py-3">
                      <div className="flex justify-end gap-1">
                        {!["completed", "cancelled"].includes(meeting.status) && (
                          <Button
                            aria-label={`${meeting.title} toplantısını tamamlandı olarak işaretle`}
                            title="Tamamlandı olarak işaretle"
                            disabled={updatingStatusId === meeting.id}
                            onClick={() =>
                              void handleQuickStatusChange(meeting, "completed")
                            }
                            size="icon-sm"
                            type="button"
                            variant="ghost"
                          >
                            <CheckCircle2
                              aria-hidden="true"
                              className="text-emerald-700"
                            />
                          </Button>
                        )}
                        {meeting.status !== "cancelled" && (
                          <Button
                            aria-label={`${meeting.title} toplantısını düzenle`}
                            onClick={() => openEditForm(meeting)}
                            size="icon-sm"
                            type="button"
                            variant="ghost"
                          >
                            <Pencil aria-hidden="true" />
                          </Button>
                        )}
                        {!["completed", "cancelled"].includes(meeting.status) && (
                          <Button
                            aria-label={`${meeting.title} toplantısını iptal et`}
                            onClick={() => {
                              setMeetingToCancel(meeting);
                              setCancelError("");
                            }}
                            size="icon-sm"
                            type="button"
                            variant="ghost"
                          >
                            <XCircle
                              aria-hidden="true"
                              className="text-red-600"
                            />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))}
              {filteredMeetings.length === 0 && (
                <TableRow>
                  <TableCell
                    className="px-6 py-14 text-center"
                    colSpan={canManageMeetings ? 6 : 5}
                  >
                    <CalendarDays
                      aria-hidden="true"
                      className="mx-auto mb-3 size-8 text-slate-300"
                      strokeWidth={1.5}
                    />
                    <p className="font-medium text-slate-700">
                      {meetings.length === 0
                        ? "Henüz toplantı kaydı bulunmuyor."
                        : "Aramanızla eşleşen toplantı bulunamadı."}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      {meetings.length === 0
                        ? "Yeni toplantılar oluşturulduğunda burada görünecek."
                        : "Farklı bir arama terimi deneyin."}
                    </p>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          <div className="border-t border-slate-100 px-6 py-3">
            <p className="text-xs text-slate-500">
              {totalCount.toLocaleString("tr-TR")} kayıt
            </p>
          </div>
          <PaginationControls
            page={page}
            pageSize={20}
            totalCount={totalCount}
            onPageChange={setPage}
          />
        </CardContent>
      </Card>

      <MeetingFormDialog
        key={formInstance}
        categories={categories}
        contacts={contacts}
        errorMessage={formError}
        institutions={institutions}
        locations={locations}
        isOpen={isFormOpen}
        isSaving={isSaving}
        isSystemAdmin={isSystemAdmin && !user?.institution_id}
        meeting={selectedMeeting}
        onOpenChange={handleFormOpenChange}
        onSave={handleSaveMeeting}
        onContactCreated={(contact) =>
          setContacts((prev) => [contact, ...prev])
        }
      />
      <MeetingCancelDialog
        errorMessage={cancelError}
        isCancelling={isCancelling}
        isOpen={meetingToCancel !== null}
        meetingTitle={meetingToCancel?.title ?? null}
        onConfirm={handleCancelMeeting}
        onOpenChange={handleCancelOpenChange}
      />
    </div>
  );
}
