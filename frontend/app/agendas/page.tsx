"use client";

import { AgendaCalendarPanel } from "@/components/dashboard/agenda-calendar-panel";

export default function AgendasPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Ajanda
        </h1>
        <p className="text-sm text-slate-600">
          Toplantılar, son tarihli görevler ve hatırlatmalı makam notları tek takvimde birleştirilir.
        </p>
      </div>

      <div className="max-w-3xl">
        <AgendaCalendarPanel />
      </div>
    </div>
  );
}
