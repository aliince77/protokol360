import { api } from "./api";

export type DashboardPeriod = "today" | "week" | "month";

export interface DashboardMeeting {
  id: number;
  entry_type?: "meeting" | "event";
  title: string;
  meeting_date: string;
  start_time: string;
  status?: "planned" | "in_progress" | "completed" | "cancelled";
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
  created_by?: number | null;
  created_by_name?: string | null;
}

export interface DashboardUpcomingItem {
  id: number;
  entry_type: "meeting" | "event";
  title: string;
  start_time: string;
  location: string | null;
}

export interface DashboardReminder {
  id: number;
  title: string;
  content: string;
  priority: "normal" | "urgent";
  remind_at: string;
  created_by?: number | null;
  created_by_name?: string | null;
}

export interface DashboardVisit {
  id: number;
  direction: "incoming" | "outgoing";
  direction_label: string;
  visitor_name: string;
  visitor_title?: string | null;
  guest_count: number;
  visit_date: string;
  visit_time?: string | null;
  location?: string | null;
  status: string;
}

export interface DashboardData {
  today_meetings: number;
  meetings_range_count?: number;
  today_meetings_list: DashboardMeeting[];
  completed_meetings_count?: number;
  completed_meetings_list?: DashboardMeeting[];
  pending_tasks: number;
  tasks_range_count?: number;
  pending_tasks_list: DashboardTask[];
  callback_calls: number;
  today_agenda_items: number;
  unresolved_official_notes?: number;
  official_notes_list?: DashboardOfficialNote[];
  upcoming_visits_count?: number;
  upcoming_visits_list?: DashboardVisit[];
  next_upcoming?: DashboardUpcomingItem | null;
  today_reminders?: DashboardReminder[];
}

export type CalendarItemType = "meeting" | "official_note" | "task" | "visit";

export interface CalendarItem {
  id: string;
  source_id: number;
  type: CalendarItemType;
  entry_type?: "meeting" | "event" | "incoming" | "outgoing";
  title: string;
  date: string;
  time: string | null;
  status: string;
  priority: string | null;
  completed: boolean;
  subtitle: string | null;
  created_by?: number | null;
  created_by_name?: string | null;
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
