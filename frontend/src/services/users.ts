import { api } from "./api";
import { downloadReportBlob, type ExportFormat } from "./auditlogs";
import {
  unwrapPaginatedResults,
  type PaginatedResponse,
} from "@/lib/pagination";

export {
  APPLICATION_ROLES,
  canManageOperationsRole,
  canManageUsersRole,
  isInstitutionAdminRole,
  isSystemAdminRole,
  type ApplicationRole,
} from "@/lib/rbac";
import { type ApplicationRole } from "@/lib/rbac";

export type DashboardCardKey = "meetings" | "tasks" | "notes" | "visits";
export type PinnedItemKind = "custom" | "meeting" | "note" | "task" | "visit";

export interface PinnedDashboardItem {
  id: string;
  kind: PinnedItemKind;
  source_id?: number | null;
  title: string;
  subtitle?: string;
  link?: string;
}

export interface DashboardPreferences {
  show_countdown?: boolean;
  show_reminders?: boolean;
  show_meetings?: boolean;
  show_tasks?: boolean;
  show_notes_card?: boolean;
  show_visits?: boolean;
  show_pin_bar?: boolean;
  show_agenda?: boolean;
  card_order?: DashboardCardKey[];
  pinned_items?: PinnedDashboardItem[];
}

export interface CurrentUser {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  email: string;
  institution: string | null;
  institution_id: number | null;
  institution_name: string | null;
  institution_logo?: string | null;
  institution_allow_public_reference?: boolean;
  title: string;
  department: string;
  office_location: string;
  phone: string | null;
  mobile_phone: string;
  extension_number: string;
  address: string;
  bio: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  photo: string | null;
  groups: string[];
  role: ApplicationRole | null;
  must_change_password?: boolean;
  dashboard_preferences?: DashboardPreferences;
  last_seen_at?: string | null;
}

export interface ManagedUser {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  email: string;
  institution: number | null;
  institution_name: string | null;
  role: ApplicationRole | null;
  groups: string[];
  is_active: boolean;
  must_change_password?: boolean;
  can_permanently_delete?: boolean;
  permanent_delete_reason?: string | null;
  email_warnings?: string[];
}

export interface ManagedUserPayload {
  username?: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  institution?: number | null;
  role_assignment?: ApplicationRole;
  is_active?: boolean;
  password?: string;
}

export async function getCurrentUser(): Promise<CurrentUser> {
  const response = await api.get<CurrentUser>("/accounts/me/");
  return response.data;
}

export async function updateCurrentUserProfile(
  payload: FormData
): Promise<CurrentUser> {
  const response = await api.patch<CurrentUser>("/accounts/me/", payload, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return response.data;
}

export async function updateDashboardPreferences(
  dashboard_preferences: DashboardPreferences
): Promise<CurrentUser> {
  const response = await api.patch<CurrentUser>("/accounts/me/", {
    dashboard_preferences,
  });
  return response.data;
}

export async function uploadInstitutionLogo(
  file: File
): Promise<{ institution_logo: string | null }> {
  const formData = new FormData();
  formData.append("logo", file);
  const response = await api.post<{ institution_logo: string | null }>(
    "/institutions/my-logo/",
    formData,
    { headers: { "Content-Type": "multipart/form-data" } }
  );
  return response.data;
}

export async function deleteInstitutionLogo(): Promise<{
  institution_logo: string | null;
}> {
  const response = await api.delete<{ institution_logo: string | null }>(
    "/institutions/my-logo/"
  );
  return response.data;
}

export async function updateInstitutionReferencePermission(
  allowPublicReference: boolean
): Promise<{ allow_public_reference: boolean }> {
  const response = await api.patch<{ allow_public_reference: boolean }>(
    "/institutions/my-reference-permission/",
    { allow_public_reference: allowPublicReference }
  );
  return response.data;
}

export async function getManagedUsers(): Promise<ManagedUser[]> {
  const response = await api.get<
    PaginatedResponse<ManagedUser> | ManagedUser[]
  >("/accounts/users/", { params: { page_size: 200 } });
  return unwrapPaginatedResults(response.data);
}

export async function getManagedUsersPage(params?: {
  page?: number;
  page_size?: number;
  search?: string;
  is_active?: boolean;
  role?: string;
  institution?: number;
}): Promise<PaginatedResponse<ManagedUser>> {
  const response = await api.get<PaginatedResponse<ManagedUser>>(
    "/accounts/users/",
    { params }
  );
  return response.data;
}

export async function resendUserInvite(userId: number): Promise<{
  detail: string;
  email: string;
}> {
  const response = await api.post<{ detail: string; email: string }>(
    `/accounts/users/${userId}/resend-invite/`
  );
  return response.data;
}

export async function permanentlyDeleteManagedUser(userId: number): Promise<void> {
  await api.delete(`/accounts/users/${userId}/permanent-delete/`);
}

export async function downloadUsersReport(
  params: {
    search?: string;
    is_active?: boolean;
    role?: string;
    institution?: number;
  } = {},
  format: ExportFormat = "xlsx"
): Promise<void> {
  return downloadReportBlob(
    "/accounts/users/export/",
    params,
    "kullanicilar",
    format
  );
}

export async function createManagedUser(
  payload: ManagedUserPayload
): Promise<ManagedUser> {
  const response = await api.post<ManagedUser>("/accounts/users/", payload);
  return response.data;
}

export async function updateManagedUser(
  id: number,
  payload: ManagedUserPayload
): Promise<ManagedUser> {
  const response = await api.patch<ManagedUser>(
    `/accounts/users/${id}/`,
    payload
  );
  return response.data;
}

export async function changePassword(
  current_password: string,
  new_password: string
): Promise<void> {
  await api.post("/accounts/change-password/", {
    current_password,
    new_password,
  });
}

export interface TwoFactorStatus {
  email_otp_enabled: boolean;
  totp_enabled: boolean;
  has_email: boolean;
  email: string;
}

export interface TotpSetupResponse {
  secret: string;
  otpauth_url: string;
}

export async function getTwoFactorStatus(): Promise<TwoFactorStatus> {
  const response = await api.get<TwoFactorStatus>("/accounts/2fa/status/");
  return response.data;
}

export async function updateEmailOtpPreference(
  email_otp_enabled: boolean
): Promise<TwoFactorStatus> {
  const response = await api.patch<TwoFactorStatus>("/accounts/2fa/status/", {
    email_otp_enabled,
  });
  return response.data;
}

export async function setupTotp(): Promise<TotpSetupResponse> {
  const response = await api.post<TotpSetupResponse>("/accounts/2fa/totp/setup/");
  return response.data;
}

export async function enableTotp(
  code: string
): Promise<{ totp_enabled: boolean }> {
  const response = await api.post<{ totp_enabled: boolean }>(
    "/accounts/2fa/totp/enable/",
    { code }
  );
  return response.data;
}

export async function disableTotp(
  password: string
): Promise<{ totp_enabled: boolean; email_otp_enabled: boolean }> {
  const response = await api.post<{
    totp_enabled: boolean;
    email_otp_enabled: boolean;
  }>("/accounts/2fa/totp/disable/", { password });
  return response.data;
}
