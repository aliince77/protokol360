"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ListTodo,
  Plus,
  StickyNote,
  UserCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { canManageOperationsRole } from "@/services/users";
import {
  Card,
  CardContent,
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useCurrentUser } from "@/components/layout/current-user-context";
import { MeetingFormDialog } from "@/components/meetings/meeting-form-dialog";
import { TaskFormDialog } from "@/components/tasks/task-form-dialog";
import { VisitFormDialog } from "@/components/visits/visit-form-dialog";
import { createVisit, type VisitPayload } from "@/services/visits";
import {
  createOfficialNote,
  getOfficialNote,
  toggleOfficialNoteResolve,
  updateOfficialNote,
  type OfficialNotePriority,
} from "@/services/official-notes";
import {
  getContactOptions,
  getContacts,
  type Contact,
  type ContactOption,
} from "@/services/contacts";
import {
  getDashboardCalendar,
  type CalendarItem,
} from "@/services/dashboard";
import {
  createMeeting,
  getMeeting,
  getMeetingLocations,
  updateMeeting,
  type Meeting,
  type MeetingPayload,
} from "@/services/meetings";
import {
  createTask,
  getTask,
  getTaskAssignees,
  updateTask,
  type Task,
  type TaskAssignee,
  type TaskPayload,
} from "@/services/tasks";

type CalendarViewMode = "month" | "week" | "day";

const WEEKDAY_LABELS = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];

function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getMonday(date: Date): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = copy.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

function getMonthRange(anchor: Date) {
  const start = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const end = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
  return { start, end };
}

function getWeekRange(anchor: Date) {
  const start = getMonday(anchor);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return { start, end };
}

interface AgendaCalendarPanelProps {
  onDataChanged?: () => void;
}

export function AgendaCalendarPanel({ onDataChanged }: AgendaCalendarPanelProps) {
  const { user } = useCurrentUser();
  const todayIso = useMemo(() => toIsoDate(new Date()), []);

  const [viewMode, setViewMode] = useState<CalendarViewMode>("month");
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    toIsoDate(new Date())
  );
  const [items, setItems] = useState<CalendarItem[]>([]);
  const [loadedRangeKey, setLoadedRangeKey] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<number | null>(null);
  const [editingNoteDate, setEditingNoteDate] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [newTime, setNewTime] = useState("18:00");
  const [newPriority, setNewPriority] =
    useState<OfficialNotePriority>("normal");
  const [newDescription, setNewDescription] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [isMeetingOpen, setIsMeetingOpen] = useState(false);
  const [editingMeeting, setEditingMeeting] = useState<Meeting | null>(null);
  const [meetingContacts, setMeetingContacts] = useState<Contact[]>([]);
  const [meetingCategories, setMeetingCategories] = useState<ContactOption[]>([]);
  const [meetingInstitutions, setMeetingInstitutions] = useState<
    ContactOption[]
  >([]);
  const [meetingLocations, setMeetingLocations] = useState<string[]>([]);
  const [isSavingMeeting, setIsSavingMeeting] = useState(false);
  const [meetingError, setMeetingError] = useState("");

  const [isTaskOpen, setIsTaskOpen] = useState(false);
  const [isVisitOpen, setIsVisitOpen] = useState(false);
  const [isSavingVisit, setIsSavingVisit] = useState(false);
  const [visitError, setVisitError] = useState("");
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [taskAssignees, setTaskAssignees] = useState<TaskAssignee[]>([]);
  const [isSavingTask, setIsSavingTask] = useState(false);
  const [taskError, setTaskError] = useState("");

  const canManageAgenda = canManageOperationsRole(user?.role);
  const showInstitutionSelect =
    user?.role === "Sistem Yöneticisi" && !user?.institution_id;

  const activeRange = useMemo(() => {
    if (viewMode === "month") {
      return getMonthRange(anchorDate);
    }
    if (viewMode === "week") {
      return getWeekRange(anchorDate);
    }
    const day = new Date(`${selectedDate}T00:00:00`);
    return { start: day, end: day };
  }, [viewMode, anchorDate, selectedDate]);

  const activeRangeKey = `${toIsoDate(activeRange.start)}:${toIsoDate(activeRange.end)}`;
  const isLoading = loadedRangeKey !== activeRangeKey;

  const [isLiveHighlighted, setIsLiveHighlighted] = useState(false);
  const liveHighlightTimeoutRef = useRef<number | null>(null);

  const loadCalendar = useCallback(async () => {
    const startStr = toIsoDate(activeRange.start);
    const endStr = toIsoDate(activeRange.end);
    const key = `${startStr}:${endStr}`;
    const data = await getDashboardCalendar(startStr, endStr);
    setItems(data);
    setLoadedRangeKey(key);
  }, [activeRange]);

  useEffect(() => {
    function handleDataUpdated() {
      void loadCalendar().catch(() => {
        // Keep existing calendar items on background refresh
      });
      setIsLiveHighlighted(true);
      if (liveHighlightTimeoutRef.current) {
        window.clearTimeout(liveHighlightTimeoutRef.current);
      }
      liveHighlightTimeoutRef.current = window.setTimeout(() => {
        setIsLiveHighlighted(false);
      }, 4_000);
    }
    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        void loadCalendar().catch(() => {
          // Keep existing calendar items on background refresh
        });
      }
    }
    window.addEventListener("protokol360:data-updated", handleDataUpdated);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("protokol360:data-updated", handleDataUpdated);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (liveHighlightTimeoutRef.current) {
        window.clearTimeout(liveHighlightTimeoutRef.current);
      }
    };
  }, [loadCalendar]);

  useEffect(() => {
    let isMounted = true;
    const startStr = toIsoDate(activeRange.start);
    const endStr = toIsoDate(activeRange.end);
    const key = `${startStr}:${endStr}`;

    getDashboardCalendar(startStr, endStr)
      .then((data) => {
        if (isMounted) {
          setItems(data);
          setLoadedRangeKey(key);
        }
      })
      .catch(() => {
        if (isMounted) {
          setLoadedRangeKey(key);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [activeRange]);

  const itemsByDate = useMemo(() => {
    const map = new Map<string, CalendarItem[]>();
    for (const item of items) {
      const list = map.get(item.date) ?? [];
      list.push(item);
      map.set(item.date, list);
    }
    return map;
  }, [items]);

  const selectedDayItems = useMemo(
    () => itemsByDate.get(selectedDate) ?? [],
    [itemsByDate, selectedDate]
  );

  const monthCells = useMemo(() => {
    const firstOfMonth = new Date(
      anchorDate.getFullYear(),
      anchorDate.getMonth(),
      1
    );
    const totalDays = new Date(
      anchorDate.getFullYear(),
      anchorDate.getMonth() + 1,
      0
    ).getDate();
    const startOffset = (firstOfMonth.getDay() + 6) % 7;
    const cells: (Date | null)[] = [];

    for (let i = 0; i < startOffset; i += 1) {
      cells.push(null);
    }
    for (let d = 1; d <= totalDays; d += 1) {
      cells.push(new Date(anchorDate.getFullYear(), anchorDate.getMonth(), d));
    }
    return cells;
  }, [anchorDate]);

  const weekDays = useMemo(() => {
    const monday = getMonday(anchorDate);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      return d;
    });
  }, [anchorDate]);

  function handlePrev() {
    if (viewMode === "month") {
      setAnchorDate(
        new Date(anchorDate.getFullYear(), anchorDate.getMonth() - 1, 1)
      );
    } else if (viewMode === "week") {
      const prev = new Date(anchorDate);
      prev.setDate(prev.getDate() - 7);
      setAnchorDate(prev);
    } else {
      const prev = new Date(`${selectedDate}T00:00:00`);
      prev.setDate(prev.getDate() - 1);
      setSelectedDate(toIsoDate(prev));
      setAnchorDate(prev);
    }
  }

  function handleNext() {
    if (viewMode === "month") {
      setAnchorDate(
        new Date(anchorDate.getFullYear(), anchorDate.getMonth() + 1, 1)
      );
    } else if (viewMode === "week") {
      const next = new Date(anchorDate);
      next.setDate(next.getDate() + 7);
      setAnchorDate(next);
    } else {
      const next = new Date(`${selectedDate}T00:00:00`);
      next.setDate(next.getDate() + 1);
      setSelectedDate(toIsoDate(next));
      setAnchorDate(next);
    }
  }

  function handleJumpToday() {
    const now = new Date();
    setAnchorDate(now);
    setSelectedDate(toIsoDate(now));
  }

  async function handleToggleOfficialNote(sourceId: number) {
    setTogglingId(sourceId);
    try {
      await toggleOfficialNoteResolve(sourceId);
      await loadCalendar();
      onDataChanged?.();
    } finally {
      setTogglingId(null);
    }
  }

  async function openEditNoteModal(noteId: number) {
    setFormError("");
    try {
      const fullNote = await getOfficialNote(noteId);
      const parsed = fullNote.remind_at ? new Date(fullNote.remind_at) : null;
      const valid = parsed && !Number.isNaN(parsed.getTime()) ? parsed : null;
      setEditingNoteId(fullNote.id);
      setEditingNoteDate(valid ? toIsoDate(valid) : selectedDate);
      setNewTitle(fullNote.title);
      setNewDescription(fullNote.content || "");
      setNewPriority(fullNote.priority);
      setNewTime(
        valid
          ? `${String(valid.getHours()).padStart(2, "0")}:${String(
              valid.getMinutes()
            ).padStart(2, "0")}`
          : "18:00"
      );
      setIsAddOpen(true);
    } catch {
      // ignore fetch error
    }
  }

  async function handleCreateOfficialNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newTitle.trim()) {
      setFormError("Başlık zorunludur.");
      return;
    }
    setIsSaving(true);
    setFormError("");
    try {
      const targetDate = editingNoteDate || selectedDate;
      const payload = {
        title: newTitle.trim(),
        content: newDescription.trim(),
        remind_at: new Date(`${targetDate}T${newTime || "18:00"}:00`).toISOString(),
        priority: newPriority,
      };
      if (editingNoteId !== null) {
        await updateOfficialNote(editingNoteId, payload);
      } else {
        await createOfficialNote(payload);
      }
      setEditingNoteId(null);
      setEditingNoteDate(null);
      setNewTitle("");
      setNewTime("18:00");
      setNewDescription("");
      setNewPriority("normal");
      setIsAddOpen(false);
      await loadCalendar();
      onDataChanged?.();
    } catch {
      setFormError("Makam notu kaydedilemedi.");
    } finally {
      setIsSaving(false);
    }
  }

  async function ensureMeetingOptionsLoaded() {
    if (meetingContacts.length === 0) {
      try {
        const [contactsData, optionsData, locationsData] = await Promise.all([
          getContacts(),
          getContactOptions(),
          getMeetingLocations(),
        ]);
        setMeetingContacts(contactsData);
        setMeetingCategories(optionsData.categories);
        setMeetingInstitutions(optionsData.institutions);
        setMeetingLocations(locationsData);
      } catch {
        // Keep empty options if fetch fails
      }
    }
  }

  async function openMeetingModal() {
    setMeetingError("");
    setEditingMeeting(null);
    setIsMeetingOpen(true);
    await ensureMeetingOptionsLoaded();
  }

  async function openVisitModal() {
    setVisitError("");
    setIsVisitOpen(true);
    if (meetingContacts.length === 0) {
      try {
        const contactsData = await getContacts();
        setMeetingContacts(contactsData);
      } catch {
        // Keep empty contacts if fetch fails
      }
    }
  }

  async function handleCreateVisit(payload: VisitPayload) {
    setIsSavingVisit(true);
    setVisitError("");
    try {
      await createVisit(payload);
      setIsVisitOpen(false);
      await loadCalendar();
      onDataChanged?.();
    } catch {
      setVisitError("Ziyaret kaydı oluşturulamadı. Lütfen alanları kontrol edin.");
    } finally {
      setIsSavingVisit(false);
    }
  }

  async function openEditMeetingModal(meetingId: number) {
    setMeetingError("");
    try {
      const [fullMeeting] = await Promise.all([
        getMeeting(meetingId),
        ensureMeetingOptionsLoaded(),
      ]);
      setEditingMeeting(fullMeeting);
      setIsMeetingOpen(true);
    } catch {
      // ignore fetch error
    }
  }

  async function handleCreateMeeting(payload: MeetingPayload) {
    setIsSavingMeeting(true);
    setMeetingError("");
    try {
      if (editingMeeting) {
        await updateMeeting(editingMeeting.id, payload);
      } else {
        await createMeeting(payload);
      }
      if (payload.location && !meetingLocations.includes(payload.location)) {
        setMeetingLocations((prev) =>
          [...prev, payload.location].sort((a, b) => a.localeCompare(b, "tr"))
        );
      }
      setIsMeetingOpen(false);
      setEditingMeeting(null);
      await loadCalendar();
      onDataChanged?.();
    } catch {
      setMeetingError("Toplantı kaydedilirken bir hata oluştu.");
    } finally {
      setIsSavingMeeting(false);
    }
  }

  async function openTaskModal() {
    setTaskError("");
    setEditingTask(null);
    setIsTaskOpen(true);
    if (taskAssignees.length === 0) {
      try {
        const assigneesData = await getTaskAssignees();
        setTaskAssignees(assigneesData);
      } catch {
        // Keep empty assignees if fetch fails
      }
    }
  }

  async function openEditTaskModal(taskId: number) {
    setTaskError("");
    try {
      const [fullTask, assigneesData] = await Promise.all([
        getTask(taskId),
        taskAssignees.length > 0 ? Promise.resolve(taskAssignees) : getTaskAssignees(),
      ]);
      setTaskAssignees(assigneesData);
      setEditingTask(fullTask);
      setIsTaskOpen(true);
    } catch {
      // ignore fetch error
    }
  }

  async function handleCreateTask(payload: TaskPayload) {
    setIsSavingTask(true);
    setTaskError("");
    try {
      if (editingTask) {
        await updateTask(editingTask.id, payload);
      } else {
        await createTask(payload);
      }
      setIsTaskOpen(false);
      setEditingTask(null);
      await loadCalendar();
      onDataChanged?.();
    } catch {
      setTaskError("Görev kaydedilirken bir hata oluştu.");
    } finally {
      setIsSavingTask(false);
    }
  }

  const periodTitle = useMemo(() => {
    if (viewMode === "month") {
      return anchorDate.toLocaleDateString("tr-TR", {
        month: "long",
        year: "numeric",
      });
    }
    if (viewMode === "week") {
      const { start, end } = getWeekRange(anchorDate);
      return `${start.toLocaleDateString("tr-TR", {
        day: "numeric",
        month: "short",
      })} – ${end.toLocaleDateString("tr-TR", {
        day: "numeric",
        month: "short",
      })}`;
    }
    return new Date(`${selectedDate}T00:00:00`).toLocaleDateString("tr-TR", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }, [viewMode, anchorDate, selectedDate]);

  return (
    <>
      <Card
        className={`border border-slate-200/80 shadow-sm transition-all duration-700 ${
          isLiveHighlighted ? "ring-2 ring-[#16877F]/50 shadow-md" : ""
        }`}
      >
        <CardHeader className="space-y-3 border-b border-slate-100 pb-4">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-800">
              <CalendarDays className="size-4 text-[#16877F]" />
              Ajanda
              {isLiveHighlighted && (
                <span className="inline-flex items-center rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-[#16877F] animate-pulse">
                  Güncellendi
                </span>
              )}
            </CardTitle>

            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
              {(
                [
                  { id: "day", label: "Bugün" },
                  { id: "week", label: "Bu Hafta" },
                  { id: "month", label: "Bu Ay" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setViewMode(tab.id);
                    if (tab.id === "day") {
                      const now = new Date();
                      setAnchorDate(now);
                      setSelectedDate(toIsoDate(now));
                    }
                  }}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    viewMode === tab.id
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <Button
                aria-label="Önceki dönem"
                size="icon"
                variant="ghost"
                className="size-7"
                onClick={handlePrev}
              >
                <ChevronLeft className="size-4" />
              </Button>
              <span className="min-w-32 text-center text-sm font-semibold capitalize text-slate-800">
                {periodTitle}
              </span>
              <Button
                aria-label="Sonraki dönem"
                size="icon"
                variant="ghost"
                className="size-7"
                onClick={handleNext}
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>

            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 px-2.5 text-xs"
              onClick={handleJumpToday}
            >
              Bugün
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4 pt-4">
          {viewMode === "month" && (
            <div className="space-y-2">
              <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-slate-400">
                {WEEKDAY_LABELS.map((label) => (
                  <div key={label} className="py-1">
                    {label}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {monthCells.map((cell, index) => {
                  if (!cell) {
                    return <div key={`empty-${index}`} className="h-11" />;
                  }
                  const iso = toIsoDate(cell);
                  const dayItems = itemsByDate.get(iso) ?? [];
                  const hasMeeting = dayItems.some((i) => i.type === "meeting");
                  const hasNote = dayItems.some(
                    (i) => i.type === "official_note"
                  );
                  const hasTask = dayItems.some((i) => i.type === "task");
                  const hasVisit = dayItems.some((i) => i.type === "visit");
                  const isSelected = iso === selectedDate;
                  const isToday = iso === todayIso;

                  return (
                    <button
                      key={iso}
                      type="button"
                      onClick={() => setSelectedDate(iso)}
                      className={`flex h-11 flex-col items-center justify-center rounded-lg border text-xs transition-colors ${
                        isSelected
                          ? "border-[#16877F] bg-[#16877F] font-semibold text-white"
                          : isToday
                            ? "border-teal-300 bg-teal-50/70 font-semibold text-teal-900"
                            : "border-transparent text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <span>{cell.getDate()}</span>
                      <span className="mt-0.5 flex h-1.5 items-center gap-0.5">
                        {hasMeeting && (
                          <span
                            className={`size-1.5 rounded-full ${
                              isSelected ? "bg-white" : "bg-[#16877F]"
                            }`}
                          />
                        )}
                        {hasNote && (
                          <span
                            className={`size-1.5 rounded-full ${
                              isSelected ? "bg-amber-200" : "bg-[#C5A66A]"
                            }`}
                          />
                        )}
                        {hasTask && (
                          <span
                            className={`size-1.5 rounded-full ${
                              isSelected ? "bg-slate-200" : "bg-slate-500"
                            }`}
                          />
                        )}
                        {hasVisit && (
                          <span
                            className={`size-1.5 rounded-full ${
                              isSelected ? "bg-indigo-200" : "bg-indigo-500"
                            }`}
                          />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {viewMode === "week" && (
            <div className="grid grid-cols-7 gap-1">
              {weekDays.map((day) => {
                const iso = toIsoDate(day);
                const dayItems = itemsByDate.get(iso) ?? [];
                const isSelected = iso === selectedDate;
                const isToday = iso === todayIso;
                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => setSelectedDate(iso)}
                    className={`flex flex-col items-center rounded-lg border py-2 text-xs transition-colors ${
                      isSelected
                        ? "border-[#16877F] bg-[#16877F] font-semibold text-white"
                        : isToday
                          ? "border-teal-300 bg-teal-50/70 font-semibold text-teal-900"
                          : "border-slate-200/70 text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <span className="text-[10px] opacity-80">
                      {WEEKDAY_LABELS[(day.getDay() + 6) % 7]}
                    </span>
                    <span className="mt-0.5 text-sm">{day.getDate()}</span>
                    <span className="mt-1 text-[10px] opacity-80">
                      {dayItems.length > 0 ? `${dayItems.length}` : "·"}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center justify-center gap-4 border-y border-slate-100 py-2 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-[#16877F]" />
              Toplantı
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-[#C5A66A]" />
              Not / Hatırlatma
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-slate-500" />
              Görev
            </span>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {new Date(`${selectedDate}T00:00:00`).toLocaleDateString(
                  "tr-TR",
                  {
                    day: "numeric",
                    month: "long",
                    weekday: "long",
                  }
                )}
              </h3>
              {Boolean(user) && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 gap-1 px-2 text-xs"
                    >
                      <Plus className="size-3.5" />
                      Ekle
                      <ChevronDown className="size-3 text-slate-400" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    {canManageAgenda && (
                      <DropdownMenuItem onSelect={() => void openMeetingModal()}>
                        <CalendarDays className="size-4 text-[#16877F]" />
                        Toplantı / Etkinlik Ekle
                      </DropdownMenuItem>
                    )}
                    {canManageAgenda && (
                      <DropdownMenuItem onSelect={() => void openVisitModal()}>
                        <UserCheck className="size-4 text-indigo-600" />
                        Ziyaret / Misafir Ekle
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem onSelect={() => void openTaskModal()}>
                      <ListTodo className="size-4 text-slate-600" />
                      Görev Ekle
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => {
                        setEditingNoteId(null);
                        setEditingNoteDate(null);
                        setNewTitle("");
                        setNewDescription("");
                        setNewTime("18:00");
                        setNewPriority("normal");
                        setFormError("");
                        setIsAddOpen(true);
                      }}
                    >
                      <StickyNote className="size-4 text-[#C5A66A]" />
                      Not / Hatırlatma Ekle
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>

            {isLoading ? (
              <p className="py-4 text-center text-xs text-slate-400">
                Program yükleniyor...
              </p>
            ) : selectedDayItems.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500">
                Bu gün için kayıtlı program bulunmuyor.
              </p>
            ) : (
              <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {selectedDayItems.map((item) => {
                  const href =
                    item.type === "meeting"
                      ? "/meetings"
                      : item.type === "task"
                        ? "/tasks"
                        : "/official-notes";

                  return (
                    <li
                      key={item.id}
                      className="flex items-start gap-2.5 rounded-lg border border-slate-200/80 bg-slate-50/60 p-2.5 text-xs"
                    >
                      <span
                        className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md ${
                          item.type === "meeting"
                            ? "bg-teal-50 text-[#16877F]"
                            : item.type === "official_note"
                              ? "bg-amber-50 text-amber-700"
                              : item.type === "visit"
                                ? "bg-indigo-50 text-indigo-700"
                                : "bg-slate-200/70 text-slate-700"
                        }`}
                      >
                        {item.type === "meeting" ? (
                          <CalendarDays className="size-3.5" />
                        ) : item.type === "official_note" ? (
                          <StickyNote className="size-3.5" />
                        ) : item.type === "visit" ? (
                          <UserCheck className="size-3.5" />
                        ) : (
                          <ListTodo className="size-3.5" />
                        )}
                      </span>

                      <div className="min-w-0 flex-1">
                        {item.type === "meeting" && canManageAgenda ? (
                          <button
                            type="button"
                            onClick={() => void openEditMeetingModal(item.source_id)}
                            title="Düzenlemek için tıklayın"
                            className={`block w-full cursor-pointer truncate text-left font-medium hover:text-[#16877F] hover:underline ${
                              item.completed
                                ? "text-slate-400 line-through"
                                : "text-slate-800"
                            }`}
                          >
                            {item.title}
                          </button>
                        ) : item.type === "task" && canManageAgenda ? (
                          <button
                            type="button"
                            onClick={() => void openEditTaskModal(item.source_id)}
                            title="Düzenlemek için tıklayın"
                            className={`block w-full cursor-pointer truncate text-left font-medium hover:text-[#16877F] hover:underline ${
                              item.completed
                                ? "text-slate-400 line-through"
                                : "text-slate-800"
                            }`}
                          >
                            {item.title}
                          </button>
                        ) : item.type === "official_note" &&
                          (canManageAgenda || item.created_by === user?.id) ? (
                          <button
                            type="button"
                            onClick={() => void openEditNoteModal(item.source_id)}
                            title="Düzenlemek için tıklayın"
                            className={`block w-full cursor-pointer truncate text-left font-medium hover:text-[#16877F] hover:underline ${
                              item.completed
                                ? "text-slate-400 line-through"
                                : "text-slate-800"
                            }`}
                          >
                            {item.title}
                          </button>
                        ) : (
                          <Link
                            href={href}
                            className={`block truncate font-medium hover:underline ${
                              item.completed
                                ? "text-slate-400 line-through"
                                : "text-slate-800"
                            }`}
                          >
                            {item.title}
                          </Link>
                        )}
                        <p className="mt-0.5 truncate text-[11px] text-slate-500">
                          {item.time ? `${item.time} • ` : ""}
                          {item.type === "meeting"
                            ? item.entry_type === "event"
                              ? "Etkinlik"
                              : "Toplantı"
                            : item.type === "official_note"
                              ? "Not / Hatırlatma"
                              : item.type === "visit"
                                ? item.entry_type === "incoming"
                                  ? "Gelen Misafir"
                                  : "Yapılan Ziyaret"
                                : "Görev"}
                          {item.subtitle ? ` • ${item.subtitle}` : ""}
                        </p>
                        {item.type === "official_note" && item.created_by_name && (
                          <p className="mt-0.5 truncate text-[11px] font-medium text-amber-800/80">
                            Ekleyen: {item.created_by_name}
                          </p>
                        )}
                      </div>

                      {item.type === "official_note" &&
                        (canManageAgenda || item.created_by === user?.id) && (
                        <button
                          type="button"
                          disabled={togglingId === item.source_id}
                          onClick={() =>
                            void handleToggleOfficialNote(item.source_id)
                          }
                          title={
                            item.completed
                              ? "Beklemeye al"
                              : "İletildi olarak işaretle"
                          }
                          className={`flex size-6 shrink-0 items-center justify-center rounded-md border transition-colors ${
                            item.completed
                              ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                              : "border-slate-200 bg-white text-slate-400 hover:text-slate-700"
                          }`}
                        >
                          <Check className="size-3.5" />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </CardContent>
      </Card>

      <Dialog
        open={isAddOpen}
        onOpenChange={(open) => {
          if (!isSaving) {
            setIsAddOpen(open);
            if (!open) {
              setEditingNoteId(null);
              setEditingNoteDate(null);
            }
          }
        }}
      >
        <DialogContent className="sm:max-w-md" showCloseButton={!isSaving}>
          <DialogHeader>
            <DialogTitle>
              {editingNoteId !== null
                ? "Not / Hatırlatmayı Düzenle"
                : "Not / Hatırlatma Ekle"}
            </DialogTitle>
            <DialogDescription>
              {editingNoteId !== null
                ? "Seçili not/hatırlatma bilgilerini güncelleyin."
                : `${new Date(`${selectedDate}T00:00:00`).toLocaleDateString("tr-TR", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })} tarihi için hatırlatmalı not oluşturun.`}
            </DialogDescription>
          </DialogHeader>

          <form
            className="space-y-3"
            onSubmit={(e) => void handleCreateOfficialNote(e)}
          >
            <div className="space-y-1">
              <label
                htmlFor="agenda-title"
                className="text-sm font-medium text-slate-800"
              >
                Başlık
              </label>
              <Input
                id="agenda-title"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Örn: Kaymakam Bey'e Hatırlat"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="agenda-time"
                  className="text-sm font-medium text-slate-800"
                >
                  Hatırlatma Saati
                </label>
                <Input
                  id="agenda-time"
                  type="time"
                  value={newTime}
                  onChange={(e) => setNewTime(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="agenda-priority"
                  className="text-sm font-medium text-slate-800"
                >
                  Öncelik
                </label>
                <select
                  id="agenda-priority"
                  value={newPriority}
                  onChange={(e) =>
                    setNewPriority(e.target.value as OfficialNotePriority)
                  }
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
                >
                  <option value="normal">Normal</option>
                  <option value="urgent">Acil</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="agenda-desc"
                className="text-sm font-medium text-slate-800"
              >
                Not İçeriği (İsteğe bağlı)
              </label>
              <textarea
                id="agenda-desc"
                rows={3}
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Not detayını yazın..."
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
                onClick={() => setIsAddOpen(false)}
              >
                Vazgeç
              </Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving ? "Kaydediliyor..." : "Kaydet"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <MeetingFormDialog
        key={`cal-meeting-${editingMeeting?.id ?? "new"}-${selectedDate}-${isMeetingOpen ? "open" : "closed"}`}
        meeting={editingMeeting}
        contacts={meetingContacts}
        categories={meetingCategories}
        institutions={meetingInstitutions}
        locations={meetingLocations}
        isSystemAdmin={showInstitutionSelect}
        defaultDate={selectedDate}
        errorMessage={meetingError}
        isOpen={isMeetingOpen}
        isSaving={isSavingMeeting}
        onOpenChange={(open) => {
          setIsMeetingOpen(open);
          if (!open) setEditingMeeting(null);
        }}
        onSave={handleCreateMeeting}
        onContactCreated={(contact) =>
          setMeetingContacts((prev) => [contact, ...prev])
        }
      />

      <TaskFormDialog
        key={`cal-task-${editingTask?.id ?? "new"}-${selectedDate}-${isTaskOpen ? "open" : "closed"}`}
        task={editingTask}
        assignees={taskAssignees}
        lockAssigneeToUserId={!canManageAgenda ? (user?.id ?? null) : null}
        defaultDueDate={selectedDate}
        errorMessage={taskError}
        isOpen={isTaskOpen}
        isSaving={isSavingTask}
        onOpenChange={(open) => {
          setIsTaskOpen(open);
          if (!open) setEditingTask(null);
        }}
        onSubmit={handleCreateTask}
      />

      <VisitFormDialog
        isOpen={isVisitOpen}
        onOpenChange={setIsVisitOpen}
        visit={null}
        contacts={meetingContacts}
        defaultDate={selectedDate}
        isSaving={isSavingVisit}
        errorMessage={visitError}
        onSave={handleCreateVisit}
      />
    </>
  );
}
