"use client";

import axios from "axios";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  canManageOperationsRole,
  isSystemAdminRole,
  updateDashboardPreferences,
  type DashboardCardKey,
  type PinnedDashboardItem,
  type PinnedItemKind,
} from "@/services/users";
import {
  ArrowDownLeft,
  ArrowUpRight,
  BellRing,
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronRight,
  Clock3,
  GripVertical,
  ListTodo,
  MapPin,
  PhoneCall,
  Pin,
  Plus,
  StickyNote,
  Timer,
  UserCheck,
  X,
} from "lucide-react";
import {
  ConvertNoteToMeetingDialog,
  type ConvertibleNote,
} from "@/components/official-notes/convert-note-to-meeting-dialog";
import { MeetingFormDialog } from "@/components/meetings/meeting-form-dialog";
import { TaskFormDialog } from "@/components/tasks/task-form-dialog";
import {
  getContactOptions,
  getContacts,
  type Contact,
  type ContactOption,
} from "@/services/contacts";
import {
  getMeeting,
  getMeetingLocations,
  updateMeeting,
  type Meeting,
  type MeetingPayload,
} from "@/services/meetings";
import {
  getTask,
  getTaskAssignees,
  updateTask,
  type Task,
  type TaskAssignee,
  type TaskPayload,
} from "@/services/tasks";
import { Button } from "@/components/ui/button";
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
import { Input } from "@/components/ui/input";
import { useCurrentUser } from "@/components/layout/current-user-context";
import { AgendaCalendarPanel } from "@/components/dashboard/agenda-calendar-panel";
import { SystemAdminDashboard } from "@/components/dashboard/system-admin-dashboard";
import { clearAuthTokens, isAuthenticated } from "@/lib/auth";
import {
  getDashboard,
  type DashboardData,
  type DashboardPeriod,
  type DashboardReminder,
} from "@/services/dashboard";
import {
  createOfficialNote,
  toggleOfficialNoteResolve,
  updateOfficialNote,
  type OfficialNotePriority,
} from "@/services/official-notes";

const PERIOD_OPTIONS: { id: DashboardPeriod; label: string }[] = [
  { id: "today", label: "Bugün" },
  { id: "week", label: "Bu Hafta" },
  { id: "month", label: "Bu Ay" },
];

function getPeriodTitle(period: DashboardPeriod, noun: string) {
  if (period === "today") return `Bugünkü ${noun}`;
  if (period === "week") return `Bu Haftaki ${noun}`;
  return `Bu Ayki ${noun}`;
}

function formatCountdown(targetIso: string, nowMs: number) {
  const diffMs = new Date(targetIso).getTime() - nowMs;
  if (diffMs <= 0) return null;
  const totalMinutes = Math.ceil(diffMs / 60_000);
  if (totalMinutes < 60) {
    return `${totalMinutes} dk kaldı`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours} sa ${mins} dk kaldı` : `${hours} sa kaldı`;
}

const DEFAULT_CARD_ORDER: DashboardCardKey[] = [
  "meetings",
  "tasks",
  "notes",
  "visits",
];

function normalizeCardOrder(raw?: DashboardCardKey[]): DashboardCardKey[] {
  if (!Array.isArray(raw) || raw.length === 0) return DEFAULT_CARD_ORDER;
  const result: DashboardCardKey[] = [];
  for (const key of raw) {
    if (DEFAULT_CARD_ORDER.includes(key) && !result.includes(key)) {
      result.push(key);
    }
  }
  for (const key of DEFAULT_CARD_ORDER) {
    if (!result.includes(key)) result.push(key);
  }
  return result;
}

export default function DashboardPage() {
  const router = useRouter();
  const { user, isLoading: isUserLoading, setUser } = useCurrentUser();
  const [draggedCard, setDraggedCard] = useState<DashboardCardKey | null>(null);
  const [dragOverCard, setDragOverCard] = useState<DashboardCardKey | null>(null);
  const [justDroppedCard, setJustDroppedCard] =
    useState<DashboardCardKey | null>(null);
  const [localCardOrder, setLocalCardOrder] = useState<DashboardCardKey[] | null>(
    null
  );
  const [localPinnedItems, setLocalPinnedItems] = useState<
    PinnedDashboardItem[] | null
  >(null);
  const [draggedPinId, setDraggedPinId] = useState<string | null>(null);
  const [dragOverPinId, setDragOverPinId] = useState<string | null>(null);
  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [pinTitle, setPinTitle] = useState("");
  const [pinSubtitle, setPinSubtitle] = useState("");
  const [pinKind, setPinKind] = useState<PinnedItemKind>("custom");
  const isPureSystemAdmin = isSystemAdminRole(user?.role) && !user?.institution_id;
  const [data, setData] = useState<DashboardData | null>(null);
  const [meetingsPeriod, setMeetingsPeriod] =
    useState<DashboardPeriod>("today");
  const [showCompletedMeetings, setShowCompletedMeetings] = useState(false);
  const [tasksPeriod, setTasksPeriod] = useState<DashboardPeriod>("today");
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [dismissingId, setDismissingId] = useState<number | null>(null);
  const [resolvingReminder, setResolvingReminder] = useState<{
    id: number;
    title: string;
  } | null>(null);
  const [resolutionNote, setResolutionNote] = useState("");
  const [isReminderOpen, setIsReminderOpen] = useState(false);
  const [editingReminderId, setEditingReminderId] = useState<number | null>(null);
  const [remTitle, setRemTitle] = useState("");
  const [remContent, setRemContent] = useState("");
  const [remDateTime, setRemDateTime] = useState("");
  const [remPriority, setRemPriority] =
    useState<OfficialNotePriority>("normal");
  const [isSavingReminder, setIsSavingReminder] = useState(false);
  const [remError, setRemError] = useState("");
  const [convertingReminder, setConvertingReminder] =
    useState<ConvertibleNote | null>(null);
  const [editingMeeting, setEditingMeeting] = useState<Meeting | null>(null);
  const [isMeetingEditOpen, setIsMeetingEditOpen] = useState(false);
  const [isSavingMeetingEdit, setIsSavingMeetingEdit] = useState(false);
  const [meetingEditError, setMeetingEditError] = useState("");
  const [meetingContacts, setMeetingContacts] = useState<Contact[]>([]);
  const [meetingCategories, setMeetingCategories] = useState<ContactOption[]>([]);
  const [meetingInstitutions, setMeetingInstitutions] = useState<ContactOption[]>([]);
  const [meetingLocations, setMeetingLocations] = useState<string[]>([]);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [isTaskEditOpen, setIsTaskEditOpen] = useState(false);
  const [isSavingTaskEdit, setIsSavingTaskEdit] = useState(false);
  const [taskEditError, setTaskEditError] = useState("");
  const [taskAssignees, setTaskAssignees] = useState<TaskAssignee[]>([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isLiveHighlighted, setIsLiveHighlighted] = useState(false);
  const [pinToast, setPinToast] = useState<{
    message: string;
    variant: "pinned" | "unpinned";
  } | null>(null);
  const liveHighlightTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (!pinToast) return;
    const timer = window.setTimeout(() => {
      setPinToast(null);
    }, 2600);
    return () => window.clearTimeout(timer);
  }, [pinToast]);

  const isManager = canManageOperationsRole(user?.role);
  const canManageReminders = Boolean(user);

  useEffect(() => {
    if (!justDroppedCard) return;
    const timer = window.setTimeout(() => {
      setJustDroppedCard(null);
    }, 550);
    return () => window.clearTimeout(timer);
  }, [justDroppedCard]);

  useEffect(() => {
    const initialTimer = window.setTimeout(() => {
      setNowMs(Date.now());
    }, 0);
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(timer);
    };
  }, []);

  const refreshDashboard = useCallback(async () => {
    try {
      const response = await getDashboard({
        meetings_range: meetingsPeriod,
        tasks_range: tasksPeriod,
      });
      setData(response);
    } catch {
      // Keep existing state on background refresh
    }
  }, [meetingsPeriod, tasksPeriod]);

  useEffect(() => {
    function handleDataUpdated() {
      void refreshDashboard();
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
        void refreshDashboard();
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
  }, [refreshDashboard]);

  async function openEditMeetingModal(meetingId: number) {
    setMeetingEditError("");
    try {
      const [fullMeeting, contactsData, optionsData, locationsData] =
        await Promise.all([
          getMeeting(meetingId),
          meetingContacts.length > 0 ? Promise.resolve(meetingContacts) : getContacts(),
          meetingCategories.length > 0
            ? Promise.resolve({
                categories: meetingCategories,
                institutions: meetingInstitutions,
              })
            : getContactOptions(),
          meetingLocations.length > 0
            ? Promise.resolve(meetingLocations)
            : getMeetingLocations(),
        ]);
      setMeetingContacts(contactsData);
      setMeetingCategories(optionsData.categories);
      setMeetingInstitutions(optionsData.institutions);
      setMeetingLocations(locationsData);
      setEditingMeeting(fullMeeting);
      setIsMeetingEditOpen(true);
    } catch {
      router.push("/meetings");
    }
  }

  async function handleSaveMeetingEdit(payload: MeetingPayload) {
    if (!editingMeeting) return;
    setIsSavingMeetingEdit(true);
    setMeetingEditError("");
    try {
      await updateMeeting(editingMeeting.id, payload);
      setIsMeetingEditOpen(false);
      setEditingMeeting(null);
      await refreshDashboard();
    } catch {
      setMeetingEditError("Toplantı güncellenemedi.");
    } finally {
      setIsSavingMeetingEdit(false);
    }
  }

  async function openEditTaskModal(taskId: number) {
    setTaskEditError("");
    try {
      const [fullTask, assigneesData] = await Promise.all([
        getTask(taskId),
        taskAssignees.length > 0 ? Promise.resolve(taskAssignees) : getTaskAssignees(),
      ]);
      setTaskAssignees(assigneesData);
      setEditingTask(fullTask);
      setIsTaskEditOpen(true);
    } catch {
      router.push("/tasks");
    }
  }

  async function handleSaveTaskEdit(payload: TaskPayload) {
    if (!editingTask) return;
    setIsSavingTaskEdit(true);
    setTaskEditError("");
    try {
      await updateTask(editingTask.id, payload);
      setIsTaskEditOpen(false);
      setEditingTask(null);
      await refreshDashboard();
    } catch {
      setTaskEditError("Görev güncellenemedi.");
    } finally {
      setIsSavingTaskEdit(false);
    }
  }

  async function handleConfirmResolveReminder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!resolvingReminder) return;
    setDismissingId(resolvingReminder.id);
    try {
      await toggleOfficialNoteResolve(
        resolvingReminder.id,
        resolutionNote.trim() || undefined
      );
      setResolvingReminder(null);
      setResolutionNote("");
      await refreshDashboard();
    } finally {
      setDismissingId(null);
    }
  }

  function openReminderModal() {
    const endOfWorkday = new Date();
    endOfWorkday.setHours(18, 0, 0, 0);
    const local = new Date(
      endOfWorkday.getTime() - endOfWorkday.getTimezoneOffset() * 60_000
    );
    setEditingReminderId(null);
    setRemTitle("");
    setRemContent("");
    setRemDateTime(local.toISOString().slice(0, 16));
    setRemPriority("normal");
    setRemError("");
    setIsReminderOpen(true);
  }

  function openEditReminderModal(reminder: DashboardReminder) {
    const parsed = reminder.remind_at ? new Date(reminder.remind_at) : new Date();
    const validDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
    const local = new Date(
      validDate.getTime() - validDate.getTimezoneOffset() * 60_000
    );
    setEditingReminderId(reminder.id);
    setRemTitle(reminder.title);
    setRemContent(reminder.content || "");
    setRemDateTime(local.toISOString().slice(0, 16));
    setRemPriority(reminder.priority);
    setRemError("");
    setIsReminderOpen(true);
  }

  async function handleCreateReminder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!remTitle.trim()) {
      setRemError("Başlık zorunludur.");
      return;
    }
    setIsSavingReminder(true);
    setRemError("");
    try {
      const fallbackEndOfWorkday = new Date();
      fallbackEndOfWorkday.setHours(18, 0, 0, 0);
      const payload = {
        title: remTitle.trim(),
        content: remContent.trim(),
        priority: remPriority,
        remind_at: remDateTime
          ? new Date(remDateTime).toISOString()
          : fallbackEndOfWorkday.toISOString(),
      };
      if (editingReminderId !== null) {
        await updateOfficialNote(editingReminderId, payload);
      } else {
        await createOfficialNote(payload);
      }
      setIsReminderOpen(false);
      setEditingReminderId(null);
      await refreshDashboard();
    } catch {
      setRemError("Hatırlatma kaydedilemedi.");
    } finally {
      setIsSavingReminder(false);
    }
  }

  useEffect(() => {
    if (!isAuthenticated()) {
      router.replace("/login");
      return;
    }

    if (isUserLoading && !user) {
      return;
    }

    if (isPureSystemAdmin) {
      const doneTimer = window.setTimeout(() => setIsLoading(false), 0);
      return () => window.clearTimeout(doneTimer);
    }

    let isMounted = true;

    async function loadData() {
      try {
        const response = await getDashboard({
          meetings_range: meetingsPeriod,
          tasks_range: tasksPeriod,
        });
        if (isMounted) {
          setData(response);
        }
      } catch (error: unknown) {
        if (!isMounted) {
          return;
        }

        if (axios.isAxiosError(error) && error.response?.status === 401) {
          clearAuthTokens();
          router.replace("/login");
          return;
        }

        const responseMessage = axios.isAxiosError<{ detail?: string }>(error)
          ? error.response?.data?.detail
          : undefined;
        setErrorMessage(
          responseMessage ?? "Dashboard verileri yüklenemedi. Lütfen tekrar deneyin."
        );
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    void loadData();

    return () => {
      isMounted = false;
    };
  }, [router, meetingsPeriod, tasksPeriod, isPureSystemAdmin, isUserLoading, user]);

  if (isUserLoading && !user) {
    return <div>Yükleniyor...</div>;
  }

  if (isPureSystemAdmin) {
    return <SystemAdminDashboard />;
  }

  if (isLoading) {
    return <div>Yükleniyor...</div>;
  }

  if (errorMessage) {
    return <p role="alert">{errorMessage}</p>;
  }

  if (!data) {
    return null;
  }

  const upcomingCountdown =
    data.next_upcoming && nowMs !== null
      ? formatCountdown(data.next_upcoming.start_time, nowMs)
      : null;
  const activeReminders = data.today_reminders ?? [];
  const dashPrefs = user?.dashboard_preferences ?? {};
  const showCountdownPref = dashPrefs.show_countdown !== false;
  const showRemindersPref = dashPrefs.show_reminders !== false;
  const showMeetingsPref = dashPrefs.show_meetings !== false;
  const showTasksPref = dashPrefs.show_tasks !== false;
  const showNotesCardPref = dashPrefs.show_notes_card !== false;
  const showVisitsPref = dashPrefs.show_visits !== false;
  const showPinBarPref = dashPrefs.show_pin_bar !== false;
  const showAgendaPref = dashPrefs.show_agenda !== false;
  const pinnedItems: PinnedDashboardItem[] =
    localPinnedItems ??
    (Array.isArray(dashPrefs.pinned_items) ? dashPrefs.pinned_items : []);

  function persistPinnedItems(nextPins: PinnedDashboardItem[]) {
    setLocalPinnedItems(nextPins);
    void updateDashboardPreferences({
      ...dashPrefs,
      pinned_items: nextPins,
    })
      .then((updatedUser) => setUser(updatedUser))
      .catch(() => {
        // Keep local pinned items on transient failure
      });
  }

  function findPinnedItem(
    kind: PinnedItemKind,
    sourceId: number | null | undefined,
    title: string
  ): PinnedDashboardItem | undefined {
    return pinnedItems.find(
      (p) =>
        p.kind === kind &&
        ((sourceId && p.source_id === sourceId) ||
          p.title.toLowerCase() === title.toLowerCase())
    );
  }

  function addPinnedItem(item: Omit<PinnedDashboardItem, "id">) {
    const duplicate = findPinnedItem(item.kind, item.source_id, item.title);
    if (duplicate) return;
    const newItem: PinnedDashboardItem = {
      ...item,
      id: `${item.kind}-${item.source_id ?? `${pinnedItems.length + 1}-${nowMs ?? 0}`}`,
    };
    persistPinnedItems([newItem, ...pinnedItems].slice(0, 30));
    setPinToast({
      message: `"${item.title}" sabitlenenlere eklendi`,
      variant: "pinned",
    });
  }

  function removePinnedItem(pinId: string) {
    const removed = pinnedItems.find((p) => p.id === pinId);
    persistPinnedItems(pinnedItems.filter((p) => p.id !== pinId));
    if (removed) {
      setPinToast({
        message: `"${removed.title}" sabitlenenlerden kaldırıldı`,
        variant: "unpinned",
      });
    }
  }

  function togglePinnedItem(item: Omit<PinnedDashboardItem, "id">) {
    const existing = findPinnedItem(item.kind, item.source_id, item.title);
    if (existing) {
      removePinnedItem(existing.id);
      return;
    }
    addPinnedItem(item);
  }

  function handlePinSwap(targetId: string) {
    if (!draggedPinId || draggedPinId === targetId) return;
    if (dragOverPinId !== targetId) setDragOverPinId(targetId);
    const nextPins = [...pinnedItems];
    const fromIdx = nextPins.findIndex((p) => p.id === draggedPinId);
    const toIdx = nextPins.findIndex((p) => p.id === targetId);
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;
    const [moved] = nextPins.splice(fromIdx, 1);
    nextPins.splice(toIdx, 0, moved);
    setLocalPinnedItems(nextPins);
  }

  function handleCreateCustomPin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanedTitle = pinTitle.trim();
    if (!cleanedTitle) return;
    const linkMap: Record<PinnedItemKind, string> = {
      custom: "",
      meeting: "/meetings",
      note: "/official-notes",
      task: "/tasks",
      visit: "/visits",
    };
    addPinnedItem({
      kind: pinKind,
      source_id: null,
      title: cleanedTitle,
      subtitle: pinSubtitle.trim(),
      link: linkMap[pinKind],
    });
    setPinTitle("");
    setPinSubtitle("");
    setPinKind("custom");
    setIsPinModalOpen(false);
  }
  const visibleCardCount = [
    showMeetingsPref,
    showTasksPref,
    showNotesCardPref,
    showVisitsPref,
  ].filter(Boolean).length;
  const cardOrder =
    localCardOrder ?? normalizeCardOrder(dashPrefs.card_order);

  function persistCardOrder(nextOrder: DashboardCardKey[], settledKey?: DashboardCardKey | null) {
    if (settledKey) {
      setJustDroppedCard(settledKey);
    }
    void updateDashboardPreferences({
      ...dashPrefs,
      card_order: nextOrder,
    })
      .then((updatedUser) => setUser(updatedUser))
      .catch(() => {
        // Keep local order on transient save failure
      });
  }

  function handleCardDragEnter(targetKey: DashboardCardKey) {
    if (!draggedCard || draggedCard === targetKey) return;
    if (dragOverCard !== targetKey) setDragOverCard(targetKey);
    const nextOrder = [...cardOrder];
    const fromIdx = nextOrder.indexOf(draggedCard);
    const toIdx = nextOrder.indexOf(targetKey);
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;
    const [moved] = nextOrder.splice(fromIdx, 1);
    nextOrder.splice(toIdx, 0, moved);
    setLocalCardOrder(nextOrder);
  }

  function handleCardDrop(targetKey: DashboardCardKey) {
    const movedKey = draggedCard;
    setDraggedCard(null);
    setDragOverCard(null);
    if (!movedKey) return;
    if (movedKey !== targetKey) {
      const nextOrder = [...cardOrder];
      const fromIdx = nextOrder.indexOf(movedKey);
      const toIdx = nextOrder.indexOf(targetKey);
      if (fromIdx !== -1 && toIdx !== -1 && fromIdx !== toIdx) {
        const [moved] = nextOrder.splice(fromIdx, 1);
        nextOrder.splice(toIdx, 0, moved);
        setLocalCardOrder(nextOrder);
        persistCardOrder(nextOrder, movedKey);
        return;
      }
    }
    persistCardOrder(cardOrder, movedKey);
  }

  function getCardDragProps(cardKey: DashboardCardKey) {
    return {
      draggable: true,
      style: { order: cardOrder.indexOf(cardKey) },
      onDragStart: (e: React.DragEvent) => {
        e.dataTransfer.effectAllowed = "move";
        setDraggedCard(cardKey);
      },
      onDragOver: (e: React.DragEvent) => {
        e.preventDefault();
        handleCardDragEnter(cardKey);
      },
      onDragLeave: () => {
        if (dragOverCard === cardKey) setDragOverCard(null);
      },
      onDrop: (e: React.DragEvent) => {
        e.preventDefault();
        handleCardDrop(cardKey);
      },
      onDragEnd: () => {
        const settled = draggedCard;
        setDraggedCard(null);
        setDragOverCard(null);
        if (settled) {
          persistCardOrder(cardOrder, settled);
        }
      },
    };
  }

  function getCardDragClass(cardKey: DashboardCardKey) {
    if (draggedCard === cardKey) {
      return "scale-[0.98] opacity-55 shadow-inner ring-2 ring-[#16877F]/50";
    }
    if (dragOverCard === cardKey && draggedCard !== null) {
      return "-translate-y-1 scale-[1.012] shadow-lg ring-2 ring-[#16877F] ring-offset-2";
    }
    if (justDroppedCard === cardKey) {
      return "animate-card-settle ring-2 ring-[#16877F]/50 shadow-md";
    }
    return "transition-all duration-300 ease-out";
  }
  const hasVisibleCountdown =
    showCountdownPref && Boolean(data.next_upcoming && upcomingCountdown);
  const hasVisibleReminders =
    showRemindersPref && (activeReminders.length > 0 || canManageReminders);

  return (
    <div
      className={`grid grid-cols-1 gap-6 ${
        showAgendaPref ? "xl:grid-cols-[1fr_380px] xl:items-start" : ""
      }`}
    >
      <div className="space-y-6">
        {showPinBarPref && (
          <div className="rounded-2xl border border-indigo-300/80 bg-gradient-to-r from-indigo-50/90 via-violet-50/40 to-white p-3.5 shadow-sm dark:border-indigo-700/50 dark:from-indigo-950/45 dark:to-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex size-6 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
                  <Pin className="size-3.5" aria-hidden="true" />
                </span>
                <span className="text-xs font-bold uppercase tracking-wide text-indigo-800">
                  Sabitlenenler ({pinnedItems.length})
                </span>
                <span className="hidden text-[11px] text-indigo-700/80 sm:inline">
                  • Siz kaldırıncaya kadar burada kalır, sürükleyerek sıralayın
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsPinModalOpen(true)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700"
              >
                <Plus className="size-3" />
                Sabitle
              </button>
            </div>

            {pinnedItems.length > 0 ? (
              <ul className="max-h-[196px] space-y-1.5 overflow-y-auto overflow-x-hidden pr-1">
                {pinnedItems.map((pin) => {
                  const kindMeta: Record<
                    PinnedItemKind,
                    { label: string; cls: string }
                  > = {
                    meeting: {
                      label: "Toplantı",
                      cls: "bg-teal-50 text-teal-800 border-teal-200",
                    },
                    note: {
                      label: "Not",
                      cls: "bg-amber-50 text-amber-800 border-amber-200",
                    },
                    task: {
                      label: "Görev",
                      cls: "bg-sky-50 text-sky-800 border-sky-200",
                    },
                    visit: {
                      label: "Ziyaret",
                      cls: "bg-indigo-50 text-indigo-800 border-indigo-200",
                    },
                    custom: {
                      label: "Sabit",
                      cls: "bg-slate-100 text-slate-700 border-slate-200",
                    },
                  };
                  const meta = kindMeta[pin.kind] || kindMeta.custom;
                  return (
                    <li
                      key={pin.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = "move";
                        setDraggedPinId(pin.id);
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        handlePinSwap(pin.id);
                      }}
                      onDragEnd={() => {
                        setDraggedPinId(null);
                        setDragOverPinId(null);
                        persistPinnedItems(pinnedItems);
                      }}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-xs transition-all duration-200 odd:bg-slate-50/70 even:bg-white ${
                        draggedPinId === pin.id
                          ? "scale-[0.99] opacity-55 ring-2 ring-[#16877F]/50"
                          : dragOverPinId === pin.id && draggedPinId
                            ? "ring-2 ring-[#16877F]"
                            : "border-slate-200/80"
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <span
                          title="Sürükleyerek sırayı değiştirin"
                          className="shrink-0 cursor-grab text-slate-300 hover:text-slate-500 active:cursor-grabbing"
                        >
                          <GripVertical className="size-3.5" aria-hidden="true" />
                        </span>
                        <span
                          className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.cls}`}
                        >
                          {meta.label}
                        </span>
                        {pin.link ? (
                          <Link
                            href={pin.link}
                            className="truncate font-medium text-slate-800 hover:text-[#16877F] hover:underline"
                          >
                            {pin.title}
                          </Link>
                        ) : (
                          <span className="truncate font-medium text-slate-800">
                            {pin.title}
                          </span>
                        )}
                        {pin.subtitle && (
                          <span className="hidden truncate text-[11px] text-slate-500 sm:inline">
                            — {pin.subtitle}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => removePinnedItem(pin.id)}
                        title="Sabitlenenlerden kaldır"
                        aria-label="Sabitlenenlerden kaldır"
                        className="shrink-0 cursor-pointer rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <X className="size-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-3 py-2 text-xs text-slate-500">
                Her gün görmek istediğiniz düzenli toplantı, not veya hatırlatmaları{" "}
                <strong>+ Sabitle</strong> ile buraya ekleyebilirsiniz.
              </p>
            )}
          </div>
        )}

        {(hasVisibleCountdown || hasVisibleReminders) && (
          <div
            className={`grid grid-cols-1 gap-4 ${
              hasVisibleCountdown && hasVisibleReminders ? "lg:grid-cols-2" : ""
            }`}
          >
            {hasVisibleCountdown && data.next_upcoming && upcomingCountdown && (
              <Link
                href="/meetings"
                className="group flex items-center justify-between gap-4 rounded-2xl border border-teal-200/80 bg-gradient-to-r from-teal-50/90 to-white p-4 shadow-xs transition-all hover:border-[#16877F]/50 hover:shadow-sm dark:border-teal-800/50 dark:from-teal-950/40 dark:to-slate-900"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#16877F] text-white shadow-xs">
                    <Timer aria-hidden="true" className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#16877F]">
                      Sıradaki{" "}
                      {data.next_upcoming.entry_type === "event"
                        ? "Etkinlik"
                        : "Toplantı"}
                    </p>
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {data.next_upcoming.title}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span>
                        {new Date(
                          data.next_upcoming.start_time
                        ).toLocaleTimeString("tr-TR", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                      {data.next_upcoming.location && (
                        <span className="inline-flex items-center gap-1 truncate">
                          <MapPin className="size-3" />
                          {data.next_upcoming.location}
                        </span>
                      )}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-[#16877F]/10 px-3 py-1.5 text-xs font-bold tabular-nums text-[#16877F]">
                  {upcomingCountdown}
                </span>
              </Link>
            )}

            {hasVisibleReminders && (
              <div className="rounded-2xl border border-amber-200/90 bg-gradient-to-r from-amber-50/80 to-white p-4 shadow-xs dark:border-amber-700/40 dark:from-amber-950/35 dark:to-slate-900">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-amber-800">
                    <BellRing className="size-3.5" />
                    Bugünün Not ve Hatırlatmaları ({activeReminders.length})
                  </span>
                  <div className="flex items-center gap-2">
                    {canManageReminders && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 border-amber-300 bg-white px-2.5 text-xs text-amber-900 hover:bg-amber-50"
                        onClick={openReminderModal}
                      >
                        <Plus className="mr-1 size-3.5" />
                        Not / Hatırlatma Ekle
                      </Button>
                    )}
                    <Link
                      href="/official-notes"
                      className="text-[11px] font-medium text-amber-800 hover:underline"
                    >
                      Tümü
                    </Link>
                  </div>
                </div>
                {activeReminders.length > 0 ? (
                  <ul className="mt-2.5 space-y-1.5">
                    {activeReminders.map((reminder) => {
                      const isOverdue =
                        Boolean(reminder.remind_at) &&
                        nowMs !== null &&
                        new Date(reminder.remind_at).getTime() < nowMs;
                      return (
                        <li
                          key={reminder.id}
                          className={`flex items-start justify-between gap-2 rounded-lg bg-white/90 px-2.5 py-2 text-xs ring-1 ${
                            isOverdue
                              ? "ring-orange-300/90"
                              : "ring-amber-200/70"
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {reminder.priority === "urgent" && (
                                <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                                  ACİL
                                </span>
                              )}
                              {isOverdue && (
                                <span className="rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold text-orange-800">
                                  Zamanı Geçti
                                </span>
                              )}
                              {isManager || reminder.created_by === user?.id ? (
                                <button
                                  type="button"
                                  onClick={() => openEditReminderModal(reminder)}
                                  title="Düzenlemek için tıklayın"
                                  className="cursor-pointer truncate text-left font-semibold text-slate-900 transition-colors hover:text-[#16877F] hover:underline"
                                >
                                  {reminder.title}
                                </button>
                              ) : (
                                <span className="truncate font-semibold text-slate-900">
                                  {reminder.title}
                                </span>
                              )}
                              <span className="shrink-0 text-[11px] text-slate-400">
                                {new Date(reminder.remind_at).toLocaleTimeString(
                                  "tr-TR",
                                  { hour: "2-digit", minute: "2-digit" }
                                )}
                              </span>
                            </div>
                            {reminder.content && (
                              <p className="mt-0.5 line-clamp-1 text-slate-600">
                                {reminder.content}
                              </p>
                            )}
                            {reminder.created_by_name && (
                              <p className="mt-1 text-[11px] font-medium text-amber-800/80">
                                Ekleyen: {reminder.created_by_name}
                              </p>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            {isManager && (
                              <button
                                type="button"
                                onClick={() =>
                                  setConvertingReminder({
                                    id: reminder.id,
                                    title: reminder.title,
                                    content: reminder.content,
                                    remind_at: reminder.remind_at,
                                  })
                                }
                                title="Toplantı veya Etkinliğe çevir"
                                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2 py-1 text-[11px] font-semibold text-[#0F5E58] transition-colors hover:bg-teal-100"
                              >
                                <CalendarPlus className="size-3.5 text-[#16877F]" />
                                <span className="hidden sm:inline">Çevir</span>
                              </button>
                            )}
                            {(isManager || reminder.created_by === user?.id) && (
                              <button
                                type="button"
                                disabled={dismissingId === reminder.id}
                                onClick={() => {
                                  setResolutionNote("");
                                  setResolvingReminder({
                                    id: reminder.id,
                                    title: reminder.title,
                                  });
                                }}
                                title="Gereği yapıldı olarak işaretle (arşive kaldır)"
                                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 transition-colors hover:bg-emerald-100"
                              >
                                <Check className="size-3.5" />
                                <span className="hidden sm:inline">Tamamla</span>
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="mt-1.5 text-xs text-amber-800/80">
                    Bugün için açık hatırlatma yok. Kapatılana kadar ekranda kalacak bir hatırlatma ekleyebilirsiniz.
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {data.callback_calls > 0 && (
          <Link
            href="/calls"
            className="flex items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50/80 px-4 py-2.5 text-sm transition-colors hover:border-sky-300 hover:bg-sky-100/70"
          >
            <div className="flex items-center gap-2.5 text-sky-900">
              <span className="inline-flex size-7 items-center justify-center rounded-lg bg-sky-600 text-white">
                <PhoneCall className="size-3.5" aria-hidden="true" />
              </span>
              <span className="font-medium">
                Geri dönüş bekleyen{" "}
                <strong className="font-bold tabular-nums">
                  {data.callback_calls.toLocaleString("tr-TR")}
                </strong>{" "}
                arama bulunuyor.
              </span>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700">
              Aramalar
              <ChevronRight className="size-3.5" />
            </span>
          </Link>
        )}

      {(showMeetingsPref || showTasksPref || showNotesCardPref || showVisitsPref) && (
      <div
        className={`grid grid-cols-1 gap-6 ${
          visibleCardCount >= 2 ? "lg:grid-cols-2" : ""
        }`}
      >
        {showMeetingsPref && (
        <Card
          {...getCardDragProps("meetings")}
          className={`border border-slate-200/80 shadow-sm transition-all duration-700 ${
            isLiveHighlighted ? "ring-2 ring-[#16877F]/50 shadow-md" : ""
          } ${getCardDragClass("meetings")}`}
        >
          <CardHeader className="space-y-3 border-b border-slate-100">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span
                  title="Sürükleyerek kart sırasını değiştirin"
                  className="cursor-grab text-slate-300 hover:text-slate-500 active:cursor-grabbing"
                >
                  <GripVertical className="size-4" aria-hidden="true" />
                </span>
                <CardTitle className="text-base font-semibold text-slate-800">
                  {getPeriodTitle(meetingsPeriod, "Toplantı & Etkinlik")}
                </CardTitle>
                {isLiveHighlighted && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-[#16877F] animate-pulse">
                    Güncellendi
                  </span>
                )}
              </div>
              <Link
                href="/meetings"
                className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100"
              >
                {(
                  data.meetings_range_count ?? data.today_meetings
                ).toLocaleString("tr-TR")}{" "}
                kayıt
                {meetingsPeriod !== "today" &&
                  ` • Bugün ${data.today_meetings.toLocaleString("tr-TR")}`}
              </Link>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex w-fit rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                {PERIOD_OPTIONS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setMeetingsPeriod(option.id)}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                      meetingsPeriod === option.id
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              {(data.completed_meetings_count ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() => setShowCompletedMeetings((prev) => !prev)}
                  className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                    showCompletedMeetings
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900"
                  }`}
                >
                  {showCompletedMeetings
                    ? "Aktifleri Göster"
                    : `Tamamlananlar (${data.completed_meetings_count})`}
                </button>
              )}
            </div>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            {(() => {
              const displayedMeetings = showCompletedMeetings
                ? (data.completed_meetings_list ?? [])
                : data.today_meetings_list;
              return displayedMeetings.length > 0 ? (
              <ul className="max-h-[460px] divide-y divide-slate-100 overflow-y-auto overflow-x-hidden pr-1">
                {displayedMeetings.map((meeting) => {
                  const isCompletedItem =
                    showCompletedMeetings || meeting.status === "completed";
                  const rowBody = (
                    <>
                      <time
                        className={`inline-flex min-w-16 items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold tabular-nums ${
                          isCompletedItem
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-teal-50 text-teal-800"
                        }`}
                        dateTime={meeting.start_time}
                      >
                        <Clock3 aria-hidden="true" className="size-3.5" />
                        {meetingsPeriod !== "today" &&
                          `${new Date(`${meeting.meeting_date}T00:00:00`).toLocaleDateString("tr-TR", {
                            day: "2-digit",
                            month: "2-digit",
                          })} `}
                        {new Date(meeting.start_time).toLocaleTimeString("tr-TR", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </time>
                      <div className="min-w-0 flex-1 text-left">
                        <p
                          className={`truncate font-medium group-hover:text-[#16877F] ${
                            isCompletedItem
                              ? "text-slate-500 line-through"
                              : "text-slate-800"
                          }`}
                        >
                          {meeting.title}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-block text-[11px] font-medium ${
                              meeting.entry_type === "event"
                                ? "text-amber-700"
                                : "text-[#16877F]"
                            }`}
                          >
                            {meeting.entry_type === "event"
                              ? "Etkinlik"
                              : "Toplantı"}
                          </span>
                          {isCompletedItem && (
                            <span className="inline-flex items-center rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                              Tamamlandı
                            </span>
                          )}
                        </div>
                      </div>
                      <ChevronRight
                        aria-hidden="true"
                        className="size-4 shrink-0 text-slate-300"
                      />
                    </>
                  );
                  return (
                    <li
                      key={meeting.id}
                      className="flex items-center gap-1 pr-3 even:bg-slate-50/60"
                    >
                      {isManager ? (
                        <button
                          type="button"
                          onClick={() => void openEditMeetingModal(meeting.id)}
                          title="Düzenlemek için tıklayın"
                          className={`group flex min-w-0 flex-1 cursor-pointer items-center gap-4 px-6 py-3.5 transition-colors hover:bg-slate-50/80 ${
                            isCompletedItem ? "bg-emerald-50/35 opacity-85" : ""
                          }`}
                        >
                          {rowBody}
                        </button>
                      ) : (
                        <Link
                          href="/meetings"
                          className={`group flex min-w-0 flex-1 items-center gap-4 px-6 py-3.5 transition-colors hover:bg-slate-50/80 ${
                            isCompletedItem ? "bg-emerald-50/35 opacity-85" : ""
                          }`}
                        >
                          {rowBody}
                        </Link>
                      )}
                      {showPinBarPref && (() => {
                        const isPinned = Boolean(
                          findPinnedItem("meeting", meeting.id, meeting.title)
                        );
                        return (
                          <button
                            type="button"
                            onClick={() =>
                              togglePinnedItem({
                                kind: "meeting",
                                source_id: meeting.id,
                                title: meeting.title,
                                subtitle: new Date(
                                  meeting.start_time
                                ).toLocaleTimeString("tr-TR", {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                }),
                                link: "/meetings",
                              })
                            }
                            title={
                              isPinned
                                ? "Sabitlendi • Kaldırmak için tıklayın"
                                : "Üst Sabitlenenler şeridine ekle"
                            }
                            aria-label={
                              isPinned
                                ? "Sabitlendi • Kaldırmak için tıklayın"
                                : "Üst Sabitlenenler şeridine ekle"
                            }
                            aria-pressed={isPinned}
                            className={`shrink-0 cursor-pointer rounded-full p-1.5 transition-all ${
                              isPinned
                                ? "bg-[#16877F] text-white shadow-xs ring-2 ring-[#16877F]/25 hover:bg-rose-600 hover:ring-rose-500/25"
                                : "text-slate-400 hover:bg-indigo-50 hover:text-indigo-600"
                            }`}
                          >
                            <Pin
                              className={`size-3.5 ${isPinned ? "fill-current" : ""}`}
                              aria-hidden="true"
                            />
                          </button>
                        );
                      })()}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="px-6 py-10 text-center">
                <CalendarDays
                  aria-hidden="true"
                  className="mx-auto mb-3 size-8 text-slate-300"
                  strokeWidth={1.5}
                />
                <p className="font-medium text-slate-700">
                  {showCompletedMeetings
                    ? "Seçili dönemde tamamlanan kayıt bulunmuyor."
                    : "Seçili dönem için bekleyen toplantı veya etkinlik yok."}
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  {showCompletedMeetings
                    ? "Süresi dolan kayıtlar otomatik buraya aktarılır."
                    : "Yeni toplantılar eklendiğinde burada görünecek."}
                </p>
              </div>
            );
            })()}
          </CardContent>
        </Card>
        )}

        {showTasksPref && (
        <Card
          {...getCardDragProps("tasks")}
          className={`border border-slate-200/80 shadow-sm transition-all duration-700 ${
            isLiveHighlighted ? "ring-2 ring-[#16877F]/50 shadow-md" : ""
          } ${getCardDragClass("tasks")}`}
        >
          <CardHeader className="space-y-3 border-b border-slate-100">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span
                  title="Sürükleyerek kart sırasını değiştirin"
                  className="cursor-grab text-slate-300 hover:text-slate-500 active:cursor-grabbing"
                >
                  <GripVertical className="size-4" aria-hidden="true" />
                </span>
                <CardTitle className="text-base font-semibold text-slate-800">
                  {getPeriodTitle(tasksPeriod, "Görevler")}
                </CardTitle>
                {isLiveHighlighted && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-[#16877F] animate-pulse">
                    Güncellendi
                  </span>
                )}
              </div>
              <Link
                href="/tasks"
                className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-200"
              >
                {(data.tasks_range_count ?? data.pending_tasks).toLocaleString(
                  "tr-TR"
                )}{" "}
                görev • Toplam {data.pending_tasks.toLocaleString("tr-TR")} bekleyen
              </Link>
            </div>
            <div className="inline-flex w-fit rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
              {PERIOD_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setTasksPeriod(option.id)}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    tasksPeriod === option.id
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            {data.pending_tasks_list.length > 0 ? (
              <ul className="max-h-[460px] divide-y divide-slate-100 overflow-y-auto overflow-x-hidden pr-1">
                {data.pending_tasks_list.map((task) => {
                  const taskBody = (
                    <>
                      <div className="min-w-0 flex-1 text-left">
                        <p className="truncate font-medium text-slate-800 group-hover:text-[#16877F]">
                          {task.title}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {task.assigned_to_name ?? "Atanmamış"}
                          {task.due_date
                            ? ` • ${new Date(`${task.due_date}T00:00:00`).toLocaleDateString("tr-TR")}`
                            : ""}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
                          task.status === "in_progress"
                            ? "bg-sky-50 text-sky-800"
                            : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {task.status === "in_progress"
                          ? "Devam Ediyor"
                          : "Beklemede"}
                      </span>
                      <ChevronRight
                        aria-hidden="true"
                        className="size-4 shrink-0 text-slate-300"
                      />
                    </>
                  );
                  return (
                    <li
                      key={task.id}
                      className="flex items-center gap-1 pr-3 even:bg-slate-50/60"
                    >
                      {isManager ? (
                        <button
                          type="button"
                          onClick={() => void openEditTaskModal(task.id)}
                          title="Düzenlemek için tıklayın"
                          className="group flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-4 px-6 py-4 transition-colors hover:bg-slate-50/80"
                        >
                          {taskBody}
                        </button>
                      ) : (
                        <Link
                          href="/tasks"
                          className="group flex min-w-0 flex-1 items-center justify-between gap-4 px-6 py-4 transition-colors hover:bg-slate-50/80"
                        >
                          {taskBody}
                        </Link>
                      )}
                      {showPinBarPref && (() => {
                        const isPinned = Boolean(
                          findPinnedItem("task", task.id, task.title)
                        );
                        return (
                          <button
                            type="button"
                            onClick={() =>
                              togglePinnedItem({
                                kind: "task",
                                source_id: task.id,
                                title: task.title,
                                subtitle: task.assigned_to_name ?? "",
                                link: "/tasks",
                              })
                            }
                            title={
                              isPinned
                                ? "Sabitlendi • Kaldırmak için tıklayın"
                                : "Üst Sabitlenenler şeridine ekle"
                            }
                            aria-label={
                              isPinned
                                ? "Sabitlendi • Kaldırmak için tıklayın"
                                : "Üst Sabitlenenler şeridine ekle"
                            }
                            aria-pressed={isPinned}
                            className={`shrink-0 cursor-pointer rounded-full p-1.5 transition-all ${
                              isPinned
                                ? "bg-[#16877F] text-white shadow-xs ring-2 ring-[#16877F]/25 hover:bg-rose-600 hover:ring-rose-500/25"
                                : "text-slate-400 hover:bg-indigo-50 hover:text-indigo-600"
                            }`}
                          >
                            <Pin
                              className={`size-3.5 ${isPinned ? "fill-current" : ""}`}
                              aria-hidden="true"
                            />
                          </button>
                        );
                      })()}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="px-6 py-10 text-center">
                <ListTodo
                  aria-hidden="true"
                  className="mx-auto mb-3 size-8 text-slate-300"
                  strokeWidth={1.5}
                />
                <p className="font-medium text-slate-700">
                  Seçili dönem için bekleyen görev bulunmuyor.
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  Yeni görevler eklendiğinde burada listelenecek.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
        )}

        {showNotesCardPref && (
          <Card
            {...getCardDragProps("notes")}
            className={`border border-slate-200/80 shadow-sm transition-all duration-700 ${
              isLiveHighlighted ? "ring-2 ring-amber-400/70 shadow-md" : ""
            } ${getCardDragClass("notes")}`}
          >
            <CardHeader className="border-b border-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    title="Sürükleyerek kart sırasını değiştirin"
                    className="cursor-grab text-slate-300 hover:text-slate-500 active:cursor-grabbing"
                  >
                    <GripVertical className="size-4" aria-hidden="true" />
                  </span>
                  <StickyNote
                    aria-hidden="true"
                    className="size-4 text-amber-600"
                  />
                  <CardTitle className="text-base font-semibold text-slate-800">
                    Notlar ve Hatırlatmalar
                  </CardTitle>
                  {isLiveHighlighted && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 animate-pulse">
                      Güncellendi
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <Link
                    href="/official-notes"
                    className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                  >
                    {(data.unresolved_official_notes ?? 0).toLocaleString(
                      "tr-TR"
                    )}{" "}
                    açık
                  </Link>
                  {canManageReminders && (
                    <button
                      type="button"
                      onClick={openReminderModal}
                      className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-600"
                    >
                      <Plus className="size-3" />
                      Ekle
                    </button>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {data.official_notes_list && data.official_notes_list.length > 0 ? (
                <ul className="max-h-[460px] space-y-2 overflow-y-auto overflow-x-hidden pr-1">
                  {data.official_notes_list.map((note) => {
                    const isOverdue =
                      Boolean(note.remind_at) &&
                      nowMs !== null &&
                      new Date(note.remind_at as string).getTime() <= nowMs;
                    return (
                      <li
                        key={note.id}
                        className={`flex flex-col gap-1.5 rounded-xl border px-3 py-2.5 transition-colors ${
                          note.priority === "urgent"
                            ? "border-red-200/80 bg-red-50/30"
                            : "border-slate-100 odd:bg-white even:bg-slate-50/60"
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          {(note.is_pinned || note.priority === "urgent" || isOverdue) && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {note.is_pinned && (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                                  <Pin className="size-2.5" />
                                  Sabitli
                                </span>
                              )}
                              {note.priority === "urgent" && (
                                <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                                  ACİL
                                </span>
                              )}
                              {isOverdue && (
                                <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-semibold text-orange-800">
                                  Zamanı Geçti
                                </span>
                              )}
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              openEditReminderModal({
                                id: note.id,
                                title: note.title,
                                content: note.content,
                                priority: note.priority,
                                remind_at: note.remind_at ?? "",
                                created_by: note.created_by ?? null,
                                created_by_name: note.created_by_name ?? null,
                              })
                            }
                            className="line-clamp-2 w-full text-left text-sm font-medium text-slate-800 hover:text-amber-800 hover:underline"
                            title="Notu düzenle"
                          >
                            {note.title}
                          </button>
                          {note.content && (
                            <p className="line-clamp-2 text-xs text-slate-600">
                              {note.content}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500">
                            {note.created_by_name && (
                              <span className="truncate">Ekleyen: {note.created_by_name}</span>
                            )}
                            {note.remind_at && (
                              <span className="whitespace-nowrap font-medium text-amber-800">
                                Hatırlatma:{" "}
                                {new Date(note.remind_at).toLocaleString(
                                  "tr-TR",
                                  {
                                    day: "2-digit",
                                    month: "2-digit",
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  }
                                )}
                              </span>
                            )}
                          </div>

                          {canManageReminders && (
                            <div className="flex shrink-0 items-center gap-1.5">
                              {(() => {
                                const isPinned = Boolean(
                                  findPinnedItem("note", note.id, note.title)
                                );
                                return (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      togglePinnedItem({
                                        kind: "note",
                                        source_id: note.id,
                                        title: note.title,
                                        subtitle: note.content || "",
                                        link: "/official-notes",
                                      })
                                    }
                                    title={
                                      isPinned
                                        ? "Sabitlendi • Kaldırmak için tıklayın"
                                        : "Üst Sabitlenenler şeridine ekle"
                                    }
                                    aria-label={
                                      isPinned
                                        ? "Sabitlendi • Kaldırmak için tıklayın"
                                        : "Üst Sabitlenenler şeridine ekle"
                                    }
                                    aria-pressed={isPinned}
                                    className={`inline-flex size-7 items-center justify-center rounded-full border transition-all ${
                                      isPinned
                                        ? "border-[#16877F] bg-[#16877F] text-white shadow-xs ring-2 ring-[#16877F]/25 hover:border-rose-600 hover:bg-rose-600"
                                        : "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                                    }`}
                                  >
                                    <Pin
                                      className={`size-3.5 ${isPinned ? "fill-current" : ""}`}
                                      aria-hidden="true"
                                    />
                                  </button>
                                );
                              })()}
                              {isManager && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConvertingReminder({
                                      id: note.id,
                                      title: note.title,
                                      content: note.content,
                                      remind_at: note.remind_at,
                                    })
                                  }
                                  title="Toplantı veya etkinliğe çevir"
                                  aria-label="Toplantı veya etkinliğe çevir"
                                  className="inline-flex size-7 items-center justify-center rounded-full border border-teal-200 bg-teal-50 text-teal-800 transition-colors hover:bg-teal-100"
                                >
                                  <CalendarPlus className="size-3.5" aria-hidden="true" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setResolvingReminder({
                                    id: note.id,
                                    title: note.title,
                                  })
                                }
                                title="Tamamlandı olarak işaretle"
                                aria-label="Tamamlandı olarak işaretle"
                                className="inline-flex size-7 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700 transition-colors hover:bg-emerald-100"
                              >
                                <Check className="size-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-6 py-10 text-center">
                  <StickyNote
                    aria-hidden="true"
                    className="mb-3 size-9 text-slate-300"
                  />
                  <p className="text-sm font-semibold text-slate-700">
                    Açık not veya hatırlatma bulunmuyor.
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    Yeni not eklendiğinde burada listelenecek.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {showVisitsPref && (
          <Card
            {...getCardDragProps("visits")}
            className={`border border-slate-200/80 shadow-sm transition-all duration-700 ${
              isLiveHighlighted ? "ring-2 ring-indigo-400/60 shadow-md" : ""
            } ${getCardDragClass("visits")}`}
          >
            <CardHeader className="border-b border-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    title="Sürükleyerek kart sırasını değiştirin"
                    className="cursor-grab text-slate-300 hover:text-slate-500 active:cursor-grabbing"
                  >
                    <GripVertical className="size-4" aria-hidden="true" />
                  </span>
                  <UserCheck
                    aria-hidden="true"
                    className="size-4 text-indigo-600"
                  />
                  <CardTitle className="text-base font-semibold text-slate-800">
                    Ziyaret & Misafirler
                  </CardTitle>
                  {isLiveHighlighted && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 animate-pulse">
                      Güncellendi
                    </span>
                  )}
                </div>
                <Link
                  href="/visits"
                  className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
                >
                  {(data.upcoming_visits_count ?? 0).toLocaleString("tr-TR")}{" "}
                  planlanan
                </Link>
              </div>
            </CardHeader>
            <CardContent>
              {data.upcoming_visits_list &&
              data.upcoming_visits_list.length > 0 ? (
                <ul className="max-h-[460px] divide-y divide-slate-100 overflow-y-auto overflow-x-hidden pr-1">
                  {data.upcoming_visits_list.map((visit) => (
                    <li
                      key={visit.id}
                      className="flex items-center gap-1 pr-1 even:bg-slate-50/60"
                    >
                      <Link
                        href="/visits"
                        className="group flex min-w-0 flex-1 items-center justify-between gap-3 px-2 py-3 transition-colors hover:bg-slate-50/80"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                visit.direction === "incoming"
                                  ? "bg-teal-50 text-teal-800"
                                  : "bg-indigo-50 text-indigo-800"
                              }`}
                            >
                              {visit.direction === "incoming" ? (
                                <ArrowDownLeft className="size-2.5" />
                              ) : (
                                <ArrowUpRight className="size-2.5" />
                              )}
                              {visit.direction_label}
                            </span>
                            {visit.guest_count > 1 && (
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                                {visit.guest_count} kişi
                              </span>
                            )}
                          </div>
                          <p className="truncate text-sm font-medium text-slate-800 group-hover:text-[#16877F]">
                            {visit.visitor_name}
                          </p>
                          <p className="truncate text-xs text-slate-500">
                            {new Date(
                              `${visit.visit_date}T00:00:00`
                            ).toLocaleDateString("tr-TR")}
                            {visit.visit_time ? ` • ${visit.visit_time}` : ""}
                            {visit.location ? ` • ${visit.location}` : ""}
                          </p>
                        </div>
                        <ChevronRight
                          aria-hidden="true"
                          className="size-4 shrink-0 text-slate-300"
                        />
                      </Link>
                      {showPinBarPref && (() => {
                        const isPinned = Boolean(
                          findPinnedItem("visit", visit.id, visit.visitor_name)
                        );
                        return (
                          <button
                            type="button"
                            onClick={() =>
                              togglePinnedItem({
                                kind: "visit",
                                source_id: visit.id,
                                title: visit.visitor_name,
                                subtitle: `${visit.direction_label} • ${new Date(`${visit.visit_date}T00:00:00`).toLocaleDateString("tr-TR")}${visit.visit_time ? ` ${visit.visit_time}` : ""}`,
                                link: "/visits",
                              })
                            }
                            title={
                              isPinned
                                ? "Sabitlendi • Kaldırmak için tıklayın"
                                : "Üst Sabitlenenler şeridine ekle"
                            }
                            aria-label={
                              isPinned
                                ? "Sabitlendi • Kaldırmak için tıklayın"
                                : "Üst Sabitlenenler şeridine ekle"
                            }
                            aria-pressed={isPinned}
                            className={`shrink-0 cursor-pointer rounded-full p-1.5 transition-all ${
                              isPinned
                                ? "bg-[#16877F] text-white shadow-xs ring-2 ring-[#16877F]/25 hover:bg-rose-600 hover:ring-rose-500/25"
                                : "text-slate-400 hover:bg-indigo-50 hover:text-indigo-600"
                            }`}
                          >
                            <Pin
                              className={`size-3.5 ${isPinned ? "fill-current" : ""}`}
                              aria-hidden="true"
                            />
                          </button>
                        );
                      })()}
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-6 py-10 text-center">
                  <UserCheck
                    aria-hidden="true"
                    className="mb-3 size-9 text-slate-300"
                  />
                  <p className="text-sm font-semibold text-slate-700">
                    Planlanan ziyaret veya misafir kaydı yok.
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    Yeni kayıt eklendiğinde burada listelenecek.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>
      )}
      </div>

      {showAgendaPref && (
        <AgendaCalendarPanel onDataChanged={() => void refreshDashboard()} />
      )}

      <Dialog
        open={isReminderOpen}
        onOpenChange={(open) => {
          if (!isSavingReminder) {
            setIsReminderOpen(open);
            if (!open) setEditingReminderId(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md" showCloseButton={!isSavingReminder}>
          <DialogHeader>
            <DialogTitle>
              {editingReminderId !== null
                ? "Not / Hatırlatmayı Düzenle"
                : "Not / Hatırlatma Ekle"}
            </DialogTitle>
            <DialogDescription>
              {editingReminderId !== null
                ? "Hatırlatma bilgilerini güncelleyin."
                : "Siz kapatana kadar Ana Sayfa'da kalacak not veya hatırlatma ekleyin."}
            </DialogDescription>
          </DialogHeader>

          <form
            className="space-y-3"
            onSubmit={(e) => void handleCreateReminder(e)}
          >
            <div className="space-y-1">
              <label
                htmlFor="dash-rem-title"
                className="text-sm font-medium text-slate-800"
              >
                Başlık
              </label>
              <Input
                id="dash-rem-title"
                required
                value={remTitle}
                onChange={(e) => setRemTitle(e.target.value)}
                placeholder="Örn: Kaymakam Bey'e Hatırlat"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="dash-rem-dt"
                  className="text-sm font-medium text-slate-800"
                >
                  Tarih / Saat
                </label>
                <Input
                  id="dash-rem-dt"
                  type="datetime-local"
                  value={remDateTime}
                  onChange={(e) => setRemDateTime(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="dash-rem-prio"
                  className="text-sm font-medium text-slate-800"
                >
                  Öncelik
                </label>
                <select
                  id="dash-rem-prio"
                  value={remPriority}
                  onChange={(e) =>
                    setRemPriority(e.target.value as OfficialNotePriority)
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
                htmlFor="dash-rem-content"
                className="text-sm font-medium text-slate-800"
              >
                Hatırlatma Metni (İsteğe bağlı)
              </label>
              <textarea
                id="dash-rem-content"
                rows={3}
                value={remContent}
                onChange={(e) => setRemContent(e.target.value)}
                placeholder="Hatırlatılacak detayı yazın..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400"
              />
            </div>

            {remError && (
              <p className="text-sm text-red-700" role="alert">
                {remError}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isSavingReminder}
                onClick={() => setIsReminderOpen(false)}
              >
                Vazgeç
              </Button>
              <Button type="submit" disabled={isSavingReminder}>
                {isSavingReminder
                  ? "Kaydediliyor..."
                  : editingReminderId !== null
                    ? "Güncelle"
                    : "Kaydet"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(resolvingReminder)}
        onOpenChange={(open) => {
          if (!open && dismissingId === null) {
            setResolvingReminder(null);
            setResolutionNote("");
          }
        }}
      >
        <DialogContent className="sm:max-w-md" showCloseButton={dismissingId === null}>
          <DialogHeader>
            <DialogTitle>Gereği Yapıldı / Tamamla</DialogTitle>
            <DialogDescription>
              {resolvingReminder?.title} hatırlatmasını şeritten kaldırıp{" "}
              <strong>İletilenler</strong> arşivine taşıyın.
            </DialogDescription>
          </DialogHeader>

          <form
            className="space-y-4"
            onSubmit={(e) => void handleConfirmResolveReminder(e)}
          >
            <div className="space-y-1.5">
              <label
                htmlFor="dash-resolution-note"
                className="text-sm font-medium text-slate-800"
              >
                Sonuç / Yapılan İşlem (İsteğe bağlı)
              </label>
              <Input
                id="dash-resolution-note"
                maxLength={255}
                value={resolutionNote}
                onChange={(e) => setResolutionNote(e.target.value)}
                placeholder="Örn: Müdür Bey'e iletildi, randevu oluşturuldu"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={dismissingId !== null}
                onClick={() => {
                  setResolvingReminder(null);
                  setResolutionNote("");
                }}
              >
                Vazgeç
              </Button>
              <Button type="submit" disabled={dismissingId !== null}>
                {dismissingId !== null ? "Tamamlanıyor..." : "Gereği Yapıldı"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConvertNoteToMeetingDialog
        note={convertingReminder}
        onClose={() => setConvertingReminder(null)}
        onConverted={async () => {
          await refreshDashboard();
        }}
      />

      <Dialog open={isPinModalOpen} onOpenChange={setIsPinModalOpen}>
        <DialogContent className="max-h-[90vh] overflow-x-hidden overflow-y-auto sm:max-w-lg">
          <DialogHeader className="min-w-0">
            <DialogTitle className="flex items-center gap-2">
              <Pin className="size-4 text-[#16877F]" />
              Sabitlenenler Çubuğuna Ekle
            </DialogTitle>
            <DialogDescription>
              Siz kaldırıncaya kadar en üstte kalacak düzenli toplantı, not veya
              hatırlatma ekleyin.
            </DialogDescription>
          </DialogHeader>
          <form
            className="min-w-0 w-full space-y-3 overflow-x-hidden"
            onSubmit={(e) => handleCreateCustomPin(e)}
          >
            <div className="min-w-0 space-y-1.5">
              <span className="block text-xs font-medium text-slate-700">
                Tür
              </span>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: "custom", label: "Sabit" },
                    { id: "meeting", label: "Toplantı" },
                    { id: "note", label: "Not" },
                    { id: "task", label: "Görev" },
                    { id: "visit", label: "Ziyaret" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPinKind(opt.id)}
                    className={`cursor-pointer rounded-lg border px-2 py-1.5 text-xs font-semibold transition-colors ${
                      pinKind === opt.id
                        ? "border-[#16877F] bg-teal-50 text-[#16877F]"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="block space-y-1.5 text-xs font-medium text-slate-700">
              Başlık *
              <Input
                required
                maxLength={160}
                value={pinTitle}
                onChange={(e) => setPinTitle(e.target.value)}
                placeholder="Örn: Haftalık Koordinasyon Toplantısı"
              />
            </label>

            <label className="block space-y-1.5 text-xs font-medium text-slate-700">
              Açıklama / Periyot (İsteğe bağlı)
              <Input
                maxLength={200}
                value={pinSubtitle}
                onChange={(e) => setPinSubtitle(e.target.value)}
                placeholder="Örn: Her Pazartesi 09:30 • Makam"
              />
            </label>

            {(data.today_meetings_list.length > 0 ||
              data.pending_tasks_list.length > 0 ||
              (data.official_notes_list &&
                data.official_notes_list.length > 0) ||
              (data.upcoming_visits_list &&
                data.upcoming_visits_list.length > 0)) && (
              <div className="min-w-0 space-y-1.5 border-t border-slate-100 pt-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Mevcut Kayıtlardan Hızlı Sabitle
                </p>
                <div className="flex max-h-32 min-w-0 w-full flex-wrap gap-1.5 overflow-x-hidden overflow-y-auto">
                  {data.today_meetings_list.slice(0, 6).map((m) => (
                    <button
                      key={`pin-m-${m.id}`}
                      type="button"
                      onClick={() => {
                        addPinnedItem({
                          kind: "meeting",
                          source_id: m.id,
                          title: m.title,
                          subtitle: `${new Date(m.start_time).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}`,
                          link: "/meetings",
                        });
                        setIsPinModalOpen(false);
                      }}
                      className="inline-flex max-w-full cursor-pointer items-center gap-1 truncate rounded-full border border-teal-200 bg-teal-50/70 px-2.5 py-1 text-[11px] font-medium text-teal-800 hover:bg-teal-100"
                    >
                      <Plus className="size-3 shrink-0" />
                      <span className="truncate">{m.title}</span>
                    </button>
                  ))}
                  {data.pending_tasks_list.slice(0, 6).map((t) => (
                    <button
                      key={`pin-t-${t.id}`}
                      type="button"
                      onClick={() => {
                        addPinnedItem({
                          kind: "task",
                          source_id: t.id,
                          title: t.title,
                          subtitle: t.assigned_to_name ?? "",
                          link: "/tasks",
                        });
                        setIsPinModalOpen(false);
                      }}
                      className="inline-flex max-w-full cursor-pointer items-center gap-1 truncate rounded-full border border-sky-200 bg-sky-50/70 px-2.5 py-1 text-[11px] font-medium text-sky-800 hover:bg-sky-100"
                    >
                      <Plus className="size-3 shrink-0" />
                      <span className="truncate">{t.title}</span>
                    </button>
                  ))}
                  {(data.official_notes_list ?? []).slice(0, 6).map((n) => (
                    <button
                      key={`pin-n-${n.id}`}
                      type="button"
                      onClick={() => {
                        addPinnedItem({
                          kind: "note",
                          source_id: n.id,
                          title: n.title,
                          subtitle: n.content || "",
                          link: "/official-notes",
                        });
                        setIsPinModalOpen(false);
                      }}
                      className="inline-flex max-w-full cursor-pointer items-center gap-1 truncate rounded-full border border-amber-200 bg-amber-50/70 px-2.5 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-100"
                    >
                      <Plus className="size-3 shrink-0" />
                      <span className="truncate">{n.title}</span>
                    </button>
                  ))}
                  {(data.upcoming_visits_list ?? []).slice(0, 6).map((v) => (
                    <button
                      key={`pin-v-${v.id}`}
                      type="button"
                      onClick={() => {
                        addPinnedItem({
                          kind: "visit",
                          source_id: v.id,
                          title: v.visitor_name,
                          subtitle: `${v.direction_label} • ${new Date(`${v.visit_date}T00:00:00`).toLocaleDateString("tr-TR")}`,
                          link: "/visits",
                        });
                        setIsPinModalOpen(false);
                      }}
                      className="inline-flex max-w-full cursor-pointer items-center gap-1 truncate rounded-full border border-indigo-200 bg-indigo-50/70 px-2.5 py-1 text-[11px] font-medium text-indigo-800 hover:bg-indigo-100"
                    >
                      <Plus className="size-3 shrink-0" />
                      <span className="truncate">{v.visitor_name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsPinModalOpen(false)}
              >
                Vazgeç
              </Button>
              <Button type="submit">Sabitle</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <MeetingFormDialog
        key={`dash-edit-meeting-${editingMeeting?.id ?? "none"}-${isMeetingEditOpen ? "open" : "closed"}`}
        meeting={editingMeeting}
        contacts={meetingContacts}
        categories={meetingCategories}
        institutions={meetingInstitutions}
        locations={meetingLocations}
        isSystemAdmin={isSystemAdminRole(user?.role)}
        errorMessage={meetingEditError}
        isOpen={isMeetingEditOpen}
        isSaving={isSavingMeetingEdit}
        onOpenChange={(open) => {
          setIsMeetingEditOpen(open);
          if (!open) setEditingMeeting(null);
        }}
        onSave={handleSaveMeetingEdit}
        onContactCreated={(contact) =>
          setMeetingContacts((prev) => [contact, ...prev])
        }
      />

      <TaskFormDialog
        key={`dash-edit-task-${editingTask?.id ?? "none"}-${isTaskEditOpen ? "open" : "closed"}`}
        task={editingTask}
        assignees={taskAssignees}
        errorMessage={taskEditError}
        isOpen={isTaskEditOpen}
        isSaving={isSavingTaskEdit}
        onOpenChange={(open) => {
          setIsTaskEditOpen(open);
          if (!open) setEditingTask(null);
        }}
        onSubmit={handleSaveTaskEdit}
      />

      {pinToast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold shadow-lg transition-all animate-in fade-in slide-in-from-bottom-2 ${
            pinToast.variant === "pinned"
              ? "border-[#16877F]/30 bg-[#10243A] text-white"
              : "border-slate-200 bg-white text-slate-700"
          }`}
        >
          <Pin
            className={`size-3.5 shrink-0 ${
              pinToast.variant === "pinned"
                ? "fill-current text-teal-300"
                : "text-slate-400"
            }`}
            aria-hidden="true"
          />
          <span>{pinToast.message}</span>
        </div>
      )}
    </div>
  );
}
