import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import type { Transaction } from '../../entities/types';
import { api } from '../../shared/api/endpoints';
import { BottomSheet } from '../../shared/components/BottomSheet';
import { useInvalidatePortfolio, useTransactions } from '../../shared/hooks/usePortfolioQueries';
import { formatDateShort, formatUsd } from '../../shared/utils/format';
import { TransactionRow } from './TransactionRow';

const filters = [
  ['', 'Все'],
  ['income', 'Доходы'],
  ['expense', 'Расходы'],
  ['transfer', 'Переводы'],
  ['crypto_buy', 'Покупка'],
  ['crypto_sell', 'Продажа'],
  ['deposit_open', 'Открытие вклада'],
  ['deposit_extend', 'Продление'],
  ['deposit_withdraw', 'Вывод'],
  ['staking_accrual', 'Стейкинг'],
];

export function HistoryPage() {
  const [filter, setFilter] = useState('');
  const [search, setSearch] = useState('');
  const [removing, setRemoving] = useState<Transaction | null>(null);
  const { data, isError } = useTransactions(filter || undefined);
  const invalidate = useInvalidatePortfolio();
  const remove = useMutation({
    mutationFn: api.deleteTransaction,
    onSuccess: () => {
      invalidate();
      setRemoving(null);
    },
  });
  const query = search.trim().toLowerCase();
  const results = data?.filter((tx) =>
    [tx.category, tx.note, tx.location, tx.amount_usd].some((value) => value?.toLowerCase().includes(query)),
  );

  return (
    <div className="space-y-5">
      <div className="page-title">
        <h1>История операций</h1>
        <label className="search-box">
          <Search size={17} />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск в последних 150 записях"
            aria-label="Поиск в последних 150 записях"
          />
        </label>
      </div>
      <div className="filters no-scrollbar">
        {filters.map(([type, label]) => (
          <button key={type} aria-pressed={type === filter} onClick={() => setFilter(type)}>
            {label}
          </button>
        ))}
      </div>
      <section className="panel">
        {results?.map((tx) => (
          <TransactionRow
            key={tx.id}
            tx={tx}
            onDelete={() => {
              remove.reset();
              setRemoving(tx);
            }}
          />
        ))}
        {!results?.length && (
          <p className="unavailable">
            {isError
              ? 'История недоступна'
              : !data
                ? 'Загрузка…'
                : filter || query
                  ? 'Нет операций по этим условиям'
                  : 'Здесь появится ваша первая операция.'}
          </p>
        )}
      </section>
      <BottomSheet open={!!removing} title="Удалить запись?" onClose={() => setRemoving(null)}>
        {removing && (
          <>
            <p>
              {removing.category} · {formatUsd(removing.amount_usd)} · {formatDateShort(removing.occurred_at)}
            </p>
            {remove.isError && <p className="loss mt-3">{remove.error.message}</p>}
            <div className="flex gap-3 mt-5">
              <button className="primary" onClick={() => setRemoving(null)}>
                Отмена
              </button>
              <button
                className="loss px-4"
                disabled={remove.isPending}
                onClick={() => remove.mutate(removing.id)}
              >
                Удалить
              </button>
            </div>
          </>
        )}
      </BottomSheet>
    </div>
  );
}
