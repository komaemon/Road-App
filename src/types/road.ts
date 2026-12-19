export const APP_VERSION = 'v1.0';
export const MAX_HISTORY = 5;

export type CenterLineType = 'solid' | 'dashed' | 'double_yellow' | 'none';
export type ShoulderStyle = 'none' | 'curb' | 'guardrail' | 'both';
export type VergeTheme = 'asphalt_shoulder' | 'grass_gravel' | 'mountain' | 'sidewalk';

export interface RoadConfig {
  // Drive & Orientation
  speed: number; // px/sec equivalent display speed (0 - 1600, or negative? keep 0..1600 with pause toggle; actually allow 0..1800)
  angleDeg: number; // -180 .. +180, 0 = Left
  offsetX: number; // screen px offset from center
  offsetY: number; // screen px offset from center
  isPlaying: boolean;

  // Vehicle Guide
  showGuide: boolean;
  guideLength: number; // px
  guideWidth: number; // px
  guideColor: string;
  guideOpacity: number; // 0 .. 1

  // Road Geometry & Markings
  laneCount: 1 | 2 | 3 | 4;
  roadWidth: number; // px carriageway width
  shoulderStyle: ShoulderStyle;
  vergeTheme: VergeTheme;
  edgeLineEnabled: boolean;
  edgeLineWidth: number; // px
  edgeLineColor: string;
  centerLineType: CenterLineType;
  centerLineWidth: number; // px
  centerLineColor: string;
  dashLength: number; // px
  dashPitch: number; // px (total cycle = dashLength + gap)
  laneDividerWidth: number; // px
  laneDividerColor: string;
  showCrosswalk: boolean;
  crosswalkInterval: number; // px
  crosswalkWidth: number; // px

  // Asphalt Surface Texture
  asphaltRoughness: number; // 0 .. 1
  asphaltMottle: number; // 0 .. 1
  asphaltBrightness: number; // 0 .. 1 (maps roughly to #1c1f24 .. #5c616a)
  crackFrequency: number; // 0 .. 1
  patchFrequency: number; // 0 .. 1
  showJoints: boolean;
  jointInterval: number; // px
  jointOpacity: number; // 0 .. 1
  wetness: number; // 0 .. 1

  // Weathering
  tireTrackIntensity: number; // 0 .. 1
  oilStainIntensity: number; // 0 .. 1
  debrisIntensity: number; // 0 .. 1
  markingWear: number; // 0 .. 1 (subtle micro paint chipping)

  // Motion & Atmosphere
  motionStreaksIntensity: number; // 0 .. 1
  vignetteIntensity: number; // 0 .. 1
}

export interface RoadPreset {
  id: string;
  name: string;
  subtitle: string;
  config: Partial<RoadConfig>;
}

export interface HistoryEntry {
  id: string;
  name: string;
  savedAt: string;
  config: RoadConfig;
}

export const DEFAULT_CONFIG: RoadConfig = {
  speed: 420,
  angleDeg: 0,
  offsetX: 0,
  offsetY: 0,
  isPlaying: true,

  showGuide: true,
  guideLength: 260,
  guideWidth: 118,
  guideColor: '#eab308',
  guideOpacity: 0.72,

  laneCount: 2,
  roadWidth: 520,
  shoulderStyle: 'guardrail',
  vergeTheme: 'asphalt_shoulder',
  edgeLineEnabled: true,
  edgeLineWidth: 9,
  edgeLineColor: '#eceff3',
  centerLineType: 'dashed',
  centerLineWidth: 9,
  centerLineColor: '#eceff3',
  dashLength: 110,
  dashPitch: 240,
  laneDividerWidth: 7,
  laneDividerColor: '#e6eaef',
  showCrosswalk: false,
  crosswalkInterval: 1800,
  crosswalkWidth: 190,

  asphaltRoughness: 0.62,
  asphaltMottle: 0.42,
  asphaltBrightness: 0.34,
  crackFrequency: 0.25,
  patchFrequency: 0.22,
  showJoints: true,
  jointInterval: 460,
  jointOpacity: 0.36,
  wetness: 0.08,

  tireTrackIntensity: 0.42,
  oilStainIntensity: 0.18,
  debrisIntensity: 0.28,
  markingWear: 0.22,

  motionStreaksIntensity: 0.35,
  vignetteIntensity: 0.28,
};

export const PRESETS: RoadPreset[] = [
  {
    id: 'expressway',
    name: '高速道路',
    subtitle: '3車線 · 暗色高グリップ舗装 · ガードレール',
    config: {
      speed: 780,
      angleDeg: 0,
      laneCount: 3,
      roadWidth: 680,
      shoulderStyle: 'guardrail',
      vergeTheme: 'asphalt_shoulder',
      edgeLineEnabled: true,
      edgeLineWidth: 10,
      edgeLineColor: '#eef1f5',
      centerLineType: 'dashed',
      centerLineWidth: 8,
      centerLineColor: '#eef1f5',
      dashLength: 140,
      dashPitch: 320,
      laneDividerWidth: 8,
      laneDividerColor: '#eef1f5',
      showCrosswalk: false,
      asphaltRoughness: 0.58,
      asphaltMottle: 0.35,
      asphaltBrightness: 0.3,
      crackFrequency: 0.1,
      patchFrequency: 0.12,
      showJoints: true,
      jointInterval: 540,
      jointOpacity: 0.44,
      wetness: 0.04,
      tireTrackIntensity: 0.48,
      oilStainIntensity: 0.1,
      debrisIntensity: 0.1,
      markingWear: 0.14,
      motionStreaksIntensity: 0.55,
      vignetteIntensity: 0.26,
    },
  },
  {
    id: 'bypass',
    name: '郊外バイパス',
    subtitle: '2車線 · 二重黄線 · 縁石と砂埃',
    config: {
      speed: 440,
      angleDeg: 0,
      laneCount: 2,
      roadWidth: 500,
      shoulderStyle: 'curb',
      vergeTheme: 'grass_gravel',
      edgeLineEnabled: true,
      edgeLineWidth: 8,
      edgeLineColor: '#e9ecef',
      centerLineType: 'double_yellow',
      centerLineWidth: 7,
      centerLineColor: '#eab308',
      dashLength: 100,
      dashPitch: 220,
      showCrosswalk: false,
      asphaltRoughness: 0.68,
      asphaltMottle: 0.52,
      asphaltBrightness: 0.46,
      crackFrequency: 0.32,
      patchFrequency: 0.34,
      showJoints: false,
      jointInterval: 480,
      jointOpacity: 0.22,
      wetness: 0.0,
      tireTrackIntensity: 0.36,
      oilStainIntensity: 0.22,
      debrisIntensity: 0.42,
      markingWear: 0.3,
      motionStreaksIntensity: 0.26,
      vignetteIntensity: 0.22,
    },
  },
  {
    id: 'touge_wet',
    name: '峠道・ウェット',
    subtitle: '2車線 · 補修跡・落ち葉 · 濡れ反射',
    config: {
      speed: 360,
      angleDeg: 0,
      laneCount: 2,
      roadWidth: 420,
      shoulderStyle: 'guardrail',
      vergeTheme: 'mountain',
      edgeLineEnabled: true,
      edgeLineWidth: 7,
      edgeLineColor: '#dce0e5',
      centerLineType: 'solid',
      centerLineWidth: 8,
      centerLineColor: '#d99b18',
      dashLength: 90,
      dashPitch: 200,
      showCrosswalk: false,
      asphaltRoughness: 0.78,
      asphaltMottle: 0.66,
      asphaltBrightness: 0.22,
      crackFrequency: 0.68,
      patchFrequency: 0.56,
      showJoints: false,
      jointInterval: 400,
      jointOpacity: 0.28,
      wetness: 0.68,
      tireTrackIntensity: 0.62,
      oilStainIntensity: 0.32,
      debrisIntensity: 0.78,
      markingWear: 0.46,
      motionStreaksIntensity: 0.32,
      vignetteIntensity: 0.42,
    },
  },
  {
    id: 'city_rain',
    name: '雨上がりの市街地',
    subtitle: '4車線 · 横断歩道 · 歩道縁石と艶',
    config: {
      speed: 260,
      angleDeg: 0,
      laneCount: 4,
      roadWidth: 760,
      shoulderStyle: 'curb',
      vergeTheme: 'sidewalk',
      edgeLineEnabled: true,
      edgeLineWidth: 9,
      edgeLineColor: '#eceff3',
      centerLineType: 'double_yellow',
      centerLineWidth: 7,
      centerLineColor: '#f59e0b',
      dashLength: 100,
      dashPitch: 240,
      laneDividerWidth: 7,
      laneDividerColor: '#e6eaef',
      showCrosswalk: true,
      crosswalkInterval: 1500,
      crosswalkWidth: 210,
      asphaltRoughness: 0.62,
      asphaltMottle: 0.48,
      asphaltBrightness: 0.2,
      crackFrequency: 0.36,
      patchFrequency: 0.4,
      showJoints: true,
      jointInterval: 620,
      jointOpacity: 0.26,
      wetness: 0.85,
      tireTrackIntensity: 0.56,
      oilStainIntensity: 0.46,
      debrisIntensity: 0.24,
      markingWear: 0.28,
      motionStreaksIntensity: 0.24,
      vignetteIntensity: 0.36,
    },
  },
  {
    id: 'circuit',
    name: 'テストコース',
    subtitle: '1車線 · 極平滑ダーク舗装 · 高速走行',
    config: {
      speed: 1050,
      angleDeg: 0,
      laneCount: 1,
      roadWidth: 560,
      shoulderStyle: 'both',
      vergeTheme: 'asphalt_shoulder',
      edgeLineEnabled: true,
      edgeLineWidth: 12,
      edgeLineColor: '#f4f6f9',
      centerLineType: 'none',
      centerLineWidth: 8,
      centerLineColor: '#f4f6f9',
      showCrosswalk: false,
      asphaltRoughness: 0.46,
      asphaltMottle: 0.28,
      asphaltBrightness: 0.26,
      crackFrequency: 0.04,
      patchFrequency: 0.05,
      showJoints: true,
      jointInterval: 700,
      jointOpacity: 0.24,
      wetness: 0.06,
      tireTrackIntensity: 0.68,
      oilStainIntensity: 0.05,
      debrisIntensity: 0.05,
      markingWear: 0.1,
      motionStreaksIntensity: 0.68,
      vignetteIntensity: 0.3,
    },
  },
];

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.min(max, Math.max(min, v));
}

function asColor(v: unknown, fallback: string): string {
  if (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.trim())) {
    return v.trim();
  }
  return fallback;
}

function asNum(v: unknown, fallback: number, min: number, max: number): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
  return Number.isFinite(n) ? clamp(n, min, max) : fallback;
}

function asBool(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

/**
 * Safely merges partial/untrusted JSON with DEFAULT_CONFIG, filling missing keys and clamping bounds.
 */
export function sanitizeConfig(raw: unknown): RoadConfig {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const d = DEFAULT_CONFIG;

  const laneRaw = Math.round(asNum(src.laneCount, d.laneCount, 1, 4));
  const laneCount = (laneRaw === 1 || laneRaw === 2 || laneRaw === 3 || laneRaw === 4 ? laneRaw : 2) as 1 | 2 | 3 | 4;

  const centerRaw = src.centerLineType;
  const centerLineType: CenterLineType =
    centerRaw === 'solid' || centerRaw === 'dashed' || centerRaw === 'double_yellow' || centerRaw === 'none'
      ? centerRaw
      : d.centerLineType;

  const shoulderRaw = src.shoulderStyle;
  const shoulderStyle: ShoulderStyle =
    shoulderRaw === 'none' || shoulderRaw === 'curb' || shoulderRaw === 'guardrail' || shoulderRaw === 'both'
      ? shoulderRaw
      : d.shoulderStyle;

  const vergeRaw = src.vergeTheme;
  const vergeTheme: VergeTheme =
    vergeRaw === 'asphalt_shoulder' ||
    vergeRaw === 'grass_gravel' ||
    vergeRaw === 'mountain' ||
    vergeRaw === 'sidewalk'
      ? vergeRaw
      : d.vergeTheme;

  const dashLength = asNum(src.dashLength, d.dashLength, 20, 400);
  const dashPitch = Math.max(dashLength + 24, asNum(src.dashPitch, d.dashPitch, 60, 800));

  return {
    speed: asNum(src.speed, d.speed, 0, 1800),
    angleDeg: asNum(src.angleDeg, d.angleDeg, -180, 180),
    offsetX: asNum(src.offsetX, d.offsetX, -1000, 1000),
    offsetY: asNum(src.offsetY, d.offsetY, -1000, 1000),
    isPlaying: asBool(src.isPlaying, d.isPlaying),

    showGuide: asBool(src.showGuide, d.showGuide),
    guideLength: asNum(src.guideLength, d.guideLength, 80, 800),
    guideWidth: asNum(src.guideWidth, d.guideWidth, 40, 400),
    guideColor: asColor(src.guideColor, d.guideColor),
    guideOpacity: asNum(src.guideOpacity, d.guideOpacity, 0.1, 1),

    laneCount,
    roadWidth: asNum(src.roadWidth, d.roadWidth, 180, 1200),
    shoulderStyle,
    vergeTheme,
    edgeLineEnabled: asBool(src.edgeLineEnabled, d.edgeLineEnabled),
    edgeLineWidth: asNum(src.edgeLineWidth, d.edgeLineWidth, 2, 24),
    edgeLineColor: asColor(src.edgeLineColor, d.edgeLineColor),
    centerLineType,
    centerLineWidth: asNum(src.centerLineWidth, d.centerLineWidth, 2, 24),
    centerLineColor: asColor(src.centerLineColor, d.centerLineColor),
    dashLength,
    dashPitch,
    laneDividerWidth: asNum(src.laneDividerWidth, d.laneDividerWidth, 2, 20),
    laneDividerColor: asColor(src.laneDividerColor, d.laneDividerColor),
    showCrosswalk: asBool(src.showCrosswalk, d.showCrosswalk),
    crosswalkInterval: asNum(src.crosswalkInterval, d.crosswalkInterval, 500, 4000),
    crosswalkWidth: asNum(src.crosswalkWidth, d.crosswalkWidth, 80, 400),

    asphaltRoughness: asNum(src.asphaltRoughness, d.asphaltRoughness, 0, 1),
    asphaltMottle: asNum(src.asphaltMottle, d.asphaltMottle, 0, 1),
    asphaltBrightness: asNum(src.asphaltBrightness, d.asphaltBrightness, 0, 1),
    crackFrequency: asNum(src.crackFrequency, d.crackFrequency, 0, 1),
    patchFrequency: asNum(src.patchFrequency, d.patchFrequency, 0, 1),
    showJoints: asBool(src.showJoints, d.showJoints),
    jointInterval: asNum(src.jointInterval, d.jointInterval, 180, 1200),
    jointOpacity: asNum(src.jointOpacity, d.jointOpacity, 0, 1),
    wetness: asNum(src.wetness, d.wetness, 0, 1),

    tireTrackIntensity: asNum(src.tireTrackIntensity, d.tireTrackIntensity, 0, 1),
    oilStainIntensity: asNum(src.oilStainIntensity, d.oilStainIntensity, 0, 1),
    debrisIntensity: asNum(src.debrisIntensity, d.debrisIntensity, 0, 1),
    markingWear: asNum(src.markingWear, d.markingWear, 0, 1),

    motionStreaksIntensity: asNum(src.motionStreaksIntensity, d.motionStreaksIntensity, 0, 1),
    vignetteIntensity: asNum(src.vignetteIntensity, d.vignetteIntensity, 0, 1),
  };
}
