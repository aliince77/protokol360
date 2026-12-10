"use client";

import Link from "next/link";
import { Mail, ShieldCheck } from "lucide-react";

export default function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white px-4 py-4 text-xs text-slate-500 sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#10243A]">
            <ShieldCheck className="size-4 text-[#16877F]" aria-hidden="true" />
            Protokol360
          </span>
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
            v1.0
          </span>
          <span className="text-slate-300" aria-hidden="true">
            |
          </span>
          <span>
            Protokol360, bir{" "}
            <strong className="font-semibold text-slate-700">
              Sistemia Yazılım Teknolojileri
            </strong>{" "}
            ürünüdür.
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
          <nav aria-label="Alt menü bağlantıları" className="flex items-center gap-4">
            <Link
              href="/dashboard"
              className="transition-colors hover:text-[#10243A]"
            >
              Ana Sayfa
            </Link>
            <Link
              href="/agendas"
              className="transition-colors hover:text-[#10243A]"
            >
              Ajanda
            </Link>
            <Link
              href="/settings"
              className="transition-colors hover:text-[#10243A]"
            >
              Ayarlar
            </Link>
          </nav>

          <span className="hidden text-slate-300 sm:inline" aria-hidden="true">
            |
          </span>

          <a
            href="mailto:destek@sistemia.com.tr"
            className="inline-flex items-center gap-1.5 text-slate-600 transition-colors hover:text-[#16877F]"
          >
            <Mail className="size-3.5" aria-hidden="true" />
            <span>destek@sistemia.com.tr</span>
          </a>

          <span className="text-slate-400">
            © 2026 Sistemia Yazılım Teknolojileri
          </span>
        </div>
      </div>
    </footer>
  );
}
