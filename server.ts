import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

const app = express();
app.disable('x-powered-by');

app.use(express.json({ limit: '12mb' }));

const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB
const ALLOWED_TIMEFRAMES = new Set(['Auto', '1m', '5m', '15m', '30m', '1H', '4H', '1D', '1W']);

interface ForexPairConfig {
  ticker: string;
  label: string;
  name: string;
  decimals: number;
}

const FOREX_PAIRS: Record<string, ForexPairConfig> = {
  EURUSD: { ticker: 'EURUSD=X', label: 'EUR/USD', name: 'Euro / US Dollar', decimals: 5 },
  GBPUSD: { ticker: 'GBPUSD=X', label: 'GBP/USD', name: 'British Pound / US Dollar', decimals: 5 },
  USDJPY: { ticker: 'USDJPY=X', label: 'USD/JPY', name: 'US Dollar / Japanese Yen', decimals: 3 },
  XAUUSD: { ticker: 'GC=F', label: 'XAU/USD', name: 'Gold Futures', decimals: 2 },
  AUDUSD: { ticker: 'AUDUSD=X', label: 'AUD/USD', name: 'Australian Dollar / US Dollar', decimals: 5 },
  USDCAD: { ticker: 'USDCAD=X', label: 'USD/CAD', name: 'US Dollar / Canadian Dollar', decimals: 5 },
  USDCHF: { ticker: 'USDCHF=X', label: 'USD/CHF', name: 'US Dollar / Swiss Franc', decimals: 5 },
  GBPJPY: { ticker: 'GBPJPY=X', label: 'GBP/JPY', name: 'British Pound / Japanese Yen', decimals: 3 },
};

interface TimeframeConfig {
  interval: string;
  range: string;
  label: string;
}

const LIVE_TIMEFRAMES: Record<string, TimeframeConfig> = {
  '15m': { interval: '15m', range: '5d', label: '15m' },
  '1H': { interval: '60m', range: '1mo', label: '1H' },
  '1D': { interval: '1d', range: '6mo', label: '1D' },
  '1W': { interval: '1wk', range: '2y', label: '1W' },
};

interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  bbUpper: number | null;
  bbMiddle: number | null;
  bbLower: number | null;
  ema20: number | null;
  ema50: number | null;
}

interface CacheEntry {
  expiresAt: number;
  payload: unknown;
}

const marketCache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 45_000;

function hasValidImageMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 12) return false;
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP'
    );
  }
  return false;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    return null;
  }
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function computeEMA(values: number[], period: number): Array<number | null> {
  const out: Array<number | null> = new Array(values.length).fill(null);
  if (values.length < period) return out;
  const k = 2 / (period + 1);
  let sum = 0;
  for (let i = 0; i < period; i += 1) {
    sum += values[i];
  }
  let prev = sum / period;
  out[period - 1] = prev;
  for (let i = period; i < values.length; i += 1) {
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

function computeBollingerBands(
  closes: number[],
  period = 20,
  mult = 2,
): Array<{ upper: number | null; middle: number | null; lower: number | null }> {
  const result: Array<{ upper: number | null; middle: number | null; lower: number | null }> = [];
  for (let i = 0; i < closes.length; i += 1) {
    if (i < period - 1) {
      result.push({ upper: null, middle: null, lower: null });
      continue;
    }
    let sum = 0;
    for (let j = i - period + 1; j <= i; j += 1) {
      sum += closes[j];
    }
    const mean = sum / period;
    let sqSum = 0;
    for (let j = i - period + 1; j <= i; j += 1) {
      const diff = closes[j] - mean;
      sqSum += diff * diff;
    }
    const stdDev = Math.sqrt(sqSum / period);
    result.push({
      upper: mean + mult * stdDev,
      middle: mean,
      lower: mean - mult * stdDev,
    });
  }
  return result;
}

function computeRSI(closes: number[], period = 14): number | null {
  if (closes.length <= period) return null;
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i += 1) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;
  for (let i = period + 1; i < closes.length; i += 1) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
  }
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

function formatPrice(value: number, decimals: number): string {
  return value.toFixed(decimals);
}

function evaluateTechnicalSignal(
  candles: Candle[],
  rsi: number | null,
  decimals: number,
) {
  const last = candles[candles.length - 1];
  const prev = candles[candles.length - 2] ?? last;
  const close = last.close;

  let score = 0;
  const observations: string[] = [];
  let bbPosition = 'Near middle band';

  if (last.bbUpper !== null && last.bbLower !== null && last.bbMiddle !== null) {
    const bandWidth = last.bbUpper - last.bbLower;
    const pctB = bandWidth > 0 ? (close - last.bbLower) / bandWidth : 0.5;

    if (close <= last.bbLower) {
      score += 2;
      bbPosition = 'Testing lower Bollinger Band (reversal zone)';
      observations.push(`Price (${formatPrice(close, decimals)}) is at or below the lower Bollinger Band (${formatPrice(last.bbLower, decimals)}).`);
    } else if (close >= last.bbUpper) {
      score -= 2;
      bbPosition = 'Testing upper Bollinger Band (stretched zone)';
      observations.push(`Price (${formatPrice(close, decimals)}) is at or above the upper Bollinger Band (${formatPrice(last.bbUpper, decimals)}).`);
    } else if (pctB >= 0.55) {
      score += 1;
      bbPosition = 'Holding above middle band';
      observations.push(`Price trades above the 20-period Bollinger midline (${formatPrice(last.bbMiddle, decimals)}), favoring buyers.`);
    } else if (pctB <= 0.45) {
      score -= 1;
      bbPosition = 'Holding below middle band';
      observations.push(`Price trades below the 20-period Bollinger midline (${formatPrice(last.bbMiddle, decimals)}), favoring sellers.`);
    } else {
      bbPosition = 'Right on middle Bollinger Band';
      observations.push(`Price is hovering close to the Bollinger midline (${formatPrice(last.bbMiddle, decimals)}).`);
    }
  }

  if (last.ema20 !== null && last.ema50 !== null) {
    if (last.ema20 > last.ema50) {
      score += 1.5;
      observations.push(`EMA 20 (${formatPrice(last.ema20, decimals)}) sits above EMA 50 (${formatPrice(last.ema50, decimals)}), confirming an upward bias.`);
    } else {
      score -= 1.5;
      observations.push(`EMA 20 (${formatPrice(last.ema20, decimals)}) sits below EMA 50 (${formatPrice(last.ema50, decimals)}), confirming a downward bias.`);
    }
  }

  if (rsi !== null) {
    if (rsi < 32) {
      score += 1.5;
      observations.push(`RSI(14) at ${rsi.toFixed(1)} signals oversold pressure.`);
    } else if (rsi > 68) {
      score -= 1.5;
      observations.push(`RSI(14) at ${rsi.toFixed(1)} signals overbought pressure.`);
    } else if (rsi >= 52) {
      score += 0.5;
      observations.push(`RSI(14) at ${rsi.toFixed(1)} leans bullish.`);
    } else if (rsi <= 48) {
      score -= 0.5;
      observations.push(`RSI(14) at ${rsi.toFixed(1)} leans bearish.`);
    } else {
      observations.push(`RSI(14) sits balanced at ${rsi.toFixed(1)}.`);
    }
  }

  if (close > prev.close) {
    score += 0.5;
  } else if (close < prev.close) {
    score -= 0.5;
  }

  const signal: 'BUY' | 'SELL' = score >= 0 ? 'BUY' : 'SELL';
  const absScore = Math.abs(score);
  const strength: 'Strong' | 'Moderate' | 'Weak' =
    absScore >= 2.5 ? 'Strong' : absScore >= 1.25 ? 'Moderate' : 'Weak';

  const bandSpan =
    last.bbUpper !== null && last.bbLower !== null
      ? Math.max((last.bbUpper - last.bbLower) * 0.25, close * 0.001)
      : close * 0.002;

  const entryZone = formatPrice(close, decimals);
  const stopLoss =
    signal === 'BUY'
      ? formatPrice(Math.min(last.low, close - bandSpan), decimals)
      : formatPrice(Math.max(last.high, close + bandSpan), decimals);

  const takeProfit =
    signal === 'BUY'
      ? formatPrice(
          last.bbUpper !== null && last.bbUpper > close + bandSpan * 0.4
            ? last.bbUpper
            : close + bandSpan * 1.8,
          decimals,
        )
      : formatPrice(
          last.bbLower !== null && last.bbLower < close - bandSpan * 0.4
            ? last.bbLower
            : close - bandSpan * 1.8,
          decimals,
        );

  const summary =
    signal === 'BUY'
      ? `Bollinger Bands, trend moving averages, and short-term momentum align to the upside with ${strength.toLowerCase()} buying conviction.`
      : `Bollinger Bands, trend moving averages, and short-term momentum align to the downside with ${strength.toLowerCase()} selling conviction.`;

  return {
    signal,
    strength,
    bbPosition,
    entryZone,
    stopLoss,
    takeProfit,
    summary,
    observations: observations.slice(0, 4),
  };
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.get('/api/forex-candles', async (req: Request, res: Response) => {
  const rawSymbol = typeof req.query.symbol === 'string' ? req.query.symbol.toUpperCase().trim() : 'EURUSD';
  const rawTimeframe = typeof req.query.timeframe === 'string' ? req.query.timeframe.trim() : '1H';

  const pair = FOREX_PAIRS[rawSymbol];
  const tf = LIVE_TIMEFRAMES[rawTimeframe];

  if (!pair || !tf) {
    res.status(400).json({ error: 'Invalid forex pair or timeframe requested.' });
    return;
  }

  const cacheKey = `${rawSymbol}:${rawTimeframe}`;
  const cached = marketCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    res.json(cached.payload);
    return;
  }

  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(pair.ticker)}?range=${tf.range}&interval=${tf.interval}&includePrePost=false`;

    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; BBSignal/1.0)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      res.status(502).json({
        error: `Market data feed returned HTTP ${response.status} for ${pair.label}. Please try again shortly.`,
      });
      return;
    }

    const json = (await response.json()) as {
      chart?: {
        result?: Array<{
          timestamp?: number[];
          indicators?: {
            quote?: Array<{
              open?: Array<number | null>;
              high?: Array<number | null>;
              low?: Array<number | null>;
              close?: Array<number | null>;
            }>;
          };
        }>;
        error?: { description?: string } | null;
      };
    };

    const result = json.chart?.result?.[0];
    if (!result || !result.timestamp || !result.indicators?.quote?.[0]) {
      res.status(502).json({ error: `Unable to load price candles for ${pair.label}.` });
      return;
    }

    const timestamps = result.timestamp;
    const quote = result.indicators.quote[0];
    const opens = quote.open ?? [];
    const highs = quote.high ?? [];
    const lows = quote.low ?? [];
    const closes = quote.close ?? [];

    const cleanRows: Array<{ time: number; open: number; high: number; low: number; close: number }> = [];
    for (let i = 0; i < timestamps.length; i += 1) {
      const o = opens[i];
      const h = highs[i];
      const l = lows[i];
      const c = closes[i];
      if (
        typeof o === 'number' && Number.isFinite(o) &&
        typeof h === 'number' && Number.isFinite(h) &&
        typeof l === 'number' && Number.isFinite(l) &&
        typeof c === 'number' && Number.isFinite(c)
      ) {
        cleanRows.push({ time: timestamps[i], open: o, high: h, low: l, close: c });
      }
    }

    if (cleanRows.length < 25) {
      res.status(502).json({ error: `Not enough historical candles returned for ${pair.label}.` });
      return;
    }

    const closeSeries = cleanRows.map((r) => r.close);
    const bb = computeBollingerBands(closeSeries, 20, 2);
    const ema20 = computeEMA(closeSeries, 20);
    const ema50 = computeEMA(closeSeries, 50);
    const rsi = computeRSI(closeSeries, 14);

    const enrichedAll: Candle[] = cleanRows.map((row, idx) => ({
      time: row.time,
      open: row.open,
      high: row.high,
      low: row.low,
      close: row.close,
      bbUpper: bb[idx].upper,
      bbMiddle: bb[idx].middle,
      bbLower: bb[idx].lower,
      ema20: ema20[idx],
      ema50: ema50[idx],
    }));

    const analysis = evaluateTechnicalSignal(enrichedAll, rsi, pair.decimals);
    const visibleCandles = enrichedAll.slice(-90);
    const lastCandle = enrichedAll[enrichedAll.length - 1];
    const prevCandle = enrichedAll[enrichedAll.length - 2] ?? lastCandle;
    const changePct = prevCandle.close > 0 ? ((lastCandle.close - prevCandle.close) / prevCandle.close) * 100 : 0;

    const payload = {
      symbol: rawSymbol,
      pair: pair.label,
      name: pair.name,
      timeframe: tf.label,
      decimals: pair.decimals,
      currentPrice: lastCandle.close,
      changePct,
      rsi: rsi !== null ? Number(rsi.toFixed(1)) : null,
      bbUpper: lastCandle.bbUpper,
      bbMiddle: lastCandle.bbMiddle,
      bbLower: lastCandle.bbLower,
      ema20: lastCandle.ema20,
      ema50: lastCandle.ema50,
      updatedAt: new Date(lastCandle.time * 1000).toISOString(),
      candles: visibleCandles,
      analysis,
    };

    marketCache.set(cacheKey, {
      expiresAt: Date.now() + CACHE_TTL_MS,
      payload,
    });

    res.json(payload);
  } catch (err) {
    console.error('Market data fetch failed:', err);
    res.status(502).json({
      error: `Could not reach the live market feed for ${pair.label}. Check your connection and try again.`,
    });
  }
});

app.post('/api/analyze-chart', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(500).json({
      error: 'Chart reading service is not configured yet. Please check your GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const body = req.body as {
    imageBase64?: unknown;
    mimeType?: unknown;
    pairHint?: unknown;
    timeframeHint?: unknown;
  };

  if (typeof body.imageBase64 !== 'string' || typeof body.mimeType !== 'string') {
    res.status(400).json({ error: 'Please upload a valid PNG, JPEG, or WebP chart image.' });
    return;
  }

  const mimeType = body.mimeType.trim().toLowerCase();
  if (!ALLOWED_IMAGE_TYPES.has(mimeType)) {
    res.status(400).json({ error: 'Unsupported image format. Use PNG, JPEG, or WebP.' });
    return;
  }

  const cleanedBase64 = body.imageBase64
    .replace(/^data:image\/(png|jpeg|webp);base64,/i, '')
    .replace(/\s+/g, '');

  if (!cleanedBase64 || cleanedBase64.length > Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 1024) {
    res.status(400).json({ error: 'Image is empty or exceeds the 8 MB upload limit.' });
    return;
  }

  if (!/^[A-Za-z0-9+/=]+$/.test(cleanedBase64)) {
    res.status(400).json({ error: 'Invalid base64 image encoding.' });
    return;
  }

  const buffer = Buffer.from(cleanedBase64, 'base64');
  if (buffer.length > MAX_IMAGE_BYTES || !hasValidImageMagicBytes(buffer, mimeType)) {
    res.status(400).json({ error: 'Uploaded file does not match a valid PNG, JPEG, or WebP image.' });
    return;
  }

  const pairHint =
    typeof body.pairHint === 'string' && body.pairHint.trim().length > 0
      ? body.pairHint.trim().slice(0, 24).replace(/[<>{}]/g, '')
      : '';

  const rawTimeframe = typeof body.timeframeHint === 'string' ? body.timeframeHint.trim() : 'Auto';
  const timeframeHint = ALLOWED_TIMEFRAMES.has(rawTimeframe) ? rawTimeframe : 'Auto';

  const systemInstruction = `You are BB Signal, an expert technical forex chart analyst.
Your sole job is to examine the uploaded trading chart screenshot and return a decisive, honest BUY or SELL reading.
Rules:
1. If the image is NOT a financial/forex/crypto/commodity price chart (for example a photo, meme, blank screen, or document), set isChartValid to false and explain briefly in summary.
2. When it IS a chart, you must commit strictly to either "BUY" or "SELL" in the signal field based on visible price action, trend structure, candlestick patterns, support/resistance, and Bollinger Bands or any visible indicators (moving averages, RSI, MACD). Do NOT hedge with "HOLD" or "WAIT".
3. Rate strength as "Strong", "Moderate", or "Weak" based purely on chart clarity and indicator alignment.
4. Read the currency pair and timeframe directly from the chart headers if visible; otherwise use the user hints or "Unknown Pair" / "Unspecified".
5. Only cite exact numeric prices for entryZone, stopLoss, and takeProfit if you can actually read them on the chart's price axis; otherwise describe the structural level concisely (e.g. "Recent swing low").
6. Keep summary concise (1-2 plain sentences) and provide 2 to 4 crisp bullet observations.`;

  const promptParts = [
    'Analyze this forex chart screenshot and give a decisive BUY or SELL signal.',
    pairHint ? `User pair hint: ${pairHint}` : 'Detect the pair from the chart image if visible.',
    timeframeHint !== 'Auto' ? `User timeframe hint: ${timeframeHint}` : 'Detect the timeframe from the chart image if visible.',
  ].join(' ');

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'low' },
      store: false,
      input: [
        {
          type: 'image',
          mime_type: mimeType,
          data: cleanedBase64,
        },
        {
          type: 'text',
          text: promptParts,
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            isChartValid: { type: 'boolean' },
            signal: { type: 'string', enum: ['BUY', 'SELL'] },
            pair: { type: 'string' },
            timeframe: { type: 'string' },
            strength: { type: 'string', enum: ['Strong', 'Moderate', 'Weak'] },
            bbPosition: { type: 'string' },
            entryZone: { type: 'string' },
            stopLoss: { type: 'string' },
            takeProfit: { type: 'string' },
            summary: { type: 'string' },
            observations: {
              type: 'array',
              items: { type: 'string' },
            },
          },
          required: [
            'isChartValid',
            'signal',
            'pair',
            'timeframe',
            'strength',
            'bbPosition',
            'entryZone',
            'stopLoss',
            'takeProfit',
            'summary',
            'observations',
          ],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'The chart reader returned an empty response. Please try another screenshot.' });
      return;
    }

    const parsed = JSON.parse(rawText) as {
      isChartValid: boolean;
      signal: 'BUY' | 'SELL';
      pair: string;
      timeframe: string;
      strength: 'Strong' | 'Moderate' | 'Weak';
      bbPosition: string;
      entryZone: string;
      stopLoss: string;
      takeProfit: string;
      summary: string;
      observations: string[];
    };

    if (!parsed.isChartValid) {
      res.status(422).json({
        error: parsed.summary || 'This image does not look like a forex price chart. Please upload a clear candlestick or line chart.',
      });
      return;
    }

    res.json({
      signal: parsed.signal === 'SELL' ? 'SELL' : 'BUY',
      pair: parsed.pair || pairHint || 'Unknown Pair',
      timeframe: parsed.timeframe || (timeframeHint !== 'Auto' ? timeframeHint : 'Unspecified'),
      strength: ['Strong', 'Moderate', 'Weak'].includes(parsed.strength) ? parsed.strength : 'Moderate',
      bbPosition: parsed.bbPosition || 'Price action read',
      entryZone: parsed.entryZone || 'Current market price',
      stopLoss: parsed.stopLoss || 'Beyond recent swing',
      takeProfit: parsed.takeProfit || 'Next structural level',
      summary: parsed.summary,
      observations: Array.isArray(parsed.observations) ? parsed.observations.slice(0, 4) : [],
      analyzedAt: new Date().toISOString(),
    });
  } catch (err: unknown) {
    console.error('Chart analysis failed:', err);
    const message = err instanceof Error ? err.message : String(err);
    if (/PERMISSION_DENIED|API_KEY_INVALID|403/i.test(message)) {
      res.status(403).json({
        error: 'Unable to authenticate with the analysis service. Please verify your API key in Settings > Secrets.',
      });
      return;
    }
    if (/RESOURCE_EXHAUSTED|429/i.test(message)) {
      res.status(429).json({
        error: 'Rate limit reached. Please wait a moment and try reading the chart again.',
      });
      return;
    }
    res.status(502).json({
      error: 'Could not read the chart right now. Please try again with a clearer screenshot.',
    });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((req: Request, res: Response, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`BB Signal server running at http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start BB Signal server:', err);
  process.exit(1);
});
