import { lazy, Suspense, useEffect, useState } from 'react';
import {
  ChartNoAxesCombined,
  Coins,
  History,
  Landmark,
  LayoutGrid,
  Plus,
  RefreshCw,
  Settings,
  WifiOff,
  X,
} from 'lucide-react';
import { AutomationSheet, type AutomationTab } from '../features/automation/AutomationSheet';
import { CryptoPage } from '../features/crypto/CryptoPage';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { DepositsPage } from '../features/deposits/DepositsPage';
import { SettingsSheet } from '../features/settings/SettingsSheet';
import { HistoryPage } from '../features/transactions/HistoryPage';
import { QuickOperationSheet, type QuickOpMode } from '../features/transactions/QuickOperationSheet';
import { getApiBaseUrl, getAppKey } from '../shared/api/client';
import { useAnalytics, useSyncPrices } from '../shared/hooks/usePortfolioQueries';
import { isAndroidNative, updateCardSyncConfig } from '../shared/native/cardSync';
import { formatRelativeSync } from '../shared/utils/format';

const AnalyticsPage = lazy(() =>
  import('../features/analytics/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })),
);

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Обзор', icon: LayoutGrid },
  { id: 'crypto', label: 'Крипта', icon: Coins },
  { id: 'deposits', label: 'Вклады', icon: Landmark },
  { id: 'analytics', label: 'Аналитика', icon: ChartNoAxesCombined },
  { id: 'history', label: 'История', icon: History },
] as const;
type NavTab = (typeof NAV_ITEMS)[number]['id'];

export function App() {
  const [tab, setTab] = useState<NavTab>('dashboard');
  const [quickOp, setQuickOp] = useState<QuickOpMode | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [automationTab, setAutomationTab] = useState<AutomationTab | null>(null);
  const [message, setMessage] = useState('');
  const analytics = useAnalytics(30);
  const sync = useSyncPrices();

  useEffect(() => {
    if (!isAndroidNative()) return;
    void updateCardSyncConfig({
      apiBaseUrl: getApiBaseUrl(),
      appKey: getAppKey(),
    });
  }, []);

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(''), 4500);
    return () => window.clearTimeout(timer);
  }, [message]);

  function navigate(next: NavTab) {
    setTab(next);
    window.scrollTo(0, 0);
  }

  function refresh() {
    setMessage('');
    sync.mutate(undefined, {
      onSuccess: ({ failed_symbols, updated_count }) =>
        setMessage(
          `Обновлено курсов: ${updated_count}` +
            (failed_symbols.length ? `. Не обновились: ${failed_symbols.join(', ')}` : ''),
        ),
      onError: () => setMessage('Не удалось обновить курсы. Попробуйте ещё раз.'),
    });
  }

  return (
    <>
      <header className="topbar">
        <div className="frame toolbar">
          <button className="wordmark" onClick={() => navigate('dashboard')}>
            <img width="38" height="38" src="/vault.svg" alt="" />
            MoneyVault
          </button>
          <nav aria-label="Разделы" className="navigation">
            {NAV_ITEMS.map(({ id, icon: Icon, label }) => (
              <button key={id} onClick={() => navigate(id)} aria-current={tab === id ? 'page' : undefined}>
                <Icon size={18} />
                <span>{label}</span>
              </button>
            ))}
          </nav>
          <div className="toolbar-actions">
            <button
              className="round"
              onClick={refresh}
              disabled={sync.isPending}
              aria-label="Обновить курсы"
              title={`Обновить курсы · ${formatRelativeSync(analytics.data?.summary.last_price_sync_at)}`}
            >
              <RefreshCw size={18} className={sync.isPending ? 'animate-spin' : ''} />
            </button>
            <button
              className="round"
              onClick={() => setSettingsOpen(true)}
              aria-label="Настройки"
              title="Настройки"
            >
              <Settings size={19} />
            </button>
            <button
              className="primary new-operation"
              onClick={() => setQuickOp('expense')}
              aria-label="Новая операция"
            >
              <Plus size={19} strokeWidth={2.3} />
              <span>Операция</span>
            </button>
          </div>
        </div>
      </header>
      <main className="frame workspace">
        {analytics.isError && (
          <div role="alert" className="connection-error">
            <WifiOff size={18} />
            <span>Нет связи с сервером. Данные недоступны или устарели.</span>
            <button onClick={() => setSettingsOpen(true)}>Настроить</button>
          </div>
        )}
        <div key={tab} className="view">
          {tab === 'dashboard' && (
            <DashboardPage
              onOpenQuickOp={setQuickOp}
              onNavigate={navigate}
              onOpenAutomation={setAutomationTab}
            />
          )}
          {tab === 'crypto' && <CryptoPage />}
          {tab === 'deposits' && <DepositsPage />}
          {tab === 'analytics' && (
            <Suspense fallback={<div className="glass-card p-8 rounded-3xl">Загружаем графики…</div>}>
              <AnalyticsPage />
            </Suspense>
          )}
          {tab === 'history' && <HistoryPage />}
        </div>
      </main>
      {message && (
        <div role="status" className="toast">
          {message}
          <button aria-label="Закрыть уведомление" onClick={() => setMessage('')}>
            <X size={17} />
          </button>
        </div>
      )}
      {quickOp && <QuickOperationSheet open initialMode={quickOp} onClose={() => setQuickOp(null)} />}
      <SettingsSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onOpenAutomation={setAutomationTab}
      />
      <AutomationSheet
        open={automationTab !== null}
        initialTab={automationTab ?? 'recurring'}
        onClose={() => setAutomationTab(null)}
      />
    </>
  );
}
