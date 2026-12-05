"use client";

import axios from "axios";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Building2, Pencil, Plus, Search } from "lucide-react";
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
import { normalizeTurkishUpper } from "@/lib/text";
import {
  createInstitution,
  deactivateInstitution,
  getInstitutionsPage,
  updateInstitution,
  type Institution,
  type InstitutionPayload,
} from "@/services/institutions";

type ActiveFilter = "all" | "active" | "inactive";

export default function InstitutionsPage() {
  const router = useRouter();
  const { user } = useCurrentUser();
  const isSystemAdmin = user?.role === "Sistem Yöneticisi";

  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>("all");

  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingInstitution, setEditingInstitution] =
    useState<Institution | null>(null);
  const [name, setName] = useState("");
  const [shortName, setShortName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const refreshInstitutions = useCallback(async () => {
    const res = await getInstitutionsPage({
      page,
      search: search.trim() || undefined,
      is_active:
        activeFilter === "all" ? undefined : activeFilter === "active",
    });
    setInstitutions(res.results);
    setTotalCount(res.count);
  }, [page, search, activeFilter]);

  useEffect(() => {
    if (!isAuthenticated()) {
      router.replace("/auth/login");
      return;
    }

    let isMounted = true;
    getInstitutionsPage({
      page,
      search: search.trim() || undefined,
      is_active:
        activeFilter === "all" ? undefined : activeFilter === "active",
    })
      .then((res) => {
        if (!isMounted) return;
        setInstitutions(res.results);
        setTotalCount(res.count);
        setErrorMessage("");
      })
      .catch((error: unknown) => {
        if (!isMounted) return;
        if (axios.isAxiosError(error) && error.response?.status === 401) {
          clearAuthTokens();
          router.replace("/auth/login");
          return;
        }
        setErrorMessage("Kurum listesi yüklenemedi.");
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [page, search, activeFilter, router]);

  function openCreate() {
    setEditingInstitution(null);
    setName("");
    setShortName("");
    setPhone("");
    setEmail("");
    setAddress("");
    setFormError("");
    setIsFormOpen(true);
  }

  function openEdit(item: Institution) {
    setEditingInstitution(item);
    setName(item.name);
    setShortName(item.short_name);
    setPhone(formatPhoneNumber(item.phone));
    setEmail(item.email);
    setAddress(item.address);
    setFormError("");
    setIsFormOpen(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) {
      setFormError("Kurum adı zorunludur.");
      return;
    }
    setIsSaving(true);
    setFormError("");

    const payload: InstitutionPayload = {
      name: normalizeTurkishUpper(name),
      short_name: shortName.trim(),
      phone: formatPhoneNumber(phone),
      email: email.trim(),
      address: address.trim(),
    };

    try {
      if (editingInstitution) {
        await updateInstitution(editingInstitution.id, payload);
      } else {
        await createInstitution(payload);
      }
      setIsFormOpen(false);
      await refreshInstitutions();
    } catch {
      setFormError("Kurum kaydedilemedi. Aynı isimde bir kurum olabilir.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleToggleActive(item: Institution) {
    setUpdatingId(item.id);
    try {
      if (item.is_active) {
        await deactivateInstitution(item.id);
      } else {
        await updateInstitution(item.id, { is_active: true });
      }
      await refreshInstitutions();
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Kurumlar
          </h1>
          <p className="text-sm text-slate-600">
            Sistemdeki kurum kayıtları, iletişim bilgileri ve aktiflik durumu.
          </p>
        </div>

        {isSystemAdmin && (
          <Button onClick={openCreate}>
            <Plus className="mr-2 size-4" />
            Yeni Kurum
          </Button>
        )}
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Building2 className="size-4 text-[#16877F]" />
                Kurum Listesi
              </CardTitle>
              <CardDescription>
                Toplam {totalCount.toLocaleString("tr-TR")} kurum
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-slate-400" />
                <Input
                  className="pl-8"
                  placeholder="Kurum ara..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
              </div>

              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                {(
                  [
                    { id: "all", label: "Tümü" },
                    { id: "active", label: "Aktif" },
                    { id: "inactive", label: "Pasif" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveFilter(tab.id);
                      setPage(1);
                    }}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                      activeFilter === tab.id
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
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
              Kurumlar yükleniyor...
            </p>
          ) : institutions.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">
              Kriterlere uygun kurum bulunamadı.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="px-6">Kurum Adı</TableHead>
                  <TableHead>Kısa Ad</TableHead>
                  <TableHead>Telefon</TableHead>
                  <TableHead>E-posta</TableHead>
                  <TableHead>Durum</TableHead>
                  {isSystemAdmin && (
                    <TableHead className="px-6 text-right">İşlemler</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {institutions.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="px-6 font-medium text-slate-900">
                      {item.name}
                    </TableCell>
                    <TableCell className="text-sm text-slate-600">
                      {item.short_name || "—"}
                    </TableCell>
                    <TableCell className="text-sm text-slate-600">
                      {item.phone || "—"}
                    </TableCell>
                    <TableCell className="text-sm text-slate-600">
                      {item.email || "—"}
                    </TableCell>
                    <TableCell>
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          item.is_active
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {item.is_active ? "Aktif" : "Pasif"}
                      </span>
                    </TableCell>
                    {isSystemAdmin && (
                      <TableCell className="px-6 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={updatingId === item.id}
                            onClick={() => openEdit(item)}
                            title="Düzenle"
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant={item.is_active ? "ghost" : "outline"}
                            disabled={updatingId === item.id}
                            onClick={() => void handleToggleActive(item)}
                          >
                            {item.is_active ? "Pasifleştir" : "Etkinleştir"}
                          </Button>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          <PaginationControls
            page={page}
            pageSize={20}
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
              {editingInstitution ? "Kurumu Düzenle" : "Yeni Kurum Ekle"}
            </DialogTitle>
            <DialogDescription>
              Kurum adı ve iletişim bilgilerini girin.
            </DialogDescription>
          </DialogHeader>

          <form className="space-y-4" onSubmit={(e) => void handleSubmit(e)}>
            <div className="space-y-1.5">
              <label
                htmlFor="inst-name"
                className="text-sm font-medium text-slate-800"
              >
                Kurum Adı
              </label>
              <Input
                id="inst-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                onBlur={(e) => setName(normalizeTurkishUpper(e.target.value))}
                placeholder="Örn: MENTEŞE KAYMAKAMLIĞI"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="inst-short"
                  className="text-sm font-medium text-slate-800"
                >
                  Kısa Ad
                </label>
                <Input
                  id="inst-short"
                  value={shortName}
                  onChange={(e) => setShortName(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="inst-phone"
                  className="text-sm font-medium text-slate-800"
                >
                  Telefon
                </label>
                <Input
                  id="inst-phone"
                  placeholder="0 (5XX) XXX XX XX"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  onBlur={(e) => setPhone(formatPhoneNumber(e.target.value))}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="inst-email"
                className="text-sm font-medium text-slate-800"
              >
                E-posta
              </label>
              <Input
                id="inst-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="inst-address"
                className="text-sm font-medium text-slate-800"
              >
                Adres
              </label>
              <textarea
                id="inst-address"
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400"
              />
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
                  : editingInstitution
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
