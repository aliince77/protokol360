import axios, { type AxiosError, type InternalAxiosRequestConfig } from "axios";
import { clearAuthTokens, setAuthTokens } from "@/lib/auth";
import { useAuthStore } from "@/store/auth-store";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
});

api.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    const accessToken = window.localStorage.getItem("access");
    if (accessToken) {
      config.headers.set("Authorization", `Bearer ${accessToken}`);
    }
  }

  return config;
});

type RetryableRequestConfig = InternalAxiosRequestConfig & {
  _retry?: boolean;
  _transientRetry?: boolean;
};

let refreshPromise: Promise<string> | null = null;

function isAuthEndpoint(url?: string): boolean {
  if (!url) return false;
  return (
    url.includes("/api/token/") ||
    url.includes("/accounts/2fa/verify/") ||
    url.includes("/accounts/2fa/resend/")
  );
}

function forceLogoutToLogin() {
  clearAuthTokens();
  useAuthStore.getState().logout();
  if (
    typeof window !== "undefined" &&
    !window.location.pathname.startsWith("/auth/login") &&
    !window.location.pathname.startsWith("/login")
  ) {
    window.location.replace("/auth/login");
  }
}

async function refreshAccessToken(): Promise<string> {
  if (typeof window === "undefined") {
    throw new Error("Cannot refresh token outside browser");
  }
  const refresh = window.localStorage.getItem("refresh");
  if (!refresh) {
    throw new Error("Missing refresh token");
  }

  if (!refreshPromise) {
    const refreshUrl = new URL("/api/token/refresh/", API_BASE_URL).toString();
    refreshPromise = axios
      .post<{ access: string; refresh?: string }>(refreshUrl, { refresh })
      .then((res) => {
        const nextAccess = res.data.access;
        const nextRefresh = res.data.refresh || refresh;
        setAuthTokens(nextAccess, nextRefresh);
        useAuthStore.getState().setTokens(nextAccess, nextRefresh);
        return nextAccess;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }

  return refreshPromise;
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as RetryableRequestConfig | undefined;
    if (typeof window === "undefined" || !originalRequest) {
      return Promise.reject(error);
    }

    const status = error.response?.status;
    const method = (originalRequest.method || "get").toLowerCase();
    if (
      method === "get" &&
      !originalRequest._transientRetry &&
      (status === 429 || status === 502 || status === 503 || status === 504)
    ) {
      originalRequest._transientRetry = true;
      await new Promise((resolve) => setTimeout(resolve, 350));
      return api(originalRequest);
    }

    if (
      status !== 401 ||
      originalRequest._retry ||
      isAuthEndpoint(originalRequest.url)
    ) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    try {
      const nextAccess = await refreshAccessToken();
      originalRequest.headers.set("Authorization", `Bearer ${nextAccess}`);
      return api(originalRequest);
    } catch (refreshError) {
      const refreshStatus = axios.isAxiosError(refreshError)
        ? refreshError.response?.status
        : undefined;
      if (
        refreshStatus === 400 ||
        refreshStatus === 401 ||
        (refreshError instanceof Error &&
          refreshError.message === "Missing refresh token")
      ) {
        forceLogoutToLogin();
      }
      return Promise.reject(error);
    }
  }
);

