"use client";

import { CheckCircle2, Circle } from "lucide-react";

interface RuleItem {
  label: string;
  valid: boolean;
}

function RuleChecklist({ rules }: { rules: RuleItem[] }) {
  return (
    <ul className="mt-1.5 space-y-1 rounded-lg border border-slate-100 bg-slate-50/80 px-2.5 py-2">
      {rules.map((rule) => (
        <li
          key={rule.label}
          className={`flex items-center gap-1.5 text-[11px] font-medium transition-colors ${
            rule.valid ? "text-emerald-700" : "text-slate-400"
          }`}
        >
          {rule.valid ? (
            <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600" />
          ) : (
            <Circle className="size-3.5 shrink-0 text-slate-300" />
          )}
          <span>{rule.label}</span>
        </li>
      ))}
    </ul>
  );
}

export function UsernameChecklist({ username }: { username: string }) {
  const trimmed = username.trim();
  const rules: RuleItem[] = [
    {
      label: "En az 3 karakter olmalı",
      valid: trimmed.length >= 3,
    },
    {
      label: "Boşluk içermez (harf, rakam ve @ . + - _)",
      valid: trimmed.length > 0 && /^[a-zA-Z0-9@.+-_]+$/.test(trimmed),
    },
  ];
  return <RuleChecklist rules={rules} />;
}

export function PasswordChecklist({
  password,
  username,
}: {
  password: string;
  username: string;
}) {
  const trimmedUser = username.trim().toLowerCase();
  const rules: RuleItem[] = [
    {
      label: "En az 8 karakter olmalı",
      valid: password.length >= 8,
    },
    {
      label: "En az 1 harf ve 1 rakam içermeli",
      valid: /[a-zA-Z]/.test(password) && /\d/.test(password),
    },
    {
      label: "Tamamen rakamlardan oluşmamalı",
      valid: password.length > 0 && !/^\d+$/.test(password),
    },
    {
      label: "Kullanıcı adıyla aynı olmamalı",
      valid:
        password.length > 0 &&
        (!trimmedUser || !password.toLowerCase().includes(trimmedUser)),
    },
  ];
  return <RuleChecklist rules={rules} />;
}
