import { api } from "./api";

export interface DashboardData {
    today_meetings: number;
    today_meetings_list: DashboardMeeting[];
    pending_tasks: number;
    callback_calls: number;
    today_agenda_items: number;
}

export interface DashboardMeeting {
    id: number;
    title: string;
    meeting_date: string;
    start_time: string;
}

export async function getDashboard(): Promise<DashboardData> {
    const response = await api.get<DashboardData>("/dashboard/");

    return response.data;
}
