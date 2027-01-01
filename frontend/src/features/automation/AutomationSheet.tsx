import { useCallback, useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  BellRing,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import type { NotificationIngestResult, RecurringExpense } from '../../entities/types';
import { getApiBaseUrl, getAppKey } from '../../shared/api/client';
import { api } from '../../shared/api/endpoints';
import { BottomSheet } from '../../shared/components/BottomSheet';
import {
  useAccounts,
  useInvalidatePortfolio,
  useNotificationEvents,
  useRecurringExpenses,
} from '../../shared/hooks/usePortfolioQueries';
import {
  type CardSyncStatus,
  flushCardSyncQueue,
  getCardSyncStatus,
  isAndroidNative,
  openAndroidAppInfo,
  openAndroidNotificationAccess,
  updateCardSyncConfig,
} from '../../shared/native/cardSync';
import { formatUsd } from '../../shared/utils/format';
import { RecurringModal } from './RecurringModal';

export type AutomationTab = 'recurring' | 'cards';

interface AutomationSheetProps {
  open: boolean;
  initialTab?: AutomationTab;
  onClose: () => void;
}

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  recorded: { label: 'Записано', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  duplicate: { label: 'Дубль', cls: 'bg-slate-700/60 text-slate-300 border-slate-600' },
  unmatched_card: { label: 'Нет карты', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  ignored: { label: 'Пропущено', cls: 'bg-slate-800 text-slate-400 border-slate-700' },
  parse_error: { label: 'Ошибка', cls: 'bg-rose-500/15 text-rose-300 border-rose-500/30' },
  preview: { label: 'Распознано', cls: 'bg-violet-500/20 text-violet-300 border-violet-400/40' },
};

function formatDateRu(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

export function AutomationSheet({ open, initialTab = 'recurring', onClose }: AutomationSheetProps) {
  const invalidate = useInvalidatePortfolio();
  const [tab, setTab] = useState<AutomationTab>(initialTab);
  const [editingRecurring, setEditingRecurring] = useState<RecurringExpense | 'new' | null>(null);

  const recurring = useRecurringExpenses();
  const accounts = useAccounts();
  const events = useNotificationEvents(open && tab === 'cards');

  const [nativeStatus, setNativeStatus] = useState<CardSyncStatus | null>(null);
  const androidNative = isAndroidNative();

  const [testTitle, setTestTitle] = useState('BOLT');
  const [testBody, setTestBody] = useState('9,90 GEL с карты Redotpay FIFA 2026 Argentina ••5697');
  const [testResult, setTestResult] = useState<NotificationIngestResult | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setFeedback(null);
      setTestResult(null);
    }
  }, [open, initialTab]);

  const refreshNativeStatus = useCallback(async () => {
    if (!androidNative) return;
    const status = await getCardSyncStatus();
    setNativeStatus(status);
  }, [androidNative]);

  useEffect(() => {
    if (!open || !androidNative) return;
    void refreshNativeStatus();
    const onFocus = () => void refreshNativeStatus();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [open, androidNative, refreshNativeStatus]);

  const toggleActiveMutation = useMutation({
    mutationFn: (item: RecurringExpense) =>
      api.updateRecurringExpense(item.id, { is_active: !item.is_active }),
    onSuccess: invalidate,
  });

  const chargeNowMutation = useMutation({
    mutationFn: (id: number) => api.chargeRecurringNow(id),
    onSuccess: (updated) => {
      invalidate();
      setFeedback(`Списано «${updated.name}» (${formatUsd(updated.estimated_usd)}). Следующая дата: ${formatDateRu(updated.next_charge_date)}`);
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const processDueMutation = useMutation({
    mutationFn: api.processDueRecurring,
    onSuccess: (res) => {
      invalidate();
      setFeedback(
        res.processed_count > 0
          ? `Списано по расписанию: ${res.processed_count} на ${formatUsd(res.total_charged_usd)}`
          : 'На сегодня просроченных автоплатежей нет',
      );
    },
  });

  const previewMutation = useMutation({
    mutationFn: () =>
      api.previewCardNotification({
        source_package: 'com.google.android.apps.walletnfcrel',
        title: testTitle,
        body: testBody,
      }),
    onSuccess: (res) => setTestResult(res),
    onError: (err: Error) => setFeedback(err.message),
  });

  const ingestMutation = useMutation({
    mutationFn: () =>
      api.ingestCardNotification({
        source_package: 'com.google.android.apps.walletnfcrel',
        title: testTitle,
        body: testBody,
      }),
    onSuccess: (res) => {
      setTestResult(res);
      invalidate();
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const handleToggleNative = async (nextEnabled: boolean) => {
    const updated = await updateCardSyncConfig({
      enabled: nextEnabled,
      apiBaseUrl: getApiBaseUrl(),
      appKey: getAppKey(),
    });
    if (updated) setNativeStatus(updated);
  };

  const handleToggleAnyApp = async (nextAllow: boolean) => {
    const updated = await updateCardSyncConfig({
      allowAnyAppWithCardLast4: nextAllow,
      apiBaseUrl: getApiBaseUrl(),
      appKey: getAppKey(),
    });
    if (updated) setNativeStatus(updated);
  };

  const handleFlushQueue = async () => {
    const updated = await flushCardSyncQueue();
    if (updated) {
      setNativeStatus(updated);
      invalidate();
    }
  };

  const linkedCards = (accounts.data ?? []).filter((a) => a.account_type === 'card');

  return (
    <>
      <BottomSheet
        open={open}
        onClose={onClose}
        title="Автоплатежи и карты"
        subtitle="Ежемесячные траты/подписки и автоучёт пушей Google Кошелька / RedotPay"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setTab('recurring')}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold border transition ${
                tab === 'recurring'
                  ? 'bg-violet-500/20 text-violet-300 border-violet-400/50'
                  : 'bg-slate-800/70 text-slate-400 border-slate-700/50'
              }`}
            >
              <CalendarClock className="h-4 w-4" />
              Подписки и траты
            </button>
            <button
              type="button"
              onClick={() => setTab('cards')}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold border transition ${
                tab === 'cards'
                  ? 'bg-violet-500/20 text-violet-300 border-violet-400/50'
                  : 'bg-slate-800/70 text-slate-400 border-slate-700/50'
              }`}
            >
              <BellRing className="h-4 w-4" />
              Автоучёт карт
            </button>
          </div>

          {feedback && (
            <div className="rounded-xl bg-violet-500/15 border border-violet-400/30 px-3.5 py-2.5 text-xs text-violet-200">
              {feedback}
            </div>
          )}

          {tab === 'recurring' && (
            <div className="space-y-3.5">
              <div className="rounded-2xl bg-slate-900/90 border border-slate-700/70 p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-400">Обязательные траты в месяц</p>
                  <p className="text-2xl font-bold text-white tabular-nums mt-0.5">
                    {formatUsd(recurring.data?.total_monthly_usd ?? '0')}
                    <span className="text-xs font-medium text-slate-400 ml-1">/ мес</span>
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Активных: {recurring.data?.active_count ?? 0} · проверка каждый час
                  </p>
                </div>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingRecurring('new')}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-3.5 py-2 text-xs transition"
                  >
                    <Plus className="h-4 w-4" />
                    Добавить
                  </button>
                  <button
                    type="button"
                    onClick={() => processDueMutation.mutate()}
                    disabled={processDueMutation.isPending}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 text-[11px] transition"
                  >
                    <RefreshCw className={`h-3 w-3 ${processDueMutation.isPending ? 'animate-spin' : ''}`} />
                    Списать по дате
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {recurring.data?.items.map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-2xl border p-3.5 space-y-2.5 transition ${
                      item.is_active
                        ? 'bg-slate-900/75 border-slate-700/70'
                        : 'bg-slate-900/40 border-slate-800 opacity-65'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingRecurring(item)}
                        className="text-left min-w-0 flex-1"
                      >
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm text-white truncate">{item.name}</span>
                          <span className="rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                            {item.category}
                          </span>
                          {!item.is_active && (
                            <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-300">
                              Пауза
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 mt-1">
                          {item.account_name}
                          {item.card_last4 ? ` ••${item.card_last4}` : ''} · {item.billing_day}-го числа · след.:{' '}
                          <span className="text-slate-200">{formatDateRu(item.next_charge_date)}</span>
                        </p>
                      </button>
                      <div className="text-right shrink-0">
                        <p className="font-bold text-sm text-rose-300 tabular-nums">
                          -{formatUsd(item.estimated_usd)}
                        </p>
                        {item.currency !== 'USD' && (
                          <p className="text-[11px] text-slate-400 tabular-nums">
                            {Number(item.amount).toLocaleString('ru-RU')} {item.currency}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => chargeNowMutation.mutate(item.id)}
                        disabled={chargeNowMutation.isPending}
                        className="rounded-xl bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-[11px] font-medium text-slate-200 transition"
                      >
                        Списать сейчас
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleActiveMutation.mutate(item)}
                        className="flex items-center gap-1 rounded-xl bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-[11px] text-slate-300 transition"
                      >
                        {item.is_active ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                        {item.is_active ? 'Пауза' : 'Включить'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingRecurring(item)}
                        className="ml-auto text-[11px] text-violet-300 hover:text-white px-2 py-1"
                      >
                        Изменить
                      </button>
                    </div>
                  </div>
                ))}

                {recurring.data?.items.length === 0 && (
                  <div className="rounded-2xl border border-dashed border-slate-700 p-6 text-center space-y-2">
                    <p className="text-sm font-medium text-slate-200">Пока нет подписок и регулярных трат</p>
                    <p className="text-xs text-slate-400">
                      Добавьте аренду квартиры, Netflix, ChatGPT или интернет — они будут списываться
                      автоматически в выбранный день с нужного счёта или карты.
                    </p>
                    <button
                      type="button"
                      onClick={() => setEditingRecurring('new')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 text-slate-950 font-semibold px-4 py-2 text-xs mt-1"
                    >
                      <Plus className="h-4 w-4" />
                      Добавить первую трату
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'cards' && (
            <div className="space-y-4">
              {/* Android native listener panel */}
              <div className="rounded-2xl bg-slate-900/90 border border-slate-700/70 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Smartphone className="h-4 w-4 text-violet-300" />
                    <span>Перехват уведомлений на Android</span>
                  </div>
                  {androidNative && nativeStatus && (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium border ${
                        nativeStatus.hasNotificationAccess
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                      }`}
                    >
                      {nativeStatus.hasNotificationAccess ? 'Доступ выдан' : 'Нужен доступ'}
                    </span>
                  )}
                </div>

                {androidNative ? (
                  <>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void openAndroidNotificationAccess()}
                        className="flex-1 rounded-xl bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/40 px-3 py-2 text-xs font-semibold text-violet-200 transition"
                      >
                        1. Доступ к уведомлениям
                      </button>
                      <button
                        type="button"
                        onClick={() => void openAndroidAppInfo()}
                        className="rounded-xl bg-slate-800 hover:bg-slate-700 px-3 py-2 text-xs text-slate-300 transition"
                      >
                        О приложении (Android 13+)
                      </button>
                    </div>

                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Если Android 13+ не даёт включить доступ к уведомлениям: нажмите «О приложении» →
                      три точки сверху → <b>Разрешить ограниченные настройки</b>, затем вернитесь в шаг 1.
                    </p>

                    <label className="flex items-center justify-between gap-3 rounded-xl bg-slate-950/80 border border-slate-800 px-3.5 py-2.5 cursor-pointer">
                      <span className="text-xs font-medium text-white">
                        Автоматически записывать траты из уведомлений
                      </span>
                      <input
                        type="checkbox"
                        checked={nativeStatus?.enabled ?? false}
                        onChange={(e) => void handleToggleNative(e.target.checked)}
                        className="h-4 w-4 rounded accent-emerald-500"
                      />
                    </label>

                    <label className="flex items-center justify-between gap-3 rounded-xl bg-slate-950/60 border border-slate-800/80 px-3.5 py-2 cursor-pointer">
                      <span className="text-[11px] text-slate-300">
                        Ловить Google Кошелёк, RedotPay и любые пуши с <code className="text-slate-200">••XXXX</code>
                      </span>
                      <input
                        type="checkbox"
                        checked={nativeStatus?.allowAnyAppWithCardLast4 ?? true}
                        onChange={(e) => void handleToggleAnyApp(e.target.checked)}
                        className="h-4 w-4 rounded accent-emerald-500"
                      />
                    </label>

                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>
                        В офлайн-очереди: <b className="text-white">{nativeStatus?.queuedCount ?? 0}</b>
                        {nativeStatus?.lastError ? ` · Ошибка: ${nativeStatus.lastError}` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleFlushQueue()}
                        className="text-violet-300 hover:text-white font-medium"
                      >
                        Дослать очередь
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Перехват пушей Google Кошелька и RedotPay работает внутри установленного{' '}
                    <strong className="text-slate-200">Android APK</strong>. Здесь, в Web-версии, можно
                    привязать 4 цифры карты, протестировать парсер и посмотреть журнал пойманных списаний.
                  </p>
                )}
              </div>

              {/* Linked cards overview */}
              <div className="rounded-2xl bg-slate-900/70 border border-slate-700/60 p-3.5 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                  <CreditCard className="h-4 w-4 text-sky-400" />
                  <span>Привязанные карты (последние 4 цифры)</span>
                </div>
                {linkedCards.length > 0 ? (
                  <div className="space-y-1.5">
                    {linkedCards.map((card) => (
                      <div
                        key={card.id}
                        className="flex items-center justify-between text-xs rounded-xl bg-slate-950/70 px-3 py-2"
                      >
                        <span className="text-white font-medium">
                          {card.name}{' '}
                          {card.card_last4 ? (
                            <span className="text-emerald-300 font-mono ml-1">••{card.card_last4}</span>
                          ) : (
                            <span className="text-amber-300 ml-1">(цифры не заданы)</span>
                          )}
                        </span>
                        <span className="text-slate-400 tabular-nums">
                          FX +{Number(card.fx_fee_percent || 0)}%
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">
                    Создайте счёт с типом «Карта» на Обзоре и укажите последние 4 цифры (например, 5697).
                  </p>
                )}
              </div>

              {/* Parser tester */}
              <div className="rounded-2xl bg-slate-900/70 border border-slate-700/60 p-3.5 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <Sparkles className="h-3.5 w-3.5 text-violet-300" />
                  <span>Проверка распознавания уведомления</span>
                </div>
                <input
                  type="text"
                  value={testTitle}
                  onChange={(e) => setTestTitle(e.target.value)}
                  placeholder="Заголовок (например, BOLT)"
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                />
                <input
                  type="text"
                  value={testBody}
                  onChange={(e) => setTestBody(e.target.value)}
                  placeholder="Текст (например, 9,90 GEL с карты Redotpay ••5697)"
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => previewMutation.mutate()}
                    disabled={previewMutation.isPending}
                    className="flex-1 rounded-xl bg-slate-800 hover:bg-slate-700 py-2 text-xs font-medium text-slate-200 transition"
                  >
                    Проверить без списания
                  </button>
                  <button
                    type="button"
                    onClick={() => ingestMutation.mutate()}
                    disabled={ingestMutation.isPending}
                    className="flex items-center justify-center gap-1 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-3.5 py-2 text-xs transition"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Записать
                  </button>
                </div>

                {testResult && (
                  <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">
                        {testResult.merchant ?? 'Не распознано'}
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-medium ${
                          (STATUS_BADGE[testResult.status] ?? STATUS_BADGE.ignored).cls
                        }`}
                      >
                        {(STATUS_BADGE[testResult.status] ?? { label: testResult.status }).label}
                      </span>
                    </div>
                    {testResult.amount_usd && (
                      <p className="text-slate-300 tabular-nums">
                        {testResult.original_amount} {testResult.original_currency} →{' '}
                        <b className="text-emerald-300">{formatUsd(testResult.amount_usd)}</b>
                        {testResult.fx_rate_to_usd && testResult.original_currency !== 'USD'
                          ? ` (курс ${testResult.fx_rate_to_usd})`
                          : ''}
                      </p>
                    )}
                    {testResult.account_name && (
                      <p className="text-slate-400">
                        Карта: <span className="text-slate-200">{testResult.account_name}</span>
                        {testResult.card_last4 ? ` ••${testResult.card_last4}` : ''} · Категория:{' '}
                        {testResult.category}
                      </p>
                    )}
                    {testResult.reason && (
                      <p className="text-amber-300 flex items-center gap-1">
                        <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                        {testResult.reason}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Recent notification log */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-slate-300">Журнал пойманных уведомлений</p>
                  <button
                    type="button"
                    onClick={() => void events.refetch()}
                    className="text-[11px] text-violet-300 hover:text-white"
                  >
                    Обновить
                  </button>
                </div>
                {events.data && events.data.length > 0 ? (
                  <div className="space-y-2">
                    {events.data.slice(0, 15).map((ev) => {
                      const badge = STATUS_BADGE[ev.status] ?? {
                        label: ev.status,
                        cls: 'bg-slate-800 text-slate-300 border-slate-700',
                      };
                      return (
                        <div
                          key={ev.id}
                          className="rounded-xl bg-slate-900/70 border border-slate-800 p-3 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-white truncate">
                              {ev.merchant || ev.title || 'Уведомление'}
                            </span>
                            <span className={`rounded-md border px-1.5 py-0.5 text-[10px] shrink-0 ${badge.cls}`}>
                              {badge.label}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 break-words">{ev.body}</p>
                          <div className="flex items-center justify-between text-[11px] text-slate-400 pt-0.5">
                            <span>
                              {ev.account_name ? `${ev.account_name} ` : ''}
                              {ev.card_last4 ? `••${ev.card_last4}` : ''}
                              {ev.status_reason ? ` · ${ev.status_reason}` : ''}
                            </span>
                            {ev.amount_usd && (
                              <span className="font-semibold text-slate-200 tabular-nums flex items-center gap-1">
                                <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                                {formatUsd(ev.amount_usd)}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 text-center py-3">
                    Уведомлений пока не поступало
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </BottomSheet>

      <RecurringModal
        open={editingRecurring !== null}
        editing={editingRecurring === 'new' ? null : editingRecurring}
        onClose={() => setEditingRecurring(null)}
      />
    </>
  );
}
