import { useMemo, useState } from 'react';
import { MapPin, Pencil, Plus, Search, SlidersHorizontal } from 'lucide-react';
import type { Holding } from '../../entities/types';
import { AssetBanner } from '../../shared/components/AssetBanner';
import { CoinBadge } from '../../shared/components/CoinBadge';
import { useCoins, useHoldings } from '../../shared/hooks/usePortfolioQueries';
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
  const [search, setSearch] = useState('');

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
    () => (locationFilter === 'ALL' ? holdings : holdings.filter((h) => h.location === locationFilter)),
    [holdings, locationFilter],
  );

  const totalUsd = useMemo(() => filtered.reduce((acc, h) => acc + num(h.value_usd), 0), [filtered]);
  const totalPnl = useMemo(() => filtered.reduce((acc, h) => acc + num(h.pnl_usd), 0), [filtered]);

  const lastSyncIso = coins
    .map((c) => c.price_updated_at ?? '')
    .sort()
    .at(-1);
  const catalog = coins.filter(
    (c) => c.symbol !== 'USDT' && `${c.symbol} ${c.name}`.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <div className="space-y-5">
      <AssetBanner
        variant="crypto"
        amount={totalUsd}
        detail={
          <>
            От цены покупки <b className={totalPnl >= 0 ? 'gain' : 'loss'}>{formatSignedUsd(totalPnl)}</b>
          </>
        }
      >
        <button
          onClick={() => {
            setEditing(null);
            setPreselectedCoinId(null);
            setModalOpen(true);
          }}
        >
          <Plus size={17} />
          Добавить монету
        </button>
        <button onClick={() => setPriceSettingsOpen(true)}>
          <SlidersHorizontal size={16} />
          Настройки курсов
        </button>
      </AssetBanner>

      {/* Location Filter Pills */}
      {(locations.length > 2 || locationFilter !== 'ALL') && (
        <div className="filters no-scrollbar">
          {locations.map((loc) => (
            <button
              key={loc}
              type="button"
              onClick={() => setLocationFilter(loc)}
              aria-pressed={locationFilter === loc}
            >
              {loc === 'ALL' ? 'Все места' : loc}
            </button>
          ))}
        </div>
      )}

      {/* User Holdings */}
      <section className="space-y-3">
        <h2>
          Мои монеты <span className="text-slate-400">{filtered.length}</span>
        </h2>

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
                          <span className={`ml-1.5 ${change24 >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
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
      <section className="pt-3">
        <div className="page-title">
          <div>
            <h2 className="text-xl font-bold">Курсы монет</h2>
            <p className="text-xs text-slate-400 mt-1">{formatRelativeSync(lastSyncIso)} · Каждые 4 часа</p>
          </div>
          <label className="search-box">
            <Search size={17} />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Найти монету"
              aria-label="Найти монету"
            />
          </label>
        </div>
        {!catalog.length && <p className="unavailable">Монеты не найдены</p>}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {catalog.map((coin) => {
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
                title={`Добавить ${coin.symbol}`}
                className="glass-card rounded-2xl p-3 sm:p-4 text-left flex items-center gap-2.5"
              >
                <CoinBadge symbol={coin.symbol} color={coin.color} size="sm" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white truncate">{coin.symbol}</p>
                  <p className="text-xs text-slate-400 tabular-nums truncate">
                    {formatCoinPrice(coin.current_price_usd)}
                  </p>
                  <p className={`text-xs tabular-nums ${ch >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {formatPct(ch)}
                  </p>
                </div>
                <Plus size={16} className="ml-auto text-slate-400 hidden sm:block" />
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
