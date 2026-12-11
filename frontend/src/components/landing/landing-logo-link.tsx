"use client";

import Image from "next/image";
import type { MouseEvent } from "react";

interface LandingLogoLinkProps {
  compact?: boolean;
  className?: string;
}

export function LandingLogoLink({
  compact = false,
  className = "",
}: LandingLogoLinkProps) {
  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    if (typeof window !== "undefined") {
      if (window.location.hash) {
        window.history.replaceState(null, "", "/");
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  return (
    <a
      href="#top"
      onClick={handleClick}
      className={`inline-flex cursor-pointer items-center gap-2.5 ${className}`}
      aria-label="Protokol360 ana sayfa başına dön"
    >
      <Image
        src="/logo/protokol360-mark.svg"
        alt="Protokol360"
        width={compact ? 26 : 36}
        height={compact ? 26 : 36}
        priority={!compact}
      />
      <span
        className={`font-bold tracking-tight text-[#10243A] ${
          compact ? "text-base" : "text-lg"
        }`}
      >
        Protokol<span className="text-[#16877F]">360</span>
      </span>
    </a>
  );
}
