import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  BookmarkPlus,
  Check,
  RefreshCw,
} from 'lucide-react';
import {
  FOREX_PAIR_LIST,
  LIVE_TIMEFRAME_OPTIONS,
  type LiveForexResponse,
  type SignalReading,
} from '../types';
import { LiveForexChart } from './LiveForexChart';

interface LivePairsSectionProps {
  onSaveReading: (reading: SignalReading) => void;
}

export function LivePairsSection({ onSaveReading }: LivePairsSectionProps) {
  const [symbol, setSymbol] = useState<string>('EURUSD');
  const [timeframe, setTimeframe] = useState<string>('1H');
  const [showBB, setShowBB] = useState(true);
  const [showEMA, setShowEMA] = useState(true);

  const [data, setData] = useState<LiveForexResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [savedFlag, setSavedFlag] = useState<boolean>(false);

  const fetchPair = useCallback(async (sym: string, tf: string) => {
    setLoading(true);
    setError(null);
    setSavedFlag(false);

    try {
      const res = await fetch(
        `/api/forex-candles?symbol=${encodeURIComponent(sym)}&timeframe=${encodeURIComponent(tf)}`,
      );
      const payload = await res.json();
      if (!res.ok) {
        setError(payload?.error || 'Could not load live market candles right now.');
        setData(null);
        return;
      }
      setData(payload as LiveForexResponse);
    } catch {
      setError('Unable to reach the market data endpoint. Check your connection and retry.');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPair(symbol, timeframe);
  }, [symbol, timeframe, fetchPair]);

  const handleSave = () => {
    if (!data) return;
    onSaveReading({
      signal: data.analysis.signal,
      pair: data.pair,
      timeframe: data.timeframe,
      strength: data.analysis.strength,
      bbPosition: data.analysis.bbPosition,
      entryZone: data.analysis.entryZone,
      stopLoss: data.analysis.stopLoss,
      takeProfit: data.analysis.takeProfit,
      summary: data.analysis.summary,
      observations: data.analysis.observations,
      analyzedAt: new Date().toISOString(),
    });
    setSavedFlag(true);
    window.setTimeout(() => setSavedFlag(false), 2000);
  };

  const isBuy = data?.analysis.signal === 'BUY';

  return (
    <section id="live-pairs" className="scroll-mt-20 border-t border-slate-800/80 pt-12">
      <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-50">
            Live forex pairs &amp; Bollinger Band signals
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Real market candles evaluated with Bollinger Bands (20, 2), EMA 20/50, and RSI (14).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Timeframe selector */}
          <div className="flex items-center gap-1 rounded-lg bg-[#111720] p-1 border border-slate-800">
            {LIVE_TIMEFRAME_OPTIONS.map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  timeframe === tf
                    ? 'bg-slate-100 text-slate-950'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => fetchPair(symbol, timeframe)}
            disabled={loading}
            className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-800 bg-[#111720] px-3 text-xs font-medium text-slate-300 transition-colors hover:border-slate-700 hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      {/* Pair selector bar */}
      <div className="mb-5 flex items-center gap-1.5 overflow-x-auto pb-1">
        {FOREX_PAIR_LIST.map((p) => {
          const active = symbol === p.symbol;
          return (
            <button
              key={p.symbol}
              type="button"
              onClick={() => setSymbol(p.symbol)}
              className={`whitespace-nowrap shrink-0 rounded-lg border px-3.5 py-2 font-mono text-xs font-medium transition-colors ${
                active
                  ? 'border-slate-200 bg-slate-100 text-slate-950'
                  : 'border-slate-800 bg-[#111720] text-slate-300 hover:border-slate-700 hover:text-white'
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {/* Chart + Live Signal Split */}
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        <div className="flex flex-col rounded-xl border border-slate-800 bg-[#111720] p-5 lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-baseline gap-3">
              <h3 className="font-mono text-lg font-semibold text-slate-100">
                {data?.pair ?? FOREX_PAIR_LIST.find((p) => p.symbol === symbol)?.label}
              </h3>
              {data && (
                <>
                  <span className="font-mono text-lg font-medium text-slate-100 tabular-nums">
                    {data.currentPrice.toFixed(data.decimals)}
                  </span>
                  <span
                    className={`font-mono text-xs font-medium tabular-nums ${
                      data.changePct >= 0 ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {data.changePct >= 0 ? '+' : ''}
                    {data.changePct.toFixed(2)}%
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-3 text-xs">
              <button
                type="button"
                onClick={() => setShowBB((prev) => !prev)}
                className={`whitespace-nowrap shrink-0 transition-colors ${
                  showBB ? 'text-sky-400 font-medium' : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                Bollinger Bands
              </button>
              <span className="text-slate-700" aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => setShowEMA((prev) => !prev)}
                className={`whitespace-nowrap shrink-0 transition-colors ${
                  showEMA ? 'text-amber-400 font-medium' : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                EMA 20/50
              </button>
            </div>
          </div>

          {loading ? (
            <div className="flex h-[360px] flex-1 items-center justify-center rounded-lg border border-slate-800/80 bg-[#0c1117]">
              <p className="text-sm text-slate-400">Loading live market candles...</p>
            </div>
          ) : error ? (
            <div className="flex h-[360px] flex-1 flex-col items-center justify-center gap-3 rounded-lg border border-slate-800/80 bg-[#0c1117] px-6 text-center">
              <AlertCircle className="h-6 w-6 text-red-400" aria-hidden="true" />
              <p className="max-w-md text-sm text-slate-300">{error}</p>
              <button
                type="button"
                onClick={() => fetchPair(symbol, timeframe)}
                className="mt-1 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-medium text-slate-100 hover:bg-slate-700"
              >
                Retry feed
              </button>
            </div>
          ) : data ? (
            <LiveForexChart
              candles={data.candles}
              decimals={data.decimals}
              timeframe={data.timeframe}
              showBB={showBB}
              showEMA={showEMA}
            />
          ) : null}
        </div>

        {/* Right Live Reading Panel */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#111720] p-6 lg:col-span-4">
          {loading ? (
            <div className="space-y-4">
              <div className="h-3.5 w-24 animate-pulse rounded bg-slate-800" />
              <div className="h-14 w-36 animate-pulse rounded-lg bg-slate-800" />
              <div className="h-24 w-full animate-pulse rounded-lg bg-slate-800/60" />
            </div>
          ) : data ? (
            <>
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span>{data.pair}</span>
                  <span aria-hidden="true">·</span>
                  <span>{data.timeframe}</span>
                  <span aria-hidden="true">·</span>
                  <span>{data.analysis.strength}</span>
                </div>

                <div className="mt-3 flex items-center gap-3">
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${
                      isBuy
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-red-500/15 text-red-400'
                    }`}
                  >
                    {isBuy ? (
                      <ArrowUpRight className="h-7 w-7 stroke-[2.5]" aria-hidden="true" />
                    ) : (
                      <ArrowDownRight className="h-7 w-7 stroke-[2.5]" aria-hidden="true" />
                    )}
                  </div>
                  <div>
                    <div
                      className={`font-display text-4xl font-bold leading-none tracking-tight ${
                        isBuy ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {data.analysis.signal}
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      {data.analysis.bbPosition}
                    </p>
                  </div>
                </div>

                {/* Levels */}
                <div className="mt-5 grid grid-cols-3 gap-3 border-y border-slate-800 py-4">
                  <div>
                    <div className="text-xs text-slate-400">Entry</div>
                    <div className="mt-1 font-mono text-xs font-medium text-slate-100 tabular-nums">
                      {data.analysis.entryZone}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">Stop loss</div>
                    <div className="mt-1 font-mono text-xs font-medium text-red-300 tabular-nums">
                      {data.analysis.stopLoss}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">Take profit</div>
                    <div className="mt-1 font-mono text-xs font-medium text-emerald-300 tabular-nums">
                      {data.analysis.takeProfit}
                    </div>
                  </div>
                </div>

                {/* Indicator snapshot */}
                <div className="mt-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">RSI (14)</span>
                    <span className="font-mono text-slate-200 tabular-nums">
                      {data.rsi !== null ? data.rsi.toFixed(1) : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">BB Upper / Lower</span>
                    <span className="font-mono text-slate-200 tabular-nums">
                      {data.bbUpper !== null && data.bbLower !== null
                        ? `${data.bbUpper.toFixed(data.decimals)} / ${data.bbLower.toFixed(data.decimals)}`
                        : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">EMA 20 / 50</span>
                    <span className="font-mono text-slate-200 tabular-nums">
                      {data.ema20 !== null && data.ema50 !== null
                        ? `${data.ema20.toFixed(data.decimals)} / ${data.ema50.toFixed(data.decimals)}`
                        : '—'}
                    </span>
                  </div>
                </div>

                <p className="mt-4 text-xs leading-relaxed text-slate-400">
                  {data.analysis.summary}
                </p>
              </div>

              <div className="mt-5 border-t border-slate-800 pt-4">
                <button
                  type="button"
                  onClick={handleSave}
                  className="inline-flex h-9 w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-800/80 px-4 text-xs font-medium text-slate-100 transition-colors hover:bg-slate-700"
                >
                  {savedFlag ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                      Saved to history
                    </>
                  ) : (
                    <>
                      <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      Save reading to history
                    </>
                  )}
                </button>
              </div>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center text-sm text-slate-500">
              Select a pair to inspect its Buy or Sell reading.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
