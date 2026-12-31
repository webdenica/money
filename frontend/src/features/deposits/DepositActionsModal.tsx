import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { Account, YieldPosition } from '../../entities/types';
import { api } from '../../shared/api/endpoints';
import { BottomSheet } from '../../shared/components/BottomSheet';
import { useInvalidatePortfolio } from '../../shared/hooks/usePortfolioQueries';
import { formatCoinQty, formatUsd, num, toDateInputValue } from '../../shared/utils/format';

interface DepositActionsModalProps {
  mode: 'extend' | 'withdraw' | null;
  position: YieldPosition | null;
  accounts: Account[];
  onClose: () => void;
}

export function DepositActionsModal({
  mode,
  position,
  accounts,
  onClose,
}: DepositActionsModalProps) {
  const invalidate = useInvalidatePortfolio();
  const [payoutMode, setPayoutMode] = useState<'to_account' | 'compound'>('to_account');
  const [destination, setDestination] = useState<'account' | 'holding'>('account');
  const [targetAccountId, setTargetAccountId] = useState<number>(0);
  const [holdingLocation, setHoldingLocation] = useState('');
  const [profitCoin, setProfitCoin] = useState('');
  const [includeProfit, setIncludeProfit] = useState(true);
  const [newEndDate, setNewEndDate] = useState('');
  const [newApy, setNewApy] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!mode || !position) return;
    setErrorMsg(null);
    const defaultMain = accounts.find((a) => a.is_default_main) ?? accounts[0];
    setTargetAccountId(defaultMain?.id ?? 0);
    setHoldingLocation(position.location);
    setPayoutMode('to_account');
    setDestination('account');
    setIncludeProfit(true);
    setNewApy(position.apy_percent);

    const suggestedProfit =
      mode === 'extend'
        ? Math.max(num(position.live_accrued_coin), num(position.expected_term_profit_coin))
        : num(position.live_accrued_coin);
    setProfitCoin(suggestedProfit > 0 ? String(Number(suggestedProfit.toFixed(6))) : '0');

    const nextEnd = new Date();
    nextEnd.setDate(nextEnd.getDate() + (position.term_days || 30));
    setNewEndDate(toDateInputValue(nextEnd));
  }, [mode, position, accounts]);

  const mutation = useMutation({
    mutationFn: () => {
      if (!position) throw new Error('Позиция не выбрана');
      if (mode === 'extend') {
        return api.extendDeposit(position.id, {
          payout_mode: payoutMode,
          target_account_id: payoutMode === 'to_account' ? targetAccountId : null,
          profit_coin: profitCoin || '0',
          new_end_date: new Date(`${newEndDate}T23:59:59.000Z`).toISOString(),
          new_apy_percent: newApy || undefined,
        });
      }
      return api.withdrawDeposit(position.id, {
        destination,
        target_account_id: destination === 'account' ? targetAccountId : null,
        holding_location: destination === 'holding' ? holdingLocation : null,
        include_profit: includeProfit,
        profit_coin: includeProfit ? profitCoin || '0' : '0',
      });
    },
    onSuccess: () => {
      invalidate();
      onClose();
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  if (!mode || !position) return null;

  const profitUsdPreview = num(profitCoin) * num(position.current_price_usd);
  const totalWithdrawUsd =
    num(position.principal_usd) + (includeProfit ? profitUsdPreview : 0);

  return (
    <BottomSheet
      open={Boolean(mode)}
      onClose={onClose}
      title={mode === 'extend' ? `Продлить «${position.name}»` : `Забрать «${position.name}»`}
      subtitle={
        mode === 'extend'
          ? 'Прибыль зачислится на выбранный баланс (или реинвестируется), срок вклада обновится'
          : 'Вклад закроется, а средства переведутся на основной баланс'
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
        className="space-y-4"
      >
        {mode === 'extend' ? (
          <>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPayoutMode('to_account')}
                className={`rounded-xl p-2.5 text-xs font-semibold border transition ${
                  payoutMode === 'to_account'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-slate-800/70 text-slate-400 border-slate-700/50'
                }`}
              >
                Прибыль на баланс
              </button>
              <button
                type="button"
                onClick={() => setPayoutMode('compound')}
                className={`rounded-xl p-2.5 text-xs font-semibold border transition ${
                  payoutMode === 'compound'
                    ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                    : 'bg-slate-800/70 text-slate-400 border-slate-700/50'
                }`}
              >
                Добавить к вкладу
              </button>
            </div>

            {payoutMode === 'to_account' && (
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Куда зачислить прибыль</label>
                <select
                  value={targetAccountId}
                  onChange={(e) => setTargetAccountId(Number(e.target.value))}
                  className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3.5 py-3 text-sm text-white"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({acc.location}) — {formatUsd(acc.balance)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">
                Прибыль за период ({position.coin_symbol}) · ≈ {formatUsd(profitUsdPreview)}
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                required
                value={profitCoin}
                onChange={(e) => setProfitCoin(e.target.value)}
                className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3.5 py-3 text-lg font-bold text-emerald-300 tabular-nums"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Продлить до даты</label>
                <input
                  type="date"
                  required
                  value={newEndDate}
                  onChange={(e) => setNewEndDate(e.target.value)}
                  className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3 py-2.5 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Новая ставка (%)</label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  value={newApy}
                  onChange={(e) => setNewApy(e.target.value)}
                  className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3 py-2.5 text-sm font-bold text-white tabular-nums"
                />
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="rounded-2xl bg-slate-900/90 border border-slate-700/70 p-4 space-y-1">
              <p className="text-xs text-slate-400">Сумма к выводу</p>
              <p className="text-2xl font-extrabold text-white tabular-nums">
                {formatUsd(totalWithdrawUsd)}
              </p>
              <p className="text-xs text-slate-400 tabular-nums">
                Тело: {formatCoinQty(position.principal)} {position.coin_symbol}
                {includeProfit && num(profitCoin) > 0
                  ? ` + прибыль ${formatCoinQty(profitCoin)} ${position.coin_symbol}`
                  : ''}
              </p>
            </div>

            {position.coin_symbol !== 'USDT' && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDestination('account')}
                  className={`rounded-xl py-2.5 text-xs font-semibold border transition ${
                    destination === 'account'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-slate-800/70 text-slate-400 border-slate-700/50'
                  }`}
                >
                  На баланс (в USD)
                </button>
                <button
                  type="button"
                  onClick={() => setDestination('holding')}
                  className={`rounded-xl py-2.5 text-xs font-semibold border transition ${
                    destination === 'holding'
                      ? 'bg-violet-500/20 text-violet-300 border-violet-500/40'
                      : 'bg-slate-800/70 text-slate-400 border-slate-700/50'
                  }`}
                >
                  В криптомонеты ({position.coin_symbol})
                </button>
              </div>
            )}

            {destination === 'account' ? (
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">На какой счёт перевести</label>
                <select
                  value={targetAccountId}
                  onChange={(e) => setTargetAccountId(Number(e.target.value))}
                  className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3.5 py-3 text-sm text-white"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({acc.location}) — {formatUsd(acc.balance)}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">
                  Место хранения монет ({position.coin_symbol})
                </label>
                <input
                  type="text"
                  required
                  value={holdingLocation}
                  onChange={(e) => setHoldingLocation(e.target.value)}
                  className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3.5 py-3 text-sm text-white"
                />
              </div>
            )}

            <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={includeProfit}
                onChange={(e) => setIncludeProfit(e.target.checked)}
                className="h-4 w-4 accent-emerald-500"
              />
              <span>Включить накопленную прибыль ({formatUsd(profitUsdPreview)})</span>
            </label>
          </>
        )}

        {errorMsg && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-3.5 py-2 text-xs text-rose-300">
            {errorMsg}
          </div>
        )}

        <button
          type="submit"
          disabled={mutation.isPending}
          className={`w-full rounded-2xl font-semibold py-3.5 text-sm transition disabled:opacity-50 ${
            mode === 'extend'
              ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
              : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
          }`}
        >
          {mutation.isPending
            ? 'Выполняем...'
            : mode === 'extend'
              ? 'Продлить и зачислить прибыль'
              : 'Забрать на баланс'}
        </button>
      </form>
    </BottomSheet>
  );
}
