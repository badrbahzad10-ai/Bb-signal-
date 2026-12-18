import { useRef, useState } from 'react';
import { ChartReader } from './components/ChartReader';
import { LivePairsSection } from './components/LivePairsSection';
import { SignalHistory } from './components/SignalHistory';
import type { HistoryEntry, SignalReading } from './types';
import {
  appendSignalHistory,
  clearSignalHistory,
  loadSignalHistory,
} from './utils/storage';

export default function App() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadSignalHistory());

  const handleAddReading = (source: 'Screenshot' | 'Live BB', reading: SignalReading) => {
    setHistory((prev) =>
      appendSignalHistory(prev, {
        source,
        pair: reading.pair,
        timeframe: reading.timeframe,
        signal: reading.signal,
        strength: reading.strength,
        entryZone: reading.entryZone,
        stopLoss: reading.stopLoss,
        takeProfit: reading.takeProfit,
        bbPosition: reading.bbPosition,
        summary: reading.summary,
        observations: reading.observations,
        analyzedAt: reading.analyzedAt,
      }),
    );
  };

  const handleClearHistory = () => {
    clearSignalHistory();
    setHistory([]);
  };

  const handleUploadAction = () => {
    const readerSection = document.getElementById('chart-reader');
    readerSection?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    fileInputRef.current?.click();
  };

  return (
    <div className="min-h-screen bg-[#0b0f14] text-slate-100">
      {/* Top Bar Contract: 3 clean single-line zones */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#0b0f14]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-5 sm:px-6">
          <a
            href="#chart-reader"
            className="font-display text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0"
          >
            BB Signal
          </a>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-6 text-sm font-medium text-slate-400 md:flex"
          >
            <a
              href="#chart-reader"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-100"
            >
              Chart Reader
            </a>
            <a
              href="#live-pairs"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-100"
            >
              Live Pairs
            </a>
            <a
              href="#history"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-100"
            >
              Recent Signals
            </a>
          </nav>

          <button
            type="button"
            onClick={handleUploadAction}
            className="whitespace-nowrap shrink-0 rounded-lg bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-white"
          >
            Upload Chart
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-12 px-5 py-8 sm:px-6 sm:py-10">
        <ChartReader
          externalTriggerRef={fileInputRef}
          onReadingComplete={(reading) => handleAddReading('Screenshot', reading)}
        />

        <LivePairsSection
          onSaveReading={(reading) => handleAddReading('Live BB', reading)}
        />

        <SignalHistory entries={history} onClear={handleClearHistory} />
      </main>

      <footer className="mt-12 border-t border-slate-800/80 py-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="font-medium text-slate-400">
            BB Signal · Forex Chart Reader
          </p>
          <p>
            Signals are for technical analysis and informational purposes only — not financial advice.
          </p>
        </div>
      </footer>
    </div>
  );
}
