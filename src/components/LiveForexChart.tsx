import { useEffect, useMemo, useRef, useState } from 'react';
import type { ForexCandle } from '../types';

interface LiveForexChartProps {
  candles: ForexCandle[];
  decimals: number;
  timeframe: string;
  showBB: boolean;
  showEMA: boolean;
}

function formatTimeLabel(unixSec: number, timeframe: string): string {
  const date = new Date(unixSec * 1000);
  if (timeframe === '1D' || timeframe === '1W') {
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }
  return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });
}

function formatFullTimestamp(unixSec: number, timeframe: string): string {
  const date = new Date(unixSec * 1000);
  if (timeframe === '1D' || timeframe === '1W') {
    return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function LiveForexChart({
  candles,
  decimals,
  timeframe,
  showBB,
  showEMA,
}: LiveForexChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 760, height: 360 });
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 120) {
        setSize({
          width: Math.floor(rect.width),
          height: rect.width < 540 ? 290 : 360,
        });
      }
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pad = { top: 20, right: 74, bottom: 28, left: 10 };
  const plotW = Math.max(10, size.width - pad.left - pad.right);
  const plotH = Math.max(10, size.height - pad.top - pad.bottom);

  const bounds = useMemo(() => {
    let min = Infinity;
    let max = -Infinity;
    for (const c of candles) {
      if (c.low < min) min = c.low;
      if (c.high > max) max = c.high;
      if (showBB) {
        if (c.bbLower !== null && c.bbLower < min) min = c.bbLower;
        if (c.bbUpper !== null && c.bbUpper > max) max = c.bbUpper;
      }
      if (showEMA) {
        if (c.ema20 !== null && c.ema20 < min) min = c.ema20;
        if (c.ema20 !== null && c.ema20 > max) max = c.ema20;
        if (c.ema50 !== null && c.ema50 < min) min = c.ema50;
        if (c.ema50 !== null && c.ema50 > max) max = c.ema50;
      }
    }
    if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) {
      return { min: 0, max: 1 };
    }
    const margin = (max - min) * 0.07;
    return { min: min - margin, max: max + margin };
  }, [candles, showBB, showEMA]);

  const stepX = candles.length > 0 ? plotW / candles.length : plotW;
  const candleW = Math.max(2, Math.min(9, stepX * 0.64));

  const xOf = (i: number) => pad.left + (i + 0.5) * stepX;
  const yOf = (price: number) =>
    pad.top + ((bounds.max - price) / (bounds.max - bounds.min)) * plotH;

  const buildLinePath = (accessor: (c: ForexCandle) => number | null): string => {
    let d = '';
    let started = false;
    candles.forEach((c, i) => {
      const val = accessor(c);
      if (val === null) {
        started = false;
        return;
      }
      const x = xOf(i).toFixed(1);
      const y = yOf(val).toFixed(1);
      d += started ? ` L ${x} ${y}` : `M ${x} ${y}`;
      started = true;
    });
    return d;
  };

  const bbAreaPath = useMemo(() => {
    if (!showBB) return '';
    const upperPts: Array<[string, string]> = [];
    const lowerPts: Array<[string, string]> = [];
    candles.forEach((c, i) => {
      if (c.bbUpper !== null && c.bbLower !== null) {
        upperPts.push([xOf(i).toFixed(1), yOf(c.bbUpper).toFixed(1)]);
        lowerPts.push([xOf(i).toFixed(1), yOf(c.bbLower).toFixed(1)]);
      }
    });
    if (upperPts.length < 2) return '';
    const top = upperPts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p[0]} ${p[1]}`).join(' ');
    const bottom = lowerPts
      .reverse()
      .map((p) => `L ${p[0]} ${p[1]}`)
      .join(' ');
    return `${top} ${bottom} Z`;
  }, [candles, showBB, plotW, plotH, bounds]);

  const yTicks = useMemo(() => {
    const count = 5;
    const ticks: number[] = [];
    for (let i = 0; i <= count; i += 1) {
      ticks.push(bounds.max - ((bounds.max - bounds.min) * i) / count);
    }
    return ticks;
  }, [bounds]);

  const xTickIndices = useMemo(() => {
    if (candles.length <= 2) return [];
    const count = size.width < 520 ? 3 : 5;
    const indices: number[] = [];
    for (let i = 0; i < count; i += 1) {
      const idx = Math.round((i * (candles.length - 1)) / (count - 1));
      if (!indices.includes(idx)) indices.push(idx);
    }
    return indices;
  }, [candles.length, size.width]);

  const activeCandle =
    hoverIndex !== null && hoverIndex >= 0 && hoverIndex < candles.length
      ? candles[hoverIndex]
      : candles[candles.length - 1];

  const lastCandle = candles[candles.length - 1];
  const lastPriceY = lastCandle ? yOf(lastCandle.close) : 0;
  const lastIsUp = lastCandle ? lastCandle.close >= lastCandle.open : true;

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const localX = e.clientX - rect.left - pad.left;
    const idx = Math.floor(localX / stepX);
    if (idx >= 0 && idx < candles.length) {
      setHoverIndex(idx);
    } else {
      setHoverIndex(null);
    }
  };

  if (candles.length === 0) {
    return (
      <div className="flex h-[320px] items-center justify-center rounded-lg border border-slate-800 bg-[#0d1219] text-sm text-slate-400">
        No candle data available.
      </div>
    );
  }

  return (
    <div ref={containerRef} className="w-full select-none">
      {/* Compact OHLC readout row */}
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs text-slate-400 tabular-nums">
        <span className="text-slate-300">
          {formatFullTimestamp(activeCandle.time, timeframe)}
        </span>
        <span>
          O <strong className="font-medium text-slate-200">{activeCandle.open.toFixed(decimals)}</strong>
        </span>
        <span>
          H <strong className="font-medium text-slate-200">{activeCandle.high.toFixed(decimals)}</strong>
        </span>
        <span>
          L <strong className="font-medium text-slate-200">{activeCandle.low.toFixed(decimals)}</strong>
        </span>
        <span>
          C{' '}
          <strong
            className={`font-medium ${
              activeCandle.close >= activeCandle.open ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            {activeCandle.close.toFixed(decimals)}
          </strong>
        </span>
        {showBB && activeCandle.bbUpper !== null && activeCandle.bbLower !== null && (
          <span className="text-sky-400/90">
            BB {activeCandle.bbLower.toFixed(decimals)} – {activeCandle.bbUpper.toFixed(decimals)}
          </span>
        )}
      </div>

      <svg
        width={size.width}
        height={size.height}
        className="block w-full touch-none rounded-lg border border-slate-800/80 bg-[#0c1117]"
        onPointerMove={handlePointerMove}
        onPointerLeave={() => setHoverIndex(null)}
        role="img"
        aria-label="Live forex candlestick chart with Bollinger Bands"
      >
        {/* Horizontal grid lines */}
        {yTicks.map((tick, idx) => {
          const y = yOf(tick);
          return (
            <g key={idx}>
              <line
                x1={pad.left}
                x2={size.width - pad.right}
                y1={y}
                y2={y}
                stroke="#1e293b"
                strokeWidth="1"
              />
              <text
                x={size.width - pad.right + 8}
                y={y + 3.5}
                fill="#64748b"
                fontSize="10.5"
                fontFamily="IBM Plex Mono, monospace"
              >
                {tick.toFixed(decimals)}
              </text>
            </g>
          );
        })}

        {/* Bollinger Band shaded region & curves */}
        {showBB && bbAreaPath && (
          <path d={bbAreaPath} fill="#38bdf8" fillOpacity="0.07" />
        )}
        {showBB && (
          <>
            <path
              d={buildLinePath((c) => c.bbUpper)}
              fill="none"
              stroke="#38bdf8"
              strokeOpacity="0.55"
              strokeWidth="1.2"
            />
            <path
              d={buildLinePath((c) => c.bbMiddle)}
              fill="none"
              stroke="#94a3b8"
              strokeOpacity="0.5"
              strokeWidth="1.1"
              strokeDasharray="3 3"
            />
            <path
              d={buildLinePath((c) => c.bbLower)}
              fill="none"
              stroke="#38bdf8"
              strokeOpacity="0.55"
              strokeWidth="1.2"
            />
          </>
        )}

        {/* EMA overlays */}
        {showEMA && (
          <>
            <path
              d={buildLinePath((c) => c.ema20)}
              fill="none"
              stroke="#f59e0b"
              strokeOpacity="0.85"
              strokeWidth="1.25"
            />
            <path
              d={buildLinePath((c) => c.ema50)}
              fill="none"
              stroke="#a78bfa"
              strokeOpacity="0.8"
              strokeWidth="1.25"
            />
          </>
        )}

        {/* Candlesticks */}
        {candles.map((c, i) => {
          const cx = xOf(i);
          const isUp = c.close >= c.open;
          const color = isUp ? '#22c55e' : '#ef4444';
          const highY = yOf(c.high);
          const lowY = yOf(c.low);
          const bodyTop = yOf(Math.max(c.open, c.close));
          const bodyBot = yOf(Math.min(c.open, c.close));
          const bodyH = Math.max(1.5, bodyBot - bodyTop);

          return (
            <g key={c.time}>
              <line
                x1={cx}
                x2={cx}
                y1={highY}
                y2={lowY}
                stroke={color}
                strokeWidth="1.15"
                strokeOpacity={hoverIndex === i ? 1 : 0.85}
              />
              <rect
                x={cx - candleW / 2}
                y={bodyTop}
                width={candleW}
                height={bodyH}
                fill={color}
                rx="0.5"
                opacity={hoverIndex === i ? 1 : 0.92}
              />
            </g>
          );
        })}

        {/* Last price reference line & tag */}
        {lastCandle && (
          <g>
            <line
              x1={pad.left}
              x2={size.width - pad.right}
              y1={lastPriceY}
              y2={lastPriceY}
              stroke={lastIsUp ? '#22c55e' : '#ef4444'}
              strokeWidth="1"
              strokeDasharray="3 3"
              strokeOpacity="0.7"
            />
            <rect
              x={size.width - pad.right + 2}
              y={lastPriceY - 9}
              width={66}
              height={18}
              rx={3}
              fill={lastIsUp ? '#16a34a' : '#dc2626'}
            />
            <text
              x={size.width - pad.right + 35}
              y={lastPriceY + 3.5}
              textAnchor="middle"
              fill="#ffffff"
              fontSize="10"
              fontWeight="600"
              fontFamily="IBM Plex Mono, monospace"
            >
              {lastCandle.close.toFixed(decimals)}
            </text>
          </g>
        )}

        {/* Crosshair */}
        {hoverIndex !== null && hoverIndex >= 0 && hoverIndex < candles.length && (
          <line
            x1={xOf(hoverIndex)}
            x2={xOf(hoverIndex)}
            y1={pad.top}
            y2={size.height - pad.bottom}
            stroke="#64748b"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
        )}

        {/* X axis labels */}
        {xTickIndices.map((idx) => (
          <text
            key={idx}
            x={xOf(idx)}
            y={size.height - 9}
            textAnchor="middle"
            fill="#64748b"
            fontSize="10.5"
            fontFamily="IBM Plex Mono, monospace"
          >
            {formatTimeLabel(candles[idx].time, timeframe)}
          </text>
        ))}
      </svg>
    </div>
  );
}
