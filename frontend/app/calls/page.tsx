"use client";

import axios from "axios";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { canManageOperationsRole } from "@/services/users";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Pencil,
  Phone,
  PhoneIncoming,
  PhoneOutgoing,
  Plus,
  Printer,
  Search,
  Trash2,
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { useCurrentUser } from "@/components/layout/current-user-context";
import { clearAuthTokens, isAuthenticated } from "@/lib/auth";
import { formatPhoneNumber } from "@/lib/phone";
import { openPrintableReportTab } from "@/lib/print-report";
import { type ExportFormat } from "@/services/auditlogs";
import {
  completeCallLog,
  createCallLog,
  deleteCallLog,
  downloadCallsReport,
  getCallsPage,
  updateCallLog,
  type CallLog,
  type CallLogPayload,
  type CallStatus,
  type CallType,
} from "@/services/calls";
import { getContacts, type Contact } from "@/services/contacts";

function toLocalInputValue(iso: string | null) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function getStatusLabel(status: CallStatus) {
  switch (status) {
    case "callback":
      return "Geri Aranacak";
    case "pending":
      return "Bekliyor";
    case "completed":
      return "Tamamlandı";
  }
}

function getStatusClass(status: CallStatus) {
  switch (status) {
    case "callback":
      return "bg-amber-50 text-amber-800 border-amber-200";
    case "pending":
      return "bg-sky-50 text-sky-800 border-sky-200";
    case "completed":
      return "bg-emerald-50 text-emerald-800 border-emerald-200";
  }
}

type CallSortField =
  | "contact__first_name"
  | "call_type"
  | "subject"
  | "created_at"
  | "status";
type SortDirection = "asc" | "desc";

function getCallOrderingParam(
  field: CallSortField,
  direction: SortDirection
): string {
  return `${direction === "desc" ? "-" : ""}${field}`;
}

export default function CallsPage() {
  const router = useRouter();
  const { user } = useCurrentUser();

  const [calls, setCalls] = useState<CallLog[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalCount, setTotalCount] = useState(0);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sortField, setSortField] = useState<CallSortField>("created_at");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [isExporting, setIsExporting] = useState(false);
  const [exportFeedback, setExportFeedback] = useState<{
    text: string;
    tone: "success" | "error";
  } | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [actionId, setActionId] = useState<number | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCall, setEditingCall] = useState<CallLog | null>(null);
  const [contactId, setContactId] = useState("");
  const [callType, setCallType] = useState<CallType>("incoming");
  const [callStatus, setCallStatus] = useState<CallStatus>("callback");
  const [subject, setSubject] = useState("");
  const [note, setNote] = useState("");
  const [callbackAt, setCallbackAt] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const canManage = canManageOperationsRole(user?.role);

  const refreshCalls = useCallback(async () => {
    const res = await getCallsPage({
      page,
      page_size: pageSize,
      search: search.trim() || undefined,
      call_type: typeFilter !== "all" ? (typeFilter as CallType) : undefined,
      status: statusFilter !== "all" ? (statusFilter as CallStatus) : undefined,
      ordering: getCallOrderingParam(sortField, sortDirection),
    });
    setCalls(res.results);
    setTotalCount(res.count);
  }, [page, pageSize, search, typeFilter, statusFilter, sortField, sortDirection]);

  useEffect(() => {
    if (!isAuthenticated()) {
      router.replace("/auth/login");
      return;
    }

    let isMounted = true;
    Promise.all([
      getCallsPage({
        page,
        page_size: pageSize,
        search: search.trim() || undefined,
        call_type: typeFilter !== "all" ? (typeFilter as CallType) : undefined,
        status:
          statusFilter !== "all" ? (statusFilter as CallStatus) : undefined,
        ordering: getCallOrderingParam(sortField, sortDirection),
      }),
      getContacts(),
    ])
      .then(([callsRes, contactsRes]) => {
        if (!isMounted) return;
        setCalls(callsRes.results);
        setTotalCount(callsRes.count);
        setContacts(contactsRes);
        setErrorMessage("");
      })
      .catch((error: unknown) => {
        if (!isMounted) return;
        if (axios.isAxiosError(error) && error.response?.status === 401) {
          clearAuthTokens();
          router.replace("/auth/login");
          return;
        }
        setErrorMessage("Arama kayıtları yüklenemedi.");
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [page, pageSize, search, typeFilter, statusFilter, sortField, sortDirection, router]);

  function openCreate() {
    setEditingCall(null);
    setContactId(contacts[0]?.id ? String(contacts[0].id) : "");
    setCallType("incoming");
    setCallStatus("callback");
    setSubject("");
    setNote("");
    setCallbackAt("");
    setFormError("");
    setIsFormOpen(true);
  }

  function openEdit(call: CallLog) {
    setEditingCall(call);
    setContactId(String(call.contact));
    setCallType(call.call_type);
    setCallStatus(call.status);
    setSubject(call.subject ?? "");
    setNote(call.note ?? "");
    setCallbackAt(toLocalInputValue(call.callback_at));
    setFormError("");
    setIsFormOpen(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!contactId) {
      setFormError("Rehberden bir kişi seçmelisiniz.");
      return;
    }
    setIsSaving(true);
    setFormError("");

    const payload: CallLogPayload = {
      contact: Number(contactId),
      call_type: callType,
      status: callStatus,
      subject: subject.trim() || null,
      note: note.trim() || null,
      callback_at:
        callStatus === "callback" && callbackAt
          ? new Date(callbackAt).toISOString()
          : null,
    };

    try {
      if (editingCall) {
        await updateCallLog(editingCall.id, payload);
      } else {
        await createCallLog(payload);
      }
      setIsFormOpen(false);
      await refreshCalls();
    } catch {
      setFormError("Arama kaydı kaydedilemedi.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleStatusChange(call: CallLog, nextStatus: CallStatus) {
    if (call.status === nextStatus) {
      return;
    }
    setActionId(call.id);
    try {
      const updated = await updateCallLog(call.id, { status: nextStatus });
      setCalls((current) =>
        current.map((item) => (item.id === updated.id ? updated : item))
      );
    } finally {
      setActionId(null);
    }
  }

  async function handleComplete(call: CallLog) {
    setActionId(call.id);
    try {
      await completeCallLog(call.id);
      await refreshCalls();
    } finally {
      setActionId(null);
    }
  }

  async function handleDelete(call: CallLog) {
    setActionId(call.id);
    try {
      await deleteCallLog(call.id);
      await refreshCalls();
    } finally {
      setActionId(null);
    }
  }

  function handleSort(field: CallSortField) {
    if (sortField === field) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection(field === "created_at" ? "desc" : "asc");
    }
    setPage(1);
  }

  function renderSortIcon(field: CallSortField) {
    if (sortField !== field) {
      return <ArrowUpDown aria-hidden="true" className="size-3.5 text-slate-400" />;
    }
    return sortDirection === "asc" ? (
      <ArrowUp aria-hidden="true" className="size-3.5 text-[#16877F]" />
    ) : (
      <ArrowDown aria-hidden="true" className="size-3.5 text-[#16877F]" />
    );
  }

  const callFilterParams = {
    search: search.trim() || undefined,
    call_type: typeFilter !== "all" ? (typeFilter as CallType) : undefined,
    status: statusFilter !== "all" ? (statusFilter as CallStatus) : undefined,
    ordering: getCallOrderingParam(sortField, sortDirection),
  };

  async function handleExport(format: ExportFormat) {
    setIsExporting(true);
    setExportFeedback(null);
    try {
      await downloadCallsReport(callFilterParams, format);
      setExportFeedback({
        text: `Arama kayıtları ${format === "xlsx" ? "Excel (.xlsx)" : "CSV"} olarak indirildi.`,
        tone: "success",
      });
    } catch {
      setExportFeedback({
        text: "Arama raporu indirilemedi.",
        tone: "error",
      });
    } finally {
      setIsExporting(false);
    }
  }

  async function handlePrintCalls() {
    setExportFeedback(null);
    try {
      const records = await getCallsPage({
        page: 1,
        page_size: 200,
        ...callFilterParams,
      });
      const preparedBy =
        [user?.first_name, user?.last_name].filter(Boolean).join(" ") ||
        user?.username ||
        "Kullanıcı";
      const typeLabel =
        typeFilter === "incoming"
          ? "Gelen Aramalar"
          : typeFilter === "outgoing"
            ? "Giden Aramalar"
            : "Tüm Aramalar";
      const statusLabel =
        statusFilter !== "all"
          ? `Durum: ${getStatusLabel(statusFilter as CallStatus)}`
          : "";
      const opened = openPrintableReportTab({
        title: "Arama Kayıtları Raporu",
        institutionName: user?.institution_name ?? "Protokol360",
        institutionLogoUrl: user?.institution_logo ?? null,
        preparedBy,
        dateRangeLabel: [
          typeLabel,
          statusLabel,
          search.trim() ? `Arama: ${search.trim()}` : "",
        ]
          .filter(Boolean)
          .join(" • "),
        sections: [
          {
            heading: `Çağrı Geçmişi (${records.count} kayıt)`,
            headers: [
              "Kişi",
              "Telefon",
              "Tür",
              "Konu",
              "Not",
              "Tarih",
              "Geri Arama",
              "Durum",
            ],
            rows: records.results.map((call) => [
              call.contact_name ?? "Kişi",
              formatPhoneNumber(call.contact_phone) || "—",
              call.call_type === "incoming" ? "Gelen" : "Giden",
              call.subject || "—",
              call.note || "—",
              new Date(call.created_at).toLocaleString("tr-TR", {
                dateStyle: "short",
                timeStyle: "short",
              }),
              call.callback_at
                ? new Date(call.callback_at).toLocaleString("tr-TR", {
                    dateStyle: "short",
                    timeStyle: "short",
                  })
                : "—",
              getStatusLabel(call.status),
            ]),
          },
        ],
      });
      if (!opened) {
        setExportFeedback({
          text: "Açılır pencere engellendi; lütfen tarayıcı izinlerini kontrol edin.",
          tone: "error",
        });
      }
    } catch {
      setExportFeedback({
        text: "Yazdırılabilir arama raporu hazırlanamadı.",
        tone: "error",
      });
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-semibold text-[#16877F]">İletişim Trafiği</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#10243A]">
            Arama Kayıtları
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Gelen/giden telefon trafiği, arama notları ve geri arama takibi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-600 shadow-sm">
            <Phone aria-hidden="true" className="size-4 text-[#16877F]" />
            {totalCount.toLocaleString("tr-TR")} kayıt
          </div>
          <Button
            type="button"
            variant="outline"
            disabled={isExporting}
            onClick={() => void handleExport("xlsx")}
            className="gap-1.5"
          >
            <FileSpreadsheet className="size-4 text-emerald-700" aria-hidden="true" />
            Excel İndir
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={isExporting}
            onClick={() => void handleExport("csv")}
            className="gap-1.5"
          >
            <Download className="size-4" aria-hidden="true" />
            CSV İndir
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => void handlePrintCalls()}
            className="gap-1.5"
          >
            <Printer className="size-4" aria-hidden="true" />
            PDF / Yazdır
          </Button>
          {canManage && (
            <Button onClick={openCreate}>
              <Plus className="mr-2 size-4" />
              Yeni Arama Kaydı
            </Button>
          )}
        </div>
      </header>

      {exportFeedback && (
        <p
          role="status"
          className={`rounded-xl border px-4 py-2.5 text-sm ${
            exportFeedback.tone === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {exportFeedback.text}
        </p>
      )}

      <Card className="overflow-hidden border-slate-200/80 shadow-sm">
        <CardHeader className="border-b border-teal-100/80 bg-gradient-to-r from-teal-50/80 via-white to-slate-50/70 pb-4">
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
                  <Phone className="size-4 text-[#16877F]" />
                  Hızlı Arama ve Çağrı Geçmişi
                </CardTitle>
                <CardDescription>
                  Toplam {totalCount.toLocaleString("tr-TR")} kayıt
                </CardDescription>
              </div>
              {(search || typeFilter !== "all" || statusFilter !== "all") && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setTypeFilter("all");
                    setStatusFilter("all");
                    setPage(1);
                  }}
                  className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-teal-300 hover:text-teal-700"
                >
                  Filtreleri Temizle
                </button>
              )}
            </div>

            <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#16877F]" />
                <Input
                  aria-label="Aramalarda ara"
                  className="h-11 rounded-xl border-2 border-teal-200/90 bg-white pl-10 text-sm shadow-xs placeholder:text-slate-400 focus-visible:border-[#16877F] focus-visible:ring-teal-500/20"
                  placeholder="Çağrılarda ara: Kişi, telefon, konu veya not..."
                  type="search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Arama türü"
                  value={typeFilter}
                  onChange={(e) => {
                    setTypeFilter(e.target.value);
                    setPage(1);
                  }}
                  className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus-visible:border-[#16877F]"
                >
                  <option value="all">Tüm Aramalar</option>
                  <option value="incoming">Gelen Arama</option>
                  <option value="outgoing">Giden Arama</option>
                </select>

                <select
                  aria-label="Arama durumu"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus-visible:border-[#16877F]"
                >
                  <option value="all">Tüm Durumlar</option>
                  <option value="callback">Geri Aranacak</option>
                  <option value="pending">Bekliyor</option>
                  <option value="completed">Tamamlandı</option>
                </select>
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent className="px-0 pb-0">
          {errorMessage && (
            <div
              className="mx-6 mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
              role="alert"
            >
              {errorMessage}
            </div>
          )}

          {isLoading ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Arama kayıtları yükleniyor...
            </p>
          ) : calls.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">
              Kriterlere uygun arama kaydı bulunamadı.
            </p>
          ) : (
            <Table className="min-w-[860px] text-left">
              <TableHeader className="border-y border-slate-200 bg-slate-100/90">
                <TableRow className="divide-x divide-slate-200/70 hover:bg-transparent">
                  <TableHead className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600" scope="col">
                    <button
                      type="button"
                      onClick={() => handleSort("contact__first_name")}
                      className="inline-flex cursor-pointer items-center gap-1.5 hover:text-slate-900"
                    >
                      Kişi / Telefon
                      {renderSortIcon("contact__first_name")}
                    </button>
                  </TableHead>
                  <TableHead className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600" scope="col">
                    <button
                      type="button"
                      onClick={() => handleSort("call_type")}
                      className="inline-flex cursor-pointer items-center gap-1.5 hover:text-slate-900"
                    >
                      Tür
                      {renderSortIcon("call_type")}
                    </button>
                  </TableHead>
                  <TableHead className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600" scope="col">
                    <button
                      type="button"
                      onClick={() => handleSort("subject")}
                      className="inline-flex cursor-pointer items-center gap-1.5 hover:text-slate-900"
                    >
                      Konu / Not
                      {renderSortIcon("subject")}
                    </button>
                  </TableHead>
                  <TableHead className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600" scope="col">
                    <button
                      type="button"
                      onClick={() => handleSort("created_at")}
                      className="inline-flex cursor-pointer items-center gap-1.5 hover:text-slate-900"
                    >
                      Tarih / Geri Arama
                      {renderSortIcon("created_at")}
                    </button>
                  </TableHead>
                  <TableHead className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600" scope="col">
                    <button
                      type="button"
                      onClick={() => handleSort("status")}
                      className="inline-flex cursor-pointer items-center gap-1.5 hover:text-slate-900"
                    >
                      Durum
                      {renderSortIcon("status")}
                    </button>
                  </TableHead>
                  {canManage && (
                    <TableHead className="px-4 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider text-slate-600" scope="col">
                      İşlemler
                    </TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {calls.map((call) => (
                  <TableRow
                    key={call.id}
                    className="divide-x divide-slate-100 border-b border-slate-100 transition-colors even:bg-slate-50/60 hover:bg-teal-50/40"
                  >
                    <TableCell className="px-4 py-1.5 leading-tight">
                      {canManage ? (
                        <button
                          type="button"
                          onClick={() => openEdit(call)}
                          className="cursor-pointer text-left text-[13px] font-semibold text-slate-800 transition-colors hover:text-[#16877F] hover:underline focus-visible:outline-none focus-visible:underline"
                        >
                          {call.contact_name ?? "Kişi"}
                        </button>
                      ) : (
                        <div className="text-[13px] font-semibold text-slate-800">
                          {call.contact_name ?? "Kişi"}
                        </div>
                      )}
                      {call.contact_phone && (
                        <a
                          href={`tel:${call.contact_phone.replace(/\s+/g, "")}`}
                          className="block text-[11px] tabular-nums text-slate-500 hover:text-[#16877F] hover:underline"
                        >
                          {formatPhoneNumber(call.contact_phone)}
                        </a>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap px-3 py-1.5">
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-700">
                        {call.call_type === "incoming" ? (
                          <>
                            <PhoneIncoming className="size-3.5 text-[#16877F]" />
                            Gelen
                          </>
                        ) : (
                          <>
                            <PhoneOutgoing className="size-3.5 text-slate-500" />
                            Giden
                          </>
                        )}
                      </span>
                    </TableCell>
                    <TableCell
                      className="max-w-xs px-3 py-1.5 leading-tight"
                      title={
                        [call.subject, call.note].filter(Boolean).join(" — ") ||
                        undefined
                      }
                    >
                      <div className="truncate text-xs font-medium text-slate-800">
                        {call.subject || "—"}
                      </div>
                      {call.note && (
                        <p className="truncate text-[11px] text-slate-500">
                          {call.note}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap px-3 py-1.5 text-xs tabular-nums text-slate-600 leading-tight">
                      <div>
                        {new Date(call.created_at).toLocaleString("tr-TR", {
                          dateStyle: "short",
                          timeStyle: "short",
                        })}
                      </div>
                      {call.callback_at && (
                        <div className="text-[11px] font-medium text-amber-700">
                          Geri ara:{" "}
                          {new Date(call.callback_at).toLocaleString("tr-TR", {
                            dateStyle: "short",
                            timeStyle: "short",
                          })}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap px-3 py-1.5">
                      {canManage ? (
                        <select
                          aria-label={`${call.contact_name ?? "Kişi"} arama durumu`}
                          disabled={actionId === call.id}
                          value={call.status}
                          onChange={(event) =>
                            void handleStatusChange(
                              call,
                              event.target.value as CallStatus
                            )
                          }
                          className={`cursor-pointer rounded-md border px-2 py-0.5 text-[11px] font-medium outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 ${getStatusClass(
                            call.status
                          )}`}
                        >
                          <option value="callback">Geri Aranacak</option>
                          <option value="pending">Bekliyor</option>
                          <option value="completed">Tamamlandı</option>
                        </select>
                      ) : (
                        <span
                          className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-medium ${getStatusClass(
                            call.status
                          )}`}
                        >
                          {getStatusLabel(call.status)}
                        </span>
                      )}
                    </TableCell>
                    {canManage && (
                      <TableCell className="px-4 py-1.5 text-right">
                        <div className="inline-flex items-center gap-0.5">
                          {call.status !== "completed" && (
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              className="size-7"
                              disabled={actionId === call.id}
                              onClick={() => void handleComplete(call)}
                              title="Tamamlandı olarak işaretle"
                            >
                              <CheckCircle2 className="size-3.5 text-emerald-700" />
                            </Button>
                          )}
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            className="size-7"
                            disabled={actionId === call.id}
                            onClick={() => openEdit(call)}
                            title="Düzenle"
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            className="size-7 text-red-600 hover:text-red-700"
                            disabled={actionId === call.id}
                            onClick={() => void handleDelete(call)}
                            title="Sil"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-6 py-3">
            <p className="text-xs text-slate-500">
              {totalCount.toLocaleString("tr-TR")} kayıt
            </p>
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <span>Sayfa başına:</span>
              <select
                aria-label="Sayfa başına gösterilecek kayıt sayısı"
                className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
                value={pageSize}
                onChange={(event) => {
                  setPageSize(Number(event.target.value));
                  setPage(1);
                }}
              >
                <option value={10}>10 kayıt</option>
                <option value={20}>20 kayıt</option>
                <option value={50}>50 kayıt</option>
                <option value={100}>100 kayıt</option>
              </select>
            </label>
          </div>
          <PaginationControls
            page={page}
            pageSize={pageSize}
            totalCount={totalCount}
            onPageChange={setPage}
          />
        </CardContent>
      </Card>

      <Dialog
        open={isFormOpen}
        onOpenChange={(open) => !isSaving && setIsFormOpen(open)}
      >
        <DialogContent className="sm:max-w-lg" showCloseButton={!isSaving}>
          <DialogHeader>
            <DialogTitle>
              {editingCall ? "Arama Kaydını Düzenle" : "Yeni Arama Kaydı"}
            </DialogTitle>
            <DialogDescription>
              Rehberdeki kişiyle yapılan telefon görüşmesi bilgilerini kaydedin.
            </DialogDescription>
          </DialogHeader>

          <form className="space-y-3.5" onSubmit={(e) => void handleSubmit(e)}>
            <div className="space-y-3 rounded-2xl border border-teal-200/80 bg-teal-50/30 p-3.5">
              <div className="space-y-1.5">
                <label
                  htmlFor="call-contact"
                  className="text-sm font-medium text-slate-800"
                >
                  Kişi
                </label>
                <select
                  id="call-contact"
                  required
                  value={contactId}
                  onChange={(e) => setContactId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
                >
                  <option value="">Kişi seçin</option>
                  {contacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {[c.first_name, c.last_name].filter(Boolean).join(" ")}
                      {c.title ? ` (${c.title})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="call-type"
                    className="text-sm font-medium text-slate-800"
                  >
                    Arama Türü
                  </label>
                  <select
                    id="call-type"
                    value={callType}
                    onChange={(e) => setCallType(e.target.value as CallType)}
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
                  >
                    <option value="incoming">Gelen Arama</option>
                    <option value="outgoing">Giden Arama</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="call-status"
                    className="text-sm font-medium text-slate-800"
                  >
                    Durum
                  </label>
                  <select
                    id="call-status"
                    value={callStatus}
                    onChange={(e) => {
                      const nextStatus = e.target.value as CallStatus;
                      setCallStatus(nextStatus);
                      if (nextStatus !== "callback") {
                        setCallbackAt("");
                      }
                    }}
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
                  >
                    <option value="callback">Geri Aranacak</option>
                    <option value="pending">Bekliyor</option>
                    <option value="completed">Tamamlandı</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="space-y-3 rounded-2xl border border-slate-200/90 bg-slate-50/70 p-3.5">
              <div className="space-y-1.5">
                <label
                  htmlFor="call-subject"
                  className="text-sm font-medium text-slate-800"
                >
                  Konu
                </label>
                <Input
                  id="call-subject"
                  className="bg-white"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Örn: Randevu talebi"
                />
              </div>

              {callStatus === "callback" && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="call-callback"
                    className="text-sm font-medium text-slate-800"
                  >
                    Geri Arama Zamanı
                  </label>
                  <Input
                    id="call-callback"
                    className="bg-white"
                    type="datetime-local"
                    value={callbackAt}
                    onChange={(e) => setCallbackAt(e.target.value)}
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="call-note"
                  className="text-sm font-medium text-slate-800"
                >
                  Not
                </label>
                <textarea
                  id="call-note"
                  rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Görüşme notları..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400"
                />
              </div>
            </div>

            {formError && (
              <p className="text-sm text-red-700" role="alert">
                {formError}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isSaving}
                onClick={() => setIsFormOpen(false)}
              >
                Vazgeç
              </Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving
                  ? "Kaydediliyor..."
                  : editingCall
                    ? "Güncelle"
                    : "Kaydet"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
