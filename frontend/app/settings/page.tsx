"use client";

import axios from "axios";
import Link from "next/link";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { ArrowDown, ArrowUp, Building2, Check, Copy, Globe, ImagePlus, KeyRound, LayoutGrid, Mail, Palette, RotateCcw, ShieldCheck, Smartphone, Trash2 } from "lucide-react";
import { useCurrentUser } from "@/components/layout/current-user-context";
import { useStatusBar } from "@/components/layout/status-context";
import { useTheme } from "@/components/layout/theme-context";
import { RoleGuideSection } from "@/components/users/role-guide";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { generateQrSvgPath } from "@/lib/qr";
import {
  deleteInstitutionLogo,
  disableTotp,
  enableTotp,
  getTwoFactorStatus,
  setupTotp,
  updateDashboardPreferences,
  updateEmailOtpPreference,
  updateInstitutionReferencePermission,
  uploadInstitutionLogo,
  canManageUsersRole,
  type DashboardCardKey,
  type DashboardPreferences,
  type TotpSetupResponse,
  type TwoFactorStatus,
} from "@/services/users";

function extractError(error: unknown, fallback: string): string {
  if (!axios.isAxiosError(error) || typeof error.response?.data !== "object" || !error.response.data) {
    return fallback;
  }
  const values = Object.values(error.response.data).flatMap((v) =>
    Array.isArray(v) ? v : [v]
  );
  const first = values.find((v): v is string => typeof v === "string");
  return first ?? fallback;
}

const DEFAULT_CARD_ORDER: DashboardCardKey[] = [
  "meetings",
  "tasks",
  "notes",
  "visits",
];

const CARD_ORDER_META: Record<
  DashboardCardKey,
  { label: string; prefKey: keyof DashboardPreferences }
> = {
  meetings: { label: "Toplantı & Etkinlik Kartı", prefKey: "show_meetings" },
  tasks: { label: "Görevler Kartı", prefKey: "show_tasks" },
  notes: { label: "Notlar ve Hatırlatmalar Kartı", prefKey: "show_notes_card" },
  visits: { label: "Ziyaret & Misafir Kartı", prefKey: "show_visits" },
};

function normalizeCardOrder(raw?: DashboardCardKey[]): DashboardCardKey[] {
  if (!Array.isArray(raw) || raw.length === 0) return DEFAULT_CARD_ORDER;
  const result: DashboardCardKey[] = [];
  for (const key of raw) {
    if (DEFAULT_CARD_ORDER.includes(key) && !result.includes(key)) {
      result.push(key);
    }
  }
  for (const key of DEFAULT_CARD_ORDER) {
    if (!result.includes(key)) result.push(key);
  }
  return result;
}

export default function SettingsPage() {
  const { user, setUser } = useCurrentUser();
  const { setStatusMessage } = useStatusBar();
  const { theme, setTheme, themes } = useTheme();
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const [status, setStatus] = useState<TwoFactorStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [setupData, setSetupData] = useState<TotpSetupResponse | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [disablePassword, setDisablePassword] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [isSavingReferencePermission, setIsSavingReferencePermission] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [isSavingDashboardPrefs, setIsSavingDashboardPrefs] = useState(false);

  const dashboardPrefs = user?.dashboard_preferences ?? {};
  const cardOrder = normalizeCardOrder(dashboardPrefs.card_order);
  const isDefaultCardOrder = cardOrder.every(
    (key, idx) => key === DEFAULT_CARD_ORDER[idx]
  );

  async function saveDashboardPrefs(
    nextPrefs: DashboardPreferences,
    message: string
  ) {
    setIsSavingDashboardPrefs(true);
    setErrorMessage("");
    try {
      const updated = await updateDashboardPreferences(nextPrefs);
      setUser(updated);
      setStatusMessage(message, "success");
    } catch (error) {
      const errMsg = extractError(error, "Ana sayfa tercihleri güncellenemedi.");
      setErrorMessage(errMsg);
      setStatusMessage(errMsg, "error");
    } finally {
      setIsSavingDashboardPrefs(false);
    }
  }

  async function handleToggleDashboardPref(key: keyof DashboardPreferences) {
    if (!user) return;
    const nextPrefs: DashboardPreferences = {
      ...dashboardPrefs,
      show_countdown: dashboardPrefs.show_countdown !== false,
      show_reminders: dashboardPrefs.show_reminders !== false,
      show_meetings: dashboardPrefs.show_meetings !== false,
      show_tasks: dashboardPrefs.show_tasks !== false,
      show_notes_card: dashboardPrefs.show_notes_card !== false,
      show_visits: dashboardPrefs.show_visits !== false,
      show_pin_bar: dashboardPrefs.show_pin_bar !== false,
      show_agenda: dashboardPrefs.show_agenda !== false,
      [key]: dashboardPrefs[key] === false,
    };
    await saveDashboardPrefs(
      nextPrefs,
      "Ana sayfa görünüm tercihiniz güncellendi."
    );
  }

  async function handleMoveCard(index: number, direction: -1 | 1) {
    if (!user) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= cardOrder.length) return;
    const nextOrder = [...cardOrder];
    const [moved] = nextOrder.splice(index, 1);
    nextOrder.splice(targetIndex, 0, moved);
    await saveDashboardPrefs(
      {
        ...dashboardPrefs,
        card_order: nextOrder,
      },
      "Ana sayfa kart sırası güncellendi."
    );
  }

  async function handleResetCardOrder() {
    if (!user || isDefaultCardOrder) return;
    await saveDashboardPrefs(
      {
        ...dashboardPrefs,
        card_order: DEFAULT_CARD_ORDER,
      },
      "Kart sıralaması varsayılana döndürüldü."
    );
  }

  const canManageInstitutionLogo =
    Boolean(user?.institution_id) && canManageUsersRole(user?.role);

  async function handleLogoFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !user) return;
    setErrorMessage("");
    setSuccessMessage("");
    setIsUploadingLogo(true);
    try {
      const res = await uploadInstitutionLogo(file);
      setUser({ ...user, institution_logo: res.institution_logo });
      setSuccessMessage(
        "Kurum logosu otomatik olarak boyutlandırıldı ve kaydedildi."
      );
      setStatusMessage("Kurum logosu güncellendi.", "success");
    } catch (error) {
      setErrorMessage(extractError(error, "Kurum logosu yüklenemedi."));
    } finally {
      setIsUploadingLogo(false);
      if (logoInputRef.current) {
        logoInputRef.current.value = "";
      }
    }
  }

  async function handleDeleteLogo() {
    if (!user) return;
    setErrorMessage("");
    setSuccessMessage("");
    setIsUploadingLogo(true);
    try {
      await deleteInstitutionLogo();
      setUser({ ...user, institution_logo: null });
      setSuccessMessage("Kurum logosu kaldırıldı.");
      setStatusMessage("Kurum logosu kaldırıldı.", "info");
    } catch (error) {
      setErrorMessage(extractError(error, "Kurum logosu kaldırılamadı."));
    } finally {
      setIsUploadingLogo(false);
    }
  }

  async function handleToggleReferencePermission() {
    if (!user) return;
    const nextValue = !user.institution_allow_public_reference;
    setErrorMessage("");
    setSuccessMessage("");
    setIsSavingReferencePermission(true);
    try {
      const res = await updateInstitutionReferencePermission(nextValue);
      setUser({
        ...user,
        institution_allow_public_reference: res.allow_public_reference,
      });
      const msg = res.allow_public_reference
        ? "Kurumunuz protokol360.com referans listesinde yayınlanmak üzere onaylandı."
        : "Kurumunuz protokol360.com referans listesinden kaldırıldı.";
      setSuccessMessage(msg);
      setStatusMessage(msg, "success");
    } catch (error) {
      const errMsg = extractError(error, "Referans izni güncellenemedi.");
      setErrorMessage(errMsg);
      setStatusMessage(errMsg, "error");
    } finally {
      setIsSavingReferencePermission(false);
    }
  }

  useEffect(() => {
    let active = true;
    async function load() {
      setIsLoading(true);
      try {
        const res = await getTwoFactorStatus();
        if (active) {
          setStatus(res);
        }
      } catch (error) {
        if (active) {
          setErrorMessage(extractError(error, "Güvenlik ayarları yüklenemedi."));
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  async function handleStartTotpSetup() {
    setErrorMessage("");
    setSuccessMessage("");
    setIsBusy(true);
    try {
      const res = await setupTotp();
      setSetupData(res);
      setTotpCode("");
    } catch (error) {
      setErrorMessage(extractError(error, "Authenticator kurulumu başlatılamadı."));
    } finally {
      setIsBusy(false);
    }
  }

  async function handleEnableTotp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");
    setIsBusy(true);
    try {
      await enableTotp(totpCode.trim());
      setStatus((prev) => (prev ? { ...prev, totp_enabled: true } : prev));
      setSetupData(null);
      setTotpCode("");
      setSuccessMessage("Authenticator (2FA) başarıyla etkinleştirildi.");
    } catch (error) {
      setErrorMessage(extractError(error, "Authenticator kodu doğrulanamadı."));
    } finally {
      setIsBusy(false);
    }
  }

  async function handleDisableTotp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");
    setIsBusy(true);
    try {
      const res = await disableTotp(disablePassword);
      setStatus((prev) =>
        prev
          ? {
              ...prev,
              totp_enabled: res.totp_enabled,
              email_otp_enabled: res.email_otp_enabled,
            }
          : prev
      );
      setDisablePassword("");
      setSuccessMessage(
        "Authenticator devre dışı bırakıldı. Girişler E-posta OTP ile devam edecektir."
      );
    } catch (error) {
      setErrorMessage(extractError(error, "Authenticator devre dışı bırakılamadı."));
    } finally {
      setIsBusy(false);
    }
  }

  async function handleToggleEmailOtp() {
    if (!status) return;
    setErrorMessage("");
    setSuccessMessage("");
    setIsBusy(true);
    try {
      const updated = await updateEmailOtpPreference(!status.email_otp_enabled);
      setStatus(updated);
      setSuccessMessage(
        updated.email_otp_enabled
          ? "E-posta OTP yedek doğrulaması etkinleştirildi."
          : "E-posta OTP kapatıldı; girişlerde yalnızca Authenticator kullanılacaktır."
      );
    } catch (error) {
      setErrorMessage(extractError(error, "E-posta OTP ayarı güncellenemedi."));
    } finally {
      setIsBusy(false);
    }
  }

  async function handleCopySecret() {
    if (!setupData?.secret) return;
    await navigator.clipboard.writeText(setupData.secret);
    setCopiedSecret(true);
    setTimeout(() => setCopiedSecret(false), 2000);
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm font-semibold text-[#16877F]">Sistem</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#10243A]">
          Ayarlar
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Hesap güvenliğinizi, şifrenizi ve iki aşamalı doğrulama (2FA) seçeneklerinizi yönetin.
        </p>
      </header>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {errorMessage}
        </div>
      )}

      {successMessage && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {successMessage}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-xl bg-teal-50 text-[#16877F]">
                <Palette className="size-5" aria-hidden="true" />
              </span>
              <div>
                <CardTitle className="text-base">Görünüm ve Tema</CardTitle>
                <CardDescription className="mt-1">
                  Çalışma alanınız için Açık, Koyu veya özel renk temalarından birini seçin.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {themes.map((item) => {
                const isSelected = theme === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTheme(item.id)}
                    aria-pressed={isSelected}
                    className={`flex flex-col items-start gap-2 rounded-xl border p-3 text-left transition-all ${
                      isSelected
                        ? "border-[#16877F] ring-2 ring-[#16877F]/25"
                        : "border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div
                      className="flex h-10 w-full items-center justify-between rounded-lg border border-slate-200/70 px-2.5"
                      style={{ backgroundColor: item.swatchBg }}
                    >
                      <span
                        className="h-4 w-8 rounded"
                        style={{ backgroundColor: item.swatchCard }}
                      />
                      <span
                        className="size-4 rounded-full"
                        style={{ backgroundColor: item.swatchAccent }}
                      />
                    </div>
                    <div className="flex w-full items-center justify-between gap-1">
                      <span className="text-sm font-semibold">{item.label}</span>
                      {isSelected && (
                        <Check
                          className="size-4 shrink-0 text-[#16877F]"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <p className="text-xs text-slate-500">{item.description}</p>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-xl bg-teal-50 text-[#16877F]">
                <LayoutGrid className="size-5" aria-hidden="true" />
              </span>
              <div>
                <CardTitle className="text-base">Ana Sayfa Modül Tercihleri</CardTitle>
                <CardDescription className="mt-1">
                  Ana sayfada görmek istemediğiniz kartları gizleyerek çalışma alanınızı sadeleştirin.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {(
              [
                {
                  key: "show_pin_bar",
                  label: "Sabitlenenler (Pin) Şeridi",
                  desc: "En üstte yer alan kalıcı sabitlenmiş not ve toplantı çubuğu",
                },
                {
                  key: "show_countdown",
                  label: "Sıradaki Toplantı Geri Sayımı",
                  desc: "Yaklaşan ilk toplantı/etkinlik için kalan süre şeridi",
                },
                {
                  key: "show_reminders",
                  label: "Bugünün Not ve Hatırlatmaları",
                  desc: "Ana sayfa üstündeki hızlı hatırlatma ve not şeridi",
                },
                {
                  key: "show_meetings",
                  label: "Toplantı & Etkinlik Kartı",
                  desc: "Bugün, Bu Hafta, Bu Ay toplantı ve etkinlik listesi",
                },
                {
                  key: "show_tasks",
                  label: "Görevler Kartı",
                  desc: "Bekleyen ve devam eden görevler listesi",
                },
                {
                  key: "show_notes_card",
                  label: "Notlar ve Hatırlatmalar Kartı",
                  desc: "Ana sayfadaki açık not ve hatırlatmalar kartı",
                },
                {
                  key: "show_visits",
                  label: "Ziyaret & Misafir Kartı",
                  desc: "Planlanan gelen misafir ve yapılan ziyaretler kartı",
                },
                {
                  key: "show_agenda",
                  label: "Ajanda Takvimi",
                  desc: "Sağ taraftaki aylık/haftalık/günlük ajanda takvimi",
                },
              ] as const
            ).map((item) => {
              const enabled = dashboardPrefs[item.key] !== false;
              return (
                <label
                  key={item.key}
                  className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-slate-200/80 bg-slate-50/50 px-3.5 py-2.5 transition-colors hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900">{item.label}</p>
                    <p className="text-xs text-slate-500">{item.desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={enabled}
                    disabled={isSavingDashboardPrefs}
                    onChange={() => void handleToggleDashboardPref(item.key)}
                    className="size-4 shrink-0 accent-[#16877F]"
                  />
                </label>
              );
            })}

            <div className="border-t border-slate-200/80 pt-4">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Kart Sıralaması (PC &amp; Mobil)
                  </p>
                  <p className="text-xs text-slate-500">
                    Yukarı/aşağı oklarıyla ana sayfa kartlarının sırasını belirleyin.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isSavingDashboardPrefs || isDefaultCardOrder}
                  onClick={() => void handleResetCardOrder()}
                  className="h-8 gap-1.5 text-xs"
                >
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  Varsayılan Sıra
                </Button>
              </div>

              <div className="space-y-2">
                {cardOrder.map((cardKey, idx) => {
                  const meta = CARD_ORDER_META[cardKey];
                  const isHidden = dashboardPrefs[meta.prefKey] === false;
                  return (
                    <div
                      key={cardKey}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/50 px-3.5 py-2"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-teal-50 text-xs font-bold text-[#16877F]">
                          {idx + 1}
                        </span>
                        <span className="truncate text-sm font-medium text-slate-900">
                          {meta.label}
                        </span>
                        {isHidden && (
                          <span className="shrink-0 rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                            Gizli
                          </span>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-sm"
                          disabled={isSavingDashboardPrefs || idx === 0}
                          onClick={() => void handleMoveCard(idx, -1)}
                          title="Yukarı taşı"
                          aria-label={`${meta.label} yukarı taşı`}
                          className="size-8"
                        >
                          <ArrowUp className="size-3.5" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-sm"
                          disabled={
                            isSavingDashboardPrefs || idx === cardOrder.length - 1
                          }
                          onClick={() => void handleMoveCard(idx, 1)}
                          title="Aşağı taşı"
                          aria-label={`${meta.label} aşağı taşı`}
                          className="size-8"
                        >
                          <ArrowDown className="size-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-xl bg-teal-50 text-[#16877F]">
                <Mail className="size-5" aria-hidden="true" />
              </span>
              <div className="flex-1">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-base">E-posta OTP Doğrulaması</CardTitle>
                  <span
                    className={
                      status?.email_otp_enabled
                        ? "rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-[#16877F]"
                        : "rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600"
                    }
                  >
                    {status?.email_otp_enabled ? "Aktif" : "Pasif"}
                  </span>
                </div>
                <CardDescription className="mt-1">
                  İlk kurulum ve standart girişlerde e-posta adresinize tek kullanımlık kod gönderilir.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {isLoading ? (
              <p className="text-sm text-slate-500">Yükleniyor...</p>
            ) : (
              <>
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700">
                  Kayıtlı E-posta:{" "}
                  <span className="font-semibold text-slate-900">
                    {status?.email || user?.email || "Tanımlı değil"}
                  </span>
                </div>
                {status?.totp_enabled ? (
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs text-slate-500">
                      Authenticator etkin olduğu için e-posta OTP&apos;yi yedek yöntem olarak açık tutabilir veya kapatabilirsiniz.
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => void handleToggleEmailOtp()}
                    >
                      {status.email_otp_enabled ? "Kapat" : "Etkinleştir"}
                    </Button>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    Authenticator etkinleştirilmeden E-posta OTP kapatılamaz.
                  </p>
                )}
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-xl bg-slate-100 text-[#10243A]">
                <Smartphone className="size-5" aria-hidden="true" />
              </span>
              <div className="flex-1">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-base">
                    Authenticator Uygulaması (İsteğe Bağlı)
                  </CardTitle>
                  <span
                    className={
                      status?.totp_enabled
                        ? "rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700"
                        : "rounded-full border border-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-600"
                    }
                  >
                    {status?.totp_enabled ? "Etkin" : "Kurulu Değil"}
                  </span>
                </div>
                <CardDescription className="mt-1">
                  Google Authenticator veya Microsoft Authenticator ile çevrimdışı 6 haneli kod üretin.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {isLoading ? (
              <p className="text-sm text-slate-500">Yükleniyor...</p>
            ) : status?.totp_enabled ? (
              <form onSubmit={handleDisableTotp} className="space-y-3">
                <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                  <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
                  <span>Hesabınız Authenticator (TOTP) ile korunuyor.</span>
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="disable-totp-password"
                    className="text-xs font-medium text-slate-700"
                  >
                    Devre dışı bırakmak için mevcut şifrenizi girin
                  </label>
                  <div className="flex gap-2">
                    <Input
                      id="disable-totp-password"
                      type="password"
                      required
                      value={disablePassword}
                      onChange={(e) => setDisablePassword(e.target.value)}
                      placeholder="Mevcut şifre"
                    />
                    <Button
                      type="submit"
                      variant="outline"
                      disabled={isBusy || !disablePassword}
                    >
                      Devre Dışı Bırak
                    </Button>
                  </div>
                </div>
              </form>
            ) : setupData ? (
              <form onSubmit={handleEnableTotp} className="space-y-4">
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm">
                  <p className="font-medium text-slate-800">
                    1. Authenticator uygulamanızla karekodu okutun veya kurulum anahtarını girin:
                  </p>
                  {(() => {
                    const qr = generateQrSvgPath(setupData.otpauth_url);
                    return (
                      <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
                        <div className="shrink-0 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xs">
                          <svg
                            aria-label="Authenticator 2FA Karekodu"
                            className="size-36 text-slate-900"
                            role="img"
                            viewBox={`-4 -4 ${qr.size + 8} ${qr.size + 8}`}
                            xmlns="http://www.w3.org/2000/svg"
                          >
                            <rect
                              fill="#ffffff"
                              height={qr.size + 8}
                              width={qr.size + 8}
                              x={-4}
                              y={-4}
                            />
                            <path d={qr.path} fill="currentColor" />
                          </svg>
                        </div>
                        <div className="w-full min-w-0 flex-1 space-y-2">
                          <p className="text-xs font-medium text-slate-600">
                            Manuel kurulum anahtarı:
                          </p>
                          <div className="flex items-center gap-2">
                            <code className="flex-1 break-all rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900">
                              {setupData.secret}
                            </code>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => void handleCopySecret()}
                            >
                              {copiedSecret ? (
                                <Check className="size-4 text-emerald-600" />
                              ) : (
                                <Copy className="size-4" />
                              )}
                            </Button>
                          </div>
                          <p className="text-xs text-slate-500">
                            Mobil cihazda doğrudan açmak için:{" "}
                            <a
                              href={setupData.otpauth_url}
                              className="font-medium text-[#16877F] underline"
                            >
                              Authenticator Uygulamasında Aç
                            </a>
                          </p>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="verify-totp-code"
                    className="text-sm font-medium text-slate-700"
                  >
                    2. Uygulamadaki 6 haneli doğrulama kodunu girin
                  </label>
                  <div className="flex gap-2">
                    <Input
                      id="verify-totp-code"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      placeholder="000000"
                      value={totpCode}
                      onChange={(e) =>
                        setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                      }
                    />
                    <Button
                      type="submit"
                      disabled={isBusy || totpCode.length !== 6}
                    >
                      Etkinleştir
                    </Button>
                  </div>
                </div>
              </form>
            ) : (
              <Button
                type="button"
                disabled={isBusy}
                onClick={() => void handleStartTotpSetup()}
              >
                Authenticator Kur
              </Button>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-xl bg-slate-100 text-[#10243A]">
                <KeyRound className="size-5" aria-hidden="true" />
              </span>
              <div>
                <CardTitle className="text-base">Şifre Yönetimi</CardTitle>
                <CardDescription>
                  Hesap şifrenizi dilediğiniz zaman güncelleyebilirsiniz.
                </CardDescription>
              </div>
            </div>
            <Button asChild variant="outline">
              <Link href="/change-password">Şifreyi Değiştir</Link>
            </Button>
          </div>
        </CardHeader>
      </Card>

      {canManageInstitutionLogo && (
        <Card>
          <CardHeader>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <span className="flex size-12 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 text-[#16877F]">
                  {user?.institution_logo ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={user.institution_logo}
                      alt={user.institution_name ?? "Kurum Logosu"}
                      className="max-h-11 max-w-11 object-contain"
                    />
                  ) : (
                    <Building2 className="size-5" aria-hidden="true" />
                  )}
                </span>
                <div>
                  <CardTitle className="text-base">Kurum Logosu</CardTitle>
                  <CardDescription>
                    {user?.institution_name} için sol menüde ve rapor çıktılarında
                    görünecek logo (otomatik olarak en fazla 256×256 px boyutuna
                    ölçeklenir).
                  </CardDescription>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleLogoFileChange(e)}
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={isUploadingLogo}
                  onClick={() => logoInputRef.current?.click()}
                  className="gap-1.5"
                >
                  <ImagePlus className="size-4" aria-hidden="true" />
                  {isUploadingLogo
                    ? "Yükleniyor..."
                    : user?.institution_logo
                      ? "Logoyu Değiştir"
                      : "Logo Yükle"}
                </Button>
                {user?.institution_logo && (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={isUploadingLogo}
                    onClick={() => void handleDeleteLogo()}
                    className="gap-1 text-red-600 hover:text-red-700"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                    Kaldır
                  </Button>
                )}
              </div>
            </div>
          </CardHeader>
        </Card>
      )}

      {canManageInstitutionLogo && (
        <Card>
          <CardHeader>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <span className="flex size-12 items-center justify-center rounded-xl border border-slate-200 bg-teal-50/70 text-[#16877F]">
                  <Globe className="size-5" aria-hidden="true" />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="text-base">
                      protokol360.com Referans İzni
                    </CardTitle>
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        user?.institution_allow_public_reference
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {user?.institution_allow_public_reference
                        ? "Sitede Yayınlanıyor"
                        : "Yayınlanmıyor"}
                    </span>
                  </div>
                  <CardDescription className="mt-1">
                    Onay vermeniz halinde kurum adınız ({user?.institution_name})
                    protokol360.com ana sayfasındaki “Referans Kurumlarımız”
                    bölümünde yayınlanır.
                  </CardDescription>
                </div>
              </div>

              <label className="flex shrink-0 cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100/70">
                <input
                  type="checkbox"
                  checked={Boolean(user?.institution_allow_public_reference)}
                  disabled={isSavingReferencePermission}
                  onChange={() => void handleToggleReferencePermission()}
                  className="size-4 shrink-0 accent-[#16877F]"
                />
                <span>
                  {isSavingReferencePermission
                    ? "Kaydediliyor..."
                    : "Referans olarak yayınla"}
                </span>
              </label>
            </div>
          </CardHeader>
        </Card>
      )}

      <RoleGuideSection currentRole={user?.role} />
    </div>
  );
}
