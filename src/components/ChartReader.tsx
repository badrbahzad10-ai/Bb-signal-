import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  ImagePlus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  SCREENSHOT_TIMEFRAME_OPTIONS,
  type SignalReading,
} from '../types';

interface ChartReaderProps {
  onReadingComplete: (reading: SignalReading) => void;
  externalTriggerRef: React.RefObject<HTMLInputElement | null>;
}

const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_FILE_BYTES = 8 * 1024 * 1024;

export function ChartReader({
  onReadingComplete,
  externalTriggerRef,
}: ChartReaderProps) {
  const internalInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = externalTriggerRef ?? internalInputRef;

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [pairHint, setPairHint] = useState<string>('');
  const [timeframeHint, setTimeframeHint] = useState<string>('Auto');
  const [isDragging, setIsDragging] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SignalReading | null>(null);

  const loadFile = useCallback((file: File) => {
    setError(null);
    setResult(null);

    if (!ACCEPTED_TYPES.includes(file.type)) {
      setError('Unsupported file format. Upload a PNG, JPEG, or WebP screenshot.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError('Image is larger than 8 MB. Please upload a smaller screenshot.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx === -1) {
        setError('Could not read image data. Please try another file.');
        return;
      }
      setPreviewUrl(dataUrl);
      setImageBase64(dataUrl.slice(commaIdx + 1));
      setMimeType(file.type);
      setFileName(file.name || 'chart-screenshot.png');
    };
    reader.onerror = () => {
      setError('Failed to read the selected file.');
    };
    reader.readAsDataURL(file);
  }, []);

  // Support Ctrl+V / Cmd+V screenshot paste anywhere on the page
  useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const pastedFile = item.getAsFile();
          if (pastedFile) {
            event.preventDefault();
            loadFile(pastedFile);
            const section = document.getElementById('chart-reader');
            section?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            break;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [loadFile]);

  const handleAnalyze = async () => {
    if (!imageBase64 || !mimeType) {
      setError('Upload or paste a forex chart screenshot first.');
      return;
    }
    setLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/analyze-chart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64,
          mimeType,
          pairHint: pairHint.trim(),
          timeframeHint,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data?.error || 'Could not read the chart right now. Please try again.');
        setResult(null);
        return;
      }

      const reading: SignalReading = {
        signal: data.signal === 'SELL' ? 'SELL' : 'BUY',
        pair: data.pair || pairHint.trim() || 'Unknown Pair',
        timeframe: data.timeframe || (timeframeHint !== 'Auto' ? timeframeHint : 'Unspecified'),
        strength: data.strength || 'Moderate',
        bbPosition: data.bbPosition || 'Price action read',
        entryZone: data.entryZone || 'Current price',
        stopLoss: data.stopLoss || 'Beyond recent swing',
        takeProfit: data.takeProfit || 'Next structural level',
        summary: data.summary || '',
        observations: Array.isArray(data.observations) ? data.observations : [],
        analyzedAt: data.analyzedAt || new Date().toISOString(),
      };

      setResult(reading);
      onReadingComplete(reading);
    } catch {
      setError('Network error while contacting BB Signal. Please check your connection and retry.');
    } finally {
      setLoading(false);
    }
  };

  const handleClear = () => {
    setPreviewUrl(null);
    setImageBase64(null);
    setMimeType(null);
    setFileName('');
    setResult(null);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      loadFile(file);
    }
  };

  const isBuy = result?.signal === 'BUY';

  return (
    <section id="chart-reader" className="scroll-mt-20">
      <div className="mb-6 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-50 sm:text-4xl">
            Read any forex chart for Buy or Sell
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-400 sm:text-[15px]">
            Upload or paste a screenshot from TradingView, MT4, or MT5. BB Signal checks price structure, candles, and Bollinger Bands to give you a direct Buy or Sell verdict.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        {/* Left: Upload / Preview Panel */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#111720] p-5 lg:col-span-7">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) loadFile(file);
            }}
          />

          {!previewUrl ? (
            <div
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`flex min-h-[290px] flex-1 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-6 py-10 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
                isDragging
                  ? 'border-emerald-400 bg-emerald-500/5'
                  : 'border-slate-700 bg-[#0c1117] hover:border-slate-500'
              }`}
            >
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-lg bg-slate-800/90 text-slate-200">
                <ImagePlus className="h-6 w-6" aria-hidden="true" />
              </div>
              <p className="text-base font-medium text-slate-100">
                Drop a forex chart screenshot here
              </p>
              <p className="mt-1.5 text-sm text-slate-400">
                Click to browse, or press <kbd className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 font-mono text-xs text-slate-200">Ctrl</kbd> + <kbd className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 font-mono text-xs text-slate-200">V</kbd> to paste directly
              </p>
              <p className="mt-4 text-xs text-slate-500">
                PNG, JPEG, or WebP · Max 8 MB
              </p>
            </div>
          ) : (
            <div className="flex flex-1 flex-col">
              <div className="relative flex min-h-[290px] flex-1 items-center justify-center overflow-hidden rounded-lg border border-slate-800 bg-[#0c1117]">
                <img
                  src={previewUrl}
                  alt="Uploaded forex chart preview"
                  className="max-h-[380px] w-full object-contain"
                />
              </div>
              <div className="mt-3 flex items-center justify-between gap-4 text-xs text-slate-400">
                <span className="truncate font-mono">{fileName}</span>
                <div className="flex shrink-0 items-center gap-3">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap text-slate-300 transition-colors hover:text-white"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    Replace
                  </button>
                  <button
                    type="button"
                    onClick={handleClear}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap text-slate-400 transition-colors hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Clear
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Controls row */}
          <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-800/90 pt-4 sm:grid-cols-12 sm:items-end">
            <div className="sm:col-span-5">
              <label
                htmlFor="pair-hint"
                className="mb-1.5 block text-xs font-medium text-slate-400"
              >
                Pair (optional)
              </label>
              <input
                id="pair-hint"
                type="text"
                value={pairHint}
                onChange={(e) => setPairHint(e.target.value)}
                placeholder="Auto-detect (e.g. EUR/USD)"
                maxLength={24}
                className="h-10 w-full rounded-lg border border-slate-700 bg-[#0c1117] px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-slate-500 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-3">
              <label
                htmlFor="tf-hint"
                className="mb-1.5 block text-xs font-medium text-slate-400"
              >
                Timeframe
              </label>
              <select
                id="tf-hint"
                value={timeframeHint}
                onChange={(e) => setTimeframeHint(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-700 bg-[#0c1117] px-3 text-sm text-slate-100 focus:border-slate-500 focus:outline-none"
              >
                {SCREENSHOT_TIMEFRAME_OPTIONS.map((tf) => (
                  <option key={tf} value={tf}>
                    {tf}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-4">
              <button
                type="button"
                onClick={handleAnalyze}
                disabled={!imageBase64 || loading}
                className="h-10 w-full whitespace-nowrap rounded-lg bg-slate-100 px-5 text-sm font-semibold text-slate-950 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
              >
                {loading ? 'Reading Chart...' : 'Read Chart'}
              </button>
            </div>
          </div>
        </div>

        {/* Right: Decisive BUY / SELL Signal Verdict Panel */}
        <div className="flex flex-col rounded-xl border border-slate-800 bg-[#111720] p-6 lg:col-span-5">
          {loading ? (
            <div className="flex flex-1 flex-col justify-between gap-6" aria-live="polite">
              <div>
                <div className="h-3.5 w-28 animate-pulse rounded bg-slate-800" />
                <div className="mt-4 h-16 w-44 animate-pulse rounded-lg bg-slate-800" />
                <div className="mt-4 h-4 w-56 animate-pulse rounded bg-slate-800/80" />
              </div>
              <div className="grid grid-cols-3 gap-4 border-y border-slate-800 py-5">
                {[0, 1, 2].map((i) => (
                  <div key={i}>
                    <div className="h-3 w-12 animate-pulse rounded bg-slate-800" />
                    <div className="mt-2 h-5 w-16 animate-pulse rounded bg-slate-800" />
                  </div>
                ))}
              </div>
              <div className="space-y-2.5">
                <div className="h-3.5 w-full animate-pulse rounded bg-slate-800/80" />
                <div className="h-3.5 w-5/6 animate-pulse rounded bg-slate-800/80" />
                <div className="h-3.5 w-4/6 animate-pulse rounded bg-slate-800/60" />
              </div>
            </div>
          ) : error ? (
            <div className="flex flex-1 flex-col items-start justify-center gap-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-red-500/10 text-red-400">
                <AlertCircle className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-slate-100">
                  Could not read this chart
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
                  {error}
                </p>
              </div>
              {imageBase64 && (
                <button
                  type="button"
                  onClick={handleAnalyze}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-medium text-slate-100 transition-colors hover:bg-slate-700"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Try again
                </button>
              )}
            </div>
          ) : result ? (
            <div className="flex flex-1 flex-col justify-between gap-5" aria-live="polite">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span>{result.pair}</span>
                  <span aria-hidden="true">·</span>
                  <span>{result.timeframe}</span>
                  <span aria-hidden="true">·</span>
                  <span>{result.strength} setup</span>
                </div>

                {/* Primary BUY / SELL verdict */}
                <div className="mt-3 flex items-center gap-3">
                  <div
                    className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-xl ${
                      isBuy
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-red-500/15 text-red-400'
                    }`}
                  >
                    {isBuy ? (
                      <ArrowUpRight className="h-9 w-9 stroke-[2.5]" aria-hidden="true" />
                    ) : (
                      <ArrowDownRight className="h-9 w-9 stroke-[2.5]" aria-hidden="true" />
                    )}
                  </div>
                  <div>
                    <div
                      className={`font-display text-5xl font-bold leading-none tracking-tight ${
                        isBuy ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {result.signal}
                    </div>
                    <p className="mt-1.5 text-xs text-slate-400">
                      {result.bbPosition}
                    </p>
                  </div>
                </div>
              </div>

              {/* Key levels */}
              <div className="grid grid-cols-3 gap-4 border-y border-slate-800 py-4">
                <div>
                  <div className="text-xs text-slate-400">Entry</div>
                  <div className="mt-1 break-words font-mono text-sm font-medium text-slate-100 tabular-nums">
                    {result.entryZone}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Stop loss</div>
                  <div className="mt-1 break-words font-mono text-sm font-medium text-red-300 tabular-nums">
                    {result.stopLoss}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Take profit</div>
                  <div className="mt-1 break-words font-mono text-sm font-medium text-emerald-300 tabular-nums">
                    {result.takeProfit}
                  </div>
                </div>
              </div>

              {/* Concise reasoning */}
              <div className="space-y-3">
                <p className="text-sm leading-relaxed text-slate-200">
                  {result.summary}
                </p>
                {result.observations.length > 0 && (
                  <ul className="space-y-1.5 text-xs leading-relaxed text-slate-400">
                    {result.observations.map((obs, idx) => (
                      <li key={idx} className="flex gap-2">
                        <span className="mt-[6px] h-1 w-1 shrink-0 rounded-full bg-slate-500" aria-hidden="true" />
                        <span>{obs}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex items-center justify-between border-t border-slate-800/80 pt-3 text-xs text-slate-500">
                <span>
                  Read at{' '}
                  {new Date(result.analyzedAt).toLocaleTimeString(undefined, {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
                <button
                  type="button"
                  onClick={handleAnalyze}
                  className="text-slate-300 transition-colors hover:text-white"
                >
                  Re-read chart
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-1 flex-col justify-between gap-6">
              <div>
                <p className="text-xs font-medium text-slate-400">
                  Signal verdict
                </p>
                <div className="mt-3 flex items-baseline gap-4">
                  <span className="font-display text-4xl font-bold text-slate-700">
                    BUY
                  </span>
                  <span className="text-2xl text-slate-800">/</span>
                  <span className="font-display text-4xl font-bold text-slate-700">
                    SELL
                  </span>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-slate-400">
                  Once you add a chart screenshot and select <strong className="font-medium text-slate-200">Read Chart</strong>, BB Signal displays a direct Buy or Sell reading right here.
                </p>
              </div>

              <div className="space-y-3 border-t border-slate-800 pt-5 text-xs text-slate-400">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-slate-500">Direction</span>
                  <span className="text-slate-300">Strict Buy or Sell verdict</span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-slate-500">Key levels</span>
                  <span className="text-slate-300">Entry, stop loss &amp; take profit</span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-slate-500">Indicators read</span>
                  <span className="text-slate-300">Candles, trend &amp; Bollinger Bands</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
