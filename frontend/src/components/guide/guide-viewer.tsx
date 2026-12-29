"use client";

import { useMemo, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Lightbulb,
  Printer,
  Search,
  ShieldCheck,
  Sparkles,
  X,
  ZoomIn,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  GUIDE_LAST_UPDATED,
  GUIDE_SECTIONS,
  GUIDE_VERSION,
} from "@/data/guide-sections";

export function GuideViewer({
  subtitle = "Tüm modüller, yetki kuralları ve pratik kullanım adımları",
}: {
  subtitle?: string;
}) {
  const [search, setSearch] = useState("");
  const [lightboxImage, setLightboxImage] = useState<{
    path: string;
    caption?: string;
  } | null>(null);

  const filteredSections = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("tr-TR");
    if (!q) return GUIDE_SECTIONS;
    return GUIDE_SECTIONS.filter((sec) => {
      const haystack = [
        sec.badge,
        sec.title,
        sec.summary,
        ...sec.roles,
        ...sec.steps,
        ...sec.tips,
      ]
        .join(" ")
        .toLocaleLowerCase("tr-TR");
      return haystack.includes(q);
    });
  }, [search]);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200/90 bg-gradient-to-r from-slate-50 via-white to-teal-50/50 p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#16877F]/10 px-2.5 py-0.5 text-xs font-semibold text-[#16877F]">
                <BookOpen className="size-3.5" />
                Kullanım Kılavuzu & Dokümantasyon
              </span>
              <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                {GUIDE_VERSION} • Güncelleme: {GUIDE_LAST_UPDATED}
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Protokol360 Rehber ve Yardım Merkezi
            </h1>
            <p className="text-sm text-slate-600">{subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              className="gap-1.5 bg-white"
            >
              <Printer className="size-4 text-slate-600" />
              Yazdır / PDF
            </Button>
          </div>
        </div>

        <div className="relative mt-4 print:hidden">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Kılavuzda ara: Pin Bar, Ziyaret, Excel, iPhone, 2FA, Koyu Mod..."
            className="h-10 w-full rounded-xl border border-slate-200 bg-white pr-4 pl-10 text-sm text-slate-900 outline-none focus:border-[#16877F]"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_1fr] lg:items-start">
        <aside className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs lg:sticky lg:top-24 print:hidden">
          <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
            İçindekiler ({filteredSections.length})
          </p>
          <nav className="flex flex-wrap gap-1.5 lg:flex-col lg:gap-1">
            {filteredSections.map((sec) => (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-teal-50 hover:text-[#16877F]"
              >
                <span className="font-semibold text-[#16877F]">{sec.badge}</span>{" "}
                <span className="hidden lg:inline">— {sec.title}</span>
              </a>
            ))}
          </nav>
        </aside>

        <div className="space-y-5">
          {filteredSections.length === 0 ? (
            <Card className="border-slate-200/80 shadow-xs">
              <CardContent className="py-12 text-center">
                <Search className="mx-auto mb-3 size-8 text-slate-300" />
                <p className="font-semibold text-slate-700">
                  Aramanızla eşleşen kılavuz bölümü bulunamadı.
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  Farklı bir anahtar kelime deneyebilirsiniz.
                </p>
              </CardContent>
            </Card>
          ) : (
            filteredSections.map((sec) => (
              <Card
                key={sec.id}
                id={sec.id}
                className="scroll-mt-24 border-slate-200/80 shadow-sm"
              >
                <CardHeader className="border-b border-slate-100 pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#16877F]">
                      <Sparkles className="size-3" />
                      {sec.badge}
                    </span>
                    <div className="flex flex-wrap items-center gap-1">
                      <ShieldCheck className="size-3.5 text-slate-400" />
                      {sec.roles.map((role) => (
                        <span
                          key={role}
                          className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600"
                        >
                          {role}
                        </span>
                      ))}
                    </div>
                  </div>
                  <CardTitle className="mt-2 text-lg font-bold text-slate-900">
                    {sec.title}
                  </CardTitle>
                  <CardDescription className="text-sm leading-relaxed text-slate-600">
                    {sec.summary}
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4 pt-4">
                  {(() => {
                    const sectionImages =
                      sec.images && sec.images.length > 0
                        ? sec.images
                        : sec.imagePath
                          ? [{ path: sec.imagePath, caption: sec.imageCaption }]
                          : [];
                    if (sectionImages.length === 0) return null;
                    return (
                      <div
                        className={`grid gap-3 ${
                          sectionImages.length > 1 ? "sm:grid-cols-2" : ""
                        }`}
                      >
                        {sectionImages.map((img, idx) => (
                          <figure
                            key={`${sec.id}-img-${idx}`}
                            className="group overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
                          >
                            <button
                              type="button"
                              onClick={() => setLightboxImage(img)}
                              className="relative block w-full cursor-zoom-in overflow-hidden bg-slate-100/60"
                              title="Büyütmek için tıklayın"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={img.path}
                                alt={img.caption || sec.title}
                                className="max-h-[340px] w-full object-contain transition-transform duration-200 group-hover:scale-[1.01]"
                              />
                              <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-lg bg-slate-900/75 px-2 py-1 text-[11px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100">
                                <ZoomIn className="size-3" />
                                Büyüt
                              </span>
                            </button>
                            {img.caption && (
                              <figcaption className="border-t border-slate-200 bg-white px-3 py-2 text-xs text-slate-500">
                                {img.caption}
                              </figcaption>
                            )}
                          </figure>
                        ))}
                      </div>
                    );
                  })()}

                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Nasıl Kullanılır?
                    </p>
                    <ol className="space-y-2">
                      {sec.steps.map((step, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2.5 rounded-xl border border-slate-100 bg-slate-50/60 p-3 text-sm leading-relaxed text-slate-700"
                        >
                          <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-[#16877F] text-[11px] font-bold text-white">
                            {idx + 1}
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  {sec.tips.length > 0 && (
                    <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-3.5">
                      <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                        <Lightbulb className="size-3.5" />
                        İpuçları ve Önemli Notlar
                      </p>
                      <ul className="space-y-1 text-xs leading-relaxed text-slate-700">
                        {sec.tips.map((tip, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
                            <span>{tip}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </div>

      {lightboxImage && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90vh] max-w-5xl overflow-hidden rounded-2xl border border-slate-700 bg-white shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              aria-label="Kapat"
              className="absolute top-3 right-3 z-10 inline-flex size-9 cursor-pointer items-center justify-center rounded-full bg-slate-900/80 text-white transition hover:bg-slate-900"
            >
              <X className="size-4" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightboxImage.path}
              alt={lightboxImage.caption || "Ekran görüntüsü"}
              className="max-h-[80vh] w-auto max-w-full object-contain bg-slate-100"
            />
            {lightboxImage.caption && (
              <p className="border-t border-slate-200 bg-white px-4 py-2.5 text-center text-xs font-medium text-slate-700">
                {lightboxImage.caption}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
