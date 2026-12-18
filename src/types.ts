export type SignalDirection = 'BUY' | 'SELL';
export type SignalStrength = 'Strong' | 'Moderate' | 'Weak';

export interface SignalReading {
  signal: SignalDirection;
  pair: string;
  timeframe: string;
  strength: SignalStrength;
  bbPosition: string;
  entryZone: string;
  stopLoss: string;
  takeProfit: string;
  summary: string;
  observations: string[];
  analyzedAt: string;
}

export interface ForexCandle {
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

export interface LiveForexResponse {
  symbol: string;
  pair: string;
  name: string;
  timeframe: string;
  decimals: number;
  currentPrice: number;
  changePct: number;
  rsi: number | null;
  bbUpper: number | null;
  bbMiddle: number | null;
  bbLower: number | null;
  ema20: number | null;
  ema50: number | null;
  updatedAt: string;
  candles: ForexCandle[];
  analysis: {
    signal: SignalDirection;
    strength: SignalStrength;
    bbPosition: string;
    entryZone: string;
    stopLoss: string;
    takeProfit: string;
    summary: string;
    observations: string[];
  };
}

export interface HistoryEntry {
  id: string;
  source: 'Screenshot' | 'Live BB';
  pair: string;
  timeframe: string;
  signal: SignalDirection;
  strength: SignalStrength;
  entryZone: string;
  stopLoss: string;
  takeProfit: string;
  bbPosition: string;
  summary: string;
  observations: string[];
  analyzedAt: string;
}

export const FOREX_PAIR_LIST = [
  { symbol: 'EURUSD', label: 'EUR/USD' },
  { symbol: 'GBPUSD', label: 'GBP/USD' },
  { symbol: 'USDJPY', label: 'USD/JPY' },
  { symbol: 'XAUUSD', label: 'XAU/USD' },
  { symbol: 'AUDUSD', label: 'AUD/USD' },
  { symbol: 'USDCAD', label: 'USD/CAD' },
  { symbol: 'USDCHF', label: 'USD/CHF' },
  { symbol: 'GBPJPY', label: 'GBP/JPY' },
] as const;

export const LIVE_TIMEFRAME_OPTIONS = ['15m', '1H', '1D', '1W'] as const;
export const SCREENSHOT_TIMEFRAME_OPTIONS = ['Auto', '1m', '5m', '15m', '30m', '1H', '4H', '1D', '1W'] as const;
