import { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, RefreshCw, Server, Smartphone, XCircle } from 'lucide-react';
import { getApiBaseUrl, getAppKey, setApiBaseUrl, setAppKey } from '../../shared/api/client';
import { api } from '../../shared/api/endpoints';
import { BottomSheet } from '../../shared/components/BottomSheet';
import {
  useInvalidatePortfolio,
  useSyncPrices,
  useSyncStaking,
} from '../../shared/hooks/usePortfolioQueries';

interface SettingsSheetProps {
  open: boolean;
  onClose: () => void;
}

export function SettingsSheet({ open, onClose }: SettingsSheetProps) {
  const invalidate = useInvalidatePortfolio();
  const syncPrices = useSyncPrices();
  const syncStaking = useSyncStaking();

  const [serverUrl, setServerUrl] = useState('');
  const [appKeyInput, setAppKeyInput] = useState('');
  const [testState, setTestState] = useState<'idle' | 'ok' | 'error'>('idle');
  const [testMsg, setTestMsg] = useState('');

  useEffect(() => {
    if (open) {
      setServerUrl(getApiBaseUrl());
      setAppKeyInput(getAppKey());
      setTestState('idle');
      setTestMsg('');
    }
  }, [open]);

  const handleSaveAndTest = async () => {
    setApiBaseUrl(serverUrl);
    setAppKey(appKeyInput);
    setTestState('idle');
    try {
      const res = await api.health();
      setTestState('ok');
      setTestMsg(`Подключено (${res.status}, валюта ${res.currency})`);
      invalidate();
    } catch (err) {
      setTestState('error');
      setTestMsg(err instanceof Error ? err.message : 'Нет связи с сервером');
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Настройки и синхронизация"
      subtitle="Адрес сервера для Android APK и ручной запуск фоновых задач"
    >
      <div className="space-y-5">
        <div className="rounded-2xl bg-slate-900/90 border border-slate-700/70 p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Server className="h-4 w-4 text-emerald-400" />
            <span>Адрес API сервера (для APK и Web)</span>
          </div>
          <p className="text-xs text-slate-400">
            Для Web оставьте <code className="text-slate-200">/api/v1</code>. Для Android APK
            используется <code className="text-slate-200">https://money.savevid.my/api/v1</code>.
          </p>
          <input
            type="url"
            value={serverUrl}
            onChange={(e) => setServerUrl(e.target.value)}
            placeholder="https://money.savevid.my/api/v1"
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
          />

          <div className="pt-1 space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
              <KeyRound className="h-3.5 w-3.5 text-amber-400" />
              <span>Ключ приложения (только для APK, опционально)</span>
            </label>
            <input
              type="password"
              value={appKeyInput}
              onChange={(e) => setAppKeyInput(e.target.value)}
              placeholder="Встроен в APK при сборке"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleSaveAndTest}
              className="flex-1 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold py-2.5 text-xs transition"
            >
              Сохранить и проверить связь
            </button>
            <button
              type="button"
              onClick={() => {
                setApiBaseUrl('');
                setAppKey('');
                setServerUrl(getApiBaseUrl());
                setAppKeyInput(getAppKey());
                invalidate();
              }}
              className="rounded-xl bg-slate-800 hover:bg-slate-700 px-3 py-2.5 text-xs text-slate-300"
            >
              Сброс
            </button>
          </div>
          {testState !== 'idle' && (
            <div
              className={`flex items-center gap-2 text-xs ${
                testState === 'ok' ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {testState === 'ok' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <XCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{testMsg}</span>
            </div>
          )}
        </div>

        <div className="space-y-2.5">
          <p className="text-xs font-semibold text-slate-300">Фоновые задачи на сервере</p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => syncPrices.mutate()}
              disabled={syncPrices.isPending}
              className="rounded-2xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 p-3 text-left text-xs space-y-1 transition"
            >
              <div className="flex items-center gap-1.5 text-violet-300 font-semibold">
                <RefreshCw className={`h-3.5 w-3.5 ${syncPrices.isPending ? 'animate-spin' : ''}`} />
                Курсы монет
              </div>
              <p className="text-[11px] text-slate-400">Авто каждые 4 часа</p>
            </button>
            <button
              type="button"
              onClick={() => syncStaking.mutate(undefined)}
              disabled={syncStaking.isPending}
              className="rounded-2xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 p-3 text-left text-xs space-y-1 transition"
            >
              <div className="flex items-center gap-1.5 text-sky-300 font-semibold">
                <RefreshCw className={`h-3.5 w-3.5 ${syncStaking.isPending ? 'animate-spin' : ''}`} />
                Стейкинг 24ч
              </div>
              <p className="text-[11px] text-slate-400">Авто каждые сутки</p>
            </button>
          </div>
        </div>

        <div className="rounded-2xl bg-slate-900/60 border border-slate-800 p-3.5 flex items-start gap-2.5 text-xs text-slate-400">
          <Smartphone className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
          <p>
            Валюта проекта: <strong className="text-white">только USD ($)</strong>. Приложение
            адаптировано под мобильный экран и сборку Android APK через Capacitor.
          </p>
        </div>
      </div>
    </BottomSheet>
  );
}
