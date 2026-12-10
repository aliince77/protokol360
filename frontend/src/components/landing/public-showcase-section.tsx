"use client";

import { useEffect, useState } from "react";
import {
  Briefcase,
  Building2,
  Landmark,
  Quote,
  Star,
  UserRound,
  UsersRound,
} from "lucide-react";
import {
  getPublicShowcase,
  type PublicShowcaseResponse,
} from "@/services/institutions";

export function PublicShowcaseSection() {
  const [data, setData] = useState<PublicShowcaseResponse | null>(null);

  useEffect(() => {
    let isMounted = true;
    getPublicShowcase()
      .then((res) => {
        if (isMounted) setData(res);
      })
      .catch(() => {
        // Ignore silent showcase load errors on landing page
      });
    return () => {
      isMounted = false;
    };
  }, []);

  if (!data) {
    return null;
  }

  const { stats, reviews, reference_institutions } = data;

  return (
    <section
      id="referanslar"
      className="border-t border-slate-200 bg-gradient-to-b from-slate-50 to-white py-16"
    >
      <div className="mx-auto max-w-6xl space-y-12 px-4 sm:px-6">
        <div className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-[#16877F]">
            <Building2 className="size-3.5" />
            Güvenilen Kurumsal Altyapı
          </span>
          <h2 className="mt-3 text-2xl font-bold text-[#10243A] sm:text-3xl">
            Platform İstatistikleri & Referanslar
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Protokol360’ı aktif olarak kullanan kurumlar, kullanıcı dağılımı ve
            doğrulanmış kullanıcı görüşleri.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">
                Aktif Kurum / Üye
              </span>
              <Building2 className="size-4 text-[#16877F]" />
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
              {stats.active_institutions.toLocaleString("tr-TR")}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">
                Kamu Kurumu
              </span>
              <Landmark className="size-4 text-sky-600" />
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
              {stats.public_count.toLocaleString("tr-TR")}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">
                Özel Kuruluş
              </span>
              <Briefcase className="size-4 text-amber-600" />
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
              {stats.private_count.toLocaleString("tr-TR")}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">
                Kişisel Kullanıcı
              </span>
              <UserRound className="size-4 text-violet-600" />
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
              {stats.personal_count.toLocaleString("tr-TR")}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">
                Aktif Kullanıcı
              </span>
              <UsersRound className="size-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
              {stats.total_users.toLocaleString("tr-TR")}
            </p>
          </div>
        </div>

        {reference_institutions.length > 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <p className="mb-3 text-center text-xs font-semibold uppercase tracking-wider text-slate-500">
              Referans Kurumlarımızdan Bazıları
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {reference_institutions.map((inst) => (
                <span
                  key={inst.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-medium text-slate-700"
                >
                  <Building2 className="size-3.5 text-[#16877F]" />
                  {inst.short_name || inst.name}
                </span>
              ))}
            </div>
          </div>
        )}

        {reviews.length > 0 && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-bold text-[#10243A]">
                Kullanıcı Değerlendirmeleri
              </h3>
              <div className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                <Star className="size-3.5 fill-amber-400 text-amber-500" />
                {stats.average_rating.toFixed(1)} / 5 ({stats.review_count}{" "}
                değerlendirme)
              </div>
            </div>

            <div className="grid gap-5 md:grid-cols-3">
              {reviews.map((review) => (
                <div
                  key={review.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-0.5">
                        {Array.from({ length: 5 }, (_, idx) => (
                          <Star
                            key={idx}
                            className={`size-4 ${
                              idx < review.rating
                                ? "fill-amber-400 text-amber-500"
                                : "text-slate-200"
                            }`}
                          />
                        ))}
                      </div>
                      <Quote className="size-4 text-slate-300" />
                    </div>
                    <p className="mt-3 text-sm leading-relaxed text-slate-700">
                      “{review.comment}”
                    </p>
                  </div>
                  <div className="mt-4 border-t border-slate-100 pt-3">
                    <p className="text-xs font-semibold text-slate-900">
                      {review.author_name}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {[
                        review.author_title || review.author_role,
                        review.institution_name,
                      ]
                        .filter(Boolean)
                        .join(" • ")}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
