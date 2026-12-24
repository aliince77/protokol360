"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  Check,
  Download,
  FileSpreadsheet,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Printer,
  Search,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import { useCurrentUser } from "@/components/layout/current-user-context";
import { VisitFormDialog } from "@/components/visits/visit-form-dialog";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getContacts, type Contact } from "@/services/contacts";
import { canManageOperationsRole } from "@/services/users";
import {
  createVisit,
  deleteVisit,
  exportVisits,
  getVisits,
  updateVisit,
  type VisitDirection,
  type VisitItem,
  type VisitPayload,
  type VisitStatus,
} from "@/services/visits";

export default function VisitsPage() {
  const { user } = useCurrentUser();
  const canManageVisits = canManageOperationsRole(user?.role);

  const [visits, setVisits] = useState<VisitItem[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [directionFilter, setDirectionFilter] = useState<"all" | VisitDirection>(
    "all"
  );
  const [statusFilter, setStatusFilter] = useState<"all" | VisitStatus>("all");

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingVisit, setEditingVisit] = useState<VisitItem | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [isExporting, setIsExporting] = useState(false);

  const loadVisits = useCallback(async () => {
    try {
      const data = await getVisits();
      setVisits(data);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadVisits();
    getContacts()
      .then((list) => setContacts(list))
      .catch(() => {});
  }, [loadVisits]);

  const filteredVisits = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("tr-TR");
    return visits.filter((v) => {
      if (directionFilter !== "all" && v.direction !== directionFilter) {
        return false;
      }
      if (statusFilter !== "all" && v.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return [
        v.visitor_name,
        v.visitor_title,
        v.phone,
        v.location,
        v.purpose,
        v.notes,
      ]
        .filter(Boolean)
        .some((val) => val.toLocaleLowerCase("tr-TR").includes(q));
    });
  }, [visits, directionFilter, statusFilter, search]);

  const counts = useMemo(() => {
    let incoming = 0;
    let outgoing = 0;
    let planned = 0;
    for (const v of visits) {
      if (v.direction === "incoming") incoming += 1;
      else outgoing += 1;
      if (v.status === "planned") planned += 1;
    }
    return { total: visits.length, incoming, outgoing, planned };
  }, [visits]);

  async function handleSave(payload: VisitPayload) {
    setIsSaving(true);
    setFormError("");
    try {
      if (editingVisit) {
        const updated = await updateVisit(editingVisit.id, payload);
        setVisits((prev) =>
          prev.map((item) => (item.id === editingVisit.id ? updated : item))
        );
      } else {
        const created = await createVisit(payload);
        setVisits((prev) => [created, ...prev]);
      }
      setIsFormOpen(false);
      setEditingVisit(null);
    } catch {
      setFormError("Ziyaret kaydı kaydedilemedi. Lütfen alanları kontrol edin.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleMarkCompleted(visit: VisitItem) {
    const updated = await updateVisit(visit.id, { status: "completed" });
    setVisits((prev) =>
      prev.map((item) => (item.id === visit.id ? updated : item))
    );
  }

  async function handleDelete(visit: VisitItem) {
    if (!window.confirm(`"${visit.visitor_name}" kaydını silmek istiyor musunuz?`)) {
      return;
    }
    await deleteVisit(visit.id);
    setVisits((prev) => prev.filter((item) => item.id !== visit.id));
  }

  async function handleExport(format: "xlsx" | "csv") {
    setIsExporting(true);
    try {
      await exportVisits(format, {
        direction: directionFilter === "all" ? undefined : directionFilter,
        status: statusFilter === "all" ? undefined : statusFilter,
        search: search.trim() || undefined,
      });
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#16877F]">
            Planlama
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Ziyaret & Misafir Takibi
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Makama gelen misafirleri ve kurum/kişi ziyaretlerini tek yerde
            takip edin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {canManageVisits && (
            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/90 bg-slate-50/80 p-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isExporting}
                onClick={() => void handleExport("xlsx")}
                className="h-8 gap-1.5 text-xs text-slate-700 hover:bg-white"
              >
                <FileSpreadsheet className="size-3.5 text-emerald-700" />
                Excel
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isExporting}
                onClick={() => void handleExport("csv")}
                className="h-8 gap-1.5 text-xs text-slate-700 hover:bg-white"
              >
                <Download className="size-3.5" />
                CSV
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => window.print()}
                className="h-8 gap-1.5 text-xs text-slate-700 hover:bg-white"
              >
                <Printer className="size-3.5" />
                PDF / Yazdır
              </Button>
            </div>
          )}
          {canManageVisits && (
            <Button
              type="button"
              className="gap-2 shadow-sm"
              onClick={() => {
                setEditingVisit(null);
                setFormError("");
                setIsFormOpen(true);
              }}
            >
              <Plus className="size-4" />
              Yeni Ziyaret / Misafir
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Toplam Kayıt</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {counts.total}
          </p>
        </div>
        <div className="rounded-2xl border border-teal-200/80 bg-teal-50/40 p-4 shadow-xs">
          <p className="text-xs font-medium text-teal-800">Gelen Misafir</p>
          <p className="mt-1 text-2xl font-bold text-teal-900">
            {counts.incoming}
          </p>
        </div>
        <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/30 p-4 shadow-xs">
          <p className="text-xs font-medium text-indigo-800">Yapılan Ziyaret</p>
          <p className="mt-1 text-2xl font-bold text-indigo-800">
            {counts.outgoing}
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200/80 bg-amber-50/30 p-4 shadow-xs">
          <p className="text-xs font-medium text-amber-800">
            Gelecek / Planlanan
          </p>
          <p className="mt-1 text-2xl font-bold text-amber-900">
            {counts.planned}
          </p>
        </div>
      </div>

      <Card className="border-slate-200/80 shadow-sm">
        <CardHeader className="border-b border-slate-100 bg-gradient-to-r from-slate-50 via-white to-teal-50/40">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-800">
                <UserCheck className="size-4 text-[#16877F]" />
                Ziyaret ve Misafir Listesi
              </CardTitle>
              <CardDescription>
                Gelen misafirler ve dış ziyaretler arasında filtreleyin.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs">
                {(
                  [
                    { id: "all", label: "Tümü" },
                    { id: "incoming", label: "Gelen Misafir" },
                    { id: "outgoing", label: "Yapılan Ziyaret" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDirectionFilter(tab.id)}
                    className={`cursor-pointer rounded-lg px-2.5 py-1.5 font-medium transition-colors ${
                      directionFilter === tab.id
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <select
                aria-label="Duruma göre filtrele"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as "all" | VisitStatus)
                }
                className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 outline-none focus:border-[#16877F]"
              >
                <option value="all">Tüm Durumlar</option>
                <option value="planned">Planlandı</option>
                <option value="completed">Gerçekleşti</option>
                <option value="cancelled">İptal Edildi</option>
              </select>
            </div>
          </div>

          <div className="relative mt-3">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Misafir, kurum, yer, telefon veya konu ara..."
              className="h-10 w-full rounded-xl border border-slate-200 bg-white pr-4 pl-10 text-sm text-slate-900 outline-none focus:border-[#16877F]"
            />
          </div>
        </CardHeader>

        <CardContent className="px-0 pb-0">
          {isLoading ? (
            <p className="py-12 text-center text-sm text-slate-500">
              Kayıtlar yükleniyor...
            </p>
          ) : filteredVisits.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <UserCheck className="mx-auto mb-3 size-9 text-slate-300" />
              <p className="font-medium text-slate-700">
                Görüntülenecek ziyaret kaydı bulunamadı.
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Yeni bir gelen misafir veya yapılan ziyaret ekleyebilirsiniz.
              </p>
            </div>
          ) : (
            <Table className="min-w-[820px] text-left">
              <TableHeader className="border-y border-slate-200 bg-slate-100/90">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="px-5 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    Tür
                  </TableHead>
                  <TableHead className="py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    Kişi / Heyet / Kurum
                  </TableHead>
                  <TableHead className="py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    Tarih & Saat
                  </TableHead>
                  <TableHead className="py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    Yer / Konu
                  </TableHead>
                  <TableHead className="py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    Durum
                  </TableHead>
                  {canManageVisits && (
                    <TableHead className="px-5 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider text-slate-600 print:hidden">
                      İşlemler
                    </TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-slate-100">
                {filteredVisits.map((visit) => (
                  <TableRow
                    key={visit.id}
                    className="even:bg-slate-50/60 hover:bg-teal-50/40"
                  >
                    <TableCell className="px-5 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          visit.direction === "incoming"
                            ? "bg-teal-50 text-teal-800"
                            : "bg-indigo-50 text-indigo-800"
                        }`}
                      >
                        {visit.direction === "incoming" ? (
                          <ArrowDownLeft className="size-3" />
                        ) : (
                          <ArrowUpRight className="size-3" />
                        )}
                        {visit.direction_label}
                      </span>
                    </TableCell>
                    <TableCell className="py-3">
                      <p className="font-semibold text-slate-900">
                        {visit.visitor_name}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        {visit.visitor_title && <span>{visit.visitor_title}</span>}
                        {visit.guest_count > 1 && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                            <Users className="size-3" />
                            {visit.guest_count} kişi
                          </span>
                        )}
                        {visit.phone && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="size-3" />
                            {visit.phone}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="py-3 text-xs text-slate-700">
                      <span className="inline-flex items-center gap-1 font-medium">
                        <CalendarDays className="size-3.5 text-slate-400" />
                        {new Date(`${visit.visit_date}T00:00:00`).toLocaleDateString(
                          "tr-TR"
                        )}
                      </span>
                      {visit.visit_time && (
                        <p className="mt-0.5 text-slate-500">
                          Saat: {visit.visit_time.slice(0, 5)}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="max-w-xs py-3 text-xs text-slate-600">
                      {visit.location && (
                        <p className="inline-flex items-center gap-1 font-medium text-slate-800">
                          <MapPin className="size-3 text-slate-400" />
                          {visit.location}
                        </p>
                      )}
                      {visit.purpose && (
                        <p className="mt-0.5 line-clamp-2">{visit.purpose}</p>
                      )}
                    </TableCell>
                    <TableCell className="py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          visit.status === "completed"
                            ? "bg-emerald-50 text-emerald-700"
                            : visit.status === "cancelled"
                              ? "bg-red-50 text-red-700"
                              : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {visit.status_label}
                      </span>
                    </TableCell>
                    {canManageVisits && (
                      <TableCell className="px-5 py-3 text-right print:hidden">
                        <div className="inline-flex items-center gap-1">
                          {visit.status === "planned" && (
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              title="Gerçekleşti olarak işaretle"
                              onClick={() => void handleMarkCompleted(visit)}
                              className="size-8 text-emerald-600 hover:bg-emerald-50"
                            >
                              <Check className="size-4" />
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            title="Düzenle"
                            onClick={() => {
                              setEditingVisit(visit);
                              setFormError("");
                              setIsFormOpen(true);
                            }}
                            className="size-8 text-slate-500 hover:bg-slate-100"
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            title="Sil"
                            onClick={() => void handleDelete(visit)}
                            className="size-8 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <VisitFormDialog
        isOpen={isFormOpen}
        onOpenChange={(open) => {
          setIsFormOpen(open);
          if (!open) setEditingVisit(null);
        }}
        visit={editingVisit}
        contacts={contacts}
        isSaving={isSaving}
        errorMessage={formError}
        onSave={handleSave}
      />
    </div>
  );
}
