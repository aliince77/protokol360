import { api } from "./api";

export type DashboardPeriod = "today" | "week" | "month";

export interface DashboardMeeting {
  id: number;
  title: string;
  meeting_date: string;
  start_time: string;
}

export interface DashboardTask {
  id: number;
  title: string;
  status: "pending" | "in_progress" | "completed" | "cancelled";
  priority: "low" | "medium" | "high" | "critical";
  due_date: string | null;
  assigned_to_name: string | null;
}

export interface DashboardOfficialNote {
  id: number;
  title: string;
  content: string;
  priority: "normal" | "urgent";
  is_pinned: boolean;
  remind_at: string | null;
}

export interface DashboardData {
  today_meetings: number;
  meetings_range_count?: number;
  today_meetings_list: DashboardMeeting[];
  pending_tasks: number;
  tasks_range_count?: number;
  pending_tasks_list: DashboardTask[];
  callback_calls: number;
  today_agenda_items: number;
  unresolved_official_notes?: number;
  official_notes_list?: DashboardOfficialNote[];
}

export type CalendarItemType = "meeting" | "agenda" | "task";

export interface CalendarItem {
  id: string;
  source_id: number;
  type: CalendarItemType;
  title: string;
  date: string;
  time: string | null;
  status: string;
  priority: string | null;
  completed: boolean;
  subtitle: string | null;
}

export async function getDashboard(params?: {
  meetings_range?: DashboardPeriod;
  tasks_range?: DashboardPeriod;
}): Promise<DashboardData> {
  const response = await api.get<DashboardData>("/dashboard/", { params });

  return response.data;
}

export async function getDashboardCalendar(
  startDate: string,
  endDate: string
): Promise<CalendarItem[]> {
  const response = await api.get<CalendarItem[]>("/dashboard/calendar/", {
    params: { start_date: startDate, end_date: endDate },
  });
  return response.data;
}
