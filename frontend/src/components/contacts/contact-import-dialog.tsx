"use client";

import axios from "axios";
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  RefreshCw,
  Upload,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  commitContactsImport,
  downloadContactsImportTemplate,
  previewContactsImport,
  type ContactImportCommitResponse,
  type ContactImportPreviewResponse,
  type ContactImportPreviewRow,
  type ContactOption,
  type ImportColumnTarget,
} from "@/services/contacts";

interface ContactImportDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  categories: ContactOption[];
  institutions: ContactOption[];
  canAssignOwnerInstitution: boolean;
  onImported: () => Promise<void> | void;
}

const TARGET_LABELS: { value: ImportColumnTarget; label: string }[] = [
  { value: "ignore", label: "Yoksay" },
  { value: "full_name", label: "Ad Soyad (Tek Sütun)" },
  { value: "first_name", label: "Ad" },
  { value: "last_name", label: "Soyad" },
  { value: "title", label: "Ünvan / Görev" },
  { value: "institution_name", label: "Kurum" },
  { value: "category_name", label: "Kategori" },
  { value: "any_phone", label: "Telefon (Otomatik Ayır)" },
  { value: "mobile_phone", label: "Cep Telefonu" },
  { value: "phone", label: "Sabit Telefon" },
  { value: "email", label: "E-posta" },
  { value: "notes", label: "Notlar" },
];

function getImportError(error: unknown, fallback: string): string {
  if (!axios.isAxiosError(error)) {
    return fallback;
  }
  const detail = error.response?.data?.detail;
  return typeof detail === "string" ? detail : fallback;
}

export function ContactImportDialog({
  isOpen,
  onOpenChange,
  categories,
  institutions,
  canAssignOwnerInstitution,
  onImported,
}: ContactImportDialogProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [ownerInstitutionId, setOwnerInstitutionId] = useState("");
  const [defaultCategoryId, setDefaultCategoryId] = useState("");
  const [duplicateMode, setDuplicateMode] = useState<"skip" | "update">("skip");
  const [preview, setPreview] = useState<ContactImportPreviewResponse | null>(
    null
  );
  const [mapping, setMapping] = useState<ImportColumnTarget[]>([]);
  const [rows, setRows] = useState<ContactImportPreviewRow[]>([]);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [commitResult, setCommitResult] =
    useState<ContactImportCommitResponse | null>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const t = window.setTimeout(() => {
      setSelectedFile(null);
      setOwnerInstitutionId("");
      setDefaultCategoryId("");
      setDuplicateMode("skip");
      setPreview(null);
      setMapping([]);
      setRows([]);
      setErrorMessage("");
      setCommitResult(null);
    }, 0);
    return () => window.clearTimeout(t);
  }, [isOpen]);

  const selectedRows = useMemo(
    () => rows.filter((row) => row.selected),
    [rows]
  );

  async function runPreview(file: File, nextMapping?: ImportColumnTarget[]) {
    setIsPreviewLoading(true);
    setErrorMessage("");
    setCommitResult(null);
    try {
      const data = await previewContactsImport(
        file,
        nextMapping,
        ownerInstitutionId ? Number(ownerInstitutionId) : null
      );
      setPreview(data);
      setMapping(data.mapping);
      setRows(data.rows);
    } catch (error) {
      setErrorMessage(
        getImportError(error, "Dosya ön izlemesi oluşturulamadı.")
      );
    } finally {
      setIsPreviewLoading(false);
    }
  }

  async function handleCommit() {
    if (selectedRows.length === 0) {
      setErrorMessage("Aktarmak için en az bir satır seçin.");
      return;
    }
    setIsCommitting(true);
    setErrorMessage("");
    try {
      const res = await commitContactsImport({
        rows: selectedRows,
        duplicate_mode: duplicateMode,
        default_category: defaultCategoryId ? Number(defaultCategoryId) : null,
        owner_institution: ownerInstitutionId
          ? Number(ownerInstitutionId)
          : null,
      });
      setCommitResult(res);
      await onImported();
    } catch (error) {
      setErrorMessage(
        getImportError(error, "Kişiler rehbere aktarılamadı.")
      );
    } finally {
      setIsCommitting(false);
    }
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!isCommitting && !isPreviewLoading) {
          onOpenChange(open);
        }
      }}
    >
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="size-5 text-emerald-700" aria-hidden="true" />
            Excel / CSV ile Toplu Kişi Yükle
          </DialogTitle>
          <DialogDescription>
            Hazır şablonu indirebilir veya elinizdeki Excel (.xlsx) / CSV
            dosyasını yükleyip sütunları eşleştirerek ön izleme sonrası rehbere
            aktarabilirsiniz.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#16877F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#13746d]">
                <Upload className="size-4" aria-hidden="true" />
                {selectedFile ? "Başka Dosya Seç" : "Excel (.xlsx) veya CSV Seç"}
                <input
                  type="file"
                  accept=".xlsx,.csv,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setSelectedFile(file);
                      void runPreview(file);
                    }
                  }}
                />
              </label>
              {selectedFile && (
                <span className="text-xs font-medium text-slate-700">
                  {selectedFile.name}
                </span>
              )}
            </div>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void downloadContactsImportTemplate()}
              className="gap-1.5 text-xs"
            >
              <Download className="size-3.5 text-emerald-700" aria-hidden="true" />
              Örnek Excel Şablonu İndir
            </Button>
          </div>

          {canAssignOwnerInstitution && (
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Hedef Kurum (Sistem Yöneticisi için)</span>
              <select
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 sm:w-80"
                value={ownerInstitutionId}
                onChange={(e) => {
                  setOwnerInstitutionId(e.target.value);
                }}
              >
                <option value="">Kurumsuz / Genel</option>
                {institutions
                  .filter((i) => i.is_active !== false)
                  .map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.name}
                    </option>
                  ))}
              </select>
            </label>
          )}

          {errorMessage && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {errorMessage}
            </p>
          )}

          {commitResult && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
              <CheckCircle2 className="size-5 shrink-0 text-emerald-700" />
              <div>
                Aktarım tamamlandı:{" "}
                <strong>{commitResult.created}</strong> yeni kişi eklendi,{" "}
                <strong>{commitResult.updated}</strong> kişi güncellendi,{" "}
                <strong>{commitResult.skipped}</strong> satır atlandı.
              </div>
            </div>
          )}

          {isPreviewLoading && (
            <p className="py-8 text-center text-sm text-slate-500">
              Dosya analiz ediliyor ve telefon/isim biçimleri düzenleniyor...
            </p>
          )}

          {preview && !isPreviewLoading && !commitResult && (
            <>
              <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700">
                    Sütun Eşleştirme
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1 px-2.5 text-xs"
                    onClick={() =>
                      selectedFile && void runPreview(selectedFile, mapping)
                    }
                  >
                    <RefreshCw className="size-3" />
                    Ön İzlemeyi Yenile
                  </Button>
                </div>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {preview.headers.map((header, idx) => (
                    <label
                      key={`${header}-${idx}`}
                      className="block space-y-1 text-[11px] text-slate-600"
                    >
                      <span className="block truncate font-medium text-slate-800">
                        {header}
                      </span>
                      <select
                        className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs text-slate-800"
                        value={mapping[idx] ?? "ignore"}
                        onChange={(e) => {
                          const next = [...mapping];
                          next[idx] = e.target.value as ImportColumnTarget;
                          setMapping(next);
                        }}
                      >
                        {TARGET_LABELS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-slate-200/80 px-2.5 py-0.5 font-medium text-slate-700">
                    Toplam: {preview.summary.total}
                  </span>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-medium text-emerald-800">
                    Hazır: {preview.summary.ready}
                  </span>
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-medium text-amber-800">
                    Mükerrer: {preview.summary.duplicates}
                  </span>
                  <span className="rounded-full bg-rose-100 px-2.5 py-0.5 font-medium text-rose-800">
                    Uyarı: {preview.summary.warnings}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Varsayılan kategori"
                    className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700"
                    value={defaultCategoryId}
                    onChange={(e) => setDefaultCategoryId(e.target.value)}
                  >
                    <option value="">Varsayılan Kategori (Yok)</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Mükerrer kayıt davranışı"
                    className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700"
                    value={duplicateMode}
                    onChange={(e) =>
                      setDuplicateMode(e.target.value as "skip" | "update")
                    }
                  >
                    <option value="skip">Mükerrerleri Atla</option>
                    <option value="update">Mevcut Kaydı Güncelle</option>
                  </select>
                </div>
              </div>

              <div className="max-h-72 overflow-auto rounded-xl border border-slate-200 bg-white">
                <table className="min-w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 bg-slate-100 text-[11px] font-semibold text-slate-600">
                    <tr className="divide-x divide-slate-200 border-b border-slate-200">
                      <th className="px-2.5 py-2">
                        <input
                          type="checkbox"
                          aria-label="Tümünü seç"
                          checked={
                            rows.length > 0 &&
                            rows.every((r) => r.selected || r.status === "warning")
                          }
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setRows((prev) =>
                              prev.map((r) =>
                                r.status === "warning"
                                  ? r
                                  : { ...r, selected: checked }
                              )
                            );
                          }}
                        />
                      </th>
                      <th className="px-2.5 py-2">#</th>
                      <th className="px-2.5 py-2">Ad Soyad</th>
                      <th className="px-2.5 py-2">Ünvan</th>
                      <th className="px-2.5 py-2">Kurum</th>
                      <th className="px-2.5 py-2">Cep Tel.</th>
                      <th className="px-2.5 py-2">Sabit Tel.</th>
                      <th className="px-2.5 py-2">Durum</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.slice(0, 150).map((row, idx) => (
                      <tr
                        key={row.row_number}
                        className={`divide-x divide-slate-100 ${
                          row.status === "warning"
                            ? "bg-rose-50/40 text-slate-400"
                            : row.status === "duplicate"
                              ? "bg-amber-50/40"
                              : "even:bg-slate-50/50"
                        }`}
                      >
                        <td className="px-2.5 py-1.5">
                          <input
                            type="checkbox"
                            checked={row.selected}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setRows((prev) =>
                                prev.map((item, i) =>
                                  i === idx
                                    ? { ...item, selected: checked }
                                    : item
                                )
                              );
                            }}
                          />
                        </td>
                        <td className="px-2.5 py-1.5 tabular-nums text-slate-500">
                          {row.row_number}
                        </td>
                        <td className="max-w-[160px] truncate px-2.5 py-1.5 font-medium text-slate-800">
                          {[row.first_name, row.last_name]
                            .filter(Boolean)
                            .join(" ") || "—"}
                        </td>
                        <td className="max-w-[160px] truncate px-2.5 py-1.5">
                          {row.title || "—"}
                        </td>
                        <td className="max-w-[160px] truncate px-2.5 py-1.5">
                          {row.institution_name || "—"}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-1.5 tabular-nums">
                          {row.mobile_phone || "—"}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-1.5 tabular-nums">
                          {row.phone || "—"}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-1.5">
                          {row.warning ? (
                            <span
                              title={row.warning}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700"
                            >
                              <AlertTriangle className="size-3" />
                              {row.status === "duplicate" ? "Mükerrer" : "Uyarı"}
                            </span>
                          ) : (
                            <span className="text-[11px] font-medium text-emerald-700">
                              Hazır
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {rows.length > 150 && (
                  <p className="border-t border-slate-100 bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                    Ön izlemede ilk 150 satır gösteriliyor; toplam{" "}
                    <strong>{selectedRows.length}</strong> seçili satır
                    aktarılacaktır.
                  </p>
                )}
              </div>
            </>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={isCommitting}
            onClick={() => onOpenChange(false)}
          >
            {commitResult ? "Kapat" : "Vazgeç"}
          </Button>
          {preview && !commitResult && (
            <Button
              type="button"
              disabled={isCommitting || selectedRows.length === 0}
              onClick={() => void handleCommit()}
            >
              {isCommitting
                ? "Aktarılıyor..."
                : `Seçilen ${selectedRows.length} Kişiyi Aktar`}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
