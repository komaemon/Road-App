export const APP_VERSION = 'v2.1';
export const MAX_HISTORY = 5;

export type CenterLineType = 'solid' | 'dashed' | 'double_yellow' | 'none';
export type ShoulderStyle = 'none' | 'curb' | 'guardrail' | 'both';
export type VergeTheme = 'asphalt_shoulder' | 'grass_gravel' | 'mountain' | 'sidewalk';
export type PuddleTone = 'sky' | 'overcast' | 'streetlight';
export type WeatherMode = 'sunny' | 'cloudy' | 'rain' | 'snow';

export interface RoadConfig {
  // Drive & Orientation
  speed: number; // px/sec equivalent display speed (0 - 1800)
  angleDeg: number; // -180 .. +180, 0 = Left
  offsetX: number; // world px offset from center
  offsetY: number; // world px offset from center
  cameraZoom: number; // 0.5 .. 2.5 whole-camera zoom multiplier
  autoHideSeconds: number; // 5 .. 120 seconds (default 20)
  isPlaying: boolean;

  // Vehicle Guide
  showGuide: boolean;
  guideOffsetX: number; // screen px offset from center (independent of road)
  guideOffsetY: number; // screen px offset from center (independent of road)
  guideScale: number; // 0.5 .. 2.5 uniform guide scale multiplier
  guideLength: number; // px
  guideWidth: number; // px
  guideColor: string;
  guideOpacity: number; // 0 .. 1

  // Vehicle-Linked Trail (rain spray & snow tire ruts)
  showVehicleTrail: boolean;
  trailIntensity: number; // 0 .. 1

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
  crosswalkWidth: number; // px (length of each zebra bar along travel axis)
  crosswalkBarWidth: number; // px (thickness of each zebra bar, 8..60)
  crosswalkBarGap: number; // px (spacing between zebra bars, 6..60)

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

  // Puddles (seamless scrolling water film + reflection)
  puddleAmount: number; // 0 .. 1
  puddleSpread: number; // 0 .. 1 (edge softness & lobe spread)
  puddleReflection: number; // 0 .. 1 (ambient sky / highlight reflection strength)
  puddleTone: PuddleTone;

  // Weathering
  tireTrackIntensity: number; // 0 .. 1
  oilStainIntensity: number; // 0 .. 1
  debrisIntensity: number; // 0 .. 1
  markingWear: number; // 0 .. 1 (progressive paint chipping / heavy abrasion at 1.0)

  // Motion & Atmosphere
  motionStreaksIntensity: number; // 0 .. 1
  vignetteIntensity: number; // 0 .. 1

  // Lighting / Sunlight
  sunIntensity: number; // 0 .. 2
  sunColor: string; // #rrggbb
  sunAngleDeg: number; // -180 .. +180 (azimuth, 0 = Left)

  // Weather Effects & Snow Accumulation (unified precipitation slider)
  weatherMode: WeatherMode;
  precipitation: number; // 0 .. 1 (rain rate in 'rain' mode, snow rate in 'snow' mode)
  snowAccumulation: number; // 0 .. 1 (1.0 = thick near-white blanket across road, markings, puddles & shoulders)

  // Roadside Structures (trees, shrubs, utility poles / cabinets / lamps)
  roadsideOffset: number; // 0 .. 220 px outward distance beyond road edge / shoulder
  showTrees: boolean;
  treeInterval: number; // 180 .. 900 px
  treeSize: number; // 0.5 .. 2.0
  treeColor: string; // #rrggbb
  showShrubs: boolean;
  shrubInterval: number; // 90 .. 600 px
  shrubSize: number; // 0.5 .. 2.0
  showUtilities: boolean;
  utilityInterval: number; // 260 .. 1200 px
  utilitySize: number; // 0.5 .. 2.0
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
  presetId?: string | null;
  presetName?: string;
  config: RoadConfig;
}

export const DEFAULT_CONFIG: RoadConfig = {
  speed: 420,
  angleDeg: 0,
  offsetX: 0,
  offsetY: 0,
  cameraZoom: 1.0,
  autoHideSeconds: 20,
  isPlaying: true,

  showGuide: true,
  guideOffsetX: 0,
  guideOffsetY: 0,
  guideScale: 1.0,
  guideLength: 260,
  guideWidth: 118,
  guideColor: '#eab308',
  guideOpacity: 0.72,

  showVehicleTrail: true,
  trailIntensity: 0.78,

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
  crosswalkBarWidth: 20,
  crosswalkBarGap: 22,

  asphaltRoughness: 0.62,
  asphaltMottle: 0.42,
  asphaltBrightness: 0.34,
  crackFrequency: 0.25,
  patchFrequency: 0.22,
  showJoints: true,
  jointInterval: 460,
  jointOpacity: 0.36,
  wetness: 0.08,

  puddleAmount: 0.0,
  puddleSpread: 0.55,
  puddleReflection: 0.62,
  puddleTone: 'overcast',

  tireTrackIntensity: 0.42,
  oilStainIntensity: 0.18,
  debrisIntensity: 0.28,
  markingWear: 0.22,

  motionStreaksIntensity: 0.35,
  vignetteIntensity: 0.28,

  sunIntensity: 1.0,
  sunColor: '#fff8eb',
  sunAngleDeg: -45,

  weatherMode: 'sunny',
  precipitation: 0.0,
  snowAccumulation: 0.0,

  roadsideOffset: 46,
  showTrees: true,
  treeInterval: 340,
  treeSize: 1.0,
  treeColor: '#3a5a3a',
  showShrubs: true,
  shrubInterval: 180,
  shrubSize: 1.0,
  showUtilities: true,
  utilityInterval: 520,
  utilitySize: 1.0,
};

export const PRESETS: RoadPreset[] = [
  {
    id: 'expressway',
    name: '高速道路',
    subtitle: '3車線 · 破線 · 高速スクロール · 縁石+レール',
    config: {
      speed: 860,
      angleDeg: 0,
      showGuide: true,
      guideColor: '#eab308',
      guideOpacity: 0.72,
      laneCount: 3,
      roadWidth: 680,
      shoulderStyle: 'both',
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
      asphaltMottle: 0.34,
      asphaltBrightness: 0.28,
      crackFrequency: 0.1,
      patchFrequency: 0.12,
      showJoints: true,
      jointInterval: 540,
      jointOpacity: 0.44,
      wetness: 0.04,
      tireTrackIntensity: 0.48,
      oilStainIntensity: 0.1,
      debrisIntensity: 0.08,
      markingWear: 0.14,
      motionStreaksIntensity: 0.58,
      vignetteIntensity: 0.26,
    },
  },
  {
    id: 'bypass',
    name: '郊外バイパス',
    subtitle: '2車線 · 二重黄線 · 路肩舗装 · 控えめ劣化',
    config: {
      speed: 440,
      angleDeg: 0,
      showGuide: true,
      guideColor: '#f8fafc',
      guideOpacity: 0.72,
      laneCount: 2,
      roadWidth: 500,
      shoulderStyle: 'curb',
      vergeTheme: 'asphalt_shoulder',
      edgeLineEnabled: true,
      edgeLineWidth: 8,
      edgeLineColor: '#e9ecef',
      centerLineType: 'double_yellow',
      centerLineWidth: 7,
      centerLineColor: '#eab308',
      dashLength: 100,
      dashPitch: 220,
      showCrosswalk: false,
      asphaltRoughness: 0.62,
      asphaltMottle: 0.36,
      asphaltBrightness: 0.44,
      crackFrequency: 0.16,
      patchFrequency: 0.14,
      showJoints: false,
      jointInterval: 480,
      jointOpacity: 0.2,
      wetness: 0.0,
      tireTrackIntensity: 0.24,
      oilStainIntensity: 0.08,
      debrisIntensity: 0.14,
      markingWear: 0.14,
      motionStreaksIntensity: 0.24,
      vignetteIntensity: 0.22,
    },
  },
  {
    id: 'touge_wet',
    name: '峠道・ウェット',
    subtitle: '2車線 · 山道 · 濡れ反射 · タイト幅',
    config: {
      speed: 360,
      angleDeg: 0,
      showGuide: true,
      guideColor: '#facc15',
      guideOpacity: 0.78,
      laneCount: 2,
      roadWidth: 400,
      shoulderStyle: 'guardrail',
      vergeTheme: 'mountain',
      edgeLineEnabled: true,
      edgeLineWidth: 6,
      edgeLineColor: '#dce0e5',
      centerLineType: 'solid',
      centerLineWidth: 7,
      centerLineColor: '#eab308',
      dashLength: 90,
      dashPitch: 200,
      showCrosswalk: false,
      asphaltRoughness: 0.76,
      asphaltMottle: 0.64,
      asphaltBrightness: 0.2,
      crackFrequency: 0.64,
      patchFrequency: 0.52,
      showJoints: false,
      jointInterval: 400,
      jointOpacity: 0.28,
      wetness: 0.78,
      puddleAmount: 0.44,
      puddleSpread: 0.56,
      puddleReflection: 0.64,
      puddleTone: 'overcast',
      tireTrackIntensity: 0.62,
      oilStainIntensity: 0.3,
      debrisIntensity: 0.76,
      markingWear: 0.46,
      motionStreaksIntensity: 0.3,
      vignetteIntensity: 0.42,
      sunIntensity: 0.72,
      sunColor: '#cbd5e1',
      sunAngleDeg: -60,
      weatherMode: 'rain',
      precipitation: 0.45,
      snowAccumulation: 0.0,
    },
  },
  {
    id: 'city_rain',
    name: '雨上がりの市街地',
    subtitle: '4車線 · 歩道 · 横断歩道 · 水たまり反射',
    config: {
      speed: 300,
      angleDeg: 0,
      showGuide: true,
      guideColor: '#eab308',
      guideOpacity: 0.74,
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
      asphaltRoughness: 0.6,
      asphaltMottle: 0.48,
      asphaltBrightness: 0.18,
      crackFrequency: 0.34,
      patchFrequency: 0.38,
      showJoints: true,
      jointInterval: 620,
      jointOpacity: 0.26,
      wetness: 0.9,
      puddleAmount: 0.68,
      puddleSpread: 0.68,
      puddleReflection: 0.84,
      puddleTone: 'streetlight',
      tireTrackIntensity: 0.56,
      oilStainIntensity: 0.42,
      debrisIntensity: 0.22,
      markingWear: 0.26,
      motionStreaksIntensity: 0.24,
      vignetteIntensity: 0.36,
      sunIntensity: 0.85,
      sunColor: '#f5c16c',
      sunAngleDeg: 135,
      weatherMode: 'cloudy',
      precipitation: 0.0,
      snowAccumulation: 0.0,
    },
  },
  {
    id: 'circuit',
    name: 'テストコース',
    subtitle: '1車線 · 均一アスファルト · ガイド視認性重視',
    config: {
      speed: 980,
      angleDeg: 0,
      showGuide: true,
      guideColor: '#facc15',
      guideOpacity: 0.95,
      laneCount: 1,
      roadWidth: 580,
      shoulderStyle: 'both',
      vergeTheme: 'asphalt_shoulder',
      edgeLineEnabled: true,
      edgeLineWidth: 12,
      edgeLineColor: '#f4f6f9',
      centerLineType: 'none',
      centerLineWidth: 8,
      centerLineColor: '#f4f6f9',
      showCrosswalk: false,
      asphaltRoughness: 0.36,
      asphaltMottle: 0.08,
      asphaltBrightness: 0.24,
      crackFrequency: 0.0,
      patchFrequency: 0.0,
      showJoints: true,
      jointInterval: 720,
      jointOpacity: 0.2,
      wetness: 0.0,
      tireTrackIntensity: 0.22,
      oilStainIntensity: 0.0,
      debrisIntensity: 0.0,
      markingWear: 0.0,
      motionStreaksIntensity: 0.52,
      vignetteIntensity: 0.24,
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

  const puddleToneRaw = src.puddleTone;
  const puddleTone: PuddleTone =
    puddleToneRaw === 'sky' || puddleToneRaw === 'overcast' || puddleToneRaw === 'streetlight'
      ? puddleToneRaw
      : d.puddleTone;

  // Map both v2.1 weatherMode and legacy v1.x/v2.0 values ('none', 'sleet')
  const weatherRaw = src.weatherMode;
  const legacyRain = asNum(src.rainAmount, 0, 0, 1);
  const legacySnow = asNum(src.snowAmount, 0, 0, 1);
  let weatherMode: WeatherMode = d.weatherMode;
  if (
    weatherRaw === 'sunny' ||
    weatherRaw === 'cloudy' ||
    weatherRaw === 'rain' ||
    weatherRaw === 'snow'
  ) {
    weatherMode = weatherRaw;
  } else if (weatherRaw === 'none') {
    weatherMode = 'sunny';
  } else if (weatherRaw === 'sleet') {
    weatherMode = legacyRain > legacySnow ? 'rain' : 'snow';
  }

  // Derive unified precipitation from legacy rainAmount/snowAmount when missing
  let precipitationFallback = d.precipitation;
  if (src.precipitation === undefined) {
    if (weatherMode === 'rain' && src.rainAmount !== undefined) {
      precipitationFallback = legacyRain;
    } else if (weatherMode === 'snow' && src.snowAmount !== undefined) {
      precipitationFallback = legacySnow;
    } else if (src.rainAmount !== undefined || src.snowAmount !== undefined) {
      precipitationFallback = Math.max(legacyRain, legacySnow);
    }
  }
  const precipitation = asNum(src.precipitation, precipitationFallback, 0, 1);

  const dashLength = asNum(src.dashLength, d.dashLength, 20, 400);
  const dashPitch = Math.max(dashLength + 24, asNum(src.dashPitch, d.dashPitch, 60, 800));

  return {
    speed: asNum(src.speed, d.speed, 0, 1800),
    angleDeg: asNum(src.angleDeg, d.angleDeg, -180, 180),
    offsetX: asNum(src.offsetX, d.offsetX, -1000, 1000),
    offsetY: asNum(src.offsetY, d.offsetY, -1000, 1000),
    cameraZoom: asNum(src.cameraZoom, d.cameraZoom, 0.5, 2.5),
    autoHideSeconds: asNum(src.autoHideSeconds, d.autoHideSeconds, 5, 120),
    isPlaying: asBool(src.isPlaying, d.isPlaying),

    showGuide: asBool(src.showGuide, d.showGuide),
    guideOffsetX: asNum(src.guideOffsetX, d.guideOffsetX, -1000, 1000),
    guideOffsetY: asNum(src.guideOffsetY, d.guideOffsetY, -1000, 1000),
    guideScale: asNum(src.guideScale, d.guideScale, 0.5, 2.5),
    guideLength: asNum(src.guideLength, d.guideLength, 80, 800),
    guideWidth: asNum(src.guideWidth, d.guideWidth, 40, 400),
    guideColor: asColor(src.guideColor, d.guideColor),
    guideOpacity: asNum(src.guideOpacity, d.guideOpacity, 0.1, 1),

    showVehicleTrail: asBool(src.showVehicleTrail, d.showVehicleTrail),
    trailIntensity: asNum(src.trailIntensity, d.trailIntensity, 0, 1),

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
    crosswalkBarWidth: asNum(src.crosswalkBarWidth, d.crosswalkBarWidth, 8, 60),
    crosswalkBarGap: asNum(src.crosswalkBarGap, d.crosswalkBarGap, 6, 60),

    asphaltRoughness: asNum(src.asphaltRoughness, d.asphaltRoughness, 0, 1),
    asphaltMottle: asNum(src.asphaltMottle, d.asphaltMottle, 0, 1),
    asphaltBrightness: asNum(src.asphaltBrightness, d.asphaltBrightness, 0, 1),
    crackFrequency: asNum(src.crackFrequency, d.crackFrequency, 0, 1),
    patchFrequency: asNum(src.patchFrequency, d.patchFrequency, 0, 1),
    showJoints: asBool(src.showJoints, d.showJoints),
    jointInterval: asNum(src.jointInterval, d.jointInterval, 180, 1200),
    jointOpacity: asNum(src.jointOpacity, d.jointOpacity, 0, 1),
    wetness: asNum(src.wetness, d.wetness, 0, 1),

    puddleAmount: asNum(src.puddleAmount, d.puddleAmount, 0, 1),
    puddleSpread: asNum(src.puddleSpread, d.puddleSpread, 0, 1),
    puddleReflection: asNum(src.puddleReflection, d.puddleReflection, 0, 1),
    puddleTone,

    tireTrackIntensity: asNum(src.tireTrackIntensity, d.tireTrackIntensity, 0, 1),
    oilStainIntensity: asNum(src.oilStainIntensity, d.oilStainIntensity, 0, 1),
    debrisIntensity: asNum(src.debrisIntensity, d.debrisIntensity, 0, 1),
    markingWear: asNum(src.markingWear, d.markingWear, 0, 1),

    motionStreaksIntensity: asNum(src.motionStreaksIntensity, d.motionStreaksIntensity, 0, 1),
    vignetteIntensity: asNum(src.vignetteIntensity, d.vignetteIntensity, 0, 1),

    sunIntensity: asNum(src.sunIntensity, d.sunIntensity, 0, 2),
    sunColor: asColor(src.sunColor, d.sunColor),
    sunAngleDeg: asNum(src.sunAngleDeg, d.sunAngleDeg, -180, 180),

    weatherMode,
    precipitation,
    snowAccumulation: asNum(src.snowAccumulation, d.snowAccumulation, 0, 1),

    roadsideOffset: asNum(src.roadsideOffset, d.roadsideOffset, 0, 220),
    showTrees: asBool(src.showTrees, d.showTrees),
    treeInterval: asNum(src.treeInterval, d.treeInterval, 180, 900),
    treeSize: asNum(src.treeSize, d.treeSize, 0.5, 2.0),
    treeColor: asColor(src.treeColor, d.treeColor),
    showShrubs: asBool(src.showShrubs, d.showShrubs),
    shrubInterval: asNum(src.shrubInterval, d.shrubInterval, 90, 600),
    shrubSize: asNum(src.shrubSize, d.shrubSize, 0.5, 2.0),
    showUtilities: asBool(src.showUtilities, d.showUtilities),
    utilityInterval: asNum(src.utilityInterval, d.utilityInterval, 260, 1200),
    utilitySize: asNum(src.utilitySize, d.utilitySize, 0.5, 2.0),
  };
}
