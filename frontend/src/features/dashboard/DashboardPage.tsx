import { useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BellRing,
  CalendarClock,
  ChevronRight,
  Coins,
  CreditCard,
  Eye,
  EyeOff,
  Landmark,
  Plus,
  ReceiptText,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { Account } from '../../entities/types';
import { CoinBadge } from '../../shared/components/CoinBadge';
import { CountdownTimer } from '../../shared/components/CountdownTimer';
import {
  useAccounts,
  useAnalytics,
  useHoldings,
  useRecurringExpenses,
  useTransactions,
  useYieldPositions,
} from '../../shared/hooks/usePortfolioQueries';
import { formatCoinQty, formatSignedUsd, formatUsd, num } from '../../shared/utils/format';
import type { AutomationTab } from '../automation/AutomationSheet';
import type { QuickOpMode } from '../transactions/QuickOperationSheet';
import { TransactionRow } from '../transactions/TransactionRow';
import { AccountModal } from './AccountModal';
import { Allocation } from './Allocation';
import './dashboard.css';

interface DashboardPageProps {
  onOpenQuickOp: (mode: QuickOpMode) => void;
  onNavigate: (tab: 'crypto' | 'deposits' | 'analytics' | 'history') => void;
  onOpenAutomation: (tab: AutomationTab) => void;
}

const actions = [
  ['income', 'Доход', ArrowDownLeft],
  ['expense', 'Расход', ArrowUpRight],
  ['transfer', 'Перевод', ArrowLeftRight],
  ['crypto', 'Обмен', Coins],
] as const;

function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}.${parts[1]}`;
}

function AccountArt({ type }: { type: Account['account_type'] }) {
  return (
    <span aria-hidden="true" className={`account-art ${type}`}>
      {type === 'card' ? (
        <CreditCard size={21} />
      ) : type === 'main_wallet' ? (
        <Wallet size={21} />
      ) : (
        <svg width="23" height="23" viewBox="0 0 24 24" fill="currentColor">
          <path d="M4.5 3h15v3.6H14V20h-4V6.6H4.5z" />
          <ellipse cx="12" cy="11.5" rx="10" ry="2" fill="none" stroke="currentColor" strokeWidth="1.3" />
        </svg>
      )}
    </span>
  );
}

export function DashboardPage({ onOpenQuickOp, onNavigate, onOpenAutomation }: DashboardPageProps) {
  const { data: analytics } = useAnalytics(30);
  const accounts = useAccounts();
  const positions = useYieldPositions(false);
  const { data: holdings = [] } = useHoldings();
  const transactions = useTransactions();
  const recurring = useRecurringExpenses();
  const accountPanel = useRef<HTMLElement>(null);
  const [editing, setEditing] = useState<Account | 'new' | null>(null);
  const [hidden, setHidden] = useState(() => sessionStorage.getItem('hideOverview') === '1');
  const summary = analytics?.summary;
  const profit =
    num(summary?.live_deposit_profit_usd) +
    num(summary?.live_staking_profit_usd) +
    num(summary?.crypto_unrealized_pnl_usd);
  const [whole, cents] = formatUsd(summary?.total_usd).split('.');
  const mask = (value: string) => (hidden ? '••••' : value);
  const activeRecurring = (recurring.data?.items ?? []).filter((r) => r.is_active);

  return (
    <div className="dashboard">
      <section
        className="horizon"
        onPointerMove={(event) => {
          if (event.pointerType !== 'mouse') return;
          const hero = event.currentTarget;
          const bounds = hero.getBoundingClientRect();
          hero.style.setProperty('--pan-x', `${(0.5 - (event.clientX - bounds.left) / bounds.width) * 14}px`);
          hero.style.setProperty('--pan-y', `${(0.5 - (event.clientY - bounds.top) / bounds.height) * 8}px`);
        }}
        onPointerLeave={(event) => {
          event.currentTarget.style.removeProperty('--pan-x');
          event.currentTarget.style.removeProperty('--pan-y');
        }}
      >
        <div className="sky" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
          <i />
        </div>
        <div className="balance-label">
          Общий капитал
          <button
            onClick={() => {
              setHidden(!hidden);
              sessionStorage.setItem('hideOverview', hidden ? '0' : '1');
            }}
            aria-label={hidden ? 'Показать суммы на обзоре' : 'Скрыть суммы на обзоре'}
          >
            {hidden ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        <h1 className={whole.length > 10 ? 'large-number' : ''}>
          {hidden ? (
            '••••••'
          ) : summary ? (
            <>
              {whole}
              <span>.{cents}</span>
            </>
          ) : (
            '—'
          )}
        </h1>
        <div className="metrics">
          <button
            onClick={() => onNavigate('analytics')}
            title="Вклады, стейкинг и изменение стоимости монет"
          >
            Прибыль
            <b className={profit < 0 ? 'loss' : 'gain'}>
              {profit < 0 ? <TrendingDown size={17} /> : <TrendingUp size={17} />}
              {summary ? mask(formatSignedUsd(profit)) : '—'}
            </b>
          </button>
          <button onClick={() => onNavigate('deposits')}>
            Пассивный доход
            <b>
              {summary ? mask(formatUsd(summary.total_passive_monthly_usd)) : '—'}
              <span>/ мес</span>
            </b>
          </button>
        </div>
        <div className="quick-actions">
          {actions.map(([mode, label, Icon]) => (
            <button key={mode} className={mode} onClick={() => onOpenQuickOp(mode)}>
              <Icon size={20} />
              {label}
            </button>
          ))}
        </div>
      </section>
      <section className="panel accounts" ref={accountPanel} tabIndex={-1}>
        <div className="panel-head">
          <h2>Мои счета</h2>
          <button
            className="round"
            aria-label="Добавить счёт"
            title="Добавить счёт"
            onClick={() => setEditing('new')}
          >
            <Plus size={20} />
          </button>
        </div>
        {accounts.data?.map((acc) => (
          <button
            key={acc.id}
            className="money-row"
            onClick={() => setEditing(acc)}
            title="Редактировать счёт"
          >
            <AccountArt type={acc.account_type} />
            <span className="row-copy">
              <strong>
                {acc.name}
                {acc.card_last4 ? ` ••${acc.card_last4}` : ''}
              </strong>
              <small>
                {acc.location} · {acc.currency}
                {acc.is_default_main && !/^основной/i.test(acc.name) && ' · Основной'}
              </small>
            </span>
            <b>{mask(formatUsd(acc.balance))}</b>
            <ChevronRight size={17} className="chevron" />
          </button>
        ))}
        {!accounts.data?.length && (
          <p className="unavailable">
            {accounts.isPending
              ? 'Загружаем счета…'
              : accounts.isError
                ? 'Счета недоступны'
                : 'Добавьте первый счёт кнопкой «+»'}
          </p>
        )}
      </section>
      <Allocation
        summary={summary}
        hidden={hidden}
        onNavigate={onNavigate}
        onAccounts={() => {
          accountPanel.current?.scrollIntoView({ block: 'center' });
          accountPanel.current?.focus({ preventScroll: true });
        }}
      />
      <section className="panel">
        <div className="panel-head">
          <h2>Последние операции</h2>
          <button className="more" onClick={() => onNavigate('history')}>
            Все <ChevronRight size={16} />
          </button>
        </div>
        {transactions.data?.slice(0, 4).map((tx) => <TransactionRow key={tx.id} tx={tx} hidden={hidden} />)}
        {transactions.data?.length === 0 && (
          <button className="empty-action" onClick={() => onOpenQuickOp('expense')}>
            <ReceiptText />
            <span>
              Операций пока нет<small>Записать первую операцию</small>
            </span>
          </button>
        )}
        {!transactions.data && (
          <p className="unavailable">{transactions.isError ? 'История недоступна' : 'Загрузка…'}</p>
        )}
      </section>
      <section className="panel">
        <div className="panel-head">
          <h2>Вклады и стейкинг</h2>
          <button className="more" onClick={() => onNavigate('deposits')}>
            Все <ChevronRight size={16} />
          </button>
        </div>
        {positions.data?.slice(0, 4).map((pos) => {
          const staking = pos.position_type === 'staking';
          return (
            <button key={pos.id} className="position" onClick={() => onNavigate('deposits')}>
              <span className="money-row">
                <CoinBadge symbol={pos.coin_symbol} color={pos.coin_color} />
                <span className="row-copy">
                  <strong>{pos.name}</strong>
                  <small>
                    {pos.location} · {num(pos.apy_percent)}% годовых
                  </small>
                </span>
                <span className="row-value">
                  <b>{mask(formatUsd(pos.principal_usd))}</b>
                  <small className="gain">
                    {mask(formatSignedUsd(staking ? pos.daily_reward_usd : pos.expected_term_profit_usd))}
                    {staking ? ' / сут' : ' за срок'}
                  </small>
                </span>
              </span>
              <CountdownTimer
                compact
                targetIso={staking ? pos.next_accrual_at : pos.end_date}
                prefix={staking ? 'До начисления:' : 'Осталось:'}
                expiredLabel={staking ? 'Готово к начислению' : 'Срок завершён'}
              />
            </button>
          );
        })}
        {positions.data?.length === 0 && (
          <button className="empty-action" onClick={() => onNavigate('deposits')}>
            <Landmark />
            <span>
              Нет активных вкладов<small>Добавить вклад или стейкинг</small>
            </span>
          </button>
        )}
        {!positions.data && (
          <p className="unavailable">{positions.isError ? 'Вклады недоступны' : 'Загрузка…'}</p>
        )}
      </section>
      <section className="panel portfolio">
        <div className="panel-head">
          <h2>
            Подписки и автоучёт
            {recurring.data && num(recurring.data.total_monthly_usd) > 0 && (
              <span className="text-rose-400 font-semibold">
                · -{mask(formatUsd(recurring.data.total_monthly_usd))}/мес
              </span>
            )}
          </h2>
          <div className="flex items-center gap-2">
            <button className="more" onClick={() => onOpenAutomation('cards')}>
              <BellRing size={15} /> Карты
            </button>
            <button
              className="round"
              aria-label="Управлять подписками"
              title="Подписки и ежемесячные траты"
              onClick={() => onOpenAutomation('recurring')}
            >
              <Plus size={19} />
            </button>
          </div>
        </div>
        {activeRecurring.slice(0, 4).map((item) => (
          <button key={item.id} className="money-row" onClick={() => onOpenAutomation('recurring')}>
            <span aria-hidden="true" className="tx-icon crypto">
              <CalendarClock size={19} />
            </span>
            <span className="row-copy">
              <strong>{item.name}</strong>
              <small>
                {item.account_name}
                {item.card_last4 ? ` ••${item.card_last4}` : ''} · след. списание{' '}
                {formatShortDate(item.next_charge_date)}
              </small>
            </span>
            <span className="row-value">
              <b className="loss">-{mask(formatUsd(item.estimated_usd))}</b>
              <small>{item.billing_day}-го числа</small>
            </span>
          </button>
        ))}
        {activeRecurring.length === 0 && (
          <button className="empty-action" onClick={() => onOpenAutomation('recurring')}>
            <CalendarClock />
            <span>
              Аренда, подписки и автоучёт карт
              <small>Настроить ежемесячные списания и перехват Google Кошелька / RedotPay</small>
            </span>
          </button>
        )}
      </section>
      {holdings.length > 0 && (
        <section className="panel portfolio">
          <div className="panel-head">
            <h2>Криптопортфель</h2>
            <button className="more" onClick={() => onNavigate('crypto')}>
              Все монеты <ChevronRight size={16} />
            </button>
          </div>
          {holdings.slice(0, 6).map((h) => (
            <button key={h.id} className="money-row" onClick={() => onNavigate('crypto')}>
              <CoinBadge symbol={h.coin_symbol} color={h.coin_color} />
              <span className="row-copy">
                <strong>{h.coin_symbol}</strong>
                <small>
                  {mask(formatCoinQty(h.quantity))} · {h.location}
                </small>
              </span>
              <span className="row-value">
                <b>{mask(formatUsd(h.value_usd))}</b>
                <small className={num(h.pnl_usd) >= 0 ? 'gain' : 'loss'}>
                  {mask(formatSignedUsd(h.pnl_usd))}
                </small>
              </span>
            </button>
          ))}
        </section>
      )}
      <AccountModal
        open={editing !== null}
        editing={editing === 'new' ? null : editing}
        onClose={() => setEditing(null)}
      />
    </div>
  );
}
