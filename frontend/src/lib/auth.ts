const ACCESS_COOKIE_MAX_AGE = 60 * 60 * 8; // 8 hours, matching SIMPLE_JWT ACCESS_TOKEN_LIFETIME

function getCookieSecurityFlags(): string {
  const isHttps = window.location.protocol === "https:";
  return isHttps ? "; SameSite=Lax; Secure" : "; SameSite=Lax";
}

export function setAuthTokens(access: string, refresh: string) {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.setItem("access", access);
  window.localStorage.setItem("refresh", refresh);
  document.cookie = `access=${encodeURIComponent(access)}; path=/; max-age=${ACCESS_COOKIE_MAX_AGE}${getCookieSecurityFlags()}`;
}

export function clearAuthTokens() {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.removeItem("access");
  window.localStorage.removeItem("refresh");
  document.cookie = `access=; path=/; max-age=0${getCookieSecurityFlags()}`;
}

export function isAuthenticated() {
  if (typeof window === "undefined") {
    return false;
  }
  return !!window.localStorage.getItem("access");
}
