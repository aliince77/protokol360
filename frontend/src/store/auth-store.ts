import { create } from "zustand";

interface AuthState {
    access: string | null;
    refresh: string | null;

    setTokens: (
        access: string,
        refresh: string
    ) => void;

    logout: () => void;
}

export const useAuthStore =
    create<AuthState>((set) => ({
        access: null,
        refresh: null,

        setTokens: (access, refresh) =>
            set({
                access,
                refresh,
            }),

        logout: () =>
            set({
                access: null,
                refresh: null,
            }),
    }));