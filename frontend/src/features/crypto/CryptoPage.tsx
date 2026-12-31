import { useMemo, useState } from 'react';
import { MapPin, Pencil, Plus, RefreshCw, SlidersHorizontal } from 'lucide-react';
import type { Holding } from '../../entities/types';
import { CoinBadge } from '../../shared/components/CoinBadge';
import {
  useCoins,
  useHoldings,
  useSyncPrices,
} from '../../shared/hooks/usePortfolioQueries';
import {
  formatCoinPrice,
  formatCoinQty,
  formatPct,
  formatRelativeSync,
  formatSignedUsd,
  formatUsd,
  num,
} from '../../shared/utils/format';
import { CoinPriceSettingsSheet } from './CoinPriceSettingsSheet';
import { HoldingModal } from './HoldingModal';

export function CryptoPage() {
  const { data: coins = [] } = useCoins();
  const { data: holdings = [] } = useHoldings();
  const syncPrices = useSyncPrices();

  const [locationFilter, setLocationFilter] = useState<string>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Holding | null>(null);
  const [preselectedCoinId, setPreselectedCoinId] = useState<number | null>(null);
  const [priceSettingsOpen, setPriceSettingsOpen] = useState(false);

  const locations = useMemo(() => {
    const set = new Set(holdings.map((h) => h.location));
    return ['ALL', ...Array.from(set)];
  }, [holdings]);

  const filtered = useMemo(
    () =>
      locationFilter === 'ALL'
        ? holdings
        : holdings.filter((h) => h.location === locationFilter),
    [holdings, locationFilter],
  );

  const totalUsd = useMemo(
    () => filtered.reduce((acc, h) => acc + num(h.value_usd), 0),
    [filtered],
  );
  const totalPnl = useMemo(
    () => filtered.reduce((acc, h) => acc + num(h.pnl_usd), 0),
    [filtered],
  );

  const lastSyncIso = coins.find((c) => c.price_updated_at)?.price_updated_at ?? null;

  return (
    <div className="space-y-5">
      {/* Header Summary Card */}
      <section className="glass-card rounded-3xl p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs text-slate-400">Спот-криптопортфель</p>
            <h1 className="text-3xl font-extrabold text-white tabular-nums mt-0.5">
              {formatUsd(totalUsd)}
            </h1>
            <p
              className={`text-xs font-medium tabular-nums mt-1 ${
                totalPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              PnL от роста монет: {formatSignedUsd(totalPnl)}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPriceSettingsOpen(true)}
              aria-label="Настройки курсов"
              className="rounded-2xl bg-slate-800 hover:bg-slate-700 p-2.5 text-slate-300 transition"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => syncPrices.mutate()}
              disabled={syncPrices.isPending}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-violet-500/20 hover:bg-violet-500/30 border border-violet-500/40 px-3 py-2 text-xs font-medium text-violet-200 transition"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncPrices.isPending ? 'animate-spin' : ''}`} />
              Курсы
            </button>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400">
          <span>Автообновление каждые 4 часа</span>
          <span>{formatRelativeSync(lastSyncIso)}</span>
        </div>
      </section>

      {/* Location Filter Pills */}
      {locations.length > 2 && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {locations.map((loc) => (
            <button
              key={loc}
              type="button"
              onClick={() => setLocationFilter(loc)}
              className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                locationFilter === loc
                  ? 'bg-violet-500 text-white'
                  : 'bg-slate-800/80 text-slate-400 hover:text-white'
              }`}
            >
              {loc === 'ALL' ? 'Все места' : loc}
            </button>
          ))}
        </div>
      )}

      {/* User Holdings */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-200">Мои монеты ({filtered.length})</h2>
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setPreselectedCoinId(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1 rounded-xl bg-violet-500 hover:bg-violet-400 px-3 py-1.5 text-xs font-semibold text-white transition"
          >
            <Plus className="h-3.5 w-3.5" />
            Добавить монету
          </button>
        </div>

        {filtered.length === 0 ? (
          <div className="glass-card rounded-2xl p-5 text-center space-y-2">
            <p className="text-sm text-slate-300">Пока нет добавленных монет</p>
            <p className="text-xs text-slate-400">
              Нажмите на любую монету ниже из вашего списка или кнопку «Добавить монету»
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filtered.map((h) => {
              const change24 = num(h.price_change_24h_pct);
              const pnl = num(h.pnl_usd);
              return (
                <div key={h.id} className="glass-card rounded-2xl p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <CoinBadge symbol={h.coin_symbol} color={h.coin_color} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-bold text-white">{h.coin_symbol}</p>
                          <span className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                            <MapPin className="h-3 w-3 text-violet-400" />
                            {h.location}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 tabular-nums mt-0.5">
                          {formatCoinQty(h.quantity)} {h.coin_symbol} · {formatCoinPrice(h.current_price_usd)}
                          <span
                            className={`ml-1.5 ${change24 >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}
                          >
                            ({formatPct(change24)})
                          </span>
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setEditing(h);
                        setModalOpen(true);
                      }}
                      aria-label="Редактировать"
                      className="rounded-xl p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between rounded-xl bg-slate-900/70 px-3 py-2 text-xs">
                    <div>
                      <span className="text-slate-400">Стоимость</span>
                      <p className="text-sm font-bold text-white tabular-nums">{formatUsd(h.value_usd)}</p>
                    </div>
                    <div className="text-right">
                      <span className="text-slate-400">Прибыль / убыток</span>
                      <p
                        className={`text-sm font-bold tabular-nums ${
                          pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {formatSignedUsd(pnl)} ({formatPct(h.pnl_pct)})
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Preloaded Coin Catalog Quick Add */}
      <section className="space-y-2.5">
        <h2 className="text-sm font-semibold text-slate-200">
          Быстро добавить из списка монет (нажмите на монету)
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
          {coins
            .filter((c) => c.symbol !== 'USDT')
            .map((coin) => {
              const ch = num(coin.price_change_24h_pct);
              return (
                <button
                  key={coin.id}
                  type="button"
                  onClick={() => {
                    setEditing(null);
                    setPreselectedCoinId(coin.id);
                    setModalOpen(true);
                  }}
                  className="glass-card rounded-2xl p-3 text-left flex items-center gap-2.5 hover:border-violet-500/40 active:scale-[0.98] transition"
                >
                  <CoinBadge symbol={coin.symbol} color={coin.color} size="sm" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">{coin.symbol}</p>
                    <p className="text-[11px] text-slate-400 tabular-nums truncate">
                      {formatCoinPrice(coin.current_price_usd)}
                    </p>
                    <p className={`text-[10px] tabular-nums ${ch >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {formatPct(ch)}
                    </p>
                  </div>
                </button>
              );
            })}
        </div>
      </section>

      <HoldingModal
        open={modalOpen}
        coins={coins}
        editing={editing}
        preselectedCoinId={preselectedCoinId}
        onClose={() => setModalOpen(false)}
      />
      <CoinPriceSettingsSheet
        open={priceSettingsOpen}
        coins={coins}
        onClose={() => setPriceSettingsOpen(false)}
      />
    </div>
  );
}
