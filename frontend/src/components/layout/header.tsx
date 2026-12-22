"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Bell, BellRing, Building2, Check, CheckCheck, CheckCircle2, ChevronDown, Clock3, ImagePlus, Lightbulb, LogOut, Palette, Settings, Star, Trash2, UserRound, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { useTheme } from "./theme-context";
import { clearAuthTokens } from "@/lib/auth";
import {
  createPlatformReview,
  createSupportFeedback,
  type FeedbackType,
} from "@/services/institutions";
import {
  clearReadNotifications,
  getNotifications,
  getUnreadNotificationCount,
  markAllNotificationsRead,
  markNotificationRead,
  playNotificationChime,
  showBrowserNotification,
  syncWebPushSubscription,
  type AppNotification,
} from "@/services/notifications";

export default function Header() {
  const router = useRouter();
  const { user, isLoading, error } = useCurrentUser();
  const { theme, setTheme, themes } = useTheme();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationFilter, setNotificationFilter] = useState<"all" | "unread">("all");
  const [pushPermission, setPushPermission] = useState<NotificationPermission | "unsupported">("unsupported");
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const initTimer = window.setTimeout(() => {
      setNow(new Date());
    }, 0);
    const clockTimer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(clockTimer);
    };
  }, []);
  const [isReviewOpen, setIsReviewOpen] = useState(false);
  const [isPushHelpOpen, setIsPushHelpOpen] = useState(false);
  const [modalTab, setModalTab] = useState<"review" | "feedback">("review");
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [isReviewSaving, setIsReviewSaving] = useState(false);
  const [reviewFeedback, setReviewFeedback] = useState<{
    text: string;
    tone: "success" | "error";
  } | null>(null);
  const [fbType, setFbType] = useState<FeedbackType>("suggestion");
  const [fbSubject, setFbSubject] = useState("");
  const [fbDescription, setFbDescription] = useState("");
  const [fbFile, setFbFile] = useState<File | null>(null);
  const [fbPreviewUrl, setFbPreviewUrl] = useState<string | null>(null);
  const [fbStatus, setFbStatus] = useState<{
    text: string;
    tone: "success" | "error";
  } | null>(null);
  const [bellPulse, setBellPulse] = useState(false);
  const [liveToast, setLiveToast] = useState<{
    id: number;
    title: string;
    message: string;
    link: string;
  } | null>(null);
  const lastSeenNotifIdRef = useRef<number | null>(null);
  const baseTitleRef = useRef<string>("Protokol360");
  const pulseTimeoutRef = useRef<number | null>(null);
  const toastTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      const permTimer = window.setTimeout(() => {
        setPushPermission(Notification.permission);
      }, 0);
      if (Notification.permission === "granted") {
        void syncWebPushSubscription();
      }
      return () => window.clearTimeout(permTimer);
    }
  }, [user]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    if (!baseTitleRef.current) {
      baseTitleRef.current = document.title.replace(/^\(\d+\)\s*/, "") || "Protokol360";
    }
    document.title =
      unreadCount > 0 ? `(${unreadCount}) ${baseTitleRef.current}` : baseTitleRef.current;

    if (typeof navigator !== "undefined") {
      const nav = navigator as Navigator & {
        setAppBadge?: (contents?: number) => Promise<void>;
        clearAppBadge?: () => Promise<void>;
      };
      if (unreadCount > 0 && typeof nav.setAppBadge === "function") {
        void nav.setAppBadge(unreadCount).catch(() => {});
      } else if (unreadCount === 0 && typeof nav.clearAppBadge === "function") {
        void nav.clearAppBadge().catch(() => {});
      }
    }
  }, [unreadCount]);

  function refreshNotificationsNow() {
    if (!user) return;
    getNotifications()
      .then(async (list) => {
        const count = await getUnreadNotificationCount();
        setNotifications(list);
        setUnreadCount(count);
      })
      .catch(() => {
        // Ignore silent refresh errors
      });
  }

  useEffect(() => {
    if (!user) return;
    let isMounted = true;

    async function fetchNotifications() {
      try {
        const list = await getNotifications();
        const count = await getUnreadNotificationCount();
        if (!isMounted) return;
        const newestUnread = list.find((item) => !item.is_read);
        if (
          lastSeenNotifIdRef.current !== null &&
          newestUnread &&
          newestUnread.id > lastSeenNotifIdRef.current
        ) {
          playNotificationChime();
          window.dispatchEvent(new CustomEvent("protokol360:data-updated"));
          setBellPulse(true);
          if (pulseTimeoutRef.current) {
            window.clearTimeout(pulseTimeoutRef.current);
          }
          pulseTimeoutRef.current = window.setTimeout(() => {
            setBellPulse(false);
          }, 4_000);
          setLiveToast({
            id: newestUnread.id,
            title: newestUnread.title,
            message: newestUnread.message || "Yeni bir güncelleme eklendi.",
            link: newestUnread.link || "/dashboard",
          });
          if (toastTimeoutRef.current) {
            window.clearTimeout(toastTimeoutRef.current);
          }
          toastTimeoutRef.current = window.setTimeout(() => {
            setLiveToast(null);
          }, 6_000);
          void showBrowserNotification(
            newestUnread.title,
            newestUnread.message || "Yeni bildiriminiz var.",
            newestUnread.link || "/chat",
            `p360-${newestUnread.id}`
          );
        }
        if (list.length > 0) {
          const maxId = Math.max(...list.map((item) => item.id));
          lastSeenNotifIdRef.current =
            lastSeenNotifIdRef.current === null
              ? maxId
              : Math.max(lastSeenNotifIdRef.current, maxId);
        } else if (lastSeenNotifIdRef.current === null) {
          lastSeenNotifIdRef.current = 0;
        }
        setNotifications(list);
        setUnreadCount(count);
      } catch {
        // Ignore silent notification polling errors
      }
    }

    fetchNotifications();
    const interval = window.setInterval(() => {
      fetchNotifications();
    }, 8_000);

    function handleWake() {
      if (document.visibilityState === "visible") {
        fetchNotifications();
      }
    }
    window.addEventListener("focus", handleWake);
    document.addEventListener("visibilitychange", handleWake);

    return () => {
      isMounted = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", handleWake);
      document.removeEventListener("visibilitychange", handleWake);
      if (pulseTimeoutRef.current) {
        window.clearTimeout(pulseTimeoutRef.current);
      }
      if (toastTimeoutRef.current) {
        window.clearTimeout(toastTimeoutRef.current);
      }
    };
  }, [user]);

  async function handleNotificationClick(item: AppNotification) {
    if (!item.is_read) {
      await markNotificationRead(item.id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    }
    if (item.link) {
      router.push(item.link);
    }
  }

  async function handleMarkAllRead() {
    await markAllNotificationsRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
  }

  async function handleClearRead() {
    await clearReadNotifications();
    setNotifications((prev) => prev.filter((n) => !n.is_read));
  }

  async function handleReviewSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = reviewComment.trim();
    if (cleaned.length < 10) {
      setReviewFeedback({
        text: "Lütfen en az 10 karakterlik bir değerlendirme yazın.",
        tone: "error",
      });
      return;
    }
    setIsReviewSaving(true);
    setReviewFeedback(null);
    try {
      await createPlatformReview({
        rating: reviewRating,
        comment: cleaned,
      });
      setReviewFeedback({
        text: "Değerlendirmeniz için teşekkür ederiz! Yönetici onayından sonra tanıtım sayfasında yayınlanabilir.",
        tone: "success",
      });
      setReviewComment("");
    } catch {
      setReviewFeedback({
        text: "Değerlendirme gönderilemedi. Lütfen tekrar deneyin.",
        tone: "error",
      });
    } finally {
      setIsReviewSaving(false);
    }
  }

  function handleSelectScreenshot(file: File | null) {
    if (fbPreviewUrl) {
      URL.revokeObjectURL(fbPreviewUrl);
    }
    if (!file) {
      setFbFile(null);
      setFbPreviewUrl(null);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFbStatus({
        text: "Ekran görüntüsü en fazla 5 MB olabilir.",
        tone: "error",
      });
      return;
    }
    setFbStatus(null);
    setFbFile(file);
    setFbPreviewUrl(URL.createObjectURL(file));
  }

  async function handleSupportFeedbackSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanedSubject = fbSubject.trim();
    const cleanedDesc = fbDescription.trim();
    if (cleanedSubject.length < 3) {
      setFbStatus({
        text: "Lütfen en az 3 karakterlik bir konu başlığı yazın.",
        tone: "error",
      });
      return;
    }
    if (cleanedDesc.length < 10) {
      setFbStatus({
        text: "Lütfen en az 10 karakterlik bir açıklama yazın.",
        tone: "error",
      });
      return;
    }
    setIsReviewSaving(true);
    setFbStatus(null);
    try {
      await createSupportFeedback({
        feedback_type: fbType,
        subject: cleanedSubject,
        description: cleanedDesc,
        screenshot: fbFile,
      });
      setFbStatus({
        text: "Geri bildiriminiz Sistem Yöneticisine başarıyla iletildi. Katkınız için teşekkür ederiz!",
        tone: "success",
      });
      setFbSubject("");
      setFbDescription("");
      handleSelectScreenshot(null);
    } catch {
      setFbStatus({
        text: "Geri bildirim gönderilemedi. Lütfen tekrar deneyin.",
        tone: "error",
      });
    } finally {
      setIsReviewSaving(false);
    }
  }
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
    <header className="sticky top-0 z-30 flex min-h-[76px] items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 pt-[env(safe-area-inset-top)] backdrop-blur sm:px-6 lg:px-8 print:hidden">
      <div className="flex min-w-0 items-center gap-3">
        <MobileSidebar />
        <div className="min-w-0">
          <p className="truncate text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
            Protokol360 <span className="px-1 text-slate-300">/</span> Kurum Paneli
          </p>
          <p className="mt-1 truncate text-sm font-semibold text-slate-800">
            Yönetim Merkezi
          </p>
        </div>
      </div>
      <div className="ml-4 flex shrink-0 items-center gap-2 sm:gap-3">
        {now && (
          <div
            aria-label="Anlık saat ve tarih"
            className="hidden items-center gap-2.5 rounded-xl border border-slate-200/90 bg-slate-50/90 px-3 py-1.5 shadow-xs md:flex"
          >
            <span className="flex items-center gap-1.5 font-mono text-sm font-bold tracking-tight tabular-nums text-[#10243A]">
              <Clock3 aria-hidden="true" className="size-3.5 text-[#16877F]" />
              {now.toLocaleTimeString("tr-TR", {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
              })}
            </span>
            <span className="h-4 w-px bg-slate-200" aria-hidden="true" />
            <span className="text-xs font-medium text-slate-600">
              {now.toLocaleDateString("tr-TR", {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
              })}{" "}
              <span className="font-semibold text-[#16877F]">
                {now.toLocaleDateString("tr-TR", { weekday: "long" })}
              </span>
            </span>
          </div>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              aria-label="Tema seç"
              title="Tema seç"
              className="size-10 rounded-xl text-slate-500"
              size="icon"
              variant="ghost"
            >
              <Palette aria-hidden="true" className="size-[18px]" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuLabel className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Tema Seçimi
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {themes.map((item) => (
              <DropdownMenuItem
                key={item.id}
                onSelect={() => setTheme(item.id)}
                className="flex items-center justify-between gap-3 py-2"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="flex size-5 shrink-0 items-center justify-center rounded-full border border-slate-300/80"
                    style={{ backgroundColor: item.swatchBg }}
                  >
                    <span
                      className="size-2.5 rounded-full"
                      style={{ backgroundColor: item.swatchAccent }}
                    />
                  </span>
                  <span className="text-sm font-medium">{item.label}</span>
                </div>
                {theme === item.id && (
                  <Check className="size-4 text-[#16877F]" aria-hidden="true" />
                )}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu
          onOpenChange={(open) => {
            if (open) {
              refreshNotificationsNow();
            }
          }}
        >
          <DropdownMenuTrigger asChild>
            <Button
              aria-label="Bildirimler"
              className="relative size-10 rounded-xl text-slate-500"
              size="icon"
              variant="ghost"
            >
              {bellPulse && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-1 rounded-xl ring-2 ring-[#16877F]/70 animate-ping"
                />
              )}
              <Bell
                aria-hidden="true"
                className={`size-[18px] transition-colors ${
                  bellPulse ? "text-[#16877F]" : ""
                }`}
              />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-80">
            <div className="flex items-center justify-between px-2 py-1.5">
              <DropdownMenuLabel className="p-0 text-sm font-semibold text-slate-900">
                Bildirimler
              </DropdownMenuLabel>
              <div className="flex items-center gap-2">
                {pushPermission === "default" && (
                  <button
                    type="button"
                    onClick={() => {
                      if ("Notification" in window) {
                        void Notification.requestPermission().then((perm) => {
                          setPushPermission(perm);
                          if (perm === "granted") {
                            void syncWebPushSubscription();
                          }
                        });
                      }
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-[#16877F] hover:bg-teal-100"
                  >
                    <BellRing className="size-3" />
                    Bildirimleri Aç
                  </button>
                )}
                {pushPermission === "granted" && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                    <BellRing className="size-3" />
                    Bildirimler Açık
                  </span>
                )}
                {pushPermission === "denied" && (
                  <button
                    type="button"
                    onClick={() => setIsPushHelpOpen(true)}
                    title="Bildirim iznini nasıl açacağınızı görmek için tıklayın"
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700 underline decoration-red-400/70 underline-offset-2 hover:bg-red-100"
                  >
                    Tarayıcıdan Engelli?
                  </button>
                )}
                {pushPermission === "unsupported" && (
                  <span
                    title="iPhone/iPad kullanıyorsanız Paylaş → Ana Ekrana Ekle ile açtığınızda bildirimler aktif olur."
                    className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600"
                  >
                    PWA Gerekli
                  </span>
                )}
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleMarkAllRead()}
                    className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[#16877F] hover:underline"
                  >
                    <CheckCheck className="size-3.5" />
                    Tümünü okundu yap
                  </button>
                )}
              </div>
            </div>
            {notifications.length > 0 && (
              <div className="flex items-center justify-between gap-2 px-2 pb-1.5">
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setNotificationFilter("all")}
                    className={`cursor-pointer rounded-md px-2 py-0.5 font-medium transition-colors ${
                      notificationFilter === "all"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    Tümü
                  </button>
                  <button
                    type="button"
                    onClick={() => setNotificationFilter("unread")}
                    className={`cursor-pointer rounded-md px-2 py-0.5 font-medium transition-colors ${
                      notificationFilter === "unread"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    Okunmamış ({unreadCount})
                  </button>
                </div>
                {notifications.some((n) => n.is_read) && (
                  <button
                    type="button"
                    onClick={() => void handleClearRead()}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-700"
                  >
                    <Trash2 className="size-3" />
                    Okunanları temizle
                  </button>
                )}
              </div>
            )}
            <DropdownMenuSeparator />
            {(() => {
              const visibleNotifications =
                notificationFilter === "unread"
                  ? notifications.filter((n) => !n.is_read)
                  : notifications;
              return visibleNotifications.length === 0 ? (
                <div className="px-3 py-5 text-center text-xs text-slate-500">
                  {notificationFilter === "unread"
                    ? "Okunmamış bildiriminiz bulunmuyor."
                    : "Henüz bildirim bulunmuyor."}
                </div>
              ) : (
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                  {visibleNotifications.map((item) => (
                    <DropdownMenuItem
                      key={item.id}
                      onSelect={() => void handleNotificationClick(item)}
                      className={`flex items-start gap-2.5 rounded-none px-3 py-2.5 ${
                        !item.is_read
                          ? "bg-teal-50/70 focus:bg-teal-50"
                          : "bg-white opacity-70 focus:bg-slate-50"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`mt-1.5 size-2 shrink-0 rounded-full ${
                          !item.is_read ? "bg-[#16877F]" : "bg-slate-300"
                        }`}
                      />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <span
                          className={`block text-xs ${
                            !item.is_read
                              ? "font-semibold text-slate-900"
                              : "font-medium text-slate-500"
                          }`}
                        >
                          {item.title}
                        </span>
                        {item.message && (
                          <span
                            className={`line-clamp-2 block text-xs ${
                              !item.is_read ? "text-slate-700" : "text-slate-400"
                            }`}
                          >
                            {item.message}
                          </span>
                        )}
                      </div>
                    </DropdownMenuItem>
                  ))}
                </div>
              );
            })()}
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              aria-label="Kullanıcı menüsünü aç"
              className="h-11 gap-2 rounded-xl px-2 hover:bg-slate-50 sm:gap-3 sm:px-3"
              variant="ghost"
            >
              {user?.photo ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={user.photo}
                  alt={name || "Profil fotoğrafı"}
                  className="size-9 shrink-0 rounded-full object-cover ring-2 ring-slate-100"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white ring-2 ring-slate-100"
                >
                  {initials}
                </span>
              )}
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
          <DropdownMenuContent align="end" className="w-72">
            <DropdownMenuLabel className="font-normal">
              <span className="block truncate text-sm font-semibold text-slate-900">
                {name || user?.username || "Kullanıcı"}
              </span>
              <span className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                <UserRound aria-hidden="true" className="size-3.5 shrink-0" />
                <span className="min-w-0 break-words">{user?.role ?? "Rol atanmadı"}</span>
              </span>
              {user?.institution_name && (
                <span className="mt-1 flex items-start gap-1.5 text-xs leading-snug text-slate-500">
                  <Building2 aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                  <span className="min-w-0 whitespace-normal break-words">
                    {user.institution_name}
                  </span>
                </span>
              )}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => router.push("/profile")}>
              <UserRound aria-hidden="true" />
              Profilim
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => router.push("/settings")}>
              <Settings aria-hidden="true" />
              Ayarlar ve Güvenlik
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                setReviewFeedback(null);
                setReviewRating(5);
                setIsReviewOpen(true);
              }}
            >
              <Star aria-hidden="true" className="text-amber-500" />
              Bizi Değerlendirin (5★)
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-red-700 focus:text-red-700"
              onSelect={() => {
                clearAuthTokens();
                router.replace("/auth/login");
              }}
            >
              <LogOut aria-hidden="true" />
              Çıkış yap
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Dialog
        open={isReviewOpen}
        onOpenChange={(open) => {
          if (!isReviewSaving) setIsReviewOpen(open);
        }}
      >
        <DialogContent
          className="max-h-[90vh] overflow-x-hidden overflow-y-auto sm:max-w-lg"
          showCloseButton={!isReviewSaving}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {modalTab === "review" ? (
                <>
                  <Star className="size-5 fill-amber-400 text-amber-500" />
                  Protokol360’ı Değerlendirin
                </>
              ) : (
                <>
                  <Lightbulb className="size-5 text-[#16877F]" />
                  İstek, Öneri ve Şikayet
                </>
              )}
            </DialogTitle>
            <DialogDescription>
              {modalTab === "review"
                ? "Görüşleriniz bizim için çok değerli. Seçilen değerlendirmeler tanıtım ön sayfamızda referans olarak yayınlanır."
                : "Yeni özellik talebi, iyileştirme önerisi veya karşılaştığınız bir hatayı ekran görüntüsüyle birlikte iletin."}
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs">
            <button
              type="button"
              onClick={() => setModalTab("review")}
              className={`cursor-pointer rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                modalTab === "review"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Puan & Yorum
            </button>
            <button
              type="button"
              onClick={() => setModalTab("feedback")}
              className={`cursor-pointer rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                modalTab === "feedback"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              İstek / Öneri / Şikayet
            </button>
          </div>

          {modalTab === "review" ? (
            reviewFeedback?.tone === "success" ? (
            <div className="space-y-4 py-2">
              <div
                role="status"
                className="flex flex-col items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-5 text-center"
              >
                <CheckCircle2
                  className="size-9 text-emerald-600"
                  aria-hidden="true"
                />
                <p className="text-sm font-semibold text-emerald-900">
                  Değerlendirmeniz Alındı
                </p>
                <p className="text-xs leading-relaxed text-emerald-800">
                  {reviewFeedback.text}
                </p>
              </div>
              <DialogFooter>
                <Button type="button" onClick={() => setIsReviewOpen(false)}>
                  Kapat
                </Button>
              </DialogFooter>
            </div>
          ) : (
            <form onSubmit={(e) => void handleReviewSubmit(e)} className="space-y-4">
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-700">
                  Puanınız ({reviewRating} / 5)
                </span>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      aria-label={`${star} yıldız`}
                      onClick={() => setReviewRating(star)}
                      className="cursor-pointer rounded-md p-1 hover:bg-amber-50"
                    >
                      <Star
                        className={`size-6 ${
                          star <= reviewRating
                            ? "fill-amber-400 text-amber-500"
                            : "text-slate-300"
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <label className="block space-y-1.5 text-xs font-medium text-slate-700">
                Yorumunuz *
                <textarea
                  rows={4}
                  required
                  maxLength={600}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="Platform hakkındaki deneyiminizi ve görüşlerinizi yazın..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 outline-none focus:border-[#16877F]"
                />
              </label>

              {reviewFeedback && (
                <p
                  role="status"
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
                >
                  {reviewFeedback.text}
                </p>
              )}

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isReviewSaving}
                  onClick={() => setIsReviewOpen(false)}
                >
                  Kapat
                </Button>
                <Button type="submit" disabled={isReviewSaving}>
                  {isReviewSaving ? "Gönderiliyor..." : "Değerlendirmeyi Gönder"}
                </Button>
              </DialogFooter>
            </form>
          )
          ) : fbStatus?.tone === "success" ? (
            <div className="space-y-4 py-2">
              <div
                role="status"
                className="flex flex-col items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-5 text-center"
              >
                <CheckCircle2
                  className="size-9 text-emerald-600"
                  aria-hidden="true"
                />
                <p className="text-sm font-semibold text-emerald-900">
                  Geri Bildiriminiz Alındı
                </p>
                <p className="text-xs leading-relaxed text-emerald-800">
                  {fbStatus.text}
                </p>
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setFbStatus(null)}
                >
                  Yeni Bildirim Gönder
                </Button>
                <Button type="button" onClick={() => setIsReviewOpen(false)}>
                  Kapat
                </Button>
              </DialogFooter>
            </div>
          ) : (
            <form
              onSubmit={(e) => void handleSupportFeedbackSubmit(e)}
              onPaste={(e) => {
                const items = e.clipboardData?.items;
                if (!items) return;
                for (const item of Array.from(items)) {
                  if (item.type.startsWith("image/")) {
                    const pastedFile = item.getAsFile();
                    if (pastedFile) {
                      handleSelectScreenshot(pastedFile);
                    }
                    break;
                  }
                }
              }}
              className="space-y-3.5"
            >
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-700">
                  Bildirim Türü
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: "request", label: "İstek" },
                      { id: "suggestion", label: "Öneri" },
                      { id: "complaint", label: "Şikayet / Hata" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFbType(opt.id)}
                      className={`cursor-pointer rounded-xl border px-2.5 py-2 text-xs font-semibold transition-colors ${
                        fbType === opt.id
                          ? "border-[#16877F] bg-teal-50 text-[#16877F]"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block space-y-1.5 text-xs font-medium text-slate-700">
                Konu *
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={fbSubject}
                  onChange={(e) => setFbSubject(e.target.value)}
                  placeholder="Örn: Toplantı listesinde filtreleme talebi"
                  className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-slate-900 outline-none focus:border-[#16877F]"
                />
              </label>

              <label className="block space-y-1.5 text-xs font-medium text-slate-700">
                Açıklama *
                <textarea
                  rows={4}
                  required
                  maxLength={2000}
                  value={fbDescription}
                  onChange={(e) => setFbDescription(e.target.value)}
                  placeholder="Talebinizi, önerinizi veya yaşadığınız sorunu detaylıca yazın..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 outline-none focus:border-[#16877F]"
                />
              </label>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-700">
                  Ekran Görüntüsü (İsteğe Bağlı — PNG/JPG/WEBP, maks. 5 MB)
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:border-[#16877F] hover:bg-teal-50/40">
                    <ImagePlus className="size-4 text-[#16877F]" />
                    <span>{fbFile ? "Görseli Değiştir" : "Görsel Seç veya Ctrl+V ile Yapıştır"}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      onChange={(e) =>
                        handleSelectScreenshot(e.target.files?.[0] || null)
                      }
                    />
                  </label>
                  {fbFile && (
                    <button
                      type="button"
                      onClick={() => handleSelectScreenshot(null)}
                      className="text-xs font-medium text-rose-600 hover:underline"
                    >
                      Kaldır
                    </button>
                  )}
                </div>
                {fbPreviewUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={fbPreviewUrl}
                    alt="Ekran görüntüsü önizleme"
                    className="mt-2 max-h-36 rounded-xl border border-slate-200 object-contain"
                  />
                )}
              </div>

              {fbStatus && (
                <p
                  role="status"
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
                >
                  {fbStatus.text}
                </p>
              )}

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isReviewSaving}
                  onClick={() => setIsReviewOpen(false)}
                >
                  Kapat
                </Button>
                <Button type="submit" disabled={isReviewSaving}>
                  {isReviewSaving ? "Gönderiliyor..." : "Geri Bildirimi Gönder"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={isPushHelpOpen} onOpenChange={setIsPushHelpOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <BellRing className="size-5 text-[#16877F]" />
              Bildirim İzni Nasıl Açılır?
            </DialogTitle>
            <DialogDescription>
              Bildirim izni daha önce engellendiği için tarayıcı ayarlarından tek
              seferlik izin vermeniz gerekir.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs leading-relaxed text-slate-700">
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
              <p className="font-semibold text-slate-900">
                Android (Ana Ekrana Eklenen Uygulama)
              </p>
              <ol className="mt-1 list-decimal space-y-1 pl-4">
                <li>
                  Ana ekrandaki <strong>Protokol360</strong> simgesine basılı
                  tutun → <strong>Uygulama bilgisi (i)</strong>.
                </li>
                <li>
                  <strong>Bildirimler</strong> bölümünden izni{" "}
                  <strong>Açık</strong> yapın.
                </li>
              </ol>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
              <p className="font-semibold text-slate-900">
                Android Chrome / Bilgisayar Tarayıcısı
              </p>
              <ol className="mt-1 list-decimal space-y-1 pl-4">
                <li>
                  Adres çubuğunun solundaki{" "}
                  <strong>kilit / ayarlar simgesine</strong> dokunun.
                </li>
                <li>
                  <strong>İzinler → Bildirimler → İzin ver</strong> seçin ve
                  sayfayı yenileyin.
                </li>
              </ol>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
              <p className="font-semibold text-slate-900">iPhone (iOS)</p>
              <p className="mt-1">
                <strong>Ayarlar → Bildirimler → Protokol360</strong> yolundan{" "}
                <strong>Bildirimlere İzin Ver</strong> seçeneğini açın.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" onClick={() => setIsPushHelpOpen(false)}>
              Anladım
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {liveToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-20 right-4 z-50 flex w-[calc(100%-2rem)] max-w-sm items-start gap-3 rounded-2xl border border-teal-200 bg-white/95 p-3.5 shadow-xl backdrop-blur animate-in fade-in slide-in-from-top-2 duration-300 sm:right-6"
        >
          <span className="relative mt-1 flex size-2.5 shrink-0">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex size-2.5 rounded-full bg-emerald-500" />
          </span>
          <button
            type="button"
            onClick={() => {
              const target = liveToast.link || "/dashboard";
              setLiveToast(null);
              router.push(target);
            }}
            className="min-w-0 flex-1 text-left"
          >
            <p className="text-xs font-semibold text-[#10243A]">
              {liveToast.title}
            </p>
            <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">
              {liveToast.message}
            </p>
          </button>
          <button
            type="button"
            aria-label="Bildirimi kapat"
            onClick={() => setLiveToast(null)}
            className="shrink-0 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}
    </header>
  );
}