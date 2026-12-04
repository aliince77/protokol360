import { API_BASE_URL, api } from "./api";

export interface AuthTokens {
    access: string;
    refresh: string;
}

export async function login(
    username: string,
    password: string
): Promise<AuthTokens> {
    const tokenUrl = new URL("/api/token/", API_BASE_URL).toString();
    const response = await api.post<AuthTokens>(tokenUrl, { username, password });

    return response.data;
}
