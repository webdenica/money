import { useState } from 'react';
import {
  ArrowDownToLine,
  Calendar,
  ChevronDown,
  ChevronUp,
  History,
  Pencil,
  Plus,
  RefreshCw,
  Repeat,
} from 'lucide-react';
import type { YieldPosition } from '../../entities/types';
import { AssetBanner } from '../../shared/components/AssetBanner';
import { CoinBadge } from '../../shared/components/CoinBadge';
import { CountdownTimer } from '../../shared/components/CountdownTimer';
import {
  useAccounts,
  useCoins,
  useSyncStaking,
  useYieldPositions,
} from '../../shared/hooks/usePortfolioQueries';
import { formatCoinQty, formatDateShort, formatUsd, num } from '../../shared/utils/format';
import { DepositActionsModal } from './DepositActionsModal';
import { DepositFormModal, type DepositPreset } from './DepositFormModal';

export function DepositsPage() {
  const [showClosed, setShowClosed] = useState(false);
  const { data: positions = [] } = useYieldPositions(showClosed);
  const { data: coins = [] } = useCoins();
  const { data: accounts = [] } = useAccounts();
  const syncStaking = useSyncStaking();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<YieldPosition | null>(null);
  const [preset, setPreset] = useState<DepositPreset>('usdt_deposit');
  const [actionMode, setActionMode] = useState<'extend' | 'withdraw' | null>(null);
  const [actionPos, setActionPos] = useState<YieldPosition | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const deposits = positions.filter((p) => p.position_type === 'deposit');
  const stakings = positions.filter((p) => p.position_type === 'staking');

  const totalDepositsUsd = deposits
    .filter((p) => p.status === 'active')
    .reduce((acc, p) => acc + num(p.principal_usd) + num(p.live_accrued_usd), 0);
  const totalStakingUsd = stakings
    .filter((p) => p.status === 'active')
    .reduce((acc, p) => acc + num(p.principal_usd) + num(p.live_accrued_usd), 0);
  const totalMonthlyPassive = positions
    .filter((p) => p.status === 'active')
    .reduce((acc, p) => acc + num(p.monthly_reward_usd), 0);

  const openPreset = (p: DepositPreset) => {
    setEditing(null);
    setPreset(p);
    setFormOpen(true);
  };

  return (
    <div className="space-y-5">
      <AssetBanner
        variant="deposit"
        amount={totalDepositsUsd + totalStakingUsd}
        detail={
          <>
            Пассивный доход <b className="gain">{formatUsd(totalMonthlyPassive)} / мес</b>
          </>
        }
      >
        <button type="button" onClick={() => openPreset('usdt_deposit')}>
          <Plus className="h-3.5 w-3.5" />
          Вклад USDT
        </button>
        <button type="button" onClick={() => openPreset('crypto_deposit')}>
          <Plus className="h-3.5 w-3.5" />
          ETH / SOL
        </button>
        <button type="button" onClick={() => openPreset('gram_staking')}>
          <Plus className="h-3.5 w-3.5" />
          Стейкинг GRAM
        </button>
      </AssetBanner>

      {/* Deposits Section (Monthly Accrual) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-200">
            Вклады <span className="text-slate-400">{deposits.length}</span>
          </h2>
          <label className="flex items-center gap-1.5 text-xs text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              checked={showClosed}
              onChange={(e) => setShowClosed(e.target.checked)}
              className="accent-emerald-500"
            />
            Закрытые
          </label>
        </div>

        {deposits.length === 0 ? (
          <div className="glass-card rounded-2xl p-5 text-center text-xs text-slate-400">
            Выберите USDT или ETH / SOL выше, чтобы добавить первый вклад.
          </div>
        ) : (
          <div className="yield-grid">
            {deposits.map((pos) => {
              const isExpanded = expandedId === pos.id;
              return (
                <div
                  key={pos.id}
                  className={`glass-card rounded-3xl p-4 space-y-3.5 ${
                    pos.status === 'closed' ? 'opacity-60' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <CoinBadge symbol={pos.coin_symbol} color={pos.coin_color} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-bold text-white truncate">{pos.name}</h3>
                          {pos.status === 'closed' && (
                            <span className="rounded-md bg-slate-700 px-1.5 py-0.5 text-[10px] text-slate-300">
                              Закрыт
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 truncate">
                          {pos.location} · {formatCoinQty(pos.principal)} {pos.coin_symbol}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setEditing(pos);
                        setFormOpen(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 px-2.5 py-1.5 text-xs font-bold text-emerald-300 tabular-nums transition"
                    >
                      <Pencil className="h-3 w-3" />
                      {num(pos.apy_percent).toFixed(2)}%
                    </button>
                  </div>

                  {/* Balance + Expected Payout */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-2xl bg-slate-900/80 p-3">
                      <p className="text-[11px] text-slate-400">Тело вклада</p>
                      <p className="text-lg font-extrabold text-white tabular-nums mt-0.5">
                        {formatUsd(pos.principal_usd)}
                      </p>
                      <p className="text-[11px] text-emerald-400 tabular-nums">
                        Накоплено: +{formatUsd(pos.live_accrued_usd)}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/25 p-3">
                      <p className="text-[11px] text-emerald-300/90">К концу срока</p>
                      <p className="text-lg font-extrabold text-emerald-300 tabular-nums mt-0.5">
                        {formatUsd(pos.expected_total_payout_usd)}
                      </p>
                      <p className="text-[11px] text-emerald-400 tabular-nums">
                        Прибыль: +{formatUsd(pos.expected_term_profit_usd)}
                      </p>
                    </div>
                  </div>

                  {/* Calendar Dates & Live Countdown */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" />
                      {formatDateShort(pos.start_date)} → {formatDateShort(pos.end_date)}
                    </span>
                    {pos.status === 'active' && pos.end_date && (
                      <CountdownTimer targetIso={pos.end_date} prefix="До конца:" />
                    )}
                  </div>

                  {/* Action Buttons: Продлить & Забрать */}
                  {pos.status === 'active' && (
                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setActionPos(pos);
                          setActionMode('extend');
                        }}
                        className="flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold py-2.5 text-xs transition active:scale-[0.98]"
                      >
                        <Repeat className="h-3.5 w-3.5" />
                        Продлить
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActionPos(pos);
                          setActionMode('withdraw');
                        }}
                        className="flex items-center justify-center gap-1.5 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-600/60 text-slate-100 font-semibold py-2.5 text-xs transition active:scale-[0.98]"
                      >
                        <ArrowDownToLine className="h-3.5 w-3.5" />
                        Забрать
                      </button>
                    </div>
                  )}

                  {/* Expandable Rate & Payout History */}
                  {(pos.rate_history.length > 0 || pos.accrual_logs.length > 0) && (
                    <div className="pt-1 border-t border-slate-800">
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : pos.id)}
                        className="w-full flex items-center justify-between text-xs text-slate-400 hover:text-slate-200 py-1"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <History className="h-3.5 w-3.5" />
                          История ставок и выплат (всего получено {formatUsd(pos.total_earned_usd)})
                        </span>
                        {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                      </button>
                      {isExpanded && (
                        <div className="mt-2 space-y-1.5 text-xs">
                          {pos.rate_history.map((rh) => (
                            <div
                              key={rh.id}
                              className="flex justify-between rounded-xl bg-slate-900/70 px-3 py-1.5 text-slate-300"
                            >
                              <span>
                                Ставка: {num(rh.old_apy_percent).toFixed(2)}% →{' '}
                                <strong className="text-emerald-300">
                                  {num(rh.new_apy_percent).toFixed(2)}%
                                </strong>
                              </span>
                              <span className="text-slate-500">{formatDateShort(rh.changed_at)}</span>
                            </div>
                          ))}
                          {pos.accrual_logs.map((log) => (
                            <div
                              key={log.id}
                              className="flex justify-between rounded-xl bg-emerald-500/10 px-3 py-1.5 text-emerald-200"
                            >
                              <span>
                                +{formatCoinQty(log.amount_coin)} {pos.coin_symbol} (
                                {formatUsd(log.amount_usd)})
                              </span>
                              <span className="opacity-70">{formatDateShort(log.accrued_at)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Staking Section (GRAM 24h Daily Auto-Accrual) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2>
            Стейкинг <span className="text-slate-400">{stakings.length}</span>
          </h2>
          <button
            onClick={() => syncStaking.mutate(undefined)}
            disabled={syncStaking.isPending}
            className="more"
          >
            <RefreshCw size={15} className={syncStaking.isPending ? 'animate-spin' : ''} /> Обновить
          </button>
        </div>
        {syncStaking.isError && <p className="loss text-xs">Не удалось обновить начисления</p>}
        {syncStaking.data && (
          <p className="gain text-xs">Начислено: {formatUsd(syncStaking.data.total_profit_usd)}</p>
        )}

        {stakings.length === 0 ? (
          <div className="glass-card rounded-2xl p-5 text-center text-xs text-slate-400">
            Добавьте стейкинг GRAM. Проценты будут начисляться каждые 24 часа.
          </div>
        ) : (
          <div className="yield-grid">
            {stakings.map((pos) => (
              <div key={pos.id} className="glass-card rounded-3xl p-4 space-y-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <CoinBadge symbol={pos.coin_symbol} color={pos.coin_color} />
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-white truncate">{pos.name}</h3>
                      <p className="text-xs text-slate-400 truncate">
                        {pos.location} · автоначисление каждые 24ч
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(pos);
                      setFormOpen(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 px-2.5 py-1.5 text-xs font-bold text-sky-300 tabular-nums"
                  >
                    <Pencil className="h-3 w-3" />
                    {num(pos.apy_percent).toFixed(2)}%
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-2xl bg-slate-900/80 p-3">
                    <p className="text-[11px] text-slate-400">В стейкинге сейчас</p>
                    <p className="text-lg font-extrabold text-white tabular-nums mt-0.5">
                      {formatCoinQty(pos.principal)} {pos.coin_symbol}
                    </p>
                    <p className="text-xs text-slate-300 tabular-nums">{formatUsd(pos.principal_usd)}</p>
                  </div>
                  <div className="rounded-2xl bg-sky-500/10 border border-sky-500/25 p-3">
                    <p className="text-[11px] text-sky-300/90">Начисление за 24 часа</p>
                    <p className="text-base font-extrabold text-sky-300 tabular-nums mt-0.5">
                      +{formatCoinQty(pos.daily_reward_coin)} {pos.coin_symbol}
                    </p>
                    <p className="text-[11px] text-sky-400 tabular-nums">
                      +{formatUsd(pos.daily_reward_usd)} / сут · всего +{formatUsd(pos.total_earned_usd)}
                    </p>
                  </div>
                </div>

                {pos.status === 'active' && pos.next_accrual_at && (
                  <CountdownTimer
                    targetIso={pos.next_accrual_at}
                    prefix="След. начисление 24ч через:"
                    expiredLabel="24ч прошли — идёт обновление баланса"
                  />
                )}

                {pos.status === 'active' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => syncStaking.mutate(pos.id)}
                      disabled={syncStaking.isPending}
                      className="flex items-center justify-center gap-1.5 rounded-2xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-sky-200 font-semibold py-2.5 text-xs transition"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${syncStaking.isPending ? 'animate-spin' : ''}`} />
                      Начислить сутки
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActionPos(pos);
                        setActionMode('withdraw');
                      }}
                      className="flex items-center justify-center gap-1.5 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-600/60 text-slate-100 font-semibold py-2.5 text-xs transition"
                    >
                      <ArrowDownToLine className="h-3.5 w-3.5" />
                      Забрать
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <DepositFormModal
        open={formOpen}
        coins={coins}
        accounts={accounts}
        editing={editing}
        preset={preset}
        onClose={() => setFormOpen(false)}
      />
      <DepositActionsModal
        mode={actionMode}
        position={actionPos}
        accounts={accounts}
        onClose={() => {
          setActionMode(null);
          setActionPos(null);
        }}
      />
    </div>
  );
}
