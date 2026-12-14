"use client";

import axios from "axios";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Briefcase, CheckCircle2, Landmark, Send, UserRound, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatPhoneInput, formatPhoneNumber } from "@/lib/phone";
import { normalizeTurkishTitle, normalizeTurkishUpper } from "@/lib/text";
import {
  submitPublicInstitutionRequest,
  type ApplicantType,
} from "@/services/institutions";

const APPLICANT_TYPE_OPTIONS: {
  value: ApplicantType;
  label: string;
  subtitle: string;
  activeNotice: string;
  icon: LucideIcon;
  selectedCardClass: string;
  selectedIconClass: string;
  selectedBadgeClass: string;
  bannerClass: string;
}[] = [
  {
    value: "institution",
    label: "Kamu Kurumu / Kuruluş",
    subtitle: "Valilik, kaymakamlık, belediye ve resmi daireler",
    activeNotice:
      "Kamu Kurumu başvurusu dolduruyorsunuz. Kurum bilgilerini ve yetkili kişiyi girin.",
    icon: Landmark,
    selectedCardClass:
      "border-[#10243A] bg-[#10243A]/[0.05] text-[#10243A] ring-2 ring-[#10243A]/20",
    selectedIconClass: "bg-[#10243A] text-white",
    selectedBadgeClass: "text-[#10243A]",
    bannerClass:
      "border-[#10243A]/20 bg-[#10243A]/[0.04] text-[#10243A]",
  },
  {
    value: "company",
    label: "Şirket / Özel Kuruluş",
    subtitle: "A.Ş., Ltd. Şti., vakıf, dernek ve özel işletmeler",
    activeNotice:
      "Şirket / Özel Kuruluş başvurusu dolduruyorsunuz. İşletme ve yetkili bilgilerini girin.",
    icon: Briefcase,
    selectedCardClass:
      "border-[#16877F] bg-teal-50/80 text-[#0F5E58] ring-2 ring-[#27A99A]/25",
    selectedIconClass: "bg-[#16877F] text-white",
    selectedBadgeClass: "text-[#16877F]",
    bannerClass: "border-teal-200 bg-teal-50/70 text-[#0F5E58]",
  },
  {
    value: "individual",
    label: "Şahıs / Bireysel",
    subtitle: "Kişisel kullanım, danışman, avukat ve yöneticiler",
    activeNotice:
      "Bireysel başvuru dolduruyorsunuz. Kurum bilgisi gerekmez, yalnızca kişisel bilgilerinizi girin.",
    icon: UserRound,
    selectedCardClass:
      "border-[#C5A66A] bg-amber-50/75 text-[#6D5220] ring-2 ring-[#C5A66A]/30",
    selectedIconClass: "bg-[#B89047] text-white",
    selectedBadgeClass: "text-[#9A7430]",
    bannerClass: "border-amber-200 bg-amber-50/70 text-[#6D5220]",
  },
];

export function RegistrationRequestForm() {
  const [applicantType, setApplicantType] =
    useState<ApplicantType>("institution");
  const [organizationName, setOrganizationName] = useState("");
  const [shortName, setShortName] = useState("");
  const [shortNameEditedManually, setShortNameEditedManually] = useState(false);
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
  const [hpCheck, setHpCheck] = useState("");
  const formStartedAtRef = useRef<number | null>(null);

  useEffect(() => {
    formStartedAtRef.current = Date.now();
  }, []);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitted, setIsSubmitted] = useState(false);

  useEffect(() => {
    function handleSelectType(event: Event) {
      const customEvent = event as CustomEvent<ApplicantType>;
      const nextType = customEvent.detail;
      if (
        nextType === "institution" ||
        nextType === "company" ||
        nextType === "individual"
      ) {
        setApplicantType(nextType);
        setIsSubmitted(false);
        setErrorMessage("");
      }
    }
    window.addEventListener("protokol360:select-applicant-type", handleSelectType);
    return () => {
      window.removeEventListener(
        "protokol360:select-applicant-type",
        handleSelectType
      );
    };
  }, []);

  const isIndividual = applicantType === "individual";
  const isCompany = applicantType === "company";
  const selectedOption =
    APPLICANT_TYPE_OPTIONS.find((opt) => opt.value === applicantType) ??
    APPLICANT_TYPE_OPTIONS[0];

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
        hp_check: hpCheck,
        form_started_at: formStartedAtRef.current ?? undefined,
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
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-[9999px] h-0 w-0 overflow-hidden opacity-0"
      >
        <label htmlFor="req-hp-check">Web</label>
        <input
          id="req-hp-check"
          name="hp_check"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={hpCheck}
          onChange={(e) => setHpCheck(e.target.value)}
        />
      </div>
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            1. Başvuru Türünü Seçin
          </span>
          <span className="text-[11px] text-slate-400">
            Form alanları seçiminize göre değişir
          </span>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-3">
          {APPLICANT_TYPE_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const isSelected = applicantType === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={isSelected}
                onClick={() => {
                  setApplicantType(opt.value);
                  setErrorMessage("");
                }}
                className={`relative flex flex-col items-start gap-2 rounded-xl border p-3.5 text-left transition-all ${
                  isSelected
                    ? opt.selectedCardClass
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50/70"
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span
                    className={`flex size-8 items-center justify-center rounded-lg transition-colors ${
                      isSelected
                        ? opt.selectedIconClass
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  {isSelected && (
                    <CheckCircle2
                      className={`size-4 shrink-0 ${opt.selectedBadgeClass}`}
                      aria-hidden="true"
                    />
                  )}
                </div>
                <div className="space-y-0.5">
                  <span className="block text-xs font-bold leading-snug">
                    {opt.label}
                  </span>
                  <span
                    className={`block text-[11px] leading-snug ${
                      isSelected ? "opacity-85" : "text-slate-400"
                    }`}
                  >
                    {opt.subtitle}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
        <div
          className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${selectedOption.bannerClass}`}
        >
          <selectedOption.icon className="size-4 shrink-0" aria-hidden="true" />
          <span>{selectedOption.activeNotice}</span>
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
                onChange={(e) => {
                  const nextOrg = e.target.value;
                  setOrganizationName(nextOrg);
                  if (!shortNameEditedManually) {
                    setShortName(nextOrg.slice(0, 100));
                  }
                }}
                onBlur={(e) => {
                  const normalizedOrg = normalizeTurkishUpper(e.target.value);
                  setOrganizationName(normalizedOrg);
                  if (!shortNameEditedManually) {
                    setShortName(normalizedOrg.slice(0, 100));
                  }
                }}
              />
            </div>
            <Input
              maxLength={100}
              placeholder={
                isCompany
                  ? "Kısa Ad / Marka (İsteğe bağlı)"
                  : "Kısa Ad (İsteğe bağlı)"
              }
              value={shortName}
              onChange={(e) => {
                setShortNameEditedManually(true);
                setShortName(e.target.value);
              }}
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
