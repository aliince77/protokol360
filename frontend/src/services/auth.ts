import { API_BASE_URL, api } from "./api";

export interface AuthTokens {
  access: string;
  refresh: string;
}

export type TwoFactorMethod = "email" | "totp";

export interface TwoFactorChallenge {
  requires_2fa: true;
  method: TwoFactorMethod;
  available_methods: TwoFactorMethod[];
  challenge_token: string;
  masked_email: string;
}

export type LoginResponse = AuthTokens | TwoFactorChallenge;

export function isTwoFactorChallenge(
  data: LoginResponse
): data is TwoFactorChallenge {
  return "requires_2fa" in data && data.requires_2fa === true;
}

export async function login(
  username: string,
  password: string
): Promise<LoginResponse> {
  const tokenUrl = new URL("/api/token/", API_BASE_URL).toString();
  const response = await api.post<LoginResponse>(tokenUrl, {
    username,
    password,
  });

  return response.data;
}

export async function verifyTwoFactor(
  challenge_token: string,
  code: string,
  method: TwoFactorMethod
): Promise<AuthTokens> {
  const response = await api.post<AuthTokens>("/accounts/2fa/verify/", {
    challenge_token,
    code,
    method,
  });
  return response.data;
}

export async function resendEmailOtp(
  challenge_token: string
): Promise<{ status: string; masked_email: string }> {
  const response = await api.post<{ status: string; masked_email: string }>(
    "/accounts/2fa/resend/",
    { challenge_token }
  );
  return response.data;
}

export async function requestPasswordReset(
  email: string
): Promise<{ status: string; detail: string }> {
  const response = await api.post<{ status: string; detail: string }>(
    "/accounts/password-reset/request/",
    { email }
  );
  return response.data;
}

export async function confirmPasswordReset(
  email: string,
  code: string,
  new_password: string
): Promise<{ status: string }> {
  const response = await api.post<{ status: string }>(
    "/accounts/password-reset/confirm/",
    { email, code, new_password }
  );
  return response.data;
}
