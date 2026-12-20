import { SidewalkPattern } from '../types/road';

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createPeriodicNoise(gridSize: number, seed: number) {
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

export function parseHexRgb(hex: string): RgbColor {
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

export function mixRgb(a: RgbColor, b: RgbColor, t: number): RgbColor {
  const c = Math.max(0, Math.min(1, t));
  return {
    r: Math.round(a.r + (b.r - a.r) * c),
    g: Math.round(a.g + (b.g - a.g) * c),
    b: Math.round(a.b + (b.b - a.b) * c),
  };
}

export function shadeRgb(rgb: RgbColor, factor: number): RgbColor {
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

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function deriveFoliageThreeTone(baseHex: string, sunRgb: RgbColor): {
  shadow: RgbColor;
  base: RgbColor;
  highlight: RgbColor;
} {
  const base = parseHexRgb(baseHex || '#3a5a3a');
  // Deep cool-shifted foliage shadow (avoids muddy flat black)
  const shadow = mixRgb(shadeRgb(base, -0.54), { r: 16, g: 26, b: 30 }, 0.34);
  // Warm sun-kissed canopy highlight derived from base tone + ambient sunlight
  const lifted = shadeRgb(base, 0.32);
  const highlight = mixRgb(lifted, mixRgb(sunRgb, { r: 235, g: 230, b: 190 }, 0.35), 0.3);
  return { shadow, base, highlight };
}

export const SIDEWALK_SIZE = 512;
export const TREE_TEX_SIZE = 224;
export const SHRUB_TEX_SIZE = 128;
export const CURB_TILE_W = 512;
export const CURB_TILE_H = 32;
export const GRATE_W = 128;
export const GRATE_H = 36;

export interface TreeSpriteVariant {
  baseCanvas: HTMLCanvasElement;
  highlightCanvas: HTMLCanvasElement;
  shadowCanvas: HTMLCanvasElement;
  snowCanvas: HTMLCanvasElement;
}

export interface ShrubSpriteVariant {
  baseCanvas: HTMLCanvasElement;
  highlightCanvas: HTMLCanvasElement;
  shadowCanvas: HTMLCanvasElement;
  snowCanvas: HTMLCanvasElement;
}

function drawSlabPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  chamfer: number,
  interlockWave = false
): void {
  const c = Math.max(0, Math.min(chamfer, Math.min(w, h) * 0.24));
  ctx.beginPath();
  if (interlockWave && w > 18 && h > 14) {
    // Classic Japanese/European interlocking chamfered paver silhouette
    const notch = Math.min(3.5, Math.min(w, h) * 0.08);
    ctx.moveTo(x + c, y);
    ctx.lineTo(x + w * 0.34, y);
    ctx.lineTo(x + w * 0.39, y + notch);
    ctx.lineTo(x + w * 0.61, y + notch);
    ctx.lineTo(x + w * 0.66, y);
    ctx.lineTo(x + w - c, y);
    ctx.lineTo(x + w, y + c);
    ctx.lineTo(x + w, y + h - c);
    ctx.lineTo(x + w - c, y + h);
    ctx.lineTo(x + w * 0.66, y + h);
    ctx.lineTo(x + w * 0.61, y + h + notch * 0.85);
    ctx.lineTo(x + w * 0.39, y + h + notch * 0.85);
    ctx.lineTo(x + w * 0.34, y + h);
    ctx.lineTo(x + c, y + h);
    ctx.lineTo(x, y + h - c);
    ctx.lineTo(x, y + c);
  } else if (c > 0.3) {
    ctx.moveTo(x + c, y);
    ctx.lineTo(x + w - c, y);
    ctx.lineTo(x + w, y + c);
    ctx.lineTo(x + w, y + h - c);
    ctx.lineTo(x + w - c, y + h);
    ctx.lineTo(x + c, y + h);
    ctx.lineTo(x, y + h - c);
    ctx.lineTo(x, y + c);
  } else {
    ctx.rect(x, y, w, h);
  }
  ctx.closePath();
}

function paintConcreteSlab(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  joint: number,
  rng: () => number,
  options: {
    chamfer: number;
    interlock?: boolean;
    replacementChance: number;
    baseLum: number;
    tintPalette?: RgbColor[];
    castFinish?: boolean;
  }
): void {
  const halfJ = joint * 0.5;
  const sx = x + halfJ;
  const sy = y + halfJ;
  const sw = Math.max(2, w - joint);
  const sh = Math.max(2, h - joint);
  const isReplacement = rng() < options.replacementChance;

  // Individual slab color variation + rare newer replacement/repair tile
  let r: number;
  let g: number;
  let b: number;
  if (isReplacement) {
    const fresher = rng() > 0.42;
    const lum = fresher ? options.baseLum + 18 + rng() * 14 : options.baseLum - 15 - rng() * 10;
    const wShift = Math.round((rng() - 0.5) * 8);
    r = lum + wShift;
    g = lum + Math.round(wShift * 0.4) + 1;
    b = lum - Math.round(wShift * 0.3) + 3;
  } else if (options.tintPalette && options.tintPalette.length > 0 && rng() > 0.25) {
    const pick = options.tintPalette[Math.floor(rng() * options.tintPalette.length)];
    const jitter = (rng() - 0.5) * 18;
    r = pick.r + jitter;
    g = pick.g + jitter;
    b = pick.b + jitter;
  } else {
    const lum = options.baseLum + (rng() - 0.5) * 20;
    const warm = (rng() - 0.5) * 9;
    r = lum + warm;
    g = lum + warm * 0.35 + 1.5;
    b = lum - warm * 0.35 + 3.5;
  }

  r = Math.max(26, Math.min(185, Math.round(r)));
  g = Math.max(28, Math.min(188, Math.round(g)));
  b = Math.max(32, Math.min(192, Math.round(b)));

  // 1. Subtle recessed mortar joint AO halo beneath slab edge
  ctx.save();
  const haloExpand = Math.min(0.9, Math.max(0.25, joint * 0.45));
  drawSlabPath(ctx, sx - haloExpand, sy - haloExpand, sw + haloExpand * 2, sh + haloExpand * 2, options.chamfer + haloExpand * 0.6, options.interlock);
  ctx.strokeStyle = isReplacement ? 'rgba(10, 12, 16, 0.72)' : 'rgba(8, 10, 14, 0.64)';
  ctx.lineWidth = Math.max(0.4, Math.min(3.5, joint * 0.85));
  ctx.stroke();

  // 2. Main slab fill clipped so blotches, broom finish, cracks & pores stay cleanly inside
  drawSlabPath(ctx, sx, sy, sw, sh, options.chamfer, options.interlock);
  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fill();
  ctx.save();
  ctx.clip();

  // Subtle internal surface gradient (mimics slightly convex weathered precast face)
  const faceGrad = ctx.createLinearGradient(sx, sy, sx + sw, sy + sh);
  faceGrad.addColorStop(0, 'rgba(255, 255, 255, 0.065)');
  faceGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
  faceGrad.addColorStop(1, 'rgba(0, 0, 0, 0.11)');
  ctx.fillStyle = faceGrad;
  ctx.fillRect(sx, sy, sw, sh);

  // Damp absorption / aged patina mottling inside slab
  const blotchCount = options.castFinish ? 5 : 2;
  for (let m = 0; m < blotchCount; m++) {
    if (rng() > 0.68 && !options.castFinish) continue;
    const bx = sx + rng() * sw;
    const by = sy + rng() * sh;
    const br = Math.max(sw, sh) * (0.28 + rng() * 0.45);
    const isDark = rng() > 0.34;
    const mg = ctx.createRadialGradient(bx, by, 1, bx, by, br);
    mg.addColorStop(0, isDark ? 'rgba(16, 20, 26, 0.22)' : 'rgba(235, 238, 244, 0.1)');
    mg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = mg;
    ctx.fillRect(sx, sy, sw, sh);
  }

  // Fine directional broom-finish texture on poured architectural concrete
  if (options.castFinish) {
    const lineCount = Math.round(sh * 0.65);
    for (let l = 0; l < lineCount; l++) {
      const ly = sy + rng() * sh;
      const bright = rng() > 0.5 ? 255 : 0;
      ctx.fillStyle = `rgba(${bright},${bright},${bright},${(0.025 + rng() * 0.045).toFixed(3)})`;
      ctx.fillRect(sx, ly, sw, 1);
    }
  }

  // Fine mineral sand / aggregate speckles
  const speckles = Math.round(Math.min(180, Math.max(14, (sw * sh) / 68)));
  for (let i = 0; i < speckles; i++) {
    const px = sx + rng() * sw;
    const py = sy + rng() * sh;
    const isLight = rng() > 0.48;
    const sz = rng() > 0.86 ? 1.8 : 1.1;
    ctx.fillStyle = isLight
      ? `rgba(232,235,240,${(0.05 + rng() * 0.09).toFixed(3)})`
      : `rgba(12,14,18,${(0.06 + rng() * 0.12).toFixed(3)})`;
    ctx.fillRect(px, py, sz, sz);
  }

  // Hairline micro-crack on occasional older slabs
  if (!isReplacement && rng() < (options.castFinish ? 0.42 : 0.11) && sw > 26 && sh > 22) {
    let cx = sx + (0.15 + rng() * 0.7) * sw;
    let cy = sy + (rng() > 0.5 ? 0 : sh);
    let ang = cy === sy ? Math.PI * 0.5 + (rng() - 0.5) * 0.9 : -Math.PI * 0.5 + (rng() - 0.5) * 0.9;
    ctx.strokeStyle = 'rgba(14, 16, 20, 0.44)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    const steps = 3 + Math.floor(rng() * 5);
    for (let s = 0; s < steps; s++) {
      ang += (rng() - 0.5) * 0.75;
      cx += Math.cos(ang) * (5 + rng() * 12);
      cy += Math.sin(ang) * (5 + rng() * 12);
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  // Corner chip / spalling exposing slightly darker inner aggregate
  if (!isReplacement && rng() < 0.24 && sw > 16 && sh > 14) {
    const right = rng() > 0.5;
    const bottom = rng() > 0.5;
    const cw = 3 + rng() * Math.min(7, sw * 0.18);
    const ch = 2.5 + rng() * Math.min(6, sh * 0.18);
    const cx = right ? sx + sw : sx;
    const cy = bottom ? sy + sh : sy;
    ctx.fillStyle = 'rgba(20, 22, 26, 0.62)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + (right ? -cw : cw), cy);
    ctx.lineTo(cx + (right ? -cw * 0.4 : cw * 0.4), cy + (bottom ? -ch * 0.65 : ch * 0.65));
    ctx.lineTo(cx, cy + (bottom ? -ch : ch));
    ctx.closePath();
    ctx.fill();
  }

  // Perimeter inner bevel lighting (top-left bright lip / bottom-right deep bevel)
  ctx.lineWidth = Math.max(1.2, Math.min(2.6, Math.min(sw, sh) * 0.06));
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
  ctx.beginPath();
  ctx.moveTo(sx + 0.5, sy + sh - 1);
  ctx.lineTo(sx + 0.5, sy + 0.5);
  ctx.lineTo(sx + sw - 1, sy + 0.5);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.moveTo(sx + sw - 0.5, sy + 1);
  ctx.lineTo(sx + sw - 0.5, sy + sh - 0.5);
  ctx.lineTo(sx + 1, sy + sh - 0.5);
  ctx.stroke();

  ctx.restore();
  ctx.restore();
}

export function buildSidewalkTile(
  pattern: SidewalkPattern,
  tileScale: number,
  jointWidth: number
): { canvas: HTMLCanvasElement; baseColor: string } {
  const canvas = makeCanvas(SIDEWALK_SIZE, SIDEWALK_SIZE);
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const safeScale = Math.max(0.2, Math.min(2.0, tileScale || 1.0));
  const safeJoint = Math.max(0.2, Math.min(5.0, jointWidth || 2.0));

  const seedMap: Record<SidewalkPattern, number> = {
    grid: 40811,
    running_bond: 41923,
    herringbone: 42737,
    interlocking: 43853,
    cast_concrete: 44969,
  };
  const rng = mulberry32(seedMap[pattern] ?? 40811);

  // Recessed mortar / sand joint bed
  ctx.fillStyle = pattern === 'cast_concrete' ? '#2c2f35' : '#212429';
  ctx.fillRect(0, 0, SIDEWALK_SIZE, SIDEWALK_SIZE);
  for (let i = 0; i < 4200; i++) {
    const px = rng() * SIDEWALK_SIZE;
    const py = rng() * SIDEWALK_SIZE;
    const l = Math.round(22 + rng() * 32);
    ctx.fillStyle = `rgba(${l},${l + 1},${l + 2},0.35)`;
    ctx.fillRect(px, py, 1.5, 1.5);
  }

  const drawWrapped = (fn: (ox: number, oy: number) => void) => {
    for (const ox of [-SIDEWALK_SIZE, 0, SIDEWALK_SIZE]) {
      for (const oy of [-SIDEWALK_SIZE, 0, SIDEWALK_SIZE]) {
        fn(ox, oy);
      }
    }
  };

  if (pattern === 'grid') {
    const count = Math.max(3, Math.min(28, Math.round(8 / safeScale)));
    const cell = SIDEWALK_SIZE / count;
    const ch = Math.min(1.8, Math.max(0.2, cell * 0.045));
    const jEff = Math.min(safeJoint, cell * 0.36);
    for (let ry = 0; ry < count; ry++) {
      for (let cx = 0; cx < count; cx++) {
        paintConcreteSlab(ctx, cx * cell, ry * cell, cell, cell, jEff, rng, {
          chamfer: ch,
          replacementChance: 0.065,
          baseLum: 74,
        });
      }
    }
  } else if (pattern === 'running_bond') {
    const rawRows = Math.max(4, Math.min(36, Math.round(10 / safeScale)));
    const rows = rawRows % 2 === 0 ? rawRows : rawRows + 1;
    const cols = Math.max(2, Math.round(rows / 2));
    const sw = SIDEWALK_SIZE / cols;
    const sh = SIDEWALK_SIZE / rows;
    const ch = Math.min(1.8, Math.max(0.2, Math.min(sw, sh) * 0.06));
    const jEff = Math.min(safeJoint, Math.min(sw, sh) * 0.34);
    for (let ry = 0; ry < rows; ry++) {
      const offsetX = ry % 2 === 1 ? sw * 0.5 : 0;
      for (let cx = -1; cx <= cols; cx++) {
        const bx = cx * sw + offsetX;
        const by = ry * sh;
        if (bx + sw <= 0 || bx >= SIDEWALK_SIZE) continue;
        const wrapCol = ((cx % cols) + cols) % cols;
        const localRng = mulberry32(41923 + ry * 997 + wrapCol * 313);
        paintConcreteSlab(ctx, bx, by, sw, sh, jEff, localRng, {
          chamfer: ch,
          replacementChance: 0.06,
          baseLum: 76,
        });
      }
    }
  } else if (pattern === 'herringbone') {
    // Provably exact seamless 2x1 herringbone tiling on M x M grid (M multiple of 4)
    const k = Math.max(2, Math.min(12, Math.round(4 / safeScale)));
    const M = 4 * k;
    const unit = SIDEWALK_SIZE / M;
    const palette: RgbColor[] = [
      { r: 84, g: 82, b: 80 },
      { r: 74, g: 76, b: 80 },
      { r: 92, g: 85, b: 78 },
      { r: 68, g: 70, b: 74 },
      { r: 98, g: 92, b: 86 },
    ];
    for (let gy = 0; gy < M; gy++) {
      for (let gx = 0; gx < M; gx++) {
        const s = (gx + gy) % 4;
        if (s !== 0 && s !== 2) continue;
        const isHoriz = s === 0;
        const bx = gx * unit;
        const by = gy * unit;
        const bw = isHoriz ? unit * 2 : unit;
        const bh = isHoriz ? unit : unit * 2;
        const brickSeed = 9001 + gx * 131 + gy * 977;
        const crossesX = bx + bw > SIDEWALK_SIZE + 0.01;
        const crossesY = by + bh > SIDEWALK_SIZE + 0.01;
        const localRng = mulberry32(brickSeed);
        paintConcreteSlab(ctx, bx, by, bw, bh, Math.min(safeJoint, unit * 0.28), localRng, {
          chamfer: Math.min(1.6, Math.max(0.15, unit * 0.08)),
          replacementChance: 0.055,
          baseLum: 82,
          tintPalette: palette,
        });
        if (crossesX || crossesY) {
          drawWrapped((ox, oy) => {
            if (ox === 0 && oy === 0) return;
            const nx = bx + ox;
            const ny = by + oy;
            if (nx + bw <= 0 || nx >= SIDEWALK_SIZE || ny + bh <= 0 || ny >= SIDEWALK_SIZE) return;
            paintConcreteSlab(ctx, nx, ny, bw, bh, Math.min(safeJoint, unit * 0.28), mulberry32(brickSeed), {
              chamfer: Math.min(1.6, Math.max(0.15, unit * 0.08)),
              replacementChance: 0.055,
              baseLum: 82,
              tintPalette: palette,
            });
          });
        }
      }
    }
  } else if (pattern === 'interlocking') {
    const rawRows = Math.max(4, Math.min(32, Math.round(10 / safeScale)));
    const rows = rawRows % 2 === 0 ? rawRows : rawRows + 1;
    const cols = Math.max(3, Math.round(rows * 0.6));
    const sw = SIDEWALK_SIZE / cols;
    const sh = SIDEWALK_SIZE / rows;
    const jEff = Math.min(safeJoint, Math.min(sw, sh) * 0.34);
    const palette: RgbColor[] = [
      { r: 80, g: 82, b: 86 },
      { r: 92, g: 84, b: 78 },
      { r: 72, g: 76, b: 82 },
      { r: 88, g: 88, b: 86 },
      { r: 98, g: 90, b: 82 },
    ];
    for (let ry = 0; ry < rows; ry++) {
      const offsetX = ry % 2 === 1 ? sw * 0.5 : 0;
      for (let cx = -1; cx <= cols; cx++) {
        const bx = cx * sw + offsetX;
        const by = ry * sh;
        const wrapCol = ((cx % cols) + cols) % cols;
        const localRng = mulberry32(6007 + ry * 179 + wrapCol * 733);
        if (bx + sw <= 0 || bx >= SIDEWALK_SIZE) continue;
        paintConcreteSlab(ctx, bx, by, sw, sh, jEff, localRng, {
          chamfer: Math.min(3.0, Math.max(0.25, Math.min(sw, sh) * 0.12)),
          interlock: true,
          replacementChance: 0.06,
          baseLum: 82,
          tintPalette: palette,
        });
      }
    }
  } else {
    // 'cast_concrete': poured architectural slabs with infrequent saw-cut joints
    const count = Math.max(2, Math.min(12, Math.round(3 / safeScale)));
    const cell = SIDEWALK_SIZE / count;
    for (let ry = 0; ry < count; ry++) {
      for (let cx = 0; cx < count; cx++) {
        paintConcreteSlab(ctx, cx * cell, ry * cell, cell, cell, Math.max(0.25, Math.min(cell * 0.25, safeJoint * 0.72)), rng, {
          chamfer: Math.min(0.8, cell * 0.02),
          replacementChance: 0.09,
          baseLum: 78,
          castFinish: true,
        });
      }
    }
  }

  // Scattered fine dusty grit settled inside grooves across the whole sidewalk tile
  for (let i = 0; i < 1600; i++) {
    const px = rng() * SIDEWALK_SIZE;
    const py = rng() * SIDEWALK_SIZE;
    const bright = rng() > 0.55;
    ctx.fillStyle = bright
      ? `rgba(218, 214, 206, ${(0.04 + rng() * 0.07).toFixed(3)})`
      : `rgba(14, 16, 20, ${(0.06 + rng() * 0.11).toFixed(3)})`;
    ctx.fillRect(px, py, 1.3, 1.3);
  }

  return { canvas, baseColor: '#43474d' };
}

function drawOvateLeaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  wid: number,
  ang: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(-len * 0.5, 0);
  ctx.quadraticCurveTo(0, -wid * 0.72, len * 0.5, 0);
  ctx.quadraticCurveTo(0, wid * 0.72, -len * 0.5, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Generates 4 cached photorealistic street-tree canopy sprites with:
 * trunk & forked branches -> deep interior shadow -> organic leaf clusters -> sunlit highlight mask -> irregular snow cap -> canopy shadow mask
 */
export function buildTreeSprites(treeColorHex: string, sunRgb: RgbColor): TreeSpriteVariant[] {
  const tones = deriveFoliageThreeTone(treeColorHex, sunRgb);
  const variants: TreeSpriteVariant[] = [];

  for (let v = 0; v < 4; v++) {
    const rng = mulberry32(81203 + v * 9973);
    const size = TREE_TEX_SIZE;
    const cx = size * 0.5;
    const cy = size * 0.5;
    const outerR = size * 0.37;

    const baseCanvas = makeCanvas(size, size);
    const bCtx = baseCanvas.getContext('2d')!;
    const highlightCanvas = makeCanvas(size, size);
    const hCtx = highlightCanvas.getContext('2d')!;
    const shadowCanvas = makeCanvas(size, size);
    const sCtx = shadowCanvas.getContext('2d')!;
    const snowCanvas = makeCanvas(size, size);
    const nCtx = snowCanvas.getContext('2d')!;

    // 1. Primary branch anchor lobes (organic irregular botanical crown)
    const branchCount = 5 + (v % 3);
    const branchAngles: number[] = [];
    const lobeCenters: Array<{ x: number; y: number; r: number }> = [];

    for (let b = 0; b < branchCount; b++) {
      const ang = (b / branchCount) * Math.PI * 2 + (rng() - 0.5) * 0.48;
      branchAngles.push(ang);
      const dist = outerR * (0.42 + rng() * 0.24);
      const lx = cx + Math.cos(ang) * dist;
      const ly = cy + Math.sin(ang) * dist;
      const lr = outerR * (0.34 + rng() * 0.16);
      lobeCenters.push({ x: lx, y: ly, r: lr });

      // Sub-branch offshoot for natural asymmetry
      if (rng() > 0.32) {
        const subAng = ang + (rng() > 0.5 ? 0.42 : -0.42);
        const sd = outerR * (0.58 + rng() * 0.16);
        lobeCenters.push({
          x: cx + Math.cos(subAng) * sd,
          y: cy + Math.sin(subAng) * sd,
          r: outerR * (0.22 + rng() * 0.12),
        });
      }
    }
    // Central crown hub
    lobeCenters.push({ x: cx + (rng() - 0.5) * 8, y: cy + (rng() - 0.5) * 8, r: outerR * 0.38 });

    // Soft leafy ground drop shadow mask
    sCtx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    for (const lobe of lobeCenters) {
      const g = sCtx.createRadialGradient(lobe.x, lobe.y, lobe.r * 0.2, lobe.x, lobe.y, lobe.r * 1.18);
      g.addColorStop(0, 'rgba(0, 0, 0, 0.42)');
      g.addColorStop(0.75, 'rgba(0, 0, 0, 0.22)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      sCtx.fillStyle = g;
      sCtx.beginPath();
      sCtx.arc(lobe.x, lobe.y, lobe.r * 1.18, 0, Math.PI * 2);
      sCtx.fill();
    }

    // 2. Layer 1: Deep interior canopy shadow clusters
    for (const lobe of lobeCenters) {
      const shCol = shadeRgb(tones.shadow, -0.14);
      const sg = bCtx.createRadialGradient(lobe.x, lobe.y, 2, lobe.x, lobe.y, lobe.r * 1.02);
      sg.addColorStop(0, `rgba(${shCol.r},${shCol.g},${shCol.b},0.95)`);
      sg.addColorStop(0.72, `rgba(${tones.shadow.r},${tones.shadow.g},${tones.shadow.b},0.88)`);
      sg.addColorStop(1, `rgba(${tones.shadow.r},${tones.shadow.g},${tones.shadow.b},0)`);
      bCtx.fillStyle = sg;
      bCtx.beginPath();
      bCtx.arc(lobe.x, lobe.y, lobe.r * 1.02, 0, Math.PI * 2);
      bCtx.fill();
    }

    // 3. Layer 2: Trunk hub & gnarled radiating branches (visible peeking through foliage gaps!)
    bCtx.save();
    bCtx.lineCap = 'round';
    for (let b = 0; b < branchAngles.length; b++) {
      const ang = branchAngles[b];
      const len = outerR * (0.58 + rng() * 0.22);
      const midX = cx + Math.cos(ang + (rng() - 0.5) * 0.22) * len * 0.55;
      const midY = cy + Math.sin(ang + (rng() - 0.5) * 0.22) * len * 0.55;
      const endX = cx + Math.cos(ang) * len;
      const endY = cy + Math.sin(ang) * len;

      // Dark bark body
      bCtx.strokeStyle = '#382c22';
      bCtx.lineWidth = 4.6 + rng() * 2.2;
      bCtx.beginPath();
      bCtx.moveTo(cx, cy);
      bCtx.quadraticCurveTo(midX, midY, endX, endY);
      bCtx.stroke();

      // Lighter weathered bark ridge
      bCtx.strokeStyle = 'rgba(116, 94, 72, 0.55)';
      bCtx.lineWidth = 1.6;
      bCtx.beginPath();
      bCtx.moveTo(cx - 1, cy - 1);
      bCtx.quadraticCurveTo(midX - 1, midY - 1, endX - 1, endY - 1);
      bCtx.stroke();

      // Forked twig
      const fAng = ang + (rng() > 0.5 ? 0.5 : -0.5);
      bCtx.strokeStyle = '#3a2d23';
      bCtx.lineWidth = 2.4;
      bCtx.beginPath();
      bCtx.moveTo(midX, midY);
      bCtx.lineTo(midX + Math.cos(fAng) * (outerR * 0.26), midY + Math.sin(fAng) * (outerR * 0.26));
      bCtx.stroke();
    }
    // Central trunk knot
    bCtx.fillStyle = '#2d231b';
    bCtx.beginPath();
    bCtx.arc(cx, cy, 8.5, 0, Math.PI * 2);
    bCtx.fill();
    bCtx.restore();

    // 4. Layer 3: Organic multi-scale foliage clusters (hundreds of individual leaves, NOT flat circles)
    const leafCount = 310;
    for (let i = 0; i < leafCount; i++) {
      const lobe = lobeCenters[Math.floor(rng() * lobeCenters.length)];
      const a = rng() * Math.PI * 2;
      const dist = Math.sqrt(rng()) * lobe.r * 0.96;
      const lx = lobe.x + Math.cos(a) * dist;
      const ly = lobe.y + Math.sin(a) * dist;
      // Leave tiny natural interior gaps revealing dark depth & branches
      const centerDist = Math.hypot(lx - cx, ly - cy);
      if (centerDist < 12 && rng() > 0.42) continue;

      const tShade = (rng() - 0.35) * 0.85;
      const tone =
        tShade < -0.1
          ? mixRgb(tones.shadow, tones.base, Math.max(0, 1 + tShade * 1.4))
          : mixRgb(tones.base, tones.highlight, Math.min(1, tShade * 0.72));
      const leafLen = 6 + rng() * 9.5;
      const leafWid = 3.6 + rng() * 5.2;
      const leafAng = rng() * Math.PI * 2;
      bCtx.fillStyle = `rgba(${tone.r},${tone.g},${tone.b},${(0.76 + rng() * 0.22).toFixed(3)})`;
      drawOvateLeaf(bCtx, lx, ly, leafLen, leafWid, leafAng);
    }

    // 5. Layer 4: Sunlit highlight outer leaf tips (cached separately for directional sun shift!)
    const hiCount = 135;
    for (let i = 0; i < hiCount; i++) {
      const lobe = lobeCenters[Math.floor(rng() * lobeCenters.length)];
      const a = rng() * Math.PI * 2;
      const dist = Math.pow(rng(), 0.65) * lobe.r * 0.86;
      const lx = lobe.x + Math.cos(a) * dist;
      const ly = lobe.y + Math.sin(a) * dist;
      const hiMix = mixRgb(tones.highlight, sunRgb, 0.12 + rng() * 0.24);
      hCtx.fillStyle = `rgba(${hiMix.r},${hiMix.g},${hiMix.b},${(0.32 + rng() * 0.42).toFixed(3)})`;
      drawOvateLeaf(hCtx, lx, ly, 4.5 + rng() * 7.5, 2.8 + rng() * 4.2, rng() * Math.PI * 2);
    }

    // 6. Layer 5: Irregular snow-cap patches following real leaf clumps
    for (const lobe of lobeCenters) {
      for (let s = 0; s < 14; s++) {
        const a = rng() * Math.PI * 2;
        const d = Math.sqrt(rng()) * lobe.r * 0.78;
        const sx = lobe.x + Math.cos(a) * d;
        const sy = lobe.y + Math.sin(a) * d;
        const sr = 5 + rng() * 12;
        const sg = nCtx.createRadialGradient(sx, sy, 1, sx, sy, sr);
        sg.addColorStop(0, 'rgba(246, 250, 255, 0.92)');
        sg.addColorStop(0.68, 'rgba(234, 242, 250, 0.72)');
        sg.addColorStop(1, 'rgba(224, 236, 248, 0)');
        nCtx.fillStyle = sg;
        nCtx.beginPath();
        nCtx.arc(sx, sy, sr, 0, Math.PI * 2);
        nCtx.fill();
      }
    }

    variants.push({ baseCanvas, highlightCanvas, shadowCanvas, snowCanvas });
  }

  return variants;
}

/**
 * Generates 3 cached photorealistic flowerbed/low-shrub sprites with twigs, granular leaves & multi-color blossoms.
 */
export function buildShrubSprites(sunRgb: RgbColor, flowerMix = 0.6): ShrubSpriteVariant[] {
  const shrubHexPalette = ['#314a30', '#385134', '#2c4430'];
  const flowerPalette: RgbColor[] = [
    { r: 220, g: 56, b: 68 },   // red
    { r: 245, g: 204, b: 62 },  // yellow
    { r: 246, g: 244, b: 238 }, // white
    { r: 240, g: 122, b: 162 }, // pink
    { r: 96, g: 158, b: 232 },  // blue
    { r: 178, g: 122, b: 224 }, // lavender
  ];
  const mix = Math.max(0, Math.min(1, flowerMix));
  const variants: ShrubSpriteVariant[] = [];

  for (let v = 0; v < 3; v++) {
    const tones = deriveFoliageThreeTone(shrubHexPalette[v], sunRgb);
    const rng = mulberry32(94513 + v * 4129);
    const size = SHRUB_TEX_SIZE;
    const cx = size * 0.5;
    const cy = size * 0.5;
    const rx = size * 0.38;
    const ry = size * 0.30;

    const baseCanvas = makeCanvas(size, size);
    const bCtx = baseCanvas.getContext('2d')!;
    const highlightCanvas = makeCanvas(size, size);
    const hCtx = highlightCanvas.getContext('2d')!;
    const shadowCanvas = makeCanvas(size, size);
    const sCtx = shadowCanvas.getContext('2d')!;
    const snowCanvas = makeCanvas(size, size);
    const nCtx = snowCanvas.getContext('2d')!;

    // Soft elongated shadow mask
    const shGrad = sCtx.createRadialGradient(cx, cy, ry * 0.15, cx, cy, rx * 1.18);
    shGrad.addColorStop(0, 'rgba(0, 0, 0, 0.44)');
    shGrad.addColorStop(0.72, 'rgba(0, 0, 0, 0.25)');
    shGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    sCtx.fillStyle = shGrad;
    sCtx.beginPath();
    sCtx.ellipse(cx, cy, rx * 1.18, ry * 1.16, 0, 0, Math.PI * 2);
    sCtx.fill();

    // Subtle dark garden soil mulch rim when flowers are mixed in
    if (mix > 0.04) {
      bCtx.fillStyle = 'rgba(48, 36, 26, 0.82)';
      bCtx.beginPath();
      bCtx.ellipse(cx, cy, rx * 1.06, ry * 1.08, 0, 0, Math.PI * 2);
      bCtx.fill();
      bCtx.strokeStyle = 'rgba(116, 118, 122, 0.45)';
      bCtx.lineWidth = 2;
      bCtx.stroke();
    }

    // Deep interior shadow bed
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + rng() * 0.4;
      const kx = cx + Math.cos(a) * rx * 0.32;
      const ky = cy + Math.sin(a) * ry * 0.32;
      bCtx.fillStyle = `rgba(${tones.shadow.r},${tones.shadow.g},${tones.shadow.b},0.88)`;
      bCtx.beginPath();
      bCtx.ellipse(kx, ky, rx * 0.56, ry * 0.56, a, 0, Math.PI * 2);
      bCtx.fill();
    }

    // Fine dark twigs peeking out inside bush core
    bCtx.strokeStyle = 'rgba(54, 42, 30, 0.72)';
    bCtx.lineWidth = 1.6;
    for (let t = 0; t < 7; t++) {
      const a = rng() * Math.PI * 2;
      bCtx.beginPath();
      bCtx.moveTo(cx, cy);
      bCtx.lineTo(cx + Math.cos(a) * rx * 0.65, cy + Math.sin(a) * ry * 0.65);
      bCtx.stroke();
    }

    // Dense granular ovate leaf clusters
    for (let i = 0; i < 200; i++) {
      const a = rng() * Math.PI * 2;
      const d = Math.sqrt(rng());
      const lx = cx + Math.cos(a) * rx * d * 0.96;
      const ly = cy + Math.sin(a) * ry * d * 0.96;
      const shadeMix = (rng() - 0.3) * 0.9;
      const col =
        shadeMix < 0
          ? mixRgb(tones.shadow, tones.base, Math.max(0, 1 + shadeMix))
          : mixRgb(tones.base, tones.highlight, Math.min(1, shadeMix * 0.75));
      bCtx.fillStyle = `rgba(${col.r},${col.g},${col.b},${(0.76 + rng() * 0.22).toFixed(3)})`;
      drawOvateLeaf(bCtx, lx, ly, 3.8 + rng() * 5.2, 2.3 + rng() * 3.0, rng() * Math.PI * 2);
    }

    // Sunlit outer leaf speckles
    for (let i = 0; i < 65; i++) {
      const a = rng() * Math.PI * 2;
      const d = Math.pow(rng(), 0.7);
      const lx = cx + Math.cos(a) * rx * d * 0.85;
      const ly = cy + Math.sin(a) * ry * d * 0.85;
      const hi = mixRgb(tones.highlight, sunRgb, 0.22);
      hCtx.fillStyle = `rgba(${hi.r},${hi.g},${hi.b},${(0.32 + rng() * 0.42).toFixed(3)})`;
      drawOvateLeaf(hCtx, lx, ly, 3 + rng() * 4.5, 2 + rng() * 2.5, rng() * Math.PI * 2);
    }

    // Clustered multi-color garden blossoms (controlled by flowerMix: 0..1)
    if (mix > 0.02) {
      const flowerCount = Math.round(mix * 36 + (rng() * 6));
      for (let f = 0; f < flowerCount; f++) {
        // Cluster blossoms naturally in small color patches rather than pure confetti
        const patchIdx = Math.floor(rng() * 4);
        const pAng = (patchIdx / 4) * Math.PI * 2 + v * 0.7;
        const fx = cx + Math.cos(pAng) * rx * 0.34 + (rng() - 0.5) * rx * 0.72;
        const fy = cy + Math.sin(pAng) * ry * 0.34 + (rng() - 0.5) * ry * 0.72;
        if (Math.hypot((fx - cx) / rx, (fy - cy) / ry) > 0.94) continue;

        const baseCol = flowerPalette[(patchIdx + v * 2 + (rng() > 0.55 ? 1 : 0)) % flowerPalette.length];
        const petalCol = mixRgb(baseCol, sunRgb, 0.14);
        const petalR = 1.6 + rng() * 1.45;
        const petals = rng() > 0.45 ? 5 : 4;
        const rot0 = rng() * Math.PI * 2;

        // Subtle blossom drop shadow onto dark leaves
        bCtx.fillStyle = 'rgba(10, 14, 10, 0.36)';
        bCtx.beginPath();
        bCtx.arc(fx + 0.8, fy + 0.8, petalR * 1.45, 0, Math.PI * 2);
        bCtx.fill();

        // Draw crisp tiny petals
        bCtx.fillStyle = `rgb(${petalCol.r},${petalCol.g},${petalCol.b})`;
        for (let p = 0; p < petals; p++) {
          const pa = rot0 + (p / petals) * Math.PI * 2;
          bCtx.beginPath();
          bCtx.arc(fx + Math.cos(pa) * petalR * 0.86, fy + Math.sin(pa) * petalR * 0.86, petalR * 0.74, 0, Math.PI * 2);
          bCtx.fill();
        }
        // Contrasting flower center stamen dot
        const centerCol =
          baseCol.r > 220 && baseCol.g > 180 ? '#92400e' : '#fef08a';
        bCtx.fillStyle = centerCol;
        bCtx.beginPath();
        bCtx.arc(fx, fy, petalR * 0.48, 0, Math.PI * 2);
        bCtx.fill();

        // Bright blossom highlight on sun-facing layer
        hCtx.fillStyle = `rgba(${Math.min(255, petalCol.r + 24)},${Math.min(255, petalCol.g + 24)},${Math.min(255, petalCol.b + 24)},0.48)`;
        hCtx.beginPath();
        hCtx.arc(fx, fy, petalR * 0.88, 0, Math.PI * 2);
        hCtx.fill();
      }
    }

    // Irregular snow patches
    for (let s = 0; s < 16; s++) {
      const a = rng() * Math.PI * 2;
      const d = Math.sqrt(rng()) * 0.72;
      const sx = cx + Math.cos(a) * rx * d;
      const sy = cy + Math.sin(a) * ry * d;
      const sr = 5 + rng() * 9;
      const sg = nCtx.createRadialGradient(sx, sy, 1, sx, sy, sr);
      sg.addColorStop(0, 'rgba(246, 250, 255, 0.92)');
      sg.addColorStop(0.7, 'rgba(232, 240, 248, 0.65)');
      sg.addColorStop(1, 'rgba(220, 232, 245, 0)');
      nCtx.fillStyle = sg;
      nCtx.beginPath();
      nCtx.arc(sx, sy, sr, 0, Math.PI * 2);
      nCtx.fill();
    }

    variants.push({ baseCanvas, highlightCanvas, shadowCanvas, snowCanvas });
  }

  return variants;
}

/**
 * Generates seamless precast concrete curb strip texture with aggregate grain, damp aging & block joints.
 */
export function buildCurbStripTile(): HTMLCanvasElement {
  const canvas = makeCanvas(CURB_TILE_W, CURB_TILE_H);
  const ctx = canvas.getContext('2d')!;
  const rng = mulberry32(73309);
  const blockLen = 128;

  for (let bx = 0; bx < CURB_TILE_W; bx += blockLen) {
    const shade = Math.round(134 + (rng() - 0.5) * 18);
    const warm = Math.round((rng() - 0.5) * 6);
    ctx.fillStyle = `rgb(${shade + warm},${shade + 2},${shade + 5 - Math.round(warm * 0.5)})`;
    ctx.fillRect(bx, 0, blockLen, CURB_TILE_H);

    // Subtle damp grime gradient toward bottom edge
    const g = ctx.createLinearGradient(0, 0, 0, CURB_TILE_H);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
    g.addColorStop(0.18, 'rgba(255, 255, 255, 0.04)');
    g.addColorStop(0.75, 'rgba(18, 22, 28, 0.18)');
    g.addColorStop(1, 'rgba(10, 12, 16, 0.34)');
    ctx.fillStyle = g;
    ctx.fillRect(bx, 0, blockLen, CURB_TILE_H);

    // Occasional tire-scuff smudge on inner lip
    if (rng() > 0.55) {
      const sx = bx + 12 + rng() * (blockLen - 38);
      const sw = 18 + rng() * 26;
      ctx.fillStyle = 'rgba(22, 24, 28, 0.24)';
      ctx.fillRect(sx, 0, sw, 6);
    }

    // Recessed block joint seam with subtle chipped corners
    ctx.fillStyle = 'rgba(16, 18, 22, 0.78)';
    ctx.fillRect(bx, 0, 2.2, CURB_TILE_H);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(bx + 2.2, 0, 1.2, CURB_TILE_H);
    if (rng() > 0.45) {
      ctx.fillStyle = 'rgba(30, 32, 36, 0.65)';
      ctx.fillRect(bx + 2, rng() > 0.5 ? 0 : CURB_TILE_H - 5, 4 + rng() * 4, 4);
    }
  }

  // Fine precast concrete sand/mineral pores
  for (let i = 0; i < 2400; i++) {
    const px = rng() * CURB_TILE_W;
    const py = rng() * CURB_TILE_H;
    const light = rng() > 0.5;
    ctx.fillStyle = light
      ? `rgba(240,242,245,${(0.05 + rng() * 0.08).toFixed(3)})`
      : `rgba(14,16,20,${(0.07 + rng() * 0.12).toFixed(3)})`;
    ctx.fillRect(px, py, 1.3, 1.3);
  }

  return canvas;
}

/**
 * Generates high-detail photoreal storm-drain cast-iron grating with beveled concrete collar,
 * recessed corner bolt holes, dual stiffener tie-ribs, brushed tire-worn steel sheen,
 * oxide/rust patina, uneven mud/silt clogging, and stuck dry leaf debris.
 */
export function buildDrainGrateSprite(): HTMLCanvasElement {
  const canvas = makeCanvas(GRATE_W, GRATE_H);
  const ctx = canvas.getContext('2d')!;
  const rng = mulberry32(51287);

  // 1. Precast concrete gutter apron collar with subtle weathered texture & AO seam
  const collarGrad = ctx.createLinearGradient(0, 0, 0, GRATE_H);
  collarGrad.addColorStop(0, '#5a6069');
  collarGrad.addColorStop(0.5, '#464b53');
  collarGrad.addColorStop(1, '#393e45');
  ctx.fillStyle = collarGrad;
  ctx.fillRect(0, 0, GRATE_W, GRATE_H);
  // Concrete mineral pores on collar
  for (let i = 0; i < 180; i++) {
    const px = rng() * GRATE_W;
    const py = rng() * GRATE_H;
    const bright = rng() > 0.5;
    ctx.fillStyle = bright
      ? `rgba(220,224,230,${(0.06 + rng() * 0.09).toFixed(3)})`
      : `rgba(12,14,18,${(0.1 + rng() * 0.14).toFixed(3)})`;
    ctx.fillRect(px, py, 1.4, 1.4);
  }
  // Recessed outer seam shadow
  ctx.strokeStyle = 'rgba(4, 6, 10, 0.78)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, GRATE_W - 2, GRATE_H - 2);
  ctx.strokeStyle = 'rgba(205, 212, 222, 0.18)';
  ctx.lineWidth = 1;
  ctx.strokeRect(2.5, 2.5, GRATE_W - 5, GRATE_H - 5);

  // 2. Deep dark catch-basin sump pit underneath slots
  const pitX = 7;
  const pitY = 5;
  const pitW = GRATE_W - 14;
  const pitH = GRATE_H - 10;
  const pitGrad = ctx.createLinearGradient(0, pitY, 0, pitY + pitH);
  pitGrad.addColorStop(0, '#07090c');
  pitGrad.addColorStop(0.55, '#0c1015');
  pitGrad.addColorStop(1, '#12161b');
  ctx.fillStyle = pitGrad;
  ctx.fillRect(pitX, pitY, pitW, pitH);

  // 3. Heavy cast-iron flanged frame rim with inner bevel
  ctx.fillStyle = '#31363d';
  ctx.fillRect(4.5, 3, GRATE_W - 9, 3.2);
  ctx.fillRect(4.5, GRATE_H - 6.2, GRATE_W - 9, 3.2);
  ctx.fillRect(4.5, 3, 4.2, GRATE_H - 6);
  ctx.fillRect(GRATE_W - 8.7, 3, 4.2, GRATE_H - 6);

  ctx.strokeStyle = '#5c6470';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(5, 3.5, GRATE_W - 10, GRATE_H - 7);
  ctx.strokeStyle = 'rgba(220, 228, 238, 0.24)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(5.5, 4);
  ctx.lineTo(GRATE_W - 5.5, 4);
  ctx.stroke();

  // 4. Uneven damp mud / silt clogging built up in corner slots
  for (let m = 0; m < 14; m++) {
    const nearLeft = m < 7;
    const mx = nearLeft ? pitX + rng() * 34 : pitX + pitW - 34 + rng() * 34;
    const my = pitY + rng() * pitH;
    const mr = 7 + rng() * 11;
    const mg = ctx.createRadialGradient(mx, my, 1, mx, my, mr);
    mg.addColorStop(0, m % 3 === 0 ? 'rgba(54, 42, 28, 0.88)' : 'rgba(38, 31, 22, 0.82)');
    mg.addColorStop(0.65, 'rgba(32, 26, 18, 0.45)');
    mg.addColorStop(1, 'rgba(32, 26, 18, 0)');
    ctx.fillStyle = mg;
    ctx.fillRect(pitX, pitY, pitW, pitH);
  }

  // 5. Crisp slotted cast-iron bearing bars with beveled flanks & brushed tire-wear sheen
  const barCount = 13;
  const startX = 13;
  const spanX = GRATE_W - 26;
  const stepX = spanX / (barCount - 1);
  for (let i = 0; i < barCount; i++) {
    const bx = startX + i * stepX;
    // Bar recess side shadow
    ctx.fillStyle = '#181c22';
    ctx.fillRect(bx - 2.6, pitY, 5.2, pitH);
    // Cast-iron body
    const bodyGrad = ctx.createLinearGradient(bx - 2.2, 0, bx + 2.2, 0);
    bodyGrad.addColorStop(0, '#2a3038');
    bodyGrad.addColorStop(0.45, '#4c5460');
    bodyGrad.addColorStop(1, '#2d333b');
    ctx.fillStyle = bodyGrad;
    ctx.fillRect(bx - 2.2, pitY, 4.4, pitH);

    // Subtle rust patina spotting on outer bars where water stagnates
    const edgeFactor = Math.abs(i - (barCount - 1) * 0.5) / ((barCount - 1) * 0.5);
    if (rng() < 0.45 + edgeFactor * 0.35) {
      ctx.fillStyle = `rgba(118, 56, 26, ${(0.22 + rng() * 0.34).toFixed(3)})`;
      ctx.fillRect(bx - 2.1, pitY + rng() * (pitH * 0.5), 4.2, 4 + rng() * 10);
    }

    // Tire-worn metallic brushed top highlight (brightest near center)
    const wearAlpha = 0.24 + (1 - edgeFactor) * 0.44;
    ctx.fillStyle = `rgba(196, 206, 218, ${wearAlpha.toFixed(3)})`;
    ctx.fillRect(bx - 1.1, pitY + 0.8, 1.5, pitH - 1.6);
  }

  // 6. Dual transverse stiffener tie-ribs with metallic top lip & rust seam
  for (const ryFrac of [0.33, 0.67]) {
    const ry = pitY + pitH * ryFrac;
    ctx.fillStyle = '#14181e';
    ctx.fillRect(pitX, ry - 2.2, pitW, 4.8);
    ctx.fillStyle = '#474f5a';
    ctx.fillRect(pitX, ry - 1.7, pitW, 3.4);
    ctx.fillStyle = 'rgba(218, 226, 236, 0.28)';
    ctx.fillRect(pitX + 1, ry - 1.4, pitW - 2, 1.1);
  }

  // 7. Oxide / rust wash bleeding subtly along frame flange seams
  for (let r = 0; r < 10; r++) {
    const rx = 5 + rng() * (GRATE_W - 10);
    const ry = r % 2 === 0 ? 3 + rng() * 5 : GRATE_H - 8 + rng() * 5;
    const rg = ctx.createRadialGradient(rx, ry, 0.5, rx, ry, 6 + rng() * 9);
    rg.addColorStop(0, `rgba(124, 58, 26, ${(0.34 + rng() * 0.24).toFixed(3)})`);
    rg.addColorStop(1, 'rgba(124, 58, 26, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, GRATE_W, GRATE_H);
  }

  // 8. 4 recessed corner anchor bolt pockets + hex bolt heads
  const boltPos = [
    [6.5, 5.2],
    [GRATE_W - 6.5, 5.2],
    [6.5, GRATE_H - 5.2],
    [GRATE_W - 6.5, GRATE_H - 5.2],
  ];
  for (const [bx, by] of boltPos) {
    // Pocket depression
    ctx.fillStyle = '#111419';
    ctx.beginPath();
    ctx.arc(bx, by, 2.7, 0, Math.PI * 2);
    ctx.fill();
    // Hex bolt head
    ctx.fillStyle = '#6f7782';
    ctx.beginPath();
    for (let s = 0; s < 6; s++) {
      const a = (s * Math.PI) / 3 + 0.3;
      const hx = bx + Math.cos(a) * 1.75;
      const hy = by + Math.sin(a) * 1.75;
      if (s === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.fill();
    // Glint
    ctx.fillStyle = 'rgba(235, 240, 248, 0.5)';
    ctx.fillRect(bx - 0.8, by - 0.8, 1.1, 1.1);
  }

  // 9. Fine silt/sand grit speckling & two small stuck autumn leaves
  for (let i = 0; i < 180; i++) {
    const px = 4 + rng() * (GRATE_W - 8);
    const py = 3 + rng() * (GRATE_H - 6);
    ctx.fillStyle =
      rng() > 0.42
        ? `rgba(74, 58, 38, ${(0.35 + rng() * 0.32).toFixed(3)})`
        : `rgba(18, 20, 24, ${(0.42 + rng() * 0.3).toFixed(3)})`;
    ctx.fillRect(px, py, 1.4, 1.4);
  }
  ctx.fillStyle = 'rgba(132, 82, 34, 0.85)';
  drawOvateLeaf(ctx, 18 + rng() * 16, 9 + rng() * 16, 8.5, 3.8, rng() * Math.PI);
  ctx.fillStyle = 'rgba(104, 68, 28, 0.78)';
  drawOvateLeaf(ctx, GRATE_W - 22 - rng() * 14, 10 + rng() * 14, 7.2, 3.2, rng() * Math.PI);

  return canvas;
}
