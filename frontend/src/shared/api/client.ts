import { Capacitor } from '@capacitor/core';

const STORAGE_KEY = 'moneyvault_api_base_url';
const APP_KEY_STORAGE_KEY = 'moneyvault_app_key';
const DEFAULT_NATIVE_API_URL = 'https://money.savevid.my/api/v1';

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
    return DEFAULT_NATIVE_API_URL;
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

export function getAppKey(): string {
  const saved = window.localStorage.getItem(APP_KEY_STORAGE_KEY)?.trim();
  if (saved) {
    return saved;
  }
  const envKey = import.meta.env.VITE_APP_KEY as string | undefined;
  return envKey?.trim() ?? '';
}

export function setAppKey(key: string): void {
  const cleaned = key.trim();
  if (!cleaned) {
    window.localStorage.removeItem(APP_KEY_STORAGE_KEY);
  } else {
    window.localStorage.setItem(APP_KEY_STORAGE_KEY, cleaned);
  }
}

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const appKey = getAppKey();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(appKey ? { 'X-App-Key': appKey } : {}),
    ...((init?.headers as Record<string, string> | undefined) ?? {}),
  };

  const response = await fetch(`${baseUrl}${normalizedPath}`, {
    ...init,
    credentials: 'same-origin',
    headers,
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text) as unknown;
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const errObj = (data ?? {}) as { code?: string; message?: string };
    const fallbackMessage =
      response.status === 401
        ? 'Требуется авторизация (проверьте пароль или ключ приложения)'
        : `Ошибка сервера (${response.status})`;
    throw new ApiError(
      errObj.code ?? 'HTTP_ERROR',
      errObj.message ?? fallbackMessage,
      response.status,
    );
  }

  return data as T;
}
