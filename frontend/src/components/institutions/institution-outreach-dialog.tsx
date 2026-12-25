"use client";

import axios from "axios";
import { useState, type FormEvent } from "react";
import { Mail, MessageCircle, Phone, Send } from "lucide-react";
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
import {
  sendInstitutionOutreach,
  type Institution,
  type InstitutionOutreachResponse,
} from "@/services/institutions";

function toWhatsappHref(rawPhone: string): string | null {
  const digits = rawPhone.replace(/\D/g, "");
  if (digits.length < 10) return null;
  const normalized = digits.startsWith("90")
    ? digits
    : digits.startsWith("0")
      ? `9${digits}`
      : `90${digits}`;
  return `https://wa.me/${normalized}`;
}

export function InstitutionOutreachDialog({
  institution,
  onClose,
  onSent,
}: {
  institution: Institution | null;
  onClose: () => void;
  onSent: (res: InstitutionOutreachResponse) => void;
}) {
  if (!institution) return null;
  return (
    <InstitutionOutreachDialogInner
      key={institution.id}
      institution={institution}
      onClose={onClose}
      onSent={onSent}
    />
  );
}

function InstitutionOutreachDialogInner({
  institution,
  onClose,
  onSent,
}: {
  institution: Institution;
  onClose: () => void;
  onSent: (res: InstitutionOutreachResponse) => void;
}) {
  const managerFullName = [
    institution.manager_first_name,
    institution.manager_last_name,
  ]
    .filter(Boolean)
    .join(" ")
    .trim();
  const greeting = managerFullName
    ? `Merhaba ${managerFullName},`
    : "Merhaba,";

  const [subject, setSubject] = useState(
    `${institution.short_name || institution.name} — Protokol360 Destek`
  );
  const [message, setMessage] = useState(
    `${greeting}\n\n${institution.name} için Protokol360 hesabınız aktif durumdadır. Kurulum, kullanıcı ekleme veya modüllerin kullanımıyla ilgili takıldığınız bir nokta ya da desteğe ihtiyacınız olan bir konu varsa memnuniyetle yardımcı olabiliriz.\n\nBu mesaja yanıt vererek bizimle doğrudan iletişime geçebilirsiniz.`
  );
  const [sendEmail, setSendEmail] = useState(true);
  const [sendNotification, setSendNotification] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const contactPhone = (
    institution.manager_phone ||
    institution.sysadmin_phone ||
    institution.phone ||
    ""
  ).trim();
  const whatsappHref = contactPhone ? toWhatsappHref(contactPhone) : null;
  const contactEmail = (
    institution.manager_email ||
    institution.sysadmin_email ||
    institution.email ||
    ""
  ).trim();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!institution) return;
    if (!subject.trim() || !message.trim()) {
      setErrorMessage("Konu ve mesaj alanları boş bırakılamaz.");
      return;
    }
    if (!sendEmail && !sendNotification) {
      setErrorMessage("En az bir gönderim kanalı seçmelisiniz.");
      return;
    }
    setIsSending(true);
    setErrorMessage("");
    try {
      const res = await sendInstitutionOutreach(institution.id, {
        subject: subject.trim(),
        message: message.trim(),
        send_email: sendEmail,
        send_notification: sendNotification,
      });
      onSent(res);
      onClose();
    } catch (error) {
      if (
        axios.isAxiosError(error) &&
        typeof error.response?.data === "object" &&
        error.response.data
      ) {
        const firstMsg = Object.values(error.response.data)
          .flatMap((v) => (Array.isArray(v) ? v : [v]))
          .find((v): v is string => typeof v === "string");
        setErrorMessage(firstMsg ?? "Destek mesajı gönderilemedi.");
      } else {
        setErrorMessage("Destek mesajı gönderilemedi.");
      }
    } finally {
      setIsSending(false);
    }
  }

  return (
    <Dialog open={Boolean(institution)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Mail className="size-4 text-[#16877F]" />
            Destek İletişimi Gönder
          </DialogTitle>
          <DialogDescription>
            {institution.name} yetkilisine destek ve kullanım daveti gönderin.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-600 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-slate-800">
              Yetkili:{" "}
              {[institution.manager_first_name, institution.manager_last_name]
                .filter(Boolean)
                .join(" ") || "Belirtilmemiş"}
              {institution.manager_title ? ` (${institution.manager_title})` : ""}
            </span>
            {institution.last_outreach_at && (
              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                Son iletişim:{" "}
                {new Date(institution.last_outreach_at).toLocaleDateString("tr-TR")}
              </span>
            )}
          </div>
          {contactEmail && <p>E-posta: {contactEmail}</p>}
          {contactPhone && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <a
                href={`tel:${contactPhone.replace(/\s+/g, "")}`}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <Phone className="size-3 text-[#16877F]" />
                {contactPhone}
              </a>
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                >
                  <MessageCircle className="size-3" />
                  WhatsApp
                </a>
              )}
            </div>
          )}
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          {errorMessage && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {errorMessage}
            </div>
          )}

          <div className="space-y-1">
            <label
              htmlFor="outreach-subject"
              className="text-xs font-semibold text-slate-700"
            >
              Konu *
            </label>
            <Input
              id="outreach-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              maxLength={200}
              required
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="outreach-message"
              className="text-xs font-semibold text-slate-700"
            >
              Mesaj *
            </label>
            <textarea
              id="outreach-message"
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={4000}
              required
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#16877F] focus:ring-2 focus:ring-teal-500/20"
            />
          </div>

          <div className="flex flex-wrap gap-4 pt-1 text-xs text-slate-700">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={sendEmail}
                onChange={(e) => setSendEmail(e.target.checked)}
                className="size-4 accent-[#16877F]"
              />
              E-posta ile gönder
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={sendNotification}
                onChange={(e) => setSendNotification(e.target.checked)}
                className="size-4 accent-[#16877F]"
              />
              Uygulama içi bildirim gönder
            </label>
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={isSending}
              onClick={onClose}
            >
              Vazgeç
            </Button>
            <Button type="submit" disabled={isSending} className="gap-1.5">
              <Send className="size-3.5" />
              {isSending ? "Gönderiliyor..." : "Gönder"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
