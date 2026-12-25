import { api } from "./api";
import { downloadReportBlob, type ExportFormat } from "./auditlogs";
import type { PaginatedResponse } from "@/lib/pagination";

export type InstitutionUsageStatus = "active" | "low" | "inactive";

export interface InstitutionUsageSummary {
  active_users: number;
  records_count: number;
  last_activity_at: string | null;
  status: InstitutionUsageStatus;
}

export interface Institution {
  id: number;
  name: string;
  short_name: string;
  institution_type?: ApplicantType;
  institution_type_label?: string;
  phone: string;
  landline_1: string;
  landline_2: string;
  email: string;
  website?: string;
  address: string;
  manager_first_name: string;
  manager_last_name: string;
  manager_title: string;
  manager_phone: string;
  manager_email: string;
  sysadmin_first_name: string;
  sysadmin_last_name: string;
  sysadmin_title: string;
  sysadmin_phone: string;
  sysadmin_email: string;
  email_warnings?: string[];
  allow_public_reference?: boolean;
  last_outreach_at?: string | null;
  usage_summary?: InstitutionUsageSummary | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface InstitutionPayload {
  name: string;
  short_name?: string;
  institution_type?: ApplicantType;
  phone?: string;
  landline_1?: string;
  landline_2?: string;
  email?: string;
  website?: string;
  address?: string;
  manager_first_name?: string;
  manager_last_name?: string;
  manager_title?: string;
  manager_phone?: string;
  manager_email?: string;
  manager_password?: string;
  sysadmin_first_name?: string;
  sysadmin_last_name?: string;
  sysadmin_title?: string;
  sysadmin_phone?: string;
  sysadmin_email?: string;
  sysadmin_password?: string;
  is_active?: boolean;
}

export async function getInstitutionsPage(params?: {
  page?: number;
  page_size?: number;
  search?: string;
  is_active?: boolean;
  institution_type?: ApplicantType;
  exclude_individual?: boolean;
  usage_status?: InstitutionUsageStatus;
}): Promise<PaginatedResponse<Institution>> {
  const response = await api.get<PaginatedResponse<Institution>>(
    "/institutions/",
    { params }
  );
  return response.data;
}

export async function createInstitution(
  payload: InstitutionPayload
): Promise<Institution> {
  const response = await api.post<Institution>("/institutions/", payload);
  return response.data;
}

export async function updateInstitution(
  id: number,
  payload: Partial<InstitutionPayload>
): Promise<Institution> {
  const response = await api.patch<Institution>(
    `/institutions/${id}/`,
    payload
  );
  return response.data;
}

export async function deactivateInstitution(id: number): Promise<void> {
  await api.delete(`/institutions/${id}/`);
}

export interface InstitutionOutreachPayload {
  subject: string;
  message: string;
  send_email?: boolean;
  send_notification?: boolean;
}

export interface InstitutionOutreachResponse {
  ok: boolean;
  last_outreach_at: string;
  emailed_count: number;
  notified_count: number;
  recipient_emails: string[];
}

export async function sendInstitutionOutreach(
  id: number,
  payload: InstitutionOutreachPayload
): Promise<InstitutionOutreachResponse> {
  const response = await api.post<InstitutionOutreachResponse>(
    `/institutions/${id}/send-outreach/`,
    payload
  );
  return response.data;
}

export async function downloadInstitutionsReport(
  params: { search?: string; is_active?: boolean } = {},
  format: ExportFormat = "xlsx"
): Promise<void> {
  return downloadReportBlob(
    "/institutions/export/",
    params,
    "kurumlar",
    format
  );
}

export type ApplicantType = "institution" | "company" | "individual";
export type InstitutionRequestStatus = "pending" | "approved" | "rejected";

export interface PublicInstitutionRequestPayload {
  applicant_type: ApplicantType;
  organization_name: string;
  short_name?: string;
  phone?: string;
  landline?: string;
  organization_email?: string;
  website?: string;
  address?: string;
  contact_first_name: string;
  contact_last_name: string;
  contact_title?: string;
  contact_phone: string;
  contact_email: string;
  notes?: string;
  hp_check?: string;
  form_started_at?: number;
}

export interface InstitutionRequest {
  id: number;
  applicant_type: ApplicantType;
  applicant_type_label: string;
  organization_name: string;
  short_name: string;
  phone: string;
  landline: string;
  organization_email: string;
  website?: string;
  address: string;
  contact_first_name: string;
  contact_last_name: string;
  contact_title: string;
  contact_phone: string;
  contact_email: string;
  notes: string;
  status: InstitutionRequestStatus;
  status_label: string;
  rejection_reason: string;
  created_institution: number | null;
  reviewed_by: number | null;
  reviewed_by_name: string | null;
  reviewed_at: string | null;
  email_warnings?: string[];
  created_at: string;
  updated_at: string;
}

export async function submitPublicInstitutionRequest(
  payload: PublicInstitutionRequestPayload
): Promise<InstitutionRequest> {
  const response = await api.post<InstitutionRequest>(
    "/institutions/requests/public/",
    payload
  );
  return response.data;
}

export async function getInstitutionRequestsPage(params?: {
  page?: number;
  status?: InstitutionRequestStatus | "all";
}): Promise<PaginatedResponse<InstitutionRequest>> {
  const response = await api.get<PaginatedResponse<InstitutionRequest>>(
    "/institutions/requests/",
    {
      params: {
        page: params?.page,
        status:
          params?.status && params.status !== "all" ? params.status : undefined,
      },
    }
  );
  return response.data;
}

export async function approveInstitutionRequest(
  id: number
): Promise<InstitutionRequest> {
  const response = await api.post<InstitutionRequest>(
    `/institutions/requests/${id}/approve/`
  );
  return response.data;
}

export async function rejectInstitutionRequest(
  id: number,
  rejection_reason = ""
): Promise<InstitutionRequest> {
  const response = await api.post<InstitutionRequest>(
    `/institutions/requests/${id}/reject/`,
    { rejection_reason }
  );
  return response.data;
}

export interface InstitutionStats {
  total_institutions: number;
  active_institutions: number;
  inactive_institutions: number;
  public_count: number;
  private_count: number;
  personal_count: number;
  pending_requests: number;
  total_users: number;
  total_reviews: number;
  published_reviews: number;
}

export interface PlatformReviewItem {
  id: number;
  author: number;
  author_name: string;
  author_role: string | null;
  author_title: string;
  institution: number | null;
  institution_name: string | null;
  rating: number;
  comment: string;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export interface PublicShowcaseResponse {
  stats: {
    active_institutions: number;
    public_count: number;
    private_count: number;
    personal_count: number;
    total_users: number;
    average_rating: number;
    review_count: number;
  };
  reviews: PlatformReviewItem[];
  reference_institutions: {
    id: number;
    name: string;
    short_name: string;
    institution_type: ApplicantType;
  }[];
}

export async function getInstitutionStats(): Promise<InstitutionStats> {
  const response = await api.get<InstitutionStats>("/institutions/stats/");
  return response.data;
}

export async function getPublicShowcase(): Promise<PublicShowcaseResponse> {
  const response = await api.get<PublicShowcaseResponse>(
    "/institutions/public-showcase/"
  );
  return response.data;
}

export async function getPlatformReviews(): Promise<PlatformReviewItem[]> {
  const response = await api.get<PlatformReviewItem[]>("/institutions/reviews/");
  return response.data;
}

export async function createPlatformReview(payload: {
  rating: number;
  comment: string;
}): Promise<PlatformReviewItem> {
  const response = await api.post<PlatformReviewItem>(
    "/institutions/reviews/",
    payload
  );
  return response.data;
}

export async function togglePublishPlatformReview(
  id: number,
  is_published: boolean
): Promise<PlatformReviewItem> {
  const response = await api.patch<PlatformReviewItem>(
    `/institutions/reviews/${id}/`,
    { is_published }
  );
  return response.data;
}

export async function deletePlatformReview(id: number): Promise<void> {
  await api.delete(`/institutions/reviews/${id}/`);
}

export type FeedbackType = "request" | "suggestion" | "complaint";
export type FeedbackStatus = "new" | "reviewing" | "resolved" | "dismissed";

export interface SupportFeedbackItem {
  id: number;
  author: number;
  author_name: string;
  author_role: string | null;
  institution: number | null;
  institution_name: string | null;
  feedback_type: FeedbackType;
  feedback_type_label: string;
  subject: string;
  description: string;
  screenshot: string | null;
  status: FeedbackStatus;
  status_label: string;
  admin_note: string;
  created_at: string;
  updated_at: string;
}

export async function getSupportFeedbacks(): Promise<SupportFeedbackItem[]> {
  const response = await api.get<SupportFeedbackItem[]>("/institutions/feedbacks/");
  return response.data;
}

export async function createSupportFeedback(payload: {
  feedback_type: FeedbackType;
  subject: string;
  description: string;
  screenshot?: File | null;
}): Promise<SupportFeedbackItem> {
  const formData = new FormData();
  formData.append("feedback_type", payload.feedback_type);
  formData.append("subject", payload.subject);
  formData.append("description", payload.description);
  if (payload.screenshot) {
    formData.append("screenshot", payload.screenshot);
  }
  const response = await api.post<SupportFeedbackItem>(
    "/institutions/feedbacks/",
    formData,
    {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    }
  );
  return response.data;
}

export async function updateSupportFeedback(
  id: number,
  payload: { status?: FeedbackStatus; admin_note?: string }
): Promise<SupportFeedbackItem> {
  const response = await api.patch<SupportFeedbackItem>(
    `/institutions/feedbacks/${id}/`,
    payload
  );
  return response.data;
}

export async function deleteSupportFeedback(id: number): Promise<void> {
  await api.delete(`/institutions/feedbacks/${id}/`);
}
