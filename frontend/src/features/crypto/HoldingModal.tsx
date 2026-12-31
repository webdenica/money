import { useEffect, useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { Coin, Holding } from '../../entities/types';
import { api } from '../../shared/api/endpoints';
import { BottomSheet } from '../../shared/components/BottomSheet';
import { useInvalidatePortfolio } from '../../shared/hooks/usePortfolioQueries';
import { formatCoinPrice, formatUsd, num } from '../../shared/utils/format';

const LOCATION_PRESETS = ['Bybit', 'Binance', 'OKX', 'Phantom', 'Tonkeeper', 'Trust Wallet', 'MetaMask', 'Ledger'];

interface HoldingModalProps {
  open: boolean;
  coins: Coin[];
  editing: Holding | null;
  preselectedCoinId?: number | null;
  onClose: () => void;
}

export function HoldingModal({
  open,
  coins,
  editing,
  preselectedCoinId,
  onClose,
}: HoldingModalProps) {
  const invalidate = useInvalidatePortfolio();
  const [coinId, setCoinId] = useState<number>(0);
  const [quantity, setQuantity] = useState('');
  const [location, setLocation] = useState('Bybit');
  const [avgBuyPrice, setAvgBuyPrice] = useState('');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (editing) {
      setCoinId(editing.coin_id);
      setQuantity(editing.quantity);
      setLocation(editing.location);
      setAvgBuyPrice(editing.avg_buy_price_usd ?? '');
      setNotes(editing.notes ?? '');
    } else {
      const defaultCoin =
        coins.find((c) => c.id === preselectedCoinId) ??
        coins.find((c) => c.symbol === 'XRP') ??
        coins[0];
      setCoinId(defaultCoin?.id ?? 0);
      setQuantity('');
      setLocation('Bybit');
      setAvgBuyPrice('');
      setNotes('');
    }
  }, [open, editing, coins, preselectedCoinId]);

  const selectedCoin = useMemo(
    () => coins.find((c) => c.id === coinId),
    [coins, coinId],
  );

  const previewUsd = useMemo(() => {
    if (!selectedCoin || !quantity) return 0;
    return num(quantity) * num(selectedCoin.current_price_usd);
  }, [selectedCoin, quantity]);

  const saveMutation = useMutation({
    mutationFn: () => {
      if (editing) {
        return api.updateHolding(editing.id, {
          location,
          quantity,
          avg_buy_price_usd: avgBuyPrice.trim() ? avgBuyPrice.trim() : null,
          notes: notes.trim() || undefined,
        });
      }
      return api.createHolding({
        coin_id: coinId,
        location,
        quantity,
        avg_buy_price_usd: avgBuyPrice.trim() ? avgBuyPrice.trim() : null,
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
    mutationFn: () => api.deleteHolding(editing!.id),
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
      title={editing ? `Изменить ${editing.coin_symbol}` : 'Добавить криптомонету'}
      subtitle="Выберите монету из списка, укажите количество и где она хранится"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveMutation.mutate();
        }}
        className="space-y-4"
      >
        {!editing && (
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Монета</label>
            <select
              value={coinId}
              onChange={(e) => setCoinId(Number(e.target.value))}
              className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3.5 py-3 text-sm text-white focus:border-violet-500 focus:outline-none"
            >
              {coins.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.symbol} — {c.name} ({formatCoinPrice(c.current_price_usd)})
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="block text-xs text-slate-400 mb-1.5">
            Количество монет {previewUsd > 0 ? `(≈ ${formatUsd(previewUsd)})` : ''}
          </label>
          <input
            type="number"
            inputMode="decimal"
            step="any"
            required
            placeholder="0.00"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3.5 py-3 text-xl font-bold text-white tabular-nums focus:border-violet-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1.5">Место хранения (кошелёк / биржа)</label>
          <input
            type="text"
            required
            placeholder="Например: Phantom, Bybit, Ledger..."
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3.5 py-3 text-sm text-white focus:border-violet-500 focus:outline-none"
          />
          <div className="flex flex-wrap gap-1.5 mt-2">
            {LOCATION_PRESETS.map((loc) => (
              <button
                key={loc}
                type="button"
                onClick={() => setLocation(loc)}
                className={`rounded-lg px-2.5 py-1 text-xs transition ${
                  location === loc
                    ? 'bg-violet-500/25 text-violet-200 border border-violet-500/40'
                    : 'bg-slate-800/80 text-slate-400 hover:text-slate-200'
                }`}
              >
                {loc}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1.5">
            Средняя цена покупки в USD (для графика прибыли от роста)
          </label>
          <input
            type="number"
            inputMode="decimal"
            step="any"
            placeholder={
              selectedCoin
                ? `Текущая: ${formatCoinPrice(selectedCoin.current_price_usd)}`
                : 'Оставьте пустым для текущей цены'
            }
            value={avgBuyPrice}
            onChange={(e) => setAvgBuyPrice(e.target.value)}
            className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3.5 py-2.5 text-sm text-white tabular-nums focus:border-violet-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1.5">Заметка (необязательно)</label>
          <input
            type="text"
            placeholder="Например: долгосрок"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
          />
        </div>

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
              disabled={deleteMutation.isPending}
              className="rounded-2xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 px-4 py-3 text-sm font-medium text-rose-300 transition"
            >
              Удалить
            </button>
          )}
          <button
            type="submit"
            disabled={saveMutation.isPending}
            className="flex-1 rounded-2xl bg-violet-500 hover:bg-violet-400 text-white font-semibold py-3 text-sm transition disabled:opacity-50"
          >
            {saveMutation.isPending ? 'Сохраняем...' : 'Сохранить'}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
