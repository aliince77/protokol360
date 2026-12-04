"use client";

import axios from "axios";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  ClipboardCheck,
  ListTodo,
  PhoneCall,
  type LucideIcon,
} from "lucide-react";
import { isAuthenticated } from "@/lib/auth";
import { getDashboard, type DashboardData } from "@/services/dashboard";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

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
      title: "Toplantılar",
      description: "Planlanan toplantı kayıtları",
      value: data.today_meetings,
      icon: CalendarDays,
      iconClassName: "text-teal-700",
      iconBackgroundClassName: "bg-teal-50",
    },
    {
      title: "Görevler",
      description: "Tamamlanmayı bekleyen işler",
      value: data.pending_tasks,
      icon: ListTodo,
      iconClassName: "text-slate-700",
      iconBackgroundClassName: "bg-slate-100",
    },
    {
      title: "Geri Aramalar",
      description: "Geri dönüş bekleyen aramalar",
      value: data.callback_calls,
      icon: PhoneCall,
      iconClassName: "text-sky-700",
      iconBackgroundClassName: "bg-sky-50",
    },
    {
      title: "Ajanda",
      description: "Tamamlanmamış kayıtlar",
      value: data.today_agenda_items,
      icon: ClipboardCheck,
      iconClassName: "text-amber-700",
      iconBackgroundClassName: "bg-amber-50",
    },
  ];

  return (
    <div>
      <div className="mb-6">
        <p className="text-sm font-semibold text-[#16877F]">Genel Bakış</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#10243A]">
          Dashboard
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Kurumunuzun iş akışına ait güncel özet.
        </p>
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
    </div>
  );
}
