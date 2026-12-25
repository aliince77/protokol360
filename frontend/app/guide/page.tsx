import Link from "next/link";
import { ArrowLeft, LockKeyhole } from "lucide-react";
import { LandingLogoLink } from "@/components/landing/landing-logo-link";
import { GuideViewer } from "@/components/guide/guide-viewer";

export const metadata = {
  title: "Kullanım Kılavuzu & Tanıtım Rehberi | Protokol360",
  description:
    "Protokol360 Kurumsal Yönetim ve Protokol Platformu modülleri, rol bazlı yetkiler, mobil uygulama ve kullanım adımları.",
};

export default function PublicGuidePage() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur print:hidden">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <LandingLogoLink />

          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 sm:text-sm"
            >
              <ArrowLeft className="h-4 w-4" />
              Ana Sayfa
            </Link>
            <Link
              href="/auth/login"
              className="inline-flex items-center gap-2 rounded-lg bg-[#10243A] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#173352] sm:text-sm"
            >
              <LockKeyhole className="h-4 w-4" />
              Giriş Yap
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <GuideViewer subtitle="Protokol360 tüm modülleri, kurumsal iş akışları ve kullanıcı rehberi" />
      </main>

      <footer className="border-t border-slate-200 bg-white py-8 text-center text-xs text-slate-500 print:hidden">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 sm:flex-row sm:px-6">
          <p>
            © {new Date().getFullYear()} Protokol360 • Sistemia Yazılım
            Teknolojileri
          </p>
          <div className="flex items-center gap-4">
            <Link href="/" className="hover:text-slate-800 hover:underline">
              Tanıtım Sayfası
            </Link>
            <a
              href="mailto:destek@sistemia.com.tr"
              className="text-[#16877F] hover:underline"
            >
              destek@sistemia.com.tr
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
