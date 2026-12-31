interface CoinBadgeProps {
  symbol: string;
  color: string;
  size?: 'sm' | 'md';
}

export function CoinBadge({ symbol, color, size = 'md' }: CoinBadgeProps) {
  const short = symbol.length > 4 ? symbol.slice(0, 4) : symbol;
  const dims = size === 'sm' ? 'h-8 w-8 text-[10px]' : 'h-10 w-10 text-xs';
  return (
    <div
      className={`${dims} shrink-0 rounded-2xl flex items-center justify-center font-bold tracking-tight text-white shadow-inner`}
      style={{
        background: `linear-gradient(135deg, ${color}CC, ${color}66)`,
        border: `1px solid ${color}99`,
      }}
    >
      {short}
    </div>
  );
}
