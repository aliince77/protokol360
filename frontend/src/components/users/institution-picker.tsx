"use client";

import { useMemo, useState } from "react";
import { Check, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { normalizeTurkishUpper } from "@/lib/text";
import { createInstitution } from "@/services/institutions";
import type { ContactOption } from "@/services/contacts";

interface InstitutionPickerProps {
  institutions: ContactOption[];
  value: string;
  required?: boolean;
  onChange: (institutionId: string) => void;
  onInstitutionCreated: (institution: ContactOption) => void;
}

export function InstitutionPicker({
  institutions,
  value,
  required = false,
  onChange,
  onInstitutionCreated,
}: InstitutionPickerProps) {
  const [search, setSearch] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [addError, setAddError] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("tr-TR");
    if (!q) return institutions;
    return institutions.filter((item) =>
      item.name.toLocaleLowerCase("tr-TR").includes(q)
    );
  }, [institutions, search]);

  const selectedInstitution = useMemo(
    () => institutions.find((item) => String(item.id) === value) ?? null,
    [institutions, value]
  );

  async function handleQuickCreate() {
    const formattedName = normalizeTurkishUpper(newName);
    if (!formattedName) {
      setAddError("Kurum adı zorunludur.");
      return;
    }
    setIsCreating(true);
    setAddError("");
    try {
      const created = await createInstitution({ name: formattedName });
      onInstitutionCreated({
        id: created.id,
        name: created.name,
        is_active: created.is_active,
      });
      onChange(String(created.id));
      setNewName("");
      setIsAdding(false);
    } catch {
      setAddError("Kurum eklenemedi (aynı isimde kurum olabilir).");
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-slate-700">
          Kurum {required && <span className="text-red-600">*</span>}
        </span>
        <button
          type="button"
          onClick={() => {
            setAddError("");
            setIsAdding((prev) => !prev);
          }}
          className="inline-flex items-center gap-1 text-xs font-medium text-[#16877F] hover:underline"
        >
          <Plus className="size-3.5" />
          {isAdding ? "Kapat" : "Yeni Kurum"}
        </button>
      </div>

      {isAdding && (
        <div className="space-y-2 rounded-lg border border-teal-200 bg-teal-50/40 p-2.5">
          <div className="flex gap-2">
            <Input
              placeholder="Yeni kurum adı..."
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onBlur={(e) => setNewName(normalizeTurkishUpper(e.target.value))}
            />
            <Button
              type="button"
              size="sm"
              disabled={isCreating}
              onClick={() => void handleQuickCreate()}
            >
              {isCreating ? "Ekleniyor..." : "Ekle"}
            </Button>
          </div>
          {addError && (
            <p className="text-xs text-red-700" role="alert">
              {addError}
            </p>
          )}
        </div>
      )}

      {selectedInstitution && (
        <div className="flex items-center justify-between rounded-lg border border-teal-200 bg-teal-50/60 px-2.5 py-1.5 text-xs font-medium text-teal-900">
          <span className="truncate">Seçili: {selectedInstitution.name}</span>
          {!required && (
            <button
              type="button"
              onClick={() => onChange("")}
              className="ml-2 shrink-0 text-[11px] text-teal-700 hover:underline"
            >
              Temizle
            </button>
          )}
        </div>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute top-2.5 left-2.5 size-3.5 text-slate-400" />
        <Input
          className="h-8 pl-8 text-xs"
          placeholder="Kurum ara..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1">
        {filtered.length === 0 ? (
          <p className="px-2.5 py-3 text-center text-xs text-slate-400">
            Eşleşen kurum bulunamadı.
          </p>
        ) : (
          <ul className="space-y-0.5">
            {filtered.map((institution) => {
              const isSelected = String(institution.id) === value;
              return (
                <li key={institution.id}>
                  <button
                    type="button"
                    onClick={() => onChange(String(institution.id))}
                    className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors ${
                      isSelected
                        ? "bg-[#16877F] font-semibold text-white"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <span className="truncate">{institution.name}</span>
                    {isSelected && <Check className="size-3.5 shrink-0" />}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
