import { api } from "./api";

export interface DashboardData {
    today_meetings: number;
    pending_tasks: number;
    callback_calls: number;
    today_agenda_items: number;
}

export async function getDashboard(): Promise<DashboardData> {
    const response = await api.get<DashboardData>("/dashboard/");

    return response.data;
}
