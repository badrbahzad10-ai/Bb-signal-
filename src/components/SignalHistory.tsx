import { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Trash2, X } from 'lucide-react';
import type { HistoryEntry } from '../types';

interface SignalHistoryProps {
  entries: HistoryEntry[];
  onClear: () => void;
}

type FilterMode = 'ALL' | 'BUY' | 'SELL';

export function SignalHistory({ entries, onClear }: SignalHistoryProps) {
  const [filter, setFilter] = useState<FilterMode>('ALL');
  const [selected, setSelected] = useState<HistoryEntry | null>(null);

  const filtered = useMemo(() => {
    if (filter === 'ALL') return entries;
    return entries.filter((e) => e.signal === filter);
  }, [entries, filter]);

  return (
    <section id="history" className="scroll-mt-20 border-t border-slate-800/80 pt-12">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-50">
            Recent signals
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Your saved Buy and Sell chart readings stored locally in this browser.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#111720] p-1">
            {(['ALL', 'BUY', 'SELL'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFilter(mode)}
                className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  filter === mode
                    ? 'bg-slate-100 text-slate-950'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {mode === 'ALL' ? 'All' : mode === 'BUY' ? 'Buy' : 'Sell'}
              </button>
            ))}
          </div>

          {entries.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSelected(null);
                onClear();
              }}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-800 px-3 text-xs font-medium text-slate-400 transition-colors hover:border-red-500/40 hover:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear
            </button>
          )}
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#111720] px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-200">
            No chart readings saved yet
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Upload a forex screenshot above or save a live Bollinger Band reading to review it here.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#111720] px-6 py-10 text-center text-sm text-slate-400">
          No {filter.toLowerCase()} signals in your recent history.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#111720]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs font-medium text-slate-400">
                  <th className="px-5 py-3">Time</th>
                  <th className="px-4 py-3">Pair</th>
                  <th className="px-4 py-3">Timeframe</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Signal</th>
                  <th className="px-4 py-3">Strength</th>
                  <th className="px-5 py-3 text-right">Entry</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filtered.map((entry) => {
                  const isBuy = entry.signal === 'BUY';
                  const isSelected = selected?.id === entry.id;
                  return (
                    <tr
                      key={entry.id}
                      onClick={() => setSelected(isSelected ? null : entry)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-slate-800/60' : 'hover:bg-slate-800/35'
                      }`}
                    >
                      <td className="px-5 py-3 font-mono text-xs text-slate-400 tabular-nums whitespace-nowrap">
                        {new Date(entry.analyzedAt).toLocaleString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-medium text-slate-100 whitespace-nowrap">
                        {entry.pair}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-300 whitespace-nowrap">
                        {entry.timeframe}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-400 whitespace-nowrap">
                        {entry.source}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 font-display text-xs font-bold tracking-wide ${
                            isBuy ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {isBuy ? (
                            <ArrowUpRight className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                          ) : (
                            <ArrowDownRight className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                          )}
                          {entry.signal}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-300 whitespace-nowrap">
                        {entry.strength}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs text-slate-200 tabular-nums whitespace-nowrap">
                        {entry.entryZone}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {selected && (
            <div className="border-t border-slate-800 bg-[#0d1219] px-5 py-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span className="font-mono font-medium text-slate-100">{selected.pair}</span>
                    <span aria-hidden="true">·</span>
                    <span>{selected.timeframe}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-semibold ${
                        selected.signal === 'BUY' ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {selected.signal}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{selected.bbPosition}</span>
                  </div>
                  <p className="mt-2 text-sm text-slate-300">{selected.summary}</p>
                  <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 font-mono text-xs tabular-nums">
                    <span className="text-slate-400">
                      Entry <strong className="font-medium text-slate-100">{selected.entryZone}</strong>
                    </span>
                    <span className="text-slate-400">
                      Stop loss <strong className="font-medium text-red-300">{selected.stopLoss}</strong>
                    </span>
                    <span className="text-slate-400">
                      Take profit <strong className="font-medium text-emerald-300">{selected.takeProfit}</strong>
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
                  aria-label="Close signal details"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
