"use client";

import { useEffect, useRef, useState } from "react";
import { Briefcase, ChevronDown, Landmark, UserRound } from "lucide-react";
import type { ApplicantType } from "@/services/institutions";

const OPTIONS: {
  value: ApplicantType;
  label: string;
  subtitle: string;
  icon: typeof Landmark;
  iconClass: string;
}[] = [
  {
    value: "institution",
    label: "Kamu Kurumu / Kuruluş",
    subtitle: "Valilik, kaymakamlık, belediye, resmi daireler",
    icon: Landmark,
    iconClass: "bg-[#10243A]/10 text-[#10243A]",
  },
  {
    value: "company",
    label: "Şirket / Özel Kuruluş",
    subtitle: "A.Ş., Ltd. Şti., vakıf, dernek ve özel işletmeler",
    icon: Briefcase,
    iconClass: "bg-teal-50 text-[#16877F]",
  },
  {
    value: "individual",
    label: "Şahıs / Bireysel",
    subtitle: "Kişisel kullanım, danışman, avukat ve yöneticiler",
    icon: UserRound,
    iconClass: "bg-amber-50 text-[#9A7430]",
  },
];

interface RegistrationDropdownButtonProps {
  label?: string;
  className?: string;
  align?: "left" | "right";
}

export function RegistrationDropdownButton({
  label = "Başvuru Yap / Kayıt Ol",
  className = "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#10243A] px-3.5 text-sm font-semibold text-white hover:bg-[#183352]",
  align = "right",
}: RegistrationDropdownButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    function handleOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen]);

  function handleSelect(type: ApplicantType) {
    setIsOpen(false);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("protokol360:select-applicant-type", { detail: type })
      );
      const target = document.getElementById("basvuru");
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-haspopup="menu"
        onClick={() => setIsOpen((prev) => !prev)}
        className={className}
      >
        <span>{label}</span>
        <ChevronDown
          className={`size-4 transition-transform ${isOpen ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          role="menu"
          className={`absolute z-50 mt-2 w-76 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl ${
            align === "left"
              ? "left-0 origin-top-left"
              : "right-0 origin-top-right"
          }`}
        >
          <p className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Başvuru Türünü Seçin
          </p>
          <div className="space-y-1">
            {OPTIONS.map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="menuitem"
                  onClick={() => handleSelect(opt.value)}
                  className="flex w-full cursor-pointer items-start gap-3 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-slate-50"
                >
                  <span
                    className={`mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg ${opt.iconClass}`}
                  >
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold text-slate-900">
                      {opt.label}
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">
                      {opt.subtitle}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
