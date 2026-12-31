import type { ReactNode } from 'react';
import { formatUsd } from '../utils/format';

interface AssetBannerProps {
  variant: 'crypto' | 'deposit';
  amount: number;
  detail: ReactNode;
  children: ReactNode;
}

export function AssetBanner({ variant, amount, detail, children }: AssetBannerProps) {
  const crypto = variant === 'crypto';
  return (
    <section className={`asset-banner ${variant}-banner`}>
      <svg className="asset-art" viewBox="0 0 460 240" aria-hidden="true">
        <defs>
          <linearGradient id="glass" x2="1" y2=".25">
            <stop stopColor="#dcd2ff" />
            <stop offset=".45" stopColor="#9575f7" />
            <stop offset=".5" stopColor="#d9c8ff" />
            <stop offset=".52" stopColor="#6442d3" />
            <stop offset="1" stopColor="#321c75" />
          </linearGradient>
          <linearGradient id="shine" x2=".6" y2="1">
            <stop stopColor="white" />
            <stop offset=".5" stopColor="#af95fc" />
            <stop offset="1" stopColor="#6346c6" />
          </linearGradient>
        </defs>
        <g transform="translate(230 120) rotate(-17)" fill="none" stroke="#d1c5ff">
          {[140, 175, 220, 275, 345, 430].map((r) => (
            <ellipse key={r} rx={r} ry={r * 0.35} opacity={34 / r} />
          ))}
          <circle cx="-175" r="5" fill="url(#shine)" />
          <circle cx="220" r="8" fill="url(#glass)" />
        </g>
        <g className="floating-object" stroke="#ebe6ff88" strokeLinejoin="round">
          {crypto ? (
            <g transform="translate(230 123) rotate(12)">
              <path d="M0-97 58 0 0 34-58 0Z" fill="url(#glass)" />
              <path d="M0-97V34L-58 0Z" fill="url(#shine)" />
              <path d="M-58 0 0-22 58 0 0 34Z" fill="#39209480" />
              <path d="M-58 13 0 48 58 13 0 94Z" fill="url(#glass)" />
              <path d="M-58 13 0 48V94Z" fill="url(#shine)" />
            </g>
          ) : (
            [48, 12, -24].map((offset) => (
              <g key={offset} transform={`translate(230 ${110 + offset})`}>
                <path d="M-92 0V19L0 64 92 19V0Z" fill="url(#glass)" />
                <path d="M-92 0 0-45 92 0 0 45Z" fill="url(#shine)" />
                <path d="M-70 0 0-34 70 0 0 34Z" fill="none" />
              </g>
            ))
          )}
        </g>
      </svg>
      <h1>{crypto ? 'Криптопортфель' : 'Вклады и стейкинг'}</h1>
      <div className="asset-value">{formatUsd(amount)}</div>
      <div className="asset-detail">{detail}</div>
      <div className="asset-tools">{children}</div>
    </section>
  );
}
