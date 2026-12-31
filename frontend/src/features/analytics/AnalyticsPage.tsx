import { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAnalytics } from '../../shared/hooks/usePortfolioQueries';
import { formatPct, formatSignedUsd, formatUsd, num } from '../../shared/utils/format';

const DAY_RANGES = [
  { days: 7, label: '7 дней' },
  { days: 30, label: '30 дней' },
  { days: 90, label: '90 дней' },
  { days: 365, label: 'Год' },
];

export function AnalyticsPage() {
  const [days, setDays] = useState(30);
  const [allocMode, setAllocMode] = useState<'category' | 'location'>('category');
  const { data, isError } = useAnalytics(days);
  const animate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const profitBars = (data?.profit_by_source ?? []).map((item) => ({
    ...item,
    profit: num(item.profit_usd),
  }));

  const historyData = (data?.history ?? []).map((pt) => {
    const d = new Date(pt.recorded_at);
    return {
      label:
        d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' }) +
        ' ' +
        d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
      total: num(pt.total_usd),
      depositProfit: num(pt.deposit_profit_usd),
      stakingProfit: num(pt.staking_profit_usd),
      cryptoPnl: num(pt.crypto_pnl_usd),
    };
  });

  const allocationItems =
    allocMode === 'category' ? (data?.allocation_by_category ?? []) : (data?.allocation_by_location ?? []);

  const pieData = allocationItems.map((i) => ({
    name: i.label,
    value: num(i.value_usd),
    percent: num(i.percent),
    color: i.color,
  }));

  const cashflowData = (data?.cashflow_daily ?? []).map((c) => ({
    date: c.date.slice(5),
    income: num(c.income_usd),
    expense: num(c.expense_usd),
  }));

  const coinPnl = data?.coin_pnl ?? [];

  return (
    <div className="analytics">
      {/* Header + Range Selector */}
      <div className="page-title">
        <h1>Аналитика</h1>
        <div className="filters no-scrollbar">
          {DAY_RANGES.map((r) => (
            <button key={r.days} type="button" onClick={() => setDays(r.days)} aria-pressed={days === r.days}>
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {!data ? (
        <p className="unavailable">{isError ? 'Не удалось загрузить аналитику' : 'Загружаем данные…'}</p>
      ) : (
        <div className="chart-pairs">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="glass-card rounded-3xl p-4 sm:p-5 space-y-4">
              <div>
                <h2 className="text-sm font-bold text-white">Прибыль сейчас</h2>
                <p className="text-xs text-slate-400 mt-0.5">Вклады, стейкинг и изменение стоимости монет</p>
              </div>

              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={profitBars} margin={{ top: 10, right: 8, left: -12, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: '#94A3B8', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#94A3B8', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) => `$${v}`}
                    />
                    <ReferenceLine y={0} stroke="#475569" />
                    <Tooltip
                      cursor={{ fill: 'rgba(148,163,184,0.08)' }}
                      contentStyle={{
                        backgroundColor: '#0F172A',
                        border: '1px solid rgba(148,163,184,0.25)',
                        borderRadius: '14px',
                        fontSize: '12px',
                      }}
                      formatter={(value: number) => [formatSignedUsd(value), 'Прибыль']}
                    />
                    <Bar isAnimationActive={animate} dataKey="profit" radius={[8, 8, 8, 8]} maxBarSize={44}>
                      {profitBars.map((entry) => (
                        <Cell key={entry.key} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {profitBars.map((bar) => (
                  <div
                    key={bar.key}
                    className="rounded-2xl bg-slate-900/80 border border-slate-800 p-2.5 flex items-center gap-2.5"
                  >
                    <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: bar.color }} />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-200 truncate">{bar.label}</p>
                      <p
                        className={`text-sm font-bold tabular-nums ${
                          bar.profit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {formatSignedUsd(bar.profit)}
                      </p>
                      <p className="text-[10px] text-slate-500 truncate">{bar.subtitle}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* CHART 2: Multi-Line Profit Streams Over Time */}
            <section className="glass-card rounded-3xl p-4 sm:p-5 space-y-3">
              <div>
                <h2 className="text-sm font-bold text-white">Динамика прибыли</h2>
                <p className="text-xs text-slate-400">Изменение прибыли по источникам за период</p>
              </div>
              {historyData.length < 2 ? (
                <p className="unavailable">Для сравнения нужны два замера капитала.</p>
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={historyData} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: '#94A3B8', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fill: '#94A3B8', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v: number) => `$${v}`}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0F172A',
                          border: '1px solid rgba(148,163,184,0.25)',
                          borderRadius: '14px',
                          fontSize: '12px',
                        }}
                        formatter={(value: number) => formatSignedUsd(value)}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Line
                        type="monotone"
                        dataKey="depositProfit"
                        isAnimationActive={animate}
                        name="Вклады"
                        stroke="#63e2bf"
                        strokeWidth={2.5}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="stakingProfit"
                        isAnimationActive={animate}
                        name="Стейкинг"
                        stroke="#ffb981"
                        strokeWidth={2.5}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="cryptoPnl"
                        isAnimationActive={animate}
                        name="Крипта"
                        stroke="#79c0ff"
                        strokeWidth={2.5}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>
          </div>

          {/* CHART 3 & 4 Grid on Desktop */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Net Worth History */}
            <section className="glass-card rounded-3xl p-4 sm:p-5 space-y-3">
              <div>
                <h2 className="text-sm font-bold text-white">Общий капитал</h2>
                <p className="text-xs text-slate-400">Замеры каждые 4 часа и после операций</p>
              </div>
              {historyData.length < 2 ? (
                <p className="unavailable">Динамика появится после второго замера.</p>
              ) : (
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={historyData} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
                      <defs>
                        <linearGradient id="netWorthGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#ba9bff" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#ba9bff" stopOpacity={0.0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: '#94A3B8', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        domain={['auto', 'auto']}
                        tick={{ fill: '#94A3B8', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v: number) => `$${v}`}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0F172A',
                          border: '1px solid rgba(148,163,184,0.25)',
                          borderRadius: '14px',
                          fontSize: '12px',
                        }}
                        formatter={(v: number) => [formatUsd(v), 'Капитал']}
                      />
                      <Area
                        type="monotone"
                        dataKey="total"
                        isAnimationActive={animate}
                        stroke="#ba9bff"
                        strokeWidth={2.5}
                        fill="url(#netWorthGrad)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            {/* Allocation Donut (Category vs Location) */}
            <section className="glass-card rounded-3xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-white">Распределение капитала</h2>
                  <p className="text-xs text-slate-400">Где и в чём лежат деньги</p>
                </div>
                <div className="flex rounded-xl bg-slate-900 p-0.5 border border-slate-700/70">
                  <button
                    type="button"
                    onClick={() => setAllocMode('category')}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                      allocMode === 'category' ? 'bg-slate-700 text-white' : 'text-slate-400'
                    }`}
                  >
                    Типы
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllocMode('location')}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                      allocMode === 'location' ? 'bg-slate-700 text-white' : 'text-slate-400'
                    }`}
                  >
                    Места
                  </button>
                </div>
              </div>

              {pieData.length === 0 ? (
                <p className="py-12 text-center text-xs text-slate-400">
                  Добавьте балансы, вклады или монеты для отображения структуры
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-3">
                  <div className="h-48 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          isAnimationActive={animate}
                          stroke="none"
                          data={pieData}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={48}
                          outerRadius={76}
                          paddingAngle={3}
                        >
                          {pieData.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#0F172A',
                            border: '1px solid rgba(148,163,184,0.25)',
                            borderRadius: '14px',
                            fontSize: '12px',
                          }}
                          formatter={(v: number) => formatUsd(v)}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-1.5">
                    {pieData.map((item) => (
                      <div key={item.name} className="flex items-center justify-between text-xs gap-2">
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="text-slate-300 truncate">{item.name}</span>
                        </span>
                        <span className="font-semibold text-white tabular-nums shrink-0">
                          {formatUsd(item.value)} ({item.percent.toFixed(0)}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* CHART 5: Cashflow (Income vs Expense) & Coin PnL */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="glass-card rounded-3xl p-4 sm:p-5 space-y-3">
              <div>
                <h2 className="text-sm font-bold text-white">Доходы и расходы</h2>
                <p className="text-xs text-slate-400">Денежный поток по дням</p>
              </div>
              {cashflowData.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-400">
                  За выбранный период ещё нет записанных доходов и расходов
                </p>
              ) : (
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={cashflowData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                      <XAxis
                        dataKey="date"
                        tick={{ fill: '#94A3B8', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0F172A',
                          border: '1px solid rgba(148,163,184,0.25)',
                          borderRadius: '14px',
                          fontSize: '12px',
                        }}
                        formatter={(v: number) => formatUsd(v)}
                      />
                      <Bar
                        isAnimationActive={animate}
                        dataKey="income"
                        name="Доход"
                        fill="#63e2bf"
                        radius={[6, 6, 0, 0]}
                      />
                      <Bar
                        isAnimationActive={animate}
                        dataKey="expense"
                        name="Расход"
                        fill="#ff8e9f"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            <section className="glass-card rounded-3xl p-4 sm:p-5 space-y-3">
              <div>
                <h2 className="text-sm font-bold text-white">Прибыль по монетам</h2>
                <p className="text-xs text-slate-400">От вашей средней цены входа</p>
              </div>
              {coinPnl.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-400">
                  Добавьте монеты в раздел «Крипта» с ценой покупки для расчёта PnL
                </p>
              ) : (
                <div className="space-y-2">
                  {coinPnl.map((c) => {
                    const pnl = num(c.pnl_usd);
                    return (
                      <div
                        key={c.symbol}
                        className="flex items-center justify-between rounded-2xl bg-slate-900/80 px-3.5 py-2.5 text-xs"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="h-3 w-3 rounded-full" style={{ backgroundColor: c.color }} />
                          <div>
                            <p className="font-bold text-white">{c.symbol}</p>
                            <p className="text-[11px] text-slate-400">{formatUsd(c.value_usd)}</p>
                          </div>
                        </div>
                        <div className="text-right tabular-nums">
                          <p className={`font-bold ${pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {formatSignedUsd(pnl)}
                          </p>
                          <p className="text-[11px] text-slate-400">{formatPct(c.pnl_pct)}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
