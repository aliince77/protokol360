"use client";

import { Building2, CheckCircle2, AlertTriangle, Info, XCircle } from "lucide-react";
import { useCurrentUser } from "./current-user-context";
import { useStatusBar, type StatusTone } from "./status-context";

const TONE_STYLES: Record<StatusTone, string> = {
  info: "text-teal-700",
  success: "text-emerald-700",
  warning: "text-amber-700",
  error: "text-red-700",
};

function StatusIcon({ tone }: { tone: StatusTone }) {
  if (tone === "success") {
    return <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600" aria-hidden="true" />;
  }
  if (tone === "warning") {
    return <AlertTriangle className="size-3.5 shrink-0 text-amber-600" aria-hidden="true" />;
  }
  if (tone === "error") {
    return <XCircle className="size-3.5 shrink-0 text-red-600" aria-hidden="true" />;
  }
  return <Info className="size-3.5 shrink-0 text-[#16877F]" aria-hidden="true" />;
}

export default function StatusBar() {
  const { user } = useCurrentUser();
  const { statusMessage, pageSummary } = useStatusBar();

  return (
    <div
      role="status"
      aria-live="polite"
      className="border-t border-slate-200/80 bg-slate-50/90 px-4 py-2 text-xs text-slate-600 sm:px-6 lg:px-8"
    >
      <div className="mx-auto flex w-full max-w-[1600px] flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <div className="flex min-w-0 items-center gap-2">
          {statusMessage ? (
            <>
              <StatusIcon tone={statusMessage.tone} />
              <span className={`truncate font-medium ${TONE_STYLES[statusMessage.tone]}`}>
                {statusMessage.text}
              </span>
            </>
          ) : (
            <>
              <span
                className="size-2 shrink-0 rounded-full bg-emerald-500"
                aria-hidden="true"
              />
              <span className="truncate font-medium text-slate-600">
                Sistem hazır
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-slate-500">
          {pageSummary && (
            <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-semibold text-slate-700">
              {pageSummary}
            </span>
          )}
          <span className="hidden items-center gap-1.5 sm:inline-flex">
            <Building2 className="size-3.5 text-slate-400" aria-hidden="true" />
            <span>{user?.institution_name ?? "Sistem Yönetimi"}</span>
          </span>
          {user?.role && (
            <span className="hidden text-slate-400 md:inline">• {user.role}</span>
          )}
        </div>
      </div>
    </div>
  );
}
