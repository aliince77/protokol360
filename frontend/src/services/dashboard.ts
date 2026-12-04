import { api } from "./api";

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
  assigned_to_name: string | null;
}

export interface DashboardData {
  today_meetings: number;
  today_meetings_list: DashboardMeeting[];
  pending_tasks: number;
  pending_tasks_list: DashboardTask[];
  callback_calls: number;
  today_agenda_items: number;
}

export async function getDashboard(): Promise<DashboardData> {
  const response = await api.get<DashboardData>("/dashboard/");

  return response.data;
}
