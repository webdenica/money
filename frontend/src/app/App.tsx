import { lazy, Suspense, useState } from 'react';
import {
  BarChart3,
  Coins,
  History,
  Home,
  Landmark,
  Plus,
  RefreshCw,
  Settings,
  WifiOff,
} from 'lucide-react';
const AnalyticsPage = lazy(() =>
  import('../features/analytics/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })),
);
import { CryptoPage } from '../features/crypto/CryptoPage';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { DepositsPage } from '../features/deposits/DepositsPage';
import { SettingsSheet } from '../features/settings/SettingsSheet';
import { HistoryPage } from '../features/transactions/HistoryPage';
import {
  QuickOperationSheet,
  type QuickOpMode,
} from '../features/transactions/QuickOperationSheet';
import { useAnalytics, useSyncPrices } from '../shared/hooks/usePortfolioQueries';

type NavTab = 'dashboard' | 'crypto' | 'deposits' | 'analytics' | 'history';

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof Home }[] = [
  { id: 'dashboard', label: 'Главная', icon: Home },
  { id: 'crypto', label: 'Крипта', icon: Coins },
  { id: 'deposits', label: 'Вклады', icon: Landmark },
  { id: 'analytics', label: 'Графики', icon: BarChart3 },
  { id: 'history', label: 'История', icon: History },
];

export function App() {
  const [tab, setTab] = useState<NavTab>('dashboard');
  const [quickOpOpen, setQuickOpOpen] = useState(false);
  const [quickOpMode, setQuickOpMode] = useState<QuickOpMode>('expense');
  const [settingsOpen, setSettingsOpen] = useState(false);

  const analyticsQuery = useAnalytics(30);
  const syncPrices = useSyncPrices();

  const openQuickOp = (mode: QuickOpMode) => {
    setQuickOpMode(mode);
    setQuickOpOpen(true);
  };

  return (
    <div className="min-h-screen bg-[#0B0F19] text-slate-100 flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-slate-800/80 bg-[#0D1322] p-5">
        <div className="flex items-center gap-3 mb-8">
          <div className="h-10 w-10 rounded-2xl bg-gradient-to-br from-emerald-400 to-sky-500 flex items-center justify-center font-black text-slate-950 text-lg shadow-lg">
            $
          </div>
          <div>
            <p className="font-bold text-white leading-tight">MoneyVault</p>
            <p className="text-[11px] text-slate-400">USD · Крипта · Вклады</p>
          </div>
        </div>

        <nav className="space-y-1.5 flex-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-3 rounded-2xl px-3.5 py-3 text-sm font-medium transition ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-white border border-transparent'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-2 pt-4 border-t border-slate-800">
          <button
            type="button"
            onClick={() => openQuickOp('expense')}
            className="w-full flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold py-3 text-sm transition"
          >
            <Plus className="h-4 w-4" />
            Новая операция
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="w-full flex items-center justify-center gap-2 rounded-2xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 py-2.5 text-xs font-medium transition"
          >
            <Settings className="h-3.5 w-3.5" />
            Сервер и настройки
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen">
        {/* Sticky Mobile / Top Header */}
        <header className="sticky top-0 z-30 pt-safe bg-[#0B0F19]/85 backdrop-blur-md border-b border-slate-800/70">
          <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 lg:hidden">
              <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-emerald-400 to-sky-500 flex items-center justify-center font-black text-slate-950 text-sm">
                $
              </div>
              <span className="font-bold text-white text-base">MoneyVault</span>
            </div>

            <div className="hidden lg:block text-sm font-semibold text-slate-300">
              {NAV_ITEMS.find((i) => i.id === tab)?.label}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => syncPrices.mutate()}
                disabled={syncPrices.isPending}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700/70 px-3 py-1.5 text-xs text-slate-200 transition"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 text-emerald-400 ${syncPrices.isPending ? 'animate-spin' : ''}`}
                />
                <span className="hidden sm:inline">Обновить курсы</span>
              </button>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                aria-label="Настройки"
                className="rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700/70 p-2 text-slate-300 transition"
              >
                <Settings className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Connection Error Banner */}
        {analyticsQuery.isError && (
          <div className="max-w-5xl w-full mx-auto px-4 pt-3">
            <div className="rounded-2xl bg-rose-500/15 border border-rose-500/40 p-3 flex items-center justify-between gap-3 text-xs text-rose-200">
              <div className="flex items-center gap-2">
                <WifiOff className="h-4 w-4 shrink-0" />
                <span>Нет подключения к серверу API. Проверьте, запущен ли бэкенд или адрес в настройках.</span>
              </div>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="shrink-0 rounded-xl bg-rose-500/25 px-3 py-1.5 font-semibold text-white"
              >
                Настроить
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-4 pb-safe lg:pb-8">
          {tab === 'dashboard' && (
            <DashboardPage onOpenQuickOp={openQuickOp} onNavigate={setTab} />
          )}
          {tab === 'crypto' && <CryptoPage />}
          {tab === 'deposits' && <DepositsPage />}
          {tab === 'analytics' && (
            <Suspense
              fallback={
                <div className="glass-card rounded-3xl p-8 text-center text-xs text-slate-400">
                  Загружаем графики...
                </div>
              }
            >
              <AnalyticsPage />
            </Suspense>
          )}
          {tab === 'history' && <HistoryPage />}
        </main>
      </div>

      {/* Floating Quick Action Button (Mobile) */}
      <button
        type="button"
        onClick={() => openQuickOp('expense')}
        aria-label="Добавить операцию"
        className="lg:hidden fixed right-4 bottom-20 z-40 h-14 w-14 rounded-2xl bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 shadow-lg shadow-emerald-500/30 flex items-center justify-center transition"
      >
        <Plus className="h-7 w-7 stroke-[2.5]" />
      </button>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0D1322]/95 backdrop-blur-lg border-t border-slate-800/80"
        style={{ paddingBottom: 'var(--safe-bottom)' }}
      >
        <div className="grid grid-cols-5 h-16 max-w-lg mx-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 transition ${
                  active ? 'text-emerald-400' : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="text-[10px] font-medium">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <QuickOperationSheet
        open={quickOpOpen}
        initialMode={quickOpMode}
        onClose={() => setQuickOpOpen(false)}
      />
      <SettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
