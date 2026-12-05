"use client";

import axios from "axios";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Pencil, ShieldCheck, UserPlus, UsersRound } from "lucide-react";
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
import { InstitutionPicker } from "@/components/users/institution-picker";
import { PasswordChecklist } from "@/components/users/credentials-checklist";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getContactOptions, type ContactOption } from "@/services/contacts";
import { normalizeTurkishTitle, normalizeTurkishUpper } from "@/lib/text";
import {
  APPLICATION_ROLES,
  createManagedUser,
  getManagedUsersPage,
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
  const [institutions, setInstitutions] = useState<ContactOption[]>([]);
  const [roleChanges, setRoleChanges] = useState<Record<number, ApplicationRole>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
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
  const canManageUsers =
    user?.role === "Sistem Yöneticisi" ||
    user?.role === "Kurum Yöneticisi";
  const isSystemAdmin = user?.role === "Sistem Yöneticisi";
  const createAvailableRoles = useMemo<ApplicationRole[]>(
    () =>
      isSystemAdmin
        ? ["Kurum Yöneticisi"]
        : APPLICATION_ROLES.filter((item) => item !== "Sistem Yöneticisi"),
    [isSystemAdmin]
  );
  const effectiveCreateRole: ApplicationRole = isSystemAdmin
    ? "Kurum Yöneticisi"
    : role;
  const availableRoles = useMemo(
    () =>
      isSystemAdmin
        ? APPLICATION_ROLES
        : APPLICATION_ROLES.filter((item) => item !== "Sistem Yöneticisi"),
    [isSystemAdmin]
  );

  const loadUsers = useCallback(async () => {
    const records = await getManagedUsersPage({ page });
    setUsers(records.results);
    setTotalCount(records.count);
    setRoleChanges({});
  }, [page]);

  useEffect(() => {
    if (isUserLoading || !canManageUsers) {
      return;
    }

    let isMounted = true;

    async function loadData() {
      setIsLoading(true);
      setErrorMessage("");
      try {
        const [records, options] = await Promise.all([
          getManagedUsersPage({ page }),
          isSystemAdmin ? getContactOptions() : Promise.resolve(null),
        ]);
        if (isMounted) {
          setUsers(records.results);
          setTotalCount(records.count);
          setInstitutions(options?.institutions ?? []);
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
  }, [canManageUsers, isSystemAdmin, isUserLoading, page]);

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
      await createManagedUser({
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
      await loadUsers();
      setStatusMessage("Kullanıcı oluşturuldu ve bilgilendirme e-postası gönderildi.", "success");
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

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm font-semibold text-[#16877F]">Sistem</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#10243A]">
          Kullanıcılar
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          {isSystemAdmin
            ? "Uygulama kullanıcılarını ve kurum erişimlerini yönetin."
            : `${user?.institution_name ?? "Kurumunuz"} kullanıcılarını yönetin.`}
        </p>
      </header>

      {errorMessage && (
        <p
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          role="alert"
        >
          {errorMessage}
        </p>
      )}

      <Card className="border-slate-200/80 shadow-sm">
        <CardHeader>
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-800">
              <UserPlus aria-hidden="true" className="size-5" />
            </span>
            <div>
              <CardTitle className="text-base">Yeni kullanıcı</CardTitle>
              <CardDescription className="mt-1">
                Kullanıcı oluşturun ve kurum içindeki rolünü belirleyin.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
            onSubmit={handleCreateUser}
          >
            <div className="space-y-1.5 text-sm font-medium text-slate-700">
              <label htmlFor="create-email">E-posta (Kullanıcı Adı)</label>
              <Input
                id="create-email"
                autoComplete="email"
                required
                type="email"
                placeholder="ornek@kurum.gov.tr"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
            <div className="space-y-1.5 text-sm font-medium text-slate-700">
              <label htmlFor="create-password">Geçici şifre</label>
              <Input
                id="create-password"
                autoComplete="new-password"
                minLength={8}
                required
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
              <PasswordChecklist password={password} username={email} />
              <p className="text-xs font-normal text-slate-500">
                Kullanıcı adı (e-posta) ve geçici şifre bu adrese gönderilir; ilk girişte şifre değiştirme zorunludur.
              </p>
            </div>
            <div className="space-y-1.5 text-sm font-medium text-slate-700">
              <label htmlFor="create-role">Rol</label>
              <select
                id="create-role"
                disabled={isSystemAdmin}
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm outline-none focus-visible:border-teal-600 focus-visible:ring-2 focus-visible:ring-teal-600/20 disabled:bg-slate-50 disabled:text-slate-600"
                value={effectiveCreateRole}
                onChange={(event) => {
                  if (isApplicationRole(event.target.value)) {
                    setRole(event.target.value);
                  }
                }}
              >
                {createAvailableRoles.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              {isSystemAdmin && (
                <p className="text-xs font-normal text-slate-500">
                  Sistem yöneticisi yalnızca Kurum Yöneticisi ekleyebilir.
                </p>
              )}
            </div>
            <label className="space-y-1.5 text-sm font-medium text-slate-700">
              Ad
              <Input
                value={firstName}
                onChange={(event) => setFirstName(event.target.value)}
                onBlur={(event) =>
                  setFirstName(normalizeTurkishTitle(event.target.value))
                }
              />
            </label>
            <label className="space-y-1.5 text-sm font-medium text-slate-700">
              Soyad
              <Input
                value={lastName}
                onChange={(event) => setLastName(event.target.value)}
                onBlur={(event) =>
                  setLastName(normalizeTurkishUpper(event.target.value))
                }
              />
            </label>
            {isSystemAdmin && (
              <InstitutionPicker
                institutions={institutions}
                value={institutionId}
                required={effectiveCreateRole !== "Sistem Yöneticisi"}
                onChange={setInstitutionId}
                onInstitutionCreated={(created) =>
                  setInstitutions((prev) =>
                    [...prev, created].sort((a, b) =>
                      a.name.localeCompare(b.name, "tr")
                    )
                  )
                }
              />
            )}
            {formError && (
              <p className="text-sm text-red-700 sm:col-span-2 xl:col-span-3" role="alert">
                {formError}
              </p>
            )}
            <div className="sm:col-span-2 xl:col-span-3">
              <Button disabled={isSaving} type="submit">
                {isSaving ? "Oluşturuluyor..." : "Kullanıcı oluştur"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="overflow-hidden border-slate-200/80 shadow-sm">
        <CardHeader>
          <div className="flex items-center justify-between gap-4">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <UsersRound aria-hidden="true" className="size-4 text-teal-700" />
                Kullanıcı listesi
              </CardTitle>
              <CardDescription className="mt-1">
                {totalCount.toLocaleString("tr-TR")} kullanıcı
              </CardDescription>
            </div>
            <ShieldCheck aria-hidden="true" className="size-5 text-slate-400" />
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
                        @{managedUser.username}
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
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                          managedUser.is_active
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {managedUser.is_active ? "Aktif" : "Pasif"}
                      </span>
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

      <Dialog
        open={editingUser !== null}
        onOpenChange={(open) => !isEditSaving && !open && setEditingUser(null)}
      >
        <DialogContent className="sm:max-w-lg" showCloseButton={!isEditSaving}>
          <DialogHeader>
            <DialogTitle>Kullanıcıyı Düzenle</DialogTitle>
            <DialogDescription>
              Kullanıcı bilgilerini, rolünü ve kurum atamasını güncelleyin.
            </DialogDescription>
          </DialogHeader>

          <form className="space-y-4" onSubmit={(e) => void handleEditSubmit(e)}>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="edit-email"
                  className="text-sm font-medium text-slate-800"
                >
                  E-posta (Kullanıcı Adı)
                </label>
                <Input
                  id="edit-email"
                  required
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="edit-role"
                  className="text-sm font-medium text-slate-800"
                >
                  Rol
                </label>
                <select
                  id="edit-role"
                  className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm"
                  value={editRole}
                  onChange={(e) => {
                    if (isApplicationRole(e.target.value)) {
                      setEditRole(e.target.value);
                    }
                  }}
                >
                  {availableRoles.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="edit-first-name"
                  className="text-sm font-medium text-slate-800"
                >
                  Ad
                </label>
                <Input
                  id="edit-first-name"
                  value={editFirstName}
                  onChange={(e) => setEditFirstName(e.target.value)}
                  onBlur={(e) =>
                    setEditFirstName(normalizeTurkishTitle(e.target.value))
                  }
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="edit-last-name"
                  className="text-sm font-medium text-slate-800"
                >
                  Soyad
                </label>
                <Input
                  id="edit-last-name"
                  value={editLastName}
                  onChange={(e) => setEditLastName(e.target.value)}
                  onBlur={(e) =>
                    setEditLastName(normalizeTurkishUpper(e.target.value))
                  }
                />
              </div>
            </div>

            {isSystemAdmin && (
              <InstitutionPicker
                institutions={institutions}
                value={editInstitutionId}
                required={editRole !== "Sistem Yöneticisi"}
                onChange={setEditInstitutionId}
                onInstitutionCreated={(created) =>
                  setInstitutions((prev) =>
                    [...prev, created].sort((a, b) =>
                      a.name.localeCompare(b.name, "tr")
                    )
                  )
                }
              />
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="edit-password"
                className="text-sm font-medium text-slate-800"
              >
                Yeni Şifre (isteğe bağlı)
              </label>
              <Input
                id="edit-password"
                type="password"
                autoComplete="new-password"
                placeholder="Değiştirmek istemiyorsanız boş bırakın"
                value={editPassword}
                onChange={(e) => setEditPassword(e.target.value)}
              />
              {editPassword && (
                <PasswordChecklist
                  password={editPassword}
                  username={editEmail}
                />
              )}
            </div>

            {editError && (
              <p className="text-sm text-red-700" role="alert">
                {editError}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isEditSaving}
                onClick={() => setEditingUser(null)}
              >
                Vazgeç
              </Button>
              <Button type="submit" disabled={isEditSaving}>
                {isEditSaving ? "Kaydediliyor..." : "Güncelle"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
