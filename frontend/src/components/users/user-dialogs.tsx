"use client";

import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  PasswordChecklist,
  PasswordInputWithGenerator,
} from "@/components/users/credentials-checklist";
import { InstitutionPicker } from "@/components/users/institution-picker";
import { ROLE_DETAILS } from "@/lib/rbac";
import { normalizeTurkishTitle, normalizeTurkishUpper } from "@/lib/text";
import type { ContactOption } from "@/services/contacts";
import type { ApplicationRole, ManagedUser } from "@/services/users";

interface UserEditDialogProps {
  editingUser: ManagedUser | null;
  onClose: () => void;
  isSaving: boolean;
  error: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  email: string;
  setEmail: (value: string) => void;
  role: ApplicationRole;
  setRole: (value: ApplicationRole) => void;
  firstName: string;
  setFirstName: (value: string) => void;
  lastName: string;
  setLastName: (value: string) => void;
  institutionId: string;
  setInstitutionId: (value: string) => void;
  password: string;
  setPassword: (value: string) => void;
  isSystemAdmin: boolean;
  availableRoles: ApplicationRole[];
  institutions: ContactOption[];
  onInstitutionCreated: (created: ContactOption) => void;
  isApplicationRole: (value: string) => value is ApplicationRole;
}

export function UserEditDialog({
  editingUser,
  onClose,
  isSaving,
  error,
  onSubmit,
  email,
  setEmail,
  role,
  setRole,
  firstName,
  setFirstName,
  lastName,
  setLastName,
  institutionId,
  setInstitutionId,
  password,
  setPassword,
  isSystemAdmin,
  availableRoles,
  institutions,
  onInstitutionCreated,
  isApplicationRole,
}: UserEditDialogProps) {
  return (
    <Dialog
      open={editingUser !== null}
      onOpenChange={(open) => !isSaving && !open && onClose()}
    >
      <DialogContent className="max-h-[90vh] overflow-x-hidden overflow-y-auto sm:max-w-lg" showCloseButton={!isSaving}>
        <DialogHeader>
          <DialogTitle>Kullanıcıyı Düzenle</DialogTitle>
          <DialogDescription>
            Kullanıcı bilgilerini, rolünü ve kurum atamasını güncelleyin.
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-4" onSubmit={onSubmit}>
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
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onBlur={(e) => setEmail(e.target.value.trim().toLowerCase())}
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
                value={role}
                onChange={(e) => {
                  if (isApplicationRole(e.target.value)) {
                    setRole(e.target.value);
                  }
                }}
              >
                {availableRoles.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              <p className="text-xs text-slate-500">
                {ROLE_DETAILS[role].summary}
              </p>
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
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                onBlur={(e) => setFirstName(normalizeTurkishTitle(e.target.value))}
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
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                onBlur={(e) => setLastName(normalizeTurkishUpper(e.target.value))}
              />
            </div>
          </div>

          {isSystemAdmin && (
            <InstitutionPicker
              institutions={institutions}
              value={institutionId}
              required={role !== "Sistem Yöneticisi"}
              onChange={setInstitutionId}
              onInstitutionCreated={onInstitutionCreated}
            />
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="edit-password"
              className="text-sm font-medium text-slate-800"
            >
              Yeni Şifre (isteğe bağlı)
            </label>
            <PasswordInputWithGenerator
              id="edit-password"
              placeholder="Değiştirmek istemiyorsanız boş bırakın"
              value={password}
              onChange={setPassword}
            />
            {password && (
              <PasswordChecklist password={password} username={email} />
            )}
          </div>

          {error && (
            <p className="text-sm text-red-700" role="alert">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isSaving}
              onClick={onClose}
            >
              Vazgeç
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? "Kaydediliyor..." : "Güncelle"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface UserCreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isSaving: boolean;
  error: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  email: string;
  setEmail: (value: string) => void;
  password: string;
  setPassword: (value: string) => void;
  firstName: string;
  setFirstName: (value: string) => void;
  lastName: string;
  setLastName: (value: string) => void;
  effectiveRole: ApplicationRole;
  setRole: (value: ApplicationRole) => void;
  institutionId: string;
  setInstitutionId: (value: string) => void;
  isSystemAdmin: boolean;
  createAvailableRoles: ApplicationRole[];
  institutions: ContactOption[];
  onInstitutionCreated: (created: ContactOption) => void;
  isApplicationRole: (value: string) => value is ApplicationRole;
}

export function UserCreateDialog({
  open,
  onOpenChange,
  isSaving,
  error,
  onSubmit,
  email,
  setEmail,
  password,
  setPassword,
  firstName,
  setFirstName,
  lastName,
  setLastName,
  effectiveRole,
  setRole,
  institutionId,
  setInstitutionId,
  isSystemAdmin,
  createAvailableRoles,
  institutions,
  onInstitutionCreated,
  isApplicationRole,
}: UserCreateDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !isSaving && onOpenChange(next)}>
      <DialogContent
        className="max-h-[90vh] overflow-x-hidden overflow-y-auto sm:max-w-lg"
        showCloseButton={!isSaving}
      >
        <DialogHeader>
          <DialogTitle>Yeni Kullanıcı</DialogTitle>
          <DialogDescription>
            Kullanıcı oluşturun ve kurum içindeki rolünü belirleyin.
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-4" onSubmit={onSubmit}>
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
              onBlur={(event) => setEmail(event.target.value.trim().toLowerCase())}
            />
          </div>

          <div className="space-y-1.5 text-sm font-medium text-slate-700">
            <label htmlFor="create-password">Geçici şifre</label>
            <PasswordInputWithGenerator
              id="create-password"
              required
              value={password}
              onChange={setPassword}
            />
            <PasswordChecklist password={password} username={email} />
            <p className="text-xs font-normal text-slate-500">
              Kullanıcı adı (e-posta) ve geçici şifre bu adrese gönderilir; ilk
              girişte şifre değiştirme zorunludur.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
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
          </div>

          <div className="space-y-1.5 text-sm font-medium text-slate-700">
            <label htmlFor="create-role">Rol</label>
            <select
              id="create-role"
              disabled={isSystemAdmin}
              className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm outline-none focus-visible:border-teal-600 focus-visible:ring-2 focus-visible:ring-teal-600/20 disabled:bg-slate-50 disabled:text-slate-600"
              value={effectiveRole}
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
                Sistem yöneticisi yalnızca Kurum Yöneticisi veya Kurum Sistem Admini
                ekleyebilir.
              </p>
            )}
            <p className="text-xs font-normal text-slate-500">
              {ROLE_DETAILS[effectiveRole].summary}
            </p>
          </div>

          {isSystemAdmin && (
            <InstitutionPicker
              institutions={institutions}
              value={institutionId}
              required={effectiveRole !== "Sistem Yöneticisi"}
              onChange={setInstitutionId}
              onInstitutionCreated={onInstitutionCreated}
            />
          )}

          {error && (
            <p className="text-sm text-red-700" role="alert">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isSaving}
              onClick={() => onOpenChange(false)}
            >
              Vazgeç
            </Button>
            <Button disabled={isSaving} type="submit">
              {isSaving ? "Oluşturuluyor..." : "Kullanıcı oluştur"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
