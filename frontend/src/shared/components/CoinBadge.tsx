interface CoinBadgeProps {
  symbol: string;
  color: string;
  size?: 'sm' | 'md';
}

export function CoinBadge({ symbol, color, size = 'md' }: CoinBadgeProps) {
  const dims = size === 'sm' ? 'h-9 w-9 text-[10px]' : 'h-10 w-10 text-[11px]';
  const symbols: Record<string, string> = { BTC: '₿', XRP: '✕', DOGE: 'Ð' };
  return (
    <span
      aria-hidden="true"
      className={`${dims} shrink-0 rounded-full flex items-center justify-center font-extrabold tracking-tight text-white`}
      style={{
        background: `linear-gradient(135deg, ${color}, ${color}88)`,
        boxShadow: 'inset 0 1px 2px #ffffff55, inset 0 -2px 6px #0002',
      }}
    >
      {symbol === 'ETH' ? (
        <svg width="23" height="26" viewBox="0 0 20 28" fill="currentColor">
          <path d="M10 0 1 14l9 5 9-5ZM1 16l9 12 9-12-9 5Z" />
          <path d="M10 0V19l9-5ZM10 21v7l9-12Z" fill="#29296966" />
        </svg>
      ) : symbol === 'SOL' ? (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
          <path d="M5 3H23L19 7H1ZM1 10H19L23 14H5ZM5 17H23L19 21H1Z" />
        </svg>
      ) : symbols[symbol] ? (
        <span className="text-xl">{symbols[symbol]}</span>
      ) : (
        symbol.slice(0, 4)
      )}
    </span>
  );
}
