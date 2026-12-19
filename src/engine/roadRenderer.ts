import { PuddleTone, RoadConfig, VergeTheme } from '../types/road';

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

  for (let y = 0; y < ASPHALT_SIZE; y++) {
    const v = y / ASPHALT_SIZE;
    for (let x = 0; x < ASPHALT_SIZE; x++) {
      const u = x / ASPHALT_SIZE;

      // Multi-octave bitumen mottling
      const m = (nLow(u, v) - 0.5) * 0.6 + (nMid(u, v) - 0.5) * 0.28 + (nHigh(u, v) - 0.5) * 0.12;
      let lum = baseLum + m * mottleAmp;

      // Crisp pixel-level asphalt stone grain
      const r1 = rng();
      const fine = (r1 - 0.5) * grainAmp;
      lum += fine;

      // Occasional aggregate mineral flecks (sharp quartz / dark basalt chips)
      const r2 = rng();
      let warm = 0;
      if (r2 < quartzChance) {
        lum += 20 + rng() * (28 + roughness * 24);
        warm = (rng() - 0.4) * 8;
      } else if (r2 > 1 - basaltChance) {
        lum -= 14 + rng() * 18;
      }

      // Very subtle cool asphalt slate tint (slightly warmer when brighter)
      const coolBias = (1 - brightness) * 3.5;
      const idx = (y * ASPHALT_SIZE + x) * 4;
      data[idx] = Math.max(8, Math.min(245, Math.round(lum + warm * 0.6)));
      data[idx + 1] = Math.max(8, Math.min(245, Math.round(lum + coolBias * 0.35 + warm * 0.2)));
      data[idx + 2] = Math.max(10, Math.min(250, Math.round(lum + coolBias - warm * 0.35)));
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Add subtle 2px coarse pebble aggregate clusters for crisp macro close-up realism
  const pebbleCount = Math.round(1400 + roughness * 2600);
  for (let i = 0; i < pebbleCount; i++) {
    const px = rng() * ASPHALT_SIZE;
    const py = rng() * ASPHALT_SIZE;
    const pw = 1 + (rng() > 0.7 ? 1.5 : 0.8);
    const ph = 1 + (rng() > 0.72 ? 1.2 : 0.8);
    const isLight = rng() > 0.46;
    const alpha = (0.08 + roughness * 0.14) * (0.5 + rng() * 0.8);
    if (isLight) {
      const shade = Math.min(235, baseLum + 55 + Math.round(rng() * 55));
      ctx.fillStyle = `rgba(${shade},${shade - 1},${shade - 3},${alpha.toFixed(3)})`;
    } else {
      const shade = Math.max(4, baseLum - 22 - Math.round(rng() * 16));
      ctx.fillStyle = `rgba(${shade},${shade + 1},${shade + 3},${alpha.toFixed(3)})`;
    }
    ctx.fillRect(px, py, pw, ph);
    // Seamless wrap edges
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

      ctx.fillStyle = `rgba(${lum},${lum + 1},${lum + 3},0.62)`;
      ctx.fill();

      // Coarse grain inside patch
      const flecks = Math.round((pw * ph) / 110);
      for (let f = 0; f < flecks; f++) {
        const fx = 2 + rng() * (pw - 4);
        const fy = 2 + rng() * (ph - 4);
        const bright = rng() > 0.5 ? 255 : 0;
        ctx.fillStyle = `rgba(${bright},${bright},${bright},${(0.06 + rng() * 0.08).toFixed(3)})`;
        ctx.fillRect(fx, fy, 1.5, 1.5);
      }

      // Dark tarred tack-coat perimeter seam
      ctx.strokeStyle = 'rgba(8, 9, 12, 0.58)';
      ctx.lineWidth = 2.2;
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
    // 'sidewalk' — precast concrete paving tiles
    baseColor = '#464a50';
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, VERGE_W, VERGE_H);
    const tileW = 64;
    const tileH = 64;
    for (let ty = 0; ty < VERGE_H; ty += tileH) {
      for (let tx = 0; tx < VERGE_W; tx += tileW) {
        const shade = Math.round(64 + (rng() - 0.5) * 18);
        ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
        ctx.fillRect(tx + 2, ty + 2, tileW - 4, tileH - 4);
        // Subtle bevel highlight
        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        ctx.fillRect(tx + 2, ty + 2, tileW - 4, 2);
        ctx.fillRect(tx + 2, ty + 2, 2, tileH - 4);
      }
    }
    // Fine concrete grain
    for (let i = 0; i < 4500; i++) {
      const x = rng() * VERGE_W;
      const y = rng() * VERGE_H;
      const l = rng() > 0.5 ? 240 : 12;
      ctx.fillStyle = `rgba(${l},${l},${l},${(0.04 + rng() * 0.08).toFixed(3)})`;
      ctx.fillRect(x, y, 1.5, 1.5);
    }
    // Dark joint grooves
    ctx.strokeStyle = 'rgba(18, 20, 24, 0.55)';
    ctx.lineWidth = 2;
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
  const nMacro = createPeriodicNoise(10, 611);
  const nMid = createPeriodicNoise(28, 722);
  const nFine = createPeriodicNoise(72, 833);
  const nStreak = createPeriodicNoise(8, 944);

  // Progressive wear curve: mild chipping at low values, heavily abraded ghostly remnants (~82-96% erased) at 1.0
  const w = Math.max(0, Math.min(1, wear));
  const wCurved = Math.pow(w, 0.9);
  const cutoff = 1.0 - wCurved * 0.84; // ~1.0 at 0, ~0.16 at 1.0
  const edgeSoft = 0.07 + w * 0.12;
  const baseFloorErase = Math.pow(w, 2.1) * 0.78; // strong uniform fade near 1.0 while keeping faint ghosts

  for (let y = 0; y < WEAR_H; y++) {
    const v = y / WEAR_H;
    // Longitudinal wheel-scrubbing streak bias
    for (let x = 0; x < WEAR_W; x++) {
      const u = x / WEAR_W;
      const macro = nMacro(u, v);
      const mid = nMid(u, v);
      const fine = nFine(u, v);
      const streak = nStreak(u * 0.5, v * 3.0);
      const grain = rng();

      // Combined abrasion field (higher = more likely to chip/erase paint)
      const noiseVal =
        macro * 0.34 +
        mid * 0.24 +
        streak * 0.18 +
        fine * 0.14 +
        grain * 0.10;

      // Soft threshold mapping around cutoff
      let erase = (noiseVal - (cutoff - edgeSoft)) / (edgeSoft * 2);
      erase = Math.max(0, Math.min(1, erase));
      // Smoothstep for natural worn paint edges
      erase = erase * erase * (3 - 2 * erase);

      // Extra hard aggregate pinholes even at lower wear values
      if (grain > 0.982 - w * 0.38) {
        erase = Math.max(erase, 0.68 + w * 0.32);
      }

      // Combine patchy chipping with overall uniform fade near wear = 1.0
      const finalErase = Math.min(1, Math.max(erase, baseFloorErase));
      // Cap at ~246/255 so faint ghost remnants remain realistically detectable at 1.0
      const alpha = Math.round(finalErase * (0.96 * (0.35 + 0.65 * wCurved)) * 255);
      const idx = (y * WEAR_W + x) * 4;
      data[idx] = 0;
      data[idx + 1] = 0;
      data[idx + 2] = 0;
      data[idx + 3] = Math.min(246, alpha);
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

    const vergeKey = cfg.vergeTheme;
    if (this.cache.vergeKey !== vergeKey) {
      const built = buildVergeTile(cfg.vergeTheme);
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
    if (!cfg.isPlaying) return;

    const travelSpeed = Math.max(0, cfg.speed);
    if (travelSpeed > 0) {
      // Positive scroll moves road toward local +X so car facing local -X (0 deg = LEFT) drives forward.
      this.scrollPos += travelSpeed * safeDt;
      this.streakTime += travelSpeed * safeDt;
      // Keep float precision crisp over multi-hour exhibition sessions
      if (this.scrollPos > 1e7) this.scrollPos %= 1e6;
      if (this.streakTime > 1e7) this.streakTime %= 1e6;
    }

    this.weatherTime += safeDt;
    if (this.weatherTime > 1e6) this.weatherTime %= 10000;

    const activeRain =
      cfg.weatherMode === 'rain' || cfg.weatherMode === 'sleet'
        ? Math.max(0, Math.min(1, cfg.rainAmount))
        : 0;
    const activeSnow =
      cfg.weatherMode === 'snow' || cfg.weatherMode === 'sleet'
        ? Math.max(0, Math.min(1, cfg.snowAmount))
        : 0;

    // Advance pooled rain ripples (scroll with road speed in road-local coordinates)
    if (activeRain > 0.01) {
      const rippleCount = Math.max(8, Math.round(activeRain * RIPPLE_POOL_SIZE));
      const spanHalf = 1350;
      const roadDx = travelSpeed * safeDt;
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

  public render(cfg: RoadConfig, isGuideActive = false): void {
    this.ensureTextures(cfg);

    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const zoom = Math.max(0.5, Math.min(2.5, cfg.cameraZoom));
    const maxOffset = Math.max(
      Math.hypot(cfg.offsetX, cfg.offsetY),
      Math.hypot(cfg.guideOffsetX, cfg.guideOffsetY)
    );
    const diag = Math.hypot(w / zoom, h / zoom) + maxOffset * 2 + 320;
    const halfSpan = diag * 0.65;
    const roadHalfW = cfg.roadWidth * 0.5;
    const rad = (cfg.angleDeg * Math.PI) / 180;
    const scroll = this.scrollPos;

    // Soft-clamped sunlight parameters (prevents white-out clipping even at sunIntensity = 2.0)
    const sunRaw = Math.max(0, Math.min(2, cfg.sunIntensity));
    const sunSoft = 1 - Math.exp(-sunRaw * 0.85); // 0 -> 0, 1 -> 0.57, 2 -> 0.82
    const sunRgb = this.getSunRgb(cfg.sunColor);
    const sunRad = (cfg.sunAngleDeg * Math.PI) / 180;
    const activeRain =
      cfg.weatherMode === 'rain' || cfg.weatherMode === 'sleet'
        ? Math.max(0, Math.min(1, cfg.rainAmount))
        : 0;
    const activeSnow =
      cfg.weatherMode === 'snow' || cfg.weatherMode === 'sleet'
        ? Math.max(0, Math.min(1, cfg.snowAmount))
        : 0;
    // Slight visual moisture response when raining without altering saved wetness slider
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

    // Transform to road local frame (local -X = forward direction; at 0° points LEFT)
    ctx.save();
    ctx.translate(cfg.offsetX, cfg.offsetY);
    ctx.rotate(rad);

    // 2. Outer Verge / Embankment scrolling along local +X
    const vergePattern = ctx.createPattern(this.cache.vergeCanvas, 'repeat');
    if (vergePattern) {
      const m = new DOMMatrix().translate(scroll % VERGE_W, 0);
      vergePattern.setTransform(m);
      ctx.fillStyle = vergePattern;
      // Upper & lower outer regions beyond the road edge
      ctx.fillRect(-halfSpan, -halfSpan, halfSpan * 2, halfSpan - roadHalfW + 2);
      ctx.fillRect(-halfSpan, roadHalfW - 2, halfSpan * 2, halfSpan - roadHalfW + 2);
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

    // 8. Road Markings (crosswalk, stop line, outer edge lines, center line, lane dividers)
    // Drawn into offscreen markingsCanvas when wear > 0.01 so destination-out chips ALL markings realistically!
    const drawAllMarkings = (mCtx: CanvasRenderingContext2D) => {
      if (cfg.showCrosswalk) {
        const cwInterval = Math.max(500, cfg.crosswalkInterval);
        const cwOff = ((scroll % cwInterval) + cwInterval) % cwInterval;
        const cwStart = -Math.ceil(halfSpan / cwInterval) * cwInterval - cwInterval + cwOff;
        const barW = Math.max(8, Math.min(60, cfg.crosswalkBarWidth));
        const barGap = Math.max(6, Math.min(60, cfg.crosswalkBarGap));
        const pitch = barW + barGap;
        const cwW = Math.min(cfg.crosswalkWidth, 400);

        // Compute usable carriageway width inside outer white edge lines & center bars symmetrically
        const usableEdgeClear = cfg.edgeLineEnabled ? cfg.edgeLineWidth * 0.5 + 8 : 10;
        const availableSpan = Math.max(barW, (innerHalfW - usableEdgeClear) * 2);
        const barCount = Math.max(1, Math.floor((availableSpan + barGap) / pitch));
        const totalBarsHeight = barCount * barW + (barCount - 1) * barGap;
        const startY = -totalBarsHeight * 0.5;

        mCtx.fillStyle = cfg.edgeLineColor;

        for (let x = cwStart; x < halfSpan + cwInterval; x += cwInterval) {
          for (let i = 0; i < barCount; i++) {
            const y = startY + i * pitch;
            mCtx.fillRect(x - cwW * 0.5, y, cwW, barW);
          }
          // Subtle crisp stop line ahead of crosswalk (toward forward -X)
          mCtx.fillRect(x - cwW * 0.5 - 52, -innerHalfW, 12, innerHalfW * 2);
        }
      }

      if (cfg.edgeLineEnabled) {
        mCtx.fillStyle = cfg.edgeLineColor;
        const ew = cfg.edgeLineWidth;
        mCtx.fillRect(-halfSpan, -innerHalfW - ew * 0.5, halfSpan * 2, ew);
        mCtx.fillRect(-halfSpan, innerHalfW - ew * 0.5, halfSpan * 2, ew);
      }

      const drawDashedLine = (y: number, width: number, color: string, dashLen: number, pitch: number) => {
        const safePitch = Math.max(dashLen + 16, pitch);
        const off = ((scroll % safePitch) + safePitch) % safePitch;
        const startX = -Math.ceil(halfSpan / safePitch) * safePitch - safePitch + off;
        mCtx.fillStyle = color;
        for (let x = startX; x < halfSpan + safePitch; x += safePitch) {
          mCtx.fillRect(x, y - width * 0.5, dashLen, width);
        }
      };

      const drawCenterMarking = (y: number) => {
        const cw = cfg.centerLineWidth;
        if (cfg.centerLineType === 'solid') {
          mCtx.fillStyle = cfg.centerLineColor;
          mCtx.fillRect(-halfSpan, y - cw * 0.5, halfSpan * 2, cw);
        } else if (cfg.centerLineType === 'dashed') {
          drawDashedLine(y, cw, cfg.centerLineColor, cfg.dashLength, cfg.dashPitch);
        } else if (cfg.centerLineType === 'double_yellow') {
          const doubleCol =
            cfg.centerLineColor.toLowerCase() === '#eceff3' || cfg.centerLineColor.toLowerCase() === '#eef1f5'
              ? '#eab308'
              : cfg.centerLineColor;
          const gap = Math.max(5, cw * 0.85);
          mCtx.fillStyle = doubleCol;
          mCtx.fillRect(-halfSpan, y - gap * 0.5 - cw, halfSpan * 2, cw);
          mCtx.fillRect(-halfSpan, y + gap * 0.5, halfSpan * 2, cw);
        }
      };

      if (laneCount === 1) {
        if (cfg.centerLineType !== 'none' && cfg.centerLineType !== 'dashed') {
          drawCenterMarking(0);
        }
      } else if (laneCount === 2) {
        drawCenterMarking(0);
      } else if (laneCount === 3) {
        for (let i = 1; i < 3; i++) {
          const y = -innerHalfW + i * laneWidth;
          drawDashedLine(y, cfg.laneDividerWidth, cfg.laneDividerColor, cfg.dashLength, cfg.dashPitch);
        }
      } else {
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

    // 10. Shoulder Hardware (Concrete Curb / W-beam Guardrail)
    this.drawShoulders(ctx, halfSpan, roadHalfW, scroll, cfg.shoulderStyle);

    // 11. Speed-Linked Motion Streaks / Shoulder Speed Lines
    if (cfg.motionStreaksIntensity > 0.02 && cfg.speed > 40) {
      const speedNorm = Math.min(1, (cfg.speed - 40) / 1100);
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

    // 11.5. Airborne Precipitation (Rain streaks & Snowflakes synced with cameraZoom and travel angle)
    if (activeRain > 0.01 || activeSnow > 0.01) {
      const viewHalfW = (w / zoom) * 0.58;
      const viewHalfH = (h / zoom) * 0.58;
      const viewDiagHalf = Math.hypot(viewHalfW, viewHalfH);

      ctx.save();
      ctx.rotate(rad);
      if (activeRain > 0.01) {
        this.drawRainStreaks(ctx, viewDiagHalf, activeRain, cfg.speed, sunRgb, sunSoft);
      }
      if (activeSnow > 0.01) {
        this.drawSnowFlakes(ctx, viewDiagHalf, activeSnow, sunRgb, sunSoft);
      }
      ctx.restore();
    }

    // 12. Vehicle Alignment Guide Frame & Center Axis (inside same camera zoom space)
    if (cfg.showGuide) {
      ctx.save();
      ctx.translate(cfg.guideOffsetX, cfg.guideOffsetY);
      ctx.rotate(rad);
      this.drawVehicleGuide(ctx, cfg, isGuideActive);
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

  private drawShoulders(
    ctx: CanvasRenderingContext2D,
    halfSpan: number,
    roadHalfW: number,
    scroll: number,
    style: RoadConfig['shoulderStyle']
  ): void {
    if (style === 'none') {
      // Subtle soft edge transition
      for (const side of [-1, 1]) {
        const yEdge = side * roadHalfW;
        ctx.fillStyle = 'rgba(10, 11, 14, 0.35)';
        ctx.fillRect(-halfSpan, yEdge - 2, halfSpan * 2, 4);
      }
      return;
    }

    const drawCurb = style === 'curb' || style === 'both';
    const drawRail = style === 'guardrail' || style === 'both';

    for (const side of [-1, 1]) {
      const yOuter = side * roadHalfW;

      if (drawCurb) {
        const curbW = 20;
        const yStart = side === -1 ? yOuter - curbW : yOuter;

        // Concrete curb body
        ctx.fillStyle = '#8b9098';
        ctx.fillRect(-halfSpan, yStart, halfSpan * 2, curbW);

        // Chamfered bright inner lip facing road
        ctx.fillStyle = '#b4b9c2';
        ctx.fillRect(-halfSpan, side === -1 ? yOuter - 4 : yOuter, halfSpan * 2, 4);

        // Outer shaded bevel
        ctx.fillStyle = '#5c6169';
        ctx.fillRect(-halfSpan, side === -1 ? yStart : yOuter + curbW - 4, halfSpan * 2, 4);

        // Segmented concrete curb block joints
        const blockLen = 96;
        const off = ((scroll % blockLen) + blockLen) % blockLen;
        const xStart = -Math.ceil(halfSpan / blockLen) * blockLen - blockLen + off;
        ctx.fillStyle = 'rgba(22, 25, 30, 0.68)';
        for (let x = xStart; x < halfSpan + blockLen; x += blockLen) {
          ctx.fillRect(x - 1, yStart, 2, curbW);
        }

        // Subtle contact shadow onto road edge
        ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
        ctx.fillRect(-halfSpan, side === -1 ? yOuter : yOuter - 3, halfSpan * 2, 3);
      }

      if (drawRail) {
        const railOffset = drawCurb ? 34 : 18;
        const railY = side * (roadHalfW + railOffset);
        const railW = 14;

        // Soft cast shadow beside guardrail
        ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
        ctx.fillRect(-halfSpan, railY - railW * 0.5 + side * 4, halfSpan * 2, railW + 4);

        // Guardrail vertical support posts at regular spacing
        const postSpacing = 220;
        const pOff = ((scroll % postSpacing) + postSpacing) % postSpacing;
        const pxStart = -Math.ceil(halfSpan / postSpacing) * postSpacing - postSpacing + pOff;
        for (let x = pxStart; x < halfSpan + postSpacing; x += postSpacing) {
          ctx.fillStyle = '#5a6069';
          ctx.fillRect(x - 5, railY + side * 4 - 4, 10, 11);
          ctx.fillStyle = '#9aa1ab';
          ctx.fillRect(x - 3, railY + side * 4 - 3, 6, 3);
        }

        // Top-down metallic W-beam rail
        const gGrad = ctx.createLinearGradient(0, railY - railW * 0.5, 0, railY + railW * 0.5);
        gGrad.addColorStop(0, '#6e757f');
        gGrad.addColorStop(0.24, '#cbd2dc');
        gGrad.addColorStop(0.5, '#7c838e');
        gGrad.addColorStop(0.76, '#d4dbe4');
        gGrad.addColorStop(1, '#555c65');
        ctx.fillStyle = gGrad;
        ctx.fillRect(-halfSpan, railY - railW * 0.5, halfSpan * 2, railW);

        // Subtle bolt heads / rail splice plates matching posts
        ctx.fillStyle = '#40464e';
        for (let x = pxStart; x < halfSpan + postSpacing; x += postSpacing) {
          ctx.fillRect(x - 1.5, railY - 1.5, 3, 3);
        }
      }
    }
  }

  private drawVehicleGuide(ctx: CanvasRenderingContext2D, cfg: RoadConfig, isActive = false): void {
    const scale = Math.max(0.5, Math.min(2.5, cfg.guideScale ?? 1));
    const gl = cfg.guideLength * scale;
    const gw = cfg.guideWidth * scale;
    const hl = gl * 0.5;
    const hw = gw * 0.5;

    ctx.save();
    ctx.globalAlpha = isActive ? Math.min(1, cfg.guideOpacity + 0.24) : cfg.guideOpacity;
    ctx.strokeStyle = cfg.guideColor;
    ctx.fillStyle = cfg.guideColor;

    // Subtle translucent fill while hovered or dragged
    if (isActive) {
      ctx.save();
      ctx.globalAlpha = 0.08;
      ctx.fillRect(-hl, -hw, gl, gw);
      ctx.restore();
    }

    // Fine outer dashed box
    ctx.lineWidth = isActive ? 2 : 1.5;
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
