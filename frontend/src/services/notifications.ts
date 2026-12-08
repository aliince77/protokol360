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
