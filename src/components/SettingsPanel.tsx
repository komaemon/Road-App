import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Crosshair,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  APP_VERSION,
  AuxiliaryMarking,
  CenterLineType,
  HistoryEntry,
  LaneArrowMode,
  LaneDirection,
  MAX_HISTORY,
  PRESETS,
  PedestrianDirMode,
  RoadConfig,
  ShoulderStyle,
  SidewalkPattern,
  SpeedLimitColor,
  SpeedLimitMarking,
  TrafficLightPhase,
  VergeTheme,
  WeatherMode,
  getGuideLinkScale,
  getLanePresetLabel,
  sanitizeConfig,
} from '../types/road';
import {
  ColorRow,
  SectionHeader,
  SegmentedControl,
  SliderNumberField,
  ToggleRow,
} from './ControlFields';
import { PWAInstallButton } from './PWAInstallButton';

type TabKey = 'drive' | 'road' | 'surface' | 'weather' | 'roadside' | 'preset';

const TAB_ITEMS: Array<{ key: TabKey; label: string }> = [
  { key: 'drive', label: '走行・ガイド' },
  { key: 'road', label: '道路・線' },
  { key: 'surface', label: '路面・積雪' },
  { key: 'weather', label: '天候・光' },
  { key: 'roadside', label: '路外設備' },
  { key: 'preset', label: '保存・履歴' },
];

interface SettingsPanelProps {
  visible: boolean;
  config: RoadConfig;
  activePresetId: string | null;
  history: HistoryEntry[];
  wakeLockActive: boolean;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onUpdate: (patch: Partial<RoadConfig>) => void;
  onResetPosition: () => void;
  onResetDefaults: () => void;
  onApplyPreset: (id: string) => void;
  onSaveHistory: (customName?: string) => void;
  onApplyHistory: (entry: HistoryEntry) => void;
  onOverwriteHistory: (id: string) => void;
  onDeleteHistory: (id: string) => void;
  onImportConfig: (cfg: RoadConfig) => void;
  onClose: () => void;
  onUserInteract: () => void;
  onPauseAutoHide: (paused: boolean) => void;
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  visible,
  config,
  activePresetId,
  history,
  wakeLockActive,
  isFullscreen,
  onToggleFullscreen,
  onUpdate,
  onResetPosition,
  onResetDefaults,
  onApplyPreset,
  onSaveHistory,
  onApplyHistory,
  onOverwriteHistory,
  onDeleteHistory,
  onImportConfig,
  onClose,
  onUserInteract,
  onPauseAutoHide,
}) => {
  const [tab, setTab] = useState<TabKey>('drive');
  const [saveLabel, setSaveLabel] = useState('');
  const [jsonText, setJsonText] = useState('');
  const [jsonStatus, setJsonStatus] = useState<{ kind: 'ok' | 'err'; message: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const handleCopyJson = async () => {
    const serialized = JSON.stringify(config, null, 2);
    setJsonText(serialized);
    try {
      await navigator.clipboard.writeText(serialized);
      setCopied(true);
      setJsonStatus({ kind: 'ok', message: '現在の設定JSONをコピーしました。' });
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setJsonStatus({ kind: 'ok', message: '下の欄に出力しました。手動でコピーしてください。' });
    }
  };

  const handleImportJson = () => {
    const trimmed = jsonText.trim();
    if (!trimmed) {
      setJsonStatus({ kind: 'err', message: 'JSON文字列を貼り付けてください。' });
      return;
    }
    try {
      const parsed = JSON.parse(trimmed);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('JSON object required');
      }
      const merged = sanitizeConfig(parsed);
      onImportConfig(merged);
      setJsonStatus({ kind: 'ok', message: '設定を復元しました（欠損項目は初期値で補完）。' });
    } catch {
      setJsonStatus({ kind: 'err', message: 'JSONの形式が正しくありません。' });
    }
  };

  const handleSave = () => {
    onSaveHistory(saveLabel);
    setSaveLabel('');
  };

  const autoHideSec = Math.round(config.autoHideSeconds ?? 20);

  return (
    <aside
      aria-label="Road Display 設定パネル"
      onPointerDown={onUserInteract}
      onPointerMove={onUserInteract}
      onWheel={onUserInteract}
      onFocusCapture={() => onPauseAutoHide(true)}
      onBlurCapture={() => onPauseAutoHide(false)}
      className={`fixed z-30 flex flex-col border border-white/12 bg-[#111418]/86 text-slate-100 shadow-2xl backdrop-blur-xl transition-all duration-200 ease-out
        inset-x-0 bottom-0 max-h-[74vh] rounded-t-2xl
        md:inset-x-auto md:top-3 md:right-3 md:bottom-3 md:max-h-none md:w-[362px] md:rounded-xl
        ${
          visible
            ? 'translate-y-0 md:translate-x-0 opacity-100 pointer-events-auto'
            : 'translate-y-full md:translate-y-0 md:translate-x-[calc(100%+20px)] opacity-0 pointer-events-none'
        }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-4 pt-3.5 pb-2.5 border-b border-white/10 shrink-0">
        <div className="min-w-0">
          <div className="flex items-baseline gap-2">
            <h1 className="font-display text-sm font-bold tracking-tight text-white whitespace-nowrap">
              Road Display
            </h1>
            <span className="font-mono-num text-[11px] text-amber-300/90 font-semibold">
              {APP_VERSION}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 whitespace-nowrap truncate">
            {wakeLockActive ? 'スリープ防止中' : 'タッチ操作で復帰'} · {autoHideSec}秒で自動非表示
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleFullscreen}
            title={isFullscreen ? '全画面を終了' : '全画面表示'}
            aria-label={isFullscreen ? '全画面を終了' : '全画面表示'}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
              isFullscreen
                ? 'border-amber-400/55 bg-amber-500/20 text-amber-300'
                : 'border-white/12 bg-white/6 text-slate-300 hover:bg-white/14 hover:text-white'
            }`}
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => onUpdate({ isPlaying: !config.isPlaying })}
            title={config.isPlaying ? '一時停止' : '再生'}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
              config.isPlaying
                ? 'border-white/12 bg-white/8 text-slate-100 hover:bg-white/14'
                : 'border-amber-400/50 bg-amber-500 text-[#111418]'
            }`}
          >
            {config.isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="パネルを閉じる"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 bg-white/6 text-slate-300 hover:bg-white/14 hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Subdivided 6-Category Navigation Tabs (3x2 grid for crisp readability & touch targets) */}
      <div className="grid grid-cols-3 gap-1.5 px-3 py-2 border-b border-white/10 shrink-0">
        {TAB_ITEMS.map((item) => {
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`min-h-[34px] rounded-lg px-2 text-[11px] font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-amber-500 text-[#111418] font-semibold'
                  : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Quick Preset Dropdown (accessible from every tab) */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-white/10 shrink-0">
        <label
          htmlFor="quick-preset-select"
          className="text-[11px] font-medium text-slate-400 whitespace-nowrap shrink-0"
        >
          プリセット
        </label>
        <div className="relative flex-1 min-w-0">
          <select
            id="quick-preset-select"
            value={activePresetId ?? ''}
            onChange={(e) => {
              const id = e.target.value;
              if (id) onApplyPreset(id);
            }}
            className="w-full min-h-[34px] appearance-none rounded-lg border border-white/14 bg-white/6 pl-2.5 pr-8 text-[12px] font-medium text-slate-100 focus:border-amber-400/80 focus:outline-none transition-colors truncate"
          >
            <option value="" className="bg-[#181c22] text-slate-400">
              プリセットを選択…（カスタム）
            </option>
            {PRESETS.map((preset) => (
              <option
                key={preset.id}
                value={preset.id}
                className="bg-[#181c22] text-slate-100"
              >
                {preset.name}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
        </div>
      </div>

      {/* Scrollable Control Body */}
      <div className="panel-scrollable safe-inset-panel flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
        {tab === 'drive' && (
          <>
            <SectionHeader title="走行・向き（左向きが 0°）" />
            <SliderNumberField
              label="車速"
              value={config.speed}
              min={0}
              max={1800}
              step={10}
              unit="px/s"
              onChange={(speed) => onUpdate({ speed })}
            />
            <SliderNumberField
              label="進行方向"
              hint="0° = 左"
              value={config.angleDeg}
              min={-180}
              max={180}
              step={1}
              unit="°"
              onChange={(angleDeg) => onUpdate({ angleDeg })}
            />
            <div className="flex items-center gap-1.5 pt-0.5">
              {[-90, 0, 90, 180].map((deg) => (
                <button
                  key={deg}
                  type="button"
                  onClick={() => onUpdate({ angleDeg: deg })}
                  className={`flex-1 min-h-[32px] rounded-md font-mono-num text-[11px] border transition-colors ${
                    Math.round(config.angleDeg) === deg
                      ? 'border-amber-400/60 bg-amber-500/20 text-amber-300'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {deg === 0 ? '0° 左' : `${deg > 0 ? '+' : ''}${deg}°`}
                </button>
              ))}
            </div>

            <SliderNumberField
              label="カメラズーム"
              hint="ホイール／ピンチ対応"
              value={config.cameraZoom}
              min={0.5}
              max={2.5}
              step={0.05}
              unit="x"
              onChange={(cameraZoom) => onUpdate({ cameraZoom })}
            />
            <div className="flex items-center gap-1.5 pt-0.5">
              {[0.5, 1, 1.5, 2].map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => onUpdate({ cameraZoom: z })}
                  className={`flex-1 min-h-[32px] rounded-md font-mono-num text-[11px] border transition-colors ${
                    Math.abs(config.cameraZoom - z) < 0.025
                      ? 'border-amber-400/60 bg-amber-500/20 text-amber-300'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {z.toFixed(1)}x
                </button>
              ))}
            </div>

            <SectionHeader title="表示位置（背景ドラッグで移動可）" />
            <SliderNumberField
              label="横位置 (X)"
              value={Math.round(config.offsetX)}
              min={-600}
              max={600}
              step={1}
              unit="px"
              onChange={(offsetX) => onUpdate({ offsetX })}
            />
            <SliderNumberField
              label="縦位置 (Y)"
              value={Math.round(config.offsetY)}
              min={-600}
              max={600}
              step={1}
              unit="px"
              onChange={(offsetY) => onUpdate({ offsetY })}
            />
            <button
              type="button"
              onClick={onResetPosition}
              className="flex w-full min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/6 text-xs font-medium text-slate-200 hover:bg-white/12 transition-colors"
            >
              <Crosshair className="h-3.5 w-3.5" />
              位置・角度・ズームを中央にリセット
            </button>

            <SectionHeader title="車両位置ガイド枠（枠内移動・角ドラッグでサイズ変更）" />
            <ToggleRow
              label="車両ガイドを表示"
              checked={config.showGuide}
              onChange={(showGuide) => onUpdate({ showGuide })}
            />
            <ToggleRow
              label="ガイド連動スケール"
              checked={config.guideLinkedScale}
              onChange={(guideLinkedScale) => onUpdate({ guideLinkedScale })}
            />
            <p className="-mt-1 text-[10px] leading-relaxed text-zinc-500">
              {config.guideLinkedScale
                ? `ガイドサイズ連動中（現在 ${getGuideLinkScale(config).toFixed(2)}x）: 各スライダーは微調整倍率として動作します`
                : 'OFF: ガイド枠を変更しても道路・設備のサイズは変わりません'}
            </p>
            {config.showGuide && (
              <>
                <SliderNumberField
                  label="ガイド横位置 (X)"
                  value={Math.round(config.guideOffsetX)}
                  min={-600}
                  max={600}
                  step={1}
                  unit="px"
                  onChange={(guideOffsetX) => onUpdate({ guideOffsetX })}
                />
                <SliderNumberField
                  label="ガイド縦位置 (Y)"
                  value={Math.round(config.guideOffsetY)}
                  min={-600}
                  max={600}
                  step={1}
                  unit="px"
                  onChange={(guideOffsetY) => onUpdate({ guideOffsetY })}
                />
                <SliderNumberField
                  label="ガイド倍率"
                  hint="縦横比維持で一括変更"
                  value={config.guideScale}
                  min={0.5}
                  max={5.0}
                  step={0.05}
                  unit="x"
                  onChange={(guideScale) => onUpdate({ guideScale })}
                />
                <SliderNumberField
                  label="枠の長さ（前後）"
                  value={config.guideLength}
                  min={80}
                  max={1600}
                  step={2}
                  unit="px"
                  onChange={(guideLength) => onUpdate({ guideLength })}
                />
                <SliderNumberField
                  label="枠の幅（左右）"
                  value={config.guideWidth}
                  min={40}
                  max={800}
                  step={2}
                  unit="px"
                  onChange={(guideWidth) => onUpdate({ guideWidth })}
                />
                <SliderNumberField
                  label="ガイド透明度"
                  value={config.guideOpacity}
                  min={0.1}
                  max={1}
                  step={0.05}
                  onChange={(guideOpacity) => onUpdate({ guideOpacity })}
                />
                <ColorRow
                  label="ガイド色"
                  value={config.guideColor}
                  presets={['#eab308', '#f8fafc', '#22d3ee', '#fb7185']}
                  onChange={(guideColor) => onUpdate({ guideColor })}
                />
              </>
            )}

            <SectionHeader title="走行跡（天候連動・自動切替）" />
            <ToggleRow
              label="走行跡を表示"
              checked={config.showVehicleTrail}
              onChange={(showVehicleTrail) => onUpdate({ showVehicleTrail })}
            />
            {config.showVehicleTrail && (
              <SliderNumberField
                label="走行跡の濃度"
                hint={
                  config.weatherMode === 'rain'
                    ? '雨：水しぶき・波紋'
                    : config.weatherMode === 'snow'
                    ? '雪：轍・粉雪'
                    : config.weatherMode === 'cloudy'
                    ? '曇り：薄いゴム跡・影'
                    : '晴れ：表示なし'
                }
                value={config.trailIntensity}
                min={0}
                max={1}
                step={0.02}
                onChange={(trailIntensity) => onUpdate({ trailIntensity })}
              />
            )}
          </>
        )}

        {tab === 'road' && (
          <>
            <SectionHeader title="車線・道路構造" />
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-300">車線構成（片側／往復）</span>
                <span className="text-[10px] text-amber-300/85">
                  {config.laneDirection === 'one_way' ? '一方通行' : '双方向・往復'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { count: 1, dir: 'one_way', label: '一方通行1車線' },
                    { count: 2, dir: 'one_way', label: '一方通行2車線' },
                    { count: 3, dir: 'one_way', label: '一方通行3車線' },
                    { count: 2, dir: 'two_way', label: '往復1車線ずつ（計2）' },
                    { count: 4, dir: 'two_way', label: '往復2車線ずつ（計4）' },
                  ] as Array<{ count: 1 | 2 | 3 | 4; dir: LaneDirection; label: string }>
                ).map((item, idx) => {
                  const active =
                    config.laneCount === item.count &&
                    (item.count === 1 || item.count === 3 || item.count === 4
                      ? true
                      : config.laneDirection === item.dir);
                  return (
                    <button
                      key={`${item.count}-${item.dir}`}
                      type="button"
                      onClick={() => {
                        const patch: Partial<RoadConfig> = {
                          laneCount: item.count,
                          laneDirection: item.dir,
                        };
                        if (item.count === 1 && config.centerLineType !== 'none') {
                          patch.centerLineType = 'none';
                        } else if (item.count === 2 && item.dir === 'two_way' && config.centerLineType === 'none') {
                          patch.centerLineType = 'dashed';
                        }
                        if (item.dir === 'one_way' && config.showNoUTurn) {
                          patch.showNoUTurn = false;
                        }
                        onUpdate(patch);
                      }}
                      className={`min-h-[32px] rounded-md px-2 text-[10.5px] font-medium border transition-colors whitespace-nowrap ${
                        idx === 4 ? 'col-span-2' : ''
                      } ${
                        active
                          ? 'border-amber-400/75 bg-amber-500/20 text-amber-300 font-semibold'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/12 hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <SliderNumberField
              label="道路幅"
              value={config.roadWidth}
              min={180}
              max={1200}
              step={10}
              unit="px"
              onChange={(roadWidth) => onUpdate({ roadWidth })}
            />
            <SegmentedControl<ShoulderStyle>
              label="路肩構造"
              value={config.shoulderStyle}
              options={[
                { value: 'none', label: 'なし' },
                { value: 'curb', label: '縁石' },
                { value: 'guardrail', label: 'レール' },
                { value: 'both', label: '両方' },
              ]}
              onChange={(shoulderStyle) => onUpdate({ shoulderStyle })}
            />
            <SegmentedControl<VergeTheme>
              label="路外背景"
              value={config.vergeTheme}
              options={[
                { value: 'asphalt_shoulder', label: '路肩舗装' },
                { value: 'grass_gravel', label: '砂利草地' },
                { value: 'mountain', label: '山道' },
                { value: 'sidewalk', label: '歩道' },
              ]}
              onChange={(vergeTheme) => onUpdate({ vergeTheme })}
            />
            {config.vergeTheme === 'sidewalk' && (
              <p className="text-[10px] text-amber-300/80 -mt-0.5">
                タイルパターン・サイズ・目地幅は「路面・積雪」タブで調整できます
              </p>
            )}

            <SectionHeader title="中央線・車線破線" />
            {config.laneCount === 1 && (
              <p className="text-[10px] text-amber-300/80 -mt-0.5">
                一方通行1車線のため中央線・対向区分は自動的に非表示になります
              </p>
            )}
            {config.laneCount === 2 && config.laneDirection === 'one_way' && (
              <p className="text-[10px] text-amber-300/80 -mt-0.5">
                一方通行2車線では中央線（実線・二重黄）は車線破線に自動切替されます
              </p>
            )}
            <SegmentedControl<CenterLineType>
              label="中央線タイプ"
              value={config.centerLineType}
              options={[
                { value: 'dashed', label: '破線' },
                { value: 'solid', label: '実線' },
                { value: 'double_yellow', label: '二重黄' },
                { value: 'none', label: 'なし' },
              ]}
              onChange={(centerLineType) => onUpdate({ centerLineType })}
            />
            <SliderNumberField
              label="中央線の太さ"
              value={config.centerLineWidth}
              min={2}
              max={24}
              step={1}
              unit="px"
              onChange={(centerLineWidth) => onUpdate({ centerLineWidth })}
            />
            <ColorRow
              label="中央線の色"
              value={config.centerLineColor}
              presets={['#eceff3', '#eab308', '#f59e0b', '#cbd5e1']}
              onChange={(centerLineColor) => onUpdate({ centerLineColor })}
            />
            <SliderNumberField
              label="破線の長さ"
              value={config.dashLength}
              min={20}
              max={320}
              step={5}
              unit="px"
              onChange={(dashLength) =>
                onUpdate({
                  dashLength,
                  dashPitch: Math.max(config.dashPitch, dashLength + 24),
                })
              }
            />
            <SliderNumberField
              label="破線ピッチ"
              value={config.dashPitch}
              min={60}
              max={640}
              step={10}
              unit="px"
              onChange={(dashPitch) =>
                onUpdate({ dashPitch: Math.max(dashPitch, config.dashLength + 24) })
              }
            />

            <SectionHeader title="外側白線（路側帯）" />
            <ToggleRow
              label="外側ラインを表示"
              checked={config.edgeLineEnabled}
              onChange={(edgeLineEnabled) => onUpdate({ edgeLineEnabled })}
            />
            {config.edgeLineEnabled && (
              <>
                <SliderNumberField
                  label="外側線の太さ"
                  value={config.edgeLineWidth}
                  min={2}
                  max={24}
                  step={1}
                  unit="px"
                  onChange={(edgeLineWidth) => onUpdate({ edgeLineWidth })}
                />
                <ColorRow
                  label="外側線の色"
                  value={config.edgeLineColor}
                  presets={['#eceff3', '#d1d5db', '#eab308', '#f8fafc']}
                  onChange={(edgeLineColor) => onUpdate({ edgeLineColor })}
                />
              </>
            )}

            <SectionHeader title="横断歩道（信号連動）" />
            <ToggleRow
              label="横断歩道を周期表示"
              checked={config.showCrosswalk}
              onChange={(showCrosswalk) =>
                onUpdate(
                  showCrosswalk
                    ? { showCrosswalk: true, showTrafficLights: true }
                    : { showCrosswalk: false }
                )
              }
            />
            {config.showCrosswalk && (
              <p className="text-[10px] text-slate-400 -mt-0.5">
                信号ON時は車両赤信号で停止線手前に自動停止し、歩行者青で横断します
              </p>
            )}
            {config.showCrosswalk && (
              <>
                <SliderNumberField
                  label="出現間隔"
                  value={config.crosswalkInterval}
                  min={500}
                  max={3600}
                  step={50}
                  unit="px"
                  onChange={(crosswalkInterval) => onUpdate({ crosswalkInterval })}
                />
                <SliderNumberField
                  label="横断帯の長さ"
                  value={config.crosswalkWidth}
                  min={80}
                  max={600}
                  step={10}
                  unit="px"
                  onChange={(crosswalkWidth) => onUpdate({ crosswalkWidth })}
                />
                <SliderNumberField
                  label="帯の幅"
                  hint="本数は自動調整"
                  value={config.crosswalkBarWidth}
                  min={8}
                  max={120}
                  step={1}
                  unit="px"
                  onChange={(crosswalkBarWidth) => onUpdate({ crosswalkBarWidth })}
                />
                <SliderNumberField
                  label="帯の間隔"
                  hint="上下対称・中央揃え"
                  value={config.crosswalkBarGap}
                  min={6}
                  max={120}
                  step={1}
                  unit="px"
                  onChange={(crosswalkBarGap) => onUpdate({ crosswalkBarGap })}
                />
              </>
            )}

            <SectionHeader title="路面標識（摩耗マスク連動）" />
            <SliderNumberField
              label="標識サイズ（倍率）"
              hint="◇・速度数字・矢印・文字"
              value={config.roadMarkingScale}
              min={0.5}
              max={4.0}
              step={0.05}
              unit="x"
              onChange={(roadMarkingScale) => onUpdate({ roadMarkingScale })}
            />
            <ToggleRow
              label="ひし形マーク (◇) を表示"
              checked={config.showRoadDiamonds}
              onChange={(showRoadDiamonds) => onUpdate({ showRoadDiamonds })}
            />
            {config.showRoadDiamonds && (
              <>
                <SliderNumberField
                  label="ひし形の本数"
                  hint="横断歩道の手前に配置"
                  value={config.diamondCount}
                  min={1}
                  max={3}
                  step={1}
                  unit="個"
                  onChange={(diamondCount) => onUpdate({ diamondCount })}
                />
                <SliderNumberField
                  label="ひし形の間隔"
                  value={config.diamondSpacing}
                  min={110}
                  max={280}
                  step={10}
                  unit="px"
                  onChange={(diamondSpacing) => onUpdate({ diamondSpacing })}
                />
              </>
            )}
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-slate-300">速度制限表示</span>
              <div className="grid grid-cols-5 gap-1">
                {(
                  [
                    { value: 'none', label: 'なし' },
                    { value: '30', label: '30' },
                    { value: '40', label: '40' },
                    { value: '50', label: '50' },
                    { value: '60', label: '60' },
                  ] as Array<{ value: SpeedLimitMarking; label: string }>
                ).map((item) => {
                  const active = config.speedLimitMarking === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => onUpdate({ speedLimitMarking: item.value })}
                      className={`min-h-[30px] rounded-md text-[11px] font-mono-num border transition-colors ${
                        active
                          ? 'border-amber-400/70 bg-amber-500/20 text-amber-300 font-semibold'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/12 hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
            {config.speedLimitMarking !== 'none' && (
              <SegmentedControl<SpeedLimitColor>
                label="速度制限の色"
                value={config.speedLimitColor}
                options={[
                  { value: 'orange', label: 'オレンジ' },
                  { value: 'white', label: '白' },
                ]}
                onChange={(speedLimitColor) => onUpdate({ speedLimitColor })}
              />
            )}
            <SegmentedControl<AuxiliaryMarking>
              label="補助・案内標示"
              value={config.auxiliaryMarking}
              options={[
                { value: 'none', label: 'なし' },
                { value: 'bus_priority', label: 'バス優先' },
                { value: 'slow', label: '徐行' },
              ]}
              onChange={(auxiliaryMarking) => onUpdate({ auxiliaryMarking })}
            />
            <ToggleRow
              label={
                config.laneDirection === 'one_way'
                  ? '転回禁止（×印）［一方通行時は自動非表示］'
                  : '転回禁止（×印）を表示'
              }
              checked={config.laneDirection === 'two_way' && config.showNoUTurn}
              onChange={(showNoUTurn) => {
                if (config.laneDirection === 'two_way') onUpdate({ showNoUTurn });
              }}
            />
            {(() => {
              const lanesPerDir =
                config.laneDirection === 'two_way' ? config.laneCount / 2 : config.laneCount;
              const isSingleLanePerDir = lanesPerDir <= 1;
              return (
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-300">進行方向矢印</span>
                    {isSingleLanePerDir && (
                      <span className="text-[10px] text-amber-300/80">1車線は直進のみ表示</span>
                    )}
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {(
                      [
                        { value: 'none', label: 'なし' },
                        { value: 'straight', label: '直進' },
                        { value: 'left', label: '左折' },
                        { value: 'right', label: '右折' },
                        { value: 'mixed', label: '混在' },
                      ] as Array<{ value: LaneArrowMode; label: string }>
                    ).map((item) => {
                      const disabled = isSingleLanePerDir && item.value !== 'none' && item.value !== 'straight';
                      const active =
                        config.laneArrowMode === item.value ||
                        (isSingleLanePerDir &&
                          item.value === 'straight' &&
                          config.laneArrowMode !== 'none' &&
                          config.laneArrowMode !== 'straight');
                      return (
                        <button
                          key={item.value}
                          type="button"
                          disabled={disabled}
                          onClick={() => onUpdate({ laneArrowMode: item.value })}
                          className={`min-h-[30px] rounded-md text-[10px] font-medium border transition-colors whitespace-nowrap ${
                            disabled
                              ? 'border-white/5 bg-white/3 text-slate-500 cursor-not-allowed opacity-55'
                              : active
                              ? 'border-amber-400/70 bg-amber-500/20 text-amber-300 font-semibold'
                              : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/12 hover:text-white'
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            <SectionHeader title="信号機" />
            <ToggleRow
              label="信号機を表示"
              checked={config.showTrafficLights}
              onChange={(showTrafficLights) => onUpdate({ showTrafficLights })}
            />
            {config.showTrafficLights && (
              <>
                <SegmentedControl<TrafficLightPhase>
                  label="灯火状態"
                  value={config.trafficLightPhase}
                  options={[
                    { value: 'auto', label: '自動' },
                    { value: 'green', label: '青' },
                    { value: 'yellow', label: '黄' },
                    { value: 'red', label: '赤' },
                  ]}
                  onChange={(trafficLightPhase) => onUpdate({ trafficLightPhase })}
                />
                <SliderNumberField
                  label="大きさ"
                  value={config.trafficLightSize}
                  min={0.5}
                  max={5.0}
                  step={0.05}
                  unit="x"
                  onChange={(trafficLightSize) => onUpdate({ trafficLightSize })}
                />
                <ToggleRow
                  label="歩行者用信号を表示"
                  checked={config.showPedestrianSignals}
                  onChange={(showPedestrianSignals) => onUpdate({ showPedestrianSignals })}
                />
                <SliderNumberField
                  label="配置間隔"
                  hint="横断歩道OFF時に使用"
                  value={config.trafficLightInterval}
                  min={600}
                  max={3600}
                  step={50}
                  unit="px"
                  onChange={(trafficLightInterval) => onUpdate({ trafficLightInterval })}
                />
              </>
            )}
          </>
        )}

        {tab === 'surface' && (
          <>
            <SectionHeader title="歩道タイル（フォトリアル表現）" />
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-300">タイルパターン</span>
                {config.vergeTheme !== 'sidewalk' && (
                  <button
                    type="button"
                    onClick={() => onUpdate({ vergeTheme: 'sidewalk' })}
                    className="text-[10px] text-amber-300 hover:text-amber-200 underline underline-offset-2"
                  >
                    歩道を表示
                  </button>
                )}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { value: 'grid', label: '格子ブロック' },
                    { value: 'running_bond', label: '千鳥張り' },
                    { value: 'herringbone', label: 'ヘリンボーン' },
                    { value: 'interlocking', label: 'インターロッキング' },
                    { value: 'cast_concrete', label: '打ちっぱなし' },
                  ] as Array<{ value: SidewalkPattern; label: string }>
                ).map((item, idx) => {
                  const active = config.sidewalkPattern === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() =>
                        onUpdate({
                          sidewalkPattern: item.value,
                          ...(config.vergeTheme !== 'sidewalk' ? { vergeTheme: 'sidewalk' } : {}),
                        })
                      }
                      className={`min-h-[30px] rounded-md px-1.5 text-[10px] font-medium border transition-colors whitespace-nowrap ${
                        idx === 3 ? 'col-span-2' : ''
                      } ${
                        active
                          ? 'border-amber-400/70 bg-amber-500/20 text-amber-300 font-semibold'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/12 hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <SliderNumberField
              label="タイルサイズ"
              hint="歩道の目地間隔"
              value={config.sidewalkTileScale}
              min={0.2}
              max={2.0}
              step={0.05}
              unit="x"
              onChange={(sidewalkTileScale) => onUpdate({ sidewalkTileScale })}
            />
            <SliderNumberField
              label="目地幅"
              hint="溝の深さ・幅"
              value={config.sidewalkJointWidth}
              min={0.2}
              max={5.0}
              step={0.1}
              unit="px"
              onChange={(sidewalkJointWidth) => onUpdate({ sidewalkJointWidth })}
            />

            <SectionHeader title="積雪表現（最大で全面真っ白）" />
            <SliderNumberField
              label="積雪量"
              hint="1.0で雪原レベル"
              value={config.snowAccumulation}
              min={0}
              max={1}
              step={0.02}
              onChange={(snowAccumulation) => onUpdate({ snowAccumulation })}
            />
            <div className="flex items-center gap-1.5 pt-0.5">
              {[
                { label: 'なし', val: 0 },
                { label: '薄雪', val: 0.3 },
                { label: '積雪', val: 0.65 },
                { label: '大雪', val: 1.0 },
              ].map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => onUpdate({ snowAccumulation: s.val })}
                  className={`flex-1 min-h-[28px] rounded-md text-[10px] border transition-colors ${
                    Math.abs(config.snowAccumulation - s.val) < 0.04
                      ? 'border-amber-400/60 bg-amber-500/20 text-amber-300'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <SectionHeader title="アスファルト質感" />
            <SliderNumberField
              label="粒の粗さ"
              value={config.asphaltRoughness}
              min={0}
              max={1}
              step={0.02}
              onChange={(asphaltRoughness) => onUpdate({ asphaltRoughness })}
            />
            <SliderNumberField
              label="色ムラ"
              value={config.asphaltMottle}
              min={0}
              max={1}
              step={0.02}
              onChange={(asphaltMottle) => onUpdate({ asphaltMottle })}
            />
            <SliderNumberField
              label="明度"
              value={config.asphaltBrightness}
              min={0}
              max={1}
              step={0.02}
              onChange={(asphaltBrightness) => onUpdate({ asphaltBrightness })}
            />
            <SliderNumberField
              label="ウェット艶・反射"
              value={config.wetness}
              min={0}
              max={1}
              step={0.02}
              onChange={(wetness) => onUpdate({ wetness })}
            />

            <SectionHeader title="水たまり表現（シームレス追従）" />
            <SliderNumberField
              label="水たまり量"
              value={config.puddleAmount}
              min={0}
              max={1}
              step={0.02}
              onChange={(puddleAmount) => onUpdate({ puddleAmount })}
            />
            <SliderNumberField
              label="輪郭・広がり"
              hint="柔らかさ/広さ"
              value={config.puddleSpread}
              min={0}
              max={1}
              step={0.02}
              onChange={(puddleSpread) => onUpdate({ puddleSpread })}
            />
            <SliderNumberField
              label="反射の強さ"
              value={config.puddleReflection}
              min={0}
              max={1}
              step={0.02}
              onChange={(puddleReflection) => onUpdate({ puddleReflection })}
            />
            <SegmentedControl<RoadConfig['puddleTone']>
              label="水たまりの色味"
              value={config.puddleTone}
              options={[
                { value: 'sky', label: '青み' },
                { value: 'overcast', label: '曇り空' },
                { value: 'streetlight', label: '街灯' },
              ]}
              onChange={(puddleTone) => onUpdate({ puddleTone })}
            />

            <SectionHeader title="劣化・継ぎ目・補修" />
            <SliderNumberField
              label="ひび割れ頻度"
              value={config.crackFrequency}
              min={0}
              max={1}
              step={0.02}
              onChange={(crackFrequency) => onUpdate({ crackFrequency })}
            />
            <SliderNumberField
              label="パッチ補修頻度"
              value={config.patchFrequency}
              min={0}
              max={1}
              step={0.02}
              onChange={(patchFrequency) => onUpdate({ patchFrequency })}
            />
            <ToggleRow
              label="横断継ぎ目（目地）"
              checked={config.showJoints}
              onChange={(showJoints) => onUpdate({ showJoints })}
            />
            {config.showJoints && (
              <>
                <SliderNumberField
                  label="継ぎ目間隔"
                  value={config.jointInterval}
                  min={180}
                  max={1000}
                  step={20}
                  unit="px"
                  onChange={(jointInterval) => onUpdate({ jointInterval })}
                />
                <SliderNumberField
                  label="継ぎ目の濃さ"
                  value={config.jointOpacity}
                  min={0}
                  max={1}
                  step={0.02}
                  onChange={(jointOpacity) => onUpdate({ jointOpacity })}
                />
              </>
            )}

            <SectionHeader title="ウェザリング" />
            <SliderNumberField
              label="タイヤ痕"
              value={config.tireTrackIntensity}
              min={0}
              max={1}
              step={0.02}
              onChange={(tireTrackIntensity) => onUpdate({ tireTrackIntensity })}
            />
            <SliderNumberField
              label="オイル染み"
              value={config.oilStainIntensity}
              min={0}
              max={1}
              step={0.02}
              onChange={(oilStainIntensity) => onUpdate({ oilStainIntensity })}
            />
            <SliderNumberField
              label="落ち葉・砂埃"
              value={config.debrisIntensity}
              min={0}
              max={1}
              step={0.02}
              onChange={(debrisIntensity) => onUpdate({ debrisIntensity })}
            />
            <SliderNumberField
              label="白線の擦れ（摩耗）"
              hint="1.0で極薄"
              value={config.markingWear}
              min={0}
              max={1}
              step={0.02}
              onChange={(markingWear) => onUpdate({ markingWear })}
            />
          </>
        )}

        {tab === 'weather' && (
          <>
            <SectionHeader title="天候演出（晴れ・曇り・雨・雪）" />
            <SegmentedControl<WeatherMode>
              label="天候モード"
              value={config.weatherMode}
              options={[
                { value: 'sunny', label: '晴れ' },
                { value: 'cloudy', label: '曇り' },
                { value: 'rain', label: '雨' },
                { value: 'snow', label: '雪' },
              ]}
              onChange={(weatherMode) => {
                const patch: Partial<RoadConfig> = { weatherMode };
                if ((weatherMode === 'rain' || weatherMode === 'snow') && config.precipitation <= 0.01) {
                  patch.precipitation = 0.55;
                }
                onUpdate(patch);
              }}
            />
            <SliderNumberField
              label="降水量"
              hint={
                config.weatherMode === 'snow'
                  ? '降雪量として反映'
                  : config.weatherMode === 'rain'
                  ? '雨量として反映'
                  : '雨・雪モードで反映'
              }
              value={config.precipitation}
              min={0}
              max={1}
              step={0.02}
              onChange={(precipitation) => onUpdate({ precipitation })}
            />
            <SliderNumberField
              label="積雪量（連動）"
              hint={config.weatherMode === 'rain' ? '雨モード時は非表示' : '最大で全面真っ白'}
              value={config.snowAccumulation}
              min={0}
              max={1}
              step={0.02}
              onChange={(snowAccumulation) => onUpdate({ snowAccumulation })}
            />

            <SectionHeader title="ライティング／太陽光" />
            <SliderNumberField
              label="太陽光の強さ"
              hint="白飛び抑制あり"
              value={config.sunIntensity}
              min={0}
              max={2}
              step={0.05}
              onChange={(sunIntensity) => onUpdate({ sunIntensity })}
            />
            <ColorRow
              label="太陽光の色"
              value={config.sunColor}
              presets={['#fff8eb', '#ffb067', '#cbd5e1', '#f5c16c']}
              onChange={(sunColor) => onUpdate({ sunColor })}
            />
            <div className="flex items-center gap-1.5 -mt-1">
              {[
                { label: '昼光', hex: '#fff8eb' },
                { label: '朝夕', hex: '#ffb067' },
                { label: '曇天', hex: '#cbd5e1' },
                { label: '街灯', hex: '#f5c16c' },
              ].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => onUpdate({ sunColor: p.hex })}
                  className={`flex-1 min-h-[28px] rounded-md text-[10px] border transition-colors ${
                    config.sunColor.toLowerCase() === p.hex.toLowerCase()
                      ? 'border-amber-400/60 bg-amber-500/20 text-amber-300'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <SliderNumberField
              label="太陽光の角度"
              hint="0° = 左"
              value={config.sunAngleDeg}
              min={-180}
              max={180}
              step={1}
              unit="°"
              onChange={(sunAngleDeg) => onUpdate({ sunAngleDeg })}
            />

            <SectionHeader title="走行感・空気感" />
            <SliderNumberField
              label="速度線・ストリーク"
              value={config.motionStreaksIntensity}
              min={0}
              max={1}
              step={0.02}
              onChange={(motionStreaksIntensity) => onUpdate({ motionStreaksIntensity })}
            />
            <SliderNumberField
              label="周辺ビネット"
              value={config.vignetteIntensity}
              min={0}
              max={1}
              step={0.02}
              onChange={(vignetteIntensity) => onUpdate({ vignetteIntensity })}
            />
          </>
        )}

        {tab === 'roadside' && (
          <>
            <SectionHeader title="共通配置オフセット" />
            <SliderNumberField
              label="道路端からの距離"
              hint="重なり防止調整"
              value={config.roadsideOffset}
              min={0}
              max={420}
              step={2}
              unit="px"
              onChange={(roadsideOffset) => onUpdate({ roadsideOffset })}
            />

            <SectionHeader title="街路樹" />
            <ToggleRow
              label="街路樹を配置"
              checked={config.showTrees}
              onChange={(showTrees) => onUpdate({ showTrees })}
            />
            {config.showTrees && (
              <>
                <SliderNumberField
                  label="間隔（密度）"
                  hint="小値ほど高密度"
                  value={config.treeInterval}
                  min={180}
                  max={900}
                  step={10}
                  unit="px"
                  onChange={(treeInterval) => onUpdate({ treeInterval })}
                />
                <SliderNumberField
                  label="大きさ"
                  hint="最大8.0xで路肩にかぶさる"
                  value={config.treeSize}
                  min={0.5}
                  max={8.0}
                  step={0.1}
                  unit="x"
                  onChange={(treeSize) => onUpdate({ treeSize })}
                />
                <ColorRow
                  label="街路樹の色"
                  value={config.treeColor}
                  presets={['#2e4d32', '#4d7c3f', '#b45309', '#9f2d2d']}
                  onChange={(treeColor) => onUpdate({ treeColor })}
                />
                <div className="flex items-center gap-1.5 -mt-1">
                  {[
                    { label: '深緑', hex: '#2e4d32' },
                    { label: '新緑', hex: '#4d7c3f' },
                    { label: '紅葉黄', hex: '#b45309' },
                    { label: '紅葉赤', hex: '#9f2d2d' },
                  ].map((c) => (
                    <button
                      key={c.label}
                      type="button"
                      onClick={() => onUpdate({ treeColor: c.hex })}
                      className={`flex-1 min-h-[28px] rounded-md text-[10px] border transition-colors ${
                        config.treeColor.toLowerCase() === c.hex.toLowerCase()
                          ? 'border-amber-400/60 bg-amber-500/20 text-amber-300'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </>
            )}

            <SectionHeader title="花壇・植木" />
            <ToggleRow
              label="花壇を配置"
              checked={config.showShrubs}
              onChange={(showShrubs) => onUpdate({ showShrubs })}
            />
            {config.showShrubs && (
              <>
                <SliderNumberField
                  label="間隔（密度）"
                  hint="小値ほど高密度"
                  value={config.shrubInterval}
                  min={90}
                  max={600}
                  step={10}
                  unit="px"
                  onChange={(shrubInterval) => onUpdate({ shrubInterval })}
                />
                <SliderNumberField
                  label="大きさ"
                  value={config.shrubSize}
                  min={0.5}
                  max={6.0}
                  step={0.05}
                  unit="x"
                  onChange={(shrubSize) => onUpdate({ shrubSize })}
                />
                <SliderNumberField
                  label="花の混色度合い"
                  hint="0で緑のみ・1で満開"
                  value={config.flowerMix}
                  min={0}
                  max={1}
                  step={0.02}
                  onChange={(flowerMix) => onUpdate({ flowerMix })}
                />
              </>
            )}

            <SectionHeader title="歩行者（人）" />
            <ToggleRow
              label="歩行者を表示"
              checked={config.showPedestrians}
              onChange={(showPedestrians) => onUpdate({ showPedestrians })}
            />
            {config.showPedestrians && (
              <>
                <SliderNumberField
                  label="人数・密度"
                  hint="雨天時は自動で傘を差す"
                  value={config.pedestrianDensity}
                  min={0}
                  max={1}
                  step={0.02}
                  onChange={(pedestrianDensity) => onUpdate({ pedestrianDensity })}
                />
                <SliderNumberField
                  label="大きさ"
                  value={config.pedestrianSize}
                  min={0.5}
                  max={10.0}
                  step={0.05}
                  unit="x"
                  onChange={(pedestrianSize) => onUpdate({ pedestrianSize })}
                />
                <SliderNumberField
                  label="移動速度"
                  value={config.pedestrianSpeed}
                  min={0}
                  max={160}
                  step={2}
                  unit="px/s"
                  onChange={(pedestrianSpeed) => onUpdate({ pedestrianSpeed })}
                />
                <SegmentedControl<PedestrianDirMode>
                  label="歩行の向き"
                  value={config.pedestrianDirMode}
                  options={[
                    { value: 'both', label: '双方向' },
                    { value: 'forward', label: '前方' },
                    { value: 'backward', label: '後方' },
                  ]}
                  onChange={(pedestrianDirMode) => onUpdate({ pedestrianDirMode })}
                />
              </>
            )}

            <SectionHeader title="電設設備（電柱・制御盤・街灯）" />
            <ToggleRow
              label="電設設備を配置"
              checked={config.showUtilities}
              onChange={(showUtilities) => onUpdate({ showUtilities })}
            />
            {config.showUtilities && (
              <>
                <SliderNumberField
                  label="間隔（密度）"
                  hint="小値ほど高密度"
                  value={config.utilityInterval}
                  min={260}
                  max={1200}
                  step={20}
                  unit="px"
                  onChange={(utilityInterval) => onUpdate({ utilityInterval })}
                />
                <SliderNumberField
                  label="大きさ"
                  value={config.utilitySize}
                  min={0.5}
                  max={5.0}
                  step={0.05}
                  unit="x"
                  onChange={(utilitySize) => onUpdate({ utilitySize })}
                />
              </>
            )}
          </>
        )}

        {tab === 'preset' && (
          <>
            <SectionHeader title="表示・自動非表示設定" />
            <SliderNumberField
              label="パネル自動非表示"
              hint="初期値 20秒"
              value={config.autoHideSeconds}
              min={5}
              max={120}
              step={5}
              unit="秒"
              onChange={(autoHideSeconds) => onUpdate({ autoHideSeconds })}
            />

            <SectionHeader title="プリセット" />
            <div className="space-y-1.5">
              {PRESETS.map((preset) => {
                const active = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onApplyPreset(preset.id)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                      active
                        ? 'border-amber-400/70 bg-amber-500/14 text-white'
                        : 'border-white/10 bg-white/4 text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{preset.name}</div>
                      <div className="text-[11px] text-slate-400 truncate">{preset.subtitle}</div>
                    </div>
                    {active && <Check className="h-4 w-4 text-amber-400 shrink-0" />}
                  </button>
                );
              })}
            </div>

            <SectionHeader title={`履歴（直近${MAX_HISTORY}件・FIFO保存）`} />
            <div className="space-y-1.5">
              <input
                type="text"
                placeholder="スナップショット名（任意）"
                value={saveLabel}
                onChange={(e) => setSaveLabel(e.target.value)}
                className="w-full min-h-[38px] rounded-lg border border-white/12 bg-white/6 px-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400/80 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSave}
                className="flex w-full min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 text-xs font-semibold text-[#111418] hover:bg-amber-400 transition-colors whitespace-nowrap"
              >
                <Save className="h-3.5 w-3.5" />
                現在の設定を保存（{history.length}/{MAX_HISTORY}）
              </button>
            </div>
            <div className="space-y-1.5 pt-1">
              {history.length === 0 ? (
                <p className="py-2 text-center text-[11px] text-slate-400">
                  まだ保存された履歴はありません。
                </p>
              ) : (
                history.map((entry, idx) => (
                  <div
                    key={entry.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => onApplyHistory(entry)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onApplyHistory(entry);
                      }
                    }}
                    className="group cursor-pointer rounded-lg border border-white/10 bg-white/4 px-3 py-2 space-y-1.5 hover:border-amber-400/50 hover:bg-white/8 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-slate-100 truncate">
                          {idx + 1}. {entry.name}
                        </span>
                        {entry.presetName && (
                          <span className="text-[10px] text-amber-300/90 whitespace-nowrap shrink-0">
                            {entry.presetName}
                          </span>
                        )}
                      </div>
                      <div className="font-mono-num text-[11px] text-slate-400 truncate">
                        {entry.savedAt} · {getLanePresetLabel(entry.config.laneCount, entry.config.laneDirection)} · {Math.round(entry.config.speed)}px/s · {Math.round(entry.config.angleDeg)}° · {(entry.config.cameraZoom ?? 1).toFixed(2)}x
                      </div>
                      <div className="font-mono-num text-[10px] text-slate-500 truncate">
                        積雪 {Math.round((entry.config.snowAccumulation ?? 0) * 100)}% ·{' '}
                        {entry.config.weatherMode === 'rain'
                          ? '雨'
                          : entry.config.weatherMode === 'snow'
                          ? '雪'
                          : entry.config.weatherMode === 'cloudy'
                          ? '曇り'
                          : '晴れ'}{' '}
                        · 樹:{entry.config.showTrees ? 'ON' : 'OFF'}/植:{entry.config.showShrubs ? 'ON' : 'OFF'}/電:{entry.config.showUtilities ? 'ON' : 'OFF'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onApplyHistory(entry);
                        }}
                        className="flex-1 min-h-[32px] rounded-md bg-white/10 text-[11px] font-medium text-slate-100 hover:bg-amber-500 hover:text-[#111418] transition-colors"
                      >
                        適用
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOverwriteHistory(entry.id);
                        }}
                        className="flex-1 min-h-[32px] rounded-md border border-white/12 text-[11px] text-slate-300 hover:bg-white/10 transition-colors"
                      >
                        上書き
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteHistory(entry.id);
                        }}
                        aria-label="履歴を削除"
                        className="inline-flex min-h-[32px] w-9 items-center justify-center rounded-md border border-white/12 text-slate-400 hover:border-red-400/50 hover:text-red-300 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <button
              type="button"
              onClick={onResetDefaults}
              className="flex w-full min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/5 text-xs font-medium text-slate-300 hover:bg-white/12 hover:text-white transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              デフォルトに戻す（履歴は保持）
            </button>

            <SectionHeader title="JSON入出力（コピー＆貼り付け復元）" />
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopyJson}
                className="flex-1 inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/6 text-xs font-medium text-slate-200 hover:bg-white/12 transition-colors"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-amber-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'コピーしました' : 'JSONコピー'}
              </button>
              <button
                type="button"
                onClick={handleImportJson}
                className="flex-1 inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg bg-white/12 text-xs font-medium text-white hover:bg-amber-500 hover:text-[#111418] transition-colors"
              >
                <Upload className="h-3.5 w-3.5" />
                貼り付け復元
              </button>
            </div>
            <textarea
              rows={4}
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              placeholder='ここにJSONを貼り付けて「貼り付け復元」を押してください（欠損キーは初期値で補完）'
              className="font-mono-num w-full rounded-lg border border-white/12 bg-black/35 p-2.5 text-[11px] leading-relaxed text-slate-200 placeholder:text-slate-500 focus:border-amber-400/80 focus:outline-none"
            />
            {jsonStatus && (
              <p
                className={`text-[11px] ${
                  jsonStatus.kind === 'ok' ? 'text-amber-300' : 'text-rose-300'
                }`}
              >
                {jsonStatus.message}
              </p>
            )}

            <SectionHeader title="アプリ情報 / PWAインストール" />
            <div className="flex items-center justify-between gap-2 pb-1">
              <span className="font-mono-num text-[11px] text-slate-400">
                Road Display {APP_VERSION} · DPR上限 1.5
              </span>
              <PWAInstallButton />
            </div>
          </>
        )}
      </div>
    </aside>
  );
};
