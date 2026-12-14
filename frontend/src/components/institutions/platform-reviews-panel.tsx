"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Building2,
  Briefcase,
  CheckCircle2,
  EyeOff,
  Globe,
  Landmark,
  Star,
  Trash2,
  UserRound,
  UsersRound,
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
  deletePlatformReview,
  getInstitutionStats,
  getPlatformReviews,
  togglePublishPlatformReview,
  type InstitutionStats,
  type PlatformReviewItem,
} from "@/services/institutions";

export type InstitutionStatsCardKey =
  | "all_active"
  | "institution"
  | "company"
  | "individual";

export function InstitutionStatsCards({
  refreshKey = 0,
  activeCard = null,
  onSelectCard,
}: {
  refreshKey?: number;
  activeCard?: InstitutionStatsCardKey | null;
  onSelectCard?: (key: InstitutionStatsCardKey) => void;
}) {
  const [stats, setStats] = useState<InstitutionStats | null>(null);

  useEffect(() => {
    let isMounted = true;
    const fetchStats = () => {
      getInstitutionStats()
        .then((data) => {
          if (isMounted) setStats(data);
        })
        .catch(() => {
          // ignore silent stats error
        });
    };

    fetchStats();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchStats();
      }
    }, 15000);

    const handleVisible = () => {
      if (document.visibilityState === "visible") {
        fetchStats();
      }
    };

    window.addEventListener("focus", handleVisible);
    document.addEventListener("visibilitychange", handleVisible);
    return () => {
      isMounted = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", handleVisible);
      document.removeEventListener("visibilitychange", handleVisible);
    };
  }, [refreshKey]);

  if (!stats) {
    return null;
  }

  const cards: {
    key: InstitutionStatsCardKey;
    label: string;
    value: number;
    sub: string;
    icon: typeof Building2;
    tone: string;
    activeRing: string;
  }[] = [
    {
      key: "all_active",
      label: "Aktif Kurum / Üye",
      value: stats.active_institutions,
      sub: `${stats.inactive_institutions} pasif • ${stats.pending_requests} bekleyen başvuru`,
      icon: Building2,
      tone: "text-[#16877F] bg-teal-50",
      activeRing: "border-[#16877F] ring-2 ring-[#16877F]/25 bg-teal-50/30",
    },
    {
      key: "institution",
      label: "Kamu Kurumu",
      value: stats.public_count,
      sub: "Kaymakamlık, belediye, müdürlük",
      icon: Landmark,
      tone: "text-sky-700 bg-sky-50",
      activeRing: "border-sky-500 ring-2 ring-sky-500/25 bg-sky-50/30",
    },
    {
      key: "company",
      label: "Özel Kuruluş",
      value: stats.private_count,
      sub: "Şirket, vakıf ve özel sektör",
      icon: Briefcase,
      tone: "text-amber-700 bg-amber-50",
      activeRing: "border-amber-500 ring-2 ring-amber-500/25 bg-amber-50/30",
    },
    {
      key: "individual",
      label: "Kişisel / Bireysel",
      value: stats.personal_count,
      sub: `${stats.total_users.toLocaleString("tr-TR")} aktif sistem kullanıcısı`,
      icon: UserRound,
      tone: "text-violet-700 bg-violet-50",
      activeRing: "border-violet-500 ring-2 ring-violet-500/25 bg-violet-50/30",
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        const isActive = activeCard === card.key;
        const interactiveClass = onSelectCard
          ? "cursor-pointer text-left transition-all hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md"
          : "";
        return (
          <Card
            key={card.label}
            role={onSelectCard ? "button" : undefined}
            tabIndex={onSelectCard ? 0 : undefined}
            aria-pressed={onSelectCard ? isActive : undefined}
            onClick={() => onSelectCard?.(card.key)}
            onKeyDown={(e) => {
              if (onSelectCard && (e.key === "Enter" || e.key === " ")) {
                e.preventDefault();
                onSelectCard(card.key);
              }
            }}
            className={`border-slate-200/80 shadow-xs ${interactiveClass} ${
              isActive ? card.activeRing : ""
            }`}
          >
            <CardContent className="flex items-start justify-between gap-3 pt-5">
              <div>
                <p className="text-xs font-medium text-slate-500">{card.label}</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
                  {card.value.toLocaleString("tr-TR")}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">{card.sub}</p>
              </div>
              <span
                className={`inline-flex size-10 shrink-0 items-center justify-center rounded-xl ${card.tone}`}
              >
                <Icon className="size-5" aria-hidden="true" />
              </span>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

export function PlatformReviewsPanel() {
  const [reviews, setReviews] = useState<PlatformReviewItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

  const loadReviews = useCallback(async () => {
    try {
      const list = await getPlatformReviews();
      setReviews(list);
    } catch {
      // ignore silent error
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void loadReviews(), 0);
    return () => window.clearTimeout(t);
  }, [loadReviews]);

  async function handleTogglePublish(review: PlatformReviewItem) {
    setBusyId(review.id);
    try {
      const updated = await togglePublishPlatformReview(
        review.id,
        !review.is_published
      );
      setReviews((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(review: PlatformReviewItem) {
    setBusyId(review.id);
    try {
      await deletePlatformReview(review.id);
      setReviews((prev) => prev.filter((item) => item.id !== review.id));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Star className="size-4 fill-amber-400 text-amber-500" />
              Kullanıcı Değerlendirmeleri & Ön Sayfa Referansları
            </CardTitle>
            <CardDescription>
              Kullanıcılardan gelen 5 yıldızlı yorumları seçerek tanıtım ön
              sayfasında yayınlayabilirsiniz.
            </CardDescription>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-[#16877F]">
            <UsersRound className="size-3.5" />
            {reviews.filter((r) => r.is_published).length} / {reviews.length} yayında
          </span>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <p className="py-4 text-center text-sm text-slate-500">
            Değerlendirmeler yükleniyor...
          </p>
        ) : reviews.length === 0 ? (
          <p className="py-4 text-center text-sm text-slate-500">
            Henüz kullanıcı değerlendirmesi gönderilmemiş.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {reviews.map((review) => (
              <div
                key={review.id}
                className="flex flex-col justify-between gap-3 p-3.5 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">
                      {review.author_name}
                    </span>
                    {review.institution_name && (
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        {review.institution_name}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-0.5">
                      {Array.from({ length: 5 }, (_, idx) => (
                        <Star
                          key={idx}
                          className={`size-3.5 ${
                            idx < review.rating
                              ? "fill-amber-400 text-amber-500"
                              : "text-slate-200"
                          }`}
                        />
                      ))}
                    </span>
                    {review.is_published && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                        <CheckCircle2 className="size-3" />
                        Ön Sayfada Yayında
                      </span>
                    )}
                  </div>
                  <p className="text-xs leading-relaxed text-slate-700">
                    “{review.comment}”
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={review.is_published ? "outline" : "default"}
                    disabled={busyId === review.id}
                    onClick={() => void handleTogglePublish(review)}
                    className="h-8 gap-1.5 text-xs"
                  >
                    {review.is_published ? (
                      <>
                        <EyeOff className="size-3.5" />
                        Yayından Kaldır
                      </>
                    ) : (
                      <>
                        <Globe className="size-3.5" />
                        Ön Sayfada Yayınla
                      </>
                    )}
                  </Button>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    disabled={busyId === review.id}
                    onClick={() => void handleDelete(review)}
                    title="Değerlendirmeyi sil"
                  >
                    <Trash2 className="size-4 text-red-600" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
