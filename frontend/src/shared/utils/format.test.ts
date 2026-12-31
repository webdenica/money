import { describe, expect, it } from 'vitest';
import { formatCoinPrice, formatPct, formatSignedUsd, formatUsd } from './format';

describe('format utils (USD-only)', () => {
  it('formats USD amounts accurately', () => {
    expect(formatUsd('1250.5')).toBe('$1,250.50');
    expect(formatSignedUsd('42.1')).toBe('+$42.10');
    expect(formatSignedUsd('-19.99')).toBe('-$19.99');
  });

  it('formats micro-cap coin prices like BONK without losing precision', () => {
    expect(formatCoinPrice('0.000028')).toBe('$0.000028');
    expect(formatCoinPrice('0.4521')).toBe('$0.4521');
    expect(formatCoinPrice('3200.5')).toBe('$3,200.50');
  });

  it('formats percentages with signs', () => {
    expect(formatPct('12.345')).toBe('+12.35%');
    expect(formatPct('-4.2')).toBe('-4.20%');
  });
});
