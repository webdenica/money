import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { DashboardSummary } from '../../entities/types';
import { formatUsd, num } from '../../shared/utils/format';

interface AllocationProps {
  summary?: DashboardSummary;
  hidden: boolean;
  onNavigate: (tab: 'crypto' | 'deposits' | 'analytics') => void;
  onAccounts: () => void;
}

export function Allocation({ summary, hidden, onNavigate, onAccounts }: AllocationProps) {
  const [selected, setSelected] = useState<number | null>(null);
  const items = [
    {
      name: 'Счета',
      color: '#b59aff',
      action: onAccounts,
      value: num(summary?.main_wallet_usd) + num(summary?.card_usd) + num(summary?.usdt_wallet_usd),
    },
    {
      name: 'Крипта',
      color: '#79c0ff',
      action: () => onNavigate('crypto'),
      value: num(summary?.crypto_spot_usd),
    },
    {
      name: 'Вклады',
      color: '#63e2bf',
      action: () => onNavigate('deposits'),
      value: num(summary?.deposits_usd),
    },
    {
      name: 'Стейкинг',
      color: '#ffb981',
      action: () => onNavigate('deposits'),
      value: num(summary?.staking_usd),
    },
  ];
  const total = num(summary?.total_usd);
  const empty = total <= 0 || items.some((item) => item.value < 0);
  const active = selected === null ? null : items[selected];
  const share =
    active && !empty
      ? ((active.value / total) * 100).toLocaleString('ru', { maximumFractionDigits: 1 })
      : '100';

  return (
    <section className="panel allocation">
      <div className="panel-head">
        <h2>Структура капитала</h2>
        <button className="round" aria-label="Открыть аналитику" onClick={() => onNavigate('analytics')}>
          <ArrowUpRight size={19} />
        </button>
      </div>
      <div className="breakdown">
        <div className="dial">
          <svg viewBox="0 0 200 200" aria-hidden="true">
            <defs>
              <linearGradient id="dial-empty" x2="1" y2="1">
                <stop stopColor="#ac95f1" />
                <stop offset=".48" stopColor="#565077" />
                <stop offset="1" stopColor="#302b49" />
              </linearGradient>
              <mask id="dial-grooves">
                {Array.from({ length: 100 }, (_, i) => (
                  <path
                    key={i}
                    d="M160 100 L200 100 L200 104.8 L160 102.88Z"
                    fill="white"
                    transform={`rotate(${i * 3.6} 100 100)`}
                  />
                ))}
              </mask>
            </defs>
            <g transform="rotate(-90 100 100)" mask="url(#dial-grooves)">
              {empty ? (
                <circle cx="100" cy="100" r="80" fill="none" strokeWidth="29" stroke="url(#dial-empty)" />
              ) : (
                items.map((item, index) => {
                  if (!item.value) return null;
                  const start = items.slice(0, index).reduce((sum, part) => sum + part.value, 0);
                  const length = (item.value / total) * 100;
                  return (
                    <circle
                      key={item.name}
                      cx="100"
                      cy="100"
                      r="80"
                      fill="none"
                      pathLength="100"
                      stroke={item.color}
                      strokeWidth={selected === index ? 37 : 29}
                      opacity={!active || active === item ? 1 : 0.28}
                      strokeDasharray={`${length === 100 ? 100 : length - Math.min(0.6, length / 4)} 100`}
                      strokeDashoffset={(-start / total) * 100}
                      onPointerEnter={() => setSelected(index)}
                      onPointerLeave={() => setSelected(null)}
                    />
                  );
                })
              )}
            </g>
          </svg>
          <div className="dial-label">
            <strong>{empty ? (total === 0 && summary ? '0%' : '—') : `${share}%`}</strong>
            <span>{active?.name ?? 'Всего'}</span>
          </div>
        </div>
        <div className="legend">
          {items.map((item, index) => (
            <button
              key={item.name}
              onClick={item.action}
              onMouseEnter={() => setSelected(index)}
              onMouseLeave={() => setSelected(null)}
              onFocus={() => setSelected(index)}
              onBlur={() => setSelected(null)}
            >
              <i style={{ background: item.color }} />
              {item.name}
              <b>{hidden ? '••••' : summary ? formatUsd(item.value) : '—'}</b>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
