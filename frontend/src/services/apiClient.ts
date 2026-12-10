import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL?.trim() || '/api';

// Kept strictly in memory (never localStorage or sessionStorage)
let inMemoryCsrfToken: string | null = null;

export function setInMemoryCsrfToken(token: string | null): void {
  inMemoryCsrfToken = token;
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json'
  }
});

apiClient.interceptors.request.use((config) => {
  const method = (config.method || 'GET').toUpperCase();
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && inMemoryCsrfToken) {
    config.headers.set('X-CSRF-Token', inMemoryCsrfToken);
  }
  return config;
});
