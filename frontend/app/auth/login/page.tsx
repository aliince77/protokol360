"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Eye, EyeOff, Mail, Smartphone } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";
import { setAuthTokens } from "@/lib/auth";
import {
  confirmPasswordReset,
  isTwoFactorChallenge,
  login,
  requestPasswordReset,
  resendEmailOtp,
  verifyTwoFactor,
  type AuthTokens,
  type TwoFactorChallenge,
} from "@/services/auth";
import { PwaInstallGuideDialog } from "@/components/layout/pwa-install-guide-dialog";
import { getCurrentUser } from "@/services/users";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [isInstallGuideOpen, setIsInstallGuideOpen] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [challenge, setChallenge] = useState<TwoFactorChallenge | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [resetStep, setResetStep] = useState<"request" | "confirm" | null>(null);
  const [resetEmail, setResetEmail] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [infoMessage, setInfoMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);

  async function completeLogin(tokens: AuthTokens) {
    setAuthTokens(tokens.access, tokens.refresh);
    try {
      const me = await getCurrentUser();
      if (me.must_change_password) {
        router.replace("/change-password");
        return;
      }
    } catch {
      // Fallback to dashboard; CurrentUserProvider also checks must_change_password.
    }
    router.replace("/dashboard");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setInfoMessage("");
    setIsSubmitting(true);

    try {
      const data = await login(username, password);
      if (isTwoFactorChallenge(data)) {
        setChallenge(data);
        setOtpCode("");
        if (data.method === "email" && data.masked_email) {
          setInfoMessage(
            `${data.masked_email} adresine 6 haneli doğrulama kodu gönderildi.`
          );
        }
        return;
      }
      await completeLogin(data);
    } catch (error: unknown) {
      if (axios.isAxiosError<{ detail?: string; non_field_errors?: string[] }>(error)) {
        const responseMessage =
          error.response?.data?.detail ??
          error.response?.data?.non_field_errors?.[0];
        setErrorMessage(responseMessage ?? "Giriş başarısız. Bilgilerinizi kontrol edip tekrar deneyin.");
      } else {
        setErrorMessage("Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleVerifyOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!challenge) return;
    setErrorMessage("");
    setInfoMessage("");
    setIsSubmitting(true);

    try {
      const tokens = await verifyTwoFactor(
        challenge.challenge_token,
        otpCode.trim(),
        challenge.method
      );
      await completeLogin(tokens);
    } catch (error: unknown) {
      if (axios.isAxiosError<{ detail?: string; code?: string }>(error)) {
        setErrorMessage(
          error.response?.data?.code ??
            error.response?.data?.detail ??
            "Doğrulama kodu geçersiz veya süresi dolmuş."
        );
      } else {
        setErrorMessage("Doğrulama sırasında bir hata oluştu.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleSendEmailFallback() {
    if (!challenge) return;
    setErrorMessage("");
    setInfoMessage("");
    setIsResending(true);

    try {
      const res = await resendEmailOtp(challenge.challenge_token);
      setChallenge((prev) =>
        prev
          ? {
              ...prev,
              method: "email",
              masked_email: res.masked_email || prev.masked_email,
            }
          : null
      );
      setOtpCode("");
      setInfoMessage(
        `${res.masked_email || challenge.masked_email} adresine yeni doğrulama kodu gönderildi.`
      );
    } catch (error: unknown) {
      if (axios.isAxiosError<{ detail?: string }>(error)) {
        setErrorMessage(
          error.response?.data?.detail ?? "E-posta kodu gönderilemedi."
        );
      } else {
        setErrorMessage("E-posta kodu gönderilemedi.");
      }
    } finally {
      setIsResending(false);
    }
  }

  function exitResetFlow(successMsg = "") {
    setResetStep(null);
    setResetCode("");
    setNewPassword("");
    setConfirmNewPassword("");
    setShowNewPassword(false);
    setErrorMessage("");
    setInfoMessage(successMsg);
  }

  async function handleRequestPasswordReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = resetEmail.trim();
    if (!email) return;
    setErrorMessage("");
    setInfoMessage("");
    setIsSubmitting(true);

    try {
      const res = await requestPasswordReset(email);
      setResetStep("confirm");
      setResetCode("");
      setInfoMessage(res.detail);
    } catch (error: unknown) {
      if (axios.isAxiosError<{ email?: string[]; detail?: string }>(error)) {
        const msg =
          error.response?.data?.email?.[0] ??
          error.response?.data?.detail ??
          "Şifre sıfırlama kodu gönderilemedi.";
        setErrorMessage(msg);
      } else {
        setErrorMessage("Şifre sıfırlama kodu gönderilemedi.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleConfirmPasswordReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setInfoMessage("");

    if (newPassword !== confirmNewPassword) {
      setErrorMessage("Yeni şifreler eşleşmiyor.");
      return;
    }

    setIsSubmitting(true);
    try {
      await confirmPasswordReset(resetEmail.trim(), resetCode.trim(), newPassword);
      setUsername(resetEmail.trim());
      setPassword("");
      exitResetFlow("Şifreniz başarıyla güncellendi. Yeni şifrenizle giriş yapabilirsiniz.");
    } catch (error: unknown) {
      if (
        axios.isAxiosError<{
          code?: string[] | string;
          new_password?: string[] | string;
          email?: string[] | string;
          detail?: string;
        }>(error)
      ) {
        const data = error.response?.data;
        const firstFieldMsg = [data?.code, data?.new_password, data?.email]
          .flatMap((v) => (Array.isArray(v) ? v : v ? [v] : []))
          .find((v): v is string => typeof v === "string");
        setErrorMessage(
          firstFieldMsg ?? data?.detail ?? "Şifre sıfırlanamadı. Bilgileri kontrol edin."
        );
      } else {
        setErrorMessage("Şifre sıfırlama sırasında bir hata oluştu.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#F7F9FC] px-6 py-10 sm:px-10">
      <div className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-6xl items-center justify-center">
        <section className="grid w-full overflow-hidden rounded-3xl border border-[#E1E7EF] bg-white shadow-[0_24px_70px_rgba(24,36,58,0.12)] lg:grid-cols-[1.15fr_0.85fr]">
          <div className="hidden min-h-[560px] flex-col justify-between bg-[#18243A] p-12 text-white lg:flex">
            <div className="w-fit rounded-2xl bg-[#F7F9FC] p-4 shadow-lg">
              <Image
                src="/logo/protokol360-logo.svg"
                alt="Protokol360"
                width={440}
                height={105}
                priority
              />
            </div>
            <div className="max-w-md">
              <p className="mb-4 text-sm font-semibold uppercase tracking-[0.22em] text-[#27A99A]">
                Kurumsal Yönetim Platformu
              </p>
              <h1 className="text-4xl font-bold leading-tight">
                Kurumun tüm akışı, tek merkezde.
              </h1>
            </div>
          </div>

          <div className="flex min-h-[560px] flex-col justify-center px-6 py-10 sm:px-12">
            <div className="mb-7">
              <Link
                href="/"
                className="group inline-flex items-center gap-2.5 rounded-full border border-slate-200/90 bg-slate-50/80 py-1.5 pr-3.5 pl-2 text-xs font-semibold text-[#10243A] shadow-xs transition-all hover:border-[#16877F]/50 hover:bg-teal-50/50 hover:shadow-sm"
              >
                <span className="inline-flex size-7 items-center justify-center rounded-full bg-white shadow-xs ring-1 ring-slate-200/70">
                  <Image
                    src="/logo/protokol360-mark.svg"
                    alt="Protokol360"
                    width={18}
                    height={18}
                  />
                </span>
                <span>
                  Protokol<span className="text-[#16877F]">360</span>
                </span>
                <span className="h-3.5 w-px bg-slate-200" aria-hidden="true" />
                <span className="inline-flex items-center gap-1 text-slate-500 transition-colors group-hover:text-[#16877F]">
                  <ArrowLeft className="size-3.5 transition-transform group-hover:-translate-x-0.5" aria-hidden="true" />
                  Ana Sayfa
                </span>
              </Link>
            </div>
            <div className="mb-10 w-fit rounded-2xl bg-[#F7F9FC] p-3 lg:hidden">
              <Image
                src="/logo/protokol360-logo.svg"
                alt="Protokol360"
                width={270}
                height={64}
                priority
              />
            </div>
            <h2 className="text-3xl font-bold text-[#10243A]">
              {challenge
                ? challenge.method === "totp"
                  ? "Authenticator Doğrulaması"
                  : "E-posta Doğrulaması"
                : resetStep
                  ? "Şifre Sıfırlama"
                  : "Giriş Yap"}
            </h2>
            <p className="mt-2 text-sm text-[#526273]">
              {challenge
                ? challenge.method === "totp"
                  ? "Telefonunuzdaki Authenticator uygulamasından 6 haneli kodu girin."
                  : `${challenge.masked_email || "E-posta"} adresine gönderilen 6 haneli kodu girin.`
                : resetStep === "request"
                  ? "Kayıtlı e-posta adresinizi girin, size 6 haneli sıfırlama kodu gönderelim."
                  : resetStep === "confirm"
                    ? "E-posta adresinize gelen kodu ve yeni şifrenizi girin."
                    : "Kurumsal hesabınızla oturum açın."}
            </p>

            {challenge ? (
              <form className="mt-6 space-y-5" onSubmit={handleVerifyOtp}>
                <div
                  className={`flex items-start gap-3 rounded-xl border p-3.5 text-sm ${
                    challenge.method === "totp"
                      ? "border-[#27A99A]/30 bg-[#27A99A]/8 text-[#10243A]"
                      : "border-slate-200 bg-slate-50 text-slate-700"
                  }`}
                >
                  {challenge.method === "totp" ? (
                    <Smartphone
                      className="mt-0.5 size-5 shrink-0 text-[#16877F]"
                      aria-hidden="true"
                    />
                  ) : (
                    <Mail
                      className="mt-0.5 size-5 shrink-0 text-[#18243A]"
                      aria-hidden="true"
                    />
                  )}
                  <div className="space-y-0.5">
                    <p className="font-semibold">
                      {challenge.method === "totp"
                        ? "Authenticator Uygulaması (TOTP)"
                        : "E-posta Doğrulama Kodu"}
                    </p>
                    <p className="text-xs text-[#526273]">
                      {challenge.method === "totp"
                        ? "Google Authenticator veya Microsoft Authenticator uygulamanızdaki anlık 6 haneli kodu girin. E-posta gönderilmedi."
                        : `${challenge.masked_email || "Kayıtlı e-posta"} adresinize tek kullanımlık kod gönderildi.`}
                    </p>
                  </div>
                </div>

                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-[#10243A]">
                    {challenge.method === "totp"
                      ? "Authenticator Kodu"
                      : "E-posta Doğrulama Kodu"}
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    required
                    value={otpCode}
                    onChange={(event) =>
                      setOtpCode(event.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    placeholder="6 haneli kod"
                    className="h-12 w-full rounded-xl border border-[#C9D3DF] bg-white px-4 text-center text-lg font-semibold tracking-[0.35em] text-[#10243A] outline-none transition focus:border-[#27A99A] focus:ring-4 focus:ring-[#27A99A]/10"
                  />
                </label>

                {infoMessage && (
                  <p className="text-sm text-[#16877F]">{infoMessage}</p>
                )}

                {errorMessage && (
                  <p role="alert" className="text-sm text-red-700">
                    {errorMessage}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting || otpCode.length !== 6}
                  className="h-12 w-full rounded-xl bg-[#18243A] font-semibold text-white transition hover:bg-[#10243A] focus:outline-none focus:ring-4 focus:ring-[#27A99A]/30 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSubmitting ? "Doğrulanıyor..." : "Doğrula ve Giriş Yap"}
                </button>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-sm">
                  {challenge.available_methods.includes("email") && (
                    <button
                      type="button"
                      disabled={isResending}
                      onClick={() => void handleSendEmailFallback()}
                      className="font-medium text-[#16877F] hover:underline disabled:opacity-50"
                    >
                      {isResending
                        ? "Gönderiliyor..."
                        : challenge.method === "email"
                          ? "Kodu Tekrar Gönder"
                          : "E-posta ile kod al"}
                    </button>
                  )}
                  {challenge.method === "email" &&
                    challenge.available_methods.includes("totp") && (
                      <button
                        type="button"
                        onClick={() => {
                          setChallenge({ ...challenge, method: "totp" });
                          setOtpCode("");
                          setErrorMessage("");
                          setInfoMessage("");
                        }}
                        className="font-medium text-[#16877F] hover:underline"
                      >
                        Authenticator kodu kullan
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() => {
                      setChallenge(null);
                      setOtpCode("");
                      setErrorMessage("");
                      setInfoMessage("");
                    }}
                    className="ml-auto text-slate-500 hover:text-slate-800"
                  >
                    Geri dön
                  </button>
                </div>
              </form>
            ) : resetStep === "request" ? (
              <form className="mt-8 space-y-5" onSubmit={handleRequestPasswordReset}>
                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-[#10243A]">
                    Kayıtlı E-posta Adresi
                  </span>
                  <input
                    type="email"
                    name="resetEmail"
                    autoComplete="email"
                    required
                    value={resetEmail}
                    onChange={(event) => setResetEmail(event.target.value)}
                    placeholder="ornek@kurum.gov.tr"
                    className="h-12 w-full rounded-xl border border-[#C9D3DF] bg-white px-4 text-[#10243A] outline-none transition focus:border-[#27A99A] focus:ring-4 focus:ring-[#27A99A]/10"
                  />
                </label>

                {errorMessage && (
                  <p role="alert" className="text-sm text-red-700">
                    {errorMessage}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="h-12 w-full rounded-xl bg-[#18243A] font-semibold text-white transition hover:bg-[#10243A] focus:outline-none focus:ring-4 focus:ring-[#27A99A]/30 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSubmitting ? "Gönderiliyor..." : "Sıfırlama Kodu Gönder"}
                </button>

                <div className="text-right text-sm">
                  <button
                    type="button"
                    onClick={() => exitResetFlow()}
                    className="text-slate-500 hover:text-slate-800"
                  >
                    Giriş ekranına dön
                  </button>
                </div>
              </form>
            ) : resetStep === "confirm" ? (
              <form className="mt-8 space-y-4" onSubmit={handleConfirmPasswordReset}>
                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-[#10243A]">
                    Doğrulama Kodu
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    required
                    value={resetCode}
                    onChange={(event) =>
                      setResetCode(event.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    placeholder="6 haneli kod"
                    className="h-12 w-full rounded-xl border border-[#C9D3DF] bg-white px-4 text-center text-lg font-semibold tracking-[0.35em] text-[#10243A] outline-none transition focus:border-[#27A99A] focus:ring-4 focus:ring-[#27A99A]/10"
                  />
                </label>

                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-[#10243A]">
                    Yeni Şifre
                  </span>
                  <div className="relative">
                    <input
                      type={showNewPassword ? "text" : "password"}
                      autoComplete="new-password"
                      required
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                      placeholder="Yeni şifrenizi girin"
                      className="h-12 w-full rounded-xl border border-[#C9D3DF] bg-white pr-12 pl-4 text-[#10243A] outline-none transition focus:border-[#27A99A] focus:ring-4 focus:ring-[#27A99A]/10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      aria-label={showNewPassword ? "Şifreyi gizle" : "Şifreyi göster"}
                      aria-pressed={showNewPassword}
                      className="absolute inset-y-0 right-0 flex items-center px-3.5 text-[#526273] transition hover:text-[#10243A] focus:outline-none"
                    >
                      {showNewPassword ? (
                        <EyeOff className="size-5" aria-hidden="true" />
                      ) : (
                        <Eye className="size-5" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </label>

                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-[#10243A]">
                    Yeni Şifre (Tekrar)
                  </span>
                  <input
                    type={showNewPassword ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    value={confirmNewPassword}
                    onChange={(event) => setConfirmNewPassword(event.target.value)}
                    placeholder="Yeni şifrenizi tekrar girin"
                    className="h-12 w-full rounded-xl border border-[#C9D3DF] bg-white px-4 text-[#10243A] outline-none transition focus:border-[#27A99A] focus:ring-4 focus:ring-[#27A99A]/10"
                  />
                </label>

                {infoMessage && (
                  <p className="text-sm text-[#16877F]">{infoMessage}</p>
                )}

                {errorMessage && (
                  <p role="alert" className="text-sm text-red-700">
                    {errorMessage}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting || resetCode.length !== 6}
                  className="h-12 w-full rounded-xl bg-[#18243A] font-semibold text-white transition hover:bg-[#10243A] focus:outline-none focus:ring-4 focus:ring-[#27A99A]/30 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSubmitting ? "Güncelleniyor..." : "Şifreyi Güncelle"}
                </button>

                <div className="flex items-center justify-between pt-1 text-sm">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setResetStep("request")}
                    className="font-medium text-[#16877F] hover:underline disabled:opacity-50"
                  >
                    Kodu tekrar gönder
                  </button>
                  <button
                    type="button"
                    onClick={() => exitResetFlow()}
                    className="text-slate-500 hover:text-slate-800"
                  >
                    Giriş ekranına dön
                  </button>
                </div>
              </form>
            ) : (
              <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-[#10243A]">
                    E-posta / Kullanıcı Adı
                  </span>
                  <input
                    type="text"
                    name="username"
                    autoComplete="username"
                    required
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    placeholder="E-posta adresinizi girin"
                    className="h-12 w-full rounded-xl border border-[#C9D3DF] bg-white px-4 text-[#10243A] outline-none transition focus:border-[#27A99A] focus:ring-4 focus:ring-[#27A99A]/10"
                  />
                </label>

                <div className="block">
                  <div className="mb-2 flex items-center justify-between">
                    <label
                      htmlFor="login-password"
                      className="text-sm font-semibold text-[#10243A]"
                    >
                      Şifre
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setResetEmail(username.includes("@") ? username.trim() : "");
                        setResetStep("request");
                        setErrorMessage("");
                        setInfoMessage("");
                      }}
                      className="text-xs font-medium text-[#16877F] hover:underline"
                    >
                      Şifremi unuttum
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPassword ? "text" : "password"}
                      name="password"
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="Şifrenizi girin"
                      className="h-12 w-full rounded-xl border border-[#C9D3DF] bg-white pr-12 pl-4 text-[#10243A] outline-none transition focus:border-[#27A99A] focus:ring-4 focus:ring-[#27A99A]/10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "Şifreyi gizle" : "Şifreyi göster"}
                      aria-pressed={showPassword}
                      className="absolute inset-y-0 right-0 flex items-center px-3.5 text-[#526273] transition hover:text-[#10243A] focus:outline-none"
                    >
                      {showPassword ? (
                        <EyeOff className="size-5" aria-hidden="true" />
                      ) : (
                        <Eye className="size-5" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {infoMessage && (
                  <p className="text-sm text-[#16877F]">{infoMessage}</p>
                )}

                {errorMessage && (
                  <p role="alert" className="text-sm text-red-700">
                    {errorMessage}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="h-12 w-full rounded-xl bg-[#18243A] font-semibold text-white transition hover:bg-[#10243A] focus:outline-none focus:ring-4 focus:ring-[#27A99A]/30 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSubmitting ? "Giriş yapılıyor..." : "Giriş Yap"}
                </button>
              </form>
            )}
            <div className="mt-6 border-t border-slate-100 pt-4 text-center">
              <button
                type="button"
                onClick={() => setIsInstallGuideOpen(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#16877F] hover:underline"
              >
                <Smartphone className="size-3.5" aria-hidden="true" />
                Telefon Ana Ekranına Nasıl Eklenir?
              </button>
            </div>
          </div>
        </section>
      </div>
      <PwaInstallGuideDialog
        open={isInstallGuideOpen}
        onOpenChange={setIsInstallGuideOpen}
      />
    </main>
  );
}