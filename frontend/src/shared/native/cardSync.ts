import { Capacitor, registerPlugin } from '@capacitor/core';

export interface CardSyncStatus {
  enabled: boolean;
  hasNotificationAccess: boolean;
  queuedCount: number;
  apiBaseUrl: string;
  lastSyncAt: string;
  lastError: string;
  allowAnyAppWithCardLast4: boolean;
}

interface CardSyncPlugin {
  getStatus(): Promise<CardSyncStatus>;
  setConfig(options: {
    enabled?: boolean;
    apiBaseUrl?: string;
    appKey?: string;
    allowAnyAppWithCardLast4?: boolean;
  }): Promise<CardSyncStatus>;
  openNotificationAccessSettings(): Promise<void>;
  openAppInfoSettings(): Promise<void>;
  flushQueue(): Promise<CardSyncStatus>;
}

const CardSync = registerPlugin<CardSyncPlugin>('CardSync');

export function isAndroidNative(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function getCardSyncStatus(): Promise<CardSyncStatus | null> {
  if (!isAndroidNative()) return null;
  try {
    return await CardSync.getStatus();
  } catch {
    return null;
  }
}

export async function updateCardSyncConfig(options: {
  enabled?: boolean;
  apiBaseUrl?: string;
  appKey?: string;
  allowAnyAppWithCardLast4?: boolean;
}): Promise<CardSyncStatus | null> {
  if (!isAndroidNative()) return null;
  try {
    return await CardSync.setConfig(options);
  } catch {
    return null;
  }
}

export async function openAndroidNotificationAccess(): Promise<void> {
  if (!isAndroidNative()) return;
  await CardSync.openNotificationAccessSettings();
}

export async function openAndroidAppInfo(): Promise<void> {
  if (!isAndroidNative()) return;
  await CardSync.openAppInfoSettings();
}

export async function flushCardSyncQueue(): Promise<CardSyncStatus | null> {
  if (!isAndroidNative()) return null;
  try {
    return await CardSync.flushQueue();
  } catch {
    return null;
  }
}
