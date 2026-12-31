export function num(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === '') return 0;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function formatUsd(value: string | number | null | undefined, compact = false): string {
  const n = num(value);
  if (compact && Math.abs(n) >= 1_000_000) {
    return `$${(n / 1_000_000).toFixed(2)}M`;
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);
}

export function formatSignedUsd(value: string | number | null | undefined): string {
  const n = num(value);
  const abs = formatUsd(Math.abs(n));
  if (n > 0) return `+${abs}`;
  if (n < 0) return `-${abs}`;
  return abs;
}

export function formatCoinPrice(value: string | number | null | undefined): string {
  const n = num(value);
  if (n === 0) return '$0.00';
  if (n < 0.001) return `$${n.toFixed(6)}`;
  if (n < 1) return `$${n.toFixed(4)}`;
  return formatUsd(n);
}

export function formatCoinQty(value: string | number | null | undefined): string {
  const n = num(value);
  if (Math.abs(n) >= 1000) {
    return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(n);
  }
  if (Math.abs(n) >= 1) {
    return new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 }).format(n);
  }
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 }).format(n);
}

export function formatPct(value: string | number | null | undefined, signed = true): string {
  const n = num(value);
  const prefix = signed && n > 0 ? '+' : '';
  return `${prefix}${n.toFixed(2)}%`;
}

export function formatDateShort(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString('ru-RU', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatRelativeSync(iso: string | null | undefined): string {
  if (!iso) return 'Курсы ещё не обновлялись';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Обновлено только что';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `Обновлено ${mins} мин назад`;
  const hrs = Math.floor(mins / 60);
  return `Обновлено ${hrs} ч назад`;
}

export function toDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
