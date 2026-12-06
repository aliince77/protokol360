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

export function CurrentUserProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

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
