import { useEffect, useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { Account, Coin, YieldPosition } from '../../entities/types';
import { api } from '../../shared/api/endpoints';
import { BottomSheet } from '../../shared/components/BottomSheet';
import { useInvalidatePortfolio } from '../../shared/hooks/usePortfolioQueries';
import { formatCoinQty, formatUsd, num, toDateInputValue } from '../../shared/utils/format';

export type DepositPreset = 'usdt_deposit' | 'crypto_deposit' | 'gram_staking';

interface DepositFormModalProps {
  open: boolean;
  coins: Coin[];
  accounts: Account[];
  editing: YieldPosition | null;
  preset?: DepositPreset;
  onClose: () => void;
}

const TERM_PRESETS = [30, 60, 90, 180, 365];

export function DepositFormModal({
  open,
  coins,
  accounts,
  editing,
  preset = 'usdt_deposit',
  onClose,
}: DepositFormModalProps) {
  const invalidate = useInvalidatePortfolio();
  const [positionType, setPositionType] = useState<'deposit' | 'staking'>('deposit');
  const [name, setName] = useState('');
  const [coinId, setCoinId] = useState<number>(0);
  const [location, setLocation] = useState('Bybit Earn');
  const [principal, setPrincipal] = useState('');
  const [apy, setApy] = useState('12');
  const [startDate, setStartDate] = useState(() => toDateInputValue(new Date()));
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return toDateInputValue(d);
  });
  const [autoCompoundDaily, setAutoCompoundDaily] = useState(true);
  const [deductAccountId, setDeductAccountId] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !coins.length) return;
    setErrorMsg(null);
    setDeductAccountId('');
    if (editing) {
      setPositionType(editing.position_type);
      setName(editing.name);
      setCoinId(editing.coin_id);
      setLocation(editing.location);
      setPrincipal(editing.principal);
      setApy(editing.apy_percent);
      setStartDate(toDateInputValue(new Date(editing.start_date)));
      setEndDate(
        editing.end_date
          ? toDateInputValue(new Date(editing.end_date))
          : toDateInputValue(new Date(Date.now() + 30 * 86400_000)),
      );
      setAutoCompoundDaily(editing.auto_compound_daily);
      setNotes(editing.notes ?? '');
      return;
    }

    const today = new Date();
    const plus30 = new Date(today.getTime() + 30 * 86400_000);
    setStartDate(toDateInputValue(today));
    setEndDate(toDateInputValue(plus30));
    setPrincipal('');
    setNotes('');

    if (preset === 'gram_staking') {
      const gram = coins.find((c) => c.symbol === 'GRAM') ?? coins[0];
      setPositionType('staking');
      setCoinId(gram.id);
      setName('GRAM Стейкинг (24ч)');
      setLocation('Tonkeeper');
      setApy('18');
      setAutoCompoundDaily(true);
    } else if (preset === 'crypto_deposit') {
      const eth = coins.find((c) => c.symbol === 'ETH') ?? coins[0];
      setPositionType('deposit');
      setCoinId(eth.id);
      setName('ETH под %');
      setLocation('Bybit Earn');
      setApy('6.5');
      setAutoCompoundDaily(false);
    } else {
      const usdt = coins.find((c) => c.symbol === 'USDT') ?? coins[0];
      setPositionType('deposit');
      setCoinId(usdt.id);
      setName('USDT Вклад под %');
      setLocation('Bybit Earn');
      setApy('12');
      setAutoCompoundDaily(false);
    }
  }, [open, editing, preset, coins]);

  const selectedCoin = useMemo(() => coins.find((c) => c.id === coinId), [coins, coinId]);

  const preview = useMemo(() => {
    const p = num(principal);
    const rate = num(apy) / 100;
    const price = num(selectedCoin?.current_price_usd ?? 1);
    if (p <= 0 || rate < 0) return null;
    if (positionType === 'staking') {
      const dailyCoin = (p * rate) / 365;
      const monthlyCoin = (p * rate) / 12;
      return {
        label: 'Ожидаемый доход (стейкинг 24ч)',
        profitCoin: dailyCoin,
        profitUsd: dailyCoin * price,
        monthlyUsd: monthlyCoin * price,
        totalUsd: p * price,
      };
    }
    const startMs = new Date(`${startDate}T00:00:00Z`).getTime();
    const endMs = new Date(`${endDate}T00:00:00Z`).getTime();
    const days = Math.max(1, Math.round((endMs - startMs) / 86400_000));
    const termProfitCoin = p * rate * (days / 365);
    return {
      label: `К концу срока (${days} дн.)`,
      profitCoin: termProfitCoin,
      profitUsd: termProfitCoin * price,
      monthlyUsd: ((p * rate) / 12) * price,
      totalUsd: (p + termProfitCoin) * price,
    };
  }, [principal, apy, selectedCoin, positionType, startDate, endDate]);

  const setDurationDays = (days: number) => {
    const base = new Date(`${startDate}T00:00:00`);
    base.setDate(base.getDate() + days);
    setEndDate(toDateInputValue(base));
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const startIso = new Date(`${startDate}T00:00:00.000Z`).toISOString();
      const endIso =
        positionType === 'deposit'
          ? new Date(`${endDate}T23:59:59.000Z`).toISOString()
          : null;

      if (editing) {
        return api.updateYieldPosition(editing.id, {
          name,
          location,
          principal,
          apy_percent: apy,
          end_date: endIso ?? undefined,
          auto_compound_daily: autoCompoundDaily,
          notes: notes.trim() || undefined,
        });
      }

      return api.createYieldPosition({
        name,
        position_type: positionType,
        coin_id: coinId,
        location,
        principal,
        apy_percent: apy,
        accrual_period: positionType === 'staking' ? 'daily' : 'monthly',
        auto_compound_daily: positionType === 'staking' ? autoCompoundDaily : false,
        start_date: startIso,
        end_date: endIso,
        deduct_from_account_id: deductAccountId ? Number(deductAccountId) : null,
        notes: notes.trim() || undefined,
      });
    },
    onSuccess: () => {
      invalidate();
      onClose();
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: () => api.deleteYieldPosition(editing!.id),
    onSuccess: () => {
      invalidate();
      onClose();
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={editing ? 'Редактировать позицию' : 'Новый вклад / стейкинг'}
      subtitle="Процентную ставку можно менять в любой момент — история ставок сохраняется"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveMutation.mutate();
        }}
        className="space-y-4"
      >
        {!editing && (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPositionType('deposit')}
              className={`rounded-xl py-2.5 text-xs font-semibold border transition ${
                positionType === 'deposit'
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-slate-800/70 text-slate-400 border-slate-700/50'
              }`}
            >
              Вклад под % (ежемесячно)
            </button>
            <button
              type="button"
              onClick={() => setPositionType('staking')}
              className={`rounded-xl py-2.5 text-xs font-semibold border transition ${
                positionType === 'staking'
                  ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                  : 'bg-slate-800/70 text-slate-400 border-slate-700/50'
              }`}
            >
              Стейкинг (каждые 24ч)
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          {!editing && (
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Валюта / монета</label>
              <select
                value={coinId}
                onChange={(e) => setCoinId(Number(e.target.value))}
                className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3 py-3 text-sm text-white"
              >
                {coins.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.symbol}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className={editing ? 'col-span-2' : ''}>
            <label className="block text-xs text-slate-400 mb-1.5">Годовой процент (%)</label>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              required
              value={apy}
              onChange={(e) => setApy(e.target.value)}
              className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3.5 py-3 text-base font-bold text-emerald-300 tabular-nums focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Название</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="USDT Вклад"
              className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3.5 py-2.5 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Где лежит</label>
            <input
              type="text"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Bybit, Tonkeeper..."
              className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3.5 py-2.5 text-sm text-white"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1.5">
            Сумма вклада ({selectedCoin?.symbol ?? 'монет'})
          </label>
          <input
            type="number"
            inputMode="decimal"
            step="any"
            required
            placeholder="0.00"
            value={principal}
            onChange={(e) => setPrincipal(e.target.value)}
            className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3.5 py-3 text-xl font-bold text-white tabular-nums focus:border-emerald-500 focus:outline-none"
          />
        </div>

        {positionType === 'deposit' ? (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Дата открытия</label>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3 py-2.5 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Дата окончания</label>
                <input
                  type="date"
                  required
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3 py-2.5 text-sm text-white"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {TERM_PRESETS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDurationDays(d)}
                  className="rounded-lg bg-slate-800/80 hover:bg-slate-700 px-2.5 py-1 text-xs text-slate-300"
                >
                  +{d} дн.
                </button>
              ))}
            </div>
          </div>
        ) : (
          <label className="flex items-center gap-2.5 rounded-2xl bg-sky-500/10 border border-sky-500/30 p-3 text-xs text-sky-200 cursor-pointer">
            <input
              type="checkbox"
              checked={autoCompoundDaily}
              onChange={(e) => setAutoCompoundDaily(e.target.checked)}
              className="h-4 w-4 accent-sky-400"
            />
            <span>Автоматически обновлять баланс каждые 24 часа (+% к телу стейкинга)</span>
          </label>
        )}

        {!editing && accounts.length > 0 && (
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">
              Источник средств
            </label>
            <select
              value={deductAccountId}
              onChange={(e) => setDeductAccountId(e.target.value)}
              className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3 py-2.5 text-xs text-slate-200"
            >
              <option value="">Без списания со счёта</option>
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} · {formatUsd(acc.balance)}
                </option>
              ))}
            </select>
            <p className="text-xs text-slate-400 mt-1.5">
              {deductAccountId ? 'Сумма вклада спишется с выбранного счёта.' : 'Выберите счёт, если сумма вклада уже учтена на его балансе.'}
            </p>
          </div>
        )}

        {preview && (
          <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-3.5 text-xs space-y-1">
            <p className="text-emerald-300 font-medium">{preview.label}</p>
            <div className="flex items-baseline justify-between">
              <span className="text-base font-bold text-emerald-400 tabular-nums">
                +{formatUsd(preview.profitUsd)} (+{formatCoinQty(preview.profitCoin)}{' '}
                {selectedCoin?.symbol})
                {positionType === 'staking' ? ' / сутки' : ''}
              </span>
              <span className="text-slate-300 tabular-nums">
                Итого: {formatUsd(preview.totalUsd)}
              </span>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-3.5 py-2 text-xs text-rose-300">
            {errorMsg}
          </div>
        )}

        <div className="flex gap-2">
          {editing && (
            <button
              type="button"
              onClick={() => deleteMutation.mutate()}
              className="rounded-2xl bg-rose-500/15 border border-rose-500/30 px-4 py-3 text-sm font-medium text-rose-300"
            >
              Удалить
            </button>
          )}
          <button
            type="submit"
            disabled={saveMutation.isPending}
            className="flex-1 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold py-3 text-sm transition disabled:opacity-50"
          >
            {saveMutation.isPending ? 'Сохраняем...' : editing ? 'Сохранить изменения' : 'Создать'}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
