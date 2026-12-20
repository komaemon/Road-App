export const APP_VERSION = 'v2.7';
export const MAX_HISTORY = 5;
export const BASE_GUIDE_LENGTH = 260;
export const BASE_GUIDE_WIDTH = 118;

export type CenterLineType = 'solid' | 'dashed' | 'double_yellow' | 'none';
export type LaneDirection = 'one_way' | 'two_way';
export type ShoulderStyle = 'none' | 'curb' | 'guardrail' | 'both';
export type VergeTheme = 'asphalt_shoulder' | 'grass_gravel' | 'mountain' | 'sidewalk';
export type SidewalkPattern = 'grid' | 'running_bond' | 'herringbone' | 'interlocking' | 'cast_concrete';
export type PuddleTone = 'sky' | 'overcast' | 'streetlight';
export type WeatherMode = 'sunny' | 'cloudy' | 'rain' | 'snow';
export type TrafficLightPhase = 'auto' | 'green' | 'yellow' | 'red';
export type SpeedLimitMarking = 'none' | '30' | '40' | '50' | '60';
export type SpeedLimitColor = 'orange' | 'white';
export type AuxiliaryMarking = 'none' | 'bus_priority' | 'slow';
export type LaneArrowMode = 'none' | 'straight' | 'left' | 'right' | 'mixed';
export type PedestrianDirMode = 'both' | 'forward' | 'backward';

export function getLanePresetLabel(laneCount: 1 | 2 | 3 | 4, laneDirection: LaneDirection): string {
  if (laneCount === 1) return '一方通行1車線';
  if (laneCount === 2) return laneDirection === 'one_way' ? '一方通行2車線' : '往復1車線ずつ（計2）';
  if (laneCount === 3) return '一方通行3車線';
  return '往復2車線ずつ（計4）';
}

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
  guideLinkedScale: boolean; // sync world scale (road/markings/props/pedestrians) with guide size
  guideOffsetX: number; // screen px offset from center (independent of road)
  guideOffsetY: number; // screen px offset from center (independent of road)
  guideScale: number; // 0.5 .. 5.0 uniform guide scale multiplier
  guideLength: number; // px (80 .. 1600)
  guideWidth: number; // px (40 .. 800)
  guideColor: string;
  guideOpacity: number; // 0 .. 1

  // Vehicle-Linked Trail (rain spray & snow tire ruts)
  showVehicleTrail: boolean;
  trailIntensity: number; // 0 .. 1

  // Road Geometry & Markings
  laneCount: 1 | 2 | 3 | 4;
  laneDirection: LaneDirection;
  roadWidth: number; // px carriageway width
  shoulderStyle: ShoulderStyle;
  vergeTheme: VergeTheme;
  sidewalkPattern: SidewalkPattern;
  sidewalkTileScale: number; // 0.2 .. 2.0
  sidewalkJointWidth: number; // 0.2 .. 5.0 px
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
  crosswalkWidth: number; // px (length of each zebra bar along travel axis, 80..600)
  crosswalkBarWidth: number; // px (thickness of each zebra bar, 8..120)
  crosswalkBarGap: number; // px (spacing between zebra bars, 6..120)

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

  // Roadside Structures (trees, flowerbed shrubs, utility poles / cabinets / lamps)
  roadsideOffset: number; // 0 .. 420 px outward distance beyond road edge / shoulder
  showTrees: boolean;
  treeInterval: number; // 180 .. 900 px
  treeSize: number; // 0.5 .. 8.0 (allows canopies overhanging guardrails/shoulders)
  treeColor: string; // #rrggbb
  showShrubs: boolean;
  shrubInterval: number; // 90 .. 600 px
  shrubSize: number; // 0.5 .. 6.0
  flowerMix: number; // 0 .. 1 (0 = greenery only, 1 = dense multi-color flowers)
  showUtilities: boolean;
  utilityInterval: number; // 260 .. 1200 px
  utilitySize: number; // 0.5 .. 5.0

  // Traffic Lights
  showTrafficLights: boolean;
  showPedestrianSignals: boolean;
  trafficLightInterval: number; // 600 .. 3600 px (used when crosswalk is off)
  trafficLightSize: number; // 0.5 .. 5.0
  trafficLightPhase: TrafficLightPhase;

  // Road Paint Markings (inherit markingWear erosion mask)
  roadMarkingScale: number; // 0.5 .. 4.0 uniform scale for ◇, speed limit, arrows, U-turn & aux text
  showRoadDiamonds: boolean;
  diamondCount: number; // 1 .. 3 ahead of crosswalk
  diamondSpacing: number; // 110 .. 280 px
  speedLimitMarking: SpeedLimitMarking;
  speedLimitColor: SpeedLimitColor;
  auxiliaryMarking: AuxiliaryMarking;
  showNoUTurn: boolean;
  laneArrowMode: LaneArrowMode;

  // Pedestrians (sidewalks + crosswalks, umbrellas in rain)
  showPedestrians: boolean;
  pedestrianDensity: number; // 0 .. 1
  pedestrianSize: number; // 0.5 .. 10.0
  pedestrianSpeed: number; // 0 .. 160 px/s
  pedestrianDirMode: PedestrianDirMode;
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
  guideLinkedScale: true,
  guideOffsetX: 0,
  guideOffsetY: 0,
  guideScale: 1.0,
  guideLength: BASE_GUIDE_LENGTH,
  guideWidth: BASE_GUIDE_WIDTH,
  guideColor: '#eab308',
  guideOpacity: 0.72,

  showVehicleTrail: true,
  trailIntensity: 0.78,

  laneCount: 2,
  laneDirection: 'two_way',
  roadWidth: 400,
  shoulderStyle: 'guardrail',
  vergeTheme: 'asphalt_shoulder',
  sidewalkPattern: 'grid',
  sidewalkTileScale: 1.0,
  sidewalkJointWidth: 2.0,
  edgeLineEnabled: true,
  edgeLineWidth: 8,
  edgeLineColor: '#eceff3',
  centerLineType: 'dashed',
  centerLineWidth: 8,
  centerLineColor: '#eceff3',
  dashLength: 96,
  dashPitch: 220,
  laneDividerWidth: 6,
  laneDividerColor: '#e6eaef',
  showCrosswalk: false,
  crosswalkInterval: 1700,
  crosswalkWidth: 190,
  crosswalkBarWidth: 22,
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

  roadsideOffset: 44,
  showTrees: true,
  treeInterval: 340,
  treeSize: 1.9,
  treeColor: '#3a5a3a',
  showShrubs: true,
  shrubInterval: 180,
  shrubSize: 1.35,
  flowerMix: 0.62,
  showUtilities: true,
  utilityInterval: 520,
  utilitySize: 1.1,

  showTrafficLights: false,
  showPedestrianSignals: true,
  trafficLightInterval: 1500,
  trafficLightSize: 0.96,
  trafficLightPhase: 'auto',

  roadMarkingScale: 1.05,
  showRoadDiamonds: true,
  diamondCount: 2,
  diamondSpacing: 165,
  speedLimitMarking: 'none',
  speedLimitColor: 'orange',
  auxiliaryMarking: 'none',
  showNoUTurn: false,
  laneArrowMode: 'none',

  showPedestrians: false,
  pedestrianDensity: 0.45,
  pedestrianSize: 1.88,
  pedestrianSpeed: 48,
  pedestrianDirMode: 'both',
};

export const PRESETS: RoadPreset[] = [
  {
    id: 'city_one_way_sunny',
    name: '市街地の1車線・晴れ',
    subtitle: '一方通行1車線 · 歩道 · 横断歩道 · 速度30 · 晴れ',
    config: {
      speed: 280,
      angleDeg: 0,
      laneCount: 1,
      laneDirection: 'one_way',
      roadWidth: 250,
      shoulderStyle: 'curb',
      vergeTheme: 'sidewalk',
      sidewalkPattern: 'grid',
      sidewalkTileScale: 0.72,
      sidewalkJointWidth: 1.4,
      edgeLineEnabled: true,
      edgeLineWidth: 7,
      edgeLineColor: '#eceff3',
      centerLineType: 'none',
      showCrosswalk: true,
      crosswalkInterval: 1400,
      crosswalkWidth: 185,
      crosswalkBarWidth: 22,
      crosswalkBarGap: 22,
      showTrafficLights: true,
      showPedestrianSignals: true,
      trafficLightSize: 0.92,
      trafficLightPhase: 'auto',
      roadMarkingScale: 1.0,
      showRoadDiamonds: true,
      diamondCount: 2,
      speedLimitMarking: '30',
      speedLimitColor: 'orange',
      auxiliaryMarking: 'slow',
      laneArrowMode: 'straight',
      showNoUTurn: false,
      showPedestrians: true,
      pedestrianDensity: 0.5,
      pedestrianSize: 1.88,
      showTrees: true,
      treeSize: 1.85,
      showShrubs: true,
      shrubSize: 1.32,
      flowerMix: 0.72,
      showUtilities: true,
      utilitySize: 1.08,
      asphaltRoughness: 0.58,
      asphaltMottle: 0.36,
      asphaltBrightness: 0.42,
      crackFrequency: 0.2,
      patchFrequency: 0.18,
      showJoints: false,
      wetness: 0.0,
      puddleAmount: 0.0,
      tireTrackIntensity: 0.28,
      debrisIntensity: 0.22,
      markingWear: 0.22,
      motionStreaksIntensity: 0.18,
      vignetteIntensity: 0.22,
      sunIntensity: 1.15,
      sunColor: '#fff8eb',
      sunAngleDeg: -45,
      weatherMode: 'sunny',
      precipitation: 0.0,
      snowAccumulation: 0.0,
    },
  },
  {
    id: 'city_two_way_cloudy',
    name: '市街地の往復1車線・曇り',
    subtitle: '往復1車線ずつ（計2） · 歩道 · 横断歩道 · 曇り',
    config: {
      speed: 320,
      angleDeg: 0,
      laneCount: 2,
      laneDirection: 'two_way',
      roadWidth: 400,
      shoulderStyle: 'curb',
      vergeTheme: 'sidewalk',
      sidewalkPattern: 'running_bond',
      sidewalkTileScale: 0.75,
      sidewalkJointWidth: 1.5,
      edgeLineEnabled: true,
      edgeLineWidth: 7,
      edgeLineColor: '#eceff3',
      centerLineType: 'dashed',
      centerLineWidth: 7,
      centerLineColor: '#eceff3',
      showCrosswalk: true,
      crosswalkInterval: 1500,
      crosswalkWidth: 190,
      crosswalkBarWidth: 22,
      crosswalkBarGap: 22,
      showTrafficLights: true,
      showPedestrianSignals: true,
      trafficLightSize: 0.96,
      trafficLightPhase: 'auto',
      roadMarkingScale: 1.02,
      showRoadDiamonds: true,
      diamondCount: 2,
      speedLimitMarking: '40',
      speedLimitColor: 'orange',
      auxiliaryMarking: 'none',
      laneArrowMode: 'straight',
      showPedestrians: true,
      pedestrianDensity: 0.52,
      pedestrianSize: 1.88,
      showTrees: true,
      treeSize: 1.85,
      showShrubs: true,
      shrubSize: 1.32,
      flowerMix: 0.65,
      showUtilities: true,
      utilitySize: 1.1,
      asphaltRoughness: 0.62,
      asphaltMottle: 0.42,
      asphaltBrightness: 0.36,
      crackFrequency: 0.26,
      patchFrequency: 0.24,
      wetness: 0.06,
      puddleAmount: 0.0,
      tireTrackIntensity: 0.38,
      debrisIntensity: 0.28,
      markingWear: 0.26,
      motionStreaksIntensity: 0.22,
      vignetteIntensity: 0.26,
      sunIntensity: 0.65,
      sunColor: '#cbd5e1',
      sunAngleDeg: -55,
      weatherMode: 'cloudy',
      precipitation: 0.0,
      snowAccumulation: 0.0,
    },
  },
  {
    id: 'city_rain',
    name: '雨上がりの市街地',
    subtitle: '往復2車線ずつ（計4） · 歩道 · 水たまり · 信号連動',
    config: {
      speed: 300,
      angleDeg: 0,
      showGuide: true,
      guideColor: '#eab308',
      guideOpacity: 0.74,
      laneCount: 4,
      laneDirection: 'two_way',
      roadWidth: 720,
      shoulderStyle: 'curb',
      vergeTheme: 'sidewalk',
      sidewalkPattern: 'running_bond',
      sidewalkTileScale: 0.82,
      sidewalkJointWidth: 1.6,
      edgeLineEnabled: true,
      edgeLineWidth: 8,
      edgeLineColor: '#eceff3',
      centerLineType: 'double_yellow',
      centerLineWidth: 6,
      centerLineColor: '#f59e0b',
      dashLength: 96,
      dashPitch: 220,
      laneDividerWidth: 6,
      laneDividerColor: '#e6eaef',
      showCrosswalk: true,
      crosswalkInterval: 1500,
      crosswalkWidth: 205,
      crosswalkBarWidth: 24,
      crosswalkBarGap: 22,
      showTrafficLights: true,
      showPedestrianSignals: true,
      trafficLightSize: 0.98,
      trafficLightPhase: 'auto',
      roadMarkingScale: 1.05,
      showRoadDiamonds: true,
      speedLimitMarking: '40',
      speedLimitColor: 'orange',
      auxiliaryMarking: 'none',
      laneArrowMode: 'mixed',
      showPedestrians: true,
      pedestrianDensity: 0.55,
      pedestrianSize: 1.88,
      showTrees: true,
      treeSize: 1.9,
      showShrubs: true,
      shrubSize: 1.35,
      showUtilities: true,
      utilitySize: 1.12,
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
    id: 'city_snow_heavy',
    name: '雪の市街地・積雪強',
    subtitle: '往復1車線ずつ（計2） · 積雪厚め · 降雪 · 轍表現',
    config: {
      speed: 240,
      angleDeg: 0,
      laneCount: 2,
      laneDirection: 'two_way',
      roadWidth: 410,
      shoulderStyle: 'curb',
      vergeTheme: 'sidewalk',
      sidewalkPattern: 'grid',
      sidewalkTileScale: 0.78,
      sidewalkJointWidth: 1.5,
      edgeLineEnabled: true,
      edgeLineWidth: 7,
      edgeLineColor: '#eceff3',
      centerLineType: 'solid',
      centerLineWidth: 7,
      centerLineColor: '#eab308',
      showCrosswalk: true,
      crosswalkInterval: 1550,
      crosswalkWidth: 190,
      crosswalkBarWidth: 22,
      crosswalkBarGap: 22,
      showTrafficLights: true,
      showPedestrianSignals: true,
      trafficLightSize: 0.95,
      trafficLightPhase: 'auto',
      roadMarkingScale: 1.0,
      showRoadDiamonds: true,
      speedLimitMarking: '30',
      speedLimitColor: 'orange',
      showPedestrians: true,
      pedestrianDensity: 0.35,
      pedestrianSize: 1.88,
      showVehicleTrail: true,
      trailIntensity: 0.92,
      showTrees: true,
      treeSize: 1.9,
      showShrubs: true,
      shrubSize: 1.3,
      flowerMix: 0.15,
      showUtilities: true,
      utilitySize: 1.1,
      asphaltRoughness: 0.65,
      asphaltBrightness: 0.34,
      wetness: 0.22,
      puddleAmount: 0.0,
      tireTrackIntensity: 0.64,
      markingWear: 0.32,
      motionStreaksIntensity: 0.16,
      vignetteIntensity: 0.28,
      sunIntensity: 0.72,
      sunColor: '#e2e8f0',
      sunAngleDeg: -45,
      weatherMode: 'snow',
      precipitation: 0.72,
      snowAccumulation: 0.82,
    },
  },
  {
    id: 'bypass',
    name: '郊外バイパス・晴れ',
    subtitle: '往復1車線ずつ（計2） · 二重黄線 · 路肩舗装 · 快晴',
    config: {
      speed: 440,
      angleDeg: 0,
      showGuide: true,
      guideColor: '#f8fafc',
      guideOpacity: 0.72,
      laneCount: 2,
      laneDirection: 'two_way',
      roadWidth: 420,
      shoulderStyle: 'curb',
      vergeTheme: 'asphalt_shoulder',
      edgeLineEnabled: true,
      edgeLineWidth: 8,
      edgeLineColor: '#e9ecef',
      centerLineType: 'double_yellow',
      centerLineWidth: 7,
      centerLineColor: '#eab308',
      dashLength: 96,
      dashPitch: 210,
      showCrosswalk: false,
      roadMarkingScale: 1.0,
      speedLimitMarking: '50',
      speedLimitColor: 'orange',
      auxiliaryMarking: 'none',
      showTrafficLights: false,
      showPedestrians: false,
      showTrees: true,
      treeSize: 1.9,
      showShrubs: true,
      shrubSize: 1.3,
      showUtilities: true,
      utilitySize: 1.1,
      asphaltRoughness: 0.62,
      asphaltMottle: 0.36,
      asphaltBrightness: 0.44,
      crackFrequency: 0.16,
      patchFrequency: 0.14,
      showJoints: false,
      jointInterval: 480,
      jointOpacity: 0.2,
      wetness: 0.0,
      puddleAmount: 0.0,
      tireTrackIntensity: 0.24,
      oilStainIntensity: 0.08,
      debrisIntensity: 0.14,
      markingWear: 0.14,
      motionStreaksIntensity: 0.24,
      vignetteIntensity: 0.22,
      sunIntensity: 1.15,
      sunColor: '#fff8eb',
      sunAngleDeg: -40,
      weatherMode: 'sunny',
      precipitation: 0.0,
      snowAccumulation: 0.0,
    },
  },
  {
    id: 'trunk_dusk',
    name: '往復2車線幹線・夕暮れ',
    subtitle: '往復2車線ずつ（計4） · 茜色西日 · 街灯＆信号連動',
    config: {
      speed: 460,
      angleDeg: 0,
      laneCount: 4,
      laneDirection: 'two_way',
      roadWidth: 720,
      shoulderStyle: 'both',
      vergeTheme: 'sidewalk',
      sidewalkPattern: 'interlocking',
      sidewalkTileScale: 0.72,
      sidewalkJointWidth: 1.4,
      edgeLineEnabled: true,
      edgeLineWidth: 8,
      edgeLineColor: '#eceff3',
      centerLineType: 'double_yellow',
      centerLineWidth: 6,
      centerLineColor: '#f59e0b',
      dashLength: 100,
      dashPitch: 240,
      laneDividerWidth: 6,
      showCrosswalk: true,
      crosswalkInterval: 1850,
      crosswalkWidth: 210,
      crosswalkBarWidth: 24,
      crosswalkBarGap: 22,
      showTrafficLights: true,
      showPedestrianSignals: true,
      trafficLightSize: 1.0,
      trafficLightPhase: 'auto',
      roadMarkingScale: 1.05,
      showRoadDiamonds: true,
      speedLimitMarking: '50',
      speedLimitColor: 'orange',
      laneArrowMode: 'mixed',
      showNoUTurn: true,
      showPedestrians: true,
      pedestrianDensity: 0.42,
      pedestrianSize: 1.88,
      showTrees: true,
      treeSize: 2.0,
      treeColor: '#8c5328',
      showShrubs: true,
      shrubSize: 1.38,
      showUtilities: true,
      utilitySize: 1.15,
      asphaltRoughness: 0.6,
      asphaltMottle: 0.4,
      asphaltBrightness: 0.3,
      crackFrequency: 0.22,
      patchFrequency: 0.22,
      wetness: 0.14,
      puddleAmount: 0.0,
      tireTrackIntensity: 0.46,
      markingWear: 0.24,
      motionStreaksIntensity: 0.32,
      vignetteIntensity: 0.4,
      sunIntensity: 1.25,
      sunColor: '#ff9e5e',
      sunAngleDeg: 155,
      weatherMode: 'sunny',
      precipitation: 0.0,
      snowAccumulation: 0.0,
    },
  },
  {
    id: 'bus_lane_trunk',
    name: 'バスレーン／標示多めの幹線',
    subtitle: '往復2車線ずつ（計4） · バス優先 · ◇/速度/矢印/転回禁止',
    config: {
      speed: 380,
      angleDeg: 0,
      laneCount: 4,
      laneDirection: 'two_way',
      roadWidth: 740,
      shoulderStyle: 'curb',
      vergeTheme: 'sidewalk',
      sidewalkPattern: 'running_bond',
      sidewalkTileScale: 0.68,
      sidewalkJointWidth: 1.2,
      edgeLineEnabled: true,
      edgeLineWidth: 8,
      edgeLineColor: '#f1f5f9',
      centerLineType: 'double_yellow',
      centerLineWidth: 7,
      centerLineColor: '#eab308',
      laneDividerWidth: 6,
      showCrosswalk: true,
      crosswalkInterval: 1700,
      crosswalkWidth: 210,
      crosswalkBarWidth: 24,
      crosswalkBarGap: 22,
      showTrafficLights: true,
      showPedestrianSignals: true,
      trafficLightSize: 1.0,
      trafficLightPhase: 'auto',
      roadMarkingScale: 1.08,
      showRoadDiamonds: true,
      diamondCount: 3,
      diamondSpacing: 185,
      speedLimitMarking: '40',
      speedLimitColor: 'orange',
      auxiliaryMarking: 'bus_priority',
      laneArrowMode: 'mixed',
      showNoUTurn: true,
      showPedestrians: true,
      pedestrianDensity: 0.58,
      pedestrianSize: 1.88,
      showTrees: true,
      treeSize: 1.95,
      showShrubs: true,
      shrubSize: 1.38,
      flowerMix: 0.55,
      showUtilities: true,
      utilitySize: 1.15,
      asphaltRoughness: 0.62,
      asphaltBrightness: 0.34,
      crackFrequency: 0.24,
      patchFrequency: 0.28,
      wetness: 0.08,
      puddleAmount: 0.0,
      tireTrackIntensity: 0.52,
      markingWear: 0.28,
      motionStreaksIntensity: 0.24,
      vignetteIntensity: 0.26,
      sunIntensity: 1.0,
      sunColor: '#fff8eb',
      sunAngleDeg: -45,
      weatherMode: 'sunny',
      precipitation: 0.0,
      snowAccumulation: 0.0,
    },
  },
  {
    id: 'touge_wet',
    name: '峠道・ウェット',
    subtitle: '往復1車線ずつ（計2） · 山道 · 濡れ反射 · 雨',
    config: {
      speed: 360,
      angleDeg: 0,
      showGuide: true,
      guideColor: '#facc15',
      guideOpacity: 0.78,
      laneCount: 2,
      laneDirection: 'two_way',
      roadWidth: 340,
      shoulderStyle: 'guardrail',
      vergeTheme: 'mountain',
      edgeLineEnabled: true,
      edgeLineWidth: 6,
      edgeLineColor: '#dce0e5',
      centerLineType: 'solid',
      centerLineWidth: 6,
      centerLineColor: '#eab308',
      dashLength: 88,
      dashPitch: 190,
      showCrosswalk: false,
      showTrafficLights: false,
      showPedestrians: false,
      roadMarkingScale: 0.95,
      speedLimitMarking: '40',
      speedLimitColor: 'orange',
      auxiliaryMarking: 'slow',
      showTrees: true,
      treeSize: 2.75,
      treeInterval: 230,
      treeColor: '#2d4732',
      showShrubs: true,
      shrubSize: 1.5,
      flowerMix: 0.1,
      showUtilities: false,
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
    id: 'touge_snow',
    name: '雪山の峠道・降雪',
    subtitle: '往復1車線ずつ（計2） · 山道 · ガードレール · 深雪',
    config: {
      speed: 260,
      angleDeg: 0,
      laneCount: 2,
      laneDirection: 'two_way',
      roadWidth: 330,
      shoulderStyle: 'guardrail',
      vergeTheme: 'mountain',
      edgeLineEnabled: true,
      edgeLineWidth: 6,
      edgeLineColor: '#dce0e5',
      centerLineType: 'solid',
      centerLineWidth: 6,
      centerLineColor: '#eab308',
      showCrosswalk: false,
      showTrafficLights: false,
      showPedestrians: false,
      showVehicleTrail: true,
      trailIntensity: 0.95,
      showTrees: true,
      treeSize: 2.95,
      treeInterval: 220,
      treeColor: '#2c4236',
      showShrubs: true,
      shrubSize: 1.45,
      flowerMix: 0.0,
      showUtilities: false,
      asphaltRoughness: 0.72,
      asphaltBrightness: 0.28,
      crackFrequency: 0.45,
      wetness: 0.16,
      puddleAmount: 0.0,
      tireTrackIntensity: 0.7,
      debrisIntensity: 0.4,
      markingWear: 0.48,
      motionStreaksIntensity: 0.22,
      vignetteIntensity: 0.42,
      sunIntensity: 0.68,
      sunColor: '#dbeafe',
      sunAngleDeg: -50,
      weatherMode: 'snow',
      precipitation: 0.85,
      snowAccumulation: 0.9,
    },
  },
  {
    id: 'expressway',
    name: '高速道路・快晴',
    subtitle: '一方通行3車線 · 破線 · 高速スクロール · 縁石+レール',
    config: {
      speed: 860,
      angleDeg: 0,
      showGuide: true,
      guideColor: '#eab308',
      guideOpacity: 0.72,
      laneCount: 3,
      laneDirection: 'one_way',
      roadWidth: 600,
      shoulderStyle: 'both',
      vergeTheme: 'asphalt_shoulder',
      edgeLineEnabled: true,
      edgeLineWidth: 9,
      edgeLineColor: '#eef1f5',
      centerLineType: 'dashed',
      centerLineWidth: 7,
      centerLineColor: '#eef1f5',
      dashLength: 130,
      dashPitch: 290,
      laneDividerWidth: 7,
      laneDividerColor: '#eef1f5',
      showCrosswalk: false,
      showTrafficLights: false,
      showPedestrians: false,
      speedLimitMarking: 'none',
      auxiliaryMarking: 'none',
      showTrees: false,
      showShrubs: false,
      showUtilities: true,
      utilityInterval: 780,
      utilitySize: 1.1,
      asphaltRoughness: 0.58,
      asphaltMottle: 0.34,
      asphaltBrightness: 0.28,
      crackFrequency: 0.1,
      patchFrequency: 0.12,
      showJoints: true,
      jointInterval: 540,
      jointOpacity: 0.44,
      wetness: 0.04,
      puddleAmount: 0.0,
      tireTrackIntensity: 0.48,
      oilStainIntensity: 0.1,
      debrisIntensity: 0.08,
      markingWear: 0.14,
      motionStreaksIntensity: 0.58,
      vignetteIntensity: 0.26,
      sunIntensity: 1.2,
      sunColor: '#fff8eb',
      sunAngleDeg: -45,
      weatherMode: 'sunny',
      precipitation: 0.0,
      snowAccumulation: 0.0,
    },
  },
  {
    id: 'circuit',
    name: 'テストコース',
    subtitle: '一方通行1車線 · 均一アスファルト · ガイド視認性重視',
    config: {
      speed: 980,
      angleDeg: 0,
      showGuide: true,
      guideColor: '#facc15',
      guideOpacity: 0.95,
      laneCount: 1,
      laneDirection: 'one_way',
      roadWidth: 460,
      shoulderStyle: 'both',
      vergeTheme: 'asphalt_shoulder',
      edgeLineEnabled: true,
      edgeLineWidth: 10,
      edgeLineColor: '#f4f6f9',
      centerLineType: 'none',
      centerLineWidth: 8,
      centerLineColor: '#f4f6f9',
      showCrosswalk: false,
      showTrafficLights: false,
      showPedestrians: false,
      showTrees: false,
      showShrubs: false,
      showUtilities: false,
      asphaltRoughness: 0.36,
      asphaltMottle: 0.08,
      asphaltBrightness: 0.24,
      crackFrequency: 0.0,
      patchFrequency: 0.0,
      showJoints: true,
      jointInterval: 720,
      jointOpacity: 0.2,
      wetness: 0.0,
      puddleAmount: 0.0,
      tireTrackIntensity: 0.22,
      oilStainIntensity: 0.0,
      debrisIntensity: 0.0,
      markingWear: 0.0,
      motionStreaksIntensity: 0.52,
      vignetteIntensity: 0.24,
      sunIntensity: 1.05,
      sunColor: '#fff8eb',
      sunAngleDeg: -45,
      weatherMode: 'sunny',
      precipitation: 0.0,
      snowAccumulation: 0.0,
    },
  },
  {
    id: 'residential_night',
    name: '深夜の住宅街',
    subtitle: '往復1車線ずつ（計2） · 低照度 · 街灯＆信号光 · 静寂',
    config: {
      speed: 220,
      angleDeg: 0,
      laneCount: 2,
      laneDirection: 'two_way',
      roadWidth: 360,
      shoulderStyle: 'curb',
      vergeTheme: 'sidewalk',
      sidewalkPattern: 'cast_concrete',
      sidewalkTileScale: 0.75,
      sidewalkJointWidth: 1.2,
      edgeLineEnabled: true,
      edgeLineWidth: 6,
      edgeLineColor: '#cbd5e1',
      centerLineType: 'none',
      showCrosswalk: true,
      crosswalkInterval: 1600,
      crosswalkWidth: 175,
      crosswalkBarWidth: 22,
      crosswalkBarGap: 22,
      showTrafficLights: true,
      showPedestrianSignals: true,
      trafficLightSize: 0.92,
      trafficLightPhase: 'auto',
      roadMarkingScale: 1.0,
      showRoadDiamonds: true,
      diamondCount: 1,
      speedLimitMarking: '30',
      speedLimitColor: 'white',
      auxiliaryMarking: 'slow',
      showPedestrians: true,
      pedestrianDensity: 0.14,
      pedestrianSize: 1.88,
      showTrees: true,
      treeSize: 1.88,
      treeColor: '#25382a',
      showShrubs: true,
      shrubSize: 1.3,
      flowerMix: 0.2,
      showUtilities: true,
      utilityInterval: 480,
      utilitySize: 1.08,
      asphaltRoughness: 0.68,
      asphaltMottle: 0.42,
      asphaltBrightness: 0.14,
      crackFrequency: 0.36,
      patchFrequency: 0.3,
      wetness: 0.28,
      puddleAmount: 0.18,
      puddleSpread: 0.45,
      puddleReflection: 0.76,
      puddleTone: 'streetlight',
      tireTrackIntensity: 0.32,
      debrisIntensity: 0.26,
      markingWear: 0.34,
      motionStreaksIntensity: 0.14,
      vignetteIntensity: 0.72,
      sunIntensity: 0.16,
      sunColor: '#f5c16c',
      sunAngleDeg: 120,
      weatherMode: 'cloudy',
      precipitation: 0.0,
      snowAccumulation: 0.0,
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
 * Computes the uniform world scale factor linked to the vehicle guide frame size.
 * Returns 1 when guideLinkedScale is off or the guide is at its default 260x118 (1.0x) size.
 */
export function getGuideLinkScale(
  cfg: Pick<RoadConfig, 'guideLinkedScale' | 'guideScale' | 'guideLength' | 'guideWidth'>
): number {
  if (!cfg.guideLinkedScale) return 1;
  const gScale = Math.max(0.5, Math.min(5.0, cfg.guideScale ?? 1));
  const lenRatio = Math.max(80, cfg.guideLength ?? BASE_GUIDE_LENGTH) / BASE_GUIDE_LENGTH;
  const widRatio = Math.max(40, cfg.guideWidth ?? BASE_GUIDE_WIDTH) / BASE_GUIDE_WIDTH;
  return Math.max(0.35, Math.min(8.0, gScale * Math.sqrt(lenRatio * widRatio)));
}

/**
 * Safely merges partial/untrusted JSON with DEFAULT_CONFIG, filling missing keys and clamping bounds.
 */
export function sanitizeConfig(raw: unknown): RoadConfig {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const d = DEFAULT_CONFIG;

  const laneRaw = Math.round(asNum(src.laneCount, d.laneCount, 1, 4));
  const laneCount = (laneRaw === 1 || laneRaw === 2 || laneRaw === 3 || laneRaw === 4 ? laneRaw : 2) as 1 | 2 | 3 | 4;

  const dirRaw = src.laneDirection;
  let laneDirection: LaneDirection =
    laneCount === 1 || laneCount === 3 ? 'one_way' : 'two_way';
  if (laneCount === 2 && (dirRaw === 'one_way' || dirRaw === 'two_way')) {
    laneDirection = dirRaw;
  }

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

  const sidewalkRaw = src.sidewalkPattern;
  const sidewalkPattern: SidewalkPattern =
    sidewalkRaw === 'grid' ||
    sidewalkRaw === 'running_bond' ||
    sidewalkRaw === 'herringbone' ||
    sidewalkRaw === 'interlocking' ||
    sidewalkRaw === 'cast_concrete'
      ? sidewalkRaw
      : d.sidewalkPattern;

  const puddleToneRaw = src.puddleTone;
  const puddleTone: PuddleTone =
    puddleToneRaw === 'sky' || puddleToneRaw === 'overcast' || puddleToneRaw === 'streetlight'
      ? puddleToneRaw
      : d.puddleTone;

  const tlPhaseRaw = src.trafficLightPhase;
  const trafficLightPhase: TrafficLightPhase =
    tlPhaseRaw === 'auto' || tlPhaseRaw === 'green' || tlPhaseRaw === 'yellow' || tlPhaseRaw === 'red'
      ? tlPhaseRaw
      : d.trafficLightPhase;

  const speedLimitRaw = src.speedLimitMarking;
  const speedLimitMarking: SpeedLimitMarking =
    speedLimitRaw === 'none' ||
    speedLimitRaw === '30' ||
    speedLimitRaw === '40' ||
    speedLimitRaw === '50' ||
    speedLimitRaw === '60'
      ? speedLimitRaw
      : d.speedLimitMarking;

  const speedLimitColorRaw = src.speedLimitColor;
  const speedLimitColor: SpeedLimitColor =
    speedLimitColorRaw === 'orange' || speedLimitColorRaw === 'white'
      ? speedLimitColorRaw
      : d.speedLimitColor;

  const auxMarkRaw = src.auxiliaryMarking;
  const auxiliaryMarking: AuxiliaryMarking =
    auxMarkRaw === 'none' || auxMarkRaw === 'bus_priority' || auxMarkRaw === 'slow'
      ? auxMarkRaw
      : d.auxiliaryMarking;

  const arrowRaw = src.laneArrowMode;
  const laneArrowMode: LaneArrowMode =
    arrowRaw === 'none' ||
    arrowRaw === 'straight' ||
    arrowRaw === 'left' ||
    arrowRaw === 'right' ||
    arrowRaw === 'mixed'
      ? arrowRaw
      : d.laneArrowMode;

  const pedDirRaw = src.pedestrianDirMode;
  const pedestrianDirMode: PedestrianDirMode =
    pedDirRaw === 'both' || pedDirRaw === 'forward' || pedDirRaw === 'backward'
      ? pedDirRaw
      : d.pedestrianDirMode;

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
    guideLinkedScale: asBool(src.guideLinkedScale, d.guideLinkedScale),
    guideOffsetX: asNum(src.guideOffsetX, d.guideOffsetX, -1000, 1000),
    guideOffsetY: asNum(src.guideOffsetY, d.guideOffsetY, -1000, 1000),
    guideScale: asNum(src.guideScale, d.guideScale, 0.5, 5.0),
    guideLength: asNum(src.guideLength, d.guideLength, 80, 1600),
    guideWidth: asNum(src.guideWidth, d.guideWidth, 40, 800),
    guideColor: asColor(src.guideColor, d.guideColor),
    guideOpacity: asNum(src.guideOpacity, d.guideOpacity, 0.1, 1),

    showVehicleTrail: asBool(src.showVehicleTrail, d.showVehicleTrail),
    trailIntensity: asNum(src.trailIntensity, d.trailIntensity, 0, 1),

    laneCount,
    laneDirection,
    roadWidth: asNum(src.roadWidth, d.roadWidth, 180, 1200),
    shoulderStyle,
    vergeTheme,
    sidewalkPattern,
    sidewalkTileScale: asNum(src.sidewalkTileScale, d.sidewalkTileScale, 0.2, 2.0),
    sidewalkJointWidth: asNum(src.sidewalkJointWidth, d.sidewalkJointWidth, 0.2, 5.0),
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
    crosswalkWidth: asNum(src.crosswalkWidth, d.crosswalkWidth, 80, 600),
    crosswalkBarWidth: asNum(src.crosswalkBarWidth, d.crosswalkBarWidth, 8, 120),
    crosswalkBarGap: asNum(src.crosswalkBarGap, d.crosswalkBarGap, 6, 120),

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

    roadsideOffset: asNum(src.roadsideOffset, d.roadsideOffset, 0, 420),
    showTrees: asBool(src.showTrees, d.showTrees),
    treeInterval: asNum(src.treeInterval, d.treeInterval, 180, 900),
    treeSize: asNum(src.treeSize, d.treeSize, 0.5, 8.0),
    treeColor: asColor(src.treeColor, d.treeColor),
    showShrubs: asBool(src.showShrubs, d.showShrubs),
    shrubInterval: asNum(src.shrubInterval, d.shrubInterval, 90, 600),
    shrubSize: asNum(src.shrubSize, d.shrubSize, 0.5, 6.0),
    flowerMix: asNum(src.flowerMix, d.flowerMix, 0, 1),
    showUtilities: asBool(src.showUtilities, d.showUtilities),
    utilityInterval: asNum(src.utilityInterval, d.utilityInterval, 260, 1200),
    utilitySize: asNum(src.utilitySize, d.utilitySize, 0.5, 5.0),

    showTrafficLights: asBool(src.showTrafficLights, d.showTrafficLights),
    showPedestrianSignals: asBool(src.showPedestrianSignals, d.showPedestrianSignals),
    trafficLightInterval: asNum(src.trafficLightInterval, d.trafficLightInterval, 600, 3600),
    trafficLightSize: asNum(src.trafficLightSize, d.trafficLightSize, 0.5, 5.0),
    trafficLightPhase,

    roadMarkingScale: asNum(src.roadMarkingScale, d.roadMarkingScale, 0.5, 4.0),
    showRoadDiamonds: asBool(src.showRoadDiamonds, d.showRoadDiamonds),
    diamondCount: Math.round(asNum(src.diamondCount, d.diamondCount, 1, 3)),
    diamondSpacing: asNum(src.diamondSpacing, d.diamondSpacing, 110, 280),
    speedLimitMarking,
    speedLimitColor,
    auxiliaryMarking,
    showNoUTurn: asBool(src.showNoUTurn, d.showNoUTurn),
    laneArrowMode,

    showPedestrians: asBool(src.showPedestrians, d.showPedestrians),
    pedestrianDensity: asNum(src.pedestrianDensity, d.pedestrianDensity, 0, 1),
    pedestrianSize: asNum(src.pedestrianSize, d.pedestrianSize, 0.5, 10.0),
    pedestrianSpeed: asNum(src.pedestrianSpeed, d.pedestrianSpeed, 0, 160),
    pedestrianDirMode,
  };
}
