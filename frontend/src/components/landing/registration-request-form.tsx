"use client";

import axios from "axios";
import { useState, type FormEvent } from "react";
import { CheckCircle2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatPhoneInput, formatPhoneNumber } from "@/lib/phone";
import { normalizeTurkishTitle, normalizeTurkishUpper } from "@/lib/text";
import {
  submitPublicInstitutionRequest,
  type ApplicantType,
} from "@/services/institutions";

const APPLICANT_TYPE_OPTIONS: { value: ApplicantType; label: string }[] = [
  { value: "institution", label: "Kamu Kurumu / Kuruluş" },
  { value: "company", label: "Şirket / Özel Kuruluş" },
  { value: "individual", label: "Şahıs / Bireysel" },
];

export function RegistrationRequestForm() {
  const [applicantType, setApplicantType] =
    useState<ApplicantType>("institution");
  const [organizationName, setOrganizationName] = useState("");
  const [shortName, setShortName] = useState("");
  const [phone, setPhone] = useState("");
  const [landline, setLandline] = useState("");
  const [organizationEmail, setOrganizationEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [address, setAddress] = useState("");

  const [contactFirstName, setContactFirstName] = useState("");
  const [contactLastName, setContactLastName] = useState("");
  const [contactTitle, setContactTitle] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [notes, setNotes] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitted, setIsSubmitted] = useState(false);

  const isIndividual = applicantType === "individual";
  const isCompany = applicantType === "company";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      (!isIndividual && !organizationName.trim()) ||
      !contactFirstName.trim() ||
      !contactLastName.trim() ||
      !contactPhone.trim() ||
      !contactEmail.trim()
    ) {
      setErrorMessage("Lütfen yıldızlı (*) zorunlu alanları doldurun.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage("");
    try {
      const derivedIndividualName = normalizeTurkishUpper(
        `${contactFirstName} ${contactLastName}`
      );
      await submitPublicInstitutionRequest({
        applicant_type: applicantType,
        organization_name: isIndividual
          ? derivedIndividualName
          : normalizeTurkishUpper(organizationName),
        short_name: isIndividual ? "" : shortName.trim(),
        phone: isIndividual
          ? formatPhoneNumber(contactPhone)
          : formatPhoneNumber(phone),
        landline: isIndividual ? "" : formatPhoneNumber(landline),
        organization_email: isIndividual
          ? ""
          : organizationEmail.trim().toLowerCase(),
        website: website.trim(),
        address: address.trim(),
        contact_first_name: normalizeTurkishTitle(contactFirstName),
        contact_last_name: normalizeTurkishUpper(contactLastName),
        contact_title: normalizeTurkishTitle(contactTitle),
        contact_phone: formatPhoneNumber(contactPhone),
        contact_email: contactEmail.trim().toLowerCase(),
        notes: notes.trim(),
      });
      setIsSubmitted(true);
    } catch (error: unknown) {
      if (
        axios.isAxiosError(error) &&
        typeof error.response?.data === "object" &&
        error.response.data
      ) {
        const firstMsg = Object.values(error.response.data)
          .flatMap((v) => (Array.isArray(v) ? v : [v]))
          .find((v): v is string => typeof v === "string");
        setErrorMessage(firstMsg || "Başvuru gönderilemedi.");
      } else {
        setErrorMessage("Başvuru gönderilemedi. Lütfen tekrar deneyin.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isSubmitted) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-8 text-center">
        <CheckCircle2 className="mx-auto size-12 text-emerald-600" />
        <h3 className="mt-4 text-xl font-semibold text-slate-900">
          Başvurunuz Alındı
        </h3>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
          Üyelik talebiniz sistem yöneticisine iletildi. Onaylandığında giriş
          bilgileriniz ve geçici şifreniz{" "}
          <strong className="text-slate-900">{contactEmail}</strong> adresine
          gönderilecektir.
        </p>
        <Button
          type="button"
          variant="outline"
          className="mt-6"
          onClick={() => {
            setIsSubmitted(false);
            setOrganizationName("");
            setShortName("");
            setPhone("");
            setLandline("");
            setOrganizationEmail("");
            setWebsite("");
            setAddress("");
            setContactFirstName("");
            setContactLastName("");
            setContactTitle("");
            setContactPhone("");
            setContactEmail("");
            setNotes("");
          }}
        >
          Yeni Başvuru Oluştur
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
      <div className="space-y-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Başvuru Türü
        </span>
        <div className="grid gap-2 sm:grid-cols-3">
          {APPLICANT_TYPE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                setApplicantType(opt.value);
                setErrorMessage("");
              }}
              className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition-all ${
                applicantType === opt.value
                  ? "border-[#16877F] bg-teal-50 text-[#16877F] ring-2 ring-[#16877F]/20"
                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {!isIndividual && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-600">
            {isCompany ? "İşletme / Şirket Bilgileri" : "Kurum / Kuruluş Bilgileri"}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Input
                required
                placeholder={
                  isCompany
                    ? "Firma / Şirket Ünvanı * (Örn: ABC Teknoloji A.Ş.)"
                    : "Kurum / Kuruluş Adı * (Örn: Menteşe Kaymakamlığı)"
                }
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                onBlur={(e) =>
                  setOrganizationName(normalizeTurkishUpper(e.target.value))
                }
              />
            </div>
            <Input
              placeholder={
                isCompany
                  ? "Kısa Ad / Marka (İsteğe bağlı)"
                  : "Kısa Ad (İsteğe bağlı)"
              }
              value={shortName}
              onChange={(e) => setShortName(e.target.value)}
              onBlur={(e) => setShortName(e.target.value.trim())}
            />
            <Input
              type="email"
              placeholder={
                isCompany
                  ? "Şirket E-posta (İsteğe bağlı)"
                  : "Kurum E-posta (İsteğe bağlı)"
              }
              value={organizationEmail}
              onChange={(e) => setOrganizationEmail(e.target.value)}
              onBlur={(e) =>
                setOrganizationEmail(e.target.value.trim().toLowerCase())
              }
            />
            <Input
              placeholder={
                isCompany
                  ? "Şirket GSM: 0 (5XX) XXX XX XX"
                  : "Kurum GSM: 0 (5XX) XXX XX XX"
              }
              value={phone}
              onChange={(e) => setPhone(formatPhoneInput(e.target.value))}
              onBlur={(e) => setPhone(formatPhoneNumber(e.target.value))}
            />
            <Input
              placeholder={
                isCompany
                  ? "Şirket Sabit Hat: 0 (XXX) XXX XX XX"
                  : "Santral / Sabit Hat: 0 (XXX) XXX XX XX"
              }
              value={landline}
              onChange={(e) => setLandline(formatPhoneInput(e.target.value))}
              onBlur={(e) => setLandline(formatPhoneNumber(e.target.value))}
            />
            <Input
              type="text"
              inputMode="url"
              placeholder={
                isCompany
                  ? "Web Adresi (İsteğe bağlı, Örn: www.sirket.com)"
                  : "Web Adresi (İsteğe bağlı, Örn: www.kurum.gov.tr)"
              }
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              onBlur={(e) => setWebsite(e.target.value.trim())}
              className="sm:col-span-2"
            />
            <textarea
              rows={2}
              placeholder={
                isCompany
                  ? "İşletme Adresi (İsteğe bağlı)"
                  : "Kurum Adresi (İsteğe bağlı)"
              }
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              onBlur={(e) => setAddress(e.target.value.trim())}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400 sm:col-span-2"
            />
          </div>
        </div>
      )}

      <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-600">
          {isIndividual
            ? "Bireysel Başvuru Bilgileri *"
            : "Yetkili / Yönetici Bilgileri *"}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            required
            placeholder="Ad *"
            value={contactFirstName}
            onChange={(e) => setContactFirstName(e.target.value)}
            onBlur={(e) =>
              setContactFirstName(normalizeTurkishTitle(e.target.value))
            }
          />
          <Input
            required
            placeholder="Soyad *"
            value={contactLastName}
            onChange={(e) => setContactLastName(e.target.value)}
            onBlur={(e) =>
              setContactLastName(normalizeTurkishUpper(e.target.value))
            }
          />
          <Input
            placeholder={
              isIndividual
                ? "Meslek / Ünvan (Örn: Avukat, Danışman)"
                : isCompany
                  ? "Görevi / Ünvanı (Örn: Genel Müdür, Yönetici Asistanı)"
                  : "Ünvan (Örn: Kaymakam, Özel Kalem, Müdür)"
            }
            value={contactTitle}
            onChange={(e) => setContactTitle(e.target.value)}
            onBlur={(e) =>
              setContactTitle(normalizeTurkishTitle(e.target.value))
            }
          />
          <Input
            required
            placeholder="GSM: 0 (5XX) XXX XX XX *"
            value={contactPhone}
            onChange={(e) => setContactPhone(formatPhoneInput(e.target.value))}
            onBlur={(e) =>
              setContactPhone(formatPhoneNumber(e.target.value))
            }
          />
          <Input
            required
            type="email"
            placeholder="E-posta (Kullanıcı Adı olacak) *"
            value={contactEmail}
            onChange={(e) => setContactEmail(e.target.value)}
            onBlur={(e) =>
              setContactEmail(e.target.value.trim().toLowerCase())
            }
            className="sm:col-span-2"
          />
          {isIndividual && (
            <>
              <Input
                type="text"
                inputMode="url"
                placeholder="Web Adresi / Profil Linki (İsteğe bağlı)"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                onBlur={(e) => setWebsite(e.target.value.trim())}
                className="sm:col-span-2"
              />
              <textarea
                rows={2}
                placeholder="Adres (İsteğe bağlı)"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                onBlur={(e) => setAddress(e.target.value.trim())}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400 sm:col-span-2"
              />
            </>
          )}
        </div>
      </div>

      <textarea
        rows={2}
        placeholder="Kullanım amacınız veya ek notunuz (İsteğe bağlı)"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        onBlur={(e) => setNotes(e.target.value.trim())}
        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400"
      />

      {errorMessage && (
        <p className="text-sm text-red-700" role="alert">
          {errorMessage}
        </p>
      )}

      <Button
        type="submit"
        disabled={isSubmitting}
        className="h-11 w-full gap-2 bg-[#10243A] text-white hover:bg-[#183352]"
      >
        <Send className="size-4" />
        {isSubmitting ? "Başvuru Gönderiliyor..." : "Üyelik Başvurusu Gönder"}
      </Button>
    </form>
  );
}
