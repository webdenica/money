import type {
  Account,
  AccountType,
  AnalyticsOverview,
  Coin,
  Holding,
  NotificationEvent,
  NotificationIngestResult,
  PriceSource,
  PriceSyncResult,
  RecurringExpense,
  RecurringKind,
  RecurringProcessResult,
  RecurringSummary,
  StakingSyncResult,
  Transaction,
  YieldPosition,
} from '../../entities/types';
import { apiRequest } from './client';

export const api = {
  health: () => apiRequest<{ status: string; currency: string }>('/health'),

  // Accounts
  getAccounts: () => apiRequest<Account[]>('/accounts'),
  createAccount: (body: {
    name: string;
    account_type: AccountType;
    location: string;
    balance: string;
    is_default_main?: boolean;
    card_last4?: string | null;
    fx_fee_percent?: string;
    notes?: string;
  }) => apiRequest<Account>('/accounts', { method: 'POST', body: JSON.stringify(body) }),
  updateAccount: (
    id: number,
    body: Partial<{
      name: string;
      location: string;
      balance: string;
      is_default_main: boolean;
      card_last4: string | null;
      fx_fee_percent: string;
      notes: string;
    }>,
  ) => apiRequest<Account>(`/accounts/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteAccount: (id: number) => apiRequest<void>(`/accounts/${id}`, { method: 'DELETE' }),

  // Coins & Holdings
  getCoins: () => apiRequest<Coin[]>('/coins'),
  createCoin: (body: {
    symbol: string;
    name: string;
    coingecko_id?: string;
    price_source: PriceSource;
    current_price_usd: string;
    color?: string;
  }) => apiRequest<Coin>('/coins', { method: 'POST', body: JSON.stringify(body) }),
  updateCoinPriceConfig: (
    coinId: number,
    body: {
      price_source?: PriceSource;
      manual_price_usd?: string;
      coingecko_id?: string;
      dexscreener_address?: string;
    },
  ) =>
    apiRequest<Coin>(`/coins/${coinId}/price-config`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  syncPrices: () => apiRequest<PriceSyncResult>('/coins/sync-prices', { method: 'POST' }),

  getHoldings: () => apiRequest<Holding[]>('/holdings'),
  createHolding: (body: {
    coin_id: number;
    location: string;
    quantity: string;
    avg_buy_price_usd?: string | null;
    notes?: string;
  }) => apiRequest<Holding>('/holdings', { method: 'POST', body: JSON.stringify(body) }),
  updateHolding: (
    id: number,
    body: Partial<{
      location: string;
      quantity: string;
      avg_buy_price_usd: string | null;
      notes: string;
    }>,
  ) => apiRequest<Holding>(`/holdings/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteHolding: (id: number) => apiRequest<void>(`/holdings/${id}`, { method: 'DELETE' }),

  // Deposits & Staking
  getYieldPositions: (includeClosed = false) =>
    apiRequest<YieldPosition[]>(`/yield-positions?include_closed=${includeClosed}`),
  createYieldPosition: (body: {
    name: string;
    position_type: 'deposit' | 'staking';
    coin_id: number;
    location: string;
    principal: string;
    apy_percent: string;
    accrual_period?: 'monthly' | 'daily';
    auto_compound_daily?: boolean;
    start_date?: string;
    end_date?: string | null;
    term_days?: number | null;
    deduct_from_account_id?: number | null;
    notes?: string;
  }) => apiRequest<YieldPosition>('/yield-positions', { method: 'POST', body: JSON.stringify(body) }),
  updateYieldPosition: (
    id: number,
    body: Partial<{
      name: string;
      location: string;
      principal: string;
      apy_percent: string;
      end_date: string;
      term_days: number;
      auto_compound_daily: boolean;
      notes: string;
    }>,
  ) =>
    apiRequest<YieldPosition>(`/yield-positions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  extendDeposit: (
    id: number,
    body: {
      payout_mode: 'to_account' | 'compound';
      target_account_id?: number | null;
      profit_coin?: string | null;
      use_expected_term_profit?: boolean;
      new_end_date?: string | null;
      extend_days?: number | null;
      new_apy_percent?: string | null;
    },
  ) =>
    apiRequest<YieldPosition>(`/yield-positions/${id}/extend`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  withdrawDeposit: (
    id: number,
    body: {
      destination: 'account' | 'holding';
      target_account_id?: number | null;
      holding_location?: string | null;
      include_profit: boolean;
      profit_coin?: string | null;
    },
  ) =>
    apiRequest<YieldPosition>(`/yield-positions/${id}/withdraw`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  syncStaking: (forcePositionId?: number) =>
    apiRequest<StakingSyncResult>(
      forcePositionId
        ? `/yield-positions/sync-staking?force_position_id=${forcePositionId}`
        : '/yield-positions/sync-staking',
      { method: 'POST' },
    ),
  deleteYieldPosition: (id: number) =>
    apiRequest<void>(`/yield-positions/${id}`, { method: 'DELETE' }),

  // Transactions
  getTransactions: (limit = 100, txType?: string) =>
    apiRequest<Transaction[]>(
      txType
        ? `/transactions?limit=${limit}&tx_type=${encodeURIComponent(txType)}`
        : `/transactions?limit=${limit}`,
    ),
  recordIncomeExpense: (body: {
    tx_type: 'income' | 'expense';
    account_id: number;
    amount_usd: string;
    category: string;
    note?: string;
    occurred_at?: string;
  }) =>
    apiRequest<Transaction>('/transactions/income-expense', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  recordTransfer: (body: {
    source_account_id: number;
    target_account_id: number;
    amount_usd: string;
    note?: string;
    occurred_at?: string;
  }) =>
    apiRequest<Transaction>('/transactions/transfer', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  recordCryptoTrade: (body: {
    side: 'buy' | 'sell';
    account_id: number;
    coin_id: number;
    amount_usd: string;
    coin_quantity?: string | null;
    unit_price_usd?: string | null;
    location: string;
    note?: string;
    occurred_at?: string;
  }) =>
    apiRequest<Transaction>('/transactions/crypto-trade', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  deleteTransaction: (id: number) => apiRequest<void>(`/transactions/${id}`, { method: 'DELETE' }),

  // Analytics
  getAnalyticsOverview: (days = 30) =>
    apiRequest<AnalyticsOverview>(`/analytics/overview?days=${days}`),

  // Automation: Recurring Expenses & Card Notification Sync
  getRecurringExpenses: () => apiRequest<RecurringSummary>('/automation/recurring'),
  createRecurringExpense: (body: {
    name: string;
    kind: RecurringKind;
    category: string;
    amount: string;
    currency: string;
    account_id: number;
    billing_day: number;
    next_charge_date?: string | null;
    is_active?: boolean;
    notes?: string | null;
  }) => apiRequest<RecurringExpense>('/automation/recurring', { method: 'POST', body: JSON.stringify(body) }),
  updateRecurringExpense: (
    id: number,
    body: Partial<{
      name: string;
      kind: RecurringKind;
      category: string;
      amount: string;
      currency: string;
      account_id: number;
      billing_day: number;
      next_charge_date: string;
      is_active: boolean;
      notes: string | null;
    }>,
  ) => apiRequest<RecurringExpense>(`/automation/recurring/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteRecurringExpense: (id: number) =>
    apiRequest<void>(`/automation/recurring/${id}`, { method: 'DELETE' }),
  chargeRecurringNow: (id: number) =>
    apiRequest<RecurringExpense>(`/automation/recurring/${id}/charge-now`, { method: 'POST' }),
  processDueRecurring: () =>
    apiRequest<RecurringProcessResult>('/automation/recurring/process-due', { method: 'POST' }),
  previewCardNotification: (body: {
    source_package?: string;
    title: string;
    body: string;
  }) =>
    apiRequest<NotificationIngestResult>('/automation/notification-preview', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  ingestCardNotification: (body: {
    source_package?: string;
    title: string;
    body: string;
    notified_at?: string;
    event_id?: string;
  }) =>
    apiRequest<NotificationIngestResult>('/automation/notification-ingest', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getNotificationEvents: (limit = 40) =>
    apiRequest<NotificationEvent[]>(`/automation/notification-events?limit=${limit}`),
};
