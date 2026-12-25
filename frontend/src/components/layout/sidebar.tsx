"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BarChart3,
  BookOpen,
  Building2,
  CalendarDays,
  ClipboardList,
  ContactRound,
  LayoutDashboard,
  MessageCircle,
  Phone,
  Settings,
  Smartphone,
  StickyNote,
  UserCheck,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { PwaInstallGuideDialog } from "./pwa-install-guide-dialog";
import { canManageUsersRole, isSystemAdminRole } from "@/services/users";
import { getCallsPage } from "@/services/calls";
import { getChatPeers } from "@/services/chat";
import { useCurrentUser } from "./current-user-context";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

type NavigationSection =
  | "Ana Sayfa"
  | "İletişim Yönetimi"
  | "Planlama"
  | "Analiz"
  | "Sistem";

type NavigationItem = {
  title: string;
  href: string | null;
  section: NavigationSection;
  icon: LucideIcon;
  disabled?: boolean;
};

export const navigation: NavigationItem[] = [
  {
    title: "Ana Sayfa",
    href: "/dashboard",
    section: "Ana Sayfa",
    icon: LayoutDashboard,
  },
  {
    title: "Rehber",
    href: "/contacts",
    section: "İletişim Yönetimi",
    icon: ContactRound,
  },
  {
    title: "Aramalar",
    href: "/calls",
    section: "İletişim Yönetimi",
    icon: Phone,
  },
  {
    title: "Kurum İçi Mesaj",
    href: "/chat",
    section: "İletişim Yönetimi",
    icon: MessageCircle,
  },
  {
    title: "Toplantı & Etkinlik",
    href: "/meetings",
    section: "Planlama",
    icon: CalendarDays,
  },
  {
    title: "Ziyaret & Misafir",
    href: "/visits",
    section: "Planlama",
    icon: UserCheck,
  },
  {
    title: "Ajanda",
    href: "/agendas",
    section: "Planlama",
    icon: CalendarDays,
  },
  {
    title: "Görevler",
    href: "/tasks",
    section: "Planlama",
    icon: ClipboardList,
  },
  {
    title: "Notlar ve Hatırlatmalar",
    href: "/official-notes",
    section: "Planlama",
    icon: StickyNote,
  },
  {
    title: "Raporlar",
    href: "/reports",
    section: "Analiz",
    icon: BarChart3,
  },
  {
    title: "Kullanıcılar",
    href: "/users",
    section: "Sistem",
    icon: UsersRound,
  },
  {
    title: "Kurumlar",
    href: "/institutions",
    section: "Sistem",
    icon: Building2,
  },
  {
    title: "Ayarlar",
    href: "/settings",
    section: "Sistem",
    icon: Settings,
    disabled: false,
  },
  {
    title: "Yardım & Kılavuz",
    href: "/help",
    section: "Sistem",
    icon: BookOpen,
    disabled: false,
  },
];

const sections: NavigationSection[] = [
  "Ana Sayfa",
  "İletişim Yönetimi",
  "Planlama",
  "Analiz",
  "Sistem",
];

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { user, isLoading } = useCurrentUser();
  const isSystemAdmin = isSystemAdminRole(user?.role);
  const canManageUsers = canManageUsersRole(user?.role);
  const [chatUnreadCount, setChatUnreadCount] = useState(0);
  const [callbackCount, setCallbackCount] = useState(0);
  const [isInstallGuideOpen, setIsInstallGuideOpen] = useState(false);

  useEffect(() => {
    if (!user || (isSystemAdmin && !user.institution_id)) {
      return;
    }
    let isMounted = true;
    function fetchSidebarBadges() {
      getChatPeers()
        .then((res) => {
          if (isMounted) {
            setChatUnreadCount(res.total_unread ?? 0);
          }
        })
        .catch(() => {
          // Ignore silent chat unread polling errors
        });
      getCallsPage({ status: "callback", page_size: 1 })
        .then((res) => {
          if (isMounted) {
            setCallbackCount(res.count ?? 0);
          }
        })
        .catch(() => {
          // Ignore silent callback count polling errors
        });
    }
    fetchSidebarBadges();
    const timer = window.setInterval(fetchSidebarBadges, 10_000);
    return () => {
      isMounted = false;
      window.clearInterval(timer);
    };
  }, [user, isSystemAdmin]);

  return (
    <div className="flex h-full flex-col bg-white">
      <Link
        href="/dashboard"
        onClick={onNavigate}
        className="flex h-[92px] shrink-0 items-center gap-3 border-b border-slate-100 px-6"
      >
        <Image
          src="/logo/protokol360-mark.svg"
          alt=""
          width={56}
          height={56}
          priority
        />
        <span className="min-w-0">
          <span className="block text-[19px] font-bold tracking-tight text-slate-900">
            PROTOKOL<span className="text-[#16877F]">360</span>
          </span>
          <span className="mt-0.5 block text-[11.5px] font-semibold uppercase tracking-[0.14em] text-slate-500">
            Yönetim Platformu
          </span>
        </span>
      </Link>

      {user?.institution_name && (
        <div className="shrink-0 border-b border-slate-100 bg-slate-50/60 px-6 py-3.5">
          <div className="flex items-center gap-3">
            {user.institution_logo ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={user.institution_logo}
                alt={user.institution_name}
                className="size-12 shrink-0 rounded-lg object-contain"
              />
            ) : (
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-[#16877F]">
                <Building2
                  aria-hidden="true"
                  className="size-5"
                  strokeWidth={2}
                />
              </span>
            )}
            <p className="min-w-0 text-left text-xs font-semibold leading-snug tracking-wide text-slate-800 break-words">
              {user.institution_name}
            </p>
          </div>
        </div>
      )}

      <nav
        aria-label="Ana navigasyon"
        className="flex-1 space-y-6 overflow-y-auto px-4 py-6"
      >
        {isLoading && !user ? (
          <div className="space-y-3 px-2" aria-hidden="true">
            <div className="h-10 w-full animate-pulse rounded-xl bg-slate-100" />
            <div className="h-9 w-4/5 animate-pulse rounded-xl bg-slate-100" />
            <div className="h-9 w-3/4 animate-pulse rounded-xl bg-slate-100" />
            <div className="h-9 w-4/5 animate-pulse rounded-xl bg-slate-100" />
          </div>
        ) : (
          sections.map((section) => {
          const isPureSystemAdmin = isSystemAdmin && !user?.institution_id;
          const items = navigation.filter(
            (item) =>
              item.section === section &&
              (item.title !== "Kullanıcılar" || canManageUsers) &&
              (item.title !== "Kurumlar" || isSystemAdmin) &&
              (!isPureSystemAdmin ||
                item.section === "Ana Sayfa" ||
                item.section === "Analiz" ||
                item.section === "Sistem")
          );

          if (items.length === 0) return null;

          return (
            <section key={section} aria-label={section}>
              {section !== "Ana Sayfa" && (
                <h2 className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                  {section}
                </h2>
              )}
              <ul className="space-y-1">
                {items.map((item) => {
                  const Icon = item.icon;

                  if (item.disabled || !item.href) {
                    return (
                      <li key={item.title}>
                        <div
                          aria-disabled="true"
                          className="flex h-10 items-center gap-3 rounded-xl px-3 text-[13px] font-medium text-slate-400"
                        >
                          <Icon aria-hidden="true" className="size-[17px]" strokeWidth={1.8} />
                          <span className="flex-1">{item.title}</span>
                          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-slate-400">
                            Yakında
                          </span>
                        </div>
                      </li>
                    );
                  }

                  const isActive =
                    item.href === "/dashboard"
                      ? pathname === item.href
                      : pathname === item.href || pathname.startsWith(`${item.href}/`);

                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={onNavigate}
                        aria-current={isActive ? "page" : undefined}
                        className={`group flex h-10 items-center gap-3 rounded-xl px-3 text-[13px] font-medium transition-colors ${
                          isActive
                            ? "bg-slate-900 text-white shadow-sm shadow-slate-900/10"
                            : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"
                        }`}
                      >
                        <Icon
                          aria-hidden="true"
                          className={`size-[17px] shrink-0 ${
                            isActive
                              ? "text-teal-300"
                              : "text-slate-400 group-hover:text-slate-600"
                          }`}
                          strokeWidth={1.8}
                        />
                        <span className="flex-1">{item.title}</span>
                        {item.href === "/calls" && callbackCount > 0 && (
                          <span
                            title={`${callbackCount} geri aranacak kayıt`}
                            className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-sky-600 px-1.5 text-[10px] font-bold text-white"
                          >
                            {callbackCount > 99 ? "99+" : callbackCount}
                          </span>
                        )}
                        {item.href === "/chat" && chatUnreadCount > 0 && (
                          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 text-[10px] font-bold text-white">
                            {chatUnreadCount > 99 ? "99+" : chatUnreadCount}
                          </span>
                        )}
                        {isActive && (
                          <span
                            aria-hidden="true"
                            className="size-1.5 rounded-full bg-teal-300"
                          />
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })
        )}
      </nav>

      <div className="shrink-0 space-y-2.5 border-t border-slate-100 px-5 py-3.5">
        <button
          type="button"
          onClick={() => setIsInstallGuideOpen(true)}
          className="flex w-full cursor-pointer items-center gap-2 rounded-xl border border-teal-200/80 bg-teal-50/50 px-3 py-2 text-left text-xs font-medium text-[#0F5E58] transition-colors hover:border-[#16877F]/50 hover:bg-teal-50"
        >
          <Smartphone className="size-4 shrink-0 text-[#16877F]" aria-hidden="true" />
          <span className="truncate">Telefona Uygulama Gibi Ekle</span>
        </button>
        <p className="px-1 text-[10px] font-medium tracking-wide text-slate-400">
          PROTOKOL360 · KURUMSAL
        </p>
      </div>
      <PwaInstallGuideDialog
        open={isInstallGuideOpen}
        onOpenChange={setIsInstallGuideOpen}
      />
    </div>
  );
}

export default function Sidebar() {
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[276px] border-r border-slate-200/80 bg-white lg:flex">
      <SidebarContent />
    </aside>
  );
}

export function MobileSidebar() {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          aria-label="Menüyü aç"
          className="size-10 rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm hover:bg-slate-50 lg:hidden"
          size="icon"
          variant="ghost"
        >
          <span className="flex flex-col gap-1" aria-hidden="true">
            <span className="h-0.5 w-4 rounded-full bg-current" />
            <span className="h-0.5 w-4 rounded-full bg-current" />
            <span className="h-0.5 w-3 rounded-full bg-current" />
          </span>
        </Button>
      </SheetTrigger>
      <SheetContent
        className="w-[280px] border-r border-slate-200 p-0 sm:max-w-[280px]"
        side="left"
        showCloseButton={false}
      >
        <SheetHeader className="sr-only">
          <SheetTitle>Gezinme menüsü</SheetTitle>
          <SheetDescription>Protokol360 sayfaları arasında gezinin.</SheetDescription>
        </SheetHeader>
        <SidebarContent onNavigate={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}
