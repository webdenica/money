import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { RecurringExpense, RecurringKind } from '../../entities/types';
import { api } from '../../shared/api/endpoints';
import { BottomSheet } from '../../shared/components/BottomSheet';
import { useAccounts, useInvalidatePortfolio } from '../../shared/hooks/usePortfolioQueries';
import { formatUsd } from '../../shared/utils/format';

const CATEGORY_PRESETS = ['Аренда', 'Подписки', 'Интернет и связь', 'Коммуналка', 'Сервисы', 'Прочее'];
const CURRENCIES = ['USD', 'GEL', 'EUR', 'RUB', 'TRY', 'GBP', 'AED'];

function computeNextDateForDay(dayNum: number): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const lastInCurrent = new Date(year, month + 1, 0).getDate();
  const clampedCurrent = Math.min(Math.max(1, dayNum), lastInCurrent);
  let target = new Date(year, month, clampedCurrent);
  const todayStart = new Date(year, month, now.getDate());
  if (target < todayStart) {
    const lastInNext = new Date(year, month + 2, 0).getDate();
    target = new Date(year, month + 1, Math.min(Math.max(1, dayNum), lastInNext));
  }
  const yyyy = target.getFullYear();
  const mm = String(target.getMonth() + 1).padStart(2, '0');
  const dd = String(target.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

interface RecurringModalProps {
  open: boolean;
  editing: RecurringExpense | null;
  onClose: () => void;
}

export function RecurringModal({ open, editing, onClose }: RecurringModalProps) {
  const invalidate = useInvalidatePortfolio();
  const { data: accounts = [] } = useAccounts();

  const [kind, setKind] = useState<RecurringKind>('subscription');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Подписки');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [accountId, setAccountId] = useState<number>(0);
  const [billingDay, setBillingDay] = useState('1');
  const [nextChargeDate, setNextChargeDate] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (editing) {
      setKind(editing.kind);
      setName(editing.name);
      setCategory(editing.category);
      setAmount(editing.amount);
      setCurrency(editing.currency);
      setAccountId(editing.account_id);
      setBillingDay(String(editing.billing_day));
      setNextChargeDate(editing.next_charge_date);
      setIsActive(editing.is_active);
      setNotes(editing.notes ?? '');
    } else {
      const todayDay = new Date().getDate();
      setKind('subscription');
      setName('');
      setCategory('Подписки');
      setAmount('');
      setCurrency('USD');
      const preferredCard = accounts.find((a) => a.account_type === 'card') ?? accounts[0];
      setAccountId(preferredCard?.id ?? 0);
      setBillingDay(String(todayDay));
      setNextChargeDate(computeNextDateForDay(todayDay));
      setIsActive(true);
      setNotes('');
    }
  }, [open, editing, accounts]);

  const saveMutation = useMutation({
    mutationFn: () => {
      const parsedDay = Math.min(31, Math.max(1, Number.parseInt(billingDay, 10) || 1));
      if (!accountId) {
        throw new Error('Выберите счёт или карту для списания');
      }
      if (editing) {
        return api.updateRecurringExpense(editing.id, {
          name: name.trim(),
          kind,
          category: category.trim() || 'Подписки',
          amount: amount.replace(',', '.'),
          currency,
          account_id: accountId,
          billing_day: parsedDay,
          next_charge_date: nextChargeDate || computeNextDateForDay(parsedDay),
          is_active: isActive,
          notes: notes.trim() || null,
        });
      }
      return api.createRecurringExpense({
        name: name.trim(),
        kind,
        category: category.trim() || 'Подписки',
        amount: amount.replace(',', '.'),
        currency,
        account_id: accountId,
        billing_day: parsedDay,
        next_charge_date: nextChargeDate || computeNextDateForDay(parsedDay),
        is_active: isActive,
        notes: notes.trim() || null,
      });
    },
    onSuccess: () => {
      invalidate();
      onClose();
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: () => api.deleteRecurringExpense(editing!.id),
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
      title={editing ? 'Редактировать автоплатёж' : 'Новая подписка / трата'}
      subtitle="Автоматическое ежемесячное списание с выбранного счёта или карты"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveMutation.mutate();
        }}
        className="space-y-4"
      >
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ['subscription', 'Подписка', 'Подписки'],
              ['bill', 'Ежемесячная трата', 'Аренда'],
            ] as const
          ).map(([k, label, defaultCat]) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setKind(k);
                if (!editing) setCategory(defaultCat);
              }}
              className={`rounded-xl py-2.5 text-xs font-semibold border transition ${
                kind === k
                  ? 'bg-violet-500/20 text-violet-300 border-violet-400/50'
                  : 'bg-slate-800/70 text-slate-400 border-slate-700/50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1.5">Название</label>
          <input
            type="text"
            required
            placeholder={kind === 'bill' ? 'Например: Аренда квартиры' : 'Например: ChatGPT Plus'}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3.5 py-3 text-sm text-white"
          />
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="col-span-2">
            <label className="block text-xs text-slate-400 mb-1.5">Сумма в месяц</label>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              min="0.01"
              required
              placeholder="20"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3.5 py-3 text-base font-bold text-white tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Валюта</label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3 py-3 text-sm font-semibold text-white"
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1.5">Списывать со счёта / карты</label>
          <select
            required
            value={accountId}
            onChange={(e) => setAccountId(Number(e.target.value))}
            className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3.5 py-3 text-sm text-white"
          >
            {accounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.name}
                {acc.card_last4 ? ` ••${acc.card_last4}` : ''} ({formatUsd(acc.balance)})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">День месяца (1–31)</label>
            <input
              type="number"
              min={1}
              max={31}
              required
              value={billingDay}
              onChange={(e) => {
                setBillingDay(e.target.value);
                const parsed = Number.parseInt(e.target.value, 10);
                if (parsed >= 1 && parsed <= 31 && !editing) {
                  setNextChargeDate(computeNextDateForDay(parsed));
                }
              }}
              className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3.5 py-3 text-sm font-semibold text-white tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Следующее списание</label>
            <input
              type="date"
              required
              value={nextChargeDate}
              onChange={(e) => setNextChargeDate(e.target.value)}
              className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3 py-3 text-sm text-white"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1.5">Категория</label>
          <input
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3.5 py-2.5 text-sm text-white"
          />
          <div className="flex flex-wrap gap-1.5 mt-2">
            {CATEGORY_PRESETS.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className="rounded-lg bg-slate-800/80 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-700"
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="h-4 w-4 rounded accent-emerald-500"
          />
          <span>Автоматически списывать каждый месяц</span>
        </label>

        <div>
          <label className="block text-xs text-slate-400 mb-1.5">Заметка</label>
          <input
            type="text"
            placeholder="Необязательно"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3.5 py-2.5 text-sm text-white"
          />
        </div>

        {errorMsg && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-3.5 py-2 text-xs text-rose-300">
            {errorMsg}
          </div>
        )}

        <div className="flex gap-2 pt-1">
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
            className="flex-1 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold py-3 text-sm transition disabled:opacity-50"
          >
            {saveMutation.isPending ? 'Сохраняем...' : 'Сохранить'}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
