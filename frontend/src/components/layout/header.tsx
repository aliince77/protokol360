"use client";

import { Bell, Building2, ChevronDown, LogOut, Settings, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MobileSidebar } from "./sidebar";
import { useCurrentUser } from "./current-user-context";

export default function Header() {
  const router = useRouter();
  const { user, isLoading, error } = useCurrentUser();
  const name =
    [user?.first_name, user?.last_name].filter(Boolean).join(" ") ||
    user?.username ||
    "";
  const initials =
    name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0))
      .join("")
      .toLocaleUpperCase("tr-TR") || "?";

  return (
    <header className="sticky top-0 z-30 flex h-[76px] items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <MobileSidebar />
        <div className="min-w-0">
          <p className="truncate text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
            Protokol360 <span className="px-1 text-slate-300">/</span>{" "}
            {user?.institution_name ? "Kurum Yönetim Portalı" : "Kurum Paneli"}
          </p>
          <p className="mt-1 flex items-center gap-1.5 truncate text-sm font-semibold text-slate-800">
            {user?.institution_name && (
              <Building2
                aria-hidden="true"
                className="size-4 shrink-0 text-[#16877F]"
              />
            )}
            <span className="truncate">
              {user?.institution_name || "Yönetim Merkezi"}
            </span>
          </p>
        </div>
      </div>
      <div className="ml-4 flex shrink-0 items-center gap-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              aria-label="Bildirimler"
              className="relative size-10 rounded-xl text-slate-500"
              size="icon"
              variant="ghost"
            >
              <Bell aria-hidden="true" className="size-[18px]" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-72">
            <DropdownMenuLabel className="text-sm font-semibold text-slate-900">
              Bildirimler
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <div className="px-2 py-3 text-sm text-slate-500">
              Bildirim servisi henüz etkin değil.
            </div>
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              aria-label="Kullanıcı menüsünü aç"
              className="h-11 gap-2 rounded-xl px-2 hover:bg-slate-50 sm:gap-3 sm:px-3"
              variant="ghost"
            >
              <span
                aria-hidden="true"
                className="flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white ring-2 ring-slate-100"
              >
                {initials}
              </span>
              <span className="hidden min-w-0 text-left sm:block">
                <span className="block max-w-36 truncate text-xs font-semibold text-slate-800">
                  {isLoading ? "Yükleniyor..." : name || "Kullanıcı"}
                </span>
                <span className="mt-0.5 block max-w-36 truncate text-[10px] text-slate-500">
                  {error ? "Profil alınamadı" : user?.role ?? ""}
                </span>
              </span>
              <ChevronDown
                aria-hidden="true"
                className="hidden size-4 text-slate-400 sm:block"
              />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuLabel className="font-normal">
              <span className="block truncate text-sm font-semibold text-slate-900">
                {name || user?.username || "Kullanıcı"}
              </span>
              <span className="mt-1 flex items-center gap-1.5 truncate text-xs text-slate-500">
                <UserRound aria-hidden="true" className="size-3.5 shrink-0" />
                {user?.role ?? "Rol atanmadı"}
              </span>
              {user?.institution_name && (
                <span className="mt-1 flex items-center gap-1.5 truncate text-xs text-slate-500">
                  <Building2 aria-hidden="true" className="size-3.5 shrink-0" />
                  {user.institution_name}
                </span>
              )}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem disabled>
              <Settings aria-hidden="true" />
              Ayarlar yakında
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-red-700 focus:text-red-700"
              onSelect={() => {
                window.localStorage.removeItem("access");
                window.localStorage.removeItem("refresh");
                router.replace("/auth/login");
              }}
            >
              <LogOut aria-hidden="true" />
              Çıkış yap
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}