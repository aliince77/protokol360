"use client";

import axios from "axios";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  Building2,
  CheckCircle2,
  Clock,
  Globe,
  Inbox,
  Mail,
  Phone,
  Settings,
  UsersRound,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { PlatformReviewsPanel } from "@/components/institutions/platform-reviews-panel";
import { SupportFeedbacksPanel } from "@/components/institutions/support-feedbacks-panel";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  approveInstitutionRequest,
  getInstitutionRequestsPage,
  getInstitutionStats,
  rejectInstitutionRequest,
  type InstitutionRequest,
  type InstitutionStats,
} from "@/services/institutions";

export function SystemAdminDashboard() {
  const [pendingRequests, setPendingRequests] = useState<InstitutionRequest[]>(
    []
  );
  const [pendingCount, setPendingCount] = useState(0);
  const [stats, setStats] = useState<InstitutionStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [actionId, setActionId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  const [rejectTarget, setRejectTarget] = useState<InstitutionRequest | null>(
    null
  );
  const [rejectReason, setRejectReason] = useState("");
  const [isRejecting, setIsRejecting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [reqPage, instStats] = await Promise.all([
        getInstitutionRequestsPage({ status: "pending" }),
        getInstitutionStats(),
      ]);
      setPendingRequests(reqPage.results);
      setPendingCount(reqPage.count);
      setStats(instStats);
    } catch {
      setFeedback({
        tone: "error",
        text: "Sistem yönetim verileri yüklenemedi. Lütfen sayfayı yenileyin.",
      });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void loadData(), 0);
    return () => window.clearTimeout(t);
  }, [loadData]);

  async function handleApprove(item: InstitutionRequest) {
    setActionId(item.id);
    setFeedback(null);
    try {
      const updated = await approveInstitutionRequest(item.id);
      const warningText = updated.email_warnings?.length
        ? ` (Uyarı: ${updated.email_warnings[0]})`
        : "";
      setFeedback({
        tone: "success",
        text: `${item.organization_name} başvurusu onaylandı ve kurum hesabı oluşturuldu.${warningText}`,
      });
      await loadData();
    } catch (error: unknown) {
      const msg =
        axios.isAxiosError<{ detail?: string; status?: string[] }>(error)
          ? (error.response?.data?.detail ??
            error.response?.data?.status?.[0] ??
            "Başvuru onaylanamadı.")
          : "Başvuru onaylanamadı.";
      setFeedback({ tone: "error", text: msg });
    } finally {
      setActionId(null);
    }
  }

  async function handleConfirmReject() {
    if (!rejectTarget) return;
    setIsRejecting(true);
    setFeedback(null);
    try {
      await rejectInstitutionRequest(rejectTarget.id, rejectReason.trim());
      setFeedback({
        tone: "success",
        text: `${rejectTarget.organization_name} başvurusu reddedildi.`,
      });
      setRejectTarget(null);
      setRejectReason("");
      await loadData();
    } catch {
      setFeedback({
        tone: "error",
        text: "Başvuru reddedilemedi. Lütfen tekrar deneyin.",
      });
    } finally {
      setIsRejecting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Sistem Yönetim Merkezi
          </h1>
          <p className="text-sm text-slate-500">
            Onay bekleyen başvuruları inceleyin, kurum ve kullanıcı işlemlerini
            buradan yönetin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/institutions">
              <Building2 className="mr-1.5 size-4" />
              Kurumlar
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/users">
              <UsersRound className="mr-1.5 size-4" />
              Kullanıcılar
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/reports">
              <BarChart3 className="mr-1.5 size-4" />
              Raporlar
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/settings">
              <Settings className="mr-1.5 size-4" />
              Ayarlar
            </Link>
          </Button>
        </div>
      </div>

      {feedback && (
        <div
          role="alert"
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.tone === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/institutions" className="block">
          <Card className="h-full transition hover:border-amber-300 hover:shadow-md">
            <CardHeader className="pb-2">
              <CardDescription>Onay Bekleyen Başvurular</CardDescription>
              <CardTitle className="text-3xl font-bold text-amber-600">
                {pendingCount}
              </CardTitle>
              <CardAction>
                <span className="flex size-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                  <Clock className="size-5" />
                </span>
              </CardAction>
            </CardHeader>
            <CardContent className="text-xs text-slate-500">
              İnceleme ve onay bekleyen talepler
            </CardContent>
          </Card>
        </Link>

        <Link href="/institutions" className="block">
          <Card className="h-full border-sky-200/80 bg-sky-50/40 transition hover:border-sky-300 hover:shadow-md">
            <CardHeader className="pb-2">
              <CardDescription className="text-sky-900/80">
                Onaylanan / Aktif Kurumlar
              </CardDescription>
              <CardTitle className="text-3xl font-bold text-sky-900">
                {stats?.active_institutions ?? 0}
              </CardTitle>
              <CardAction>
                <span className="flex size-10 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
                  <Building2 className="size-5" />
                </span>
              </CardAction>
            </CardHeader>
            <CardContent className="text-xs text-sky-800/80">
              {stats
                ? `${stats.public_count} Kamu · ${stats.private_count} Şirket · ${stats.personal_count} Bireysel`
                : "Kurumları görüntüle ve yönet"}
            </CardContent>
          </Card>
        </Link>

        <Link href="/users" className="block">
          <Card className="h-full transition hover:border-sky-300 hover:shadow-md">
            <CardHeader className="pb-2">
              <CardDescription>Kayıtlı Kullanıcılar</CardDescription>
              <CardTitle className="text-3xl font-bold text-slate-900">
                {stats?.total_users ?? 0}
              </CardTitle>
              <CardAction>
                <span className="flex size-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                  <UsersRound className="size-5" />
                </span>
              </CardAction>
            </CardHeader>
            <CardContent className="text-xs text-slate-500">
              Tüm kurum kullanıcıları ve roller
            </CardContent>
          </Card>
        </Link>

        <Link href="/reports" className="block">
          <Card className="h-full transition hover:border-slate-300 hover:shadow-md">
            <CardHeader className="pb-2">
              <CardDescription>Sistem Denetimi & Raporlar</CardDescription>
              <CardTitle className="text-lg font-semibold text-slate-900">
                Raporlara Git
              </CardTitle>
              <CardAction>
                <span className="flex size-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                  <BarChart3 className="size-5" />
                </span>
              </CardAction>
            </CardHeader>
            <CardContent className="text-xs text-slate-500">
              Kurum bazlı işlem geçmişi ve loglar
            </CardContent>
          </Card>
        </Link>
      </div>

      <Card className="border-amber-200/80 bg-amber-50/45">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg text-amber-950">
                <Inbox className="size-5 text-amber-600" />
                Onay Bekleyen Başvurular ({pendingCount})
              </CardTitle>
              <CardDescription className="text-amber-900/75">
                Ön sayfadan gelen kurum, işletme ve bireysel kullanım
                başvuruları.
              </CardDescription>
            </div>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="border-amber-200 bg-white text-amber-900 hover:bg-amber-50"
            >
              <Link href="/institutions">Tüm Başvuruları Yönet</Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-3" aria-busy="true">
              <div className="h-24 animate-pulse rounded-xl bg-white/80" />
              <div className="h-24 animate-pulse rounded-xl bg-white/80" />
            </div>
          ) : pendingRequests.length === 0 ? (
            <div className="rounded-xl border border-dashed border-amber-200 bg-white/70 py-12 text-center">
              <CheckCircle2 className="mx-auto mb-3 size-9 text-emerald-500" />
              <p className="font-medium text-slate-800">
                Onay bekleyen başvuru bulunmuyor.
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Yeni bir başvuru geldiğinde burada listelenecektir.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {pendingRequests.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-4 rounded-xl border border-amber-200/70 bg-white p-4 shadow-xs lg:flex-row lg:items-center"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-[#16877F]">
                        {item.applicant_type_label}
                      </span>
                      <span className="text-xs text-slate-400">
                        {new Date(item.created_at).toLocaleString("tr-TR")}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-slate-900">
                      {item.organization_name}
                      {item.short_name ? ` (${item.short_name})` : ""}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span>
                        <strong>Yetkili:</strong> {item.contact_first_name}{" "}
                        {item.contact_last_name}
                        {item.contact_title ? ` — ${item.contact_title}` : ""}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Phone className="size-3.5 text-slate-400" />
                        {item.contact_phone}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Mail className="size-3.5 text-slate-400" />
                        {item.contact_email}
                      </span>
                      {item.website && (
                        <a
                          href={item.website}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[#16877F] hover:underline"
                        >
                          <Globe className="size-3.5" />
                          {item.website}
                        </a>
                      )}
                    </div>
                    {item.notes && (
                      <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                        {item.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      size="sm"
                      disabled={actionId === item.id}
                      onClick={() => void handleApprove(item)}
                      className="bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="mr-1.5 size-4" />
                      {actionId === item.id ? "Onaylanıyor..." : "Onayla"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={actionId === item.id}
                      onClick={() => {
                        setRejectTarget(item);
                        setRejectReason("");
                      }}
                      className="border-red-200 text-red-700 hover:bg-red-50"
                    >
                      <XCircle className="mr-1.5 size-4" />
                      Reddet
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <PlatformReviewsPanel />

      <SupportFeedbacksPanel />

      <Dialog
        open={rejectTarget !== null}
        onOpenChange={(open) => {
          if (!open && !isRejecting) setRejectTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Başvuruyu Reddet</DialogTitle>
            <DialogDescription>
              {rejectTarget?.organization_name} başvurusunu reddetmek
              üzeresiniz. İsteğe bağlı olarak ret gerekçesi girebilirsiniz.
            </DialogDescription>
          </DialogHeader>
          <textarea
            rows={3}
            placeholder="Ret gerekçesi (İsteğe bağlı)"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400"
          />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isRejecting}
              onClick={() => setRejectTarget(null)}
            >
              Vazgeç
            </Button>
            <Button
              type="button"
              disabled={isRejecting}
              onClick={() => void handleConfirmReject()}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              {isRejecting ? "Reddediliyor..." : "Başvuruyu Reddet"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
