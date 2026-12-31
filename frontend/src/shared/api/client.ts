import { Capacitor } from '@capacitor/core';

const STORAGE_KEY = 'moneyvault_api_base_url';

export class ApiError extends Error {
  code: string;
  status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export function getApiBaseUrl(): string {
  const saved = window.localStorage.getItem(STORAGE_KEY)?.trim();
  if (saved) {
    return saved.replace(/\/+$/, '');
  }
  const envUrl = import.meta.env.VITE_API_BASE_URL as string | undefined;
  if (envUrl && envUrl.trim()) {
    return envUrl.trim().replace(/\/+$/, '');
  }
  if (Capacitor.isNativePlatform()) {
    return 'http://10.0.2.2:8000/api/v1';
  }
  return '/api/v1';
}

export function setApiBaseUrl(url: string): void {
  const cleaned = url.trim().replace(/\/+$/, '');
  if (!cleaned) {
    window.localStorage.removeItem(STORAGE_KEY);
  } else {
    window.localStorage.setItem(STORAGE_KEY, cleaned);
  }
}

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const response = await fetch(`${baseUrl}${normalizedPath}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  const data = text ? (JSON.parse(text) as unknown) : null;

  if (!response.ok) {
    const errObj = (data ?? {}) as { code?: string; message?: string };
    throw new ApiError(
      errObj.code ?? 'HTTP_ERROR',
      errObj.message ?? `Ошибка сервера (${response.status})`,
      response.status,
    );
  }

  return data as T;
}
