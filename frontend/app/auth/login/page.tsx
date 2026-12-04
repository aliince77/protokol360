"use client";

import Image from "next/image";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";
import { login } from "@/services/auth";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setIsSubmitting(true);

    try {
      const data = await login(username, password);
      window.localStorage.setItem("access", data.access);
      window.localStorage.setItem("refresh", data.refresh);
      router.replace("/dashboard");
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
            <h2 className="text-3xl font-bold text-[#10243A]">Giris Yap</h2>
            <p className="mt-2 text-sm text-[#526273]">
              Kurumsal hesabinizla oturum acin.
            </p>

            <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
              <label className="block">
                <span className="mb-2 block text-sm font-semibold text-[#10243A]">
                  Kullanıcı Adı
                </span>
                <input
                  type="text"
                  name="username"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  placeholder="Kullanıcı adınızı girin"
                  className="h-12 w-full rounded-xl border border-[#C9D3DF] bg-white px-4 text-[#10243A] outline-none transition focus:border-[#27A99A] focus:ring-4 focus:ring-[#27A99A]/10"
                />
              </label>

              <label className="block">
                <span className="mb-2 block text-sm font-semibold text-[#10243A]">
                  Sifre
                </span>
                <input
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Sifrenizi girin"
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
          </div>
        </section>
      </div>
    </main>
  );
}