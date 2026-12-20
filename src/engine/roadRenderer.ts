import { PuddleTone, RoadConfig, VergeTheme, getGuideLinkScale } from '../types/road';
import {
  CURB_TILE_H,
  CURB_TILE_W,
  SIDEWALK_SIZE,
  ShrubSpriteVariant,
  TreeSpriteVariant,
  buildCurbStripTile,
  buildDrainGrateSprite,
  buildShrubSprites,
  buildSidewalkTile,
  buildTreeSprites,
} from './photorealTextures';

/**
 * Deterministic PRNG (Mulberry32) so procedural textures remain crisp and stable across redraws.
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Toroidal periodic smooth value noise for seamless 2D mottling.
 */
function createPeriodicNoise(gridSize: number, seed: number) {
  const rng = mulberry32(seed);
  const grid = new Float32Array(gridSize * gridSize);
  for (let i = 0; i < grid.length; i++) grid[i] = rng();

  const fade = (t: number) => t * t * (3 - 2 * t);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

  return (u: number, v: number) => {
    const x = (((u % 1) + 1) % 1) * gridSize;
    const y = (((v % 1) + 1) % 1) * gridSize;
    const x0 = Math.floor(x) % gridSize;
    const y0 = Math.floor(y) % gridSize;
    const x1 = (x0 + 1) % gridSize;
    const y1 = (y0 + 1) % gridSize;
    const fx = fade(x - Math.floor(x));
    const fy = fade(y - Math.floor(y));

    const v00 = grid[y0 * gridSize + x0];
    const v10 = grid[y0 * gridSize + x1];
    const v01 = grid[y1 * gridSize + x0];
    const v11 = grid[y1 * gridSize + x1];
    return lerp(lerp(v00, v10, fx), lerp(v01, v11, fx), fy);
  };
}

interface StreakParticle {
  xFrac: number; // 0..1 across span
  yOffset: number; // offset from road edge or normalized inside road
  isShoulder: boolean;
  side: -1 | 1;
  len: number;
  width: number;
  alpha: number;
  speedMul: number;
}

interface RainRipple {
  worldX: number; // road-local X relative to active span
  yNorm: number; // -0.96 .. +0.96 across roadWidth
  age: number;
  life: number;
  maxR: number;
  splashSeed: number;
  ringCount: 1 | 2;
}

interface RainStreak {
  x: number; // -1 .. +1 normalized over camera view span
  y: number; // -1 .. +1 normalized over camera view span
  len: number;
  width: number;
  speedMul: number;
  alpha: number;
}

interface SnowFlake {
  x: number; // -1 .. +1 normalized over camera view span
  y: number; // -1 .. +1 normalized over camera view span
  radius: number;
  depth: number; // 0.55 .. 1.35 parallax factor
  driftAmp: number;
  driftFreq: number;
  phase: number;
  alpha: number;
}

interface CrosswalkPedestrian {
  id: number;
  cwIndex: number; // world crosswalk slot index
  fromSide: -1 | 1;
  lateralOff: number; // fraction of cwW (-0.36 .. +0.36)
  progress: number; // 0 = starting curb ramp, 1 = opposite curb ramp
  speed: number; // px/s crossing speed
  seed: number;
  state: 'waiting' | 'crossing' | 'done';
  waitRank: number; // queue depth behind curb
  exitTimer: number; // brief sidewalk walk-off after reaching opposite curb
  stridePhase: number;
}

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

function parseHexRgb(hex: string): RgbColor {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 6) {
    const n = parseInt(clean, 16);
    if (Number.isFinite(n)) {
      return {
        r: (n >> 16) & 255,
        g: (n >> 8) & 255,
        b: n & 255,
      };
    }
  }
  return { r: 255, g: 248, b: 235 };
}

function mixRgb(a: RgbColor, b: RgbColor, t: number): RgbColor {
  const c = Math.max(0, Math.min(1, t));
  return {
    r: Math.round(a.r + (b.r - a.r) * c),
    g: Math.round(a.g + (b.g - a.g) * c),
    b: Math.round(a.b + (b.b - a.b) * c),
  };
}

const WHITE_RGB: RgbColor = { r: 245, g: 248, b: 255 };
const RIPPLE_POOL_SIZE = 96;
const RAIN_STREAK_POOL_SIZE = 140;
const SNOW_POOL_SIZE = 160;

interface CachedTextures {
  asphaltKey: string;
  asphaltCanvas: HTMLCanvasElement;
  asphaltBaseLum: number;

  detailKey: string;
  detailCanvas: HTMLCanvasElement;

  vergeKey: string;
  vergeCanvas: HTMLCanvasElement;
  vergeBaseColor: string;

  debrisKey: string;
  debrisCanvas: HTMLCanvasElement;

  wearKey: string;
  wearCanvas: HTMLCanvasElement;

  puddleKey: string;
  puddleDarkCanvas: HTMLCanvasElement;
  puddleReflectCanvas: HTMLCanvasElement;

  snowCanvas: HTMLCanvasElement;
  zincCanvas: HTMLCanvasElement;
  curbCanvas: HTMLCanvasElement;
  grateCanvas: HTMLCanvasElement;

  treeSpritesKey: string;
  treeSprites: TreeSpriteVariant[];
  shrubSpritesKey: string;
  shrubSprites: ShrubSpriteVariant[];
}

const ASPHALT_SIZE = 512;
const DETAIL_W = 1024;
const DETAIL_H = 512;
const VERGE_W = 512;
const VERGE_H = 256;
const DEBRIS_W = 1024;
const DEBRIS_H = 256;
const WEAR_W = 512;
const WEAR_H = 256;
const PUDDLE_GEN_W = 384;
const PUDDLE_GEN_H = 192;
const PUDDLE_DRAW_W = 1024;
const PUDDLE_DRAW_H = 512;
const SNOW_SIZE = 512;

function slotHash(index: number, seed: number): number {
  let h = (Math.imul(index | 0, 374761393) + Math.imul(seed | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function shadeRgb(rgb: RgbColor, factor: number): RgbColor {
  // factor in [-1, 1]; negative darkens, positive brightens
  if (factor < 0) {
    const t = 1 + factor;
    return {
      r: Math.max(0, Math.round(rgb.r * t)),
      g: Math.max(0, Math.round(rgb.g * t)),
      b: Math.max(0, Math.round(rgb.b * t)),
    };
  }
  return {
    r: Math.min(255, Math.round(rgb.r + (255 - rgb.r) * factor)),
    g: Math.min(255, Math.round(rgb.g + (255 - rgb.g) * factor)),
    b: Math.min(255, Math.round(rgb.b + (255 - rgb.b) * factor)),
  };
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function buildAsphaltTile(roughness: number, mottle: number, brightness: number): {
  canvas: HTMLCanvasElement;
  baseLum: number;
} {
  const canvas = makeCanvas(ASPHALT_SIZE, ASPHALT_SIZE);
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const img = ctx.createImageData(ASPHALT_SIZE, ASPHALT_SIZE);
  const data = img.data;

  // Map brightness 0..1 to realistic charcoal tarmac luminance (24..102)
  const baseLum = Math.round(24 + brightness * 78);
  const rng = mulberry32(42071);
  const nLow = createPeriodicNoise(8, 101);
  const nMid = createPeriodicNoise(24, 202);
  const nHigh = createPeriodicNoise(64, 303);

  const mottleAmp = mottle * 34;
  const grainAmp = 8 + roughness * 38;
  const quartzChance = 0.015 + roughness * 0.065;
  const basaltChance = 0.02 + roughness * 0.08;

  // Height field for subtle directional micro-normal relief on tarmac aggregate
  const heightField = new Float32Array(ASPHALT_SIZE * ASPHALT_SIZE);
  const rgbBase = new Float32Array(ASPHALT_SIZE * ASPHALT_SIZE * 3);

  for (let y = 0; y < ASPHALT_SIZE; y++) {
    const v = y / ASPHALT_SIZE;
    for (let x = 0; x < ASPHALT_SIZE; x++) {
      const u = x / ASPHALT_SIZE;
      const pIdx = y * ASPHALT_SIZE + x;

      // Multi-octave bitumen mottling
      const m = (nLow(u, v) - 0.5) * 0.62 + (nMid(u, v) - 0.5) * 0.26 + (nHigh(u, v) - 0.5) * 0.12;
      let lum = baseLum + m * mottleAmp;

      // Crisp pixel-level asphalt stone grain
      const r1 = rng();
      const fine = (r1 - 0.5) * grainAmp;
      lum += fine;

      // Store micro-surface elevation for subtle bevel shading
      heightField[pIdx] = m * 0.65 + (r1 - 0.5) * (0.55 + roughness * 0.95);

      // Occasional aggregate mineral flecks (sharp quartz / granite / dark basalt chips)
      const r2 = rng();
      let warm = 0;
      if (r2 < quartzChance) {
        lum += 20 + rng() * (32 + roughness * 24);
        warm = (rng() - 0.35) * 10;
        heightField[pIdx] += 0.65;
      } else if (r2 > 1 - basaltChance) {
        lum -= 15 + rng() * 20;
        heightField[pIdx] -= 0.45;
      }

      // Subtle cool slate bitumen tint (slightly warmer on sun-bleached bright asphalt)
      const coolBias = (1 - brightness) * 4.2;
      const bIdx = pIdx * 3;
      rgbBase[bIdx] = lum + warm * 0.62;
      rgbBase[bIdx + 1] = lum + coolBias * 0.35 + warm * 0.22;
      rgbBase[bIdx + 2] = lum + coolBias - warm * 0.32;
    }
  }

  // Apply subtle directional micro-normal shading (sun-lit ridges & shadowed crevices)
  const reliefStrength = 6 + roughness * 11;
  for (let y = 0; y < ASPHALT_SIZE; y++) {
    const yp = (y + 1) % ASPHALT_SIZE;
    const ym = (y - 1 + ASPHALT_SIZE) % ASPHALT_SIZE;
    for (let x = 0; x < ASPHALT_SIZE; x++) {
      const xp = (x + 1) % ASPHALT_SIZE;
      const xm = (x - 1 + ASPHALT_SIZE) % ASPHALT_SIZE;
      const pIdx = y * ASPHALT_SIZE + x;
      const dx = heightField[y * ASPHALT_SIZE + xp] - heightField[y * ASPHALT_SIZE + xm];
      const dy = heightField[yp * ASPHALT_SIZE + x] - heightField[ym * ASPHALT_SIZE + x];
      const bevel = (-dx * 0.72 - dy * 0.68) * reliefStrength;

      const bIdx = pIdx * 3;
      const idx = pIdx * 4;
      data[idx] = Math.max(8, Math.min(246, Math.round(rgbBase[bIdx] + bevel)));
      data[idx + 1] = Math.max(8, Math.min(246, Math.round(rgbBase[bIdx + 1] + bevel)));
      data[idx + 2] = Math.max(10, Math.min(250, Math.round(rgbBase[bIdx + 2] + bevel * 0.92)));
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Add subtle 2px angular pebble aggregate clusters for crisp macro close-up realism
  const pebbleCount = Math.round(1600 + roughness * 2800);
  for (let i = 0; i < pebbleCount; i++) {
    const px = rng() * ASPHALT_SIZE;
    const py = rng() * ASPHALT_SIZE;
    const pw = 1 + (rng() > 0.68 ? 1.6 : 0.85);
    const ph = 1 + (rng() > 0.72 ? 1.3 : 0.85);
    const isLight = rng() > 0.45;
    const alpha = (0.08 + roughness * 0.14) * (0.5 + rng() * 0.8);
    if (isLight) {
      const shade = Math.min(238, baseLum + 52 + Math.round(rng() * 58));
      ctx.fillStyle = `rgba(${shade},${shade - 1},${shade - 4},${alpha.toFixed(3)})`;
    } else {
      const shade = Math.max(4, baseLum - 22 - Math.round(rng() * 18));
      ctx.fillStyle = `rgba(${shade},${shade + 1},${shade + 3},${alpha.toFixed(3)})`;
    }
    ctx.fillRect(px, py, pw, ph);
    if (px > ASPHALT_SIZE - 3) ctx.fillRect(px - ASPHALT_SIZE, py, pw, ph);
    if (py > ASPHALT_SIZE - 3) ctx.fillRect(px, py - ASPHALT_SIZE, pw, ph);
  }

  return { canvas, baseLum };
}

function buildDetailTile(crackFreq: number, patchFreq: number, baseLum: number): HTMLCanvasElement {
  const canvas = makeCanvas(DETAIL_W, DETAIL_H);
  const ctx = canvas.getContext('2d')!;
  const rng = mulberry32(88317);

  // 1. Cold-patch asphalt repairs (draw first so cracks can occasionally sit on edges)
  const patchCount = Math.round(patchFreq * 9);
  for (let i = 0; i < patchCount; i++) {
    const pw = 72 + rng() * 170;
    const ph = 42 + rng() * 96;
    const px = rng() * DETAIL_W;
    const py = 12 + rng() * (DETAIL_H - ph - 24);
    const delta = rng() > 0.4 ? -14 - rng() * 12 : 10 + rng() * 12;
    const lum = Math.max(10, Math.min(125, Math.round(baseLum + delta)));

    const drawPatch = (ox: number) => {
      ctx.save();
      ctx.translate(px + ox, py);
      // Slight organic cut edge
      ctx.beginPath();
      const j = () => (rng() - 0.5) * 4;
      ctx.moveTo(j(), j());
      ctx.lineTo(pw * 0.5, j());
      ctx.lineTo(pw + j(), j());
      ctx.lineTo(pw + j(), ph * 0.5);
      ctx.lineTo(pw + j(), ph + j());
      ctx.lineTo(pw * 0.5, ph + j());
      ctx.lineTo(j(), ph + j());
      ctx.lineTo(j(), ph * 0.5);
      ctx.closePath();

      // Soft blended perimeter feather (simulates compacted hot-mix edge)
      ctx.strokeStyle = `rgba(${lum},${lum + 1},${lum + 3},0.34)`;
      ctx.lineWidth = 5.5;
      ctx.stroke();

      ctx.fillStyle = `rgba(${lum},${lum + 1},${lum + 3},0.58)`;
      ctx.fill();

      // Coarse aggregate grain inside patch
      const flecks = Math.round((pw * ph) / 95);
      for (let f = 0; f < flecks; f++) {
        const fx = 2 + rng() * (pw - 4);
        const fy = 2 + rng() * (ph - 4);
        const bright = rng() > 0.5 ? 255 : 0;
        ctx.fillStyle = `rgba(${bright},${bright},${bright},${(0.06 + rng() * 0.09).toFixed(3)})`;
        ctx.fillRect(fx, fy, 1.5, 1.5);
      }

      // Organic weathered bitumen tack-coat bead (subtle, not harsh sticker edge)
      ctx.strokeStyle = 'rgba(8, 9, 12, 0.42)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();
    };

    drawPatch(0);
    if (px + pw > DETAIL_W) drawPatch(-DETAIL_W);
    if (px < 0) drawPatch(DETAIL_W);
  }

  // 2. Branching tar-sealed cracks
  const crackCount = Math.round(crackFreq * 22);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawCrackPolyline = (pts: Array<{ x: number; y: number }>, width: number, alpha: number) => {
    const drawPass = (ox: number) => {
      // Subtle pale worn outer edge
      ctx.beginPath();
      ctx.moveTo(pts[0].x + ox, pts[0].y);
      for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x + ox, pts[k].y);
      ctx.strokeStyle = `rgba(180, 185, 195, ${(alpha * 0.14).toFixed(3)})`;
      ctx.lineWidth = width + 2.2;
      ctx.stroke();

      // Crisp dark tar core
      ctx.beginPath();
      ctx.moveTo(pts[0].x + ox, pts[0].y);
      for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x + ox, pts[k].y);
      ctx.strokeStyle = `rgba(10, 11, 14, ${alpha.toFixed(3)})`;
      ctx.lineWidth = width;
      ctx.stroke();
    };
    drawPass(0);
    drawPass(DETAIL_W);
    drawPass(-DETAIL_W);
  };

  for (let i = 0; i < crackCount; i++) {
    let x = rng() * DETAIL_W;
    let y = rng() * DETAIL_H;
    let angle = (rng() - 0.5) * Math.PI * 2;
    const steps = 6 + Math.floor(rng() * 14);
    const pts = [{ x, y }];
    for (let s = 0; s < steps; s++) {
      angle += (rng() - 0.5) * 0.95;
      const dist = 10 + rng() * 20;
      x += Math.cos(angle) * dist;
      y += Math.sin(angle) * dist;
      pts.push({ x, y });

      // Occasional secondary fork
      if (rng() > 0.72) {
        let bx = x;
        let by = y;
        let ba = angle + (rng() > 0.5 ? 0.65 : -0.65);
        const bPts = [{ x: bx, y: by }];
        const bSteps = 3 + Math.floor(rng() * 5);
        for (let bs = 0; bs < bSteps; bs++) {
          ba += (rng() - 0.5) * 0.8;
          bx += Math.cos(ba) * (7 + rng() * 13);
          by += Math.sin(ba) * (7 + rng() * 13);
          bPts.push({ x: bx, y: by });
        }
        drawCrackPolyline(bPts, 1.0 + rng() * 0.9, 0.42 + rng() * 0.3);
      }
    }
    drawCrackPolyline(pts, 1.4 + rng() * 1.4, 0.52 + rng() * 0.32);
  }

  return canvas;
}

function buildVergeTile(theme: VergeTheme): { canvas: HTMLCanvasElement; baseColor: string } {
  const canvas = makeCanvas(VERGE_W, VERGE_H);
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const rng = mulberry32(
    theme === 'asphalt_shoulder' ? 501 : theme === 'grass_gravel' ? 602 : theme === 'mountain' ? 703 : 804
  );

  let baseColor = '#1c2026';

  if (theme === 'asphalt_shoulder') {
    baseColor = '#212429';
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, VERGE_W, VERGE_H);
    // Concrete shoulder texture with fine aggregate
    for (let i = 0; i < 6500; i++) {
      const x = rng() * VERGE_W;
      const y = rng() * VERGE_H;
      const s = 1 + rng() * 2;
      const lum = Math.round(28 + rng() * 28);
      ctx.fillStyle = `rgba(${lum},${lum + 2},${lum + 5},${(0.18 + rng() * 0.25).toFixed(3)})`;
      ctx.fillRect(x, y, s, s);
    }
    // Subtle embankment parallel seams
    ctx.fillStyle = 'rgba(12, 14, 17, 0.45)';
    for (let x = 0; x < VERGE_W; x += 128) {
      ctx.fillRect(x, 0, 2, VERGE_H);
    }
  } else if (theme === 'grass_gravel') {
    baseColor = '#2c3127';
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, VERGE_W, VERGE_H);
    // Desaturated dry olive grass & soil mottling
    for (let i = 0; i < 900; i++) {
      const x = rng() * VERGE_W;
      const y = rng() * VERGE_H;
      const r = 6 + rng() * 18;
      const g = Math.round(44 + rng() * 26);
      const rc = Math.round(g * 0.88 + rng() * 10);
      const b = Math.round(g * 0.62);
      ctx.fillStyle = `rgba(${rc},${g},${b},0.16)`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Fine grass blades / gravel flecks
    for (let i = 0; i < 5500; i++) {
      const x = rng() * VERGE_W;
      const y = rng() * VERGE_H;
      const isStone = rng() > 0.72;
      if (isStone) {
        const l = Math.round(80 + rng() * 55);
        ctx.fillStyle = `rgba(${l},${l - 4},${l - 9},0.45)`;
        ctx.fillRect(x, y, 2, 2);
      } else {
        const g = Math.round(52 + rng() * 44);
        ctx.fillStyle = `rgba(${Math.round(g * 0.82)},${g},${Math.round(g * 0.52)},0.38)`;
        ctx.fillRect(x, y, 1 + rng() * 3, 1.2);
      }
    }
  } else if (theme === 'mountain') {
    baseColor = '#1c1f1a';
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, VERGE_W, VERGE_H);
    // Damp dark soil, slate rocks, mossy undertones
    for (let i = 0; i < 700; i++) {
      const x = rng() * VERGE_W;
      const y = rng() * VERGE_H;
      const r = 8 + rng() * 22;
      const l = Math.round(22 + rng() * 24);
      ctx.fillStyle = `rgba(${l},${l + 4},${l - 2},0.22)`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 4200; i++) {
      const x = rng() * VERGE_W;
      const y = rng() * VERGE_H;
      const isLeaf = rng() > 0.94;
      if (isLeaf) {
        const rr = Math.round(92 + rng() * 58);
        const gg = Math.round(54 + rng() * 42);
        const bb = Math.round(22 + rng() * 18);
        ctx.fillStyle = `rgba(${rr},${gg},${bb},0.65)`;
        ctx.fillRect(x, y, 4 + rng() * 4, 2 + rng() * 2.5);
      } else {
        const l = Math.round(28 + rng() * 40);
        ctx.fillStyle = `rgba(${l},${l + 3},${l + 1},0.35)`;
        ctx.fillRect(x, y, 2, 2);
      }
    }
  } else {
    // 'sidewalk' — photoreal precast concrete paving slabs with damp staining, chips & recessed joints
    baseColor = '#43474d';
    ctx.fillStyle = '#2d3036';
    ctx.fillRect(0, 0, VERGE_W, VERGE_H);
    const tileW = 64;
    const tileH = 64;
    for (let ty = 0; ty < VERGE_H; ty += tileH) {
      for (let tx = 0; tx < VERGE_W; tx += tileW) {
        const shade = Math.round(64 + (rng() - 0.5) * 20);
        const warm = Math.round((rng() - 0.5) * 6);
        ctx.fillStyle = `rgb(${shade + warm},${shade + 2},${shade + 4 - Math.round(warm * 0.5)})`;
        ctx.fillRect(tx + 2, ty + 2, tileW - 4, tileH - 4);

        // Occasional damp absorption darkening blotch on slab edge
        if (rng() > 0.52) {
          const dGrad = ctx.createRadialGradient(
            tx + rng() * tileW,
            ty + rng() * tileH,
            2,
            tx + tileW * 0.5,
            ty + tileH * 0.5,
            tileW * 0.72
          );
          dGrad.addColorStop(0, 'rgba(18, 22, 28, 0.22)');
          dGrad.addColorStop(1, 'rgba(18, 22, 28, 0)');
          ctx.fillStyle = dGrad;
          ctx.fillRect(tx + 2, ty + 2, tileW - 4, tileH - 4);
        }

        // Crisp bevel highlight (top/left) & recessed shadow (bottom/right)
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(tx + 2, ty + 2, tileW - 4, 1.5);
        ctx.fillRect(tx + 2, ty + 2, 1.5, tileH - 4);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(tx + 2, ty + tileH - 3.5, tileW - 4, 1.5);
        ctx.fillRect(tx + tileW - 3.5, ty + 2, 1.5, tileH - 4);

        // Occasional hairline corner spall / chip
        if (rng() > 0.74) {
          const cx = rng() > 0.5 ? tx + 2 : tx + tileW - 7;
          const cy = rng() > 0.5 ? ty + 2 : ty + tileH - 7;
          ctx.fillStyle = 'rgba(24, 26, 30, 0.55)';
          ctx.fillRect(cx, cy, 4 + rng() * 3, 2 + rng() * 3);
        }
      }
    }
    // Fine concrete mineral grain & aggregate pores
    for (let i = 0; i < 6200; i++) {
      const x = rng() * VERGE_W;
      const y = rng() * VERGE_H;
      const l = rng() > 0.5 ? 235 : 14;
      ctx.fillStyle = `rgba(${l},${l},${l},${(0.04 + rng() * 0.08).toFixed(3)})`;
      ctx.fillRect(x, y, 1.4, 1.4);
    }
    // Deep weathered mortar joint grooves
    ctx.strokeStyle = 'rgba(14, 16, 20, 0.68)';
    ctx.lineWidth = 2.2;
    for (let x = 0; x <= VERGE_W; x += tileW) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, VERGE_H);
      ctx.stroke();
    }
    for (let y = 0; y <= VERGE_H; y += tileH) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(VERGE_W, y);
      ctx.stroke();
    }
  }

  return { canvas, baseColor };
}

function buildDebrisTile(theme: VergeTheme): HTMLCanvasElement {
  const canvas = makeCanvas(DEBRIS_W, DEBRIS_H);
  const ctx = canvas.getContext('2d')!;
  const rng = mulberry32(theme === 'mountain' ? 9921 : 4412);

  // Subtle fine grit / sand particles across strip
  const gritCount = 1400;
  for (let i = 0; i < gritCount; i++) {
    const x = rng() * DEBRIS_W;
    // Concentrate heavily toward y=0 (curb gutter edge)
    const yNorm = Math.pow(rng(), 2.2);
    const y = yNorm * DEBRIS_H;
    const size = 1 + rng() * 1.9;
    const tone = Math.round(135 + rng() * 65);
    ctx.fillStyle = `rgba(${tone},${tone - 8},${tone - 20},${(0.14 + rng() * 0.28).toFixed(3)})`;
    ctx.fillRect(x, y, size, size);
  }

  // Dry leaves / organic bits (denser on mountain / bypass)
  const leafCount = theme === 'mountain' ? 110 : theme === 'grass_gravel' ? 58 : 30;
  for (let i = 0; i < leafCount; i++) {
    const x = rng() * DEBRIS_W;
    const y = Math.pow(rng(), 2.6) * (DEBRIS_H * 0.72) + 4;
    const ang = rng() * Math.PI * 2;
    const len = 6 + rng() * 9;
    const wid = 2.8 + rng() * 3.8;
    const palette =
      theme === 'mountain'
        ? [
            [138, 74, 30],
            [116, 62, 24],
            [158, 98, 36],
            [92, 68, 32],
          ]
        : [
            [134, 96, 48],
            [108, 82, 42],
            [148, 114, 62],
          ];
    const [r, g, b] = palette[Math.floor(rng() * palette.length)];

    const drawLeaf = (ox: number) => {
      ctx.save();
      ctx.translate(x + ox, y);
      ctx.rotate(ang);
      ctx.fillStyle = `rgba(${r},${g},${b},${(0.62 + rng() * 0.3).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, len * 0.5, wid * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(${Math.round(r * 0.55)},${Math.round(g * 0.55)},${Math.round(b * 0.55)},0.55)`;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(-len * 0.45, 0);
      ctx.lineTo(len * 0.45, 0);
      ctx.stroke();
      ctx.restore();
    };
    drawLeaf(0);
    if (x > DEBRIS_W - 14) drawLeaf(-DEBRIS_W);
    if (x < 14) drawLeaf(DEBRIS_W);
  }

  return canvas;
}

function buildWearMask(wear: number): HTMLCanvasElement {
  const canvas = makeCanvas(WEAR_W, WEAR_H);
  const ctx = canvas.getContext('2d')!;
  if (wear <= 0.01) return canvas;

  const img = ctx.createImageData(WEAR_W, WEAR_H);
  const data = img.data;
  const rng = mulberry32(31415);
  const nMacro = createPeriodicNoise(8, 611);
  const nMid = createPeriodicNoise(22, 722);
  const nFine = createPeriodicNoise(64, 833);
  const nStreakLong = createPeriodicNoise(6, 944);
  const nStreakTight = createPeriodicNoise(10, 1055);

  // Realistic anisotropic tire-scrubbed abrasion curve:
  // Combines longitudinal tire wear lanes, rough flaking aggregate chips, feathered borders & pinholes.
  const w = Math.max(0, Math.min(1, wear));
  const wCurved = Math.pow(w, 0.88);
  const cutoff = 1.0 - wCurved * 0.86;
  const edgeSoft = 0.06 + w * 0.14;
  const baseFloorErase = Math.pow(w, 2.2) * 0.72;

  for (let y = 0; y < WEAR_H; y++) {
    const v = y / WEAR_H;
    // Tire passage bias bands (two recurring longitudinal scrub lanes per tile height)
    const wheelBand =
      0.5 +
      0.5 * Math.cos((v * 2.0 - 0.5) * Math.PI * 2);
    const wheelBias = Math.pow(wheelBand, 1.55) * 0.24 * (0.4 + 0.6 * w);

    for (let x = 0; x < WEAR_W; x++) {
      const u = x / WEAR_W;
      const macro = nMacro(u, v);
      const mid = nMid(u, v);
      const fine = nFine(u, v);
      // Strongly stretched along X for directional scraping marks from rolling rubber tires
      const streakL = nStreakLong(u * 0.35, v * 5.2);
      const streakT = nStreakTight(u * 0.55, v * 11.5);
      const grain = rng();

      // Combined abrasion field favoring longitudinal scrapes & coarse flaking
      const noiseVal =
        streakL * 0.28 +
        streakT * 0.16 +
        macro * 0.22 +
        mid * 0.16 +
        fine * 0.10 +
        grain * 0.08 +
        wheelBias;

      // Soft feathered edge around cutoff for believable faded thermoplastic paint
      let erase = (noiseVal - (cutoff - edgeSoft)) / (edgeSoft * 2);
      erase = Math.max(0, Math.min(1, erase));
      erase = erase * erase * (3 - 2 * erase);

      // Sharp exposed asphalt stone tips poking through worn paint film
      if (grain > 0.975 - w * 0.42 && mid > 0.28) {
        erase = Math.max(erase, 0.74 + w * 0.26);
      }

      // Feathered thinning streaks along tire scraping paths
      if (streakT > 0.68 && wheelBand > 0.42) {
        erase = Math.max(erase, (streakT - 0.55) * (0.9 + w * 1.1));
      }

      const finalErase = Math.min(1, Math.max(erase, baseFloorErase));
      const alpha = Math.round(finalErase * (0.96 * (0.36 + 0.64 * wCurved)) * 255);
      const idx = (y * WEAR_W + x) * 4;
      data[idx] = 0;
      data[idx + 1] = 0;
      data[idx + 2] = 0;
      data[idx + 3] = Math.min(248, alpha);
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function buildPuddleTiles(
  amount: number,
  spread: number,
  reflection: number,
  tone: PuddleTone
): { darkCanvas: HTMLCanvasElement; reflectCanvas: HTMLCanvasElement } {
  const darkCanvas = makeCanvas(PUDDLE_GEN_W, PUDDLE_GEN_H);
  const reflectCanvas = makeCanvas(PUDDLE_GEN_W, PUDDLE_GEN_H);
  if (amount <= 0.01) return { darkCanvas, reflectCanvas };

  const darkCtx = darkCanvas.getContext('2d')!;
  const refCtx = reflectCanvas.getContext('2d')!;
  const darkImg = darkCtx.createImageData(PUDDLE_GEN_W, PUDDLE_GEN_H);
  const refImg = refCtx.createImageData(PUDDLE_GEN_W, PUDDLE_GEN_H);
  const dData = darkImg.data;
  const rData = refImg.data;

  // Periodic multi-octave fBM for organic puddle silhouettes (zero hard seams)
  const n1 = createPeriodicNoise(4, 1201);
  const n2 = createPeriodicNoise(9, 2302);
  const n3 = createPeriodicNoise(19, 3403);
  const nRef = createPeriodicNoise(6, 4504);
  const nCloud = createPeriodicNoise(12, 5605);

  // Threshold drops as puddleAmount grows -> more & larger connected puddles
  const threshold = 0.78 - amount * 0.44 - spread * 0.08;
  const softness = 0.035 + spread * 0.14;
  const rimWidth = 0.045 + spread * 0.06;

  // Tone palettes (ambient sky/cloud/streetlight reflections)
  let baseR = 138;
  let baseG = 146;
  let baseB = 158;
  let hiR = 212;
  let hiG = 220;
  let hiB = 232;
  if (tone === 'sky') {
    baseR = 92;
    baseG = 128;
    baseB = 166;
    hiR = 176;
    hiG = 210;
    hiB = 242;
  } else if (tone === 'streetlight') {
    baseR = 72;
    baseG = 82;
    baseB = 102;
    hiR = 234;
    hiG = 178;
    hiB = 96;
  }

  for (let y = 0; y < PUDDLE_GEN_H; y++) {
    const v = y / PUDDLE_GEN_H;
    // Slight stretch along X so puddles settle naturally in road wheel ruts
    for (let x = 0; x < PUDDLE_GEN_W; x++) {
      const u = x / PUDDLE_GEN_W;
      const fbm = n1(u, v) * 0.56 + n2(u, v) * 0.30 + n3(u, v) * 0.14;
      const dist = fbm - threshold;
      const idx = (y * PUDDLE_GEN_W + x) * 4;

      if (dist <= -rimWidth) continue;

      // Smooth interior puddle mask (0 outside, 1 deep inside)
      let inner = dist / softness;
      inner = Math.max(0, Math.min(1, inner));
      inner = inner * inner * (3 - 2 * inner);

      // Subtle capillary dampened dark collar immediately outside the puddle edge
      let rim = 0;
      if (dist < softness * 0.65) {
        const rd = 1 - Math.abs(dist + rimWidth * 0.2) / (rimWidth + softness * 0.65);
        rim = Math.max(0, Math.min(1, rd)) * 0.42;
      }

      // Darken & flatten coarse dry asphalt grain beneath the water surface
      const darkAlpha = Math.min(0.76, inner * (0.48 + amount * 0.24) + rim * 0.55);
      dData[idx] = 8;
      dData[idx + 1] = 10;
      dData[idx + 2] = 14;
      dData[idx + 3] = Math.round(darkAlpha * 255);

      if (inner > 0.01 && reflection > 0.01) {
        // Blurred ambient sky / cloud / streetlight reflection pattern
        const rLow = nRef(u * 1.0, v * 1.5);
        const rHi = nCloud(u * 1.5, v * 0.8);
        let sheen = rLow * 0.62 + rHi * 0.38;
        // Soft diffused directional reflection band across puddles
        const band = 0.5 + 0.5 * Math.sin((u * 2 + v * 0.8) * Math.PI * 2);
        const mix =
          tone === 'streetlight'
            ? Math.pow(Math.max(0, sheen * 0.7 + band * 0.3), 1.65)
            : Math.pow(Math.max(0, sheen * 0.75 + band * 0.25), 1.25);

        const cr = Math.round(baseR + (hiR - baseR) * mix);
        const cg = Math.round(baseG + (hiG - baseG) * mix);
        const cb = Math.round(baseB + (hiB - baseB) * mix);

        // Edge meniscus catches slightly brighter grazing highlight
        const edgeGlow = inner * (1 - inner) * 0.55;
        const refAlpha = Math.min(
          0.78,
          (inner * (0.18 + mix * 0.52) + edgeGlow * 0.4) * reflection * (0.55 + amount * 0.45)
        );

        rData[idx] = cr;
        rData[idx + 1] = cg;
        rData[idx + 2] = cb;
        rData[idx + 3] = Math.round(refAlpha * 255);
      }
    }
  }

  darkCtx.putImageData(darkImg, 0, 0);
  refCtx.putImageData(refImg, 0, 0);
  return { darkCanvas, reflectCanvas };
}

function buildSnowTile(): HTMLCanvasElement {
  const canvas = makeCanvas(SNOW_SIZE, SNOW_SIZE);
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const img = ctx.createImageData(SNOW_SIZE, SNOW_SIZE);
  const data = img.data;
  const rng = mulberry32(55213);
  const nMacro = createPeriodicNoise(6, 711);
  const nMid = createPeriodicNoise(16, 822);
  const nFine = createPeriodicNoise(44, 933);

  for (let y = 0; y < SNOW_SIZE; y++) {
    const v = y / SNOW_SIZE;
    for (let x = 0; x < SNOW_SIZE; x++) {
      const u = x / SNOW_SIZE;
      // Soft wind-blown snowdrift contours with crisp crystalline sparkle
      const drift = nMacro(u, v) * 0.56 + nMid(u, v) * 0.30 + nFine(u, v) * 0.14;
      const shade = 224 + drift * 28 + (rng() - 0.5) * 8;
      const sparkle = rng() > 0.986 ? 18 : 0;
      const idx = (y * SNOW_SIZE + x) * 4;
      // Cool winter powder shadow tint in troughs -> pure crisp white on crests
      const cool = (1 - drift) * 9;
      data[idx] = Math.max(210, Math.min(255, Math.round(shade - cool + sparkle)));
      data[idx + 1] = Math.max(216, Math.min(255, Math.round(shade - cool * 0.45 + sparkle)));
      data[idx + 2] = Math.max(228, Math.min(255, Math.round(shade + cool * 0.35 + sparkle)));
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export class RoadRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private markingsCanvas: HTMLCanvasElement;
  private markingsCtx: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private scrollPos = 0;
  private streakTime = 0;
  private weatherTime = 0;
  private cache: CachedTextures;
  private streaks: StreakParticle[];
  private ripples: RainRipple[];
  private rainStreaks: RainStreak[];
  private snowFlakes: SnowFlake[];
  private weatherRng: () => number;
  private lastSunHex = '';
  private lastSunRgb: RgbColor = { r: 255, g: 248, b: 235 };
  private currentSpeed = 0;
  private activeLightPhase: 'green' | 'yellow' | 'red' = 'green';
  private pedSignalState: 'green' | 'blink' | 'red' = 'red';
  private crosswalkPeds: CrosswalkPedestrian[] = [];
  private pedNextId = 1;

  private getSignalStates(cfg: RoadConfig): {
    vehicle: 'green' | 'yellow' | 'red';
    ped: 'green' | 'blink' | 'red';
  } {
    if (!cfg.showTrafficLights) {
      return { vehicle: 'green', ped: 'green' };
    }
    if (cfg.trafficLightPhase !== 'auto') {
      return {
        vehicle: cfg.trafficLightPhase,
        ped: cfg.trafficLightPhase === 'red' ? 'green' : 'red',
      };
    }
    // 15s realistic cycle:
    //   0.0..6.5s  vehicle green  / ped red
    //   6.5..8.5s  vehicle yellow / ped red
    //   8.5..12.5s vehicle red    / ped green
    //  12.5..15.0s vehicle red    / ped blinking green
    const cycle = this.weatherTime % 15;
    if (cycle < 6.5) return { vehicle: 'green', ped: 'red' };
    if (cycle < 8.5) return { vehicle: 'yellow', ped: 'red' };
    if (cycle < 12.5) return { vehicle: 'red', ped: 'green' };
    return { vehicle: 'red', ped: 'blink' };
  }

  /**
   * Draws tall narrow Japanese thermoplastic road-paint numerals (路面標示風ステンシル体)
   * matching reference proportions (e.g. orange "40"): softly rounded outer bends/caps
   * paired with razor-sharp inner counters, "4" crossbar waist notches & crisp cutouts.
   * Uses compound even-odd fills so markingWear alpha erosion masks apply cleanly.
   */
  private drawJapaneseRoadNumber(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    digitH: number,
    color: string,
    facingAngleRad: number
  ): void {
    // Tall slender Japanese road-marking proportions matching reference "40"
    const digitW = digitH * 0.34;
    const gap = digitH * 0.11;
    const totalW = text.length * digitW + (text.length - 1) * gap;
    const sw = Math.max(3.6, digitW * 0.25); // vertical bar thickness
    const sh = Math.max(4.8, digitH * 0.074); // horizontal bar thickness

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(facingAngleRad);
    ctx.fillStyle = color;

    const top = -digitH * 0.5;
    const bot = digitH * 0.5;

    const drawDigit = (ch: string, ox: number) => {
      const l = ox;
      const r = ox + digitW;
      const cx = (l + r) * 0.5;
      const ro = Math.min(digitW * 0.49, digitH * 0.165); // smooth outer cap height
      const ri = Math.max(1.2, Math.min((r - l - sw * 2) * 0.35, sh * 0.55)); // crisp tight inner bend

      ctx.beginPath();
      if (ch === '0') {
        // Outer smooth elongated capsule/stadium (matching reference "0")
        ctx.moveTo(l, top + ro);
        ctx.bezierCurveTo(l, top - digitH * 0.008, r, top - digitH * 0.008, r, top + ro);
        ctx.lineTo(r, bot - ro);
        ctx.bezierCurveTo(r, bot + digitH * 0.008, l, bot + digitH * 0.008, l, bot - ro);
        ctx.closePath();

        // Crisp narrow inner counter (straight parallel walls, sharp tight top/bottom turns)
        const il = l + sw;
        const ir = r - sw;
        const it = top + sh;
        const ib = bot - sh;
        ctx.moveTo(il, it + ri);
        ctx.lineTo(il + ri * 0.45, it);
        ctx.lineTo(ir - ri * 0.45, it);
        ctx.lineTo(ir, it + ri);
        ctx.lineTo(ir, ib - ri);
        ctx.lineTo(ir - ri * 0.45, ib);
        ctx.lineTo(il + ri * 0.45, ib);
        ctx.lineTo(il, ib - ri);
        ctx.closePath();
        ctx.fill('evenodd');
      } else if (ch === '4') {
        // Reference orange "4": softly rounded outer apex & nose, protruding right bar,
        // razor-sharp waist notches beneath crossbar, and sharp triangular inner cutout
        const stemR = ox + digitW * 0.78;
        const stemL = stemR - sw * 1.06;
        const barT = digitH * 0.10;
        const barB = barT + sh * 1.16;
        const barR = ox + digitW * 1.02;
        const apexL = stemL - sw * 0.14;
        const noseR = Math.min(sw * 0.55, sh * 0.42);

        // Outer silhouette
        ctx.moveTo(stemR, bot);
        ctx.lineTo(stemL, bot);
        // Razor-sharp inner notch under left side of crossbar
        ctx.lineTo(stemL, barB);
        ctx.lineTo(l + noseR, barB);
        // Softly rounded left outer nose of horizontal bar
        ctx.quadraticCurveTo(l, barB, l, barB - noseR);
        ctx.lineTo(l, barT + noseR * 0.6);
        ctx.quadraticCurveTo(l, barT, l + noseR * 0.5, barT - sh * 0.18);
        // Slanted diagonal rising cleanly to rounded outer apex peak
        ctx.lineTo(apexL, top + sh * 0.36);
        ctx.quadraticCurveTo(apexL + sw * 0.25, top, (apexL + stemR) * 0.52, top);
        ctx.quadraticCurveTo(stemR, top, stemR, top + sh * 0.45);
        // Right vertical stem down to sharp inner corner above crossbar
        ctx.lineTo(stemR, barT);
        ctx.lineTo(barR - noseR * 0.4, barT);
        ctx.quadraticCurveTo(barR, barT, barR, barT + noseR * 0.5);
        ctx.lineTo(barR, barB - noseR * 0.5);
        ctx.quadraticCurveTo(barR, barB, barR - noseR * 0.4, barB);
        // Razor-sharp inner notch under right side of crossbar
        ctx.lineTo(stemR, barB);
        ctx.closePath();

        // Razor-sharp triangular inner counter (pure straight lines & acute vertices!)
        const triTopY = top + sh * 3.15;
        const triBotL = l + sw * 1.24;
        if (triBotL < stemL - 1 && triTopY < barT - 1) {
          ctx.moveTo(stemL, triTopY);
          ctx.lineTo(triBotL, barT);
          ctx.lineTo(stemL, barT);
          ctx.closePath();
        }
        ctx.fill('evenodd');
      } else if (ch === '3') {
        // Rounded outer arches & right bends, razor-sharp inner waist notch & left openings
        const midY = -digitH * 0.01;
        const midT = midY - sh * 0.48;
        const midB = midY + sh * 0.48;
        const midL = cx - digitW * 0.18;
        const rCorner = Math.min(ro * 0.62, digitW * 0.34);

        ctx.moveTo(l + sw * 0.08, top + ro * 0.58);
        ctx.bezierCurveTo(l + sw * 0.06, top - digitH * 0.008, r, top - digitH * 0.008, r, top + ro);
        ctx.lineTo(r, midY - rCorner * 0.55);
        // Smooth outer waist dip on right edge
        ctx.quadraticCurveTo(r, midY, r - sw * 0.36, midY);
        ctx.quadraticCurveTo(r, midY, r, midY + rCorner * 0.55);
        ctx.lineTo(r, bot - ro);
        ctx.bezierCurveTo(r, bot + digitH * 0.008, l + sw * 0.04, bot + digitH * 0.008, l + sw * 0.06, bot - ro * 0.58);
        // Sharp bottom-left tip returning into sharp inner bottom counter
        ctx.lineTo(l + sw, bot - ro * 0.58);
        ctx.lineTo(l + sw, bot - sh - ri * 0.2);
        ctx.lineTo(r - sw, bot - sh - ri * 0.2);
        ctx.lineTo(r - sw, midB);
        ctx.lineTo(midL, midB);
        // Crisp vertical end on middle tongue
        ctx.lineTo(midL, midT);
        ctx.lineTo(r - sw, midT);
        ctx.lineTo(r - sw, top + sh + ri * 0.2);
        ctx.lineTo(l + sw, top + sh + ri * 0.2);
        ctx.lineTo(l + sw, top + ro * 0.58);
        ctx.closePath();
        ctx.fill();
      } else if (ch === '5') {
        // Sharp top-right bar, sharp upper-left inner corner & lower jaw; rounded outer belly
        const midY = -digitH * 0.05;
        const midT = midY - sh * 0.5;
        const midB = midY + sh * 0.5;
        const rCorner = Math.min(ro * 0.85, digitW * 0.42);

        ctx.moveTo(r, top);
        ctx.lineTo(r, top + sh);
        ctx.lineTo(l + sw, top + sh);
        // Sharp inner corner down left vertical spine
        ctx.lineTo(l + sw, midT);
        ctx.lineTo(r - rCorner * 0.72, midT);
        ctx.bezierCurveTo(r, midT, r, midT + rCorner * 0.55, r, midT + rCorner * 1.1);
        ctx.lineTo(r, bot - ro);
        ctx.bezierCurveTo(r, bot + digitH * 0.008, l + sw * 0.04, bot + digitH * 0.008, l + sw * 0.04, bot - ro * 0.58);
        // Sharp lower-left open end
        ctx.lineTo(l + sw, bot - ro * 0.58);
        ctx.lineTo(l + sw, bot - sh - ri * 0.2);
        ctx.lineTo(r - sw, bot - sh - ri * 0.2);
        ctx.lineTo(r - sw, midB);
        ctx.lineTo(l + sw * 0.25, midB);
        ctx.quadraticCurveTo(l, midB, l, midB - sh * 0.45);
        ctx.lineTo(l, top + sh * 0.45);
        ctx.quadraticCurveTo(l, top, l + sw * 0.35, top);
        ctx.closePath();
        ctx.fill();
      } else if (ch === '6') {
        // Smooth outer top/left/bottom arches, crisp upper-right opening, sharp inner lower counter
        const midT = -digitH * 0.07;
        const il = l + sw;
        const ir = r - sw;
        const it = midT + sh;
        const ib = bot - sh;

        ctx.moveTo(r - sw * 0.08, top + ro * 0.62);
        ctx.bezierCurveTo(r - sw * 0.08, top - digitH * 0.008, l, top - digitH * 0.008, l, top + ro);
        ctx.lineTo(l, bot - ro);
        ctx.bezierCurveTo(l, bot + digitH * 0.008, r, bot + digitH * 0.008, r, bot - ro);
        ctx.lineTo(r, midT + ro * 0.8);
        ctx.bezierCurveTo(r, midT - digitH * 0.008, il, midT - digitH * 0.008, il, midT + sh * 0.72);
        ctx.lineTo(il, top + sh + ri * 0.15);
        ctx.lineTo(ir, top + sh + ri * 0.15);
        ctx.lineTo(ir, top + ro * 0.62);
        ctx.closePath();

        // Crisp narrow lower counter
        ctx.moveTo(il, it + ri);
        ctx.lineTo(il + ri * 0.4, it);
        ctx.lineTo(ir - ri * 0.4, it);
        ctx.lineTo(ir, it + ri);
        ctx.lineTo(ir, ib - ri);
        ctx.lineTo(ir - ri * 0.4, ib);
        ctx.lineTo(il + ri * 0.4, ib);
        ctx.lineTo(il, ib - ri);
        ctx.closePath();
        ctx.fill('evenodd');
      }
    };

    for (let i = 0; i < text.length; i++) {
      drawDigit(text[i], -totalW * 0.5 + i * (digitW + gap));
    }
    ctx.restore();
  }

  /**
   * Draws stacked vertical Japanese thermoplastic pavement text (e.g. バス優先 / 徐行)
   * aligned along the lane travel direction so it inherits markingWear erosion masks.
   */
  private drawVerticalRoadText(
    ctx: CanvasRenderingContext2D,
    chars: string[],
    x: number,
    y: number,
    glyphH: number,
    color: string,
    facingAngleRad: number
  ): void {
    const pitchY = glyphH * 1.18;
    const totalH = (chars.length - 1) * pitchY;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(facingAngleRad);
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Slightly elongated upright gothic font crisp on iPadOS & desktop browsers
    ctx.scale(0.84, 1.38);
    ctx.font = `700 ${Math.round(glyphH)}px "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", "Yu Gothic", sans-serif`;

    for (let i = 0; i < chars.length; i++) {
      // Because of scale(0.84, 1.38), compensate Y spacing back in local units
      const gy = (-totalH * 0.5 + i * pitchY) / 1.38;
      ctx.fillText(chars[i], 0, gy);
    }
    ctx.restore();
  }

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;

    this.markingsCanvas = makeCanvas(1, 1);
    this.markingsCtx = this.markingsCanvas.getContext('2d')!;

    this.cache = {
      asphaltKey: '',
      asphaltCanvas: makeCanvas(ASPHALT_SIZE, ASPHALT_SIZE),
      asphaltBaseLum: 46,
      detailKey: '',
      detailCanvas: makeCanvas(DETAIL_W, DETAIL_H),
      vergeKey: '',
      vergeCanvas: makeCanvas(VERGE_W, VERGE_H),
      vergeBaseColor: '#212429',
      debrisKey: '',
      debrisCanvas: makeCanvas(DEBRIS_W, DEBRIS_H),
      wearKey: '',
      wearCanvas: makeCanvas(WEAR_W, WEAR_H),
      puddleKey: '',
      puddleDarkCanvas: makeCanvas(PUDDLE_GEN_W, PUDDLE_GEN_H),
      puddleReflectCanvas: makeCanvas(PUDDLE_GEN_W, PUDDLE_GEN_H),
      snowCanvas: buildSnowTile(),
      zincCanvas: (() => {
        const zc = makeCanvas(128, 32);
        const zctx = zc.getContext('2d')!;
        const zrng = mulberry32(6029);
        zctx.clearRect(0, 0, 128, 32);
        // Subtle galvanized zinc-spangle micro-facets for realistic metallic guardrails
        for (let i = 0; i < 260; i++) {
          const sx = zrng() * 128;
          const sy = zrng() * 32;
          const sw = 2 + zrng() * 6;
          const sh = 1.5 + zrng() * 4;
          const bright = zrng() > 0.48 ? 255 : 24;
          zctx.fillStyle = `rgba(${bright},${bright},${bright},${(0.03 + zrng() * 0.06).toFixed(3)})`;
          zctx.fillRect(sx, sy, sw, sh);
        }
        return zc;
      })(),
      curbCanvas: buildCurbStripTile(),
      grateCanvas: buildDrainGrateSprite(),
      treeSpritesKey: '',
      treeSprites: [],
      shrubSpritesKey: '',
      shrubSprites: [],
    };

    const rng = mulberry32(7719);
    this.streaks = Array.from({ length: 42 }, (_, idx) => {
      const isShoulder = idx < 22;
      return {
        xFrac: rng(),
        yOffset: isShoulder ? 18 + rng() * 140 : (rng() - 0.5) * 0.9,
        isShoulder,
        side: idx % 2 === 0 ? -1 : 1,
        len: isShoulder ? 75 + rng() * 130 : 50 + rng() * 95,
        width: isShoulder ? 1.2 + rng() * 1.4 : 0.8 + rng() * 0.8,
        alpha: isShoulder ? 0.14 + rng() * 0.18 : 0.04 + rng() * 0.06,
        speedMul: isShoulder ? 1.15 + rng() * 0.3 : 1.0 + rng() * 0.25,
      };
    });

    this.weatherRng = mulberry32(90421);
    this.ripples = Array.from({ length: RIPPLE_POOL_SIZE }, () => {
      const life = 0.45 + this.weatherRng() * 0.55;
      return {
        worldX: (this.weatherRng() * 2 - 1) * 1400,
        yNorm: (this.weatherRng() * 2 - 1) * 0.96,
        age: this.weatherRng() * life,
        life,
        maxR: 12 + this.weatherRng() * 24,
        splashSeed: this.weatherRng() * 100,
        ringCount: this.weatherRng() > 0.38 ? 2 : 1,
      };
    });

    this.rainStreaks = Array.from({ length: RAIN_STREAK_POOL_SIZE }, () => ({
      x: this.weatherRng() * 2 - 1,
      y: this.weatherRng() * 2 - 1,
      len: 16 + this.weatherRng() * 28,
      width: 0.75 + this.weatherRng() * 0.85,
      speedMul: 0.85 + this.weatherRng() * 0.55,
      alpha: 0.22 + this.weatherRng() * 0.34,
    }));

    this.snowFlakes = Array.from({ length: SNOW_POOL_SIZE }, () => {
      const depth = 0.55 + this.weatherRng() * 0.85;
      return {
        x: this.weatherRng() * 2 - 1,
        y: this.weatherRng() * 2 - 1,
        radius: 1.1 + this.weatherRng() * 2.7,
        depth,
        driftAmp: 0.02 + this.weatherRng() * 0.055,
        driftFreq: 0.8 + this.weatherRng() * 1.4,
        phase: this.weatherRng() * Math.PI * 2,
        alpha: 0.42 + this.weatherRng() * 0.48,
      };
    });

    this.resize();
  }

  public resize(): void {
    // Hard cap DPR at 1.5 for stable 60fps & thermal efficiency on iPad Pro 12.9"
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.width = Math.max(1, Math.floor(window.innerWidth));
    this.height = Math.max(1, Math.floor(window.innerHeight));
    const pw = Math.floor(this.width * this.dpr);
    const ph = Math.floor(this.height * this.dpr);
    this.canvas.width = pw;
    this.canvas.height = ph;
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.markingsCanvas.width = pw;
    this.markingsCanvas.height = ph;
  }

  private ensureTextures(cfg: RoadConfig): void {
    const asphaltKey = `${cfg.asphaltRoughness.toFixed(2)}|${cfg.asphaltMottle.toFixed(2)}|${cfg.asphaltBrightness.toFixed(2)}`;
    if (this.cache.asphaltKey !== asphaltKey) {
      const built = buildAsphaltTile(cfg.asphaltRoughness, cfg.asphaltMottle, cfg.asphaltBrightness);
      this.cache.asphaltCanvas = built.canvas;
      this.cache.asphaltBaseLum = built.baseLum;
      this.cache.asphaltKey = asphaltKey;
      // Force dependent detail & wear layers to match base tone
      this.cache.detailKey = '';
      this.cache.wearKey = '';
    }

    const detailKey = `${cfg.crackFrequency.toFixed(2)}|${cfg.patchFrequency.toFixed(2)}|${this.cache.asphaltBaseLum}`;
    if (this.cache.detailKey !== detailKey) {
      this.cache.detailCanvas = buildDetailTile(cfg.crackFrequency, cfg.patchFrequency, this.cache.asphaltBaseLum);
      this.cache.detailKey = detailKey;
    }

    const vergeKey =
      cfg.vergeTheme === 'sidewalk'
        ? `sidewalk|${cfg.sidewalkPattern}|${cfg.sidewalkTileScale.toFixed(2)}|${cfg.sidewalkJointWidth.toFixed(1)}`
        : cfg.vergeTheme;
    if (this.cache.vergeKey !== vergeKey) {
      const built =
        cfg.vergeTheme === 'sidewalk'
          ? buildSidewalkTile(cfg.sidewalkPattern, cfg.sidewalkTileScale, cfg.sidewalkJointWidth)
          : buildVergeTile(cfg.vergeTheme);
      this.cache.vergeCanvas = built.canvas;
      this.cache.vergeBaseColor = built.baseColor;
      this.cache.vergeKey = vergeKey;
    }

    if (this.cache.debrisKey !== cfg.vergeTheme) {
      this.cache.debrisCanvas = buildDebrisTile(cfg.vergeTheme);
      this.cache.debrisKey = cfg.vergeTheme;
    }

    const wearKey = `${cfg.markingWear.toFixed(2)}`;
    if (this.cache.wearKey !== wearKey) {
      this.cache.wearCanvas = buildWearMask(cfg.markingWear);
      this.cache.wearKey = wearKey;
    }

    const puddleKey = `${cfg.puddleAmount.toFixed(2)}|${cfg.puddleSpread.toFixed(2)}|${cfg.puddleReflection.toFixed(2)}|${cfg.puddleTone}`;
    if (this.cache.puddleKey !== puddleKey) {
      const built = buildPuddleTiles(
        cfg.puddleAmount,
        cfg.puddleSpread,
        cfg.puddleReflection,
        cfg.puddleTone
      );
      this.cache.puddleDarkCanvas = built.darkCanvas;
      this.cache.puddleReflectCanvas = built.reflectCanvas;
      this.cache.puddleKey = puddleKey;
    }

    // Cached botanical sprite variations keyed by user foliage color + sun tint hex
    const sunHex = cfg.sunColor.toLowerCase();
    const sunRgb = this.getSunRgb(cfg.sunColor);
    const treeKey = `${cfg.treeColor.toLowerCase()}|${sunHex}`;
    if (this.cache.treeSpritesKey !== treeKey) {
      this.cache.treeSprites = buildTreeSprites(cfg.treeColor, sunRgb);
      this.cache.treeSpritesKey = treeKey;
    }
    const shrubKey = `${sunHex}|${(cfg.flowerMix ?? 0.6).toFixed(2)}`;
    if (this.cache.shrubSpritesKey !== shrubKey) {
      this.cache.shrubSprites = buildShrubSprites(sunRgb, cfg.flowerMix ?? 0.6);
      this.cache.shrubSpritesKey = shrubKey;
    }
  }

  private getSunRgb(hex: string): RgbColor {
    if (hex !== this.lastSunHex) {
      this.lastSunHex = hex;
      this.lastSunRgb = parseHexRgb(hex);
    }
    return this.lastSunRgb;
  }

  public advance(dt: number, cfg: RoadConfig): void {
    const safeDt = Math.min(Math.max(dt, 0), 0.05);
    if (!cfg.isPlaying) {
      this.currentSpeed = 0;
      return;
    }

    // Advance clock first so traffic light cycles & pedestrians update cleanly even while stopped at red
    this.weatherTime += safeDt;
    if (this.weatherTime > 1e6) this.weatherTime %= 10000;

    const targetSpeed = Math.max(0, cfg.speed);
    const signals = this.getSignalStates(cfg);
    const signalPhase = signals.vehicle;
    const pedSignal = signals.ped;
    this.activeLightPhase = signalPhase;
    this.pedSignalState = pedSignal;

    // Geometry shared by stop-line braking & persistent crosswalk pedestrian state machine
    // Convert camera-space guide position/length into world-space when guideLinkedScale is active
    const linkScale = getGuideLinkScale(cfg);
    const cwInterval = Math.max(500, cfg.crosswalkInterval);
    const cwW = Math.min(cfg.crosswalkWidth, 600);
    const rad = (cfg.angleDeg * Math.PI) / 180;
    const guideLocalXCam =
      (cfg.guideOffsetX - cfg.offsetX) * Math.cos(rad) +
      (cfg.guideOffsetY - cfg.offsetY) * Math.sin(rad);
    const guideLocalX = guideLocalXCam / linkScale;
    const guideHalfL =
      (cfg.guideLength * Math.max(0.5, Math.min(5.0, cfg.guideScale ?? 1)) * 0.5) / linkScale;
    const guideFrontX = guideLocalX - guideHalfL;
    const STOP_CLEARANCE = 18;
    const targetStopX = guideFrontX - STOP_CLEARANCE;
    const stopBaseOffset = cwW * 0.5 + 58;
    const upcomingK = Math.floor((targetStopX - (this.scrollPos + stopBaseOffset) + 1.5) / cwInterval);
    const upcomingStopNear = upcomingK * cwInterval + this.scrollPos + stopBaseOffset;
    const distToStop = Math.max(0, targetStopX - upcomingStopNear);
    const screenDistToStop = distToStop * linkScale;

    // Update persistent crosswalk pedestrian state machine: 'waiting' -> 'crossing' -> 'done'
    // Crossing pedestrians NEVER disappear mid-walk even if traffic lights flip!
    const pedEnabled = cfg.showCrosswalk && cfg.showPedestrians && (cfg.pedestrianDensity ?? 0) > 0.01;
    let hasActiveCrossingPed = false;
    if (!pedEnabled) {
      if (this.crosswalkPeds.length > 0) this.crosswalkPeds = [];
    } else {
      const density = Math.max(0, Math.min(1, cfg.pedestrianDensity ?? 0));
      const targetPerCw = Math.max(1, Math.round(1 + density * 3.5));
      const roadHalfW = cfg.roadWidth * 0.5;
      const curbWaitY = roadHalfW + 30;
      const crossSpan = Math.max(180, curbWaitY * 2);
      const baseWalkSpeed = Math.max(30, (cfg.pedestrianSpeed ?? 48) * 0.96);

      // Keep crosswalks around upcomingK populated with waiting walkers (never prune crossing walkers early)
      const minCw = upcomingK - 2;
      const maxCw = upcomingK + 2;
      this.crosswalkPeds = this.crosswalkPeds.filter(
        (p) => p.state === 'crossing' || (p.cwIndex >= minCw && p.cwIndex <= maxCw)
      );

      for (let ci = minCw; ci <= maxCw; ci++) {
        const existing = this.crosswalkPeds.filter((p) => p.cwIndex === ci);
        const waitingCount = existing.filter((p) => p.state === 'waiting').length;
        const activeCount = existing.filter((p) => p.state !== 'done').length;
        if (activeCount < targetPerCw && waitingCount < targetPerCw && pedSignal !== 'green') {
          for (let add = activeCount; add < targetPerCw; add++) {
            const seed = slotHash(ci * 97 + add * 31 + this.pedNextId, 7717);
            const fromSide: -1 | 1 = (add + Math.abs(ci)) % 2 === 0 ? -1 : 1;
            this.crosswalkPeds.push({
              id: this.pedNextId++,
              cwIndex: ci,
              fromSide,
              lateralOff: (seed - 0.5) * 0.68,
              progress: 0,
              speed: baseWalkSpeed * (0.88 + seed * 0.3),
              seed,
              state: 'waiting',
              waitRank: Math.floor(add / 2),
              exitTimer: 0,
              stridePhase: seed * Math.PI * 2,
            });
          }
        }
      }

      // First-time boot / instant start when lights are already pedestrian green: seed waiting walkers immediately
      if (this.crosswalkPeds.length === 0) {
        for (let ci = minCw; ci <= maxCw; ci++) {
          for (let add = 0; add < targetPerCw; add++) {
            const seed = slotHash(ci * 73 + add * 19, 7717);
            const fromSide: -1 | 1 = add % 2 === 0 ? -1 : 1;
            this.crosswalkPeds.push({
              id: this.pedNextId++,
              cwIndex: ci,
              fromSide,
              lateralOff: (seed - 0.5) * 0.68,
              progress: 0,
              speed: baseWalkSpeed * (0.88 + seed * 0.3),
              seed,
              state: 'waiting',
              waitRank: Math.floor(add / 2),
              exitTimer: 0,
              stridePhase: seed * Math.PI * 2,
            });
          }
        }
      }

      for (const p of this.crosswalkPeds) {
        if (p.state === 'waiting') {
          // Begin crossing ONLY when pedestrian signal is solid green (not blinking/red)
          if (pedSignal === 'green') {
            p.state = 'crossing';
            p.progress = 0.005;
          }
        } else if (p.state === 'crossing') {
          // Continue monotonically until reaching the opposite curb even if signal changes mid-walk!
          const curSpeed = Math.max(26, baseWalkSpeed * (0.9 + (p.seed - 0.5) * 0.25));
          p.speed = curSpeed;
          p.progress += (curSpeed * safeDt) / crossSpan;
          p.stridePhase += (curSpeed * 0.16 + 1.4) * safeDt;
          if (p.progress >= 1.0) {
            p.progress = 1.0;
            p.state = 'done';
            p.exitTimer = 1.5;
          } else {
            // Check if this crossing walker blocks the vehicle at the upcoming crosswalk (or overlapping road right now)
            const pedCwCenterX = p.cwIndex * cwInterval + this.scrollPos;
            const inUpcomingZone =
              p.cwIndex === upcomingK ||
              (pedCwCenterX + cwW * 0.5 >= guideFrontX - 18 && pedCwCenterX - cwW * 0.5 <= guideLocalX + guideHalfL + 24);
            if (inUpcomingZone) {
              hasActiveCrossingPed = true;
            }
          }
        } else {
          // 'done': brief walk-off onto opposite sidewalk, then recycle to waiting for next cycle
          p.exitTimer -= safeDt;
          p.stridePhase += (p.speed * 0.14 + 1.2) * safeDt;
          if (p.exitTimer <= 0 && pedSignal !== 'green') {
            const newSeed = slotHash(p.id * 53 + Math.round(this.weatherTime * 10), 8231);
            p.fromSide = p.fromSide === -1 ? 1 : -1;
            p.lateralOff = (newSeed - 0.5) * 0.68;
            p.seed = newSeed;
            p.progress = 0;
            p.state = 'waiting';
            p.exitTimer = 0;
          }
        }
      }
    }

    const signalControlled = cfg.showCrosswalk && cfg.showTrafficLights;
    let stepDist = 0;

    if (!signalControlled || targetSpeed <= 0.5) {
      this.currentSpeed = targetSpeed;
      stepDist = (this.currentSpeed * safeDt) / linkScale;
    } else {
      const isManualRed = cfg.trafficLightPhase === 'red';
      // HARD HOLD: treat active crossing pedestrian on crosswalk strictly like red even if vehicle light turned green!
      const effectiveRedHold = signalPhase === 'red' || hasActiveCrossingPed;
      const brakeRangeRed = Math.max(isManualRed || hasActiveCrossingPed ? 820 : 940, targetSpeed * 1.65);
      const brakeRangeYellow = Math.max(460, targetSpeed * 1.2);

      if (effectiveRedHold) {
        if (screenDistToStop <= 1.5) {
          this.currentSpeed = 0;
          stepDist = 0;
        } else if (screenDistToStop <= brakeRangeRed) {
          const desired = Math.min(targetSpeed, Math.sqrt(2 * 380 * screenDistToStop));
          const decel = hasActiveCrossingPed ? 640 : 560;
          const accel = 300;
          if (this.currentSpeed > desired) {
            this.currentSpeed = Math.max(desired, this.currentSpeed - decel * safeDt);
          } else {
            this.currentSpeed = Math.min(desired, this.currentSpeed + accel * safeDt);
          }
          stepDist = Math.min(distToStop, (this.currentSpeed * safeDt) / linkScale);
        } else if (isManualRed) {
          // Manual red far from crosswalk: still come to a smooth stop immediately
          this.currentSpeed = Math.max(0, this.currentSpeed - 460 * safeDt);
          stepDist = (this.currentSpeed * safeDt) / linkScale;
        } else {
          // Auto red / pedestrian ahead off-screen: cruise until entering brake window
          this.currentSpeed = Math.min(targetSpeed, this.currentSpeed + 360 * safeDt);
          stepDist = (this.currentSpeed * safeDt) / linkScale;
        }
      } else if (signalPhase === 'yellow') {
        if (screenDistToStop <= 1.5) {
          this.currentSpeed = 0;
          stepDist = 0;
        } else if (screenDistToStop <= brakeRangeYellow) {
          const desired = Math.min(targetSpeed, Math.sqrt(2 * 300 * screenDistToStop));
          if (this.currentSpeed > desired) {
            this.currentSpeed = Math.max(desired, this.currentSpeed - 420 * safeDt);
          } else {
            this.currentSpeed = Math.min(desired, this.currentSpeed + 220 * safeDt);
          }
          stepDist = Math.min(distToStop, (this.currentSpeed * safeDt) / linkScale);
        } else {
          this.currentSpeed = Math.min(targetSpeed, this.currentSpeed + 340 * safeDt);
          stepDist = (this.currentSpeed * safeDt) / linkScale;
        }
      } else {
        // Green AND zero crossing pedestrians on crosswalk: accelerate smoothly back to target speed
        this.currentSpeed = Math.min(targetSpeed, this.currentSpeed + 380 * safeDt);
        stepDist = (this.currentSpeed * safeDt) / linkScale;
      }
    }

    const travelSpeed = Math.max(0, this.currentSpeed);
    if (stepDist > 0) {
      // Positive scroll moves road toward local +X so car facing local -X (0 deg = LEFT) drives forward.
      this.scrollPos += stepDist;
      this.streakTime += stepDist;
      // Keep float precision crisp over multi-hour exhibition sessions
      if (this.scrollPos > 1e7) this.scrollPos %= 1e6;
      if (this.streakTime > 1e7) this.streakTime %= 1e6;
    }

    const precip = Math.max(0, Math.min(1, cfg.precipitation ?? 0));
    const activeRain = cfg.weatherMode === 'rain' ? precip : 0;
    const activeSnow = cfg.weatherMode === 'snow' ? precip : 0;

    // Advance pooled rain ripples (scroll with road speed in road-local coordinates)
    if (activeRain > 0.01) {
      const rippleCount = Math.max(8, Math.round(activeRain * RIPPLE_POOL_SIZE));
      const spanHalf = 1350;
      const roadDx = stepDist;
      for (let i = 0; i < rippleCount; i++) {
        const rp = this.ripples[i];
        rp.age += safeDt;
        rp.worldX += roadDx;
        if (rp.age >= rp.life || rp.worldX > spanHalf) {
          rp.age = rp.age >= rp.life ? rp.age % rp.life : 0;
          rp.life = 0.42 + this.weatherRng() * 0.56;
          rp.worldX = (this.weatherRng() * 2 - 1) * spanHalf;
          rp.yNorm = (this.weatherRng() * 2 - 1) * 0.96;
          rp.maxR = 11 + this.weatherRng() * (14 + activeRain * 14);
          rp.splashSeed = this.weatherRng() * 100;
          rp.ringCount = this.weatherRng() > 0.36 ? 2 : 1;
        }
      }

      // Advance airborne rain streaks (normalized view space aligned with travel direction)
      const streakCount = Math.max(12, Math.round(activeRain * RAIN_STREAK_POOL_SIZE));
      const speedNorm = travelSpeed / 1200;
      for (let i = 0; i < streakCount; i++) {
        const st = this.rainStreaks[i];
        st.x += (0.28 + speedNorm * 0.95) * st.speedMul * safeDt;
        st.y += (0.62 + activeRain * 0.35) * st.speedMul * safeDt;
        if (st.x > 1.08) st.x -= 2.16;
        if (st.y > 1.08) st.y -= 2.16;
      }
    }

    // Advance pooled snowflakes (normalized view space with gentle lateral drift + travel wind)
    if (activeSnow > 0.01) {
      const snowCount = Math.max(14, Math.round(activeSnow * SNOW_POOL_SIZE));
      const speedNorm = travelSpeed / 1400;
      for (let i = 0; i < snowCount; i++) {
        const fl = this.snowFlakes[i];
        fl.x += (0.04 + speedNorm * 0.68) * fl.depth * safeDt;
        fl.y += (0.12 + activeSnow * 0.14) * fl.depth * safeDt;
        if (fl.x > 1.1) {
          fl.x -= 2.2;
          fl.y = this.weatherRng() * 2 - 1;
        }
        if (fl.y > 1.1) {
          fl.y -= 2.2;
          fl.x = this.weatherRng() * 2 - 1;
        }
      }
    }
  }

  public render(
    cfg: RoadConfig,
    isGuideActive = false,
    activeCornerIndex: number | null = null
  ): void {
    this.ensureTextures(cfg);

    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const zoom = Math.max(0.5, Math.min(2.5, cfg.cameraZoom));
    const linkScale = getGuideLinkScale(cfg);
    const maxOffset = Math.max(
      Math.hypot(cfg.offsetX, cfg.offsetY),
      Math.hypot(cfg.guideOffsetX, cfg.guideOffsetY)
    );
    const diag = Math.hypot(w / zoom, h / zoom) + maxOffset * 2 + 320;
    const halfSpan = (diag / linkScale) * 0.68;
    const roadHalfW = cfg.roadWidth * 0.5;
    const rad = (cfg.angleDeg * Math.PI) / 180;
    const scroll = this.scrollPos;

    // Soft-clamped sunlight parameters (prevents white-out clipping even at sunIntensity = 2.0)
    const isCloudy = cfg.weatherMode === 'cloudy';
    const sunRaw = Math.max(0, Math.min(2, cfg.sunIntensity));
    const sunEffective = isCloudy ? sunRaw * 0.72 : sunRaw;
    const sunSoft = 1 - Math.exp(-sunEffective * 0.85);
    const sunRgb = isCloudy
      ? mixRgb(this.getSunRgb(cfg.sunColor), { r: 204, g: 214, b: 226 }, 0.45)
      : this.getSunRgb(cfg.sunColor);
    const sunRad = (cfg.sunAngleDeg * Math.PI) / 180;

    // Strict 4-mode weather separation (no rain during snow, no snow during rain)
    const precip = Math.max(0, Math.min(1, cfg.precipitation ?? 0));
    const activeRain = cfg.weatherMode === 'rain' ? precip : 0;
    const activeSnow = cfg.weatherMode === 'snow' ? precip : 0;
    const effectiveWetness = Math.min(1, cfg.wetness + activeRain * 0.28);

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // 1. Base clear matching outer verge
    ctx.fillStyle = this.cache.vergeBaseColor;
    ctx.fillRect(0, 0, w, h);

    // Camera zoom transform centered at screen center (scales road, markings, puddles, streaks, weather & guide together)
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.scale(zoom, zoom);

    // Transform to road local world frame scaled proportionally to vehicle guide when guideLinkedScale is ON
    ctx.save();
    ctx.translate(cfg.offsetX, cfg.offsetY);
    ctx.rotate(rad);
    ctx.scale(linkScale, linkScale);

    // 2. Outer Verge / Embankment / Photoreal Sidewalk scrolling along local +X
    const vergePattern = ctx.createPattern(this.cache.vergeCanvas, 'repeat');
    if (vergePattern) {
      const tileW = cfg.vergeTheme === 'sidewalk' ? SIDEWALK_SIZE : VERGE_W;
      const m = new DOMMatrix().translate(scroll % tileW, 0);
      vergePattern.setTransform(m);
      ctx.fillStyle = vergePattern;
      // Upper & lower outer regions beyond the road edge
      ctx.fillRect(-halfSpan, -halfSpan, halfSpan * 2, halfSpan - roadHalfW + 2);
      ctx.fillRect(-halfSpan, roadHalfW - 2, halfSpan * 2, halfSpan - roadHalfW + 2);
    }

    // 2.5. Sidewalk / Verge wetness absorption darkening & subtle sun sheen
    if (effectiveWetness > 0.04) {
      const vDarkAlpha = Math.min(0.42, effectiveWetness * (cfg.vergeTheme === 'sidewalk' ? 0.36 : 0.24));
      ctx.fillStyle = `rgba(10, 14, 20, ${vDarkAlpha.toFixed(3)})`;
      ctx.fillRect(-halfSpan, -halfSpan, halfSpan * 2, halfSpan - roadHalfW + 2);
      ctx.fillRect(-halfSpan, roadHalfW - 2, halfSpan * 2, halfSpan - roadHalfW + 2);

      // Subtle grazing specular highlight across damp sidewalk slabs driven by sun angle & color
      if (cfg.vergeTheme === 'sidewalk' && sunSoft > 0.08) {
        const sunLocalCos = Math.cos(sunRad - rad);
        const sunLocalSin = Math.sin(sunRad - rad);
        const sGrad = ctx.createLinearGradient(
          -sunLocalCos * 260,
          -sunLocalSin * 260,
          sunLocalCos * 260,
          sunLocalSin * 260
        );
        const sheenA = Math.min(0.14, effectiveWetness * sunSoft * 0.16);
        sGrad.addColorStop(0, `rgba(${sunRgb.r}, ${sunRgb.g}, ${sunRgb.b}, ${sheenA.toFixed(3)})`);
        sGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = sGrad;
        ctx.fillRect(-halfSpan, -halfSpan, halfSpan * 2, halfSpan - roadHalfW + 2);
        ctx.fillRect(-halfSpan, roadHalfW - 2, halfSpan * 2, halfSpan - roadHalfW + 2);
      }
    }

    // 3. Asphalt Road Surface (clipped to road carriageway)
    ctx.save();
    ctx.beginPath();
    ctx.rect(-halfSpan, -roadHalfW, halfSpan * 2, cfg.roadWidth);
    ctx.clip();

    const asphaltPattern = ctx.createPattern(this.cache.asphaltCanvas, 'repeat');
    if (asphaltPattern) {
      const m = new DOMMatrix().translate(scroll % ASPHALT_SIZE, -roadHalfW);
      asphaltPattern.setTransform(m);
      ctx.fillStyle = asphaltPattern;
      ctx.fillRect(-halfSpan, -roadHalfW, halfSpan * 2, cfg.roadWidth);
    } else {
      ctx.fillStyle = '#2c2f36';
      ctx.fillRect(-halfSpan, -roadHalfW, halfSpan * 2, cfg.roadWidth);
    }

    // Subtle transverse wet sheen gradient influenced by sunlight angle, color, and soft-clamped intensity
    if (effectiveWetness > 0.02) {
      const wetHiRgb = mixRgb({ r: 180, g: 198, b: 224 }, sunRgb, 0.35 + sunSoft * 0.35);
      const sunLocalShift = Math.sin(sunRad - rad) * 0.14;
      const grad = ctx.createLinearGradient(0, -roadHalfW, 0, roadHalfW);
      const aEdge = 0.22 * effectiveWetness;
      const aCenter = 0.16 * effectiveWetness * (0.45 + sunSoft * 0.85);
      const hiStop1 = Math.max(0.14, Math.min(0.42, 0.28 + sunLocalShift));
      const hiStop2 = Math.max(0.58, Math.min(0.86, 0.72 + sunLocalShift));
      grad.addColorStop(0, `rgba(6, 9, 14, ${aEdge.toFixed(3)})`);
      grad.addColorStop(
        hiStop1,
        `rgba(${wetHiRgb.r}, ${wetHiRgb.g}, ${wetHiRgb.b}, ${(aCenter * 0.62).toFixed(3)})`
      );
      grad.addColorStop(0.5, `rgba(10, 13, 18, ${(aEdge * 0.52).toFixed(3)})`);
      grad.addColorStop(
        hiStop2,
        `rgba(${wetHiRgb.r}, ${wetHiRgb.g}, ${wetHiRgb.b}, ${(aCenter * 0.5).toFixed(3)})`
      );
      grad.addColorStop(1, `rgba(6, 9, 14, ${aEdge.toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(-halfSpan, -roadHalfW, halfSpan * 2, cfg.roadWidth);
    }

    // 4. Cold-patch repairs & cracks layer
    if (cfg.crackFrequency > 0.01 || cfg.patchFrequency > 0.01) {
      const detailPattern = ctx.createPattern(this.cache.detailCanvas, 'repeat');
      if (detailPattern) {
        const m = new DOMMatrix().translate(scroll % DETAIL_W, -DETAIL_H * 0.5);
        detailPattern.setTransform(m);
        ctx.fillStyle = detailPattern;
        ctx.fillRect(-halfSpan, -roadHalfW, halfSpan * 2, cfg.roadWidth);
      }
    }

    // 5. Transverse Expansion Joints / Tar Seams
    if (cfg.showJoints && cfg.jointOpacity > 0.01) {
      const spacing = Math.max(120, cfg.jointInterval);
      const offset = ((scroll % spacing) + spacing) % spacing;
      const startX = -Math.ceil(halfSpan / spacing) * spacing - spacing + offset;
      ctx.fillStyle = `rgba(10, 11, 14, ${(cfg.jointOpacity * 0.85).toFixed(3)})`;
      for (let x = startX; x < halfSpan + spacing; x += spacing) {
        ctx.fillRect(x - 1.5, -roadHalfW, 3, cfg.roadWidth);
      }
      ctx.fillStyle = `rgba(195, 200, 208, ${(cfg.jointOpacity * 0.14).toFixed(3)})`;
      for (let x = startX; x < halfSpan + spacing; x += spacing) {
        ctx.fillRect(x + 1.5, -roadHalfW, 1.5, cfg.roadWidth);
      }
    }

    // Compute inner carriageway bounds (inside outer edge lines)
    const edgeInset = Math.min(34, Math.max(14, cfg.roadWidth * 0.048));
    const innerHalfW = roadHalfW - edgeInset;
    const laneCount = cfg.laneCount;
    const laneWidth = (innerHalfW * 2) / laneCount;

    // 6. Weathering: Rubber Tire Tracks & Center-Lane Oil Stains
    if (cfg.tireTrackIntensity > 0.01 || cfg.oilStainIntensity > 0.01) {
      const trackAlpha = cfg.tireTrackIntensity * (0.28 + cfg.wetness * 0.16);
      const oilAlpha = cfg.oilStainIntensity * (0.24 + cfg.wetness * 0.22);

      for (let lane = 0; lane < laneCount; lane++) {
        const laneCenterY = -innerHalfW + (lane + 0.5) * laneWidth;
        const wheelSpacing = Math.min(laneWidth * 0.52, Math.max(44, laneWidth * 0.46));
        const bandW = Math.min(34, Math.max(16, laneWidth * 0.17));

        if (trackAlpha > 0.005) {
          for (const side of [-1, 1]) {
            const ty = laneCenterY + side * (wheelSpacing * 0.5);
            const tGrad = ctx.createLinearGradient(0, ty - bandW, 0, ty + bandW);
            tGrad.addColorStop(0, 'rgba(8, 9, 12, 0)');
            tGrad.addColorStop(0.32, `rgba(8, 9, 12, ${(trackAlpha * 0.85).toFixed(3)})`);
            tGrad.addColorStop(0.5, `rgba(6, 7, 10, ${trackAlpha.toFixed(3)})`);
            tGrad.addColorStop(0.68, `rgba(8, 9, 12, ${(trackAlpha * 0.85).toFixed(3)})`);
            tGrad.addColorStop(1, 'rgba(8, 9, 12, 0)');
            ctx.fillStyle = tGrad;
            ctx.fillRect(-halfSpan, ty - bandW, halfSpan * 2, bandW * 2);

            // Subtle wet sheen stripe inside worn tire channel
            if (cfg.wetness > 0.18) {
              const sGrad = ctx.createLinearGradient(0, ty - bandW * 0.55, 0, ty + bandW * 0.55);
              const sAlpha = cfg.wetness * cfg.tireTrackIntensity * 0.16;
              sGrad.addColorStop(0, 'rgba(200, 215, 238, 0)');
              sGrad.addColorStop(0.5, `rgba(200, 215, 238, ${sAlpha.toFixed(3)})`);
              sGrad.addColorStop(1, 'rgba(200, 215, 238, 0)');
              ctx.fillStyle = sGrad;
              ctx.fillRect(-halfSpan, ty - bandW * 0.55, halfSpan * 2, bandW * 1.1);
            }
          }
        }

        // Oil stain drip trail down the lane centerline
        if (oilAlpha > 0.005) {
          const stainW = Math.min(24, Math.max(10, laneWidth * 0.11));
          const oGrad = ctx.createLinearGradient(0, laneCenterY - stainW, 0, laneCenterY + stainW);
          oGrad.addColorStop(0, 'rgba(10, 10, 14, 0)');
          oGrad.addColorStop(0.5, `rgba(10, 10, 14, ${oilAlpha.toFixed(3)})`);
          oGrad.addColorStop(1, 'rgba(10, 10, 14, 0)');
          ctx.fillStyle = oGrad;
          ctx.fillRect(-halfSpan, laneCenterY - stainW, halfSpan * 2, stainW * 2);

          // Scrolling discrete oil drip blotches
          const oilCycle = 420;
          const oilOff = ((scroll % oilCycle) + oilCycle) % oilCycle;
          const oxStart = -Math.ceil(halfSpan / oilCycle) * oilCycle - oilCycle + oilOff;
          for (let ox = oxStart; ox < halfSpan + oilCycle; ox += oilCycle) {
            const seed = lane * 131 + Math.round(((ox - scroll) / oilCycle) * 17);
            const jitterX = Math.sin(seed * 2.13) * 85;
            const jitterY = Math.cos(seed * 3.71) * 5;
            const rx = 18 + Math.abs(Math.sin(seed * 1.7)) * 28;
            const ry = 5 + Math.abs(Math.cos(seed * 2.9)) * 7;
            ctx.fillStyle = `rgba(6, 7, 10, ${(oilAlpha * 0.95).toFixed(3)})`;
            ctx.beginPath();
            ctx.ellipse(ox + jitterX, laneCenterY + jitterY, rx, ry, 0, 0, Math.PI * 2);
            ctx.fill();
            if (cfg.wetness > 0.25) {
              ctx.fillStyle = `rgba(110, 155, 170, ${(oilAlpha * cfg.wetness * 0.22).toFixed(3)})`;
              ctx.beginPath();
              ctx.ellipse(ox + jitterX - 3, laneCenterY + jitterY - 1, rx * 0.65, ry * 0.55, 0, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }
    }

    // 7. Outer Gutter Darkening right inside road edges
    const gutterH = Math.min(28, Math.max(12, edgeInset * 0.95));
    const gTop = ctx.createLinearGradient(0, -roadHalfW, 0, -roadHalfW + gutterH);
    gTop.addColorStop(0, 'rgba(6, 7, 10, 0.52)');
    gTop.addColorStop(1, 'rgba(6, 7, 10, 0)');
    ctx.fillStyle = gTop;
    ctx.fillRect(-halfSpan, -roadHalfW, halfSpan * 2, gutterH);

    const gBot = ctx.createLinearGradient(0, roadHalfW - gutterH, 0, roadHalfW);
    gBot.addColorStop(0, 'rgba(6, 7, 10, 0)');
    gBot.addColorStop(1, 'rgba(6, 7, 10, 0.52)');
    ctx.fillStyle = gBot;
    ctx.fillRect(-halfSpan, roadHalfW - gutterH, halfSpan * 2, gutterH);

    // 7.5. Puddle Base Darkening & Capillary Wet Rim (suppresses coarse dry grain inside water)
    const hasPuddles = cfg.puddleAmount > 0.01;
    const puddleScaleX = PUDDLE_DRAW_W / PUDDLE_GEN_W;
    const puddleScaleY = PUDDLE_DRAW_H / PUDDLE_GEN_H;
    if (hasPuddles) {
      const pDarkPat = ctx.createPattern(this.cache.puddleDarkCanvas, 'repeat');
      if (pDarkPat) {
        const m = new DOMMatrix()
          .translate(scroll % PUDDLE_DRAW_W, -PUDDLE_DRAW_H * 0.5)
          .scale(puddleScaleX, puddleScaleY);
        pDarkPat.setTransform(m);
        ctx.fillStyle = pDarkPat;
        ctx.fillRect(-halfSpan, -roadHalfW, halfSpan * 2, cfg.roadWidth);
      }
    }

    // Compute visible crosswalk center positions once so markings, curbs, guardrails, signals & pedestrians stay 100% synced
    const cwCenters: number[] = [];
    const cwW = Math.min(cfg.crosswalkWidth, 600);
    if (cfg.showCrosswalk) {
      const cwInterval = Math.max(500, cfg.crosswalkInterval);
      const cwOff = ((scroll % cwInterval) + cwInterval) % cwInterval;
      const cwStart = -Math.ceil(halfSpan / cwInterval) * cwInterval - cwInterval + cwOff;
      for (let x = cwStart; x < halfSpan + cwInterval * 1.5; x += cwInterval) {
        cwCenters.push(x);
      }
    }

    const isTwoWay = cfg.laneDirection === 'two_way' && (laneCount === 2 || laneCount === 4);
    const halfLanes = laneCount / 2;

    // Pedestrian crossing curb/guardrail cutout gaps (with small clear apron padding)
    const cwHardwareGaps: Array<[number, number]> = cwCenters.map((cx) => [
      cx - cwW * 0.5 - 22,
      cx + cwW * 0.5 + 22,
    ]);
    // Line cutout gaps clearing crosswalk, stop lines (on +X approaching side and -X oncoming side when two-way)
    const cwLineGaps: Array<[number, number]> = cwCenters.map((cx) => [
      cx - cwW * 0.5 - (isTwoWay ? 76 : 24),
      cx + cwW * 0.5 + 76,
    ]);

    // Helper: draw horizontal rect across [x0, x1] skipping sorted gap spans
    const fillRectOutsideGaps = (
      tCtx: CanvasRenderingContext2D,
      x0: number,
      x1: number,
      y: number,
      h: number,
      gaps: Array<[number, number]>
    ) => {
      if (gaps.length === 0) {
        tCtx.fillRect(x0, y, x1 - x0, h);
        return;
      }
      let cursor = x0;
      for (const [g0, g1] of gaps) {
        if (g1 <= cursor) continue;
        if (g0 >= x1) break;
        if (g0 > cursor) {
          tCtx.fillRect(cursor, y, Math.min(g0, x1) - cursor, h);
        }
        cursor = Math.max(cursor, g1);
      }
      if (cursor < x1) {
        tCtx.fillRect(cursor, y, x1 - cursor, h);
      }
    };

    const signals = this.getSignalStates(cfg);
    const activeLightPhase = signals.vehicle;
    this.activeLightPhase = activeLightPhase;
    this.pedSignalState = signals.ped;

    // 8. Road Markings (crosswalk, stop line, diamonds, speed limit, no U-turn, lane arrows, edge/center/lane lines)
    // Drawn into offscreen markingsCanvas when wear > 0.01 so destination-out chips ALL markings realistically!
    const drawAllMarkings = (mCtx: CanvasRenderingContext2D) => {
      const extraLineGaps: Array<[number, number]> = [...cwLineGaps];
      const markScale = Math.max(0.5, Math.min(4.0, cfg.roadMarkingScale ?? 1.0));
      const speedColor = cfg.speedLimitColor === 'white' ? cfg.edgeLineColor : '#f09218';
      const auxChars =
        cfg.auxiliaryMarking === 'bus_priority'
          ? ['バ', 'ス', '優', '先']
          : cfg.auxiliaryMarking === 'slow'
          ? ['徐', '行']
          : null;

      const dCountRaw = Math.max(1, Math.min(3, Math.round(cfg.diamondCount)));
      // Zoom thinning so distant roads remain crisp and uncluttered
      const effDiamondCount = zoom < 0.68 ? Math.min(1, dCountRaw) : zoom < 0.85 ? Math.min(2, dCountRaw) : dCountRaw;
      const showSecondaryMarks = zoom >= 0.68;
      const dSpacing = Math.max(120, Math.min(280, cfg.diamondSpacing)) * Math.max(0.85, Math.min(1.35, markScale));
      // Tall slender Japanese crosswalk warning diamond (◇) matching reference proportion (~2.27:1 length:width)
      const dHalfL = Math.min(82, Math.max(34, laneWidth * 0.36)) * markScale;
      const dHalfW = dHalfL * 0.44;
      const centerLineClear = Math.max(12, cfg.centerLineWidth * 1.4);

      const isClearOfAnyCrosswalk = (mx: number, pad: number) =>
        !cwCenters.some((cx) => Math.abs(mx - cx) < cwW * 0.5 + pad);

      // Compute directional arrow helper honoring 1-lane & one-way constraints
      const resolveLaneArrow = (lane: number, forward: boolean): 'none' | 'straight' | 'left' | 'right' => {
        if (cfg.laneArrowMode === 'none') return 'none';
        const lanesPerDir = isTwoWay ? halfLanes : laneCount;
        // On 1-lane roads suppress unnatural turn-only/mixed arrows
        if (lanesPerDir === 1) {
          return 'straight';
        }
        if (cfg.laneArrowMode === 'mixed') {
          if (isTwoWay) {
            // Left-hand traffic: inner lane near center = right turn, outer curb lane = left/straight
            const localIdx = forward ? lane - halfLanes : halfLanes - 1 - lane;
            return localIdx === 0 ? 'right' : 'left';
          }
          if (laneCount === 2) {
            return lane === 0 ? 'right' : 'left';
          }
          return lane === 0 ? 'right' : lane === laneCount - 1 ? 'left' : 'straight';
        }
        return cfg.laneArrowMode;
      };

      const drawSingleArrow = (ax: number, ly: number, dir: 'straight' | 'left' | 'right', forward: boolean) => {
        const alen = Math.min(86, Math.max(46, laneWidth * 0.46)) * markScale;
        const aw = Math.min(20, Math.max(10, laneWidth * 0.095)) * markScale;
        const rHead = Math.max(2, aw * 0.16);
        mCtx.save();
        mCtx.translate(ax, ly);
        if (!forward) mCtx.rotate(Math.PI);
        mCtx.fillStyle = cfg.edgeLineColor;
        mCtx.strokeStyle = cfg.edgeLineColor;
        mCtx.lineJoin = 'round';
        mCtx.lineCap = 'round';

        if (dir === 'straight') {
          // Softly rounded rectangular shaft
          mCtx.beginPath();
          mCtx.roundRect(-alen * 0.08, -aw * 0.36, alen * 0.62, aw * 0.72, aw * 0.16);
          mCtx.fill();
          // Gently rounded arrowhead triangle
          mCtx.lineWidth = rHead * 1.4;
          mCtx.beginPath();
          mCtx.moveTo(-alen * 0.48, 0);
          mCtx.lineTo(-alen * 0.02, -aw * 1.0);
          mCtx.lineTo(-alen * 0.02, aw * 1.0);
          mCtx.closePath();
          mCtx.fill();
          mCtx.stroke();
        } else {
          // Smooth curved turning arrow (driver's LEFT = +Y, RIGHT = -Y facing -X)
          const turnSign = dir === 'left' ? 1 : -1;
          mCtx.lineWidth = aw * 0.68;
          mCtx.beginPath();
          mCtx.moveTo(alen * 0.5, 0);
          mCtx.lineTo(alen * 0.08, 0);
          mCtx.quadraticCurveTo(-alen * 0.08, 0, -alen * 0.08, turnSign * alen * 0.24);
          mCtx.lineTo(-alen * 0.08, turnSign * alen * 0.32);
          mCtx.stroke();

          // Softly rounded arrowhead pointing transversely along turn
          const hx = -alen * 0.08;
          const hy = turnSign * alen * 0.3;
          mCtx.lineWidth = rHead * 1.3;
          mCtx.beginPath();
          mCtx.moveTo(hx, hy + turnSign * aw * 0.92);
          mCtx.lineTo(hx - aw * 0.96, hy - turnSign * aw * 0.1);
          mCtx.lineTo(hx + aw * 0.96, hy - turnSign * aw * 0.1);
          mCtx.closePath();
          mCtx.fill();
          mCtx.stroke();
        }
        mCtx.restore();
      };

      const drawNoUTurnMark = (ux: number, ly: number, forward: boolean) => {
        const r = Math.min(36, Math.max(18, laneWidth * 0.19)) * markScale;
        mCtx.save();
        mCtx.translate(ux, ly);
        if (!forward) mCtx.rotate(Math.PI);
        mCtx.strokeStyle = cfg.edgeLineColor;
        mCtx.lineWidth = Math.max(4.5, r * 0.22);
        mCtx.lineCap = 'round';
        mCtx.lineJoin = 'round';
        mCtx.beginPath();
        mCtx.moveTo(r * 0.5, -r * 0.46);
        mCtx.lineTo(-r * 0.14, -r * 0.46);
        mCtx.arc(-r * 0.14, 0, r * 0.46, -Math.PI * 0.5, Math.PI * 0.5, true);
        mCtx.lineTo(r * 0.38, r * 0.46);
        mCtx.stroke();

        // Rounded U-turn arrowhead
        mCtx.fillStyle = cfg.edgeLineColor;
        mCtx.lineWidth = Math.max(2, r * 0.09);
        mCtx.beginPath();
        mCtx.moveTo(r * 0.62, r * 0.46);
        mCtx.lineTo(r * 0.24, r * 0.22);
        mCtx.lineTo(r * 0.24, r * 0.7);
        mCtx.closePath();
        mCtx.fill();
        mCtx.stroke();

        // Bold rounded red prohibition cross (×)
        mCtx.strokeStyle = '#dc2626';
        mCtx.lineWidth = Math.max(5.5, r * 0.26);
        mCtx.lineCap = 'round';
        mCtx.beginPath();
        mCtx.moveTo(-r * 0.7, -r * 0.7);
        mCtx.lineTo(r * 0.7, r * 0.7);
        mCtx.moveTo(r * 0.7, -r * 0.7);
        mCtx.lineTo(-r * 0.7, r * 0.7);
        mCtx.stroke();
        mCtx.restore();
      };

      const drawDiamond = (dx: number, ly: number) => {
        // Sharp mitered vertices (explicitly excluded from corner rounding) matching Japanese road ◇
        const strokeW = Math.max(5.5, Math.min(20, laneWidth * 0.056 * Math.max(0.75, Math.min(2.4, markScale))));
        mCtx.save();
        mCtx.strokeStyle = cfg.edgeLineColor;
        mCtx.lineWidth = strokeW;
        mCtx.lineJoin = 'miter';
        mCtx.miterLimit = 10;
        mCtx.lineCap = 'butt';
        mCtx.beginPath();
        mCtx.moveTo(dx - dHalfL, ly);
        mCtx.lineTo(dx, ly - dHalfW);
        mCtx.lineTo(dx + dHalfL, ly);
        mCtx.lineTo(dx, ly + dHalfW);
        mCtx.closePath();
        mCtx.stroke();
        mCtx.restore();
      };

      if (cfg.showCrosswalk && cwCenters.length > 0) {
        const barW = Math.max(8, Math.min(120, cfg.crosswalkBarWidth));
        const barGap = Math.max(6, Math.min(120, cfg.crosswalkBarGap));
        const pitch = barW + barGap;
        const usableEdgeClear = cfg.edgeLineEnabled ? cfg.edgeLineWidth * 0.5 + 8 : 10;
        const availableSpan = Math.max(barW, (innerHalfW - usableEdgeClear) * 2);
        const barCount = Math.max(1, Math.floor((availableSpan + barGap) / pitch));
        const totalBarsHeight = barCount * barW + (barCount - 1) * barGap;
        const startY = -totalBarsHeight * 0.5;

        const stopLineThickness = 12;
        const forwardStopX = cwW * 0.5 + 46; // near edge facing approaching car (+X) is cwW*0.5 + 58

        for (const cx of cwCenters) {
          mCtx.fillStyle = cfg.edgeLineColor;
          for (let i = 0; i < barCount; i++) {
            const y = startY + i * pitch;
            mCtx.fillRect(cx - cwW * 0.5, y, cwW, barW);
          }

          // Stop line ahead of crosswalk (on approaching +X side for forward lanes!)
          if (isTwoWay) {
            // Forward stop line (+Y half, Japanese left-hand traffic)
            mCtx.fillRect(cx + forwardStopX, centerLineClear * 0.5, stopLineThickness, innerHalfW - centerLineClear * 0.5);
            // Oncoming stop line (-Y half, opposite -X side)
            mCtx.fillRect(cx - forwardStopX - stopLineThickness, -innerHalfW, stopLineThickness, innerHalfW - centerLineClear * 0.5);
          } else {
            mCtx.fillRect(cx + forwardStopX, -innerHalfW, stopLineThickness, innerHalfW * 2);
          }

          // Crosswalk warning diamonds (◇): strictly 1 centered diamond per lane (1-lane -> single center column!)
          if (cfg.showRoadDiamonds && effDiamondCount >= 1) {
            for (let di = 0; di < effDiamondCount; di++) {
              const fwdDx = cx + cwW * 0.5 + 150 + di * dSpacing;
              extraLineGaps.push([fwdDx - dHalfL - 10, fwdDx + dHalfL + 10]);

              if (laneCount === 1) {
                drawDiamond(fwdDx, 0);
              } else if (isTwoWay) {
                for (let lane = halfLanes; lane < laneCount; lane++) {
                  const ly = -innerHalfW + (lane + 0.5) * laneWidth;
                  drawDiamond(fwdDx, ly);
                }
                const oppDx = cx - cwW * 0.5 - 150 - di * dSpacing;
                extraLineGaps.push([oppDx - dHalfL - 10, oppDx + dHalfL + 10]);
                for (let lane = 0; lane < halfLanes; lane++) {
                  const ly = -innerHalfW + (lane + 0.5) * laneWidth;
                  drawDiamond(oppDx, ly);
                }
              } else {
                for (let lane = 0; lane < laneCount; lane++) {
                  const ly = -innerHalfW + (lane + 0.5) * laneWidth;
                  drawDiamond(fwdDx, ly);
                }
              }
            }
          }

          // Ordered non-overlapping sequence past diamonds: 停止線 → ◇ → 速度制限 → 矢印 → 転回禁止 → 補助表示
          if (showSecondaryMarks) {
            const stopNear = cwW * 0.5 + 58;
            const lastDiamondEnd =
              cfg.showRoadDiamonds && effDiamondCount >= 1
                ? cwW * 0.5 + 150 + (effDiamondCount - 1) * dSpacing + dHalfL
                : stopNear;
            let cursorOff = lastDiamondEnd + 110 * Math.max(0.85, markScale);

            const digitH = Math.max(66, Math.min(138, laneWidth * 0.58)) * markScale;

            if (cfg.speedLimitMarking !== 'none') {
              const fx = cx + cursorOff;
              if (isClearOfAnyCrosswalk(fx, 110)) {
                if (laneCount === 1) {
                  this.drawJapaneseRoadNumber(mCtx, cfg.speedLimitMarking, fx, 0, digitH, speedColor, -Math.PI * 0.5);
                } else if (isTwoWay) {
                  for (let lane = halfLanes; lane < laneCount; lane++) {
                    this.drawJapaneseRoadNumber(mCtx, cfg.speedLimitMarking, fx, -innerHalfW + (lane + 0.5) * laneWidth, digitH, speedColor, -Math.PI * 0.5);
                  }
                  const ox = cx - cursorOff;
                  if (isClearOfAnyCrosswalk(ox, 110)) {
                    for (let lane = 0; lane < halfLanes; lane++) {
                      this.drawJapaneseRoadNumber(mCtx, cfg.speedLimitMarking, ox, -innerHalfW + (lane + 0.5) * laneWidth, digitH, speedColor, Math.PI * 0.5);
                    }
                  }
                } else {
                  for (let lane = 0; lane < laneCount; lane++) {
                    this.drawJapaneseRoadNumber(mCtx, cfg.speedLimitMarking, fx, -innerHalfW + (lane + 0.5) * laneWidth, digitH, speedColor, -Math.PI * 0.5);
                  }
                }
              }
              cursorOff += 165 * Math.max(0.85, markScale);
            }

            if (cfg.laneArrowMode !== 'none') {
              const ax = cx + cursorOff;
              if (isClearOfAnyCrosswalk(ax, 100)) {
                if (laneCount === 1) {
                  const dir = resolveLaneArrow(0, true);
                  if (dir !== 'none') drawSingleArrow(ax, 0, dir, true);
                } else if (isTwoWay) {
                  for (let lane = halfLanes; lane < laneCount; lane++) {
                    const dir = resolveLaneArrow(lane, true);
                    if (dir !== 'none') drawSingleArrow(ax, -innerHalfW + (lane + 0.5) * laneWidth, dir, true);
                  }
                  const ox = cx - cursorOff;
                  if (isClearOfAnyCrosswalk(ox, 100)) {
                    for (let lane = 0; lane < halfLanes; lane++) {
                      const dir = resolveLaneArrow(lane, false);
                      if (dir !== 'none') drawSingleArrow(ox, -innerHalfW + (lane + 0.5) * laneWidth, dir, false);
                    }
                  }
                } else {
                  for (let lane = 0; lane < laneCount; lane++) {
                    const dir = resolveLaneArrow(lane, true);
                    if (dir !== 'none') drawSingleArrow(ax, -innerHalfW + (lane + 0.5) * laneWidth, dir, true);
                  }
                }
              }
              cursorOff += 145 * Math.max(0.85, markScale);
            }

            // No U-Turn only makes sense on two-way roads (auto-suppressed on one-way!)
            if (cfg.showNoUTurn && isTwoWay) {
              const ux = cx + cursorOff;
              if (isClearOfAnyCrosswalk(ux, 95)) {
                drawNoUTurnMark(ux, -innerHalfW + (halfLanes + 0.5) * laneWidth, true);
              }
              const ox = cx - cursorOff;
              if (isClearOfAnyCrosswalk(ox, 95)) {
                drawNoUTurnMark(ox, -innerHalfW + (halfLanes - 0.5) * laneWidth, false);
              }
              cursorOff += 130 * Math.max(0.85, markScale);
            }

            // Auxiliary vertical painted label (バス優先 / 徐行) inside markingsCanvas so it inherits wear mask
            if (auxChars) {
              const glyphH = Math.max(30, Math.min(54, laneWidth * 0.34)) * markScale;
              const auxX = cx + cursorOff + (auxChars.length > 2 ? glyphH * 1.1 : 0);
              if (isClearOfAnyCrosswalk(auxX, glyphH * 2.1)) {
                if (cfg.auxiliaryMarking === 'bus_priority') {
                  // Outer curb lane in Japanese left-hand traffic
                  const fwdLane = laneCount === 1 ? 0 : laneCount - 1;
                  this.drawVerticalRoadText(mCtx, auxChars, auxX, laneCount === 1 ? 0 : -innerHalfW + (fwdLane + 0.5) * laneWidth, glyphH, cfg.edgeLineColor, -Math.PI * 0.5);
                  if (isTwoWay) {
                    const oAuxX = cx - cursorOff - glyphH * 1.1;
                    if (isClearOfAnyCrosswalk(oAuxX, glyphH * 2.1)) {
                      this.drawVerticalRoadText(mCtx, auxChars, oAuxX, -innerHalfW + 0.5 * laneWidth, glyphH, cfg.edgeLineColor, Math.PI * 0.5);
                    }
                  }
                } else {
                  if (laneCount === 1) {
                    this.drawVerticalRoadText(mCtx, auxChars, auxX, 0, glyphH, cfg.edgeLineColor, -Math.PI * 0.5);
                  } else if (isTwoWay) {
                    for (let lane = halfLanes; lane < laneCount; lane++) {
                      this.drawVerticalRoadText(mCtx, auxChars, auxX, -innerHalfW + (lane + 0.5) * laneWidth, glyphH, cfg.edgeLineColor, -Math.PI * 0.5);
                    }
                    const oAuxX = cx - cursorOff;
                    if (isClearOfAnyCrosswalk(oAuxX, glyphH * 1.5)) {
                      for (let lane = 0; lane < halfLanes; lane++) {
                        this.drawVerticalRoadText(mCtx, auxChars, oAuxX, -innerHalfW + (lane + 0.5) * laneWidth, glyphH, cfg.edgeLineColor, Math.PI * 0.5);
                      }
                    }
                  } else {
                    for (let lane = 0; lane < laneCount; lane++) {
                      this.drawVerticalRoadText(mCtx, auxChars, auxX, -innerHalfW + (lane + 0.5) * laneWidth, glyphH, cfg.edgeLineColor, -Math.PI * 0.5);
                    }
                  }
                }
              }
            }
          }
        }
      } else if (showSecondaryMarks) {
        // When crosswalks are OFF, render Speed Limit / Arrows / No U-Turn / Auxiliary text on a clean repeating pitch
        const hasSpecialMarks =
          cfg.speedLimitMarking !== 'none' ||
          (cfg.showNoUTurn && isTwoWay) ||
          cfg.laneArrowMode !== 'none' ||
          auxChars !== null;
        if (hasSpecialMarks) {
          const markPitch = 1120;
          const mOff = ((scroll % markPitch) + markPitch) % markPitch;
          const mStart = -Math.ceil(halfSpan / markPitch) * markPitch - markPitch + mOff;
          const digitH = Math.max(66, Math.min(138, laneWidth * 0.58)) * markScale;

          for (let mx = mStart; mx < halfSpan + markPitch; mx += markPitch) {
            let off = 0;
            if (cfg.speedLimitMarking !== 'none') {
              const fx = mx + off;
              if (laneCount === 1) {
                this.drawJapaneseRoadNumber(mCtx, cfg.speedLimitMarking, fx, 0, digitH, speedColor, -Math.PI * 0.5);
              } else if (isTwoWay) {
                for (let lane = halfLanes; lane < laneCount; lane++) {
                  this.drawJapaneseRoadNumber(mCtx, cfg.speedLimitMarking, fx, -innerHalfW + (lane + 0.5) * laneWidth, digitH, speedColor, -Math.PI * 0.5);
                }
                for (let lane = 0; lane < halfLanes; lane++) {
                  this.drawJapaneseRoadNumber(mCtx, cfg.speedLimitMarking, fx, -innerHalfW + (lane + 0.5) * laneWidth, digitH, speedColor, Math.PI * 0.5);
                }
              } else {
                for (let lane = 0; lane < laneCount; lane++) {
                  this.drawJapaneseRoadNumber(mCtx, cfg.speedLimitMarking, fx, -innerHalfW + (lane + 0.5) * laneWidth, digitH, speedColor, -Math.PI * 0.5);
                }
              }
              off += 190 * Math.max(0.85, markScale);
            }
            if (cfg.laneArrowMode !== 'none') {
              const ax = mx + off;
              if (laneCount === 1) {
                const dir = resolveLaneArrow(0, true);
                if (dir !== 'none') drawSingleArrow(ax, 0, dir, true);
              } else if (isTwoWay) {
                for (let lane = halfLanes; lane < laneCount; lane++) {
                  const dir = resolveLaneArrow(lane, true);
                  if (dir !== 'none') drawSingleArrow(ax, -innerHalfW + (lane + 0.5) * laneWidth, dir, true);
                }
                for (let lane = 0; lane < halfLanes; lane++) {
                  const dir = resolveLaneArrow(lane, false);
                  if (dir !== 'none') drawSingleArrow(ax, -innerHalfW + (lane + 0.5) * laneWidth, dir, false);
                }
              } else {
                for (let lane = 0; lane < laneCount; lane++) {
                  const dir = resolveLaneArrow(lane, true);
                  if (dir !== 'none') drawSingleArrow(ax, -innerHalfW + (lane + 0.5) * laneWidth, dir, true);
                }
              }
              off += 170 * Math.max(0.85, markScale);
            }
            if (cfg.showNoUTurn && isTwoWay) {
              drawNoUTurnMark(mx + off, -innerHalfW + (halfLanes + 0.5) * laneWidth, true);
              drawNoUTurnMark(mx + off, -innerHalfW + (halfLanes - 0.5) * laneWidth, false);
              off += 155 * Math.max(0.85, markScale);
            }
            if (auxChars) {
              const glyphH = Math.max(30, Math.min(54, laneWidth * 0.34)) * markScale;
              const auxX = mx + off + (auxChars.length > 2 ? glyphH * 0.8 : 0);
              if (cfg.auxiliaryMarking === 'bus_priority') {
                const fwdLane = laneCount === 1 ? 0 : laneCount - 1;
                this.drawVerticalRoadText(mCtx, auxChars, auxX, laneCount === 1 ? 0 : -innerHalfW + (fwdLane + 0.5) * laneWidth, glyphH, cfg.edgeLineColor, -Math.PI * 0.5);
                if (isTwoWay) {
                  this.drawVerticalRoadText(mCtx, auxChars, auxX, -innerHalfW + 0.5 * laneWidth, glyphH, cfg.edgeLineColor, Math.PI * 0.5);
                }
              } else {
                if (laneCount === 1) {
                  this.drawVerticalRoadText(mCtx, auxChars, auxX, 0, glyphH, cfg.edgeLineColor, -Math.PI * 0.5);
                } else if (isTwoWay) {
                  for (let lane = halfLanes; lane < laneCount; lane++) {
                    this.drawVerticalRoadText(mCtx, auxChars, auxX, -innerHalfW + (lane + 0.5) * laneWidth, glyphH, cfg.edgeLineColor, -Math.PI * 0.5);
                  }
                  for (let lane = 0; lane < halfLanes; lane++) {
                    this.drawVerticalRoadText(mCtx, auxChars, auxX, -innerHalfW + (lane + 0.5) * laneWidth, glyphH, cfg.edgeLineColor, Math.PI * 0.5);
                  }
                } else {
                  for (let lane = 0; lane < laneCount; lane++) {
                    this.drawVerticalRoadText(mCtx, auxChars, auxX, -innerHalfW + (lane + 0.5) * laneWidth, glyphH, cfg.edgeLineColor, -Math.PI * 0.5);
                  }
                }
              }
            }
          }
        }
      }

      // Sort line exclusion gaps so fillRectOutsideGaps splits lines cleanly
      extraLineGaps.sort((a, b) => a[0] - b[0]);

      if (cfg.edgeLineEnabled) {
        mCtx.fillStyle = cfg.edgeLineColor;
        const ew = cfg.edgeLineWidth;
        fillRectOutsideGaps(mCtx, -halfSpan, halfSpan, -innerHalfW - ew * 0.5, ew, cwHardwareGaps);
        fillRectOutsideGaps(mCtx, -halfSpan, halfSpan, innerHalfW - ew * 0.5, ew, cwHardwareGaps);
      }

      const drawDashedLine = (y: number, width: number, color: string, dashLen: number, pitch: number) => {
        const safePitch = Math.max(dashLen + 16, pitch);
        const off = ((scroll % safePitch) + safePitch) % safePitch;
        const startX = -Math.ceil(halfSpan / safePitch) * safePitch - safePitch + off;
        mCtx.fillStyle = color;
        for (let x = startX; x < halfSpan + safePitch; x += safePitch) {
          fillRectOutsideGaps(mCtx, x, x + dashLen, y - width * 0.5, width, extraLineGaps);
        }
      };

      const drawCenterMarking = (y: number) => {
        const cw = cfg.centerLineWidth;
        if (cfg.centerLineType === 'solid') {
          mCtx.fillStyle = cfg.centerLineColor;
          fillRectOutsideGaps(mCtx, -halfSpan, halfSpan, y - cw * 0.5, cw, extraLineGaps);
        } else if (cfg.centerLineType === 'dashed') {
          drawDashedLine(y, cw, cfg.centerLineColor, cfg.dashLength, cfg.dashPitch);
        } else if (cfg.centerLineType === 'double_yellow') {
          const doubleCol =
            cfg.centerLineColor.toLowerCase() === '#eceff3' || cfg.centerLineColor.toLowerCase() === '#eef1f5'
              ? '#eab308'
              : cfg.centerLineColor;
          const gap = Math.max(5, cw * 0.85);
          mCtx.fillStyle = doubleCol;
          fillRectOutsideGaps(mCtx, -halfSpan, halfSpan, y - gap * 0.5 - cw, cw, extraLineGaps);
          fillRectOutsideGaps(mCtx, -halfSpan, halfSpan, y + gap * 0.5, cw, extraLineGaps);
        }
      };

      if (laneCount === 1) {
        // One-way single lane: suppress center divider automatically so it never splits the lane or overlaps ◇
      } else if (laneCount === 2) {
        if (isTwoWay) {
          drawCenterMarking(0);
        } else if (cfg.centerLineType !== 'none') {
          // One-way 2-lane: auto-convert opposing divider (solid/double_yellow) into dashed white lane divider
          drawDashedLine(0, cfg.laneDividerWidth, cfg.laneDividerColor, cfg.dashLength, cfg.dashPitch);
        }
      } else if (laneCount === 3) {
        // One-way 3-lane: two symmetric dashed lane dividers
        for (let i = 1; i < 3; i++) {
          const y = -innerHalfW + i * laneWidth;
          drawDashedLine(y, cfg.laneDividerWidth, cfg.laneDividerColor, cfg.dashLength, cfg.dashPitch);
        }
      } else {
        // Two-way 4-lane (2+2): opposing center line + symmetric dashed lane dividers on both halves
        drawCenterMarking(0);
        drawDashedLine(-laneWidth, cfg.laneDividerWidth, cfg.laneDividerColor, cfg.dashLength, cfg.dashPitch);
        drawDashedLine(laneWidth, cfg.laneDividerWidth, cfg.laneDividerColor, cfg.dashLength, cfg.dashPitch);
      }
    };

    if (cfg.markingWear > 0.01) {
      const mCtx = this.markingsCtx;
      mCtx.save();
      mCtx.setTransform(1, 0, 0, 1, 0, 0);
      mCtx.clearRect(0, 0, this.markingsCanvas.width, this.markingsCanvas.height);
      mCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      mCtx.translate(w * 0.5, h * 0.5);
      mCtx.scale(zoom, zoom);
      mCtx.translate(cfg.offsetX, cfg.offsetY);
      mCtx.rotate(rad);
      mCtx.scale(linkScale, linkScale);
      mCtx.globalCompositeOperation = 'source-over';
      drawAllMarkings(mCtx);

      // True alpha-channel erasure across ALL markings (solid, dashed, double yellow, crosswalk, edge lines)
      const wearPattern = mCtx.createPattern(this.cache.wearCanvas, 'repeat');
      if (wearPattern) {
        mCtx.globalCompositeOperation = 'destination-out';
        const wm = new DOMMatrix().translate(scroll % WEAR_W, -WEAR_H * 0.5);
        wearPattern.setTransform(wm);
        mCtx.fillStyle = wearPattern;
        mCtx.fillRect(-halfSpan, -roadHalfW, halfSpan * 2, cfg.roadWidth);
      }
      mCtx.restore();

      // Blit eroded markings onto main canvas in identity screen space (preserving asphalt clip!)
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(this.markingsCanvas, 0, 0);
      ctx.restore();
    } else {
      drawAllMarkings(ctx);
    }

    // 8.5. Puddle Sky / Ambient / Streetlight Reflection Glaze (sits delicately over road & submerged paint)
    if (hasPuddles && cfg.puddleReflection > 0.01) {
      const pRefPat = ctx.createPattern(this.cache.puddleReflectCanvas, 'repeat');
      if (pRefPat) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, 0.55 + sunSoft * 0.65);
        const m = new DOMMatrix()
          .translate(scroll % PUDDLE_DRAW_W, -PUDDLE_DRAW_H * 0.5)
          .scale(puddleScaleX, puddleScaleY);
        pRefPat.setTransform(m);
        ctx.fillStyle = pRefPat;
        ctx.fillRect(-halfSpan, -roadHalfW, halfSpan * 2, cfg.roadWidth);
        ctx.restore();
      }

      // Soft directional sun glint across puddles (angle + color + gentle clamp)
      if (sunSoft > 0.08) {
        const sunLocalCos = Math.cos(sunRad - rad);
        const sunLocalSin = Math.sin(sunRad - rad);
        const glintGrad = ctx.createLinearGradient(
          -sunLocalCos * halfSpan * 0.45,
          -sunLocalSin * roadHalfW,
          sunLocalCos * halfSpan * 0.45,
          sunLocalSin * roadHalfW
        );
        const gAlpha = Math.min(0.18, cfg.puddleAmount * cfg.puddleReflection * sunSoft * 0.22);
        glintGrad.addColorStop(0, `rgba(${sunRgb.r}, ${sunRgb.g}, ${sunRgb.b}, ${gAlpha.toFixed(3)})`);
        glintGrad.addColorStop(0.55, `rgba(${sunRgb.r}, ${sunRgb.g}, ${sunRgb.b}, ${(gAlpha * 0.18).toFixed(3)})`);
        glintGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = glintGrad;
        ctx.fillRect(-halfSpan, -roadHalfW, halfSpan * 2, cfg.roadWidth);
      }
    }

    // 8.75. Raindrop Ripples & Micro Splashes on Road Surface (scrolling with car speed)
    if (activeRain > 0.01) {
      this.drawRainRipples(ctx, roadHalfW, activeRain, effectiveWetness, cfg.puddleAmount, sunRgb, sunSoft);
    }

    // 9. Debris / Dust / Fallen Leaves near both shoulders
    if (cfg.debrisIntensity > 0.02) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, cfg.debrisIntensity);
      const debrisPat = ctx.createPattern(this.cache.debrisCanvas, 'repeat');
      if (debrisPat) {
        const mTop = new DOMMatrix().translate(scroll % DEBRIS_W, -roadHalfW);
        debrisPat.setTransform(mTop);
        ctx.fillStyle = debrisPat;
        ctx.fillRect(-halfSpan, -roadHalfW, halfSpan * 2, Math.min(DEBRIS_H, roadHalfW * 0.85));

        const mBot = new DOMMatrix().translate((scroll + 317) % DEBRIS_W, -roadHalfW);
        ctx.save();
        ctx.scale(1, -1);
        debrisPat.setTransform(mBot);
        ctx.fillStyle = debrisPat;
        ctx.fillRect(-halfSpan, -roadHalfW, halfSpan * 2, Math.min(DEBRIS_H, roadHalfW * 0.85));
        ctx.restore();
      }
      ctx.restore();
    }

    ctx.restore(); // end asphalt clip

    // 9.5. Progressive Snow Accumulation Blanket (suppressed in rain mode for clean separation)
    const snowAcc =
      cfg.weatherMode === 'rain' ? 0 : Math.max(0, Math.min(1, cfg.snowAccumulation ?? 0));
    if (snowAcc > 0.01) {
      this.drawSnowAccumulation(ctx, halfSpan, roadHalfW, scroll, snowAcc, sunRgb, sunSoft);
    }

    // 10. Shoulder Hardware (Concrete Curb + Barrier-Free Drop & Tactile Paving, Gutters/Grates, W-beam Guardrail w/ Crosswalk Gaps)
    this.drawShoulders(
      ctx,
      halfSpan,
      roadHalfW,
      scroll,
      cfg.shoulderStyle,
      snowAcc,
      effectiveWetness,
      sunRad,
      rad,
      sunSoft,
      sunRgb,
      cwHardwareGaps
    );

    // 10.25. Top-Down Pedestrians (sidewalks + crosswalks, umbrellas in rain, synced with signal phase)
    if (cfg.showPedestrians && cfg.pedestrianDensity > 0.01) {
      this.drawPedestrians(
        ctx,
        halfSpan,
        roadHalfW,
        scroll,
        cfg,
        cwCenters,
        cwW,
        activeLightPhase,
        activeRain,
        activeSnow,
        snowAcc,
        sunRad,
        rad,
        sunSoft
      );
    }

    // 10.5. Roadside Structures (Cached Botanical Trees up to 5x, Blooming Flowerbeds, Utility Poles/Wires/Cabinets/Streetlights)
    if (cfg.showTrees || cfg.showShrubs || cfg.showUtilities) {
      this.drawRoadsideStructures(
        ctx,
        halfSpan,
        roadHalfW,
        scroll,
        cfg,
        snowAcc,
        effectiveWetness,
        sunRad,
        rad,
        sunEffective,
        sunSoft,
        sunRgb,
        cwHardwareGaps
      );
    }

    // 10.75. Overhead Traffic Lights (near crosswalks or periodic interval)
    if (cfg.showTrafficLights) {
      this.drawTrafficLights(
        ctx,
        halfSpan,
        roadHalfW,
        scroll,
        cfg,
        cwCenters,
        cwW,
        activeLightPhase,
        snowAcc,
        effectiveWetness,
        sunRad,
        rad,
        sunSoft,
        sunRgb
      );
    }

    // 11. Speed-Linked Motion Streaks / Shoulder Speed Lines (die down naturally when stopped at red light)
    if (cfg.motionStreaksIntensity > 0.02 && this.currentSpeed > 40) {
      const speedNorm = Math.min(1, (this.currentSpeed - 40) / 1100);
      const masterAlpha = speedNorm * cfg.motionStreaksIntensity;
      ctx.lineCap = 'round';
      for (const s of this.streaks) {
        const travel = (this.streakTime * s.speedMul) % (halfSpan * 2.2);
        const rawX = s.xFrac * (halfSpan * 2.2) + travel;
        const x = ((rawX % (halfSpan * 2.2)) + halfSpan * 2.2) % (halfSpan * 2.2) - halfSpan * 1.1;
        const y = s.isShoulder ? s.side * (roadHalfW + s.yOffset) : s.yOffset * roadHalfW * 1.85;
        const len = s.len * (0.45 + speedNorm * 1.35);

        ctx.strokeStyle = s.isShoulder
          ? `rgba(226, 232, 240, ${(s.alpha * masterAlpha).toFixed(3)})`
          : `rgba(255, 255, 255, ${(s.alpha * masterAlpha * 0.7).toFixed(3)})`;
        ctx.lineWidth = s.width;
        ctx.beginPath();
        ctx.moveTo(x - len, y);
        ctx.lineTo(x, y);
        ctx.stroke();
      }
    }

    ctx.restore(); // end road rotation/translation

    // 11.25. Weather-Linked Automatic Vehicle Trail (sunny=none, cloudy=subtle tire track, rain=spray, snow=ruts)
    if (cfg.showVehicleTrail && (cfg.trailIntensity ?? 0) > 0.01 && cfg.weatherMode !== 'sunny') {
      const snowTrailW =
        cfg.weatherMode === 'snow'
          ? Math.min(1, Math.max(snowAcc * 1.15, activeSnow * 0.65))
          : 0;
      const shouldDraw =
        cfg.weatherMode === 'cloudy' ||
        (cfg.weatherMode === 'rain' && activeRain > 0.01) ||
        (cfg.weatherMode === 'snow' && snowTrailW > 0.02);
      if (shouldDraw) {
        ctx.save();
        ctx.translate(cfg.guideOffsetX, cfg.guideOffsetY);
        ctx.rotate(rad);
        this.drawVehicleTrail(
          ctx,
          cfg,
          diag * 0.75,
          scroll * linkScale,
          activeRain,
          snowTrailW,
          snowAcc,
          sunRgb,
          sunSoft
        );
        ctx.restore();
      }
    }

    // 11.5. Airborne Precipitation (Rain streaks OR Snowflakes synced with cameraZoom and travel angle)
    if (activeRain > 0.01 || activeSnow > 0.01) {
      const viewHalfW = (w / zoom) * 0.58;
      const viewHalfH = (h / zoom) * 0.58;
      const viewDiagHalf = Math.hypot(viewHalfW, viewHalfH);

      ctx.save();
      ctx.rotate(rad);
      if (activeRain > 0.01) {
        this.drawRainStreaks(ctx, viewDiagHalf, activeRain, this.currentSpeed, sunRgb, sunSoft);
      } else if (activeSnow > 0.01) {
        this.drawSnowFlakes(ctx, viewDiagHalf, activeSnow, sunRgb, sunSoft);
      }
      ctx.restore();
    }

    // 12. Vehicle Alignment Guide Frame & Center Axis (inside same camera zoom space)
    if (cfg.showGuide) {
      ctx.save();
      ctx.translate(cfg.guideOffsetX, cfg.guideOffsetY);
      ctx.rotate(rad);
      this.drawVehicleGuide(ctx, cfg, isGuideActive, activeCornerIndex);
      ctx.restore();
    }

    ctx.restore(); // end camera zoom transform

    // 12.5. Screen-Space Directional Sunlight Illumination & Tone Balance (soft-clamped to avoid whiteout)
    this.drawSunlightPass(ctx, w, h, sunRaw, sunSoft, sunRgb, sunRad);

    // 13. Subtle Screen-Space Vignette for studio tabletop framing
    if (cfg.vignetteIntensity > 0.01) {
      const maxR = Math.hypot(w, h) * 0.62;
      const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, maxR * 0.34, w * 0.5, h * 0.5, maxR);
      vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vig.addColorStop(0.68, `rgba(0, 0, 0, ${(cfg.vignetteIntensity * 0.25).toFixed(3)})`);
      vig.addColorStop(1, `rgba(0, 0, 0, ${(cfg.vignetteIntensity * 0.82).toFixed(3)})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.restore();
  }

  private drawRainRipples(
    ctx: CanvasRenderingContext2D,
    roadHalfW: number,
    activeRain: number,
    effectiveWetness: number,
    puddleAmount: number,
    sunRgb: RgbColor,
    sunSoft: number
  ): void {
    const count = Math.max(8, Math.round(activeRain * RIPPLE_POOL_SIZE));
    const rippleRgb = mixRgb(WHITE_RGB, sunRgb, 0.25 + sunSoft * 0.4);
    const moistureBoost = 0.65 + effectiveWetness * 0.45 + puddleAmount * 0.45;
    const baseAlpha = Math.min(0.62, (0.2 + activeRain * 0.22) * moistureBoost * (0.55 + sunSoft * 0.55));

    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      const rp = this.ripples[i];
      const t = rp.age / rp.life;
      if (t < 0 || t > 1) continue;

      const x = rp.worldX;
      const y = rp.yNorm * roadHalfW;
      const easeOut = 1 - Math.pow(1 - t, 2.2);
      const radius = 1.6 + easeOut * rp.maxR;
      const fade = Math.pow(1 - t, 1.45);
      const alpha = baseAlpha * fade;

      ctx.strokeStyle = `rgba(${rippleRgb.r}, ${rippleRgb.g}, ${rippleRgb.b}, ${alpha.toFixed(3)})`;
      ctx.lineWidth = Math.max(0.75, 1.5 - t * 0.65);
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.stroke();

      if (rp.ringCount === 2 && t > 0.14) {
        const innerT = (t - 0.14) / 0.86;
        const innerR = 1.0 + (1 - Math.pow(1 - innerT, 2)) * (rp.maxR * 0.62);
        const innerAlpha = alpha * 0.58 * (1 - innerT * 0.4);
        ctx.strokeStyle = `rgba(${rippleRgb.r}, ${rippleRgb.g}, ${rippleRgb.b}, ${innerAlpha.toFixed(3)})`;
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.arc(x, y, innerR, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Brief micro splash crown highlight near impact (first 26% of ripple life)
      if (t < 0.26) {
        const splashFade = (1 - t / 0.26) * Math.min(0.85, baseAlpha * 1.45);
        ctx.fillStyle = `rgba(${rippleRgb.r}, ${rippleRgb.g}, ${rippleRgb.b}, ${splashFade.toFixed(3)})`;
        const spread = 2 + (t / 0.26) * 7.5;
        for (let s = 0; s < 3; s++) {
          const ang = rp.splashSeed + s * 2.094;
          ctx.beginPath();
          ctx.arc(x + Math.cos(ang) * spread, y + Math.sin(ang) * spread, 1.05, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  private drawRainStreaks(
    ctx: CanvasRenderingContext2D,
    spanHalf: number,
    activeRain: number,
    speed: number,
    sunRgb: RgbColor,
    sunSoft: number
  ): void {
    const count = Math.max(12, Math.round(activeRain * RAIN_STREAK_POOL_SIZE));
    const dropRgb = mixRgb(WHITE_RGB, sunRgb, 0.22 + sunSoft * 0.28);
    // Keep airborne streaks subtle so miniature car photography stays clean
    const masterAlpha = Math.min(0.34, (0.1 + activeRain * 0.2) * (0.65 + sunSoft * 0.45));
    const speedLenMul = 0.75 + Math.min(1.5, speed / 950);
    const slantX = 0.42 + Math.min(0.65, speed / 1200);
    const slantY = 0.9;
    const norm = Math.hypot(slantX, slantY);
    const ux = slantX / norm;
    const uy = slantY / norm;

    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      const st = this.rainStreaks[i];
      const x = st.x * spanHalf;
      const y = st.y * spanHalf;
      const len = st.len * speedLenMul;
      ctx.strokeStyle = `rgba(${dropRgb.r}, ${dropRgb.g}, ${dropRgb.b}, ${(st.alpha * masterAlpha).toFixed(3)})`;
      ctx.lineWidth = st.width;
      ctx.beginPath();
      ctx.moveTo(x - ux * len, y - uy * len);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawSnowFlakes(
    ctx: CanvasRenderingContext2D,
    spanHalf: number,
    activeSnow: number,
    sunRgb: RgbColor,
    sunSoft: number
  ): void {
    const count = Math.max(14, Math.round(activeSnow * SNOW_POOL_SIZE));
    const flakeRgb = mixRgb(WHITE_RGB, sunRgb, 0.16 + sunSoft * 0.2);
    const masterAlpha = Math.min(0.86, 0.36 + activeSnow * 0.48);

    ctx.save();
    for (let i = 0; i < count; i++) {
      const fl = this.snowFlakes[i];
      const sway = Math.sin(this.weatherTime * fl.driftFreq + fl.phase) * fl.driftAmp;
      const x = (fl.x + sway * 0.4) * spanHalf;
      const y = (fl.y + sway) * spanHalf;
      const r = fl.radius * (0.78 + activeSnow * 0.28);
      const a = fl.alpha * masterAlpha * (0.72 + sunSoft * 0.35);

      ctx.fillStyle = `rgba(${flakeRgb.r}, ${flakeRgb.g}, ${flakeRgb.b}, ${Math.min(0.92, a).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawSunlightPass(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    sunRaw: number,
    sunSoft: number,
    sunRgb: RgbColor,
    sunRad: number
  ): void {
    ctx.save();

    // 1. Uniform dim when sunIntensity < 1.0 (keeps low-light / overcast moods authentic)
    if (sunRaw < 0.99) {
      const dimAlpha = (1 - sunRaw) * 0.44;
      ctx.fillStyle = `rgba(6, 9, 15, ${dimAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    }

    // 2. Gentle directional sunlight gradient angled by sunAngleDeg (0° = Left)
    // Screen coordinates: cos(0) = -1 so 0° places sun on the LEFT edge.
    const dirX = -Math.cos(sunRad);
    const dirY = -Math.sin(sunRad);
    const halfDiag = Math.hypot(w, h) * 0.55;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const sx = cx + dirX * halfDiag;
    const sy = cy + dirY * halfDiag;
    const ex = cx - dirX * halfDiag;
    const ey = cy - dirY * halfDiag;

    if (sunSoft > 0.02) {
      // Soft warm/cool colored sunlight sheen capped well below white-out
      const keyAlpha = Math.min(0.18, sunSoft * 0.21);
      const shadeAlpha = Math.min(0.24, sunSoft * 0.22);
      const lGrad = ctx.createLinearGradient(sx, sy, ex, ey);
      lGrad.addColorStop(0, `rgba(${sunRgb.r}, ${sunRgb.g}, ${sunRgb.b}, ${keyAlpha.toFixed(3)})`);
      lGrad.addColorStop(0.42, `rgba(${sunRgb.r}, ${sunRgb.g}, ${sunRgb.b}, ${(keyAlpha * 0.24).toFixed(3)})`);
      lGrad.addColorStop(0.75, `rgba(6, 8, 13, ${(shadeAlpha * 0.42).toFixed(3)})`);
      lGrad.addColorStop(1, `rgba(4, 6, 10, ${shadeAlpha.toFixed(3)})`);
      ctx.fillStyle = lGrad;
      ctx.fillRect(0, 0, w, h);

      // Gentle radial specular glow toward sun direction (screen blend, softly clamped)
      if (sunRaw > 0.35) {
        const extraBloom = Math.min(0.12, Math.max(0, (sunRaw - 0.35) / 1.65) * 0.11);
        const rGrad = ctx.createRadialGradient(
          cx + dirX * w * 0.48,
          cy + dirY * h * 0.48,
          0,
          cx + dirX * w * 0.48,
          cy + dirY * h * 0.48,
          Math.max(w, h) * 0.78
        );
        rGrad.addColorStop(0, `rgba(${sunRgb.r}, ${sunRgb.g}, ${sunRgb.b}, ${extraBloom.toFixed(3)})`);
        rGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = rGrad;
        ctx.fillRect(0, 0, w, h);
      }
    }

    ctx.restore();
  }

  private drawSnowAccumulation(
    ctx: CanvasRenderingContext2D,
    halfSpan: number,
    roadHalfW: number,
    scroll: number,
    snowAcc: number,
    sunRgb: RgbColor,
    sunSoft: number
  ): void {
    const snowPat = ctx.createPattern(this.cache.snowCanvas, 'repeat');
    const vergeAlpha = Math.min(0.985, Math.pow(snowAcc, 0.72) * 1.15);
    const roadAlpha = Math.min(0.97, Math.pow(Math.max(0, snowAcc - 0.04) / 0.96, 1.08) * 0.98);
    // Slight warm/cool ambient tint over thick snow matching sunlight color without dulling pure white look
    const tint = mixRgb({ r: 246, g: 249, b: 253 }, sunRgb, 0.08 + sunSoft * 0.14);

    ctx.save();

    if (snowPat) {
      const sm = new DOMMatrix().translate(scroll % SNOW_SIZE, -SNOW_SIZE * 0.5);
      snowPat.setTransform(sm);

      // Outer verges & sidewalks accumulate snow faster and thicker
      if (vergeAlpha > 0.01) {
        ctx.globalAlpha = vergeAlpha;
        ctx.fillStyle = snowPat;
        ctx.fillRect(-halfSpan, -halfSpan, halfSpan * 2, halfSpan - roadHalfW + 2);
        ctx.fillRect(-halfSpan, roadHalfW - 2, halfSpan * 2, halfSpan - roadHalfW + 2);
      }

      // Main carriageway, markings, cracks & puddles
      if (roadAlpha > 0.01) {
        ctx.globalAlpha = roadAlpha;
        ctx.fillStyle = snowPat;
        ctx.fillRect(-halfSpan, -roadHalfW, halfSpan * 2, roadHalfW * 2);
      }
    }

    // Extra snowy bank drifting in from both road edges at light-to-medium accumulation
    const edgeBankAlpha = Math.min(0.92, snowAcc * 1.25);
    const bankDepth = Math.min(roadHalfW, 44 + snowAcc * (roadHalfW * 0.95));
    const topGrad = ctx.createLinearGradient(0, -roadHalfW, 0, -roadHalfW + bankDepth);
    topGrad.addColorStop(0, `rgba(${tint.r}, ${tint.g}, ${tint.b}, ${edgeBankAlpha.toFixed(3)})`);
    topGrad.addColorStop(1, `rgba(${tint.r}, ${tint.g}, ${tint.b}, 0)`);
    ctx.globalAlpha = 1;
    ctx.fillStyle = topGrad;
    ctx.fillRect(-halfSpan, -roadHalfW, halfSpan * 2, bankDepth);

    const botGrad = ctx.createLinearGradient(0, roadHalfW, 0, roadHalfW - bankDepth);
    botGrad.addColorStop(0, `rgba(${tint.r}, ${tint.g}, ${tint.b}, ${edgeBankAlpha.toFixed(3)})`);
    botGrad.addColorStop(1, `rgba(${tint.r}, ${tint.g}, ${tint.b}, 0)`);
    ctx.fillStyle = botGrad;
    ctx.fillRect(-halfSpan, roadHalfW - bankDepth, halfSpan * 2, bankDepth);

    // Near maximum (0.78..1.0), blend smoothly into an almost pure-white snow blanket
    if (snowAcc > 0.72) {
      const whiteout = Math.min(0.76, Math.pow((snowAcc - 0.72) / 0.28, 1.35) * 0.76);
      ctx.fillStyle = `rgba(${Math.min(255, tint.r + 4)}, ${Math.min(255, tint.g + 4)}, ${Math.min(255, tint.b + 2)}, ${whiteout.toFixed(3)})`;
      ctx.fillRect(-halfSpan, -halfSpan, halfSpan * 2, halfSpan * 2);
    }

    ctx.restore();
  }

  private drawVehicleTrail(
    ctx: CanvasRenderingContext2D,
    cfg: RoadConfig,
    spanBack: number,
    scroll: number,
    rainWeight: number,
    snowWeight: number,
    snowAcc: number,
    sunRgb: RgbColor,
    sunSoft: number
  ): void {
    const intensity = Math.max(0, Math.min(1, cfg.trailIntensity ?? 0.78));
    const gScale = Math.max(0.5, Math.min(5.0, cfg.guideScale ?? 1));
    const gl = cfg.guideLength * gScale;
    const gw = cfg.guideWidth * gScale;
    const hl = gl * 0.5;
    const trackHalfW = gw * 0.36;
    const frontX = -hl * 0.42;
    const rearX = hl * 0.52;
    const rutW = Math.max(10, Math.min(34, gw * 0.165));
    const speedNorm = Math.min(1, Math.max(0, this.currentSpeed) / 900);

    ctx.save();

    // 0. Cloudy mode: restrained rubber tire tracks & soft ambient contact shadow only
    if (cfg.weatherMode === 'cloudy') {
      const cAlpha = Math.min(0.42, intensity * 0.34);
      for (const side of [-1, 1]) {
        const ty = side * trackHalfW;
        const cGrad = ctx.createLinearGradient(frontX, 0, rearX + spanBack * 0.55, 0);
        cGrad.addColorStop(0, `rgba(10, 12, 16, ${cAlpha.toFixed(3)})`);
        cGrad.addColorStop(0.55, `rgba(10, 12, 16, ${(cAlpha * 0.48).toFixed(3)})`);
        cGrad.addColorStop(1, 'rgba(10, 12, 16, 0)');
        ctx.fillStyle = cGrad;
        ctx.fillRect(frontX, ty - rutW * 0.48, spanBack * 0.6, rutW * 0.96);
      }
      // Subtle underbody ground contact shadow
      const shGrad = ctx.createRadialGradient(0, 0, gw * 0.14, 0, 0, gl * 0.62);
      shGrad.addColorStop(0, `rgba(4, 6, 10, ${(cAlpha * 0.42).toFixed(3)})`);
      shGrad.addColorStop(1, 'rgba(4, 6, 10, 0)');
      ctx.fillStyle = shGrad;
      ctx.fillRect(-hl * 1.1, -gw * 0.62, gl * 1.2, gw * 1.24);
      ctx.restore();
      return;
    }

    // 1. Snow Tire Ruts (carved dual tracks trailing backward from vehicle guide)
    if (snowWeight > 0.05) {
      const rutAlpha = Math.min(0.9, snowWeight * intensity * 0.88);
      // Darker asphalt/slush peek at moderate snow, cool icy blue-grey trough on thick white snow
      const troughRgb = mixRgb({ r: 44, g: 50, b: 60 }, { r: 158, g: 174, b: 194 }, Math.min(1, snowAcc * 1.1));
      const bermRgb = mixRgb({ r: 242, g: 247, b: 252 }, sunRgb, 0.08 + sunSoft * 0.12);

      for (const side of [-1, 1]) {
        const ty = side * trackHalfW;
        // Soft pushed-up snow ridges along both edges of the carved tire rut
        ctx.fillStyle = `rgba(${bermRgb.r}, ${bermRgb.g}, ${bermRgb.b}, ${Math.min(0.92, rutAlpha * 0.92).toFixed(3)})`;
        ctx.fillRect(frontX, ty - rutW * 0.86, spanBack, rutW * 0.34);
        ctx.fillRect(frontX, ty + rutW * 0.52, spanBack, rutW * 0.34);

        // Recessed cool-shadowed compacted rut trough fading softly far behind
        const rGrad = ctx.createLinearGradient(rearX, 0, rearX + spanBack * 0.85, 0);
        rGrad.addColorStop(0, `rgba(${troughRgb.r}, ${troughRgb.g}, ${troughRgb.b}, ${rutAlpha.toFixed(3)})`);
        rGrad.addColorStop(0.55, `rgba(${troughRgb.r}, ${troughRgb.g}, ${troughRgb.b}, ${(rutAlpha * 0.84).toFixed(3)})`);
        rGrad.addColorStop(1, `rgba(${troughRgb.r}, ${troughRgb.g}, ${troughRgb.b}, ${(rutAlpha * 0.28).toFixed(3)})`);
        ctx.fillStyle = rGrad;
        ctx.fillRect(frontX, ty - rutW * 0.5, spanBack, rutW);

        // Inner tire shadow line for crisp depth
        ctx.fillStyle = `rgba(38, 48, 62, ${(rutAlpha * 0.36).toFixed(3)})`;
        ctx.fillRect(frontX, ty - rutW * 0.22, spanBack * 0.92, rutW * 0.44);

        // Scrolling tire tread marks inside rut synced with road scrollPos
        const treadPitch = Math.max(16, rutW * 0.95);
        const treadOff = ((scroll % treadPitch) + treadPitch) % treadPitch;
        ctx.fillStyle = `rgba(28, 36, 48, ${(rutAlpha * 0.38).toFixed(3)})`;
        for (let tx = rearX + treadOff; tx < rearX + spanBack * 0.8; tx += treadPitch) {
          ctx.fillRect(tx, ty - rutW * 0.42, Math.max(2.5, treadPitch * 0.24), rutW * 0.84);
        }

        // Kicked-up snow powder puffs flying off rear wheel while moving
        if (this.currentSpeed > 18) {
          const puffCount = 8;
          for (let p = 0; p < puffCount; p++) {
            const phase = ((this.weatherTime * (1.2 + speedNorm * 1.8) + p / puffCount + (side > 0 ? 0.37 : 0)) % 1);
            const px = rearX + phase * (70 + speedNorm * 230) * gScale;
            const spread = (Math.sin(p * 3.7 + side) * 0.5 + side * 0.16) * (6 + phase * 34) * gScale;
            const pr = (4 + phase * 18) * gScale * (0.75 + snowWeight * 0.35);
            const pa = (1 - phase) * (1 - phase) * rutAlpha * (0.34 + speedNorm * 0.26);
            ctx.fillStyle = `rgba(${bermRgb.r}, ${bermRgb.g}, ${bermRgb.b}, ${pa.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(px, ty + spread, pr, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    // 2. Rain Rooster-Tail Spray, Mist Plumes & Rear Wake Ripples
    if (rainWeight > 0.03) {
      const sprayRgb = mixRgb({ r: 222, g: 232, b: 245 }, sunRgb, 0.22 + sunSoft * 0.34);
      const sprayAlpha = Math.min(0.72, rainWeight * intensity * (0.42 + speedNorm * 0.55));
      const sprayLen = (110 + speedNorm * 380) * gScale * (0.7 + rainWeight * 0.45);

      for (const side of [-1, 1]) {
        const ty = side * trackHalfW;
        // Faint tire wet wake track running all the way back
        const wGrad = ctx.createLinearGradient(frontX, 0, rearX + spanBack * 0.72, 0);
        wGrad.addColorStop(0, `rgba(18, 26, 38, ${(sprayAlpha * 0.38).toFixed(3)})`);
        wGrad.addColorStop(0.5, `rgba(18, 26, 38, ${(sprayAlpha * 0.2).toFixed(3)})`);
        wGrad.addColorStop(1, 'rgba(18, 26, 38, 0)');
        ctx.fillStyle = wGrad;
        ctx.fillRect(frontX, ty - rutW * 0.52, spanBack * 0.75, rutW * 1.04);

        // Tapered V-shaped rooster-tail spray plume behind rear tire
        const spreadEnd = (26 + speedNorm * 34) * gScale;
        const pGrad = ctx.createLinearGradient(rearX, ty, rearX + sprayLen, ty);
        pGrad.addColorStop(0, `rgba(${sprayRgb.r}, ${sprayRgb.g}, ${sprayRgb.b}, ${(sprayAlpha * 0.62).toFixed(3)})`);
        pGrad.addColorStop(0.38, `rgba(${sprayRgb.r}, ${sprayRgb.g}, ${sprayRgb.b}, ${(sprayAlpha * 0.32).toFixed(3)})`);
        pGrad.addColorStop(1, `rgba(${sprayRgb.r}, ${sprayRgb.g}, ${sprayRgb.b}, 0)`);
        ctx.fillStyle = pGrad;
        ctx.beginPath();
        ctx.moveTo(rearX - 4, ty - rutW * 0.32);
        ctx.lineTo(rearX + sprayLen, ty - spreadEnd);
        ctx.lineTo(rearX + sprayLen, ty + spreadEnd);
        ctx.lineTo(rearX - 4, ty + rutW * 0.32);
        ctx.closePath();
        ctx.fill();

        // Fine animated spray streaks shooting backward from rear tires
        ctx.strokeStyle = `rgba(${sprayRgb.r}, ${sprayRgb.g}, ${sprayRgb.b}, ${(sprayAlpha * 0.78).toFixed(3)})`;
        ctx.lineCap = 'round';
        for (let k = 0; k < 6; k++) {
          const ph = ((this.weatherTime * (2.6 + speedNorm * 2.2) + k * 0.17 + (side > 0 ? 0.5 : 0)) % 1);
          const x0 = rearX + ph * sprayLen * 0.78;
          const len = (18 + speedNorm * 44) * (0.65 + (1 - ph) * 0.55) * gScale;
          const fan = ((k % 3) - 1) * (6 + ph * 22) * gScale;
          ctx.lineWidth = Math.max(0.8, (1.8 - ph * 1.1) * Math.min(1.5, gScale));
          ctx.beginPath();
          ctx.moveTo(x0, ty + fan * 0.55);
          ctx.lineTo(x0 + len, ty + fan);
          ctx.stroke();
        }
      }

      // Subtle wake ripple arcs fanning behind vehicle rear bumper
      ctx.lineWidth = 1.25;
      for (let r = 0; r < 5; r++) {
        const ph = ((this.weatherTime * (1.1 + speedNorm * 1.4) + r * 0.2) % 1);
        const rx = rearX + ph * sprayLen * 0.85;
        const rySpan = (trackHalfW + ph * (28 + speedNorm * 42) * gScale);
        const ra = (1 - ph) * sprayAlpha * 0.42;
        ctx.strokeStyle = `rgba(${sprayRgb.r}, ${sprayRgb.g}, ${sprayRgb.b}, ${ra.toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(rx + 10 * gScale, -rySpan);
        ctx.quadraticCurveTo(rx - 14 * gScale, 0, rx + 10 * gScale, rySpan);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private drawRoadsideStructures(
    ctx: CanvasRenderingContext2D,
    halfSpan: number,
    roadHalfW: number,
    scroll: number,
    cfg: RoadConfig,
    snowAcc: number,
    effectiveWetness: number,
    sunRad: number,
    roadRad: number,
    sunRaw: number,
    sunSoft: number,
    sunRgb: RgbColor,
    cwHardwareGaps: Array<[number, number]> = []
  ): void {
    const style = cfg.shoulderStyle;
    const shoulderClear =
      style === 'both' ? 54 : style === 'guardrail' ? 36 : style === 'curb' ? 28 : 14;
    const baseOut = roadHalfW + shoulderClear + Math.max(0, Math.min(420, cfg.roadsideOffset ?? 46));
    const isInGap = (wx: number, pad = 10) =>
      cwHardwareGaps.some(([g0, g1]) => wx > g0 - pad && wx < g1 + pad);

    // Directional cast shadow vector away from sunlight angle in road-local coordinates
    const shDirX = Math.cos(sunRad - roadRad);
    const shDirY = Math.sin(sunRad - roadRad);
    const shAlpha = Math.min(0.46, 0.14 + sunSoft * 0.3);
    const treeSprites = this.cache.treeSprites;
    const shrubSprites = this.cache.shrubSprites;
    const wetDarken = Math.min(0.28, effectiveWetness * 0.24);
    const snowTint = mixRgb({ r: 245, g: 249, b: 254 }, sunRgb, 0.08 + sunSoft * 0.12);

    ctx.save();

    // 1. Flowerbeds / Ornamental Shrubs (cached granular foliage + multi-color blossom sprites)
    if (cfg.showShrubs && shrubSprites.length > 0) {
      const interval = Math.max(90, cfg.shrubInterval);
      const sz = Math.max(0.5, Math.min(6.0, cfg.shrubSize));
      const startSlot = Math.floor((-halfSpan - interval - scroll) / interval);
      const endSlot = Math.ceil((halfSpan + interval - scroll) / interval);

      for (const side of [-1, 1]) {
        const seedBase = side < 0 ? 1103 : 2207;
        for (let slot = startSlot; slot <= endSlot; slot++) {
          const h = slotHash(slot, seedBase);
          if (h < 0.24) continue;
          const wx = slot * interval + scroll + (slotHash(slot, seedBase + 13) - 0.5) * interval * 0.24;
          const scaleVar = (0.78 + slotHash(slot, seedBase + 41) * 0.48) * sz;
          const drawSize = 58 * scaleVar;
          const cullPad = 120 + drawSize * 0.6;
          if (wx < -halfSpan - cullPad || wx > halfSpan + cullPad) continue;
          if (isInGap(wx, drawSize * 0.28 + 8)) continue;
          const wy = side * (baseOut + 8 * Math.min(1.6, sz) + (slotHash(slot, seedBase + 29) - 0.5) * 8);
          const rot = slotHash(slot, seedBase + 53) * Math.PI * 2;
          const sprite = shrubSprites[Math.abs(slot * 7 + (side > 0 ? 1 : 0)) % shrubSprites.length];

          // Soft directional ground shadow
          ctx.save();
          ctx.globalAlpha = shAlpha * 0.78;
          ctx.translate(wx + shDirX * 8 * scaleVar, wy + shDirY * 8 * scaleVar);
          ctx.rotate(rot);
          ctx.drawImage(sprite.shadowCanvas, -drawSize * 0.52, -drawSize * 0.52, drawSize * 1.04, drawSize * 1.04);
          ctx.restore();

          // Cached soil rim + dense leaf cluster + multi-color blossom body
          ctx.save();
          ctx.translate(wx, wy);
          ctx.rotate(rot);
          ctx.drawImage(sprite.baseCanvas, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);
          if (wetDarken > 0.02) {
            ctx.globalAlpha = wetDarken;
            ctx.drawImage(sprite.shadowCanvas, -drawSize * 0.46, -drawSize * 0.46, drawSize * 0.92, drawSize * 0.92);
          }
          ctx.restore();

          // Sunlit leaf & petal highlight flecks shifted delicately toward sun
          if (sunSoft > 0.04) {
            ctx.save();
            ctx.globalAlpha = Math.min(0.92, 0.35 + sunSoft * 0.65);
            ctx.translate(wx - shDirX * 2.2 * scaleVar, wy - shDirY * 2.2 * scaleVar);
            ctx.rotate(rot);
            ctx.drawImage(sprite.highlightCanvas, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);
            ctx.restore();
          }

          // Irregular foliage-conforming snow cap
          if (snowAcc > 0.07) {
            const sa = Math.min(0.96, Math.pow((snowAcc - 0.05) / 0.95, 0.85) * 1.08);
            const sMul = 0.72 + snowAcc * 0.32;
            ctx.save();
            ctx.globalAlpha = sa;
            ctx.translate(wx - shDirX * 1.2, wy - shDirY * 1.2);
            ctx.rotate(rot);
            ctx.drawImage(sprite.snowCanvas, -drawSize * 0.5 * sMul, -drawSize * 0.5 * sMul, drawSize * sMul, drawSize * sMul);
            ctx.restore();
          }
        }
      }
    }

    // 2. Utility Fixtures (Detailed Concrete Poles + Sagging Wires & Shadows / Cabinets / LED Streetlights)
    if (cfg.showUtilities) {
      const interval = Math.max(260, cfg.utilityInterval);
      const sz = Math.max(0.5, Math.min(5.0, cfg.utilitySize));
      const startSlot = Math.floor((-halfSpan - interval - scroll) / interval);
      const endSlot = Math.ceil((halfSpan + interval - scroll) / interval);
      const wireShadowOffX = shDirX * 24 * Math.min(2.2, sz);
      const wireShadowOffY = shDirY * 24 * Math.min(2.2, sz);

      // Anchor utility poles, transformers, cabinets & wires tightly to road/sidewalk edge
      // so enlarging trees (up to 8.0x) or pushing roadsideOffset outward never drifts wires away
      const poleOut = roadHalfW + shoulderClear + Math.min(34, Math.max(8, (cfg.roadsideOffset ?? 46) * 0.35));

      for (const side of [-1, 1]) {
        const poleY = side * (poleOut + 12 * Math.min(1.8, sz));
        const wirePositions: number[] = [];

        for (let slot = startSlot; slot <= endSlot; slot++) {
          const wx = slot * interval + scroll;
          if (wx < -halfSpan - interval || wx > halfSpan + interval) continue;
          if (isInGap(wx, 18 * sz)) continue;
          const kind = Math.abs(slot + (side < 0 ? 0 : 1)) % 3;

          if (kind === 0) {
            // Concrete utility pole + galvanized steel cross-arm + brace + insulators + transformer drum
            wirePositions.push(wx);
            const rPole = 8.2 * sz;
            const armLen = 40 * sz;

            // Cast pole & cross-arm shadow onto pavement
            ctx.save();
            ctx.strokeStyle = `rgba(6, 9, 14, ${(shAlpha * 0.85).toFixed(3)})`;
            ctx.lineCap = 'round';
            ctx.lineWidth = 5.4 * sz;
            ctx.beginPath();
            ctx.moveTo(wx, poleY);
            ctx.lineTo(wx + shDirX * 32 * sz, poleY + shDirY * 32 * sz);
            ctx.stroke();
            ctx.lineWidth = 3.2 * sz;
            ctx.beginPath();
            ctx.moveTo(wx + wireShadowOffX, poleY - armLen * 0.5 + wireShadowOffY);
            ctx.lineTo(wx + wireShadowOffX, poleY + armLen * 0.5 + wireShadowOffY);
            ctx.stroke();
            ctx.restore();

            // Pole-mounted cylindrical distribution transformer drum (offset slightly outward)
            const trX = wx + 8.5 * sz;
            const trY = poleY + side * 6 * sz;
            const trR = 5.8 * sz;
            const trGrad = ctx.createRadialGradient(
              trX - shDirX * trR * 0.35,
              trY - shDirY * trR * 0.35,
              1,
              trX,
              trY,
              trR
            );
            trGrad.addColorStop(0, '#96a0ac');
            trGrad.addColorStop(0.55, '#59616c');
            trGrad.addColorStop(1, '#2b3038');
            ctx.fillStyle = trGrad;
            ctx.beginPath();
            ctx.arc(trX, trY, trR, 0, Math.PI * 2);
            ctx.fill();
            // Mounting bracket + cooling fin ticks
            ctx.strokeStyle = '#383e47';
            ctx.lineWidth = 1.6 * sz;
            ctx.beginPath();
            ctx.moveTo(wx, poleY);
            ctx.lineTo(trX, trY);
            ctx.stroke();

            // Steel cross-arm channel with dark edge & sun highlight
            ctx.fillStyle = '#3d444e';
            ctx.fillRect(wx - 2.6 * sz, poleY - armLen * 0.5, 5.2 * sz, armLen);
            const armHi = mixRgb({ r: 132, g: 140, b: 152 }, sunRgb, 0.25 + sunSoft * 0.2);
            ctx.fillStyle = `rgba(${armHi.r}, ${armHi.g}, ${armHi.b}, ${(0.58 + sunSoft * 0.25).toFixed(3)})`;
            ctx.fillRect(wx - (shDirX >= 0 ? 2.2 : 0.2) * sz, poleY - armLen * 0.5, 2.0 * sz, armLen);

            // Diagonal steel cross-brace straps
            ctx.strokeStyle = '#4e5661';
            ctx.lineWidth = 1.1 * sz;
            ctx.beginPath();
            ctx.moveTo(wx, poleY - armLen * 0.36);
            ctx.lineTo(wx + 3.5 * sz, poleY);
            ctx.lineTo(wx, poleY + armLen * 0.36);
            ctx.stroke();

            // Ceramic insulators with specular pin glint + mounting bolts
            for (const iy of [-0.42, 0, 0.42]) {
              const py = poleY + armLen * iy;
              ctx.fillStyle = '#252930';
              ctx.beginPath();
              ctx.arc(wx + 0.6 * sz, py + 0.6 * sz, 3.0 * sz, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#c5ccd4';
              ctx.beginPath();
              ctx.arc(wx, py, 2.6 * sz, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#f8fafc';
              ctx.beginPath();
              ctx.arc(wx - shDirX * 0.8 * sz, py - shDirY * 0.8 * sz, 1.0 * sz, 0, Math.PI * 2);
              ctx.fill();
            }

            // Textured radial cast-concrete pole top with galvanized steel collar band
            const pGrad = ctx.createRadialGradient(
              wx - shDirX * rPole * 0.32,
              poleY - shDirY * rPole * 0.32,
              1,
              wx,
              poleY,
              rPole
            );
            const poleTone = mixRgb({ r: 168, g: 173, b: 180 }, sunRgb, sunSoft * 0.22);
            const poleDark = effectiveWetness > 0.1 ? { r: 58, g: 64, b: 72 } : { r: 78, g: 84, b: 92 };
            pGrad.addColorStop(0, `rgb(${poleTone.r}, ${poleTone.g}, ${poleTone.b})`);
            pGrad.addColorStop(0.68, '#8a919b');
            pGrad.addColorStop(1, `rgb(${poleDark.r}, ${poleDark.g}, ${poleDark.b})`);
            ctx.fillStyle = pGrad;
            ctx.beginPath();
            ctx.arc(wx, poleY, rPole, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#40464f';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            // Pole cap center bolt + steel band rivets
            ctx.fillStyle = '#373d46';
            ctx.beginPath();
            ctx.arc(wx, poleY, 1.3 * sz, 0, Math.PI * 2);
            ctx.fill();

            if (snowAcc > 0.08) {
              ctx.fillStyle = `rgba(${snowTint.r}, ${snowTint.g}, ${snowTint.b}, ${Math.min(0.94, snowAcc * 1.05).toFixed(3)})`;
              ctx.beginPath();
              ctx.arc(wx - shDirX * 1.1, poleY - shDirY * 1.1, rPole * (0.46 + snowAcc * 0.48), 0, Math.PI * 2);
              ctx.fill();
              ctx.fillRect(wx - 2.2 * sz, poleY - armLen * 0.48, 4.4 * sz, armLen * 0.96 * Math.min(1, snowAcc * 1.15));
            }
          } else if (kind === 1) {
            // Detailed electrical control cabinet on chamfered concrete foundation pad
            const cw = 36 * sz;
            const ch = 22 * sz;

            // Directional soft cast shadow
            ctx.fillStyle = `rgba(6, 9, 14, ${(shAlpha * 0.85).toFixed(3)})`;
            ctx.fillRect(wx - cw * 0.5 + shDirX * 8 * sz, poleY - ch * 0.5 + shDirY * 8 * sz, cw, ch);

            // Chamfered concrete foundation pad + perimeter AO + corner anchor bolts
            ctx.fillStyle = 'rgba(8, 10, 14, 0.48)';
            ctx.fillRect(wx - cw * 0.66, poleY - ch * 0.72, cw * 1.32, ch * 1.44);
            ctx.fillStyle = effectiveWetness > 0.15 ? '#5b616a' : '#7a808a';
            ctx.fillRect(wx - cw * 0.62, poleY - ch * 0.66, cw * 1.24, ch * 1.32);
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
            ctx.lineWidth = 1;
            ctx.strokeRect(wx - cw * 0.62, poleY - ch * 0.66, cw * 1.24, ch * 1.32);
            // 4 anchor bolts
            ctx.fillStyle = '#363b42';
            for (const bx of [-0.55, 0.55]) {
              for (const by of [-0.58, 0.58]) {
                ctx.fillRect(wx + bx * cw - 1, poleY + by * ch - 1, 2 * sz, 2 * sz);
              }
            }

            // Brushed/painted galvanized steel enclosure with directional shading
            const cGrad = ctx.createLinearGradient(
              wx - shDirX * cw * 0.5,
              poleY - shDirY * ch * 0.5,
              wx + shDirX * cw * 0.5,
              poleY + shDirY * ch * 0.5
            );
            const litMetal = mixRgb({ r: 152, g: 160, b: 170 }, sunRgb, 0.2 + sunSoft * 0.22);
            cGrad.addColorStop(0, `rgb(${litMetal.r}, ${litMetal.g}, ${litMetal.b})`);
            cGrad.addColorStop(0.52, effectiveWetness > 0.15 ? '#4c5460' : '#646d7a');
            cGrad.addColorStop(1, '#39404a');
            ctx.fillStyle = cGrad;
            ctx.fillRect(wx - cw * 0.5, poleY - ch * 0.5, cw, ch);

            // Cabinet rim bevel & subtle top rain overhang lip
            ctx.strokeStyle = 'rgba(24, 28, 34, 0.72)';
            ctx.lineWidth = 1.2;
            ctx.strokeRect(wx - cw * 0.5, poleY - ch * 0.5, cw, ch);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
            ctx.fillRect(wx - cw * 0.5 + 1, poleY - ch * 0.5 + 1, cw - 2, 2.2 * sz);

            // Door split seam, hinge ticks & recessed latch handle
            ctx.fillStyle = 'rgba(18, 22, 28, 0.65)';
            ctx.fillRect(wx - 0.5, poleY - ch * 0.44, 1.1, ch * 0.88);
            ctx.fillStyle = '#2a3038';
            ctx.fillRect(wx - 4.2 * sz, poleY - 2 * sz, 2.2 * sz, 4.2 * sz);
            ctx.fillStyle = '#b4bcc8';
            ctx.fillRect(wx - cw * 0.48, poleY - ch * 0.28, 1.6 * sz, 3.2 * sz);
            ctx.fillRect(wx - cw * 0.48, poleY + ch * 0.14, 1.6 * sz, 3.2 * sz);

            // Shadowed angled louver cooling vents on right panel
            for (let v = 0; v < 4; v++) {
              const vx = wx + (3.2 + v * 3.1) * sz;
              ctx.fillStyle = '#22272f';
              ctx.fillRect(vx, poleY - ch * 0.24, 1.8 * sz, ch * 0.48);
              ctx.fillStyle = 'rgba(255,255,255,0.14)';
              ctx.fillRect(vx + 1.8 * sz, poleY - ch * 0.24, 0.7 * sz, ch * 0.48);
            }

            // Tiny amber caution / inspection plate
            ctx.fillStyle = '#eab308';
            ctx.fillRect(wx - cw * 0.34, poleY - ch * 0.22, 4.5 * sz, 2.6 * sz);

            // Corner rivet bolts
            ctx.fillStyle = '#2b313a';
            for (const rx of [-0.44, 0.44]) {
              for (const ry of [-0.4, 0.4]) {
                ctx.fillRect(wx + rx * cw - 0.8, poleY + ry * ch - 0.8, 1.6, 1.6);
              }
            }

            if (effectiveWetness > 0.22) {
              ctx.fillStyle = `rgba(210, 224, 240, ${(effectiveWetness * 0.14).toFixed(3)})`;
              ctx.fillRect(wx - cw * 0.48, poleY - ch * 0.48, cw * 0.96, ch * 0.28);
            }

            if (snowAcc > 0.08) {
              ctx.fillStyle = `rgba(${snowTint.r}, ${snowTint.g}, ${snowTint.b}, ${Math.min(0.95, snowAcc * 1.08).toFixed(3)})`;
              ctx.fillRect(wx - cw * 0.52, poleY - ch * 0.52, cw * 1.04, ch * (0.42 + snowAcc * 0.62));
            }
          } else {
            // Die-cast LED Streetlight Mast + flanged base + cooling fins + wet light pool
            const armReach = (poleOut - roadHalfW + 18) * 0.92;
            const headY = poleY - side * armReach;

            // Warm light pool on road surface (boosted on wet/dim/rainy roads)
            const wetGlowBoost = 1 + effectiveWetness * 0.38;
            const glowStrength = Math.max(0.08, Math.min(0.38, (1.35 - sunRaw) * 0.24 * wetGlowBoost));
            const glowR = 96 * sz * (1 + effectiveWetness * 0.15);
            const lGrad = ctx.createRadialGradient(wx, headY, 2, wx, headY, glowR);
            lGrad.addColorStop(0, `rgba(255, 224, 152, ${glowStrength.toFixed(3)})`);
            lGrad.addColorStop(0.55, `rgba(255, 208, 124, ${(glowStrength * 0.32).toFixed(3)})`);
            lGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = lGrad;
            ctx.beginPath();
            ctx.arc(wx, headY, glowR, 0, Math.PI * 2);
            ctx.fill();

            // Pole shadow & tapered cantilever arm shadow
            ctx.strokeStyle = `rgba(6, 9, 14, ${(shAlpha * 0.72).toFixed(3)})`;
            ctx.lineWidth = 3.2 * sz;
            ctx.beginPath();
            ctx.moveTo(wx + shDirX * 10 * sz, poleY + shDirY * 10 * sz);
            ctx.lineTo(wx + shDirX * 10 * sz, headY + shDirY * 10 * sz);
            ctx.stroke();

            // Tapered galvanized steel arm with directional metallic highlight
            ctx.strokeStyle = '#5f6773';
            ctx.lineWidth = 4.2 * sz;
            ctx.beginPath();
            ctx.moveTo(wx, poleY);
            ctx.lineTo(wx, headY);
            ctx.stroke();
            ctx.strokeStyle = '#c4cbd4';
            ctx.lineWidth = 1.4 * sz;
            ctx.beginPath();
            ctx.moveTo(wx - (shDirX >= 0 ? 1.1 : -1.1) * sz, poleY);
            ctx.lineTo(wx - (shDirX >= 0 ? 1.1 : -1.1) * sz, headY);
            ctx.stroke();

            // Flanged base collar with 4 anchor bolts
            ctx.fillStyle = '#5c636e';
            ctx.fillRect(wx - 7 * sz, poleY - 7 * sz, 14 * sz, 14 * sz);
            ctx.fillStyle = '#2d323a';
            for (const bx of [-4.8, 4.8]) {
              for (const by of [-4.8, 4.8]) {
                ctx.beginPath();
                ctx.arc(wx + bx * sz, poleY + by * sz, 1.0 * sz, 0, Math.PI * 2);
                ctx.fill();
              }
            }
            ctx.fillStyle = '#8b93a0';
            ctx.beginPath();
            ctx.arc(wx, poleY, 5.2 * sz, 0, Math.PI * 2);
            ctx.fill();

            // Die-cast aluminum LED luminaire head with top cooling fins & optics lens
            const hw = 15 * sz;
            const hh = 8.4 * sz;
            ctx.fillStyle = '#484f5a';
            ctx.fillRect(wx - hw * 0.5, headY - hh * 0.5, hw, hh);
            ctx.fillStyle = '#b9c0ca';
            ctx.fillRect(wx - hw * 0.46, headY - hh * 0.46, hw * 0.92, hh * 0.45);
            // Dark cooling fins along back of luminaire
            ctx.fillStyle = '#2f353e';
            for (let f = -2; f <= 2; f++) {
              ctx.fillRect(wx + f * 2.6 * sz - 0.6, headY - hh * 0.42, 1.2 * sz, hh * 0.34);
            }
            // Ribbed optics glass lens dot
            ctx.fillStyle = '#fef3c7';
            ctx.beginPath();
            ctx.ellipse(wx, headY + hh * 0.14, 3.6 * sz, 2.0 * sz, 0, 0, Math.PI * 2);
            ctx.fill();

            if (snowAcc > 0.1) {
              ctx.fillStyle = `rgba(${snowTint.r}, ${snowTint.g}, ${snowTint.b}, ${Math.min(0.92, snowAcc).toFixed(3)})`;
              ctx.fillRect(wx - hw * 0.5, headY - hh * 0.5, hw, hh * 0.65 * snowAcc);
            }
          }
        }

        // Overhead power lines spanning between adjacent poles (natural catenary sag + cast shadows!)
        if (wirePositions.length >= 2) {
          const wireSpanY = [-15 * sz, 0, 15 * sz];
          const sagY = side * 9.5 * sz;

          // Cast wire shadows onto pavement/sidewalk matching sun angle
          ctx.strokeStyle = `rgba(6, 9, 14, ${(shAlpha * 0.45).toFixed(3)})`;
          ctx.lineWidth = 1.1;
          for (let i = 0; i < wirePositions.length - 1; i++) {
            const x1 = wirePositions[i] + wireShadowOffX;
            const x2 = wirePositions[i + 1] + wireShadowOffX;
            const midX = (x1 + x2) * 0.5;
            for (const wyOff of wireSpanY) {
              ctx.beginPath();
              ctx.moveTo(x1, poleY + wyOff + wireShadowOffY);
              ctx.quadraticCurveTo(midX, poleY + wyOff + sagY + wireShadowOffY, x2, poleY + wyOff + wireShadowOffY);
              ctx.stroke();
            }
          }

          // Primary overhead cables with faint metallic sheen line
          for (let i = 0; i < wirePositions.length - 1; i++) {
            const x1 = wirePositions[i];
            const x2 = wirePositions[i + 1];
            const midX = (x1 + x2) * 0.5;
            for (let wi = 0; wi < wireSpanY.length; wi++) {
              const wyOff = wireSpanY[wi];
              const localSag = sagY * (wi === 1 ? 1.12 : 0.94);
              ctx.strokeStyle = 'rgba(18, 22, 28, 0.58)';
              ctx.lineWidth = wi === 1 ? 1.35 : 1.05;
              ctx.beginPath();
              ctx.moveTo(x1, poleY + wyOff);
              ctx.quadraticCurveTo(midX, poleY + wyOff + localSag, x2, poleY + wyOff);
              ctx.stroke();
            }
          }
        }
      }
    }

    // 3. Street Trees (up to 5.0x scale so canopies can dramatically overhang guardrails/shoulders)
    if (cfg.showTrees && treeSprites.length > 0) {
      const interval = Math.max(180, cfg.treeInterval);
      const sz = Math.max(0.5, Math.min(8.0, cfg.treeSize));
      const startSlot = Math.floor((-halfSpan - interval - scroll) / interval);
      const endSlot = Math.ceil((halfSpan + interval - scroll) / interval);

      for (const side of [-1, 1]) {
        const seedBase = side < 0 ? 5503 : 6619;
        for (let slot = startSlot; slot <= endSlot; slot++) {
          const wx = slot * interval + scroll + (side > 0 ? interval * 0.35 : 0);
          const scaleVar = (0.76 + slotHash(slot, seedBase + 7) * 0.48) * sz;
          const drawSize = 112 * scaleVar;
          const cullPad = 180 + drawSize * 0.65;
          if (wx < -halfSpan - cullPad || wx > halfSpan + cullPad) continue;
          if (isInGap(wx, 18)) continue;
          // Cap outward shift so giant 8.0x canopies overhang the guardrail/road rather than flying offscreen
          const outwardShift = 28 + Math.min(44, (sz - 1) * 9);
          const wy = side * (baseOut + outwardShift + (slotHash(slot, seedBase + 19) - 0.5) * 18);
          const rot = slotHash(slot, seedBase + 31) * Math.PI * 2;
          const sprite = treeSprites[Math.abs(slot * 11 + (side > 0 ? 2 : 0)) % treeSprites.length];

          // Leafy soft directional ground drop shadow
          ctx.save();
          ctx.globalAlpha = shAlpha * 0.92;
          ctx.translate(wx + shDirX * Math.min(44, 17 * scaleVar), wy + shDirY * Math.min(44, 17 * scaleVar));
          ctx.rotate(rot);
          ctx.drawImage(sprite.shadowCanvas, -drawSize * 0.53, -drawSize * 0.53, drawSize * 1.06, drawSize * 1.06);
          ctx.restore();

          // Cached trunk + forked branches + interior shadow + dense multi-tone foliage clusters
          ctx.save();
          ctx.translate(wx, wy);
          ctx.rotate(rot);
          ctx.drawImage(sprite.baseCanvas, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);
          // Subtle rain darkening over wet foliage
          if (wetDarken > 0.02) {
            ctx.globalAlpha = wetDarken;
            ctx.drawImage(sprite.shadowCanvas, -drawSize * 0.48, -drawSize * 0.48, drawSize * 0.96, drawSize * 0.96);
          }
          ctx.restore();

          // Sunlit highlight leaf clusters dynamically shifted toward sunlight angle
          if (sunSoft > 0.04) {
            ctx.save();
            ctx.globalAlpha = Math.min(0.95, 0.34 + sunSoft * 0.66);
            ctx.translate(wx - shDirX * Math.min(12, 4.0 * scaleVar), wy - shDirY * Math.min(12, 4.0 * scaleVar));
            ctx.rotate(rot);
            ctx.drawImage(sprite.highlightCanvas, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);
            ctx.restore();
          }

          // Irregular foliage-conforming snow accumulation cap
          if (snowAcc > 0.06) {
            const sa = Math.min(0.96, Math.pow((snowAcc - 0.04) / 0.96, 0.84) * 1.08);
            const sMul = 0.72 + snowAcc * 0.32;
            ctx.save();
            ctx.globalAlpha = sa;
            ctx.translate(wx - shDirX * 2.0, wy - shDirY * 2.0);
            ctx.rotate(rot);
            ctx.drawImage(sprite.snowCanvas, -drawSize * 0.5 * sMul, -drawSize * 0.5 * sMul, drawSize * sMul, drawSize * sMul);
            ctx.restore();
          }
        }
      }
    }

    ctx.restore();
  }

  private splitOutsideGaps(
    x0: number,
    x1: number,
    gaps: Array<[number, number]>
  ): Array<[number, number]> {
    if (gaps.length === 0) return [[x0, x1]];
    const spans: Array<[number, number]> = [];
    let cursor = x0;
    for (const [g0, g1] of gaps) {
      if (g1 <= cursor) continue;
      if (g0 >= x1) break;
      if (g0 > cursor) spans.push([cursor, Math.min(x1, g0)]);
      cursor = Math.max(cursor, g1);
    }
    if (cursor < x1) spans.push([cursor, x1]);
    return spans;
  }

  private drawShoulders(
    ctx: CanvasRenderingContext2D,
    halfSpan: number,
    roadHalfW: number,
    scroll: number,
    style: RoadConfig['shoulderStyle'],
    snowAcc = 0,
    effectiveWetness = 0,
    sunRad = 0,
    roadRad = 0,
    sunSoft = 0.5,
    sunRgb: RgbColor = { r: 255, g: 248, b: 235 },
    cwHardwareGaps: Array<[number, number]> = []
  ): void {
    if (style === 'none') {
      for (const side of [-1, 1]) {
        const yEdge = side * roadHalfW;
        ctx.fillStyle = `rgba(10, 11, 14, ${(0.35 * (1 - snowAcc * 0.7)).toFixed(3)})`;
        ctx.fillRect(-halfSpan, yEdge - 2, halfSpan * 2, 4);
      }
      return;
    }

    const drawCurb = style === 'curb' || style === 'both';
    const drawRail = style === 'guardrail' || style === 'both';
    const shDirY = Math.sin(sunRad - roadRad);
    const snowTint = mixRgb({ r: 245, g: 249, b: 254 }, sunRgb, 0.08 + sunSoft * 0.12);
    const sortedGaps = [...cwHardwareGaps].sort((a, b) => a[0] - b[0]);
    const solidSpans = this.splitOutsideGaps(-halfSpan, halfSpan, sortedGaps);
    const fillSpans = (y: number, h: number) => {
      for (const [sx0, sx1] of solidSpans) {
        if (sx1 > sx0) ctx.fillRect(sx0, y, sx1 - sx0, h);
      }
    };

    for (const side of [-1, 1]) {
      const yOuter = side * roadHalfW;

      if (drawCurb) {
        const curbW = 22;
        const yStart = side === -1 ? yOuter - curbW : yOuter;
        const yRoadEdge = yOuter;
        const ySidewalkEdge = side === -1 ? yStart : yStart + curbW;

        // 1. Broad soft Ambient Occlusion contact shadows on BOTH road & sidewalk sides (clipped around crosswalks)
        const aoRoadH = 18;
        const rAo = ctx.createLinearGradient(0, yRoadEdge, 0, yRoadEdge - side * aoRoadH);
        rAo.addColorStop(0, `rgba(4, 6, 10, ${(0.56 * (1 - snowAcc * 0.72)).toFixed(3)})`);
        rAo.addColorStop(0.45, `rgba(4, 6, 10, ${(0.22 * (1 - snowAcc * 0.75)).toFixed(3)})`);
        rAo.addColorStop(1, 'rgba(4, 6, 10, 0)');
        ctx.fillStyle = rAo;
        fillSpans(side === -1 ? yRoadEdge : yRoadEdge - aoRoadH, aoRoadH);

        const aoWalkH = 14;
        const wAo = ctx.createLinearGradient(0, ySidewalkEdge, 0, ySidewalkEdge + side * aoWalkH);
        wAo.addColorStop(0, `rgba(4, 6, 10, ${(0.42 * (1 - snowAcc * 0.72)).toFixed(3)})`);
        wAo.addColorStop(1, 'rgba(4, 6, 10, 0)');
        ctx.fillStyle = wAo;
        fillSpans(side === -1 ? ySidewalkEdge - aoWalkH : ySidewalkEdge, aoWalkH);

        // 2. Storm-drain cast-iron gratings recessed inside road gutter every ~460px (skip crosswalk gaps)
        const gutterW = 28;
        const gutterStart = side === -1 ? yRoadEdge : yRoadEdge - gutterW;
        const gApronGrad = ctx.createLinearGradient(
          0,
          side === -1 ? gutterStart : gutterStart + gutterW,
          0,
          side === -1 ? gutterStart + gutterW : gutterStart
        );
        gApronGrad.addColorStop(0, `rgba(18, 22, 28, ${(0.68 * (1 - snowAcc * 0.78)).toFixed(3)})`);
        gApronGrad.addColorStop(0.6, `rgba(24, 28, 34, ${(0.28 * (1 - snowAcc * 0.78)).toFixed(3)})`);
        gApronGrad.addColorStop(1, 'rgba(22, 26, 32, 0)');
        ctx.fillStyle = gApronGrad;
        fillSpans(gutterStart, gutterW);

        const drawGrateW = 104;
        const drawGrateH = 26;
        const grateSpacing = 460;
        const grOff = ((scroll + (side > 0 ? 180 : 0)) % grateSpacing + grateSpacing) % grateSpacing;
        const gxStart = -Math.ceil(halfSpan / grateSpacing) * grateSpacing - grateSpacing + grOff;
        for (let gx = gxStart; gx < halfSpan + grateSpacing; gx += grateSpacing) {
          if (sortedGaps.some(([g0, g1]) => gx + drawGrateW * 0.5 > g0 - 8 && gx - drawGrateW * 0.5 < g1 + 8)) {
            continue;
          }
          const gy = side === -1 ? yRoadEdge + 1 : yRoadEdge - drawGrateH - 1;
          // Recessed contact AO rim around drain frame
          ctx.fillStyle = `rgba(4, 6, 10, ${(0.45 * (1 - snowAcc * 0.8)).toFixed(3)})`;
          ctx.fillRect(gx - drawGrateW * 0.5 - 2, gy - 1.5, drawGrateW + 4, drawGrateH + 3);
          ctx.save();
          if (side === 1) {
            ctx.translate(gx, gy + drawGrateH * 0.5);
            ctx.scale(1, -1);
            ctx.drawImage(this.cache.grateCanvas, -drawGrateW * 0.5, -drawGrateH * 0.5, drawGrateW, drawGrateH);
          } else {
            ctx.drawImage(this.cache.grateCanvas, gx - drawGrateW * 0.5, gy, drawGrateW, drawGrateH);
          }
          ctx.restore();

          // Wet specular glints across iron grate bars during rain/wetness
          if (effectiveWetness > 0.16 && snowAcc < 0.65) {
            const gAlpha = Math.min(0.45, effectiveWetness * (0.24 + sunSoft * 0.3));
            ctx.fillStyle = `rgba(${sunRgb.r}, ${sunRgb.g}, ${sunRgb.b}, ${gAlpha.toFixed(3)})`;
            ctx.fillRect(gx - drawGrateW * 0.42, gy + (side === -1 ? 4 : drawGrateH - 6), drawGrateW * 0.84, 1.5);
          }
        }

        // 3. Textured precast concrete curb strip (cut cleanly at crosswalks)
        const cPat = ctx.createPattern(this.cache.curbCanvas, 'repeat');
        if (cPat) {
          cPat.setTransform(new DOMMatrix().translate(scroll % CURB_TILE_W, yStart));
          ctx.fillStyle = cPat;
          fillSpans(yStart, curbW);
        } else {
          ctx.fillStyle = '#8b9098';
          fillSpans(yStart, curbW);
        }

        // Wet darkening on concrete curb
        if (effectiveWetness > 0.05) {
          ctx.fillStyle = `rgba(10, 14, 20, ${Math.min(0.36, effectiveWetness * 0.34).toFixed(3)})`;
          fillSpans(yStart, curbW);
        }

        // Chamfered bright top lip facing road (sun-angle responsive tint & brightness!)
        const litBoost = (side === -1 ? shDirY > 0 : shDirY < 0) ? 1.0 : 0.62;
        const hiRgb = mixRgb({ r: 214, g: 220, b: 228 }, sunRgb, 0.22 + sunSoft * 0.28);
        const lipAlpha = Math.min(0.75, (0.32 + sunSoft * 0.34) * litBoost + effectiveWetness * 0.14);
        ctx.fillStyle = `rgba(${hiRgb.r}, ${hiRgb.g}, ${hiRgb.b}, ${lipAlpha.toFixed(3)})`;
        fillSpans(side === -1 ? yOuter - 3.6 : yOuter + 0.6, 3.0);

        // Outer subtle bevel lip
        ctx.fillStyle = 'rgba(20, 24, 30, 0.42)';
        fillSpans(side === -1 ? yStart : yOuter + curbW - 2.6, 2.6);

        // Barrier-free dropped curb apron + yellow tactile paving blocks (点字ブロック) at crosswalk openings
        const tactileAlpha = Math.max(0.08, 0.92 * (1 - snowAcc * 0.85));
        for (const [g0, g1] of sortedGaps) {
          if (g1 < -halfSpan - 12 || g0 > halfSpan + 12) continue;
          const gw = g1 - g0;
          // Flush sloped concrete transition apron
          const rGrad = ctx.createLinearGradient(0, yRoadEdge, 0, ySidewalkEdge);
          rGrad.addColorStop(0, `rgba(92, 96, 102, ${(0.42 * (1 - snowAcc * 0.7)).toFixed(3)})`);
          rGrad.addColorStop(1, `rgba(128, 132, 138, ${(0.62 * (1 - snowAcc * 0.7)).toFixed(3)})`);
          ctx.fillStyle = rGrad;
          ctx.fillRect(g0, yStart, gw, curbW);

          // Curb drop slope bevel lines at each end
          ctx.fillStyle = 'rgba(22, 26, 32, 0.42)';
          ctx.fillRect(g0 - 1.5, yStart, 3, curbW);
          ctx.fillRect(g1 - 1.5, yStart, 3, curbW);

          // Yellow tactile paving strip (警告ブロック) along sidewalk mouth
          if (gw > 28) {
            const padX = 10;
            const tw = gw - padX * 2;
            const th = 14;
            const ty = side === -1 ? yStart + 3 : yStart + curbW - th - 3;
            ctx.save();
            ctx.globalAlpha = tactileAlpha;
            ctx.fillStyle = effectiveWetness > 0.2 ? '#c29b14' : '#e0b41f';
            ctx.fillRect(g0 + padX, ty, tw, th);
            ctx.strokeStyle = 'rgba(58, 42, 6, 0.45)';
            ctx.lineWidth = 0.8;
            // Tile joints + tactile bumps
            const tileW = 16;
            for (let tx = g0 + padX; tx < g0 + padX + tw - 1; tx += tileW) {
              const curW = Math.min(tileW, g0 + padX + tw - tx);
              ctx.strokeRect(tx, ty, curW, th);
              ctx.fillStyle = 'rgba(255, 236, 148, 0.65)';
              for (let bx = 3.5; bx < curW - 2; bx += 4.5) {
                for (let by = 3.5; by < th - 1.5; by += 4.5) {
                  ctx.fillRect(tx + bx - 0.8, ty + by - 0.8, 1.6, 1.6);
                }
              }
            }
            ctx.restore();
          }
        }

        // Progressive snow drift blanketing curb & spilling gently into gutter
        if (snowAcc > 0.04) {
          const sa = Math.min(0.96, snowAcc * 1.18);
          ctx.fillStyle = `rgba(${snowTint.r}, ${snowTint.g}, ${snowTint.b}, ${sa.toFixed(3)})`;
          fillSpans(yStart - 1, curbW + 2);
          // Slight soft snow bank creeping over gutter & grates edge
          const bankH = 4 + snowAcc * 18;
          ctx.fillStyle = `rgba(${snowTint.r}, ${snowTint.g}, ${snowTint.b}, ${(sa * 0.72).toFixed(3)})`;
          fillSpans(side === -1 ? yRoadEdge : yRoadEdge - bankH, bankH);
        }
      }

      if (drawRail) {
        const railOffset = drawCurb ? 36 : 18;
        const railY = side * (roadHalfW + railOffset);
        const railW = 14;

        // Soft cast shadow beside guardrail (broken at crosswalks)
        ctx.fillStyle = `rgba(0, 0, 0, ${(0.44 * (1 - snowAcc * 0.68)).toFixed(3)})`;
        fillSpans(railY - railW * 0.5 + side * 4.5, railW + 4);

        // Guardrail vertical support posts with bolted mounting plates (skip crosswalk gaps)
        const postSpacing = 220;
        const pOff = ((scroll % postSpacing) + postSpacing) % postSpacing;
        const pxStart = -Math.ceil(halfSpan / postSpacing) * postSpacing - postSpacing + pOff;
        for (let x = pxStart; x < halfSpan + postSpacing; x += postSpacing) {
          if (sortedGaps.some(([g0, g1]) => x > g0 - 12 && x < g1 + 12)) continue;
          ctx.fillStyle = '#525861';
          ctx.fillRect(x - 5.5, railY + side * 4 - 4.5, 11, 12);
          ctx.fillStyle = '#9aa2ad';
          ctx.fillRect(x - 3.5, railY + side * 4 - 3, 7, 3);
          ctx.fillStyle = '#2f353d';
          ctx.fillRect(x - 1, railY + side * 4 - 1, 2, 2);
        }

        // Top-down metallic W-beam rail with galvanized zinc-spangle micro-texture + sun tint
        const sheenShift = Math.max(-0.08, Math.min(0.08, shDirY * 0.06));
        const hiMetal = mixRgb({ r: 214, g: 222, b: 232 }, sunRgb, 0.2 + sunSoft * 0.25);
        const gGrad = ctx.createLinearGradient(0, railY - railW * 0.5, 0, railY + railW * 0.5);
        gGrad.addColorStop(0, '#626973');
        gGrad.addColorStop(Math.max(0.08, 0.24 + sheenShift), `rgb(${hiMetal.r}, ${hiMetal.g}, ${hiMetal.b})`);
        gGrad.addColorStop(0.5, '#727984');
        gGrad.addColorStop(Math.min(0.92, 0.76 + sheenShift), `rgb(${hiMetal.r}, ${hiMetal.g}, ${hiMetal.b})`);
        gGrad.addColorStop(1, '#4c525b');
        ctx.fillStyle = gGrad;
        fillSpans(railY - railW * 0.5, railW);

        const zPat = ctx.createPattern(this.cache.zincCanvas, 'repeat');
        if (zPat) {
          zPat.setTransform(new DOMMatrix().translate(scroll % 128, railY - railW * 0.5));
          ctx.fillStyle = zPat;
          fillSpans(railY - railW * 0.5, railW);
        }

        if (effectiveWetness > 0.14) {
          ctx.fillStyle = `rgba(10, 14, 20, ${Math.min(0.24, effectiveWetness * 0.22).toFixed(3)})`;
          fillSpans(railY - railW * 0.5, railW);
        }

        // Subtle bolt heads / rail splice plates matching posts
        ctx.fillStyle = '#363c44';
        for (let x = pxStart; x < halfSpan + postSpacing; x += postSpacing) {
          if (sortedGaps.some(([g0, g1]) => x > g0 - 12 && x < g1 + 12)) continue;
          ctx.fillRect(x - 1.5, railY - 1.5, 3, 3);
        }

        // Rounded terminal end caps + reflector strips at every crosswalk guardrail break
        for (const [g0, g1] of sortedGaps) {
          for (const capInfo of [
            { x: g0, dir: 1 },
            { x: g1, dir: -1 },
          ]) {
            if (capInfo.x < -halfSpan - 20 || capInfo.x > halfSpan + 20) continue;
            ctx.fillStyle = '#474e57';
            ctx.beginPath();
            ctx.arc(capInfo.x, railY, railW * 0.52, capInfo.dir > 0 ? -Math.PI * 0.5 : Math.PI * 0.5, capInfo.dir > 0 ? Math.PI * 0.5 : Math.PI * 1.5);
            ctx.fill();
            ctx.fillStyle = '#c8d0da';
            ctx.beginPath();
            ctx.arc(capInfo.x, railY, railW * 0.34, 0, Math.PI * 2);
            ctx.fill();
            // High-visibility amber reflector band near end terminal
            ctx.fillStyle = '#eab308';
            ctx.fillRect(capInfo.x - capInfo.dir * 8 - 2, railY - railW * 0.45, 4, railW * 0.9);
          }
        }

        // Progressive snow ridge piled along guardrail top beam
        if (snowAcc > 0.04) {
          ctx.fillStyle = `rgba(${snowTint.r}, ${snowTint.g}, ${snowTint.b}, ${Math.min(0.96, snowAcc * 1.12).toFixed(3)})`;
          fillSpans(railY - railW * 0.52, railW * 1.04);
        }
      }
    }
  }

  private drawTrafficLights(
    ctx: CanvasRenderingContext2D,
    halfSpan: number,
    roadHalfW: number,
    scroll: number,
    cfg: RoadConfig,
    cwCenters: number[],
    cwW: number,
    activeLightPhase: 'green' | 'yellow' | 'red',
    snowAcc: number,
    effectiveWetness: number,
    sunRad: number,
    roadRad: number,
    sunSoft: number,
    sunRgb: RgbColor
  ): void {
    const style = cfg.shoulderStyle;
    const shoulderClear =
      style === 'both' ? 54 : style === 'guardrail' ? 36 : style === 'curb' ? 28 : 14;
    const sz = Math.max(0.5, Math.min(5.0, cfg.trafficLightSize ?? 1));
    const shDirX = Math.cos(sunRad - roadRad);
    const shDirY = Math.sin(sunRad - roadRad);
    const shAlpha = Math.min(0.45, 0.16 + sunSoft * 0.28);
    const snowTint = mixRgb({ r: 245, g: 249, b: 254 }, sunRgb, 0.08 + sunSoft * 0.12);

    const mountPositions: number[] = [];
    if (cfg.showCrosswalk && cwCenters.length > 0) {
      for (const cx of cwCenters) {
        mountPositions.push(cx - cwW * 0.5 - 26);
      }
    } else {
      const interval = Math.max(600, cfg.trafficLightInterval ?? 1500);
      const off = ((scroll % interval) + interval) % interval;
      const xStart = -Math.ceil(halfSpan / interval) * interval - interval + off;
      for (let x = xStart; x < halfSpan + interval; x += interval) {
        mountPositions.push(x);
      }
    }

    const activeColor =
      activeLightPhase === 'green'
        ? { main: '#22c55e', core: '#bbf7d0', glow: '34, 197, 94' }
        : activeLightPhase === 'yellow'
        ? { main: '#facc15', core: '#fef9c3', glow: '250, 204, 21' }
        : { main: '#ef4444', core: '#fecaca', glow: '239, 68, 68' };

    const isTwoWay = cfg.laneDirection === 'two_way' && (cfg.laneCount === 2 || cfg.laneCount === 4);
    const sides: number[] = isTwoWay ? [1, -1] : [1];
    // Blinking green during final 2.5s of pedestrian walk phase (~2.5 Hz)
    const pedBlinkOn = Math.floor(this.weatherTime * 5) % 2 === 0;
    const pedGreenLit = this.pedSignalState === 'green' || (this.pedSignalState === 'blink' && pedBlinkOn);
    const pedRedLit = this.pedSignalState === 'red';
    const pedShowSide = cfg.showPedestrianSignals !== false && cfg.showCrosswalk;

    ctx.save();
    for (const wx of mountPositions) {
      if (wx < -halfSpan - 120 || wx > halfSpan + 120) continue;
      for (const side of sides) {
        const poleY = side * (roadHalfW + shoulderClear + 8);
        const headY = side * (roadHalfW * (isTwoWay ? 0.52 : 0.32));
        const hw = 18 * sz;
        const hh = 48 * sz;

        // Dedicated Japanese pedestrian signal housing (歩行者用信号: 赤・青・青点滅) at crosswalk curb
        if (pedShowSide) {
          const pSides = isTwoWay ? [side] : [-1, 1];
          for (const pSide of pSides) {
            const pedBoxX = wx + (pSide === side ? 0 : cwW + 52);
            const pedBoxY = pSide * (roadHalfW + shoulderClear * 0.46);
            const pw = 16 * sz;
            const ph = 26 * sz;
            // Subtle active glow pool on damp curb/tactile strip
            if (pedGreenLit || pedRedLit) {
              const pGlowRgb = pedGreenLit ? '34, 197, 94' : '239, 68, 68';
              const pg = ctx.createRadialGradient(pedBoxX, pedBoxY, 1, pedBoxX, pedBoxY, 34 * sz);
              pg.addColorStop(0, `rgba(${pGlowRgb}, ${(0.24 + effectiveWetness * 0.14).toFixed(3)})`);
              pg.addColorStop(1, 'rgba(0,0,0,0)');
              ctx.fillStyle = pg;
              ctx.beginPath();
              ctx.arc(pedBoxX, pedBoxY, 34 * sz, 0, Math.PI * 2);
              ctx.fill();
            }
            // Shadow
            ctx.fillStyle = `rgba(6, 9, 14, ${(shAlpha * 0.65).toFixed(3)})`;
            ctx.fillRect(pedBoxX - pw * 0.5 + shDirX * 5 * sz, pedBoxY - ph * 0.5 + shDirY * 5 * sz, pw, ph);
            // Dark aluminum vertical pedestrian housing
            ctx.fillStyle = '#1b2028';
            ctx.beginPath();
            ctx.roundRect(pedBoxX - pw * 0.5, pedBoxY - ph * 0.5, pw, ph, 3 * sz);
            ctx.fill();
            ctx.strokeStyle = '#525c6b';
            ctx.lineWidth = 1.0;
            ctx.stroke();

            // Upper square lens: Red (STOP / 待機)
            const rLensY = pedBoxY - 5.6 * sz;
            ctx.fillStyle = '#14171c';
            ctx.fillRect(pedBoxX - 5.2 * sz, rLensY - 4.4 * sz, 10.4 * sz, 8.8 * sz);
            ctx.fillStyle = pedRedLit ? '#ef4444' : '#3a1616';
            ctx.beginPath();
            ctx.roundRect(pedBoxX - 4.4 * sz, rLensY - 3.6 * sz, 8.8 * sz, 7.2 * sz, 1.5 * sz);
            ctx.fill();
            if (pedRedLit) {
              // Crisp white standing silhouette dot
              ctx.fillStyle = '#fee2e2';
              ctx.beginPath();
              ctx.arc(pedBoxX, rLensY - 1.2 * sz, 1.2 * sz, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillRect(pedBoxX - 1.1 * sz, rLensY + 0.1 * sz, 2.2 * sz, 2.8 * sz);
            }

            // Lower square lens: Green / Blinking Green (WALK / 横断可・点滅)
            const gLensY = pedBoxY + 5.6 * sz;
            ctx.fillStyle = '#14171c';
            ctx.fillRect(pedBoxX - 5.2 * sz, gLensY - 4.4 * sz, 10.4 * sz, 8.8 * sz);
            ctx.fillStyle = pedGreenLit ? '#22c55e' : '#102e1a';
            ctx.beginPath();
            ctx.roundRect(pedBoxX - 4.4 * sz, gLensY - 3.6 * sz, 8.8 * sz, 7.2 * sz, 1.5 * sz);
            ctx.fill();
            if (pedGreenLit) {
              ctx.fillStyle = '#dcfce7';
              ctx.beginPath();
              ctx.arc(pedBoxX, gLensY - 1.3 * sz, 1.2 * sz, 0, Math.PI * 2);
              ctx.fill();
              // Walking stride triangle
              ctx.beginPath();
              ctx.moveTo(pedBoxX, gLensY - 0.1 * sz);
              ctx.lineTo(pedBoxX - 2.2 * sz, gLensY + 3.0 * sz);
              ctx.lineTo(pedBoxX + 2.2 * sz, gLensY + 3.0 * sz);
              ctx.closePath();
              ctx.fill();
            }
          }
        }

        // Subtle colored wet-road / snow light pool cast by active LED signal
        const glowRadius = 86 * sz * (1 + effectiveWetness * 0.32);
        const glowAlpha = Math.min(0.32, 0.12 + effectiveWetness * 0.16 + snowAcc * 0.05);
        const gGrad = ctx.createRadialGradient(wx, headY, 2, wx, headY, glowRadius);
        gGrad.addColorStop(0, `rgba(${activeColor.glow}, ${glowAlpha.toFixed(3)})`);
        gGrad.addColorStop(0.5, `rgba(${activeColor.glow}, ${(glowAlpha * 0.28).toFixed(3)})`);
        gGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = gGrad;
        ctx.beginPath();
        ctx.arc(wx, headY, glowRadius, 0, Math.PI * 2);
        ctx.fill();

        // Soft cast shadow of pole, cantilevered mast arm & signal head
        const sxOff = shDirX * 14 * sz;
        const syOff = shDirY * 14 * sz;
        ctx.strokeStyle = `rgba(6, 9, 14, ${(shAlpha * 0.72).toFixed(3)})`;
        ctx.lineWidth = 4.6 * sz;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(wx + sxOff, poleY + syOff);
        ctx.lineTo(wx + sxOff, headY + syOff);
        ctx.stroke();
        ctx.fillStyle = `rgba(6, 9, 14, ${(shAlpha * 0.68).toFixed(3)})`;
        ctx.fillRect(wx - hw * 0.5 + sxOff, headY - hh * 0.5 + syOff, hw, hh);

        // Tapered cantilevered steel mast arm
        ctx.strokeStyle = '#5a6370';
        ctx.lineWidth = 5.4 * sz;
        ctx.beginPath();
        ctx.moveTo(wx, poleY);
        ctx.lineTo(wx, headY);
        ctx.stroke();
        ctx.strokeStyle = '#bcc4cf';
        ctx.lineWidth = 1.6 * sz;
        ctx.beginPath();
        ctx.moveTo(wx - 1.5 * sz, poleY);
        ctx.lineTo(wx - 1.5 * sz, headY);
        ctx.stroke();

        // Bolted concrete/steel pole flange base
        ctx.fillStyle = '#4f5763';
        ctx.fillRect(wx - 8 * sz, poleY - 8 * sz, 16 * sz, 16 * sz);
        ctx.fillStyle = '#252a32';
        for (const bx of [-5.2, 5.2]) {
          for (const by of [-5.2, 5.2]) {
            ctx.beginPath();
            ctx.arc(wx + bx * sz, poleY + by * sz, 1.2 * sz, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.fillStyle = '#9aa3b0';
        ctx.beginPath();
        ctx.arc(wx, poleY, 5.6 * sz, 0, Math.PI * 2);
        ctx.fill();

        // Signal head dark anodized aluminum housing with rounded corners
        const rx = wx - hw * 0.5;
        const ry = headY - hh * 0.5;
        ctx.fillStyle = '#1e232b';
        ctx.beginPath();
        ctx.roundRect(rx, ry, hw, hh, 4 * sz);
        ctx.fill();
        ctx.strokeStyle = '#47505e';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Metallic specular ridge along top housing
        ctx.fillStyle = 'rgba(220, 228, 238, 0.22)';
        ctx.fillRect(rx + 2 * sz, ry + 1.5 * sz, hw - 4 * sz, 2.2 * sz);

        // 3 lenses (Red, Yellow, Green) arranged perpendicularly across road (top-down legible)
        const lenses: Array<{ phase: 'red' | 'yellow' | 'green'; yOff: number; on: string; off: string }> = [
          { phase: 'red', yOff: -14 * sz, on: '#ef4444', off: '#3f1515' },
          { phase: 'yellow', yOff: 0, on: '#facc15', off: '#3f3210' },
          { phase: 'green', yOff: 14 * sz, on: '#22c55e', off: '#11331e' },
        ];
        const visorDir = side > 0 ? 1 : -1;
        for (const lens of lenses) {
          const ly = headY + lens.yOff;
          const isActive = lens.phase === activeLightPhase;
          // Recessed cylindrical sun visor hood
          ctx.fillStyle = '#14171c';
          ctx.beginPath();
          ctx.roundRect(
            wx + (visorDir > 0 ? -hw * 0.1 : -hw * 0.62),
            ly - 5.2 * sz,
            hw * 0.72,
            10.4 * sz,
            2 * sz
          );
          ctx.fill();
          // Lens disc
          ctx.fillStyle = isActive ? lens.on : lens.off;
          ctx.beginPath();
          ctx.arc(wx + visorDir * 2.4 * sz, ly, 4.6 * sz, 0, Math.PI * 2);
          ctx.fill();
          if (isActive) {
            ctx.fillStyle = activeColor.core;
            ctx.beginPath();
            ctx.arc(wx + visorDir * 2.4 * sz, ly, 2.0 * sz, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Snow cap piled neatly over housing back edge
        if (snowAcc > 0.08) {
          ctx.fillStyle = `rgba(${snowTint.r}, ${snowTint.g}, ${snowTint.b}, ${Math.min(0.94, snowAcc * 1.04).toFixed(3)})`;
          ctx.beginPath();
          ctx.roundRect(rx + 0.5, ry + 0.5, hw * (0.45 + snowAcc * 0.5), hh - 1, 3 * sz);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  private drawPedestrians(
    ctx: CanvasRenderingContext2D,
    halfSpan: number,
    roadHalfW: number,
    scroll: number,
    cfg: RoadConfig,
    _cwCenters: number[],
    cwW: number,
    _activeLightPhase: 'green' | 'yellow' | 'red',
    activeRain: number,
    activeSnow: number,
    snowAcc: number,
    sunRad: number,
    roadRad: number,
    sunSoft: number
  ): void {
    const density = Math.max(0, Math.min(1, cfg.pedestrianDensity ?? 0));
    if (density <= 0.01) return;

    const style = cfg.shoulderStyle;
    const shoulderClear =
      style === 'both' ? 54 : style === 'guardrail' ? 36 : style === 'curb' ? 28 : 14;
    const sz = Math.max(0.5, Math.min(10.0, cfg.pedestrianSize ?? 1));
    const walkSpeed = Math.max(0, cfg.pedestrianSpeed ?? 52);
    const dirMode = cfg.pedestrianDirMode ?? 'both';
    const shDirX = Math.cos(sunRad - roadRad);
    const shDirY = Math.sin(sunRad - roadRad);
    const shAlpha = Math.min(0.42, 0.16 + sunSoft * 0.24);
    const useRainUmbrella = cfg.weatherMode === 'rain' && activeRain > 0.05;
    const useSnowUmbrella = cfg.weatherMode === 'snow' && activeSnow > 0.42;

    const coats = ['#2b3b4e', '#4b5563', '#8c6d4d', '#3e4f3e', '#6d2e3d', '#4f5d75', '#a69a88', '#b07b2c', '#3c4d66', '#7c4d3e'];
    const hairs = ['#1e1b18', '#2f241c', '#4a3525', '#19191b', '#6b655f', '#27201b', '#d4c9b8'];
    const umbrellas = [
      'rgba(225, 235, 245, 0.68)', // clear vinyl umbrella
      'rgba(220, 232, 244, 0.64)', // clear vinyl
      '#2c3e55', // deep navy
      '#6d2433', // burgundy
      '#394e45', // forest green
      '#475569', // slate
      '#d8d2c7', // cream
    ];

    const drawOnePerson = (
      px: number,
      py: number,
      facingRad: number,
      stridePhase: number,
      seed: number,
      walking: boolean
    ) => {
      const coatCol = coats[Math.abs(Math.floor(seed * 17)) % coats.length];
      const hairCol = hairs[Math.abs(Math.floor(seed * 31)) % hairs.length];
      const swing = walking ? Math.sin(stridePhase) * 3.2 * sz : 0;
      const sway = walking ? Math.sin(stridePhase) * 0.08 : 0;
      const hasUmbrella =
        useRainUmbrella || (useSnowUmbrella && slotHash(Math.floor(seed * 1000), 919) < 0.55);

      ctx.save();
      ctx.translate(px, py);

      // Soft ground drop shadow
      if (hasUmbrella) {
        const uR = 13.5 * sz;
        ctx.fillStyle = `rgba(6, 9, 14, ${(shAlpha * 0.72).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(shDirX * 8 * sz, shDirY * 8 * sz, uR, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(6, 9, 14, ${(shAlpha * 0.78).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(shDirX * 6.5 * sz, shDirY * 6.5 * sz, 6.2 * sz, 8.8 * sz, facingRad, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.rotate(facingRad + sway);

      // Arms swinging slightly in stride
      ctx.fillStyle = coatCol;
      ctx.beginPath();
      ctx.ellipse(swing, -7.2 * sz, 3.0 * sz, 2.2 * sz, 0, 0, Math.PI * 2);
      ctx.ellipse(-swing, 7.2 * sz, 3.0 * sz, 2.2 * sz, 0, 0, Math.PI * 2);
      ctx.fill();

      // Shoulders / torso coat oval
      ctx.fillStyle = coatCol;
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.0 * sz, 7.8 * sz, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.lineWidth = 0.8;
      ctx.stroke();

      // Subtle collar / backpack accent for realism
      if (seed > 0.62) {
        ctx.fillStyle = '#252930';
        ctx.beginPath();
        ctx.roundRect(-6.8 * sz, -4.6 * sz, 4.2 * sz, 9.2 * sz, 1.5 * sz);
        ctx.fill();
      }

      // Head / hair or cap
      ctx.fillStyle = hairCol;
      ctx.beginPath();
      ctx.arc(0.8 * sz, 0, 3.9 * sz, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.beginPath();
      ctx.arc(1.8 * sz, -0.8 * sz, 1.4 * sz, 0, Math.PI * 2);
      ctx.fill();

      // Automatic open umbrella canopy during rain (and partially during heavy snow)
      if (hasUmbrella) {
        const uCol = umbrellas[Math.abs(Math.floor(seed * 43)) % umbrellas.length];
        const uR = 13.5 * sz;
        ctx.fillStyle = uCol;
        ctx.beginPath();
        ctx.arc(0, 0, uR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(20, 26, 34, 0.35)';
        ctx.lineWidth = 0.9;
        ctx.stroke();
        // 8 radial ribs
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
        ctx.lineWidth = 0.7;
        for (let r = 0; r < 8; r++) {
          const a = (r * Math.PI) / 4;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * uR, Math.sin(a) * uR);
          ctx.stroke();
        }
        // Subtle snow dusting on umbrella during snow
        if (snowAcc > 0.25 && cfg.weatherMode === 'snow') {
          ctx.fillStyle = `rgba(245, 249, 254, ${(Math.min(0.55, snowAcc * 0.55)).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(0, 0, uR * 0.9, 0, Math.PI * 2);
          ctx.fill();
        }
        // Center metallic tip ferrule
        ctx.fillStyle = '#333b45';
        ctx.beginPath();
        ctx.arc(0, 0, 1.5 * sz, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    };

    ctx.save();

    // 1. Sidewalk pedestrians moving along both sides
    const spacing = Math.max(95, 420 - density * 310);
    const activeDirs: number[] =
      dirMode === 'forward' ? [-1] : dirMode === 'backward' ? [1] : [-1, 1];

    for (const side of [-1, 1]) {
      for (const dir of activeDirs) {
        const effSpacing = activeDirs.length === 2 ? spacing * 1.45 : spacing;
        const speedDrift = dir * this.weatherTime * walkSpeed * (0.85 + (side > 0 ? 0.12 : 0));
        const effScroll = scroll + speedDrift;
        const startSlot = Math.floor((-halfSpan - effSpacing - effScroll) / effSpacing);
        const endSlot = Math.ceil((halfSpan + effSpacing - effScroll) / effSpacing);
        const seedBase = (side < 0 ? 3001 : 4003) + (dir < 0 ? 0 : 500);

        for (let slot = startSlot; slot <= endSlot; slot++) {
          const h = slotHash(slot, seedBase);
          if (h > 0.45 + density * 0.55) continue;
          const jitterX = (slotHash(slot, seedBase + 11) - 0.5) * effSpacing * 0.45;
          const wx = slot * effSpacing + effScroll + jitterX;
          if (wx < -halfSpan - 40 || wx > halfSpan + 40) continue;

          const laneOffset = dir < 0 ? 16 : 34;
          const wy = side * (roadHalfW + shoulderClear + laneOffset + (slotHash(slot, seedBase + 23) - 0.5) * 10);
          const stridePhase = this.weatherTime * (walkSpeed * 0.16 + 1.5) + slot * 2.1;
          const facing = dir < 0 ? Math.PI : 0;
          drawOnePerson(wx, wy, facing, stridePhase, h, walkSpeed > 2);
        }
      }
    }

    // 2. Crosswalk pedestrians driven strictly by persistent state machine:
    //    'waiting' (curb ramp) -> 'crossing' (walk across even if signal flips!) -> 'done' (exit fade onto opposite sidewalk)
    if (cfg.showCrosswalk && this.crosswalkPeds.length > 0) {
      const cwInterval = Math.max(500, cfg.crosswalkInterval);
      const curbWaitY = roadHalfW + 30;
      const crossSpan = curbWaitY * 2;

      for (const p of this.crosswalkPeds) {
        const cx = p.cwIndex * cwInterval + scroll;
        if (cx < -halfSpan - cwW - 50 || cx > halfSpan + cwW + 50) continue;

        const px = cx + p.lateralOff * cwW;
        const facing = p.fromSide < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        let py: number;
        let walking = false;
        let alpha = 1;

        if (p.state === 'waiting') {
          py = p.fromSide * (curbWaitY + p.waitRank * 14 * sz);
          walking = false;
        } else if (p.state === 'crossing') {
          py = p.fromSide * curbWaitY + -p.fromSide * p.progress * crossSpan;
          walking = true;
        } else {
          // 'done': briefly continue onto opposite sidewalk and gently fade away (no popping!)
          const walkOff = (1.5 - Math.max(0, p.exitTimer)) * 22;
          py = -p.fromSide * (curbWaitY + walkOff);
          walking = true;
          alpha = Math.max(0, Math.min(1, p.exitTimer / 1.5));
        }

        if (alpha <= 0.02) continue;
        ctx.save();
        if (alpha < 0.99) ctx.globalAlpha = alpha;
        drawOnePerson(px, py, facing, p.stridePhase, p.seed, walking);
        ctx.restore();
      }
    }

    ctx.restore();
  }

  private drawVehicleGuide(
    ctx: CanvasRenderingContext2D,
    cfg: RoadConfig,
    isActive = false,
    activeCornerIndex: number | null = null
  ): void {
    const scale = Math.max(0.5, Math.min(5.0, cfg.guideScale ?? 1));
    const gl = cfg.guideLength * scale;
    const gw = cfg.guideWidth * scale;
    const hl = gl * 0.5;
    const hw = gw * 0.5;

    ctx.save();
    ctx.globalAlpha = isActive || activeCornerIndex !== null ? Math.min(1, cfg.guideOpacity + 0.24) : cfg.guideOpacity;
    ctx.strokeStyle = cfg.guideColor;
    ctx.fillStyle = cfg.guideColor;

    // Subtle translucent fill while hovered or dragged
    if (isActive || activeCornerIndex !== null) {
      ctx.save();
      ctx.globalAlpha = 0.07;
      ctx.fillRect(-hl, -hw, gl, gw);
      ctx.restore();
    }

    // Fine outer dashed box
    ctx.lineWidth = isActive || activeCornerIndex !== null ? 2 : 1.5;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(-hl, -hw, gl, gw);
    ctx.setLineDash([]);

    // Crisp corner L-brackets for quick physical model car alignment
    const cLen = Math.min(24, gl * 0.16, gw * 0.25);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    // Front-top (-hl, -hw)
    ctx.moveTo(-hl, -hw + cLen);
    ctx.lineTo(-hl, -hw);
    ctx.lineTo(-hl + cLen, -hw);
    // Front-bottom (-hl, +hw)
    ctx.moveTo(-hl, hw - cLen);
    ctx.lineTo(-hl, hw);
    ctx.lineTo(-hl + cLen, hw);
    // Rear-top (+hl, -hw)
    ctx.moveTo(hl - cLen, -hw);
    ctx.lineTo(hl, -hw);
    ctx.lineTo(hl, -hw + cLen);
    // Rear-bottom (+hl, +hw)
    ctx.moveTo(hl - cLen, hw);
    ctx.lineTo(hl, hw);
    ctx.lineTo(hl, hw - cLen);
    ctx.stroke();

    // Subtle tactile resize handle knobs at the 4 corners
    const corners = [
      [-hl, -hw],
      [hl, -hw],
      [hl, hw],
      [-hl, hw],
    ];
    for (let i = 0; i < corners.length; i++) {
      const [cx, cy] = corners[i];
      const highlighted = activeCornerIndex === i;
      ctx.save();
      ctx.fillStyle = highlighted ? '#ffffff' : cfg.guideColor;
      ctx.strokeStyle = '#111418';
      ctx.lineWidth = 1.6;
      const r = highlighted ? 6.2 : isActive ? 4.8 : 3.8;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Long center axis line extending slightly past front & rear
    ctx.lineWidth = 1.2;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.moveTo(-hl - 56, 0);
    ctx.lineTo(hl + 36, 0);
    ctx.stroke();
    ctx.setLineDash([]);

    // Transverse center axle crosshair
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -hw - 16);
    ctx.lineTo(0, hw + 16);
    ctx.stroke();

    // Front wheel / wheelbase reference ticks (at ~28% from front/rear)
    const axleX = hl * 0.58;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-axleX, -hw - 8);
    ctx.lineTo(-axleX, -hw + 6);
    ctx.moveTo(-axleX, hw - 6);
    ctx.lineTo(-axleX, hw + 8);
    ctx.moveTo(axleX, -hw - 8);
    ctx.lineTo(axleX, -hw + 6);
    ctx.moveTo(axleX, hw - 6);
    ctx.lineTo(axleX, hw + 8);
    ctx.stroke();

    // Forward direction arrowhead pointing LEFT (local -X, 0°)
    const arrowTipX = -hl - 58;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(arrowTipX + 14, -9);
    ctx.lineTo(arrowTipX, 0);
    ctx.lineTo(arrowTipX + 14, 9);
    ctx.stroke();

    // Small crisp center target dot
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Subtle FRONT label upright enough for positioning
    ctx.font = '600 10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FRONT', -hl - 28, -14);

    ctx.restore();
  }
}
