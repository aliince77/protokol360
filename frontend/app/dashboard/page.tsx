"use client";

import axios from "axios";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  CalendarDays,
  ClipboardCheck,
  Clock3,
  ListTodo,
  PhoneCall,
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
import { isAuthenticated } from "@/lib/auth";
import { useCurrentUser } from "@/components/layout/current-user-context";
import { getDashboard, type DashboardData } from "@/services/dashboard";

type DashboardMetric = {
  title: string;
  description: string;
  value: number;
  icon: LucideIcon;
  iconClassName: string;
  iconBackgroundClassName: string;
};

export default function DashboardPage() {
  const router = useRouter();
  const { user } = useCurrentUser();
  const [data, setData] = useState<DashboardData | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!isAuthenticated()) {
      router.replace("/login");
      return;
    }

    let isMounted = true;

    async function loadData() {
      try {
        const response = await getDashboard();
        if (isMounted) {
          setData(response);
        }
      } catch (error: unknown) {
        if (!isMounted) {
          return;
        }

        if (axios.isAxiosError(error) && error.response?.status === 401) {
          window.localStorage.removeItem("access");
          window.localStorage.removeItem("refresh");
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
  }, [router]);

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
    <div className="space-y-6">
      <div className="mb-6 flex items-center gap-3.5">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-teal-200/70 bg-teal-50 text-[#16877F] shadow-xs">
          <Building2 aria-hidden="true" className="size-5" strokeWidth={2} />
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold tracking-tight text-[#16877F] sm:text-3xl">
            {user?.institution_name || "Genel Bakış"}
          </h1>
          <div className="mt-1.5 h-1 w-16 rounded-full bg-gradient-to-r from-[#16877F] to-[#C5A66A]" />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
          <CardHeader className="flex flex-row items-center justify-between gap-4 border-b border-slate-100">
            <div className="space-y-1">
              <CardDescription className="text-xs font-medium text-slate-500">
                Bugün
              </CardDescription>
              <CardTitle className="text-base font-semibold text-slate-800">
                Bugünkü Toplantılar
              </CardTitle>
            </div>
            <Link
              href="/meetings"
              className="rounded-full bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
            >
              {data.today_meetings.toLocaleString("tr-TR")} toplantı
            </Link>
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
                      className="inline-flex min-w-16 items-center justify-center gap-2 rounded-lg bg-teal-50 px-3 py-2 text-sm font-semibold tabular-nums text-teal-800"
                      dateTime={meeting.start_time}
                    >
                      <Clock3 aria-hidden="true" className="size-4" />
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
                  Bugün için toplantı planlanmamış.
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  Yeni toplantılar eklendiğinde burada görünecek.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border border-slate-200/80 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between gap-4 border-b border-slate-100">
            <div className="space-y-1">
              <CardDescription className="text-xs font-medium text-slate-500">
                Açık İşler
              </CardDescription>
              <CardTitle className="text-base font-semibold text-slate-800">
                Bekleyen Görevler
              </CardTitle>
            </div>
            <Link
              href="/tasks"
              className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-200"
            >
              {data.pending_tasks.toLocaleString("tr-TR")} görev
            </Link>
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
                  Bekleyen görev bulunmuyor.
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  Yeni görevler eklendiğinde burada listelenecek.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
