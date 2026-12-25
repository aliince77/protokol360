import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Building2,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  LockKeyhole,
  MessageCircle,
  PhoneCall,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { LandingLogoLink } from "@/components/landing/landing-logo-link";
import { PublicShowcaseSection } from "@/components/landing/public-showcase-section";
import { RegistrationDropdownButton } from "@/components/landing/registration-dropdown-button";
import { RegistrationRequestForm } from "@/components/landing/registration-request-form";

const FEATURES = [
  {
    icon: ClipboardList,
    title: "Görev & İlerleme Takibi",
    description:
      "Atanan görevlerin kabul tarihini, % ilerleme oranını ve ekip içi durum güncellemelerini anlık takip edin.",
  },
  {
    icon: MessageCircle,
    title: "Kurum İçi Mesajlaşma",
    description:
      "Özel kalem, makam şoförü, koruma ve tüm personel arasında birebir sohbet, acil işareti ve toplu duyurular.",
  },
  {
    icon: CalendarDays,
    title: "Toplantı & Ajanda Yönetimi",
    description:
      "Makam randevuları, toplantılar, etkinlikler ve yaklaşan program bildirimlerini tek takvimde yönetin.",
  },
  {
    icon: PhoneCall,
    title: "Çağrı & Kurum Rehberi",
    description:
      "Gelen/giden aramaları, geri dönüş hatırlatmalarını ve kurum protokol rehberini düzenli tutun.",
  },
  {
    icon: BarChart3,
    title: "Raporlama & Denetim İzi",
    description:
      "Excel, CSV ve yazdırılabilir raporlarla kurumsal performansı ve işlem geçmişini kolayca dışa aktarın.",
  },
  {
    icon: Smartphone,
    title: "Mobil PWA & 5 Tema",
    description:
      "Telefon ana ekranına uygulama olarak ekleyin, Açık, Koyu ve özel renk temalarıyla her cihazdan kullanın.",
  },
] as const;

export default function LandingPage() {
  return (
    <div id="top" className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <LandingLogoLink />

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <a href="#ozellikler" className="hover:text-[#10243A]">
              Özellikler
            </a>
            <a href="#kimler-icin" className="hover:text-[#10243A]">
              Kimler İçin?
            </a>
            <a href="#basvuru" className="hover:text-[#10243A]">
              Üyelik Başvurusu
            </a>
            <Link href="/guide" className="hover:text-[#10243A]">
              Kullanım Kılavuzu
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/auth/login"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              <LockKeyhole className="size-3.5 text-[#16877F]" />
              Giriş Yap
            </Link>
            <RegistrationDropdownButton
              label="Başvuru Yap / Kayıt Ol"
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#10243A] px-3.5 text-xs font-semibold text-white hover:bg-[#183352] sm:text-sm"
            />
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative z-20 border-b border-slate-200 bg-gradient-to-br from-[#10243A] via-[#152f4d] to-[#114247] text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:py-22">
          <div className="space-y-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-teal-400/30 bg-teal-500/15 px-3.5 py-1 text-xs font-semibold text-teal-200">
              <ShieldCheck className="size-3.5" />
              Kurumsal Protokol, Görev ve İletişim Platformu
            </span>
            <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-5xl">
              Makam, Kurum ve Ekip Yönetiminde{" "}
              <span className="text-teal-300">Tek Merkez</span>
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-slate-200">
              Kaymakamlıklar, belediyeler, kamu kurumları, şirketler ve yöneticiler
              için görev takibi, toplantı ajandası, çağrı yönetimi ve kurum içi
              mesajlaşma tek güvenli platformda.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/auth/login"
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#27A99A] px-6 text-sm font-semibold text-white shadow-sm hover:bg-[#1f9385]"
              >
                Sisteme Giriş Yap
                <ArrowRight className="size-4" />
              </Link>
              <RegistrationDropdownButton
                label="Kurumsal / Bireysel Üyelik Başvurusu"
                align="left"
                className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-6 text-sm font-semibold text-white hover:bg-white/15"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-white/15 bg-white/10 p-6 backdrop-blur-sm">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-teal-200">
              Neden Protokol360?
            </h2>
            <ul className="mt-4 space-y-3 text-sm text-slate-100">
              {[
                "Her kurum yalnızca kendi verisini görür — tam veri izolasyonu",
                "İki adımlı doğrulama (E-posta OTP & Authenticator 2FA)",
                "Görev kabul saat/tarih kaydı ve anlık % ilerleme bildirimleri",
                "Kurum içi özel mesajlaşma, acil uyarı ve toplu duyurular",
                "Telefon ana ekranına eklenebilen mobil uyumlu PWA yapısı",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-teal-300" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="ozellikler" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-2xl font-bold text-[#10243A] sm:text-3xl">
            Tüm Kurumsal Süreçler İçin Tasarlandı
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Günlük makam ve ekip koordinasyonunu hızlandıran modüllerle işlerinizi
            kesintisiz yönetin.
          </p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition-shadow hover:shadow-md"
              >
                <span className="inline-flex size-11 items-center justify-center rounded-xl bg-teal-50 text-[#16877F]">
                  <Icon className="size-5" />
                </span>
                <h3 className="mt-4 text-base font-semibold text-slate-900">
                  {feat.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {feat.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Who is it for */}
      <section
        id="kimler-icin"
        className="border-y border-slate-200 bg-white py-14"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid gap-6 md:grid-cols-3">
            {[
              {
                title: "Kamu Kurumları & Kaymakamlıklar",
                desc: "Özel kalem, yazı işleri, makam şoförü ve tüm birimler arasında düzenli görev ve ajanda akışı.",
              },
              {
                title: "Belediyeler, Vakıflar & Kuruluşlar",
                desc: "Toplantı, resmi not, rehber ve kurum içi duyuruları tek çatı altında güvenli yönetin.",
              },
              {
                title: "Özel Şirketler & Bireysel Yöneticiler",
                desc: "Yönetici asistanlığı, randevu, çağrı ve ekip görev takibini mobilden ve masaüstünden yönetin.",
              },
            ].map((card) => (
              <div
                key={card.title}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-5"
              >
                <Building2 className="size-5 text-[#16877F]" />
                <h3 className="mt-3 text-base font-semibold text-slate-900">
                  {card.title}
                </h3>
                <p className="mt-1.5 text-sm text-slate-600">{card.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Live Platform Stats, References & Published Reviews */}
      <PublicShowcaseSection />

      {/* Registration / Membership Application Section */}
      <section id="basvuru" className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-6 text-center">
            <h2 className="text-2xl font-bold text-[#10243A]">
              Üyelik / Kurumsal Kullanım Başvurusu
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Bilgilerinizi doldurup gönderin; sistem yöneticimiz başvurunuzu
              onayladığında hesabınız otomatik olarak aktif edilerek giriş
              bilgileriniz e-posta ile iletilir.
            </p>
          </div>
          <RegistrationRequestForm />
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-8 text-center text-xs text-slate-500">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-2 px-4">
          <LandingLogoLink compact />
          <p className="font-medium text-slate-600">
            Kurumsal Yönetim Platformu
          </p>
          <p>
            <Link href="/guide" className="mr-3 text-slate-600 hover:text-[#10243A] hover:underline">
              Kullanım Kılavuzu
            </Link>
            •{" "}
            Sistemia Yazılım Teknolojileri •{" "}
            <a
              href="mailto:destek@sistemia.com.tr"
              className="text-[#16877F] hover:underline"
            >
              destek@sistemia.com.tr
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
}
