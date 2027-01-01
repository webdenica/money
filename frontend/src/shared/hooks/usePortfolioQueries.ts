import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/endpoints';

export const queryKeys = {
  accounts: ['accounts'] as const,
  coins: ['coins'] as const,
  holdings: ['holdings'] as const,
  yieldPositions: (includeClosed: boolean) => ['yieldPositions', includeClosed] as const,
  transactions: (txType?: string) => ['transactions', txType ?? 'all'] as const,
  analytics: (days: number) => ['analytics', days] as const,
  recurring: ['recurring'] as const,
  notificationEvents: ['notificationEvents'] as const,
};

export function useInvalidatePortfolio() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ['accounts'] });
    void qc.invalidateQueries({ queryKey: ['coins'] });
    void qc.invalidateQueries({ queryKey: ['holdings'] });
    void qc.invalidateQueries({ queryKey: ['yieldPositions'] });
    void qc.invalidateQueries({ queryKey: ['transactions'] });
    void qc.invalidateQueries({ queryKey: ['analytics'] });
    void qc.invalidateQueries({ queryKey: ['recurring'] });
    void qc.invalidateQueries({ queryKey: ['notificationEvents'] });
  };
}

export function useAccounts() {
  return useQuery({ queryKey: queryKeys.accounts, queryFn: api.getAccounts });
}

export function useCoins() {
  return useQuery({ queryKey: queryKeys.coins, queryFn: api.getCoins });
}

export function useHoldings() {
  return useQuery({ queryKey: queryKeys.holdings, queryFn: api.getHoldings });
}

export function useYieldPositions(includeClosed = false) {
  return useQuery({
    queryKey: queryKeys.yieldPositions(includeClosed),
    queryFn: () => api.getYieldPositions(includeClosed),
  });
}

export function useTransactions(txType?: string) {
  return useQuery({
    queryKey: queryKeys.transactions(txType),
    queryFn: () => api.getTransactions(150, txType),
  });
}

export function useAnalytics(days = 30) {
  return useQuery({
    queryKey: queryKeys.analytics(days),
    queryFn: () => api.getAnalyticsOverview(days),
  });
}

export function useRecurringExpenses() {
  return useQuery({
    queryKey: queryKeys.recurring,
    queryFn: api.getRecurringExpenses,
  });
}

export function useNotificationEvents(enabled = true) {
  return useQuery({
    queryKey: queryKeys.notificationEvents,
    queryFn: () => api.getNotificationEvents(40),
    enabled,
  });
}

export function useSyncPrices() {
  const invalidate = useInvalidatePortfolio();
  return useMutation({
    mutationFn: api.syncPrices,
    onSuccess: invalidate,
  });
}

export function useSyncStaking() {
  const invalidate = useInvalidatePortfolio();
  return useMutation({
    mutationFn: (forcePositionId?: number) => api.syncStaking(forcePositionId),
    onSuccess: invalidate,
  });
}
