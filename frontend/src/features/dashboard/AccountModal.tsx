import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { Account, AccountType } from '../../entities/types';
import { api } from '../../shared/api/endpoints';
import { BottomSheet } from '../../shared/components/BottomSheet';
import { useInvalidatePortfolio } from '../../shared/hooks/usePortfolioQueries';

const LOCATION_SUGGESTIONS: Record<AccountType, string[]> = {
  main_wallet: ['Кошелёк', 'Наличные', 'Сейф', 'Резерв'],
  card: ['Банковская карта', 'Visa', 'Mastercard', 'Виртуальная карта'],
  usdt_wallet: ['Bybit', 'Binance', 'OKX', 'Trust Wallet', 'Tonkeeper', 'Telegram Wallet'],
};

interface AccountModalProps {
  open: boolean;
  editing: Account | null;
  onClose: () => void;
}

export function AccountModal({ open, editing, onClose }: AccountModalProps) {
  const invalidate = useInvalidatePortfolio();
  const [name, setName] = useState('');
  const [accountType, setAccountType] = useState<AccountType>('usdt_wallet');
  const [location, setLocation] = useState('');
  const [balance, setBalance] = useState('0');
  const [isDefaultMain, setIsDefaultMain] = useState(false);
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (editing) {
      setName(editing.name);
      setAccountType(editing.account_type);
      setLocation(editing.location);
      setBalance(editing.balance);
      setIsDefaultMain(editing.is_default_main);
      setNotes(editing.notes ?? '');
    } else {
      setName('');
      setAccountType('usdt_wallet');
      setLocation('Bybit');
      setBalance('0');
      setIsDefaultMain(false);
      setNotes('');
    }
  }, [open, editing]);

  const saveMutation = useMutation({
    mutationFn: () => {
      if (editing) {
        return api.updateAccount(editing.id, {
          name,
          location,
          balance,
          is_default_main: isDefaultMain,
          notes: notes.trim() || undefined,
        });
      }
      return api.createAccount({
        name,
        account_type: accountType,
        location,
        balance,
        is_default_main: isDefaultMain,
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
    mutationFn: () => api.deleteAccount(editing!.id),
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
      title={editing ? 'Редактировать счёт' : 'Новый счёт / кошелёк'}
      subtitle="Основной баланс, карта оплаты или USDT на бирже/кошельке"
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
            <label className="block text-xs text-slate-400 mb-1.5">Тип счёта</label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['main_wallet', 'Кошелёк'],
                  ['card', 'Карта'],
                  ['usdt_wallet', 'USDT'],
                ] as const
              ).map(([type, label]) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => {
                    setAccountType(type);
                    setLocation(LOCATION_SUGGESTIONS[type][0]);
                  }}
                  className={`rounded-xl py-2.5 text-xs font-medium border transition ${
                    accountType === type
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-slate-800/70 text-slate-400 border-slate-700/50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs text-slate-400 mb-1.5">Название</label>
          <input
            type="text"
            required
            placeholder="Например: USDT на Bybit"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3.5 py-3 text-sm text-white focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1.5">Место хранения</label>
          <input
            type="text"
            required
            placeholder="Биржа, кошелёк или банк"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3.5 py-3 text-sm text-white focus:border-emerald-500 focus:outline-none"
          />
          <div className="flex flex-wrap gap-1.5 mt-2">
            {LOCATION_SUGGESTIONS[accountType].map((loc) => (
              <button
                key={loc}
                type="button"
                onClick={() => setLocation(loc)}
                className="rounded-lg bg-slate-800/80 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-700"
              >
                {loc}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1.5">Текущий баланс (USD)</label>
          <input
            type="number"
            inputMode="decimal"
            step="any"
            required
            value={balance}
            onChange={(e) => setBalance(e.target.value)}
            className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3.5 py-3 text-lg font-bold text-white tabular-nums focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={isDefaultMain}
            onChange={(e) => setIsDefaultMain(e.target.checked)}
            className="h-4 w-4 rounded accent-emerald-500"
          />
          <span>Использовать как основной баланс для вывода со вкладов</span>
        </label>

        <div>
          <label className="block text-xs text-slate-400 mb-1.5">Заметка</label>
          <input
            type="text"
            placeholder="Необязательно"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/70 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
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
