import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Coins,
  Landmark,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { Transaction } from '../../entities/types';
import { api } from '../../shared/api/endpoints';
import {
  useInvalidatePortfolio,
  useTransactions,
} from '../../shared/hooks/usePortfolioQueries';
import { formatCoinQty, formatDateShort, formatUsd } from '../../shared/utils/format';

const FILTERS: { id: string; label: string }[] = [
  { id: '', label: 'Все' },
  { id: 'income', label: 'Доходы' },
  { id: 'expense', label: 'Расходы' },
  { id: 'transfer', label: 'Переводы' },
  { id: 'crypto_buy', label: 'Покупки крипты' },
  { id: 'deposit_extend', label: 'Вклады' },
  { id: 'staking_accrual', label: 'Стейкинг' },
];

export function HistoryPage() {
  const [filter, setFilter] = useState('');
  const { data: txs = [] } = useTransactions(filter || undefined);
  const invalidate = useInvalidatePortfolio();

  const delMutation = useMutation({
    mutationFn: api.deleteTransaction,
    onSuccess: invalidate,
  });

  const getVisual = (type: Transaction['tx_type']) => {
    switch (type) {
      case 'income':
        return { icon: ArrowDownLeft, cls: 'bg-emerald-500/15 text-emerald-300', sign: '+' };
      case 'expense':
        return { icon: ArrowUpRight, cls: 'bg-rose-500/15 text-rose-300', sign: '-' };
      case 'transfer':
        return { icon: ArrowLeftRight, cls: 'bg-sky-500/15 text-sky-300', sign: '' };
      case 'crypto_buy':
      case 'crypto_sell':
        return { icon: Coins, cls: 'bg-violet-500/15 text-violet-300', sign: '' };
      case 'staking_accrual':
        return { icon: Sparkles, cls: 'bg-sky-500/15 text-sky-300', sign: '+' };
      default:
        return { icon: Landmark, cls: 'bg-emerald-500/15 text-emerald-300', sign: '+' };
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-white">История операций</h1>
        <p className="text-xs text-slate-400">Все доходы, траты, переводы, покупки крипты и начисления</p>
      </div>

      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-medium transition ${
              filter === f.id
                ? 'bg-emerald-500 text-slate-950 font-semibold'
                : 'bg-slate-800/80 text-slate-400 hover:text-white'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {txs.length === 0 ? (
        <div className="glass-card rounded-3xl p-6 text-center text-xs text-slate-400">
          Операций пока нет — нажмите «+» чтобы добавить доход, расход, перевод или покупку крипты.
        </div>
      ) : (
        <div className="space-y-2.5">
          {txs.map((tx) => {
            const v = getVisual(tx.tx_type);
            const Icon = v.icon;
            return (
              <div
                key={tx.id}
                className="glass-card rounded-2xl p-3.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`h-10 w-10 shrink-0 rounded-2xl flex items-center justify-center ${v.cls}`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{tx.category}</p>
                    <p className="text-xs text-slate-400 truncate">
                      {tx.note || tx.location || formatDateShort(tx.occurred_at)}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {formatDateShort(tx.occurred_at)}
                      {tx.coin_quantity ? ` · ${formatCoinQty(tx.coin_quantity)} монет` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`text-sm font-bold tabular-nums ${
                      v.sign === '+'
                        ? 'text-emerald-400'
                        : v.sign === '-'
                          ? 'text-rose-400'
                          : 'text-white'
                    }`}
                  >
                    {v.sign}
                    {formatUsd(tx.amount_usd)}
                  </span>
                  <button
                    type="button"
                    onClick={() => delMutation.mutate(tx.id)}
                    aria-label="Удалить запись"
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-rose-400 transition"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
