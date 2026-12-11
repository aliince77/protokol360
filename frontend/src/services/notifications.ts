import { api } from "./api";
import {
  unwrapPaginatedResults,
  type PaginatedResponse,
} from "@/lib/pagination";

export interface AppNotification {
  id: number;
  title: string;
  message: string;
  link: string;
  is_read: boolean;
  created_at: string;
}

export async function getNotifications(): Promise<AppNotification[]> {
  const response = await api.get<
    PaginatedResponse<AppNotification> | AppNotification[]
  >("/notifications/", { params: { page_size: 10 } });
  return unwrapPaginatedResults(response.data);
}

export async function getUnreadNotificationCount(): Promise<number> {
  const response = await api.get<{ unread_count: number }>(
    "/notifications/unread-count/"
  );
  return response.data.unread_count;
}

export async function markNotificationRead(
  id: number
): Promise<AppNotification> {
  const response = await api.post<AppNotification>(
    `/notifications/${id}/read/`
  );
  return response.data;
}

export async function markAllNotificationsRead(): Promise<void> {
  await api.post("/notifications/read-all/");
}

export async function clearReadNotifications(): Promise<void> {
  await api.post("/notifications/clear-read/");
}

export interface SystemBroadcastPayload {
  title: string;
  message: string;
  target_scope: "all" | "selected";
  institution_ids?: number[];
  link?: string;
}

export async function sendSystemBroadcastNotification(
  payload: SystemBroadcastPayload
): Promise<{ sent_count: number; institution_count: number }> {
  const response = await api.post<{
    sent_count: number;
    institution_count: number;
  }>("/notifications/broadcast/", payload);
  return response.data;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function syncWebPushSubscription(): Promise<void> {
  if (
    typeof window === "undefined" ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window) ||
    !("Notification" in window) ||
    Notification.permission !== "granted"
  ) {
    return;
  }

  try {
    const keyRes = await api.get<{ enabled: boolean; public_key: string }>(
      "/notifications/push-public-key/"
    );
    if (!keyRes.data.enabled || !keyRes.data.public_key) {
      return;
    }

    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyRes.data.public_key),
      });
    }

    const jsonSub = subscription.toJSON();
    if (jsonSub.endpoint && jsonSub.keys?.p256dh && jsonSub.keys?.auth) {
      await api.post("/notifications/push-subscribe/", {
        endpoint: jsonSub.endpoint,
        keys: {
          p256dh: jsonSub.keys.p256dh,
          auth: jsonSub.keys.auth,
        },
      });
    }
  } catch {
    // Ignore silent web push registration errors
  }
}

export function playNotificationChime(): void {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    [660, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.06, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.2);
    });
  } catch {
    // Ignore autoplay-blocked audio context
  }
}

export async function showBrowserNotification(
  title: string,
  body: string,
  url: string = "/chat",
  tag?: string
): Promise<void> {
  if (
    typeof window === "undefined" ||
    !("Notification" in window) ||
    Notification.permission !== "granted"
  ) {
    return;
  }

  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, {
          body,
          icon: "/icons/icon-192.png",
          badge: "/icons/icon-192.png",
          tag: tag || "protokol360-alert",
          data: { url },
        });
        return;
      }
    }
    const n = new Notification(title, {
      body,
      icon: "/icons/icon-192.png",
      tag: tag || "protokol360-alert",
    });
    n.onclick = () => {
      window.focus();
      if (url) {
        window.location.href = url;
      }
      n.close();
    };
  } catch {
    // Ignore notification display failure
  }
}
