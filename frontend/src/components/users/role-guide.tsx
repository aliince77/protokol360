"use client";

import { CheckCircle2, ShieldCheck } from "lucide-react";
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
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  APPLICATION_ROLES,
  ROLE_DETAILS,
  type ApplicationRole,
} from "@/lib/rbac";

function RoleCardsGrid({
  currentRole,
}: {
  currentRole?: ApplicationRole | null;
}) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {APPLICATION_ROLES.map((roleKey) => {
        const detail = ROLE_DETAILS[roleKey];
        const isCurrent = currentRole === roleKey;
        return (
          <div
            key={roleKey}
            className={`rounded-xl border p-4 text-sm transition-colors ${
              isCurrent
                ? "border-[#16877F] bg-teal-50/40 ring-1 ring-[#16877F]/30"
                : "border-slate-200 bg-slate-50/60"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-900">
                  {detail.role}
                </span>
                {isCurrent && (
                  <span className="rounded-full bg-[#16877F] px-2 py-0.5 text-[10px] font-semibold text-white">
                    Mevcut Rolünüz
                  </span>
                )}
              </div>
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-600 border border-slate-200">
                {detail.scope}
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              {detail.summary}
            </p>
            <ul className="mt-2.5 space-y-1">
              {detail.capabilities.map((cap) => (
                <li
                  key={cap}
                  className="flex items-start gap-1.5 text-xs text-slate-700"
                >
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-[#16877F]" />
                  <span>{cap}</span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

export function RoleGuideDialog({
  open,
  onOpenChange,
  currentRole,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentRole?: ApplicationRole | null;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="size-5 text-[#16877F]" />
            Roller ve Yetki Kapsamları
          </DialogTitle>
          <DialogDescription>
            Sistemdeki her rolün erişebildiği modüller ve işlem yetkileri.
          </DialogDescription>
        </DialogHeader>
        <RoleCardsGrid currentRole={currentRole} />
      </DialogContent>
    </Dialog>
  );
}

export function RoleGuideSection({
  currentRole,
}: {
  currentRole?: ApplicationRole | null;
}) {
  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-teal-50 text-[#16877F]">
            <ShieldCheck className="size-5" aria-hidden="true" />
          </span>
          <div>
            <CardTitle className="text-base">
              Roller ve Yetki Kapsamları
            </CardTitle>
            <CardDescription className="mt-1">
              Kullanıcı rollerinin sistem içindeki görev ve erişim sınırları.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <RoleCardsGrid currentRole={currentRole} />
      </CardContent>
    </Card>
  );
}
