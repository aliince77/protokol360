import { api } from "./api";
import {
  unwrapPaginatedResults,
  type PaginatedResponse,
} from "@/lib/pagination";

export const TASK_PRIORITIES = ["low", "medium", "high", "critical"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const TASK_STATUSES = [
  "pending",
  "in_progress",
  "completed",
  "cancelled",
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export interface TaskAssignee {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  title: string;
  institution: number | null;
  institution_name: string | null;
}

export interface TaskCommentParentSummary {
  id: number;
  author_name: string | null;
  comment: string;
}

export interface TaskComment {
  id: number;
  task: number;
  author: number;
  author_name: string | null;
  author_role?: string | null;
  parent?: number | null;
  parent_summary?: TaskCommentParentSummary | null;
  progress_percent?: number | null;
  comment: string;
  created_at: string;
}

export interface Task {
  id: number;
  title: string;
  description: string | null;
  assigned_to: number | null;
  assigned_to_name: string | null;
  created_by: number | null;
  created_by_name: string | null;
  institution: number | null;
  institution_name: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  due_date: string | null;
  progress_percent: number;
  accepted_at: string | null;
  accepted_by: number | null;
  accepted_by_name: string | null;
  comments_count: number;
  created_at: string;
  updated_at: string;
}

export interface TaskPayload {
  title: string;
  description: string;
  assigned_to: number | null;
  priority: TaskPriority;
  status: Exclude<TaskStatus, "cancelled">;
  due_date?: string | null;
  progress_percent?: number;
}

export async function getTasks(): Promise<Task[]> {
  const response = await api.get<PaginatedResponse<Task> | Task[]>("/tasks/", {
    params: { page_size: 200 },
  });
  return unwrapPaginatedResults(response.data);
}

export async function getTasksPage(params?: {
  page?: number;
  page_size?: number;
  search?: string;
  status?: string;
  priority?: string;
  assigned_to?: string;
}): Promise<PaginatedResponse<Task>> {
  const response = await api.get<PaginatedResponse<Task>>("/tasks/", {
    params,
  });
  return response.data;
}

export async function getTask(id: number): Promise<Task> {
  const response = await api.get<Task>(`/tasks/${id}/`);
  return response.data;
}

export async function createTask(payload: TaskPayload): Promise<Task> {
  const response = await api.post<Task>("/tasks/", payload);
  return response.data;
}

export async function updateTask(
  id: number,
  payload: Partial<TaskPayload>
): Promise<Task> {
  const response = await api.patch<Task>(`/tasks/${id}/`, payload);
  return response.data;
}

export async function updateTaskStatus(
  id: number,
  status: Exclude<TaskStatus, "cancelled">
): Promise<Task> {
  const response = await api.patch<Task>(`/tasks/${id}/`, { status });
  return response.data;
}

export async function cancelTask(id: number): Promise<Task> {
  const response = await api.post<Task>(`/tasks/${id}/cancel/`);
  return response.data;
}

export async function acceptTask(id: number): Promise<Task> {
  const response = await api.post<Task>(`/tasks/${id}/accept/`);
  return response.data;
}

export async function getTaskComments(taskId: number): Promise<TaskComment[]> {
  const response = await api.get<TaskComment[]>(`/tasks/${taskId}/comments/`);
  return response.data;
}

export interface CreateTaskCommentPayload {
  comment: string;
  progress_percent?: number | null;
  parent?: number | null;
}

export async function createTaskComment(
  taskId: number,
  payload: CreateTaskCommentPayload
): Promise<TaskComment> {
  const response = await api.post<TaskComment>(`/tasks/${taskId}/comments/`, payload);
  return response.data;
}

export async function getTaskAssignees(): Promise<TaskAssignee[]> {
  const response = await api.get<TaskAssignee[]>("/tasks/assignees/");
  return response.data;
}
