"use client";

import axios from "axios";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { isAuthenticated } from "@/lib/auth";
import { getDashboard, type DashboardData } from "@/services/dashboard";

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

  return (
    <div>
      <div className="mb-6">
        <p className="text-sm font-semibold text-[#16877F]">Genel Bakis</p>
        <h1 className="mt-1 text-3xl font-bold text-[#10243A]">Dashboard</h1>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <section className="rounded-2xl border border-[#E1E7EF] bg-white p-5 shadow-[0_10px_30px_rgba(24,36,58,0.06)]">
          <div className="mb-5 h-1.5 w-10 rounded-full bg-[#27A99A]" />
          <p className="text-sm text-[#526273]">Toplantılar</p>
          <p className="mt-2 text-3xl font-bold text-[#10243A]">{data.today_meetings}</p>
        </section>
        <section className="rounded-2xl border border-[#E1E7EF] bg-white p-5 shadow-[0_10px_30px_rgba(24,36,58,0.06)]">
          <div className="mb-5 h-1.5 w-10 rounded-full bg-[#18243A]" />
          <p className="text-sm text-[#526273]">Görevler</p>
          <p className="mt-2 text-3xl font-bold text-[#10243A]">{data.pending_tasks}</p>
        </section>
        <section className="rounded-2xl border border-[#E1E7EF] bg-white p-5 shadow-[0_10px_30px_rgba(24,36,58,0.06)]">
          <div className="mb-5 h-1.5 w-10 rounded-full bg-[#16877F]" />
          <p className="text-sm text-[#526273]">Geri Aramalar</p>
          <p className="mt-2 text-3xl font-bold text-[#10243A]">{data.callback_calls}</p>
        </section>
        <section className="rounded-2xl border border-[#E1E7EF] bg-white p-5 shadow-[0_10px_30px_rgba(24,36,58,0.06)]">
          <div className="mb-5 h-1.5 w-10 rounded-full bg-[#526273]" />
          <p className="text-sm text-[#526273]">Ajanda</p>
          <p className="mt-2 text-3xl font-bold text-[#10243A]">{data.today_agenda_items}</p>
        </section>
      </div>
    </div>
  );
}
