import axios from 'axios';

export const API_BASE_URL =
    process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';

export const api = axios.create({
    baseURL: API_BASE_URL,
    timeout: 10000, // Set a timeout for requests (in milliseconds)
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

