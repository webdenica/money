import { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Coins,
  CreditCard,
  Landmark,
  Pencil,
  Plus,
  Sparkles,
  Wallet,
} from 'lucide-react';
import type { Account } from '../../entities/types';
import { CoinBadge } from '../../shared/components/CoinBadge';
import { CountdownTimer } from '../../shared/components/CountdownTimer';
import {
  useAccounts,
  useAnalytics,
  useHoldings,
  useYieldPositions,
} from '../../shared/hooks/usePortfolioQueries';
import {
  formatCoinQty,
  formatSignedUsd,
  formatUsd,
  num,
} from '../../shared/utils/format';
import type { QuickOpMode } from '../transactions/QuickOperationSheet';
import { AccountModal } from './AccountModal';

interface DashboardPageProps {
  onOpenQuickOp: (mode: QuickOpMode) => void;
  onNavigate: (tab: 'dashboard' | 'crypto' | 'deposits' | 'analytics' | 'history') => void;
}

export function DashboardPage({ onOpenQuickOp, onNavigate }: DashboardPageProps) {
  const { data: analytics } = useAnalytics(30);
  const { data: accounts = [] } = useAccounts();
  const { data: positions = [] } = useYieldPositions(false);
  const { data: holdings = [] } = useHoldings();

  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);

  const summary = analytics?.summary;
  const totalLiveProfit =
    num(summary?.live_deposit_profit_usd) +
    num(summary?.live_staking_profit_usd) +
    num(summary?.crypto_unrealized_pnl_usd);

  const accountIcon = (type: Account['account_type']) => {
    if (type === 'card') return CreditCard;
    if (type === 'usdt_wallet') return Coins;
    return Wallet;
  };

  const accountAccent = (type: Account['account_type']) => {
    if (type === 'card') return 'text-amber-300 bg-amber-500/15 border-amber-500/30';
    if (type === 'usdt_wallet') return 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30';
    return 'text-sky-300 bg-sky-500/15 border-sky-500/30';
  };

  return (
    <div className="space-y-5">
      {/* Hero Net Worth */}
      <section className="hero-gradient rounded-3xl p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-emerald-300/80">
              Общий капитал (USD)
            </p>
            <h1 className="mt-1 text-4xl font-extrabold tracking-tight text-white tabular-nums">
              {formatUsd(summary?.total_usd ?? 0)}
            </h1>
          </div>
          <div className="rounded-2xl bg-slate-900/70 border border-slate-700/60 px-3 py-1.5 text-right">
            <p className="text-[11px] text-slate-400">Пассив / мес</p>
            <p className="text-sm font-bold text-emerald-300 tabular-nums">
              +{formatUsd(summary?.total_passive_monthly_usd ?? 0)}
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => onNavigate('deposits')}
            className="rounded-2xl bg-slate-900/65 border border-slate-700/50 p-2.5 text-left hover:border-emerald-500/40 transition"
          >
            <p className="text-[11px] text-slate-400">Вклады %</p>
            <p className="text-sm font-bold text-white tabular-nums mt-0.5">
              {formatUsd(summary?.deposits_usd ?? 0)}
            </p>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('deposits')}
            className="rounded-2xl bg-slate-900/65 border border-slate-700/50 p-2.5 text-left hover:border-sky-500/40 transition"
          >
            <p className="text-[11px] text-slate-400">Стейкинг</p>
            <p className="text-sm font-bold text-white tabular-nums mt-0.5">
              {formatUsd(summary?.staking_usd ?? 0)}
            </p>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('crypto')}
            className="rounded-2xl bg-slate-900/65 border border-slate-700/50 p-2.5 text-left hover:border-violet-500/40 transition"
          >
            <p className="text-[11px] text-slate-400">Крипта</p>
            <p className="text-sm font-bold text-white tabular-nums mt-0.5">
              {formatUsd(summary?.crypto_spot_usd ?? 0)}
            </p>
          </button>
        </div>

        <div className="mt-3 flex items-center justify-between rounded-2xl bg-slate-950/50 px-3.5 py-2 text-xs">
          <span className="flex items-center gap-1.5 text-slate-300">
            <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            Прибыль (вклады + стейкинг + рост монет)
          </span>
          <span
            className={`font-bold tabular-nums ${
              totalLiveProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatSignedUsd(totalLiveProfit)}
          </span>
        </div>
      </section>

      {/* Quick Actions */}
      <section className="grid grid-cols-4 gap-2">
        {(
          [
            ['income', 'Доход', ArrowDownLeft, 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'],
            ['expense', 'Расход', ArrowUpRight, 'bg-rose-500/15 text-rose-300 border-rose-500/30'],
            ['transfer', 'Перевод', ArrowLeftRight, 'bg-sky-500/15 text-sky-300 border-sky-500/30'],
            ['crypto', 'Крипта', Coins, 'bg-violet-500/15 text-violet-300 border-violet-500/30'],
          ] as const
        ).map(([mode, label, Icon, cls]) => (
          <button
            key={mode}
            type="button"
            onClick={() => onOpenQuickOp(mode)}
            className="glass-card rounded-2xl py-3 px-2 flex flex-col items-center gap-1.5 active:scale-95 transition hover:border-slate-600"
          >
            <div className={`h-9 w-9 rounded-xl border flex items-center justify-center ${cls}`}>
              <Icon className="h-4 w-4" />
            </div>
            <span className="text-xs font-medium text-slate-200">{label}</span>
          </button>
        ))}
      </section>

      {/* Accounts: Main Wallet, Card, Free USDT */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-200">Счета, карта и свободные USDT</h2>
          <button
            type="button"
            onClick={() => {
              setEditingAccount(null);
              setAccountModalOpen(true);
            }}
            className="inline-flex items-center gap-1 rounded-xl bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-medium text-emerald-300 transition"
          >
            <Plus className="h-3.5 w-3.5" />
            Добавить
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {accounts.map((acc) => {
            const Icon = accountIcon(acc.account_type);
            return (
              <div
                key={acc.id}
                className="glass-card rounded-2xl p-4 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`h-11 w-11 shrink-0 rounded-2xl border flex items-center justify-center ${accountAccent(
                      acc.account_type,
                    )}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-semibold text-white truncate">{acc.name}</p>
                      {acc.is_default_main && (
                        <span className="rounded-md bg-sky-500/20 px-1.5 py-0.5 text-[10px] text-sky-300">
                          Основной
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 truncate">{acc.location}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-right">
                    <p className="text-base font-bold text-white tabular-nums">
                      {formatUsd(acc.balance)}
                    </p>
                    <p className="text-[11px] text-slate-400">{acc.currency}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingAccount(acc);
                      setAccountModalOpen(true);
                    }}
                    aria-label="Изменить счёт"
                    className="rounded-xl p-2 text-slate-400 hover:bg-slate-800 hover:text-white transition"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Active Deposits & Staking Preview */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-1.5">
            <Landmark className="h-4 w-4 text-emerald-400" />
            Вклады и стейкинг ({positions.length})
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('deposits')}
            className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
          >
            Все вклады →
          </button>
        </div>

        {positions.length === 0 ? (
          <button
            type="button"
            onClick={() => onNavigate('deposits')}
            className="w-full glass-card rounded-2xl p-4 text-left hover:border-emerald-500/40 transition"
          >
            <p className="text-sm font-medium text-white">Добавьте USDT, ETH, SOL под % или стейкинг GRAM</p>
            <p className="text-xs text-slate-400 mt-1">
              Таймер окончания срока, расчёт прибыли, продление в 1 клик и автоначисление каждые 24 часа.
            </p>
          </button>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {positions.slice(0, 4).map((pos) => (
              <div
                key={pos.id}
                onClick={() => onNavigate('deposits')}
                className="glass-card rounded-2xl p-4 space-y-2.5 cursor-pointer hover:border-slate-600 transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CoinBadge symbol={pos.coin_symbol} color={pos.coin_color} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{pos.name}</p>
                      <p className="text-xs text-slate-400 truncate">
                        {pos.location} · {num(pos.apy_percent).toFixed(2)}% годовых
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-white tabular-nums">
                      {formatUsd(pos.principal_usd)}
                    </p>
                    <p className="text-[11px] text-emerald-400 tabular-nums">
                      +{formatUsd(pos.position_type === 'staking' ? pos.daily_reward_usd : pos.expected_term_profit_usd)}
                      {pos.position_type === 'staking' ? '/сут' : ' за срок'}
                    </p>
                  </div>
                </div>
                {pos.end_date && (
                  <CountdownTimer targetIso={pos.end_date} prefix="Осталось:" compact />
                )}
                {pos.position_type === 'staking' && pos.next_accrual_at && (
                  <CountdownTimer
                    targetIso={pos.next_accrual_at}
                    prefix="Начисление через:"
                    expiredLabel="Готово к начислению 24ч"
                    compact
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Top Spot Crypto Holdings */}
      {holdings.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-200">Криптомонеты ({holdings.length})</h2>
            <button
              type="button"
              onClick={() => onNavigate('crypto')}
              className="text-xs font-medium text-violet-400 hover:text-violet-300"
            >
              Портфель →
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {holdings.slice(0, 6).map((h) => (
              <div
                key={h.id}
                onClick={() => onNavigate('crypto')}
                className="glass-card rounded-2xl p-3.5 flex items-center justify-between gap-2 cursor-pointer hover:border-slate-600 transition"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <CoinBadge symbol={h.coin_symbol} color={h.coin_color} size="sm" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{h.coin_symbol}</p>
                    <p className="text-xs text-slate-400 truncate">
                      {formatCoinQty(h.quantity)} · {h.location}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold text-white tabular-nums">{formatUsd(h.value_usd)}</p>
                  <p
                    className={`text-xs tabular-nums ${
                      num(h.pnl_usd) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {formatSignedUsd(h.pnl_usd)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <AccountModal
        open={accountModalOpen}
        editing={editingAccount}
        onClose={() => setAccountModalOpen(false)}
      />
    </div>
  );
}
