import type { HistoryEntry } from '../types';

const STORAGE_KEY = 'bb_signal_history_v1';
const MAX_ENTRIES = 25;

export function loadSignalHistory(): HistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is HistoryEntry =>
        item &&
        typeof item.id === 'string' &&
        (item.signal === 'BUY' || item.signal === 'SELL') &&
        typeof item.pair === 'string' &&
        typeof item.analyzedAt === 'string',
    );
  } catch {
    return [];
  }
}

export function saveSignalHistory(entries: HistoryEntry[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_ENTRIES)));
  } catch {
    // Ignore storage quota errors in restricted browsing modes
  }
}

export function appendSignalHistory(
  existing: HistoryEntry[],
  entry: Omit<HistoryEntry, 'id'>,
): HistoryEntry[] {
  const newEntry: HistoryEntry = {
    ...entry,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  };
  const next = [newEntry, ...existing].slice(0, MAX_ENTRIES);
  saveSignalHistory(next);
  return next;
}

export function clearSignalHistory(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
