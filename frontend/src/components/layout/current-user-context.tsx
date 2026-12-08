"use client";

import axios from "axios";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { clearAuthTokens } from "@/lib/auth";
import { getCurrentUser, type CurrentUser } from "@/services/users";

interface CurrentUserContextValue {
  user: CurrentUser | null;
  isLoading: boolean;
  error: string | null;
  setUser: (user: CurrentUser | null) => void;
}

const CurrentUserContext = createContext<CurrentUserContextValue | null>(null);

const USER_CACHE_TTL_MS = 60_000;
let cachedUserEntry: {
  token: string;
  user: CurrentUser;
  fetchedAt: number;
} | null = null;

function getCachedEntry() {
  if (typeof window === "undefined" || !cachedUserEntry) {
    return null;
  }
  const token = window.localStorage.getItem("access");
  if (!token || token !== cachedUserEntry.token) {
    cachedUserEntry = null;
    return null;
  }
  return cachedUserEntry;
}

function getCachedUser(): CurrentUser | null {
  return getCachedEntry()?.user ?? null;
}

function updateCachedUser(nextUser: CurrentUser | null) {
  if (typeof window === "undefined" || !nextUser) {
    cachedUserEntry = null;
    return;
  }
  const token = window.localStorage.getItem("access");
  cachedUserEntry = token
    ? { token, user: nextUser, fetchedAt: Date.now() }
    : null;
}

export function CurrentUserProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUserState] = useState<CurrentUser | null>(() => getCachedUser());
  const [isLoading, setIsLoading] = useState(() => getCachedUser() === null);
  const [error, setError] = useState<string | null>(null);

  function setUser(nextUser: CurrentUser | null) {
    updateCachedUser(nextUser);
    setUserState(nextUser);
  }

  useEffect(() => {
    let isMounted = true;
    const entry = getCachedEntry();

    if (entry && Date.now() - entry.fetchedAt < USER_CACHE_TTL_MS) {
      if (
        entry.user.must_change_password &&
        pathname !== "/change-password"
      ) {
        router.replace("/change-password");
      }
      return;
    }

    async function loadCurrentUser() {
      try {
        const currentUser = await getCurrentUser();
        if (isMounted) {
          setUser(currentUser);
          if (
            currentUser.must_change_password &&
            pathname !== "/change-password"
          ) {
            router.replace("/change-password");
          }
        }
      } catch (requestError: unknown) {
        if (!isMounted) {
          return;
        }

        if (
          axios.isAxiosError(requestError) &&
          requestError.response?.status === 401
        ) {
          updateCachedUser(null);
          clearAuthTokens();
          router.replace("/auth/login");
          return;
        }

        const responseDetail = axios.isAxiosError<{ detail?: string }>(
          requestError
        )
          ? requestError.response?.data?.detail
          : undefined;
        setError(
          responseDetail ??
            "Kullanıcı bilgileri yüklenemedi. Lütfen sayfayı yenileyin."
        );
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    void loadCurrentUser();

    return () => {
      isMounted = false;
    };
  }, [router, pathname]);

  return (
    <CurrentUserContext.Provider value={{ user, isLoading, error, setUser }}>
      {children}
    </CurrentUserContext.Provider>
  );
}

export function useCurrentUser() {
  const context = useContext(CurrentUserContext);
  if (!context) {
    throw new Error("useCurrentUser must be used within CurrentUserProvider");
  }
  return context;
}
