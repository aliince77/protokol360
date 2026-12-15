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
import { PasswordInputWithGenerator } from "@/components/users/credentials-checklist";
import { formatPhoneInput, formatPhoneNumber } from "@/lib/phone";
import { normalizeTurkishTitle, normalizeTurkishUpper } from "@/lib/text";
import type { ApplicantType, Institution } from "@/services/institutions";

interface InstitutionFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingInstitution: Institution | null;
  isSaving: boolean;
  formError: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  name: string;
  setName: (value: string) => void;
  shortName: string;
  setShortName: (value: string) => void;
  institutionType?: ApplicantType;
  setInstitutionType?: (value: ApplicantType) => void;
  email: string;
  setEmail: (value: string) => void;
  phone: string;
  setPhone: (value: string) => void;
  landline1: string;
  setLandline1: (value: string) => void;
  landline2: string;
  setLandline2: (value: string) => void;
  address: string;
  setAddress: (value: string) => void;
  managerFirstName: string;
  setManagerFirstName: (value: string) => void;
  managerLastName: string;
  setManagerLastName: (value: string) => void;
  managerTitle: string;
  setManagerTitle: (value: string) => void;
  managerPhone: string;
  setManagerPhone: (value: string) => void;
  managerEmail: string;
  setManagerEmail: (value: string) => void;
  managerPassword: string;
  setManagerPassword: (value: string) => void;
  sysadminFirstName: string;
  setSysadminFirstName: (value: string) => void;
  sysadminLastName: string;
  setSysadminLastName: (value: string) => void;
  sysadminTitle: string;
  setSysadminTitle: (value: string) => void;
  sysadminPhone: string;
  setSysadminPhone: (value: string) => void;
  sysadminEmail: string;
  setSysadminEmail: (value: string) => void;
}

export function InstitutionFormDialog({
  open,
  onOpenChange,
  editingInstitution,
  isSaving,
  formError,
  onSubmit,
  name,
  setName,
  shortName,
  setShortName,
  institutionType = "institution",
  setInstitutionType,
  email,
  setEmail,
  phone,
  setPhone,
  landline1,
  setLandline1,
  landline2,
  setLandline2,
  address,
  setAddress,
  managerFirstName,
  setManagerFirstName,
  managerLastName,
  setManagerLastName,
  managerTitle,
  setManagerTitle,
  managerPhone,
  setManagerPhone,
  managerEmail,
  setManagerEmail,
  managerPassword,
  setManagerPassword,
  sysadminFirstName,
  setSysadminFirstName,
  sysadminLastName,
  setSysadminLastName,
  sysadminTitle,
  setSysadminTitle,
  sysadminPhone,
  setSysadminPhone,
  sysadminEmail,
  setSysadminEmail,
}: InstitutionFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !isSaving && onOpenChange(next)}>
      <DialogContent
        className="max-h-[90vh] overflow-x-hidden overflow-y-auto sm:max-w-xl"
        showCloseButton={!isSaving}
      >
        <DialogHeader>
          <DialogTitle>
            {editingInstitution ? "Kurumu Düzenle" : "Yeni Kurum Ekle"}
          </DialogTitle>
          <DialogDescription>
            Kurum iletişim bilgilerini, Kurum Yöneticisi ve isteğe bağlı Sistem
            Admini bilgilerini girin.
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-5" onSubmit={onSubmit}>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label
                htmlFor="inst-name"
                className="text-sm font-medium text-slate-800"
              >
                Kurum Adı *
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

            <div className="space-y-1.5">
              <label
                htmlFor="inst-type"
                className="text-sm font-medium text-slate-800"
              >
                Kurum / Üyelik Türü
              </label>
              <select
                id="inst-type"
                value={institutionType}
                onChange={(e) =>
                  setInstitutionType?.(e.target.value as ApplicantType)
                }
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900"
              >
                <option value="institution">Kamu Kurumu / Kuruluş</option>
                <option value="company">Şirket / Özel Kuruluş</option>
                <option value="individual">Şahıs / Bireysel</option>
              </select>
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
                  onBlur={(e) => setShortName(e.target.value.trim())}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="inst-email"
                  className="text-sm font-medium text-slate-800"
                >
                  Kurum E-posta
                </label>
                <Input
                  id="inst-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onBlur={(e) => setEmail(e.target.value.trim().toLowerCase())}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="inst-phone"
                  className="text-sm font-medium text-slate-800"
                >
                  GSM
                </label>
                <Input
                  id="inst-phone"
                  placeholder="0 (5XX) XXX XX XX"
                  value={phone}
                  onChange={(e) => setPhone(formatPhoneInput(e.target.value))}
                  onBlur={(e) => setPhone(formatPhoneNumber(e.target.value))}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="inst-landline-1"
                  className="text-sm font-medium text-slate-800"
                >
                  Sabit Hat 1
                </label>
                <Input
                  id="inst-landline-1"
                  placeholder="0 (XXX) XXX XX XX"
                  value={landline1}
                  onChange={(e) => setLandline1(formatPhoneInput(e.target.value))}
                  onBlur={(e) => setLandline1(formatPhoneNumber(e.target.value))}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="inst-landline-2"
                  className="text-sm font-medium text-slate-800"
                >
                  Sabit Hat 2
                </label>
                <Input
                  id="inst-landline-2"
                  placeholder="0 (XXX) XXX XX XX"
                  value={landline2}
                  onChange={(e) => setLandline2(formatPhoneInput(e.target.value))}
                  onBlur={(e) => setLandline2(formatPhoneNumber(e.target.value))}
                />
              </div>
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
                onBlur={(e) => setAddress(e.target.value.trim())}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400"
              />
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div>
              <h3 className="text-sm font-semibold text-[#10243A]">
                Kurum Yöneticisi Bilgileri *
              </h3>
              <p className="text-xs text-slate-500">
                {editingInstitution
                  ? "Kurum yöneticisi iletişim bilgileri."
                  : "Kurum oluşturulduğunda bu kişi için Kurum Yöneticisi hesabı otomatik açılır ve geçici şifre e-posta ile gönderilir."}
              </p>
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="inst-type"
                className="text-sm font-medium text-slate-800"
              >
                Kurum / Üyelik Türü
              </label>
              <select
                id="inst-type"
                value={institutionType}
                onChange={(e) =>
                  setInstitutionType?.(e.target.value as ApplicantType)
                }
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900"
              >
                <option value="institution">Kamu Kurumu / Kuruluş</option>
                <option value="company">Şirket / Özel Kuruluş</option>
                <option value="individual">Şahıs / Bireysel</option>
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                required
                placeholder="Ad *"
                value={managerFirstName}
                onChange={(e) => setManagerFirstName(e.target.value)}
                onBlur={(e) =>
                  setManagerFirstName(normalizeTurkishTitle(e.target.value))
                }
              />
              <Input
                required
                placeholder="Soyad *"
                value={managerLastName}
                onChange={(e) => setManagerLastName(e.target.value)}
                onBlur={(e) =>
                  setManagerLastName(normalizeTurkishUpper(e.target.value))
                }
              />
              <Input
                placeholder="Ünvan (Örn: Kaymakam, Müdür)"
                value={managerTitle}
                onChange={(e) => setManagerTitle(e.target.value)}
                onBlur={(e) =>
                  setManagerTitle(normalizeTurkishTitle(e.target.value))
                }
              />
              <Input
                required
                placeholder="GSM: 0 (5XX) XXX XX XX *"
                value={managerPhone}
                onChange={(e) => setManagerPhone(formatPhoneInput(e.target.value))}
                onBlur={(e) => setManagerPhone(formatPhoneNumber(e.target.value))}
              />
              <Input
                required
                type="email"
                placeholder="E-posta (Kullanıcı Adı) *"
                value={managerEmail}
                onChange={(e) => setManagerEmail(e.target.value)}
                onBlur={(e) =>
                  setManagerEmail(e.target.value.trim().toLowerCase())
                }
                className="sm:col-span-2"
              />
              {!editingInstitution && (
                <div className="space-y-1 sm:col-span-2">
                  <label
                    htmlFor="inst-mgr-pass"
                    className="text-xs font-medium text-slate-700"
                  >
                    Geçici Şifre (boş bırakılırsa otomatik üretilir)
                  </label>
                  <PasswordInputWithGenerator
                    id="inst-mgr-pass"
                    value={managerPassword}
                    onChange={setManagerPassword}
                    placeholder="İsteğe bağlı geçici şifre"
                  />
                </div>
              )}
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
            <div>
              <h3 className="text-sm font-semibold text-[#10243A]">
                Kurum Sistem Admini Bilgileri (İsteğe Bağlı)
              </h3>
              <p className="text-xs text-slate-500">
                {editingInstitution
                  ? "Kurum sistem admini iletişim bilgileri."
                  : "Bilgileri girildiğinde bu kişi için de Kurum Sistem Admini hesabı otomatik açılır ve geçici şifre e-posta ile gönderilir."}
              </p>
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="inst-type"
                className="text-sm font-medium text-slate-800"
              >
                Kurum / Üyelik Türü
              </label>
              <select
                id="inst-type"
                value={institutionType}
                onChange={(e) =>
                  setInstitutionType?.(e.target.value as ApplicantType)
                }
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900"
              >
                <option value="institution">Kamu Kurumu / Kuruluş</option>
                <option value="company">Şirket / Özel Kuruluş</option>
                <option value="individual">Şahıs / Bireysel</option>
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                placeholder="Ad"
                value={sysadminFirstName}
                onChange={(e) => setSysadminFirstName(e.target.value)}
                onBlur={(e) =>
                  setSysadminFirstName(normalizeTurkishTitle(e.target.value))
                }
              />
              <Input
                placeholder="Soyad"
                value={sysadminLastName}
                onChange={(e) => setSysadminLastName(e.target.value)}
                onBlur={(e) =>
                  setSysadminLastName(normalizeTurkishUpper(e.target.value))
                }
              />
              <Input
                placeholder="Ünvan (Örn: Bilgi İşlem Sorumlusu)"
                value={sysadminTitle}
                onChange={(e) => setSysadminTitle(e.target.value)}
                onBlur={(e) =>
                  setSysadminTitle(normalizeTurkishTitle(e.target.value))
                }
              />
              <Input
                placeholder="GSM: 0 (5XX) XXX XX XX"
                value={sysadminPhone}
                onChange={(e) =>
                  setSysadminPhone(formatPhoneInput(e.target.value))
                }
                onBlur={(e) =>
                  setSysadminPhone(formatPhoneNumber(e.target.value))
                }
              />
              <Input
                type="email"
                placeholder="E-posta"
                value={sysadminEmail}
                onChange={(e) => setSysadminEmail(e.target.value)}
                onBlur={(e) =>
                  setSysadminEmail(e.target.value.trim().toLowerCase())
                }
                className="sm:col-span-2"
              />
            </div>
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
              onClick={() => onOpenChange(false)}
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
  );
}
