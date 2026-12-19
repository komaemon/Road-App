import { useCallback, useEffect, useRef, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { RoadCanvas } from './components/RoadCanvas';
import { SettingsPanel } from './components/SettingsPanel';
import { useWakeLock } from './hooks/useWakeLock';
import { DEFAULT_CONFIG, HistoryEntry, PRESETS, RoadConfig, sanitizeConfig } from './types/road';
import {
  addHistoryEntry,
  deleteHistoryEntry,
  loadHistory,
  loadSavedConfig,
  overwriteHistoryEntry,
  saveCurrentConfig,
} from './utils/storage';

const AUTO_HIDE_MS = 5000;

export default function App() {
  const [config, setConfig] = useState<RoadConfig>(() => loadSavedConfig());
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [panelVisible, setPanelVisible] = useState<boolean>(true);
  const [hintVisible, setHintVisible] = useState<boolean>(true);

  const hideTimerRef = useRef<number | null>(null);
  const autoHidePausedRef = useRef<boolean>(false);
  const wakeLock = useWakeLock();

  // Persist current settings safely (debounced)
  useEffect(() => {
    const id = window.setTimeout(() => {
      saveCurrentConfig(config);
    }, 180);
    return () => window.clearTimeout(id);
  }, [config]);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleAutoHide = useCallback(() => {
    clearHideTimer();
    if (autoHidePausedRef.current) return;
    hideTimerRef.current = window.setTimeout(() => {
      setPanelVisible(false);
    }, AUTO_HIDE_MS);
  }, [clearHideTimer]);

  const revealPanel = useCallback(() => {
    setPanelVisible(true);
    scheduleAutoHide();
  }, [scheduleAutoHide]);

  const handleTogglePanel = useCallback(() => {
    setPanelVisible((prev) => {
      const next = !prev;
      if (next) {
        scheduleAutoHide();
      } else {
        clearHideTimer();
      }
      return next;
    });
  }, [clearHideTimer, scheduleAutoHide]);

  const handlePauseAutoHide = useCallback(
    (paused: boolean) => {
      autoHidePausedRef.current = paused;
      if (paused) {
        clearHideTimer();
      } else if (panelVisible) {
        scheduleAutoHide();
      }
    },
    [clearHideTimer, panelVisible, scheduleAutoHide]
  );

  // Initial 5s auto-hide + brief subtle hint fade
  useEffect(() => {
    scheduleAutoHide();
    const hintTimer = window.setTimeout(() => setHintVisible(false), 3800);
    return () => {
      clearHideTimer();
      window.clearTimeout(hintTimer);
    };
  }, [clearHideTimer, scheduleAutoHide]);

  // Global mousemove wake (covers hovering anywhere on desktop / iPad trackpad)
  useEffect(() => {
    const handleMouseMove = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.buttons === 0) {
        revealPanel();
      }
    };
    window.addEventListener('pointermove', handleMouseMove, { passive: true });
    return () => window.removeEventListener('pointermove', handleMouseMove);
  }, [revealPanel]);

  const handleUpdate = useCallback((patch: Partial<RoadConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...patch };
      return next;
    });
    if (
      !(
        Object.keys(patch).length === 1 &&
        ('offsetX' in patch || 'offsetY' in patch || 'isPlaying' in patch)
      )
    ) {
      setActivePresetId(null);
    }
  }, []);

  const handleDragOffset = useCallback((dx: number, dy: number) => {
    setConfig((prev) => ({
      ...prev,
      offsetX: Math.max(-1000, Math.min(1000, prev.offsetX + dx)),
      offsetY: Math.max(-1000, Math.min(1000, prev.offsetY + dy)),
    }));
  }, []);

  const handleResetPosition = useCallback(() => {
    setConfig((prev) => ({
      ...prev,
      offsetX: 0,
      offsetY: 0,
      angleDeg: 0,
    }));
  }, []);

  const handleResetDefaults = useCallback(() => {
    // Keep history untouched while restoring default road settings
    setConfig(sanitizeConfig(DEFAULT_CONFIG));
    setActivePresetId(null);
  }, []);

  const handleApplyPreset = useCallback((id: string) => {
    const found = PRESETS.find((p) => p.id === id);
    if (!found) return;
    setConfig((prev) =>
      sanitizeConfig({
        ...DEFAULT_CONFIG,
        ...found.config,
        // Keep user's placed guide size & position so placed model car stays aligned
        offsetX: prev.offsetX,
        offsetY: prev.offsetY,
        showGuide: prev.showGuide,
        guideLength: prev.guideLength,
        guideWidth: prev.guideWidth,
        guideColor: prev.guideColor,
        guideOpacity: prev.guideOpacity,
        isPlaying: true,
      })
    );
    setActivePresetId(id);
  }, []);

  const handleSaveHistory = useCallback(
    (customName?: string) => {
      setHistory((prev) => addHistoryEntry(prev, config, customName));
    },
    [config]
  );

  const handleApplyHistory = useCallback((entry: HistoryEntry) => {
    setConfig(sanitizeConfig(entry.config));
    setActivePresetId(null);
  }, []);

  const handleOverwriteHistory = useCallback(
    (id: string) => {
      setHistory((prev) => overwriteHistoryEntry(prev, id, config));
    },
    [config]
  );

  const handleDeleteHistory = useCallback((id: string) => {
    setHistory((prev) => deleteHistoryEntry(prev, id));
  }, []);

  const handleImportConfig = useCallback((cfg: RoadConfig) => {
    setConfig(sanitizeConfig(cfg));
    setActivePresetId(null);
  }, []);

  return (
    <main className="relative h-full w-full overflow-hidden bg-[#111418]">
      <RoadCanvas
        config={config}
        onDragOffset={handleDragOffset}
        onDoubleTap={handleTogglePanel}
        onPointerActivity={revealPanel}
      />

      {/* Minimal reveal handle visible only when panel is closed & user touches or briefly on boot */}
      {!panelVisible && (
        <button
          type="button"
          onClick={revealPanel}
          aria-label="設定パネルを開く"
          className="fixed top-4 right-4 z-20 inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/12 bg-[#111418]/60 text-slate-200 opacity-35 hover:opacity-100 active:opacity-100 backdrop-blur-md transition-opacity duration-200"
        >
          <SlidersHorizontal className="h-4.5 w-4.5" />
        </button>
      )}

      {/* Brief non-intrusive boot gesture hint */}
      <div
        className={`pointer-events-none fixed bottom-4 left-4 z-20 rounded-lg border border-white/10 bg-[#111418]/78 px-3 py-1.5 text-[11px] text-slate-300 backdrop-blur-md transition-opacity duration-500 ${
          hintVisible ? 'opacity-100' : 'opacity-0'
        }`}
      >
        ダブルタップで設定開閉 · ドラッグで位置調整 · 5秒無操作で自動非表示
      </div>

      <SettingsPanel
        visible={panelVisible}
        config={config}
        activePresetId={activePresetId}
        history={history}
        wakeLockActive={wakeLock.active}
        onUpdate={handleUpdate}
        onResetPosition={handleResetPosition}
        onResetDefaults={handleResetDefaults}
        onApplyPreset={handleApplyPreset}
        onSaveHistory={handleSaveHistory}
        onApplyHistory={handleApplyHistory}
        onOverwriteHistory={handleOverwriteHistory}
        onDeleteHistory={handleDeleteHistory}
        onImportConfig={handleImportConfig}
        onClose={() => {
          clearHideTimer();
          setPanelVisible(false);
        }}
        onUserInteract={scheduleAutoHide}
        onPauseAutoHide={handlePauseAutoHide}
      />
    </main>
  );
}
