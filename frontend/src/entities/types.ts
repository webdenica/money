export type AccountType = 'main_wallet' | 'card' | 'usdt_wallet';

export interface Account {
  id: number;
  name: string;
  account_type: AccountType;
  location: string;
  currency: 'USD' | 'USDT';
  balance: string;
  is_default_main: boolean;
  card_last4: string | null;
  fx_fee_percent: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export type PriceSource = 'coingecko' | 'dexscreener' | 'manual' | 'fixed_usd';

export interface Coin {
  id: number;
  symbol: string;
  name: string;
  coingecko_id: string | null;
  binance_symbol: string | null;
  dexscreener_address: string | null;
  price_source: PriceSource;
  current_price_usd: string;
  price_change_24h_pct: string;
  manual_price_usd: string | null;
  price_updated_at: string | null;
  color: string;
  is_system: boolean;
}

export interface Holding {
  id: number;
  coin_id: number;
  coin_symbol: string;
  coin_name: string;
  coin_color: string;
  current_price_usd: string;
  price_change_24h_pct: string;
  price_updated_at: string | null;
  location: string;
  quantity: string;
  avg_buy_price_usd: string | null;
  value_usd: string;
  cost_basis_usd: string | null;
  pnl_usd: string;
  pnl_pct: string;
  notes: string | null;
  updated_at: string;
}

export interface YieldRateHistory {
  id: number;
  old_apy_percent: string;
  new_apy_percent: string;
  changed_at: string;
}

export interface YieldAccrualLog {
  id: number;
  event_type: 'daily_staking' | 'monthly_extend' | 'withdraw_payout' | string;
  amount_coin: string;
  amount_usd: string;
  apy_at_time: string;
  target_account_id: number | null;
  accrued_at: string;
}

export interface YieldPosition {
  id: number;
  name: string;
  position_type: 'deposit' | 'staking';
  coin_id: number;
  coin_symbol: string;
  coin_name: string;
  coin_color: string;
  current_price_usd: string;
  location: string;
  principal: string;
  principal_usd: string;
  accrued_profit: string;
  live_accrued_coin: string;
  live_accrued_usd: string;
  total_earned: string;
  total_earned_usd: string;
  apy_percent: string;
  accrual_period: 'monthly' | 'daily';
  auto_compound_daily: boolean;
  start_date: string;
  end_date: string | null;
  term_days: number | null;
  last_accrual_at: string;
  next_accrual_at: string | null;
  seconds_remaining: number | null;
  daily_reward_coin: string;
  daily_reward_usd: string;
  monthly_reward_coin: string;
  monthly_reward_usd: string;
  expected_term_profit_coin: string;
  expected_term_profit_usd: string;
  expected_total_payout_coin: string;
  expected_total_payout_usd: string;
  status: 'active' | 'closed';
  notes: string | null;
  rate_history: YieldRateHistory[];
  accrual_logs: YieldAccrualLog[];
}

export interface Transaction {
  id: number;
  tx_type:
    | 'income'
    | 'expense'
    | 'transfer'
    | 'crypto_buy'
    | 'crypto_sell'
    | 'deposit_open'
    | 'deposit_extend'
    | 'deposit_withdraw'
    | 'staking_accrual';
  amount_usd: string;
  category: string;
  source_account_id: number | null;
  target_account_id: number | null;
  coin_id: number | null;
  coin_quantity: string | null;
  unit_price_usd: string | null;
  holding_id: number | null;
  yield_position_id: number | null;
  location: string | null;
  note: string | null;
  occurred_at: string;
  created_at: string;
}

export interface DashboardSummary {
  total_usd: string;
  main_wallet_usd: string;
  card_usd: string;
  usdt_wallet_usd: string;
  deposits_usd: string;
  staking_usd: string;
  crypto_spot_usd: string;
  live_deposit_profit_usd: string;
  live_staking_profit_usd: string;
  crypto_unrealized_pnl_usd: string;
  total_passive_monthly_usd: string;
  total_passive_daily_usd: string;
  last_price_sync_at: string | null;
}

export interface AllocationItem {
  label: string;
  value_usd: string;
  percent: string;
  color: string;
}

export interface ProfitSourceBar {
  key: string;
  label: string;
  profit_usd: string;
  color: string;
  subtitle: string;
}

export interface SnapshotPoint {
  recorded_at: string;
  total_usd: string;
  accounts_usd: string;
  deposits_usd: string;
  staking_usd: string;
  crypto_spot_usd: string;
  deposit_profit_usd: string;
  staking_profit_usd: string;
  crypto_pnl_usd: string;
  income_net_usd: string;
}

export interface CashflowDay {
  date: string;
  income_usd: string;
  expense_usd: string;
  net_usd: string;
}

export interface CoinPnlItem {
  symbol: string;
  name: string;
  color: string;
  value_usd: string;
  pnl_usd: string;
  pnl_pct: string;
}

export interface AnalyticsOverview {
  summary: DashboardSummary;
  profit_by_source: ProfitSourceBar[];
  allocation_by_category: AllocationItem[];
  allocation_by_location: AllocationItem[];
  history: SnapshotPoint[];
  cashflow_daily: CashflowDay[];
  expense_categories: AllocationItem[];
  coin_pnl: CoinPnlItem[];
}

export interface PriceSyncResult {
  updated_count: number;
  failed_symbols: string[];
  synced_at: string;
}

export interface StakingSyncResult {
  processed_positions: number;
  total_days_accrued: number;
  total_profit_usd: string;
  synced_at: string;
}

export type RecurringKind = 'subscription' | 'bill';

export interface RecurringExpense {
  id: number;
  name: string;
  kind: RecurringKind;
  category: string;
  amount: string;
  currency: string;
  estimated_usd: string;
  account_id: number;
  account_name: string;
  account_type: AccountType;
  card_last4: string | null;
  billing_day: number;
  next_charge_date: string;
  last_charged_at: string | null;
  is_active: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface RecurringSummary {
  items: RecurringExpense[];
  active_count: number;
  total_monthly_usd: string;
}

export interface RecurringProcessResult {
  processed_count: number;
  total_charged_usd: string;
  synced_at: string;
}

export interface NotificationEvent {
  id: number;
  source_package: string;
  title: string;
  body: string;
  card_last4: string | null;
  merchant: string | null;
  original_amount: string | null;
  original_currency: string | null;
  fx_rate_to_usd: string | null;
  fx_fee_percent: string;
  amount_usd: string | null;
  account_id: number | null;
  account_name: string | null;
  transaction_id: number | null;
  status: 'recorded' | 'duplicate' | 'unmatched_card' | 'ignored' | 'parse_error' | string;
  status_reason: string | null;
  notified_at: string;
  created_at: string;
}

export interface NotificationIngestResult {
  status: string;
  reason: string | null;
  card_last4: string | null;
  merchant: string | null;
  category: string | null;
  tx_type: string | null;
  original_amount: string | null;
  original_currency: string | null;
  fx_rate_to_usd: string | null;
  fx_fee_percent: string;
  amount_usd: string | null;
  account_id: number | null;
  account_name: string | null;
  transaction_id: number | null;
  event_id: number | null;
}
