import { useEffect, useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Coins } from 'lucide-react';
import { api } from '../../shared/api/endpoints';
import { BottomSheet } from '../../shared/components/BottomSheet';
import {
  useAccounts,
  useCoins,
  useInvalidatePortfolio,
} from '../../shared/hooks/usePortfolioQueries';
import { formatCoinPrice, formatUsd, num } from '../../shared/utils/format';

export type QuickOpMode = 'expense' | 'income' | 'transfer' | 'crypto';

const EXPENSE_CATEGORIES = ['Еда', 'Транспорт', 'Дом', 'Подписки', 'Покупки', 'Здоровье', 'Развлечения', 'Прочее'];
const INCOME_CATEGORIES = ['Зарплата', 'Фриланс', 'Бизнес', 'Криптоприбыль', 'Бонус', 'Подарок', 'Прочее'];
const LOCATION_PRESETS = ['Bybit', 'Binance', 'OKX', 'Phantom', 'Tonkeeper', 'Trust Wallet', 'MetaMask', 'Ledger'];

interface QuickOperationSheetProps {
  open: boolean;
  initialMode?: QuickOpMode;
  onClose: () => void;
}

export function QuickOperationSheet({
  open,
  initialMode = 'expense',
  onClose,
}: QuickOperationSheetProps) {
  const { data: accounts = [] } = useAccounts();
  const { data: coins = [] } = useCoins();
  const invalidate = useInvalidatePortfolio();

  const [mode, setMode] = useState<QuickOpMode>(initialMode);
  const [amount, setAmount] = useState('');
  const [source, setSource] = useState<number>();
  const [target, setTarget] = useState<number>();
  const [category, setCategory] = useState('Еда');
  const [note, setNote] = useState('');
  const [tradeSide, setTradeSide] = useState<'buy' | 'sell'>('buy');
  const [coinId, setCoinId] = useState<number>(0);
  const [coinQty, setCoinQty] = useState('');
  const [location, setLocation] = useState('Bybit');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setSource(undefined);
      setTarget(undefined);
      setErrorMsg(null);
      setAmount('');
      setCoinQty('');
      setNote('');
      setCategory(initialMode === 'income' ? 'Зарплата' : 'Еда');
    }
  }, [open, initialMode]);

  const preferred = accounts.find(a => mode === 'expense' ? a.account_type === 'card' : a.is_default_main);
  const accountId = source ?? preferred?.id ?? accounts[0]?.id ?? 0;
  const destinations = accounts.filter(a => a.id !== accountId);
  const targetAccountId = destinations.find(a => a.id === target)?.id ?? destinations[0]?.id ?? 0;

  useEffect(() => {
    if (!coins.length || coinId) return;
    const eth = coins.find((c) => c.symbol === 'ETH') ?? coins[0];
    setCoinId(eth.id);
  }, [coins, coinId]);

  const selectedCoin = useMemo(
    () => coins.find((c) => c.id === coinId),
    [coins, coinId],
  );

  const estimatedQty = useMemo(() => {
    if (!selectedCoin || !amount) return '';
    const price = num(selectedCoin.current_price_usd);
    const usd = num(amount);
    if (price <= 0 || usd <= 0) return '';
    return (usd / price).toFixed(price < 0.01 ? 2 : 6);
  }, [selectedCoin, amount]);

  const mutation = useMutation({
    mutationFn: async () => {
      if (mode === 'expense' || mode === 'income') {
        return api.recordIncomeExpense({
          tx_type: mode,
          account_id: accountId,
          amount_usd: amount,
          category,
          note: note.trim() || undefined,
        });
      }
      if (mode === 'transfer') {
        return api.recordTransfer({
          source_account_id: accountId,
          target_account_id: targetAccountId,
          amount_usd: amount,
          note: note.trim() || undefined,
        });
      }
      return api.recordCryptoTrade({
        side: tradeSide,
        account_id: accountId,
        coin_id: coinId,
        amount_usd: amount,
        coin_quantity: coinQty.trim() ? coinQty.trim() : undefined,
        location: location.trim() || 'Биржа',
        note: note.trim() || undefined,
      });
    },
    onSuccess: () => {
      invalidate();
      onClose();
    },
    onError: (err: Error) => {
      setErrorMsg(err.message);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (num(amount) <= 0) {
      setErrorMsg('Введите сумму больше $0');
      return;
    }
    if (!accountId || (mode === 'transfer' && !targetAccountId)) {
      setErrorMsg(mode === 'transfer' ? 'Для перевода нужны два разных счёта' : 'Сначала добавьте счёт');
      return;
    }
    mutation.mutate();
  };

  const tabs: { id: QuickOpMode; label: string; icon: typeof ArrowUpRight; activeCls: string }[] = [
    { id: 'expense', label: 'Расход', icon: ArrowUpRight, activeCls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' },
    { id: 'income', label: 'Доход', icon: ArrowDownLeft, activeCls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
    { id: 'transfer', label: 'Перевод', icon: ArrowLeftRight, activeCls: 'bg-sky-500/20 text-sky-300 border-sky-500/40' },
    { id: 'crypto', label: 'Обмен', icon: Coins, activeCls: 'bg-violet-500/20 text-violet-300 border-violet-500/40' },
  ];

  const categories = mode === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Новая операция"
    >
      <div className="grid grid-cols-4 gap-1.5 mb-4">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = mode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={active}
              onClick={() => {
                if (active) return;
                setMode(tab.id);
                setSource(undefined);
                setTarget(undefined);
                setErrorMsg(null);
                if (tab.id === 'income') setCategory('Зарплата');
                if (tab.id === 'expense') setCategory('Еда');
              }}
              className={`flex flex-col items-center gap-1 rounded-2xl py-2.5 px-1 text-xs font-medium border transition ${
                active
                  ? tab.activeCls
                  : 'bg-slate-800/60 text-slate-400 border-slate-700/50 hover:text-slate-200'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="operation-amount" className="block text-xs text-slate-400 mb-1.5">Сумма (USD)</label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl font-bold text-slate-400">
              $
            </span>
            <input
              id="operation-amount"
              type="number"
              inputMode="decimal"
              step="any"
              required
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 pl-9 pr-4 py-3.5 text-2xl font-bold text-white tabular-nums focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        {mode === 'crypto' && (
          <div className="grid grid-cols-2 gap-2">
            {(['buy', 'sell'] as const).map((side) => (
              <button
                key={side}
                type="button"
                onClick={() => setTradeSide(side)}
                className={`rounded-xl py-2 text-sm font-medium border transition ${
                  tradeSide === side
                    ? side === 'buy'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                    : 'bg-slate-800/60 text-slate-400 border-slate-700/50'
                }`}
              >
                {side === 'buy' ? 'Купить монету' : 'Продать монету'}
              </button>
            ))}
          </div>
        )}

        <div>
          <label htmlFor="operation-account" className="block text-xs text-slate-400 mb-1.5">
            {mode === 'income'
              ? 'На какой счёт зачислить'
              : mode === 'transfer'
                ? 'С какого счёта списать'
                : mode === 'crypto'
                  ? tradeSide === 'buy'
                    ? 'С какого счёта оплатить'
                    : 'На какой счёт зачислить USD'
                  : 'С какого счёта списать'}
          </label>
          <select
            id="operation-account"
            value={accountId}
            onChange={(e) => setSource(Number(e.target.value))}
            className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3.5 py-3 text-sm text-white focus:border-emerald-500 focus:outline-none"
          >
            {accounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.name} — {formatUsd(acc.balance)} · {acc.location}
              </option>
            ))}
          </select>
        </div>

        {mode === 'transfer' && (
          <div>
            <label htmlFor="operation-target" className="block text-xs text-slate-400 mb-1.5">На какой счёт перевести</label>
            <select
              id="operation-target"
              value={targetAccountId}
              onChange={(e) => setTarget(Number(e.target.value))}
              className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3.5 py-3 text-sm text-white focus:border-emerald-500 focus:outline-none"
            >
              {destinations.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} — {formatUsd(acc.balance)} · {acc.location}
                </option>
              ))}
            </select>
          </div>
        )}

        {mode === 'crypto' && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Монета</label>
              <select
                value={coinId}
                onChange={(e) => setCoinId(Number(e.target.value))}
                className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3.5 py-3 text-sm text-white focus:border-violet-500 focus:outline-none"
              >
                {coins
                  .filter((c) => c.symbol !== 'USDT')
                  .map((coin) => (
                    <option key={coin.id} value={coin.id}>
                      {coin.symbol} — {coin.name} ({formatCoinPrice(coin.current_price_usd)})
                    </option>
                  ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">
                  Кол-во монет {estimatedQty ? `(≈ ${estimatedQty})` : ''}
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  placeholder={estimatedQty || 'Авто по курсу'}
                  value={coinQty}
                  onChange={(e) => setCoinQty(e.target.value)}
                  className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3.5 py-2.5 text-sm text-white tabular-nums focus:border-violet-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Где лежит монета</label>
                <input
                  type="text"
                  required
                  placeholder="Bybit, Phantom..."
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {LOCATION_PRESETS.map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => setLocation(loc)}
                  className={`rounded-lg px-2.5 py-1 text-xs transition ${
                    location === loc
                      ? 'bg-violet-500/25 text-violet-200 border border-violet-500/50'
                      : 'bg-slate-800/80 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {loc}
                </button>
              ))}
            </div>
          </div>
        )}

        {(mode === 'expense' || mode === 'income') && (
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Категория</label>
            <div className="flex flex-wrap gap-1.5">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                    category === cat
                      ? mode === 'income'
                        ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-500/40'
                        : 'bg-rose-500/25 text-rose-200 border border-rose-500/40'
                      : 'bg-slate-800/80 text-slate-400 border border-transparent hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs text-slate-400 mb-1.5">Комментарий (необязательно)</label>
          <input
            type="text"
            placeholder="Например: продукты, перевод на карту..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
          />
        </div>

        {errorMsg && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-3.5 py-2.5 text-xs text-rose-300">
            {errorMsg}
          </div>
        )}

        <button
          type="submit"
          disabled={mutation.isPending}
          className="w-full rounded-2xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-slate-950 font-semibold py-3.5 text-sm transition disabled:opacity-50"
        >
          {mutation.isPending ? 'Сохраняем...' : 'Подтвердить операцию'}
        </button>
      </form>
    </BottomSheet>
  );
}
