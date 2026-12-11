"use client";

import axios from "axios";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Download, FileSpreadsheet, Mail, Pencil, Printer, Search, ShieldCheck, Trash2, UserPlus, UsersRound } from "lucide-react";
import { useCurrentUser } from "@/components/layout/current-user-context";
import { useStatusBar } from "@/components/layout/status-context";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
  UserCreateDialog,
  UserEditDialog,
} from "@/components/users/user-dialogs";
import { RoleGuideDialog } from "@/components/users/role-guide";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getContactOptions, type ContactOption } from "@/services/contacts";
import { openPrintableReportTab } from "@/lib/print-report";
import { normalizeTurkishTitle, normalizeTurkishUpper } from "@/lib/text";
import { type ExportFormat } from "@/services/auditlogs";
import {
  APPLICATION_ROLES,
  canManageUsersRole,
  createManagedUser,
  downloadUsersReport,
  getManagedUsersPage,
  isSystemAdminRole,
  permanentlyDeleteManagedUser,
  resendUserInvite,
  updateManagedUser,
  type ApplicationRole,
  type ManagedUser,
} from "@/services/users";

function getErrorMessage(error: unknown, fallback: string) {
  if (!axios.isAxiosError(error)) {
    return fallback;
  }

  const data = error.response?.data;
  if (typeof data !== "object" || data === null) {
    return fallback;
  }

  const detail = "detail" in data ? data.detail : undefined;
  if (typeof detail === "string") {
    return detail;
  }

  const message = Object.values(data)
    .flatMap((value) => (Array.isArray(value) ? value : [value]))
    .find((value): value is string => typeof value === "string");

  return message ?? fallback;
}

function isApplicationRole(value: string): value is ApplicationRole {
  return APPLICATION_ROLES.some((role) => role === value);
}

export default function UsersPage() {
  const { user, isLoading: isUserLoading } = useCurrentUser();
  const { setPageSummary, setStatusMessage } = useStatusBar();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<"all" | "active" | "inactive">("all");
  const [roleFilter, setRoleFilter] = useState("");
  const [institutionFilter, setInstitutionFilter] = useState("");
  const [isExporting, setIsExporting] = useState(false);
  const [institutions, setInstitutions] = useState<ContactOption[]>([]);
  const [roleChanges, setRoleChanges] = useState<Record<number, ApplicationRole>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isRoleGuideOpen, setIsRoleGuideOpen] = useState(false);
  const [userToDelete, setUserToDelete] = useState<ManagedUser | null>(null);
  const [isDeletingUser, setIsDeletingUser] = useState(false);
  const [deleteUserError, setDeleteUserError] = useState("");
  const [formError, setFormError] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<ApplicationRole>("Görüntüleyici");
  const [institutionId, setInstitutionId] = useState("");

  const [editingUser, setEditingUser] = useState<ManagedUser | null>(null);
  const [editFirstName, setEditFirstName] = useState("");
  const [editLastName, setEditLastName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editRole, setEditRole] = useState<ApplicationRole>("Görüntüleyici");
  const [editInstitutionId, setEditInstitutionId] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [isEditSaving, setIsEditSaving] = useState(false);
  const [editError, setEditError] = useState("");
  const canManageUsers = canManageUsersRole(user?.role);
  const isSystemAdmin = isSystemAdminRole(user?.role);
  const createAvailableRoles = useMemo<ApplicationRole[]>(
    () =>
      isSystemAdmin
        ? ["Kurum Yöneticisi", "Kurum Sistem Admini"]
        : APPLICATION_ROLES.filter((item) => item !== "Sistem Yöneticisi"),
    [isSystemAdmin]
  );
  const effectiveCreateRole: ApplicationRole = isSystemAdmin
    ? role === "Kurum Sistem Admini"
      ? "Kurum Sistem Admini"
      : "Kurum Yöneticisi"
    : role;
  const availableRoles = useMemo<ApplicationRole[]>(
    () =>
      isSystemAdmin
        ? ["Kurum Yöneticisi", "Kurum Sistem Admini"]
        : APPLICATION_ROLES.filter((item) => item !== "Sistem Yöneticisi"),
    [isSystemAdmin]
  );

  const userFilterParams = useMemo(
    () => ({
      search: search.trim() || undefined,
      is_active: activeFilter === "all" ? undefined : activeFilter === "active",
      role: roleFilter || undefined,
      institution:
        isSystemAdmin && institutionFilter
          ? Number(institutionFilter)
          : undefined,
    }),
    [activeFilter, institutionFilter, isSystemAdmin, roleFilter, search]
  );

  const loadUsers = useCallback(async () => {
    const records = await getManagedUsersPage({ page, ...userFilterParams });
    setUsers(records.results);
    setTotalCount(records.count);
    setRoleChanges({});
  }, [page, userFilterParams]);

  useEffect(() => {
    if (isUserLoading || !canManageUsers) {
      return;
    }

    let isMounted = true;

    async function loadData() {
      setErrorMessage("");
      try {
        const [records, options] = await Promise.all([
          getManagedUsersPage({ page, ...userFilterParams }),
          isSystemAdmin && institutions.length === 0
            ? getContactOptions()
            : Promise.resolve(null),
        ]);
        if (isMounted) {
          setUsers(records.results);
          setTotalCount(records.count);
          if (options) {
            setInstitutions(options.institutions ?? []);
          }
        }
      } catch (error: unknown) {
        if (isMounted) {
          setErrorMessage(
            getErrorMessage(error, "Kullanıcı listesi yüklenemedi.")
          );
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    void loadData();
    return () => {
      isMounted = false;
    };
  }, [
    canManageUsers,
    institutions.length,
    isSystemAdmin,
    isUserLoading,
    page,
    userFilterParams,
  ]);

  useEffect(() => {
    if (!isLoading && canManageUsers) {
      setPageSummary(
        `Toplam ${totalCount.toLocaleString("tr-TR")} kullanıcı kayıtlı`
      );
    }
    return () => setPageSummary(null);
  }, [canManageUsers, isLoading, setPageSummary, totalCount]);

  async function handleCreateUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    setIsSaving(true);

    try {
      const normalizedEmail = email.trim().toLowerCase();
      const created = await createManagedUser({
        username: normalizedEmail,
        password,
        first_name: normalizeTurkishTitle(firstName),
        last_name: normalizeTurkishUpper(lastName),
        email: normalizedEmail,
        role_assignment: effectiveCreateRole,
        ...(isSystemAdmin && institutionId
          ? { institution: Number(institutionId) }
          : {}),
      });
      setPassword("");
      setFirstName("");
      setLastName("");
      setEmail("");
      setRole(isSystemAdmin ? "Kurum Yöneticisi" : "Görüntüleyici");
      setInstitutionId("");
      setIsCreateOpen(false);
      await loadUsers();
      if (created.email_warnings?.length) {
        setStatusMessage(created.email_warnings.join(" "), "error");
      } else {
        setStatusMessage(
          "Kullanıcı oluşturuldu ve bilgilendirme e-postası gönderildi.",
          "success"
        );
      }
    } catch (error: unknown) {
      setFormError(getErrorMessage(error, "Kullanıcı oluşturulamadı."));
    } finally {
      setIsSaving(false);
    }
  }

  async function handleRoleSave(managedUser: ManagedUser) {
    const nextRole = roleChanges[managedUser.id];
    if (!nextRole || nextRole === managedUser.role) {
      return;
    }

    setUpdatingId(managedUser.id);
    setErrorMessage("");
    try {
      const updated = await updateManagedUser(managedUser.id, {
        role_assignment: nextRole,
      });
      setUsers((current) =>
        current.map((item) => (item.id === updated.id ? updated : item))
      );
      setRoleChanges((current) => {
        const next = { ...current };
        delete next[managedUser.id];
        return next;
      });
    } catch (error: unknown) {
      setErrorMessage(getErrorMessage(error, "Kullanıcı rolü güncellenemedi."));
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleActiveToggle(managedUser: ManagedUser) {
    setUpdatingId(managedUser.id);
    setErrorMessage("");
    try {
      const updated = await updateManagedUser(managedUser.id, {
        is_active: !managedUser.is_active,
      });
      setUsers((current) =>
        current.map((item) => (item.id === updated.id ? updated : item))
      );
    } catch (error: unknown) {
      setErrorMessage(
        getErrorMessage(error, "Kullanıcı durumu güncellenemedi.")
      );
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleResendInvite(managedUser: ManagedUser) {
    setUpdatingId(managedUser.id);
    setErrorMessage("");
    try {
      const res = await resendUserInvite(managedUser.id);
      setUsers((current) =>
        current.map((item) =>
          item.id === managedUser.id
            ? { ...item, must_change_password: true }
            : item
        )
      );
      setStatusMessage(
        `${res.email} adresine yeni geçici şifre gönderildi.`,
        "success"
      );
    } catch (error: unknown) {
      setErrorMessage(getErrorMessage(error, "Davet e-postası gönderilemedi."));
    } finally {
      setUpdatingId(null);
    }
  }

  function openCreateDialog() {
    setPassword("");
    setFirstName("");
    setLastName("");
    setEmail("");
    setRole(isSystemAdmin ? "Kurum Yöneticisi" : "Görüntüleyici");
    setInstitutionId("");
    setFormError("");
    setIsCreateOpen(true);
  }

  function openEditDialog(managedUser: ManagedUser) {
    setEditingUser(managedUser);
    setEditFirstName(normalizeTurkishTitle(managedUser.first_name ?? ""));
    setEditLastName(normalizeTurkishUpper(managedUser.last_name ?? ""));
    setEditEmail((managedUser.email || managedUser.username || "").toLowerCase());
    setEditRole(managedUser.role ?? "Görüntüleyici");
    setEditInstitutionId(
      managedUser.institution ? String(managedUser.institution) : ""
    );
    setEditPassword("");
    setEditError("");
  }

  async function handleEditSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingUser) return;
    setIsEditSaving(true);
    setEditError("");

    try {
      const normalizedEmail = editEmail.trim().toLowerCase();
      const updated = await updateManagedUser(editingUser.id, {
        username: normalizedEmail,
        first_name: normalizeTurkishTitle(editFirstName),
        last_name: normalizeTurkishUpper(editLastName),
        email: normalizedEmail,
        role_assignment: editRole,
        ...(isSystemAdmin
          ? {
              institution: editInstitutionId
                ? Number(editInstitutionId)
                : null,
            }
          : {}),
        ...(editPassword ? { password: editPassword } : {}),
      });
      setUsers((current) =>
        current.map((item) => (item.id === updated.id ? updated : item))
      );
      setEditingUser(null);
      setStatusMessage("Kullanıcı bilgileri güncellendi.", "success");
    } catch (error: unknown) {
      setEditError(getErrorMessage(error, "Kullanıcı güncellenemedi."));
    } finally {
      setIsEditSaving(false);
    }
  }

  if (isUserLoading) {
    return <p className="text-sm text-slate-500">Kullanıcılar yükleniyor...</p>;
  }

  if (!canManageUsers) {
    return (
      <Card className="border-amber-200">
        <CardHeader>
          <CardTitle className="text-amber-900">Erişim yetkisi gerekli</CardTitle>
          <CardDescription>
            Bu sayfayı yalnızca sistem ve kurum yöneticileri kullanabilir.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (isLoading) {
    return <p className="text-sm text-slate-500">Kullanıcılar yükleniyor...</p>;
  }

  async function handleConfirmPermanentDelete() {
    if (!userToDelete) {
      return;
    }
    setIsDeletingUser(true);
    setDeleteUserError("");
    try {
      await permanentlyDeleteManagedUser(userToDelete.id);
      const deletedName =
        [userToDelete.first_name, userToDelete.last_name]
          .filter(Boolean)
          .join(" ") || userToDelete.username;
      setUsers((prev) => prev.filter((item) => item.id !== userToDelete.id));
      setTotalCount((prev) => Math.max(0, prev - 1));
      setUserToDelete(null);
      setStatusMessage(
        `${deletedName} kullanıcısı kalıcı olarak silindi.`,
        "success"
      );
    } catch (error: unknown) {
      setDeleteUserError(
        getErrorMessage(
          error,
          "Kullanıcı kalıcı olarak silinemedi."
        )
      );
    } finally {
      setIsDeletingUser(false);
    }
  }

  async function handleExport(format: ExportFormat) {
    setIsExporting(true);
    try {
      await downloadUsersReport(userFilterParams, format);
      setStatusMessage(
        `Kullanıcı listesi ${format === "xlsx" ? "Excel (.xlsx)" : "CSV"} olarak indirildi.`,
        "success"
      );
    } catch {
      setStatusMessage("Kullanıcı raporu indirilemedi.", "error");
    } finally {
      setIsExporting(false);
    }
  }

  async function handlePrintUsers() {
    try {
      const records = await getManagedUsersPage({
        page: 1,
        page_size: 500,
        ...userFilterParams,
      });
      const filterLabel =
        activeFilter === "active"
          ? "Aktif Kullanıcılar"
          : activeFilter === "inactive"
            ? "Pasif Kullanıcılar"
            : "Tüm Kullanıcılar";
      const preparedBy =
        [user?.first_name, user?.last_name].filter(Boolean).join(" ") ||
        user?.username ||
        "Yönetici";
      const opened = openPrintableReportTab({
        title: `Kullanıcı Listesi Raporu (${filterLabel})`,
        institutionName: isSystemAdmin
          ? (institutions.find((i) => String(i.id) === institutionFilter)?.name ??
            "Protokol360 Sistem Yönetimi")
          : (user?.institution_name ?? "Kurum"),
        institutionLogoUrl: !isSystemAdmin ? (user?.institution_logo ?? null) : null,
        preparedBy,
        dateRangeLabel: [
          filterLabel,
          roleFilter ? `Rol: ${roleFilter}` : "",
          search.trim() ? `Arama: ${search.trim()}` : "",
        ]
          .filter(Boolean)
          .join(" • "),
        sections: [
          {
            heading: `Kullanıcılar (${records.count} kayıt)`,
            headers: [
              "Ad Soyad",
              "E-posta / Kullanıcı Adı",
              "Kurum",
              "Rol",
              "Durum",
            ],
            rows: records.results.map((u) => [
              [u.first_name, u.last_name].filter(Boolean).join(" ") ||
                u.username,
              u.username,
              u.institution_name || "Sistem",
              u.role || "Rol atanmadı",
              u.is_active ? "Aktif" : "Pasif",
            ]),
          },
        ],
      });
      if (!opened) {
        setStatusMessage(
          "Açılır pencere engellendi; lütfen tarayıcı izinlerini kontrol edin.",
          "warning"
        );
      }
    } catch {
      setStatusMessage("Yazdırılabilir rapor hazırlanamadı.", "error");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Kullanıcılar
          </h1>
          <p className="text-sm text-slate-600">
            {isSystemAdmin
              ? "Uygulama kullanıcılarını ve kurum erişimlerini yönetin."
              : `${user?.institution_name ?? "Kurumunuz"} kullanıcılarını yönetin.`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setIsRoleGuideOpen(true)}
            className="gap-1.5"
          >
            <ShieldCheck className="size-4 text-[#16877F]" aria-hidden="true" />
            Rol Yetkileri
          </Button>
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
            onClick={() => void handlePrintUsers()}
            className="gap-1.5"
          >
            <Printer className="size-4" aria-hidden="true" />
            PDF / Yazdır
          </Button>
          <Button onClick={openCreateDialog}>
            <UserPlus className="mr-2 size-4" aria-hidden="true" />
            Yeni Kullanıcı
          </Button>
        </div>
      </div>

      {errorMessage && (
        <p
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          role="alert"
        >
          {errorMessage}
        </p>
      )}

      <Card className="overflow-hidden border-slate-200/80 shadow-sm">
        <CardHeader className="border-b border-teal-100/80 bg-gradient-to-r from-teal-50/80 via-white to-slate-50/70 pb-4">
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
                  <UsersRound aria-hidden="true" className="size-4 text-[#16877F]" />
                  Hızlı Arama ve Kullanıcı Listesi
                </CardTitle>
                <CardDescription>
                  {totalCount.toLocaleString("tr-TR")} kullanıcı
                </CardDescription>
              </div>
              {(search || institutionFilter || roleFilter || activeFilter !== "all") && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setInstitutionFilter("");
                    setRoleFilter("");
                    setActiveFilter("all");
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
                  aria-label="Kullanıcılarda ara"
                  className="h-11 rounded-xl border-2 border-teal-200/90 bg-white pl-10 text-sm shadow-xs placeholder:text-slate-400 focus-visible:border-[#16877F] focus-visible:ring-teal-500/20"
                  placeholder="Kullanıcı ara: Ad, soyad, e-posta veya ünvan..."
                  type="search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isSystemAdmin && (
                  <select
                    aria-label="Kurum filtresi"
                    value={institutionFilter}
                    onChange={(e) => {
                      setInstitutionFilter(e.target.value);
                      setPage(1);
                    }}
                    className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus-visible:border-[#16877F]"
                  >
                    <option value="">Tüm Kurumlar</option>
                    {institutions.map((inst) => (
                      <option key={inst.id} value={String(inst.id)}>
                        {inst.name}
                      </option>
                    ))}
                  </select>
                )}

                <select
                  aria-label="Rol filtresi"
                  value={roleFilter}
                  onChange={(e) => {
                    setRoleFilter(e.target.value);
                    setPage(1);
                  }}
                  className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus-visible:border-[#16877F]"
                >
                  <option value="">Tüm Roller</option>
                  {availableRoles.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>

                <div className="inline-flex h-11 items-center rounded-xl border border-slate-200 bg-white p-1 text-xs">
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
                      className={`h-8 cursor-pointer rounded-lg px-3 font-medium transition-colors ${
                        activeFilter === tab.id
                          ? "bg-[#16877F] text-white shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          <Table className="min-w-[850px] text-left">
            <TableHeader className="border-y border-slate-100 bg-slate-50/80">
              <TableRow className="hover:bg-transparent">
                <TableHead className="px-6">Kullanıcı</TableHead>
                {isSystemAdmin && <TableHead>Kurum</TableHead>}
                <TableHead>Rol</TableHead>
                <TableHead>Durum</TableHead>
                <TableHead className="px-6 text-right">İşlem</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((managedUser) => {
                const selectedRole =
                  roleChanges[managedUser.id] ??
                  managedUser.role ??
                  "Görüntüleyici";
                const isSelf = managedUser.id === user?.id;

                return (
                  <TableRow key={managedUser.id}>
                    <TableCell className="px-6 py-4">
                      <p className="font-semibold text-slate-800">
                        {[managedUser.first_name, managedUser.last_name]
                          .filter(Boolean)
                          .join(" ") || managedUser.username}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {managedUser.username}
                      </p>
                    </TableCell>
                    {isSystemAdmin && (
                      <TableCell className="text-slate-600">
                        {managedUser.institution_name || "Sistem"}
                      </TableCell>
                    )}
                    <TableCell>
                      <select
                        aria-label={`${managedUser.username} rolü`}
                        className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm"
                        disabled={isSelf || updatingId === managedUser.id}
                        value={selectedRole}
                        onChange={(event) => {
                          const nextRole = event.target.value;
                          if (isApplicationRole(nextRole)) {
                            setRoleChanges((current) => ({
                              ...current,
                              [managedUser.id]: nextRole,
                            }));
                          }
                        }}
                      >
                        {availableRoles.map((item) => (
                          <option key={item} value={item}>
                            {item}
                          </option>
                        ))}
                        {managedUser.role === "Sistem Yöneticisi" &&
                          !isSystemAdmin && (
                            <option value="Sistem Yöneticisi">
                              Sistem Yöneticisi
                            </option>
                          )}
                      </select>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                            managedUser.is_active
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {managedUser.is_active ? "Aktif" : "Pasif"}
                        </span>
                        {managedUser.is_active &&
                          managedUser.must_change_password && (
                            <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">
                              İlk giriş bekliyor
                            </span>
                          )}
                      </div>
                    </TableCell>
                    <TableCell className="px-6 py-3">
                      <div className="flex justify-end gap-2">
                        {roleChanges[managedUser.id] &&
                          roleChanges[managedUser.id] !== managedUser.role && (
                            <Button
                              disabled={updatingId === managedUser.id}
                              onClick={() => void handleRoleSave(managedUser)}
                              size="sm"
                              type="button"
                              variant="outline"
                            >
                              Kaydet
                            </Button>
                          )}
                        {managedUser.is_active && Boolean(managedUser.email) && (
                          <Button
                            disabled={updatingId === managedUser.id}
                            onClick={() => void handleResendInvite(managedUser)}
                            size="sm"
                            type="button"
                            variant="ghost"
                            title="Geçici şifre / davet e-postası gönder"
                          >
                            <Mail className="size-4" />
                          </Button>
                        )}
                        <Button
                          disabled={updatingId === managedUser.id}
                          onClick={() => openEditDialog(managedUser)}
                          size="sm"
                          type="button"
                          variant="ghost"
                          title="Kullanıcıyı düzenle"
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          disabled={isSelf || updatingId === managedUser.id}
                          onClick={() => void handleActiveToggle(managedUser)}
                          size="sm"
                          type="button"
                          variant={managedUser.is_active ? "ghost" : "outline"}
                        >
                          {managedUser.is_active ? "Devre dışı bırak" : "Etkinleştir"}
                        </Button>
                        {!isSelf && !managedUser.is_active && (
                          <Button
                            disabled={
                              updatingId === managedUser.id ||
                              !managedUser.can_permanently_delete
                            }
                            onClick={() => {
                              setDeleteUserError("");
                              setUserToDelete(managedUser);
                            }}
                            size="sm"
                            type="button"
                            variant="ghost"
                            className={
                              managedUser.can_permanently_delete
                                ? "text-red-600 hover:bg-red-50 hover:text-red-700"
                                : "text-slate-400"
                            }
                            title={
                              managedUser.can_permanently_delete
                                ? "Pasif ve kaydı olmayan kullanıcıyı kalıcı olarak sil"
                                : (managedUser.permanent_delete_reason ??
                                  "Bu kullanıcı kalıcı olarak silinemez")
                            }
                          >
                            <Trash2 className="mr-1 size-4" aria-hidden="true" />
                            Kalıcı Sil
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
              {users.length === 0 && (
                <TableRow>
                  <TableCell
                    className="px-6 py-12 text-center text-sm text-slate-500"
                    colSpan={isSystemAdmin ? 5 : 4}
                  >
                    Henüz kullanıcı bulunmuyor.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          <PaginationControls
            page={page}
            pageSize={20}
            totalCount={totalCount}
            onPageChange={setPage}
          />
        </CardContent>
      </Card>

      <UserEditDialog
        editingUser={editingUser}
        onClose={() => setEditingUser(null)}
        isSaving={isEditSaving}
        error={editError}
        onSubmit={(e) => void handleEditSubmit(e)}
        email={editEmail}
        setEmail={setEditEmail}
        role={editRole}
        setRole={setEditRole}
        firstName={editFirstName}
        setFirstName={setEditFirstName}
        lastName={editLastName}
        setLastName={setEditLastName}
        institutionId={editInstitutionId}
        setInstitutionId={setEditInstitutionId}
        password={editPassword}
        setPassword={setEditPassword}
        isSystemAdmin={isSystemAdmin}
        availableRoles={availableRoles}
        institutions={institutions}
        onInstitutionCreated={(created) =>
          setInstitutions((prev) =>
            [...prev, created].sort((a, b) => a.name.localeCompare(b.name, "tr"))
          )
        }
        isApplicationRole={isApplicationRole}
      />

      <UserCreateDialog
        open={isCreateOpen}
        onOpenChange={setIsCreateOpen}
        isSaving={isSaving}
        error={formError}
        onSubmit={handleCreateUser}
        email={email}
        setEmail={setEmail}
        password={password}
        setPassword={setPassword}
        firstName={firstName}
        setFirstName={setFirstName}
        lastName={lastName}
        setLastName={setLastName}
        effectiveRole={effectiveCreateRole}
        setRole={setRole}
        institutionId={institutionId}
        setInstitutionId={setInstitutionId}
        isSystemAdmin={isSystemAdmin}
        createAvailableRoles={createAvailableRoles}
        institutions={institutions}
        onInstitutionCreated={(created) =>
          setInstitutions((prev) =>
            [...prev, created].sort((a, b) => a.name.localeCompare(b.name, "tr"))
          )
        }
        isApplicationRole={isApplicationRole}
      />

      <RoleGuideDialog
        open={isRoleGuideOpen}
        onOpenChange={setIsRoleGuideOpen}
        currentRole={user?.role}
      />

      <Dialog
        open={userToDelete !== null}
        onOpenChange={(open) => {
          if (!isDeletingUser && !open) {
            setUserToDelete(null);
            setDeleteUserError("");
          }
        }}
      >
        <DialogContent className="sm:max-w-md" showCloseButton={!isDeletingUser}>
          <DialogHeader>
            <DialogTitle className="text-red-700">
              Kullanıcıyı Kalıcı Olarak Sil
            </DialogTitle>
            <DialogDescription>
              <strong>
                {userToDelete
                  ? [userToDelete.first_name, userToDelete.last_name]
                      .filter(Boolean)
                      .join(" ") || userToDelete.username
                  : ""}
              </strong>{" "}
              ({userToDelete?.username}) hesabı pasif durumda ve sistemde hiç
              işlem/giriş kaydı bulunmuyor. Bu işlem geri alınamaz.
            </DialogDescription>
          </DialogHeader>

          {deleteUserError && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {deleteUserError}
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isDeletingUser}
              onClick={() => {
                setUserToDelete(null);
                setDeleteUserError("");
              }}
            >
              Vazgeç
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isDeletingUser}
              onClick={() => void handleConfirmPermanentDelete()}
            >
              {isDeletingUser ? "Siliniyor..." : "Evet, Kalıcı Sil"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
