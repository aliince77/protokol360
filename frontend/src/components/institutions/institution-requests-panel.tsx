"use client";

import axios from "axios";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Inbox, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useStatusBar } from "@/components/layout/status-context";
import {
  approveInstitutionRequest,
  getInstitutionRequestsPage,
  rejectInstitutionRequest,
  type InstitutionRequest,
  type InstitutionRequestStatus,
} from "@/services/institutions";

interface InstitutionRequestsPanelProps {
  onApproved: () => void;
}

export function InstitutionRequestsPanel({
  onApproved,
}: InstitutionRequestsPanelProps) {
  const { setStatusMessage } = useStatusBar();
  const [requests, setRequests] = useState<InstitutionRequest[]>([]);
  const [statusFilter, setStatusFilter] =
    useState<InstitutionRequestStatus | "all">("pending");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [reloadTick, setReloadTick] = useState(0);
  const prevPendingIdsRef = useRef<Set<number> | null>(null);

  const loadRequests = useCallback(
    async (isBackground = false) => {
      try {
        const res = await getInstitutionRequestsPage({ status: statusFilter });
        setRequests(res.results);
        setErrorMessage("");
        if (statusFilter === "pending") {
          const nextIds = new Set(res.results.map((item) => item.id));
          if (
            isBackground &&
            prevPendingIdsRef.current &&
            res.results.some((item) => !prevPendingIdsRef.current?.has(item.id))
          ) {
            setStatusMessage("Yeni bir üyelik / kurum başvurusu geldi.", "info");
          }
          prevPendingIdsRef.current = nextIds;
        }
      } catch {
        if (!isBackground) {
          setErrorMessage("Üyelik talepleri yüklenemedi.");
        }
      }
    },
    [setStatusMessage, statusFilter]
  );

  useEffect(() => {
    const initialTimer = window.setTimeout(() => void loadRequests(false), 0);

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadRequests(true);
      }
    }, 15000);

    const handleFocusOrVisible = () => {
      if (document.visibilityState === "visible") {
        void loadRequests(true);
      }
    };

    window.addEventListener("focus", handleFocusOrVisible);
    document.addEventListener("visibilitychange", handleFocusOrVisible);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
      window.removeEventListener("focus", handleFocusOrVisible);
      document.removeEventListener("visibilitychange", handleFocusOrVisible);
    };
  }, [loadRequests, reloadTick]);

  async function handleApprove(item: InstitutionRequest) {
    setBusyId(item.id);
    setErrorMessage("");
    try {
      const approved = await approveInstitutionRequest(item.id);
      if (approved.email_warnings?.length) {
        setStatusMessage(approved.email_warnings.join(" "), "error");
      } else {
        setStatusMessage(
          `${item.organization_name} onaylandı ve yönetici hesabı e-posta ile bildirildi.`,
          "success"
        );
      }
      setReloadTick((t) => t + 1);
      onApproved();
    } catch (error: unknown) {
      if (
        axios.isAxiosError(error) &&
        typeof error.response?.data === "object" &&
        error.response.data
      ) {
        const firstMsg = Object.values(error.response.data)
          .flatMap((v) => (Array.isArray(v) ? v : [v]))
          .find((v): v is string => typeof v === "string");
        setErrorMessage(firstMsg || "Talep onaylanamadı.");
      } else {
        setErrorMessage("Talep onaylanamadı.");
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleReject(item: InstitutionRequest) {
    setBusyId(item.id);
    setErrorMessage("");
    try {
      await rejectInstitutionRequest(item.id);
      setStatusMessage(`${item.organization_name} başvurusu reddedildi.`, "info");
      setReloadTick((t) => t + 1);
    } catch {
      setErrorMessage("Talep reddedilemedi.");
    } finally {
      setBusyId(null);
    }
  }

  if (statusFilter === "pending" && requests.length === 0 && !errorMessage) {
    return null;
  }

  return (
    <Card
      className={
        statusFilter === "pending"
          ? "border-amber-200/80 bg-amber-50/40"
          : statusFilter === "approved"
            ? "border-sky-200/80 bg-sky-50/40"
            : "border-slate-200 bg-slate-50/60"
      }
    >
      <CardHeader className="pb-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Inbox className="size-4 text-amber-700" />
              Üyelik ve Kurum Başvuruları ({requests.length})
            </CardTitle>
            <CardDescription>
              Ön sayfadan başvuru yapan kurum, kuruluş veya şahısları onaylayarak
              sisteme dahil edebilirsiniz.
            </CardDescription>
          </div>
          <div className="flex gap-1.5">
            {(
              [
                { value: "pending", label: "Bekleyenler" },
                { value: "approved", label: "Onaylananlar" },
                { value: "rejected", label: "Reddedilenler" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setStatusFilter(tab.value)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                  statusFilter === tab.value
                    ? tab.value === "pending"
                      ? "border-amber-400 bg-amber-50 text-amber-800"
                      : tab.value === "approved"
                        ? "border-sky-400 bg-sky-50 text-sky-800"
                        : "border-slate-400 bg-white text-slate-800"
                    : "border-slate-200 bg-white/70 text-slate-600"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {errorMessage && (
          <p className="text-sm text-red-700" role="alert">
            {errorMessage}
          </p>
        )}

        {requests.length === 0 ? (
          <p className="text-sm text-slate-500">
            Bu filtrede başvuru kaydı bulunmuyor.
          </p>
        ) : (
          <div className="space-y-2.5">
            {requests.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900">
                      {item.organization_name}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                      {item.applicant_type_label}
                    </span>
                    <span className="text-xs text-slate-400">
                      {new Date(item.created_at).toLocaleString("tr-TR", {
                        dateStyle: "short",
                        timeStyle: "short",
                      })}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    Yetkili:{" "}
                    <strong>
                      {item.contact_first_name} {item.contact_last_name}
                    </strong>{" "}
                    {item.contact_title ? `(${item.contact_title})` : ""} •{" "}
                    {item.contact_phone} • {item.contact_email}
                  </p>
                  {item.notes && (
                    <p className="text-xs text-slate-500">Not: {item.notes}</p>
                  )}
                </div>

                {item.status === "pending" && (
                  <div className="flex shrink-0 gap-2">
                    <Button
                      size="sm"
                      disabled={busyId === item.id}
                      onClick={() => void handleApprove(item)}
                      className="gap-1 bg-[#16877F] text-white hover:bg-[#126f68]"
                    >
                      <Check className="size-3.5" />
                      Onayla ve Aç
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === item.id}
                      onClick={() => void handleReject(item)}
                      className="gap-1 text-red-700 hover:bg-red-50"
                    >
                      <X className="size-3.5" />
                      Reddet
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
