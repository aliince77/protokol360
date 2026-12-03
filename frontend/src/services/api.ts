import axios from 'axios';

export const api = axios.create({
    baseURL: process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000', // Set the base URL for your API
    timeout: 10000, // Set a timeout for requests (in milliseconds)
});

