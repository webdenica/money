import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Coins, Landmark, Sparkles, Trash2 } from 'lucide-react';
import type { Transaction } from '../../entities/types';
import { formatCoinQty, formatDateShort, formatUsd } from '../../shared/utils/format';

const visuals = {
  income: [ArrowDownLeft, 'income', '+'],
  expense: [ArrowUpRight, 'expense', '−'],
  transfer: [ArrowLeftRight, 'transfer', ''],
  crypto_buy: [Coins, 'crypto', ''],
  crypto_sell: [Coins, 'crypto', ''],
  deposit_open: [Landmark, 'transfer', ''],
  deposit_extend: [Landmark, 'income', '+'],
  deposit_withdraw: [Landmark, 'income', '+'],
  staking_accrual: [Sparkles, 'income', '+'],
} as const;

interface TransactionRowProps {
  tx: Transaction;
  hidden?: boolean;
  onDelete?: () => void;
}

export function TransactionRow({ tx, hidden, onDelete }: TransactionRowProps) {
  const [Icon, kind, sign] = visuals[tx.tx_type];
  const extra = [tx.note || tx.location, tx.coin_quantity && `${formatCoinQty(tx.coin_quantity)} монет`]
    .filter(Boolean)
    .join(' · ');
  return (
    <div className="money-row">
      <span className={`tx-icon ${kind}`}>
        <Icon size={21} />
      </span>
      <div className="row-copy">
        <strong>{tx.category}</strong>
        <small>
          {formatDateShort(tx.occurred_at)}
          {!hidden && extra && ` · ${extra}`}
        </small>
      </div>
      <b className={sign === '+' ? 'gain' : ''}>{hidden ? '••••' : sign + formatUsd(tx.amount_usd)}</b>
      {onDelete && (
        <button className="round delete-tx" onClick={onDelete} aria-label={`Удалить: ${tx.category}`}>
          <Trash2 size={16} />
        </button>
      )}
    </div>
  );
}
