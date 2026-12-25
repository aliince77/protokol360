"use client";

import axios from "axios";
import { useState, type FormEvent } from "react";
import { ArrowDownLeft, ArrowUpRight, CalendarDays, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { normalizeTurkishTitle } from "@/lib/text";
import { createMeeting, type MeetingEntryType } from "@/services/meetings";
import { toggleOfficialNoteResolve } from "@/services/official-notes";
import { createVisit } from "@/services/visits";

export type ConvertTargetType =
  | MeetingEntryType
  | "visit_incoming"
  | "visit_outgoing";

export interface ConvertibleNote {
  id: number;
  title: string;
  content: string;
  remind_at?: string | null;
  is_resolved?: boolean;
}

interface ConvertNoteToMeetingDialogProps {
  note: ConvertibleNote | null;
  onClose: () => void;
  onConverted: (targetType: ConvertTargetType) => Promise<void> | void;
}

function toLocalDateTimeInput(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function toLocalDateString(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

function getInitialTimes(remindAt?: string | null) {
  let start = remindAt ? new Date(remindAt) : new Date();
  if (Number.isNaN(start.getTime())) {
    start = new Date();
  }
  if (!remindAt) {
    start.setHours(start.getHours() + 1, 0, 0, 0);
  }
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  return {
    startStr: toLocalDateTimeInput(start),
    endStr: toLocalDateTimeInput(end),
  };
}

function ConvertNoteForm({
  note,
  onClose,
  onConverted,
}: {
  note: ConvertibleNote;
  onClose: () => void;
  onConverted: (targetType: ConvertTargetType) => Promise<void> | void;
}) {
  const initialTimes = getInitialTimes(note.remind_at);
  const [targetType, setTargetType] = useState<ConvertTargetType>("meeting");
  const [title, setTitle] = useState(note.title);
  const [startTime, setStartTime] = useState(initialTimes.startStr);
  const [endTime, setEndTime] = useState(initialTimes.endStr);
  const [visitDate, setVisitDate] = useState(initialTimes.startStr.slice(0, 10));
  const [visitTime, setVisitTime] = useState(initialTimes.startStr.slice(11, 16));
  const [guestCount, setGuestCount] = useState("1");
  const [location, setLocation] = useState("");
  const [agenda, setAgenda] = useState(note.content);
  const [resolveAfterConvert, setResolveAfterConvert] = useState(!note.is_resolved);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const isVisitTarget =
    targetType === "visit_incoming" || targetType === "visit_outgoing";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim()) {
      setErrorMessage("Başlık / İsim zorunludur.");
      return;
    }

    if (isVisitTarget) {
      if (!visitDate) {
        setErrorMessage("Ziyaret tarihi seçin.");
        return;
      }
      setIsSaving(true);
      setErrorMessage("");
      try {
        await createVisit({
          direction: targetType === "visit_incoming" ? "incoming" : "outgoing",
          visitor_name: normalizeTurkishTitle(title),
          guest_count: Math.max(1, Number(guestCount) || 1),
          visit_date: visitDate,
          visit_time: visitTime || null,
          location: normalizeTurkishTitle(location),
          purpose: agenda.trim(),
          status: "planned",
        });

        if (resolveAfterConvert && !note.is_resolved) {
          await toggleOfficialNoteResolve(
            note.id,
            targetType === "visit_incoming"
              ? "Gelen misafir kaydına dönüştürüldü"
              : "Yapılan ziyaret kaydına dönüştürüldü"
          );
        }

        await onConverted(targetType);
        onClose();
      } catch (error: unknown) {
        if (
          axios.isAxiosError(error) &&
          typeof error.response?.data === "object" &&
          error.response.data
        ) {
          const firstMsg = Object.values(error.response.data)
            .flatMap((v) => (Array.isArray(v) ? v : [v]))
            .find((v): v is string => typeof v === "string");
          setErrorMessage(firstMsg || "Dönüştürme sırasında hata oluştu.");
        } else {
          setErrorMessage("Dönüştürme sırasında hata oluştu.");
        }
      } finally {
        setIsSaving(false);
      }
      return;
    }

    const parsedStart = new Date(startTime);
    const parsedEnd = new Date(endTime);
    if (
      Number.isNaN(parsedStart.getTime()) ||
      Number.isNaN(parsedEnd.getTime())
    ) {
      setErrorMessage("Geçerli bir başlangıç ve bitiş tarihi/saati seçin.");
      return;
    }
    if (parsedEnd <= parsedStart) {
      setErrorMessage("Bitiş saati başlangıç saatinden sonra olmalıdır.");
      return;
    }

    setIsSaving(true);
    setErrorMessage("");
    try {
      await createMeeting({
        entry_type: targetType,
        title: normalizeTurkishTitle(title),
        location: normalizeTurkishTitle(location),
        agenda: agenda.trim(),
        notes: "",
        meeting_date: toLocalDateString(parsedStart),
        start_time: parsedStart.toISOString(),
        end_time: parsedEnd.toISOString(),
        status: "planned",
      });

      if (resolveAfterConvert && !note.is_resolved) {
        await toggleOfficialNoteResolve(
          note.id,
          targetType === "event"
            ? "Etkinliğe dönüştürüldü"
            : "Toplantıya dönüştürüldü"
        );
      }

      await onConverted(targetType);
      onClose();
    } catch (error: unknown) {
      if (
        axios.isAxiosError(error) &&
        typeof error.response?.data === "object" &&
        error.response.data
      ) {
        const firstMsg = Object.values(error.response.data)
          .flatMap((v) => (Array.isArray(v) ? v : [v]))
          .find((v): v is string => typeof v === "string");
        setErrorMessage(firstMsg || "Dönüştürme sırasında hata oluştu.");
      } else {
        setErrorMessage("Dönüştürme sırasında hata oluştu.");
      }
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form className="space-y-3.5" onSubmit={(e) => void handleSubmit(e)}>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setTargetType("meeting")}
          className={`flex cursor-pointer items-center gap-2 rounded-xl border p-2.5 text-left transition-all ${
            targetType === "meeting"
              ? "border-[#16877F] bg-teal-50/70 text-[#0F5E58] ring-2 ring-[#16877F]/20"
              : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
          }`}
        >
          <CalendarDays className="size-4 shrink-0 text-[#16877F]" />
          <div>
            <span className="block text-xs font-bold">Toplantı</span>
            <span className="block text-[11px] opacity-80">Resmi toplantı</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTargetType("event")}
          className={`flex cursor-pointer items-center gap-2 rounded-xl border p-2.5 text-left transition-all ${
            targetType === "event"
              ? "border-amber-500 bg-amber-50/70 text-amber-900 ring-2 ring-amber-500/20"
              : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
          }`}
        >
          <Sparkles className="size-4 shrink-0 text-amber-600" />
          <div>
            <span className="block text-xs font-bold">Etkinlik / Program</span>
            <span className="block text-[11px] opacity-80">Tören, davet</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setTargetType("visit_incoming");
            if (!location) setLocation("Makam");
          }}
          className={`flex cursor-pointer items-center gap-2 rounded-xl border p-2.5 text-left transition-all ${
            targetType === "visit_incoming"
              ? "border-[#16877F] bg-teal-50/70 text-[#0F5E58] ring-2 ring-[#16877F]/20"
              : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
          }`}
        >
          <ArrowDownLeft className="size-4 shrink-0 text-[#16877F]" />
          <div>
            <span className="block text-xs font-bold">Gelen Misafir</span>
            <span className="block text-[11px] opacity-80">Makama ziyaret</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setTargetType("visit_outgoing");
            if (location === "Makam") setLocation("");
          }}
          className={`flex cursor-pointer items-center gap-2 rounded-xl border p-2.5 text-left transition-all ${
            targetType === "visit_outgoing"
              ? "border-indigo-500 bg-indigo-50/70 text-indigo-900 ring-2 ring-indigo-500/20"
              : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
          }`}
        >
          <ArrowUpRight className="size-4 shrink-0 text-indigo-600" />
          <div>
            <span className="block text-xs font-bold">Yapılan Ziyaret</span>
            <span className="block text-[11px] opacity-80">Dış ziyaret</span>
          </div>
        </button>
      </div>

      <div className="space-y-3 rounded-2xl border border-slate-200/90 bg-slate-50/70 p-3.5">
        <div className="space-y-1.5">
          <label
            htmlFor="convert-title"
            className="text-xs font-semibold text-slate-700"
          >
            {isVisitTarget ? "Kişi / Heyet / Kurum Adı *" : "Başlık *"}
          </label>
          <Input
            id="convert-title"
            className="bg-white"
            required
            maxLength={255}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        {isVisitTarget ? (
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label
                htmlFor="convert-visit-date"
                className="text-xs font-semibold text-slate-700"
              >
                Tarih *
              </label>
              <Input
                id="convert-visit-date"
                className="bg-white"
                type="date"
                required
                value={visitDate}
                onChange={(e) => setVisitDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="convert-visit-time"
                className="text-xs font-semibold text-slate-700"
              >
                Saat
              </label>
              <Input
                id="convert-visit-time"
                className="bg-white"
                type="time"
                value={visitTime}
                onChange={(e) => setVisitTime(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="convert-guest-count"
                className="text-xs font-semibold text-slate-700"
              >
                Kişi Sayısı
              </label>
              <Input
                id="convert-guest-count"
                className="bg-white"
                type="number"
                min={1}
                max={500}
                value={guestCount}
                onChange={(e) => setGuestCount(e.target.value)}
              />
            </div>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="convert-start"
                className="text-xs font-semibold text-slate-700"
              >
                Başlangıç *
              </label>
              <Input
                id="convert-start"
                className="bg-white"
                type="datetime-local"
                required
                value={startTime}
                onChange={(e) => {
                  const nextStart = e.target.value;
                  setStartTime(nextStart);
                  const parsed = new Date(nextStart);
                  if (!Number.isNaN(parsed.getTime())) {
                    setEndTime(
                      toLocalDateTimeInput(
                        new Date(parsed.getTime() + 60 * 60 * 1000)
                      )
                    );
                  }
                }}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="convert-end"
                className="text-xs font-semibold text-slate-700"
              >
                Bitiş *
              </label>
              <Input
                id="convert-end"
                className="bg-white"
                type="datetime-local"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <label
            htmlFor="convert-location"
            className="text-xs font-semibold text-slate-700"
          >
            Yer / Konum (İsteğe bağlı)
          </label>
          <Input
            id="convert-location"
            className="bg-white"
            maxLength={255}
            placeholder={
              isVisitTarget
                ? "Örn: Makam veya Mahalle/Kurum Adresi"
                : "Örn: Kaymakamlık Toplantı Salonu"
            }
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="convert-agenda"
            className="text-xs font-semibold text-slate-700"
          >
            {isVisitTarget
              ? "Ziyaret Konusu / Açıklama"
              : targetType === "event"
                ? "Program Detayı"
                : "Gündem"}
          </label>
          <textarea
            id="convert-agenda"
            rows={2}
            value={agenda}
            onChange={(e) => setAgenda(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#16877F]"
          />
        </div>
      </div>

      {!note.is_resolved && (
        <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-teal-200/80 bg-teal-50/40 px-3 py-2 text-xs font-medium text-teal-900">
          <input
            type="checkbox"
            checked={resolveAfterConvert}
            onChange={(e) => setResolveAfterConvert(e.target.checked)}
            className="size-4 accent-[#16877F]"
          />
          Dönüştürülünce bu notu &ldquo;Gereği Yapıldı&rdquo; olarak arşive al
        </label>
      )}

      {errorMessage && (
        <p className="text-sm text-red-700" role="alert">
          {errorMessage}
        </p>
      )}

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          disabled={isSaving}
          onClick={onClose}
        >
          Vazgeç
        </Button>
        <Button type="submit" disabled={isSaving}>
          {isSaving
            ? "Oluşturuluyor..."
            : targetType === "event"
              ? "Etkinliğe Çevir"
              : targetType === "visit_incoming"
                ? "Gelen Misafire Çevir"
                : targetType === "visit_outgoing"
                  ? "Yapılan Ziyarete Çevir"
                  : "Toplantıya Çevir"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function ConvertNoteToMeetingDialog({
  note,
  onClose,
  onConverted,
}: ConvertNoteToMeetingDialogProps) {
  return (
    <Dialog open={Boolean(note)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-x-hidden overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Programa veya Ziyarete Çevir</DialogTitle>
          <DialogDescription>
            Not bilgilerini takvim ve saat seçimiyle toplantı, etkinlik veya
            ziyaret/misafir kaydına aktarın.
          </DialogDescription>
        </DialogHeader>
        {note && (
          <ConvertNoteForm
            key={note.id}
            note={note}
            onClose={onClose}
            onConverted={onConverted}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
