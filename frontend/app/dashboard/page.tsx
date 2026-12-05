"use client";

import axios from "axios";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  ClipboardCheck,
  Clock3,
  ListTodo,
  PhoneCall,
  Pin,
  StickyNote,
  type LucideIcon,
} from "lucide-react";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { AgendaCalendarPanel } from "@/components/dashboard/agenda-calendar-panel";
import { clearAuthTokens, isAuthenticated } from "@/lib/auth";
import {
  getDashboard,
  type DashboardData,
  type DashboardPeriod,
} from "@/services/dashboard";

type DashboardMetric = {
  title: string;
  description: string;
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

export default function DashboardPage() {
  const router = useRouter();
  const [data, setData] = useState<DashboardData | null>(null);
  const [meetingsPeriod, setMeetingsPeriod] =
    useState<DashboardPeriod>("today");
  const [tasksPeriod, setTasksPeriod] = useState<DashboardPeriod>("today");
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);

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
      title: "Bugünkü Toplantılar",
      description: "Bugün planlanan toplantılar",
      value: data.today_meetings,
      icon: CalendarDays,
      iconClassName: "text-teal-700",
      iconBackgroundClassName: "bg-teal-50",
    },
    {
      title: "Bekleyen Görevler",
      description: "Tamamlanmayı bekleyen işler",
      value: data.pending_tasks,
      icon: ListTodo,
      iconClassName: "text-slate-700",
      iconBackgroundClassName: "bg-slate-100",
    },
    {
      title: "Geri Aranacaklar",
      description: "Geri dönüş bekleyen aramalar",
      value: data.callback_calls,
      icon: PhoneCall,
      iconClassName: "text-sky-700",
      iconBackgroundClassName: "bg-sky-50",
    },
    {
      title: "Bugünkü Ajanda",
      description: "Bugün için tamamlanmamış kayıtlar",
      value: data.today_agenda_items,
      icon: ClipboardCheck,
      iconClassName: "text-amber-700",
      iconBackgroundClassName: "bg-amber-50",
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_380px] xl:items-start">
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-4">
        {metrics.map((metric) => {
          const Icon = metric.icon;

          return (
            <Card
              key={metric.title}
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
          );
        })}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="border border-slate-200/80 shadow-sm">
          <CardHeader className="space-y-3 border-b border-slate-100">
            <div className="flex items-center justify-between gap-3">
              <CardTitle className="text-base font-semibold text-slate-800">
                {getPeriodTitle(meetingsPeriod, "Toplantılar")}
              </CardTitle>
              <Link
                href="/meetings"
                className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100"
              >
                {(
                  data.meetings_range_count ?? data.today_meetings
                ).toLocaleString("tr-TR")}{" "}
                toplantı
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
                  <li
                    className="flex items-center gap-4 px-6 py-4"
                    key={meeting.id}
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
                    <p className="min-w-0 flex-1 truncate font-medium text-slate-800">
                      {meeting.title}
                    </p>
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
                  <li
                    className="flex items-center justify-between gap-4 px-6 py-4"
                    key={task.id}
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
                <li
                  key={note.id}
                  className="flex items-start justify-between gap-4 px-6 py-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      {note.is_pinned && (
                        <Pin className="size-3.5 shrink-0 text-amber-600" />
                      )}
                      <Link
                        href="/official-notes"
                        className="truncate font-medium text-slate-800 hover:underline"
                      >
                        {note.title}
                      </Link>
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
    </div>
  );
}
