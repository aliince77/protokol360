"use client";

import Image from "next/image";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";
import { setAuthTokens } from "@/lib/auth";
import {
  isTwoFactorChallenge,
  login,
  resendEmailOtp,
  verifyTwoFactor,
  type AuthTokens,
  type TwoFactorChallenge,
} from "@/services/auth";
import { getCurrentUser } from "@/services/users";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [challenge, setChallenge] = useState<TwoFactorChallenge | null>(null);
  const [otpCode, setOtpCode] = useState("");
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
              {challenge ? "İki Aşamalı Doğrulama" : "Giriş Yap"}
            </h2>
            <p className="mt-2 text-sm text-[#526273]">
              {challenge
                ? challenge.method === "totp"
                  ? "Authenticator uygulamanızdaki 6 haneli kodu girin."
                  : `${challenge.masked_email || "E-posta"} adresine gönderilen 6 haneli kodu girin.`
                : "Kurumsal hesabınızla oturum açın."}
            </p>

            {challenge ? (
              <form className="mt-8 space-y-5" onSubmit={handleVerifyOtp}>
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

                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-[#10243A]">
                    Şifre
                  </span>
                  <input
                    type="password"
                    name="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Şifrenizi girin"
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
                  {isSubmitting ? "Giriş yapılıyor..." : "Giriş Yap"}
                </button>
              </form>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}