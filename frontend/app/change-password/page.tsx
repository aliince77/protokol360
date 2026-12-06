"use client";

import axios from "axios";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  PasswordChecklist,
  PasswordInputWithGenerator,
} from "@/components/users/credentials-checklist";
import { clearAuthTokens, isAuthenticated } from "@/lib/auth";
import { changePassword, getCurrentUser } from "@/services/users";

export default function ChangePasswordPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isAuthenticated()) {
      router.replace("/auth/login");
      return;
    }
    getCurrentUser()
      .then((me) => setUsername(me.username))
      .catch(() => {
        clearAuthTokens();
        router.replace("/auth/login");
      });
  }, [router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    if (newPassword !== confirmPassword) {
      setErrorMessage("Yeni şifreler eşleşmiyor.");
      return;
    }

    setIsSaving(true);
    try {
      await changePassword(currentPassword, newPassword);
      router.replace("/dashboard");
    } catch (error: unknown) {
      if (axios.isAxiosError(error) && error.response?.data) {
        const data = error.response.data as Record<string, unknown>;
        const firstMsg = Object.values(data)
          .flatMap((v) => (Array.isArray(v) ? v : [v]))
          .find((v): v is string => typeof v === "string");
        setErrorMessage(firstMsg ?? "Şifre güncellenemedi.");
      } else {
        setErrorMessage("Şifre güncellenemedi.");
      }
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F7F9FC] px-4 py-10">
      <Card className="w-full max-w-md border-slate-200/80 shadow-lg">
        <CardHeader className="space-y-2">
          <div className="flex size-11 items-center justify-center rounded-xl bg-teal-50 text-[#16877F]">
            <KeyRound className="size-5" />
          </div>
          <CardTitle className="text-xl text-slate-900">
            İlk Giriş — Şifre Değiştirme
          </CardTitle>
          <CardDescription>
            Güvenliğiniz için size verilen geçici şifreyi yeni şifrenizle
            değiştirmelisiniz.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={(e) => void handleSubmit(e)}>
            <div className="space-y-1.5">
              <label
                htmlFor="cp-current"
                className="text-sm font-medium text-slate-800"
              >
                Mevcut / Geçici Şifre
              </label>
              <Input
                id="cp-current"
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="cp-new"
                className="text-sm font-medium text-slate-800"
              >
                Yeni Şifre
              </label>
              <PasswordInputWithGenerator
                id="cp-new"
                required
                value={newPassword}
                onChange={setNewPassword}
                onGenerated={(generated) => setConfirmPassword(generated)}
              />
              <PasswordChecklist password={newPassword} username={username} />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="cp-confirm"
                className="text-sm font-medium text-slate-800"
              >
                Yeni Şifre (Tekrar)
              </label>
              <Input
                id="cp-confirm"
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>

            {errorMessage && (
              <p className="text-sm text-red-700" role="alert">
                {errorMessage}
              </p>
            )}

            <Button type="submit" className="w-full" disabled={isSaving}>
              {isSaving ? "Kaydediliyor..." : "Şifreyi Güncelle ve Devam Et"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
