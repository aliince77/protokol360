"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ArrowDownLeft, ArrowUpRight, Users } from "lucide-react";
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
import { formatPhoneNumber } from "@/lib/phone";
import { normalizeTurkishTitle } from "@/lib/text";
import type { Contact } from "@/services/contacts";
import type {
  VisitDirection,
  VisitItem,
  VisitPayload,
  VisitStatus,
} from "@/services/visits";

interface VisitFormDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  visit: VisitItem | null;
  contacts: Contact[];
  defaultDate?: string;
  isSaving: boolean;
  errorMessage: string;
  onSave: (payload: VisitPayload) => Promise<void>;
}

export function VisitFormDialog({
  isOpen,
  onOpenChange,
  visit,
  contacts,
  defaultDate,
  isSaving,
  errorMessage,
  onSave,
}: VisitFormDialogProps) {
  const [direction, setDirection] = useState<VisitDirection>("incoming");
  const [contactId, setContactId] = useState<string>("");
  const [visitorName, setVisitorName] = useState("");
  const [visitorTitle, setVisitorTitle] = useState("");
  const [phone, setPhone] = useState("");
  const [guestCount, setGuestCount] = useState("1");
  const [visitDate, setVisitDate] = useState("");
  const [visitTime, setVisitTime] = useState("");
  const [location, setLocation] = useState("");
  const [purpose, setPurpose] = useState("");
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<VisitStatus>("planned");

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => {
      if (visit) {
        setDirection(visit.direction);
        setContactId(visit.contact ? String(visit.contact) : "");
        setVisitorName(visit.visitor_name);
        setVisitorTitle(visit.visitor_title || "");
        setPhone(visit.phone || "");
        setGuestCount(String(visit.guest_count || 1));
        setVisitDate(visit.visit_date);
        setVisitTime(visit.visit_time ? visit.visit_time.slice(0, 5) : "");
        setLocation(visit.location || "");
        setPurpose(visit.purpose || "");
        setNotes(visit.notes || "");
        setStatus(visit.status);
      } else {
        const today = new Date();
        const yyyy = today.getFullYear();
        const mm = String(today.getMonth() + 1).padStart(2, "0");
        const dd = String(today.getDate()).padStart(2, "0");
        setDirection("incoming");
        setContactId("");
        setVisitorName("");
        setVisitorTitle("");
        setPhone("");
        setGuestCount("1");
        setVisitDate(defaultDate || `${yyyy}-${mm}-${dd}`);
        setVisitTime("");
        setLocation("Makam");
        setPurpose("");
        setNotes("");
        setStatus("planned");
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isOpen, visit, defaultDate]);

  function handleContactSelect(selectedId: string) {
    setContactId(selectedId);
    if (!selectedId) return;
    const found = contacts.find((c) => String(c.id) === selectedId);
    if (!found) return;
    const fullName = [found.first_name, found.last_name].filter(Boolean).join(" ");
    setVisitorName(fullName);
    setVisitorTitle(
      [found.title, found.institution_name].filter(Boolean).join(" • ")
    );
    setPhone(found.mobile_phone || found.phone || "");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await onSave({
      direction,
      contact: contactId ? Number(contactId) : null,
      visitor_name: visitorName.trim(),
      visitor_title: visitorTitle.trim(),
      phone: phone.trim(),
      guest_count: Math.max(1, Number(guestCount) || 1),
      visit_date: visitDate,
      visit_time: visitTime || null,
      location: location.trim(),
      purpose: purpose.trim(),
      notes: notes.trim(),
      status,
    });
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !isSaving && onOpenChange(open)}>
      <DialogContent
        className="flex max-h-[90vh] flex-col overflow-hidden sm:max-w-xl"
        showCloseButton={!isSaving}
      >
        <DialogHeader className="shrink-0">
          <DialogTitle>
            {visit ? "Ziyaret Kaydını Düzenle" : "Yeni Ziyaret / Misafir Kaydı"}
          </DialogTitle>
          <DialogDescription>
            Makama gelen misafirleri veya yapılan kurum/kişi ziyaretlerini
            kaydedin.
          </DialogDescription>
        </DialogHeader>

        <form
          className="flex min-h-0 min-w-0 flex-1 flex-col"
          onSubmit={(e) => void handleSubmit(e)}
        >
          <div className="min-h-0 min-w-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto py-1 pr-1">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setDirection("incoming");
                  if (!visit && !location) setLocation("Makam");
                }}
                className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-left transition-colors ${
                  direction === "incoming"
                    ? "border-teal-300 bg-teal-50 text-teal-900"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#16877F]/15 text-[#16877F]">
                  <ArrowDownLeft className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold">Gelen Misafir</p>
                  <p className="text-xs text-slate-500">
                    Makama gelen / gelecek ziyaretçi
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setDirection("outgoing");
                  if (!visit && location === "Makam") setLocation("");
                }}
                className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-left transition-colors ${
                  direction === "outgoing"
                    ? "border-indigo-300 bg-indigo-50 text-indigo-900"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700">
                  <ArrowUpRight className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold">Yapılan Ziyaret</p>
                  <p className="text-xs text-slate-500">
                    Gidilen / gidilecek kişi veya kurum
                  </p>
                </div>
              </button>
            </div>

            {contacts.length > 0 && (
              <div className="space-y-1.5">
                <label
                  htmlFor="visit-contact-select"
                  className="text-xs font-medium text-slate-700"
                >
                  Rehberden Hızlı Seçim (İsteğe Bağlı)
                </label>
                <select
                  id="visit-contact-select"
                  value={contactId}
                  onChange={(e) => handleContactSelect(e.target.value)}
                  className="h-9 w-full min-w-0 max-w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-[#16877F]"
                >
                  <option value="">Rehber dışı / elle gir</option>
                  {contacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {[c.first_name, c.last_name].filter(Boolean).join(" ")}
                      {c.title ? ` — ${c.title}` : ""}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block min-w-0 space-y-1.5 text-sm font-medium text-slate-700">
                <span>
                  {direction === "incoming"
                    ? "Misafir / Heyet Adı *"
                    : "Ziyaret Edilen Kişi / Kurum *"}
                </span>
                <Input
                  required
                  value={visitorName}
                  onChange={(e) => setVisitorName(e.target.value)}
                  onBlur={(e) =>
                    setVisitorName(normalizeTurkishTitle(e.target.value))
                  }
                  placeholder={
                    direction === "incoming"
                      ? "Örn: Ahmet Yılmaz / Esnaf Heyeti"
                      : "Örn: Yerkesik İlkokulu / Şehit Ailesi"
                  }
                  className="bg-white"
                />
              </label>

              <label className="block min-w-0 space-y-1.5 text-sm font-medium text-slate-700">
                <span>Ünvan / Kurum / Mahalle</span>
                <Input
                  value={visitorTitle}
                  onChange={(e) => setVisitorTitle(e.target.value)}
                  onBlur={(e) =>
                    setVisitorTitle(normalizeTurkishTitle(e.target.value))
                  }
                  placeholder="Örn: Muhtar / İl Müdürü"
                  className="bg-white"
                />
              </label>

              <label className="block min-w-0 space-y-1.5 text-sm font-medium text-slate-700">
                <span>Telefon</span>
                <Input
                  value={phone}
                  onChange={(e) => setPhone(formatPhoneNumber(e.target.value))}
                  placeholder="0 (5XX) XXX XX XX"
                  className="bg-white"
                />
              </label>

              <label className="block min-w-0 space-y-1.5 text-sm font-medium text-slate-700">
                <span className="inline-flex items-center gap-1">
                  <Users className="size-3.5 text-slate-500" />
                  Kişi Sayısı
                </span>
                <Input
                  type="number"
                  min={1}
                  max={500}
                  value={guestCount}
                  onChange={(e) => setGuestCount(e.target.value)}
                  className="bg-white"
                />
              </label>

              <label className="block min-w-0 space-y-1.5 text-sm font-medium text-slate-700">
                <span>Tarih *</span>
                <Input
                  type="date"
                  required
                  value={visitDate}
                  onChange={(e) => setVisitDate(e.target.value)}
                  className="min-w-0 max-w-full bg-white"
                />
              </label>

              <label className="block min-w-0 space-y-1.5 text-sm font-medium text-slate-700">
                <span>Saat</span>
                <Input
                  type="time"
                  value={visitTime}
                  onChange={(e) => setVisitTime(e.target.value)}
                  className="min-w-0 max-w-full bg-white"
                />
              </label>

              <label className="block min-w-0 space-y-1.5 text-sm font-medium text-slate-700">
                <span>Yer / Adres</span>
                <Input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  onBlur={(e) =>
                    setLocation(normalizeTurkishTitle(e.target.value))
                  }
                  placeholder={
                    direction === "incoming"
                      ? "Örn: Makam"
                      : "Örn: Mahalle / Kurum Adresi"
                  }
                  className="bg-white"
                />
              </label>

              <label className="block min-w-0 space-y-1.5 text-sm font-medium text-slate-700">
                <span>Durum</span>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as VisitStatus)}
                  className="h-9 w-full min-w-0 max-w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-none focus:border-[#16877F]"
                >
                  <option value="planned">Planlandı</option>
                  <option value="completed">Gerçekleşti</option>
                  <option value="cancelled">İptal Edildi</option>
                </select>
              </label>
            </div>

            <label className="block space-y-1.5 text-sm font-medium text-slate-700">
              <span>Ziyaret Konusu / Nedeni</span>
              <textarea
                rows={2}
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="Ziyaretin amacı veya görüşülecek konu..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-800 outline-none focus:border-[#16877F]"
              />
            </label>

            <label className="block space-y-1.5 text-sm font-medium text-slate-700">
              <span>Notlar</span>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ek bilgi veya heyet detayları..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-800 outline-none focus:border-[#16877F]"
              />
            </label>

            {errorMessage && (
              <p className="text-sm text-red-700" role="alert">
                {errorMessage}
              </p>
            )}
          </div>

          <DialogFooter className="mx-0 mb-0 mt-4 shrink-0 rounded-none border-t border-slate-100 bg-transparent px-0 pt-4 pb-0">
            <Button
              type="button"
              variant="outline"
              disabled={isSaving}
              onClick={() => onOpenChange(false)}
            >
              Vazgeç
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving
                ? "Kaydediliyor..."
                : visit
                  ? "Değişiklikleri Kaydet"
                  : "Kaydı Oluştur"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
