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

const DEFAULT_AUTO_HIDE_MS = 20000;

export default function App() {
  const [config, setConfig] = useState<RoadConfig>(() => loadSavedConfig());
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [panelVisible, setPanelVisible] = useState<boolean>(true);
  const [hintVisible, setHintVisible] = useState<boolean>(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const hideTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const autoHidePausedRef = useRef<boolean>(false);
  const autoHideMsRef = useRef<number>(DEFAULT_AUTO_HIDE_MS);
  autoHideMsRef.current = Math.max(5, Math.min(120, config.autoHideSeconds ?? 20)) * 1000;
  const wakeLock = useWakeLock();

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2400);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Track Fullscreen API state (standard + webkit vendor events)
  useEffect(() => {
    const syncFullscreen = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
    };
    syncFullscreen();
    document.addEventListener('fullscreenchange', syncFullscreen);
    document.addEventListener('webkitfullscreenchange', syncFullscreen as EventListener);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen);
      document.removeEventListener('webkitfullscreenchange', syncFullscreen as EventListener);
    };
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };

    const currentFs = document.fullscreenElement || doc.webkitFullscreenElement;
    if (currentFs) {
      try {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      } catch {
        showToast('全画面を終了できませんでした');
      }
      return;
    }

    const requestFn = root.requestFullscreen || root.webkitRequestFullscreen;
    if (!requestFn) {
      showToast('共有 → ホーム画面に追加で全画面起動できます');
      return;
    }

    try {
      await requestFn.call(root);
    } catch {
      showToast('共有 → ホーム画面に追加で全画面起動できます');
    }
  }, [showToast]);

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
    }, autoHideMsRef.current);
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

  // Initial 20s auto-hide + brief subtle hint fade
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
        ('offsetX' in patch ||
          'offsetY' in patch ||
          'guideOffsetX' in patch ||
          'guideOffsetY' in patch ||
          'cameraZoom' in patch ||
          'autoHideSeconds' in patch ||
          'isPlaying' in patch)
      )
    ) {
      setActivePresetId(null);
    }
    if ('autoHideSeconds' in patch) {
      const sec = Math.max(5, Math.min(120, Number(patch.autoHideSeconds) || 20));
      autoHideMsRef.current = sec * 1000;
      scheduleAutoHide();
    }
  }, [scheduleAutoHide]);

  const handleDragOffset = useCallback((dx: number, dy: number) => {
    setConfig((prev) => ({
      ...prev,
      offsetX: Math.max(-1000, Math.min(1000, prev.offsetX + dx)),
      offsetY: Math.max(-1000, Math.min(1000, prev.offsetY + dy)),
    }));
  }, []);

  const handleDragGuideOffset = useCallback((dx: number, dy: number) => {
    setConfig((prev) => ({
      ...prev,
      guideOffsetX: Math.max(-1000, Math.min(1000, prev.guideOffsetX + dx)),
      guideOffsetY: Math.max(-1000, Math.min(1000, prev.guideOffsetY + dy)),
    }));
  }, []);

  const handleResizeGuide = useCallback((guideLength: number, guideWidth: number) => {
    setConfig((prev) => ({
      ...prev,
      guideLength: Math.max(80, Math.min(1600, Math.round(guideLength))),
      guideWidth: Math.max(40, Math.min(800, Math.round(guideWidth))),
    }));
  }, []);

  const handleZoomChange = useCallback((zoom: number) => {
    const clamped = Math.max(0.5, Math.min(2.5, Math.round(zoom * 100) / 100));
    setConfig((prev) => ({
      ...prev,
      cameraZoom: clamped,
    }));
  }, []);

  const handleResetPosition = useCallback(() => {
    setConfig((prev) => ({
      ...prev,
      offsetX: 0,
      offsetY: 0,
      guideOffsetX: 0,
      guideOffsetY: 0,
      angleDeg: 0,
      cameraZoom: 1.0,
    }));
  }, []);

  const handleResetDefaults = useCallback(() => {
    // Keep history untouched while restoring default road settings
    setConfig(sanitizeConfig(DEFAULT_CONFIG));
    setActivePresetId(null);
    showToast('デフォルト設定に戻しました（履歴は保持）');
  }, [showToast]);

  const handleApplyPreset = useCallback(
    (id: string) => {
      const found = PRESETS.find((p) => p.id === id);
      if (!found) return;
      setConfig((prev) =>
        sanitizeConfig({
          ...DEFAULT_CONFIG,
          ...found.config,
          // Keep user's placed model-car coordinates, scale, zoom, and UI timer so framing stays aligned
          offsetX: prev.offsetX,
          offsetY: prev.offsetY,
          guideOffsetX: prev.guideOffsetX,
          guideOffsetY: prev.guideOffsetY,
          guideScale: prev.guideScale,
          guideLength: prev.guideLength,
          guideWidth: prev.guideWidth,
          cameraZoom: prev.cameraZoom,
          autoHideSeconds: prev.autoHideSeconds,
          isPlaying: true,
        })
      );
      setActivePresetId(id);
      showToast(`プリセット「${found.name}」を適用しました`);
    },
    [showToast]
  );

  const handleSaveHistory = useCallback(
    (customName?: string) => {
      const presetName = PRESETS.find((p) => p.id === activePresetId)?.name;
      setHistory((prev) => {
        const next = addHistoryEntry(prev, config, customName, activePresetId, presetName);
        showToast(`現在の設定を保存しました（${next.length}/5件）`);
        return next;
      });
    },
    [activePresetId, config, showToast]
  );

  const handleApplyHistory = useCallback(
    (entry: HistoryEntry) => {
      setConfig(sanitizeConfig(entry.config));
      setActivePresetId(entry.presetId ?? null);
      showToast(`履歴「${entry.name}」を適用しました`);
    },
    [showToast]
  );

  const handleOverwriteHistory = useCallback(
    (id: string) => {
      const presetName = PRESETS.find((p) => p.id === activePresetId)?.name;
      setHistory((prev) => overwriteHistoryEntry(prev, id, config, activePresetId, presetName));
      showToast('履歴スナップショットを上書き保存しました');
    },
    [activePresetId, config, showToast]
  );

  const handleDeleteHistory = useCallback(
    (id: string) => {
      setHistory((prev) => deleteHistoryEntry(prev, id));
      showToast('履歴を1件削除しました');
    },
    [showToast]
  );

  const handleImportConfig = useCallback(
    (cfg: RoadConfig) => {
      setConfig(sanitizeConfig(cfg));
      setActivePresetId(null);
      showToast('JSON設定を復元しました（欠損キーは初期値補完）');
    },
    [showToast]
  );

  return (
    <main className="relative h-full w-full overflow-hidden bg-[#111418]">
      <RoadCanvas
        config={config}
        onDragOffset={handleDragOffset}
        onDragGuideOffset={handleDragGuideOffset}
        onResizeGuide={handleResizeGuide}
        onZoomChange={handleZoomChange}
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

      {/* Action confirmation toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed top-4 left-4 z-40 rounded-lg border border-amber-400/45 bg-[#111418]/90 px-3.5 py-2 text-xs font-medium text-amber-200 shadow-lg backdrop-blur-md transition-opacity duration-200"
        >
          {toastMessage}
        </div>
      )}

      {/* Brief non-intrusive boot gesture hint */}
      <div
        className={`pointer-events-none fixed bottom-4 left-4 z-20 rounded-lg border border-white/10 bg-[#111418]/78 px-3 py-1.5 text-[11px] text-slate-300 backdrop-blur-md transition-opacity duration-500 ${
          hintVisible ? 'opacity-100' : 'opacity-0'
        }`}
      >
        ガイド枠ドラッグで移動 · 角ドラッグでサイズ変更 · 背景ドラッグで道路移動 · ホイール／ピンチでズーム · ダブルタップで設定開閉
      </div>

      <SettingsPanel
        visible={panelVisible}
        config={config}
        activePresetId={activePresetId}
        history={history}
        wakeLockActive={wakeLock.active}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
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
