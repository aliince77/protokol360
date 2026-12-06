"use client";

import { useState } from "react";
import { Check, CheckCircle2, Circle, Copy, Eye, EyeOff, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const LOWER = "abcdefghijkmnopqrstuvwxyz";
const DIGITS = "23456789";
const SYMBOLS = "!@#$%&*-_";
const ALL_CHARS = UPPER + LOWER + DIGITS + SYMBOLS;

function randomIndex(max: number): number {
  if (typeof window !== "undefined" && window.crypto?.getRandomValues) {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    return arr[0] % max;
  }
  return Math.floor(Math.random() * max);
}

export function generateStrongPassword(length = 12): string {
  const chars = [
    UPPER[randomIndex(UPPER.length)],
    LOWER[randomIndex(LOWER.length)],
    DIGITS[randomIndex(DIGITS.length)],
    SYMBOLS[randomIndex(SYMBOLS.length)],
  ];
  for (let i = chars.length; i < length; i += 1) {
    chars.push(ALL_CHARS[randomIndex(ALL_CHARS.length)]);
  }
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomIndex(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

export function PasswordInputWithGenerator({
  id,
  value,
  onChange,
  onGenerated,
  required,
  minLength = 8,
  autoComplete = "new-password",
  placeholder,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onGenerated?: (value: string) => void;
  required?: boolean;
  minLength?: number;
  autoComplete?: string;
  placeholder?: string;
}) {
  const [visible, setVisible] = useState(false);
  const [copied, setCopied] = useState(false);

  function handleGenerate() {
    const generated = generateStrongPassword(12);
    onChange(generated);
    onGenerated?.(generated);
    setVisible(true);
  }

  async function handleCopy() {
    if (!value) return;
    await navigator.clipboard.writeText(value);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <Input
            id={id}
            autoComplete={autoComplete}
            minLength={minLength}
            required={required}
            type={visible ? "text" : "password"}
            placeholder={placeholder}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className="pr-9"
          />
          <button
            type="button"
            onClick={() => setVisible((prev) => !prev)}
            aria-label={visible ? "Şifreyi gizle" : "Şifreyi göster"}
            className="absolute inset-y-0 right-2 flex items-center text-slate-400 hover:text-slate-700"
          >
            {visible ? (
              <EyeOff className="size-4" aria-hidden="true" />
            ) : (
              <Eye className="size-4" aria-hidden="true" />
            )}
          </button>
        </div>
        {value && (
          <Button
            type="button"
            variant="outline"
            size="icon"
            title="Şifreyi kopyala"
            aria-label="Şifreyi kopyala"
            onClick={() => void handleCopy()}
          >
            {copied ? (
              <Check className="size-4 text-emerald-600" aria-hidden="true" />
            ) : (
              <Copy className="size-4" aria-hidden="true" />
            )}
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleGenerate}
          className="shrink-0 gap-1.5 text-xs font-medium text-[#16877F] hover:text-[#10243A]"
        >
          <Sparkles className="size-3.5" aria-hidden="true" />
          Güçlü Şifre Öner
        </Button>
      </div>
    </div>
  );
}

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
