import { HistoryEntry, MAX_HISTORY, RoadConfig, getLanePresetLabel, sanitizeConfig } from '../types/road';

const CURRENT_KEY = 'road-display:current:v1';
const HISTORY_KEY = 'road-display:history:v1';

export function loadSavedConfig(): RoadConfig {
  try {
    const raw = localStorage.getItem(CURRENT_KEY);
    if (!raw) return sanitizeConfig({});
    return sanitizeConfig(JSON.parse(raw));
  } catch {
    return sanitizeConfig({});
  }
}

export function saveCurrentConfig(config: RoadConfig): void {
  try {
    localStorage.setItem(CURRENT_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .slice(0, MAX_HISTORY)
      .filter((item) => item && typeof item === 'object' && typeof item.id === 'string')
      .map((item) => ({
        id: String(item.id),
        name: typeof item.name === 'string' && item.name.trim() ? item.name.trim() : '保存済み設定',
        savedAt: typeof item.savedAt === 'string' ? item.savedAt : '',
        presetId: typeof item.presetId === 'string' ? item.presetId : null,
        presetName: typeof item.presetName === 'string' ? item.presetName : undefined,
        config: sanitizeConfig(item.config),
      }));
  } catch {
    return [];
  }
}

export function persistHistory(entries: HistoryEntry[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(entries.slice(0, MAX_HISTORY)));
  } catch {
    // Ignore storage quota errors
  }
}

export function formatTimestamp(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${y}/${m}/${d} ${hh}:${mm}`;
}

export function addHistoryEntry(
  existing: HistoryEntry[],
  config: RoadConfig,
  customName?: string,
  presetId?: string | null,
  presetName?: string
): HistoryEntry[] {
  const now = new Date();
  const baseLabel = presetName ? `${presetName} · ` : '';
  const defaultLabel = `${baseLabel}${getLanePresetLabel(config.laneCount, config.laneDirection)} · ${Math.round(config.speed)}px/s · ${Math.round(config.angleDeg)}°`;
  const entry: HistoryEntry = {
    id: `${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
    name: customName && customName.trim() ? customName.trim() : defaultLabel,
    savedAt: formatTimestamp(now),
    presetId: presetId ?? null,
    presetName,
    config: sanitizeConfig(config),
  };
  // FIFO: keep latest MAX_HISTORY entries (newest at top, oldest dropped when > 5)
  const next = [entry, ...existing].slice(0, MAX_HISTORY);
  persistHistory(next);
  return next;
}

export function overwriteHistoryEntry(
  existing: HistoryEntry[],
  id: string,
  config: RoadConfig,
  presetId?: string | null,
  presetName?: string
): HistoryEntry[] {
  const next = existing.map((item) =>
    item.id === id
      ? {
          ...item,
          savedAt: formatTimestamp(new Date()),
          presetId: presetId ?? null,
          presetName: presetName ?? item.presetName,
          config: sanitizeConfig(config),
        }
      : item
  );
  persistHistory(next);
  return next;
}

export function deleteHistoryEntry(existing: HistoryEntry[], id: string): HistoryEntry[] {
  const next = existing.filter((item) => item.id !== id);
  persistHistory(next);
  return next;
}
