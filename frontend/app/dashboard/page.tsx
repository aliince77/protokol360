"use client";

import axios from "axios";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  BellRing,
  CalendarDays,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  ListTodo,
  MapPin,
  PhoneCall,
  Pin,
  Plus,
  StickyNote,
  Timer,
  X,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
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
import { useCurrentUser } from "@/components/layout/current-user-context";
import { AgendaCalendarPanel } from "@/components/dashboard/agenda-calendar-panel";
import { clearAuthTokens, isAuthenticated } from "@/lib/auth";
import {
  getDashboard,
  type DashboardData,
  type DashboardPeriod,
} from "@/services/dashboard";
import {
  createOfficialNote,
  toggleOfficialNoteResolve,
  type OfficialNotePriority,
} from "@/services/official-notes";

type DashboardMetric = {
  title: string;
  description: string;
  href: string;
  value: number;
  icon: LucideIcon;
  iconClassName: string;
  iconBackgroundClassName: string;
};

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

export default function DashboardPage() {
  const router = useRouter();
  const { user } = useCurrentUser();
  const [data, setData] = useState<DashboardData | null>(null);
  const [meetingsPeriod, setMeetingsPeriod] =
    useState<DashboardPeriod>("today");
  const [tasksPeriod, setTasksPeriod] = useState<DashboardPeriod>("today");
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [dismissingId, setDismissingId] = useState<number | null>(null);
  const [isReminderOpen, setIsReminderOpen] = useState(false);
  const [remTitle, setRemTitle] = useState("");
  const [remContent, setRemContent] = useState("");
  const [remDateTime, setRemDateTime] = useState("");
  const [remPriority, setRemPriority] =
    useState<OfficialNotePriority>("normal");
  const [isSavingReminder, setIsSavingReminder] = useState(false);
  const [remError, setRemError] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  const canManageReminders =
    user?.role === "Sistem Yöneticisi" ||
    user?.role === "Kurum Yöneticisi" ||
    user?.role === "Özel Kalem";

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => window.clearInterval(timer);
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

  async function handleDismissReminder(id: number) {
    setDismissingId(id);
    try {
      await toggleOfficialNoteResolve(id);
      await refreshDashboard();
    } finally {
      setDismissingId(null);
    }
  }

  function openReminderModal() {
    const nextHour = new Date();
    nextHour.setHours(nextHour.getHours() + 1, 0, 0, 0);
    const local = new Date(
      nextHour.getTime() - nextHour.getTimezoneOffset() * 60_000
    );
    setRemTitle("");
    setRemContent("");
    setRemDateTime(local.toISOString().slice(0, 16));
    setRemPriority("normal");
    setRemError("");
    setIsReminderOpen(true);
  }

  async function handleCreateReminder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!remTitle.trim() || !remContent.trim()) {
      setRemError("Başlık ve hatırlatma metni zorunludur.");
      return;
    }
    setIsSavingReminder(true);
    setRemError("");
    try {
      await createOfficialNote({
        title: remTitle.trim(),
        content: remContent.trim(),
        priority: remPriority,
        remind_at: remDateTime ? new Date(remDateTime).toISOString() : null,
      });
      setIsReminderOpen(false);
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
  }, [router, meetingsPeriod, tasksPeriod]);

  if (isLoading) {
    return <div>Yükleniyor...</div>;
  }

  if (errorMessage) {
    return <p role="alert">{errorMessage}</p>;
  }

  if (!data) {
    return null;
  }

  const metrics: DashboardMetric[] = [
    {
      title: "Bugünkü Program",
      description: "Bugün planlanan toplantı ve etkinlikler",
      href: "/meetings",
      value: data.today_meetings,
      icon: CalendarDays,
      iconClassName: "text-teal-700",
      iconBackgroundClassName: "bg-teal-50",
    },
    {
      title: "Bekleyen Görevler",
      description: "Tamamlanmayı bekleyen işler",
      href: "/tasks",
      value: data.pending_tasks,
      icon: ListTodo,
      iconClassName: "text-slate-700",
      iconBackgroundClassName: "bg-slate-100",
    },
    {
      title: "Geri Aranacaklar",
      description: "Geri dönüş bekleyen aramalar",
      href: "/calls",
      value: data.callback_calls,
      icon: PhoneCall,
      iconClassName: "text-sky-700",
      iconBackgroundClassName: "bg-sky-50",
    },
    {
      title: "Bugünkü Ajanda",
      description: "Bugün için tamamlanmamış kayıtlar",
      href: "/agendas",
      value: data.today_agenda_items,
      icon: ClipboardCheck,
      iconClassName: "text-amber-700",
      iconBackgroundClassName: "bg-amber-50",
    },
  ];

  const upcomingCountdown = data.next_upcoming
    ? formatCountdown(data.next_upcoming.start_time, nowMs)
    : null;
  const activeReminders = data.today_reminders ?? [];

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_380px] xl:items-start">
      <div className="space-y-6">
        {(Boolean(upcomingCountdown) ||
          activeReminders.length > 0 ||
          canManageReminders) && (
          <div
            className={`grid grid-cols-1 gap-4 ${
              upcomingCountdown ? "lg:grid-cols-2" : ""
            }`}
          >
            {data.next_upcoming && upcomingCountdown && (
              <Link
                href="/meetings"
                className="group flex items-center justify-between gap-4 rounded-2xl border border-teal-200/80 bg-gradient-to-r from-teal-50/90 to-white p-4 shadow-xs transition-all hover:border-[#16877F]/50 hover:shadow-sm"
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

            {(activeReminders.length > 0 || canManageReminders) && (
              <div className="rounded-2xl border border-amber-200/90 bg-gradient-to-r from-amber-50/80 to-white p-4 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-amber-800">
                    <BellRing className="size-3.5" />
                    Bugünün Hatırlatmaları ({activeReminders.length})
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
                        Hatırlatma Ekle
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
                    {activeReminders.map((reminder) => (
                      <li
                        key={reminder.id}
                        className="flex items-start justify-between gap-2 rounded-lg bg-white/90 px-2.5 py-2 text-xs ring-1 ring-amber-200/70"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            {reminder.priority === "urgent" && (
                              <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                                ACİL
                              </span>
                            )}
                            <span className="truncate font-semibold text-slate-900">
                              {reminder.title}
                            </span>
                            <span className="shrink-0 text-[11px] text-slate-400">
                              {new Date(reminder.remind_at).toLocaleTimeString(
                                "tr-TR",
                                { hour: "2-digit", minute: "2-digit" }
                              )}
                            </span>
                          </div>
                          <p className="mt-0.5 line-clamp-1 text-slate-600">
                            {reminder.content}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={dismissingId === reminder.id}
                          onClick={() => void handleDismissReminder(reminder.id)}
                          title="Hatırlatmayı kapat (iletildi olarak işaretle)"
                          className="shrink-0 rounded-md p-1 text-slate-400 transition-colors hover:bg-amber-100 hover:text-amber-900"
                        >
                          <X className="size-3.5" />
                        </button>
                      </li>
                    ))}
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

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-4">
        {metrics.map((metric) => {
          const Icon = metric.icon;

          return (
            <Link key={metric.title} href={metric.href} className="block">
              <Card
                className="h-full border border-slate-200/80 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
              >
              <CardHeader className="grid-cols-[1fr_auto] gap-4">
                <div className="space-y-1">
                  <CardDescription className="text-xs font-medium text-slate-500">
                    {metric.description}
                  </CardDescription>
                  <CardTitle className="text-base font-semibold text-slate-800">
                    {metric.title}
                  </CardTitle>
                </div>
                <CardAction>
                  <span
                    className={`flex size-11 items-center justify-center rounded-xl ${metric.iconBackgroundClassName}`}
                  >
                    <Icon
                      aria-hidden="true"
                      className={`size-5 ${metric.iconClassName}`}
                      strokeWidth={1.8}
                    />
                  </span>
                </CardAction>
              </CardHeader>
              <CardContent>
                <p className="text-4xl font-semibold tracking-tight text-slate-950">
                  {metric.value.toLocaleString("tr-TR")}
                </p>
                <p className="mt-2 text-xs font-medium text-slate-400">
                  Güncel toplam
                </p>
              </CardContent>
            </Card>
            </Link>
          );
        })}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="border border-slate-200/80 shadow-sm">
          <CardHeader className="space-y-3 border-b border-slate-100">
            <div className="flex items-center justify-between gap-3">
              <CardTitle className="text-base font-semibold text-slate-800">
                {getPeriodTitle(meetingsPeriod, "Toplantı & Etkinlik")}
              </CardTitle>
              <Link
                href="/meetings"
                className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100"
              >
                {(
                  data.meetings_range_count ?? data.today_meetings
                ).toLocaleString("tr-TR")}{" "}
                kayıt
              </Link>
            </div>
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
          </CardHeader>
          <CardContent className="px-0 pb-0">
            {data.today_meetings_list.length > 0 ? (
              <ul className="divide-y divide-slate-100">
                {data.today_meetings_list.map((meeting) => (
                  <li key={meeting.id}>
                    <Link
                      href="/meetings"
                      className="flex items-center gap-4 px-6 py-4 transition-colors hover:bg-slate-50/80"
                    >
                      <time
                        className="inline-flex min-w-16 items-center justify-center gap-1.5 rounded-lg bg-teal-50 px-2.5 py-2 text-xs font-semibold tabular-nums text-teal-800"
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
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-slate-800">
                          {meeting.title}
                        </p>
                        <span
                          className={`mt-0.5 inline-block text-[11px] font-medium ${
                            meeting.entry_type === "event"
                              ? "text-amber-700"
                              : "text-[#16877F]"
                          }`}
                        >
                          {meeting.entry_type === "event"
                            ? "Etkinlik"
                            : "Toplantı"}
                        </span>
                      </div>
                      <ChevronRight
                        aria-hidden="true"
                        className="size-4 shrink-0 text-slate-300"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="px-6 py-10 text-center">
                <CalendarDays
                  aria-hidden="true"
                  className="mx-auto mb-3 size-8 text-slate-300"
                  strokeWidth={1.5}
                />
                <p className="font-medium text-slate-700">
                  Seçili dönem için toplantı planlanmamış.
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  Yeni toplantılar eklendiğinde burada görünecek.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border border-slate-200/80 shadow-sm">
          <CardHeader className="space-y-3 border-b border-slate-100">
            <div className="flex items-center justify-between gap-3">
              <CardTitle className="text-base font-semibold text-slate-800">
                {getPeriodTitle(tasksPeriod, "Görevler")}
              </CardTitle>
              <Link
                href="/tasks"
                className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-200"
              >
                {(data.tasks_range_count ?? data.pending_tasks).toLocaleString(
                  "tr-TR"
                )}{" "}
                görev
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
              <ul className="divide-y divide-slate-100">
                {data.pending_tasks_list.map((task) => (
                  <li key={task.id}>
                    <Link
                      href="/tasks"
                      className="flex items-center justify-between gap-4 px-6 py-4 transition-colors hover:bg-slate-50/80"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-slate-800">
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
                    </Link>
                  </li>
                ))}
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
      </div>

      <Card className="border border-slate-200/80 shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between gap-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <StickyNote className="size-4 text-[#C5A66A]" />
            <CardTitle className="text-base font-semibold text-slate-800">
              Makam Notları
            </CardTitle>
          </div>
          <Link
            href="/official-notes"
            className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100"
          >
            {(data.unresolved_official_notes ?? 0).toLocaleString("tr-TR")}{" "}
            bekleyen not
          </Link>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {data.official_notes_list && data.official_notes_list.length > 0 ? (
            <ul className="divide-y divide-slate-100">
              {data.official_notes_list.map((note) => (
                <li key={note.id}>
                  <Link
                    href="/official-notes"
                    className="flex items-center justify-between gap-4 px-6 py-4 transition-colors hover:bg-slate-50/80"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        {note.is_pinned && (
                          <Pin className="size-3.5 shrink-0 text-amber-600" />
                        )}
                        <p className="truncate font-medium text-slate-800">
                          {note.title}
                        </p>
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">
                        {note.content}
                      </p>
                    </div>
                    {note.priority === "urgent" && (
                      <span className="shrink-0 rounded-full bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700">
                        Acil
                      </span>
                    )}
                    <ChevronRight
                      aria-hidden="true"
                      className="size-4 shrink-0 text-slate-300"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="px-6 py-8 text-center">
              <StickyNote
                aria-hidden="true"
                className="mx-auto mb-2 size-7 text-slate-300"
                strokeWidth={1.5}
              />
              <p className="text-sm font-medium text-slate-700">
                Bekleyen makam notu bulunmuyor.
              </p>
            </div>
          )}
        </CardContent>
      </Card>
      </div>

      <AgendaCalendarPanel onDataChanged={() => void refreshDashboard()} />

      <Dialog
        open={isReminderOpen}
        onOpenChange={(open) => !isSavingReminder && setIsReminderOpen(open)}
      >
        <DialogContent className="sm:max-w-md" showCloseButton={!isSavingReminder}>
          <DialogHeader>
            <DialogTitle>Hatırlatma Ekle</DialogTitle>
            <DialogDescription>
              Siz kapatana kadar Ana Sayfa&apos;da kalacak hatırlatma notu ekleyin.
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
                Hatırlatma Metni
              </label>
              <textarea
                id="dash-rem-content"
                rows={3}
                required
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
                {isSavingReminder ? "Kaydediliyor..." : "Kaydet"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
