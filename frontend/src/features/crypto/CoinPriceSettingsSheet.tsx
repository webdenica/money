import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { Coin, PriceSource } from '../../entities/types';
import { api } from '../../shared/api/endpoints';
import { BottomSheet } from '../../shared/components/BottomSheet';
import { CoinBadge } from '../../shared/components/CoinBadge';
import { useInvalidatePortfolio } from '../../shared/hooks/usePortfolioQueries';
import { formatCoinPrice } from '../../shared/utils/format';

interface CoinPriceSettingsSheetProps {
  open: boolean;
  coins: Coin[];
  onClose: () => void;
}

export function CoinPriceSettingsSheet({ open, coins, onClose }: CoinPriceSettingsSheetProps) {
  const invalidate = useInvalidatePortfolio();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [manualPrice, setManualPrice] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const selected = coins.find((c) => c.id === selectedId) ?? coins.find((c) => c.symbol === 'GRAM') ?? coins[0];

  const updateMutation = useMutation({
    mutationFn: (payload: { coinId: number; price_source: PriceSource; manual_price_usd?: string }) =>
      api.updateCoinPriceConfig(payload.coinId, {
        price_source: payload.price_source,
        manual_price_usd: payload.manual_price_usd,
      }),
    onSuccess: async () => {
      await api.syncPrices();
      invalidate();
      setStatusMsg('Источник цены обновлён и синхронизирован');
    },
  });

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Источники курсов монет"
      subtitle="Автообновление каждые 4 часа. Можно переключить GRAM (TON / Jetton) или задать цену вручную"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {coins.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setSelectedId(c.id);
                setManualPrice(c.manual_price_usd ?? c.current_price_usd);
                setStatusMsg(null);
              }}
              className={`rounded-xl px-2.5 py-1.5 text-xs font-medium border transition ${
                selected?.id === c.id
                  ? 'bg-sky-500/20 text-sky-200 border-sky-500/50'
                  : 'bg-slate-800/70 text-slate-400 border-slate-700/50 hover:text-white'
              }`}
            >
              {c.symbol}
            </button>
          ))}
        </div>

        {selected && (
          <div className="rounded-2xl bg-slate-900/90 border border-slate-700/70 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <CoinBadge symbol={selected.symbol} color={selected.color} size="sm" />
                <div>
                  <p className="text-sm font-semibold text-white">
                    {selected.symbol} · {selected.name}
                  </p>
                  <p className="text-xs text-slate-400">
                    Текущий курс: <span className="text-white font-medium">{formatCoinPrice(selected.current_price_usd)}</span>
                  </p>
                </div>
              </div>
              <span className="rounded-lg bg-slate-800 px-2 py-1 text-[11px] text-slate-300">
                {selected.price_source}
              </span>
            </div>

            {selected.symbol === 'GRAM' && (
              <div className="space-y-2">
                <p className="text-xs text-slate-400">Быстрый выбор источника для GRAM:</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      updateMutation.mutate({ coinId: selected.id, price_source: 'coingecko' })
                    }
                    className={`rounded-xl p-2.5 text-left text-xs border transition ${
                      selected.price_source === 'coingecko'
                        ? 'bg-sky-500/20 border-sky-500/50 text-sky-200'
                        : 'bg-slate-800/80 border-slate-700 text-slate-300'
                    }`}
                  >
                    <p className="font-semibold">Gram / Toncoin</p>
                    <p className="text-[11px] opacity-75">CoinGecko (TON)</p>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateMutation.mutate({ coinId: selected.id, price_source: 'dexscreener' })
                    }
                    className={`rounded-xl p-2.5 text-left text-xs border transition ${
                      selected.price_source === 'dexscreener'
                        ? 'bg-sky-500/20 border-sky-500/50 text-sky-200'
                        : 'bg-slate-800/80 border-slate-700 text-slate-300'
                    }`}
                  >
                    <p className="font-semibold">GRAM Jetton (PoW)</p>
                    <p className="text-[11px] opacity-75">DexScreener TON</p>
                  </button>
                </div>
              </div>
            )}

            <div className="pt-1 space-y-2">
              <label className="block text-xs text-slate-400">Задать ручную цену (USD)</label>
              <div className="flex gap-2">
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  value={manualPrice}
                  onChange={(e) => setManualPrice(e.target.value)}
                  placeholder="0.00"
                  className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white tabular-nums"
                />
                <button
                  type="button"
                  disabled={updateMutation.isPending || !manualPrice}
                  onClick={() =>
                    updateMutation.mutate({
                      coinId: selected.id,
                      price_source: 'manual',
                      manual_price_usd: manualPrice,
                    })
                  }
                  className="rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-2 text-xs font-semibold text-slate-950"
                >
                  Вручную
                </button>
              </div>
              {selected.price_source === 'manual' && selected.coingecko_id && (
                <button
                  type="button"
                  onClick={() =>
                    updateMutation.mutate({ coinId: selected.id, price_source: 'coingecko' })
                  }
                  className="text-xs text-sky-400 hover:underline"
                >
                  Вернуть автообновление (CoinGecko)
                </button>
              )}
            </div>
          </div>
        )}

        {statusMsg && (
          <p className="text-xs text-emerald-400 text-center">{statusMsg}</p>
        )}
      </div>
    </BottomSheet>
  );
}
