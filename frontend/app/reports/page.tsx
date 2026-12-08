"use client";

import axios from "axios";
import { useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  CalendarDays,
  CheckSquare,
  Download,
  FileSpreadsheet,
  PhoneCall,
  Printer,
  Search,
  StickyNote,
} from "lucide-react";
import { useCurrentUser } from "@/components/layout/current-user-context";
import { useStatusBar } from "@/components/layout/status-context";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PaginationControls } from "@/components/ui/pagination-controls";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  downloadAuditLogsReport,
  downloadOperationalScheduleReport,
  getAuditLogs,
  getOperationalReport,
  getUserActivitySummary,
  type AuditAction,
  type AuditLogEntry,
  type ExportFormat,
  type OperationalReport,
  type ScheduleReportItem,
  type UserActivitySummary,
} from "@/services/auditlogs";
import { openPrintableReportTab } from "@/lib/print-report";
import { getContactOptions, type ContactOption } from "@/services/contacts";

type ReportTab = "operational" | "logs" | "activity";
type DatePreset =
  | "all"
  | "today"
  | "this_week"
  | "this_month"
  | "next_7"
  | "next_30"
  | "past_30";

function toLocalIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getPresetBounds(preset: DatePreset): { from: string; to: string } {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (preset === "today") {
    const iso = toLocalIso(today);
    return { from: iso, to: iso };
  }
  if (preset === "this_week") {
    const day = today.getDay();
    const diffToMon = day === 0 ? -6 : 1 - day;
    const start = new Date(today);
    start.setDate(today.getDate() + diffToMon);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    return { from: toLocalIso(start), to: toLocalIso(end) };
  }
  if (preset === "this_month") {
    const start = new Date(today.getFullYear(), today.getMonth(), 1);
    const end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    return { from: toLocalIso(start), to: toLocalIso(end) };
  }
  if (preset === "next_7") {
    const end = new Date(today);
    end.setDate(today.getDate() + 6);
    return { from: toLocalIso(today), to: toLocalIso(end) };
  }
  if (preset === "next_30") {
    const end = new Date(today);
    end.setDate(today.getDate() + 29);
    return { from: toLocalIso(today), to: toLocalIso(end) };
  }
  if (preset === "past_30") {
    const start = new Date(today);
    start.setDate(today.getDate() - 29);
    return { from: toLocalIso(start), to: toLocalIso(today) };
  }
  return { from: "", to: "" };
}

const ACTION_META: Record<
  AuditAction,
  { label: string; badgeClass: string }
> = {
  create: {
    label: "Oluşturma",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  update: {
    label: "Güncelleme",
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
  },
  delete: {
    label: "Silme",
    badgeClass: "bg-red-50 text-red-700 border-red-200",
  },
  login: {
    label: "Giriş",
    badgeClass: "bg-teal-50 text-[#16877F] border-teal-200",
  },
  logout: {
    label: "Çıkış",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
};

const MODEL_OPTIONS = [
  "Oturum",
  "Kullanıcı",
  "Kurum",
  "Rehber Kişisi",
  "Arama Kaydı",
  "Toplantı / Etkinlik",
  "Ajanda Kaydı",
  "Görev",
  "Makam Notu",
];

function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleString("tr-TR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatTimeRange(
  firstIso: string | null,
  lastIso: string | null
): string {
  if (!firstIso || !lastIso) return "Kayıt yok";
  const first = new Date(firstIso);
  const last = new Date(lastIso);
  if (Number.isNaN(first.getTime()) || Number.isNaN(last.getTime())) {
    return "Kayıt yok";
  }
  const sameDay =
    first.toLocaleDateString("tr-TR") === last.toLocaleDateString("tr-TR");
  const startLabel = first.toLocaleTimeString("tr-TR", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const endLabel = last.toLocaleTimeString("tr-TR", {
    hour: "2-digit",
    minute: "2-digit",
  });
  if (sameDay) {
    return `${first.toLocaleDateString("tr-TR")} (${startLabel} - ${endLabel})`;
  }
  return `${formatDateTime(firstIso)} → ${formatDateTime(lastIso)}`;
}

export default function ReportsPage() {
  const { user, isLoading: isUserLoading } = useCurrentUser();
  const { setPageSummary, setStatusMessage } = useStatusBar();

  const isSystemAdmin = user?.role === "Sistem Yöneticisi";
  const isManager =
    isSystemAdmin ||
    user?.role === "Kurum Yöneticisi" ||
    user?.role === "Kurum Sistem Admini";

  const [activeTab, setActiveTab] = useState<ReportTab>("operational");
  const [institutions, setInstitutions] = useState<ContactOption[]>([]);

  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [modelFilter, setModelFilter] = useState("");
  const [institutionFilter, setInstitutionFilter] = useState("");

  const activeInstitutionName = isSystemAdmin
    ? (institutions.find((inst) => String(inst.id) === institutionFilter)
        ?.name ?? "Tüm Kurumlar")
    : (user?.institution_name ?? "Kurum Bilgisi Tanımlı Değil");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [activePreset, setActivePreset] = useState<DatePreset | "custom">("all");
  const [scheduleTypeFilter, setScheduleTypeFilter] = useState<
    "all" | ScheduleReportItem["type"]
  >("all");
  const [page, setPage] = useState(1);

  const [operational, setOperational] = useState<OperationalReport | null>(null);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [activityRows, setActivityRows] = useState<UserActivitySummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    if (!isSystemAdmin) return;
    getContactOptions()
      .then((res) => setInstitutions(res.institutions ?? []))
      .catch(() => {
        // Ignore institution filter options error
      });
  }, [isSystemAdmin]);

  useEffect(() => {
    if (isUserLoading || !user) return;
    let cancelled = false;

    async function fetchData() {
      try {
        if (activeTab === "operational") {
          const op = await getOperationalReport({
            institution: isSystemAdmin ? institutionFilter : "",
            date_from: dateFrom,
            date_to: dateTo,
          });
          if (!cancelled) {
            setOperational(op);
            setErrorMessage("");
          }
        } else if (activeTab === "logs") {
          const res = await getAuditLogs({
            page,
            search: search.trim(),
            action: actionFilter,
            model_name: modelFilter,
            institution: isSystemAdmin ? institutionFilter : "",
            date_from: dateFrom,
            date_to: dateTo,
          });
          if (!cancelled) {
            setLogs(res.results);
            setTotalCount(res.count);
            setErrorMessage("");
          }
        } else {
          const rows = await getUserActivitySummary({
            institution: isSystemAdmin ? institutionFilter : "",
            date_from: dateFrom,
            date_to: dateTo,
          });
          if (!cancelled) {
            setActivityRows(rows);
            setErrorMessage("");
          }
        }
      } catch (error: unknown) {
        if (!cancelled) {
          if (axios.isAxiosError(error) && error.response?.status === 403) {
            setErrorMessage("Bu raporu görüntüleme yetkiniz bulunmuyor.");
          } else {
            setErrorMessage("Rapor verileri yüklenemedi.");
          }
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void fetchData();
    return () => {
      cancelled = true;
    };
  }, [
    actionFilter,
    activeTab,
    dateFrom,
    dateTo,
    institutionFilter,
    isSystemAdmin,
    isUserLoading,
    modelFilter,
    page,
    search,
    user,
  ]);

  useEffect(() => {
    if (!user || isLoading) return;
    if (activeTab === "operational" && operational) {
      setPageSummary(
        isManager
          ? `Toplam ${operational.tasks.total} görev • ${operational.meetings.total} toplantı`
          : `Sorumluluk kapsamınızda ${operational.tasks.total} görev • ${operational.notes.total} not`
      );
    } else if (activeTab === "logs") {
      setPageSummary(
        `Toplam ${totalCount.toLocaleString("tr-TR")} denetim kaydı`
      );
    } else {
      setPageSummary(
        `Toplam ${activityRows.length.toLocaleString("tr-TR")} kullanıcı izlendi`
      );
    }
    return () => setPageSummary(null);
  }, [
    activeTab,
    activityRows.length,
    isLoading,
    isManager,
    operational,
    setPageSummary,
    totalCount,
    user,
  ]);

  function applyPreset(preset: DatePreset) {
    const { from, to } = getPresetBounds(preset);
    setActivePreset(preset);
    setDateFrom(from);
    setDateTo(to);
    setPage(1);
  }

  async function handleExport(format: ExportFormat) {
    setIsExporting(true);
    try {
      const label = format === "xlsx" ? "Excel (.xlsx)" : "CSV";
      if (activeTab === "operational") {
        await downloadOperationalScheduleReport(
          {
            institution: isSystemAdmin ? institutionFilter : "",
            date_from: dateFrom,
            date_to: dateTo,
          },
          format
        );
        setStatusMessage(`Program raporu ${label} olarak indirildi.`, "success");
      } else {
        await downloadAuditLogsReport(
          {
            search: search.trim(),
            action: actionFilter,
            model_name: modelFilter,
            institution: isSystemAdmin ? institutionFilter : "",
            date_from: dateFrom,
            date_to: dateTo,
          },
          format
        );
        setStatusMessage(`Denetim raporu ${label} olarak indirildi.`, "success");
      }
    } catch {
      setStatusMessage("Rapor indirilemedi.", "error");
    } finally {
      setIsExporting(false);
    }
  }

  function handlePrintReport() {
    const preparedBy =
      [user?.first_name, user?.last_name].filter(Boolean).join(" ") ||
      user?.username ||
      "Kullanıcı";
    const institutionLogoUrl =
      activeInstitutionName === user?.institution_name
        ? (user?.institution_logo ?? null)
        : null;
    const dateRangeLabel =
      dateFrom || dateTo
        ? `${dateFrom || "Başlangıç"} – ${dateTo || "Bugün"}`
        : "Tüm Tarihler";

    if (activeTab === "operational") {
      const filteredSchedule = (operational?.schedule_items ?? []).filter(
        (item) =>
          scheduleTypeFilter === "all" || item.type === scheduleTypeFilter
      );
      const sections = [
        {
          heading: "Program ve Plan Listesi",
          headers: ["Tarih", "Saat", "Tür", "Başlık", "Durum", "Detay / Sorumlu"],
          rows: filteredSchedule.map((item) => [
            new Date(`${item.date}T00:00:00`).toLocaleDateString("tr-TR"),
            item.time || "—",
            item.type_label,
            item.title,
            item.status_label,
            item.detail,
          ]),
        },
      ];
      if (isManager && operational?.task_breakdown) {
        sections.push({
          heading: "Personel Bazlı Görev Dağılımı",
          headers: [
            "Kullanıcı",
            "Toplam",
            "Beklemede",
            "Devam Ediyor",
            "Tamamlandı",
          ],
          rows: operational.task_breakdown.map((row) => [
            row.user_name,
            String(row.total),
            String(row.pending),
            String(row.in_progress),
            String(row.completed),
          ]),
        });
      }
      const opened = openPrintableReportTab({
        title: isManager
          ? "Kurumsal Özet ve Program Raporu"
          : "Sorumluluk Raporu",
        institutionName: activeInstitutionName,
        institutionLogoUrl,
        preparedBy,
        dateRangeLabel,
        summaryCards: [
          {
            label: "Toplantı & Etkinlik",
            value: String(operational?.meetings.total ?? 0),
            sub: `${operational?.meetings.meetings_count ?? 0} toplantı • ${operational?.meetings.events_count ?? 0} etkinlik`,
          },
          {
            label: isManager ? "Kurum Görevleri" : "Görevlerim",
            value: String(operational?.tasks.total ?? 0),
            sub: `Tamamlanan: ${operational?.tasks.completed ?? 0} • Geciken: ${operational?.tasks.overdue ?? 0}`,
          },
          {
            label: isManager ? "Notlar ve Hatırlatmalar" : "Eklediğim Notlar",
            value: String(operational?.notes.total ?? 0),
            sub: `Açık: ${operational?.notes.open ?? 0} • Acil: ${operational?.notes.urgent ?? 0}`,
          },
          {
            label: isManager ? "Kurum Aramaları" : "Kaydettiğim Aramalar",
            value: String(operational?.calls.total ?? 0),
            sub: `Gelen: ${operational?.calls.incoming ?? 0} • Giden: ${operational?.calls.outgoing ?? 0}`,
          },
        ],
        sections,
      });
      if (!opened) {
        setStatusMessage(
          "Açılır pencere engellendi; lütfen tarayıcı izinlerini kontrol edin.",
          "warning"
        );
      }
      return;
    }

    if (activeTab === "logs") {
      const opened = openPrintableReportTab({
        title: isManager
          ? "İşlem ve Denetim Kayıtları"
          : "Kendi İşlem Kayıtlarım",
        institutionName: activeInstitutionName,
        institutionLogoUrl,
        preparedBy,
        dateRangeLabel,
        sections: [
          {
            heading: "İşlem Geçmişi",
            headers: [
              "Tarih / Saat",
              "Kullanıcı",
              "İşlem",
              "Modül",
              "Açıklama / Kayıt",
              "IP Adresi",
            ],
            rows: logs.map((item) => [
              formatDateTime(item.created_at),
              item.user_name,
              ACTION_META[item.action]?.label ?? item.action,
              item.model_name,
              item.description || item.object_repr || "—",
              item.ip_address || "—",
            ]),
          },
        ],
      });
      if (!opened) {
        setStatusMessage(
          "Açılır pencere engellendi; lütfen tarayıcı izinlerini kontrol edin.",
          "warning"
        );
      }
      return;
    }

    const opened = openPrintableReportTab({
      title: isManager
        ? "Kullanıcı Aktiflik Saatleri"
        : "Aktiflik Özeti",
      institutionName: activeInstitutionName,
      preparedBy,
      dateRangeLabel,
      sections: [
        {
          heading: "Aktiflik Saatleri ve IP Özeti",
          headers: [
            "Kullanıcı",
            "Rol",
            "Aktif Saat Aralığı",
            "Son Görülme",
            "İşlem / Giriş",
            "IP Adresleri",
          ],
          rows: activityRows.map((row) => [
            row.user_name,
            row.role || "—",
            formatTimeRange(row.first_activity, row.last_activity),
            formatDateTime(row.last_seen_at),
            `${row.total_actions} işlem • ${row.login_count} giriş`,
            row.ip_addresses.length > 0 ? row.ip_addresses.join(", ") : "—",
          ]),
        },
      ],
    });
    if (!opened) {
      setStatusMessage(
        "Açılır pencere engellendi; lütfen tarayıcı izinlerini kontrol edin.",
        "warning"
      );
    }
  }

  if (isUserLoading) {
    return <p className="text-sm text-slate-500">Raporlar yükleniyor...</p>;
  }

  return (
    <div className="space-y-6">
      <div className="hidden items-start justify-between border-b border-slate-200 pb-5 print:flex">
        <div className="space-y-2.5">
          <div className="flex items-center gap-3.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo/protokol360-mark.svg"
              alt="Protokol360"
              className="h-16 w-16 shrink-0"
            />
            <div>
              <p className="text-2xl font-bold tracking-tight text-[#10243A]">
                Protokol<span className="text-[#16877F]">360</span>
              </p>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-600">
                Kurumsal Yönetim Platformu
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Kurumun tüm akışı, tek merkezde.
              </p>
            </div>
          </div>
          <p className="text-base font-bold text-[#10243A]">
            {activeInstitutionName}
          </p>
        </div>
        <div className="text-right text-xs text-slate-600">
          <p className="font-semibold text-[#10243A]">
            {activeTab === "operational"
              ? isManager
                ? "Kurumsal Özet ve Program Raporu"
                : "Sorumluluk Raporu"
              : activeTab === "logs"
                ? "İşlem ve Denetim Kayıtları"
                : "Kullanıcı Aktiflik Saatleri"}
          </p>
          <p className="mt-0.5">
            Hazırlayan:{" "}
            {[user?.first_name, user?.last_name].filter(Boolean).join(" ") ||
              user?.username}
          </p>
          {(dateFrom || dateTo) && (
            <p className="mt-0.5">
              Dönem: {dateFrom || "Başlangıç"} – {dateTo || "Bugün"}
            </p>
          )}
        </div>
      </div>

      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-[#16877F]">Analiz</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#10243A]">
            Raporlar
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            {isSystemAdmin
              ? "Tüm kurumların operasyonel istatistiklerini, işlem geçmişini ve kullanıcı aktiflik saatlerini takip edin."
              : isManager
                ? `${user?.institution_name ?? "Kurumunuz"} için tüm operasyonel raporları, işlem geçmişini ve aktiflik saatlerini takip edin.`
                : "Kendi sorumluluk kapsamınızdaki görev, not, arama ve işlem kayıtlarınızı raporlayın."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {(activeTab === "logs" || activeTab === "operational") && (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={isExporting}
                onClick={() => void handleExport("xlsx")}
                className="gap-2"
              >
                <FileSpreadsheet className="size-4 text-emerald-700" aria-hidden="true" />
                {isExporting ? "Hazırlanıyor..." : "Excel İndir"}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={isExporting}
                onClick={() => void handleExport("csv")}
                className="gap-2"
              >
                <Download className="size-4" aria-hidden="true" />
                CSV İndir
              </Button>
            </>
          )}
          <Button
            type="button"
            variant="outline"
            onClick={handlePrintReport}
            className="gap-2"
          >
            <Printer className="size-4" aria-hidden="true" />
            PDF / Yazdır
          </Button>
        </div>
      </header>

      <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 shadow-xs print:hidden">
        <button
          type="button"
          onClick={() => setActiveTab("operational")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === "operational"
              ? "bg-[#18243A] text-white"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <BarChart3 className="size-4" aria-hidden="true" />
          {isManager ? "Kurumsal Özet Rapor" : "Sorumluluk Raporum"}
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab("logs");
            setPage(1);
          }}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === "logs"
              ? "bg-[#18243A] text-white"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <FileSpreadsheet className="size-4" aria-hidden="true" />
          {isManager ? "İşlem ve Denetim Kayıtları" : "Kendi İşlem Kayıtlarım"}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("activity")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === "activity"
              ? "bg-[#18243A] text-white"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Activity className="size-4" aria-hidden="true" />
          {isManager ? "Kullanıcı Aktiflik Saatleri" : "Aktiflik Özeti"}
        </button>
      </div>

      <Card className="border-slate-200/80 shadow-sm print:hidden">
        <CardContent className="space-y-4 pt-6">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-semibold text-slate-500">
              Dönem:
            </span>
            {(
              [
                { id: "today", label: "Bugün" },
                { id: "this_week", label: "Bu Hafta" },
                { id: "this_month", label: "Bu Ay" },
                { id: "next_7", label: "Gelecek 7 Gün" },
                { id: "next_30", label: "Gelecek 30 Gün" },
                { id: "past_30", label: "Geçmiş 30 Gün" },
                { id: "all", label: "Tüm Tarihler" },
              ] as const
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  activePreset === preset.id
                    ? "border-[#18243A] bg-[#18243A] text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          {activeTab === "logs" && (
            <div className="relative lg:col-span-2">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Kullanıcı, kayıt, açıklama veya IP ara..."
                className="pl-9"
              />
            </div>
          )}

          {activeTab === "logs" && (
            <select
              aria-label="İşlem Türü"
              value={actionFilter}
              onChange={(e) => {
                setActionFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800"
            >
              <option value="">Tüm İşlemler</option>
              <option value="login">Giriş</option>
              <option value="create">Oluşturma</option>
              <option value="update">Güncelleme</option>
              <option value="delete">Silme</option>
            </select>
          )}

          {activeTab === "logs" && (
            <select
              aria-label="Modül"
              value={modelFilter}
              onChange={(e) => {
                setModelFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800"
            >
              <option value="">Tüm Modüller</option>
              {MODEL_OPTIONS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          )}

          {isSystemAdmin && (
            <select
              aria-label="Kurum"
              value={institutionFilter}
              onChange={(e) => {
                setInstitutionFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800"
            >
              <option value="">Tüm Kurumlar</option>
              {institutions.map((inst) => (
                <option key={inst.id} value={String(inst.id)}>
                  {inst.name}
                </option>
              ))}
            </select>
          )}

          <Input
            type="date"
            aria-label="Başlangıç tarihi"
            value={dateFrom}
            onChange={(e) => {
              setActivePreset("custom");
              setDateFrom(e.target.value);
              setPage(1);
            }}
          />
          <Input
            type="date"
            aria-label="Bitiş tarihi"
            value={dateTo}
            onChange={(e) => {
              setActivePreset("custom");
              setDateTo(e.target.value);
              setPage(1);
            }}
          />
          </div>
        </CardContent>
      </Card>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {errorMessage}
        </div>
      )}

      {activeTab === "operational" ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card className="border-slate-200/80 shadow-sm">
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#16877F]">
                  <CalendarDays className="size-4" aria-hidden="true" />
                  Toplantı & Etkinlik
                </CardDescription>
                <CardTitle className="text-3xl font-bold text-[#10243A]">
                  {operational?.meetings.total ?? 0}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-xs text-slate-600">
                <p>
                  {operational?.meetings.meetings_count ?? 0} toplantı •{" "}
                  {operational?.meetings.events_count ?? 0} etkinlik
                </p>
                <p>
                  Planlanan: {operational?.meetings.planned ?? 0} • Tamamlanan:{" "}
                  {operational?.meetings.completed ?? 0}
                </p>
              </CardContent>
            </Card>

            <Card className="border-slate-200/80 shadow-sm">
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-sky-700">
                  <CheckSquare className="size-4" aria-hidden="true" />
                  {isManager ? "Kurum Görevleri" : "Görevlerim"}
                </CardDescription>
                <CardTitle className="text-3xl font-bold text-[#10243A]">
                  {operational?.tasks.total ?? 0}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-xs text-slate-600">
                <p>
                  Bekleyen: {operational?.tasks.pending ?? 0} • Devam eden:{" "}
                  {operational?.tasks.in_progress ?? 0}
                </p>
                <p>
                  Tamamlanan: {operational?.tasks.completed ?? 0} • Geciken:{" "}
                  <span className="font-semibold text-red-600">
                    {operational?.tasks.overdue ?? 0}
                  </span>
                </p>
              </CardContent>
            </Card>

            <Card className="border-slate-200/80 shadow-sm">
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-amber-700">
                  <StickyNote className="size-4" aria-hidden="true" />
                  {isManager ? "Notlar ve Hatırlatmalar" : "Eklediğim Notlar"}
                </CardDescription>
                <CardTitle className="text-3xl font-bold text-[#10243A]">
                  {operational?.notes.total ?? 0}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-xs text-slate-600">
                <p>
                  Açık: {operational?.notes.open ?? 0} • Kapatılan:{" "}
                  {operational?.notes.resolved ?? 0}
                </p>
                <p>
                  Acil bekleyen:{" "}
                  <span className="font-semibold text-amber-800">
                    {operational?.notes.urgent ?? 0}
                  </span>
                </p>
              </CardContent>
            </Card>

            <Card className="border-slate-200/80 shadow-sm">
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-700">
                  <PhoneCall className="size-4" aria-hidden="true" />
                  {isManager ? "Kurum Aramaları" : "Kaydettiğim Aramalar"}
                </CardDescription>
                <CardTitle className="text-3xl font-bold text-[#10243A]">
                  {operational?.calls.total ?? 0}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-xs text-slate-600">
                <p>
                  Gelen: {operational?.calls.incoming ?? 0} • Giden:{" "}
                  {operational?.calls.outgoing ?? 0}
                </p>
                <p>
                  Geri aranacak: {operational?.calls.callback ?? 0} • Tamamlanan:{" "}
                  {operational?.calls.completed ?? 0}
                </p>
              </CardContent>
            </Card>
          </div>

          <Card className="border-slate-200/80 shadow-sm">
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">
                  Program ve Plan Listesi
                </CardTitle>
                <CardDescription>
                  Seçili tarih aralığındaki toplantı, etkinlik, son tarihli görev
                  ve hatırlatmaların kronolojik listesi.
                </CardDescription>
              </div>
              <select
                aria-label="Plan türü"
                value={scheduleTypeFilter}
                onChange={(e) =>
                  setScheduleTypeFilter(
                    e.target.value as "all" | ScheduleReportItem["type"]
                  )
                }
                className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800 print:hidden"
              >
                <option value="all">Tüm Kayıtlar</option>
                <option value="meeting">Toplantı</option>
                <option value="event">Etkinlik</option>
                <option value="task">Görev</option>
                <option value="note">Not / Hatırlatma</option>
              </select>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tarih</TableHead>
                    <TableHead>Saat</TableHead>
                    <TableHead>Tür</TableHead>
                    <TableHead>Başlık</TableHead>
                    <TableHead>Durum</TableHead>
                    <TableHead>Detay / Sorumlu</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(() => {
                    const rows = (operational?.schedule_items ?? []).filter(
                      (item) =>
                        scheduleTypeFilter === "all" ||
                        item.type === scheduleTypeFilter
                    );
                    if (rows.length === 0) {
                      return (
                        <TableRow>
                          <TableCell
                            colSpan={6}
                            className="py-8 text-center text-slate-500"
                          >
                            Seçili dönem için planlanmış kayıt bulunmuyor.
                          </TableCell>
                        </TableRow>
                      );
                    }
                    return rows.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="whitespace-nowrap text-xs text-slate-600">
                          {new Date(`${item.date}T00:00:00`).toLocaleDateString(
                            "tr-TR"
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs font-medium text-slate-700">
                          {item.time || "—"}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs font-semibold text-[#16877F]">
                          {item.type_label}
                        </TableCell>
                        <TableCell className="font-medium text-slate-900">
                          {item.title}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-slate-600">
                          {item.status_label}
                        </TableCell>
                        <TableCell className="text-xs text-slate-600">
                          {item.detail}
                        </TableCell>
                      </TableRow>
                    ));
                  })()}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {isManager && (
            <Card className="border-slate-200/80 shadow-sm">
              <CardHeader>
                <CardTitle className="text-base">
                  Personel Bazlı Görev Dağılımı
                </CardTitle>
                <CardDescription>
                  Kurum içindeki kullanıcılara atanan görevlerin durum dağılımı.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Kullanıcı</TableHead>
                      <TableHead>Toplam</TableHead>
                      <TableHead>Beklemede</TableHead>
                      <TableHead>Devam Ediyor</TableHead>
                      <TableHead>Tamamlandı</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {operational && operational.task_breakdown.length > 0 ? (
                      operational.task_breakdown.map((row) => (
                        <TableRow key={row.user_name}>
                          <TableCell className="font-medium text-slate-900">
                            {row.user_name}
                          </TableCell>
                          <TableCell>{row.total}</TableCell>
                          <TableCell>{row.pending}</TableCell>
                          <TableCell>{row.in_progress}</TableCell>
                          <TableCell className="font-semibold text-emerald-700">
                            {row.completed}
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell
                          colSpan={5}
                          className="py-8 text-center text-slate-500"
                        >
                          Seçili aralıkta görev kaydı bulunmuyor.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </div>
      ) : activeTab === "logs" ? (
        <Card className="border-slate-200/80 shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">
              {isManager ? "İşlem Geçmişi" : "Kendi İşlem Geçmişim"}
            </CardTitle>
            <CardDescription>
              Her kaydın kim tarafından, ne zaman ve hangi IP adresinden
              yapıldığını gösterir.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tarih / Saat</TableHead>
                  <TableHead>Kullanıcı</TableHead>
                  {isSystemAdmin && <TableHead>Kurum</TableHead>}
                  <TableHead>İşlem</TableHead>
                  <TableHead>Modül</TableHead>
                  <TableHead>Açıklama / Kayıt</TableHead>
                  <TableHead>IP Adresi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell
                      colSpan={isSystemAdmin ? 7 : 6}
                      className="py-8 text-center text-slate-500"
                    >
                      Kayıtlar yükleniyor...
                    </TableCell>
                  </TableRow>
                ) : logs.length > 0 ? (
                  logs.map((item) => {
                    const meta = ACTION_META[item.action] ?? {
                      label: item.action,
                      badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
                    };
                    return (
                      <TableRow key={item.id}>
                        <TableCell className="whitespace-nowrap text-xs text-slate-600">
                          {formatDateTime(item.created_at)}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-slate-900">
                            {item.user_name}
                          </div>
                          {item.user_email && (
                            <div className="text-xs text-slate-500">
                              {item.user_email}
                            </div>
                          )}
                        </TableCell>
                        {isSystemAdmin && (
                          <TableCell className="text-sm text-slate-600">
                            {item.institution_name || "—"}
                          </TableCell>
                        )}
                        <TableCell>
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-sm text-slate-700">
                          {item.model_name}
                        </TableCell>
                        <TableCell className="max-w-md text-sm text-slate-700">
                          <div className="truncate font-medium">
                            {item.description || item.object_repr || "—"}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap font-mono text-xs text-slate-600">
                          {item.ip_address || "—"}
                        </TableCell>
                      </TableRow>
                    );
                  })
                ) : (
                  <TableRow>
                    <TableCell
                      colSpan={isSystemAdmin ? 7 : 6}
                      className="py-8 text-center text-slate-500"
                    >
                      Filtrelere uygun denetim kaydı bulunamadı.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <PaginationControls
              page={page}
              pageSize={20}
              totalCount={totalCount}
              onPageChange={setPage}
            />
          </CardContent>
        </Card>
      ) : (
        <Card className="border-slate-200/80 shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">
              {isManager
                ? "Kullanıcı Aktiflik Saatleri ve IP Özeti"
                : "Kendi Aktiflik Saatlerim ve IP Özeti"}
            </CardTitle>
            <CardDescription>
              İlk ve son işlem saatlerini, toplam işlem sayısını ve kullanılan
              IP adreslerini görüntüler.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Kullanıcı</TableHead>
                  <TableHead>Rol</TableHead>
                  {isSystemAdmin && <TableHead>Kurum</TableHead>}
                  <TableHead>Aktif Saat Aralığı</TableHead>
                  <TableHead>Son Görülme</TableHead>
                  <TableHead>İşlem / Giriş</TableHead>
                  <TableHead>IP Adresleri</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell
                      colSpan={isSystemAdmin ? 7 : 6}
                      className="py-8 text-center text-slate-500"
                    >
                      Aktiflik özeti yükleniyor...
                    </TableCell>
                  </TableRow>
                ) : activityRows.length > 0 ? (
                  activityRows.map((row) => (
                    <TableRow key={row.user_id}>
                      <TableCell>
                        <div className="font-medium text-slate-900">
                          {row.user_name}
                        </div>
                        <div className="text-xs text-slate-500">
                          {row.username}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-slate-700">
                        {row.role || "—"}
                      </TableCell>
                      {isSystemAdmin && (
                        <TableCell className="text-sm text-slate-600">
                          {row.institution_name || "—"}
                        </TableCell>
                      )}
                      <TableCell className="whitespace-nowrap text-xs text-slate-700">
                        {formatTimeRange(row.first_activity, row.last_activity)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-slate-600">
                        {formatDateTime(row.last_seen_at)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm text-slate-700">
                        <span className="font-semibold">{row.total_actions}</span>{" "}
                        işlem •{" "}
                        <span className="text-slate-500">
                          {row.login_count} giriş
                        </span>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-slate-600">
                        {row.ip_addresses.length > 0
                          ? row.ip_addresses.join(", ")
                          : "—"}
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell
                      colSpan={isSystemAdmin ? 7 : 6}
                      className="py-8 text-center text-slate-500"
                    >
                      Kullanıcı aktivite kaydı bulunamadı.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
