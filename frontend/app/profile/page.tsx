"use client";

import axios from "axios";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  Building2,
  Camera,
  Mail,
  MapPin,
  Phone,
  Save,
  ShieldCheck,
  Trash2,
  UserRound,
} from "lucide-react";
import { useCurrentUser } from "@/components/layout/current-user-context";
import { useStatusBar } from "@/components/layout/status-context";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { normalizeTurkishTitle, normalizeTurkishUpper } from "@/lib/text";
import { updateCurrentUserProfile } from "@/services/users";

export default function ProfilePage() {
  const { user, isLoading, setUser } = useCurrentUser();
  const { setStatusMessage } = useStatusBar();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [title, setTitle] = useState("");
  const [department, setDepartment] = useState("");
  const [officeLocation, setOfficeLocation] = useState("");
  const [phone, setPhone] = useState("");
  const [extensionNumber, setExtensionNumber] = useState("");
  const [mobilePhone, setMobilePhone] = useState("");
  const [address, setAddress] = useState("");
  const [bio, setBio] = useState("");
  const [emergencyName, setEmergencyName] = useState("");
  const [emergencyPhone, setEmergencyPhone] = useState("");

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!user || initializedRef.current) return;
    initializedRef.current = true;
    const timer = window.setTimeout(() => {
      setFirstName(user.first_name ?? "");
      setLastName(user.last_name ?? "");
      setTitle(user.title ?? "");
      setDepartment(user.department ?? "");
      setOfficeLocation(user.office_location ?? "");
      setPhone(user.phone ?? "");
      setExtensionNumber(user.extension_number ?? "");
      setMobilePhone(user.mobile_phone ?? "");
      setAddress(user.address ?? "");
      setBio(user.bio ?? "");
      setEmergencyName(user.emergency_contact_name ?? "");
      setEmergencyPhone(user.emergency_contact_phone ?? "");
      setPhotoPreview(user.photo ?? null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [user]);

  function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    setRemovePhoto(false);
    setPhotoPreview(URL.createObjectURL(file));
  }

  function handleRemovePhoto() {
    setPhotoFile(null);
    setPhotoPreview(null);
    setRemovePhoto(true);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");
    setIsSaving(true);

    try {
      const formData = new FormData();
      formData.append("first_name", normalizeTurkishTitle(firstName));
      formData.append("last_name", normalizeTurkishUpper(lastName));
      formData.append("title", normalizeTurkishTitle(title));
      formData.append("department", normalizeTurkishTitle(department));
      formData.append("office_location", officeLocation.trim());
      formData.append("phone", phone.trim());
      formData.append("extension_number", extensionNumber.trim());
      formData.append("mobile_phone", mobilePhone.trim());
      formData.append("address", address.trim());
      formData.append("bio", bio.trim());
      formData.append("emergency_contact_name", normalizeTurkishTitle(emergencyName));
      formData.append("emergency_contact_phone", emergencyPhone.trim());

      if (photoFile) {
        formData.append("photo", photoFile);
      } else if (removePhoto) {
        formData.append("remove_photo", "true");
      }

      const updated = await updateCurrentUserProfile(formData);
      setUser(updated);
      setPhotoFile(null);
      setRemovePhoto(false);
      setPhotoPreview(updated.photo ?? null);
      setSuccessMessage("Profil bilgileriniz başarıyla güncellendi.");
      setStatusMessage("Profil bilgileriniz güncellendi.", "success");
    } catch (error: unknown) {
      if (axios.isAxiosError(error) && typeof error.response?.data === "object" && error.response.data) {
        const firstMsg = Object.values(error.response.data)
          .flatMap((v) => (Array.isArray(v) ? v : [v]))
          .find((v): v is string => typeof v === "string");
        setErrorMessage(firstMsg ?? "Profil güncellenemedi.");
      } else {
        setErrorMessage("Profil güncellenemedi.");
      }
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading) {
    return <p className="text-sm text-slate-500">Profil yükleniyor...</p>;
  }

  const displayName =
    [firstName, lastName].filter(Boolean).join(" ") ||
    user?.username ||
    "Kullanıcı";
  const initials =
    displayName
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p.charAt(0))
      .join("")
      .toLocaleUpperCase("tr-TR") || "?";

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm font-semibold text-[#16877F]">Hesap</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#10243A]">
          Profilim
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Profil fotoğrafınızı, görev bilgilerinizi, iletişim ve adres
          detaylarınızı güncelleyin.
        </p>
      </header>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {errorMessage}
        </div>
      )}

      {successMessage && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {successMessage}
        </div>
      )}

      <form
        className="grid gap-6 lg:grid-cols-[320px_1fr] lg:items-start"
        onSubmit={(e) => void handleSubmit(e)}
      >
        <Card className="border-slate-200/80 shadow-sm">
          <CardContent className="flex flex-col items-center pt-6 text-center">
            {photoPreview ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={photoPreview}
                alt={displayName}
                className="size-28 rounded-full border-4 border-slate-100 object-cover shadow-sm"
              />
            ) : (
              <div className="flex size-28 items-center justify-center rounded-full border-4 border-slate-100 bg-[#18243A] text-2xl font-bold text-white shadow-sm">
                {initials}
              </div>
            )}

            <h2 className="mt-4 text-lg font-bold text-[#10243A]">
              {displayName}
            </h2>
            {title && (
              <p className="mt-0.5 text-sm font-medium text-[#16877F]">
                {title}
              </p>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoChange}
              className="hidden"
            />

            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                className="gap-1.5"
              >
                <Camera className="size-4" aria-hidden="true" />
                Fotoğraf Seç
              </Button>
              {photoPreview && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleRemovePhoto}
                  className="gap-1 text-red-600 hover:text-red-700"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                  Kaldır
                </Button>
              )}
            </div>

            <div className="mt-6 w-full space-y-2.5 border-t border-slate-100 pt-4 text-left text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-4 shrink-0 text-[#16877F]" aria-hidden="true" />
                <span>
                  Rol: <strong className="text-slate-900">{user?.role ?? "—"}</strong>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Building2 className="size-4 shrink-0 text-slate-400" aria-hidden="true" />
                <span className="truncate">
                  {user?.institution_name ?? "Sistem Yönetimi"}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="size-4 shrink-0 text-slate-400" aria-hidden="true" />
                <span className="truncate">{user?.email || user?.username}</span>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="border-slate-200/80 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <UserRound className="size-4 text-[#16877F]" aria-hidden="true" />
                Kimlik ve Kurumsal Bilgiler
              </CardTitle>
              <CardDescription>
                Ad, ünvan ve çalıştığınız birim bilgilerini güncelleyin.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1.5 text-sm font-medium text-slate-700">
                Ad
                <Input
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  onBlur={(e) => setFirstName(normalizeTurkishTitle(e.target.value))}
                />
              </label>
              <label className="space-y-1.5 text-sm font-medium text-slate-700">
                Soyad
                <Input
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  onBlur={(e) => setLastName(normalizeTurkishUpper(e.target.value))}
                />
              </label>
              <label className="space-y-1.5 text-sm font-medium text-slate-700">
                Ünvan
                <Input
                  value={title}
                  placeholder="Örn: Şube Müdürü, Özel Kalem"
                  onChange={(e) => setTitle(e.target.value)}
                  onBlur={(e) => setTitle(normalizeTurkishTitle(e.target.value))}
                />
              </label>
              <label className="space-y-1.5 text-sm font-medium text-slate-700">
                Birim / Müdürlük
                <Input
                  value={department}
                  placeholder="Örn: Yazı İşleri Müdürlüğü"
                  onChange={(e) => setDepartment(e.target.value)}
                  onBlur={(e) => setDepartment(normalizeTurkishTitle(e.target.value))}
                />
              </label>
              <label className="space-y-1.5 text-sm font-medium text-slate-700 sm:col-span-2">
                Oda / Çalışma Yeri
                <Input
                  value={officeLocation}
                  placeholder="Örn: Ana Bina 2. Kat, Oda 204"
                  onChange={(e) => setOfficeLocation(e.target.value)}
                />
              </label>
              <label className="space-y-1.5 text-sm font-medium text-slate-700 sm:col-span-2">
                Görev Tanımı / Kısa Biyografi
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Sorumluluk alanlarınız veya kısa tanıtım..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-600"
                />
              </label>
            </CardContent>
          </Card>

          <Card className="border-slate-200/80 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Phone className="size-4 text-[#16877F]" aria-hidden="true" />
                İletişim ve Adres Bilgileri
              </CardTitle>
              <CardDescription>
                Kurum içi ulaşım, telefon ve adres bilgilerinizi girin.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-3">
              <label className="space-y-1.5 text-sm font-medium text-slate-700">
                Kurum Telefonu
                <Input
                  value={phone}
                  placeholder="0252 ..."
                  onChange={(e) => setPhone(e.target.value)}
                />
              </label>
              <label className="space-y-1.5 text-sm font-medium text-slate-700">
                Dahili No
                <Input
                  value={extensionNumber}
                  placeholder="1204"
                  onChange={(e) => setExtensionNumber(e.target.value)}
                />
              </label>
              <label className="space-y-1.5 text-sm font-medium text-slate-700">
                Cep Telefonu
                <Input
                  value={mobilePhone}
                  placeholder="05XX XXX XX XX"
                  onChange={(e) => setMobilePhone(e.target.value)}
                />
              </label>
              <label className="space-y-1.5 text-sm font-medium text-slate-700 sm:col-span-3">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="size-3.5 text-slate-400" aria-hidden="true" />
                  Adres
                </span>
                <textarea
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Açık adres bilgisi..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-600"
                />
              </label>
            </CardContent>
          </Card>

          <Card className="border-slate-200/80 shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Acil Durum İletişimi</CardTitle>
              <CardDescription>
                Acil durumlarda ulaşılabilecek yakın / yetkili kişi bilgisi.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1.5 text-sm font-medium text-slate-700">
                Acil Durum Kişisi
                <Input
                  value={emergencyName}
                  placeholder="Ad Soyad"
                  onChange={(e) => setEmergencyName(e.target.value)}
                  onBlur={(e) => setEmergencyName(normalizeTurkishTitle(e.target.value))}
                />
              </label>
              <label className="space-y-1.5 text-sm font-medium text-slate-700">
                Acil Durum Telefonu
                <Input
                  value={emergencyPhone}
                  placeholder="05XX XXX XX XX"
                  onChange={(e) => setEmergencyPhone(e.target.value)}
                />
              </label>
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button type="submit" disabled={isSaving} className="gap-2">
              <Save className="size-4" aria-hidden="true" />
              {isSaving ? "Kaydediliyor..." : "Değişiklikleri Kaydet"}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
