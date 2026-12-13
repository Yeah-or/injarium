import { CONFIG } from './config';
import { drawSprite, sprite } from './sprites';

const C = CONFIG.colors;

/** Геометрія сцени для поточного розміру екрана. */
export interface Geo {
  w: number;
  h: number;
  scale: number;
  waterTop: number;
  waterH: number;
}

export function makeGeo(w: number, h: number): Geo {
  const s = CONFIG.SCALE;
  const scale = Math.max(s.min, Math.min(s.max, Math.min(w / s.refWidth, h / s.refHeight)));
  const waterTop = Math.round(h * CONFIG.SKY_HEIGHT_RATIO);
  return { w, h, scale, waterTop, waterH: h - waterTop };
}

export interface Point {
  x: number;
  y: number;
}

function outline(ctx: CanvasRenderingContext2D, scale: number, k = 1): void {
  ctx.strokeStyle = CONFIG.outline.color;
  ctx.lineWidth = Math.max(1.5, CONFIG.outline.width * scale * k);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

/** Висота поверхні води в точці x. */
export function surfaceY(g: Geo, x: number, t: number): number {
  return g.waterTop + Math.sin(x * 0.018 + t * 1.4) * 3 * g.scale + Math.sin(x * 0.007 - t * 0.8) * 2 * g.scale;
}

// ---------- Небо й суша ----------

/** Пухкі хмарки: x — частка ширини, y — частка висоти неба, k — розмір, v — швидкість дрейфу. */
const clouds = Array.from({ length: 5 }, (_, i) => ({
  x: (i + Math.random() * 0.6) / 5,
  y: 0.18 + Math.random() * 0.4,
  k: 0.7 + Math.random() * 0.6,
  v: 0.004 + Math.random() * 0.006,
}));

function drawCloud(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, scale: number): void {
  const puff = () => {
    ctx.beginPath();
    ctx.arc(x - r * 1.1, y + r * 0.15, r * 0.65, Math.PI * 0.5, Math.PI * 1.5);
    ctx.arc(x - r * 0.45, y - r * 0.35, r * 0.75, Math.PI, Math.PI * 1.85);
    ctx.arc(x + r * 0.45, y - r * 0.25, r * 0.85, Math.PI * 1.2, Math.PI * 1.95);
    ctx.arc(x + r * 1.15, y + r * 0.2, r * 0.6, Math.PI * 1.5, Math.PI * 0.5);
    ctx.closePath();
  };
  puff();
  ctx.fillStyle = C.cloud;
  ctx.fill();
  ctx.save();
  puff();
  ctx.clip();
  ctx.fillStyle = C.cloudShade;
  ctx.fillRect(x - r * 2, y + r * 0.25, r * 4, r);
  ctx.restore();
  puff();
  outline(ctx, scale, 0.8);
}

export function drawSky(ctx: CanvasRenderingContext2D, g: Geo, t: number): void {
  const grad = ctx.createLinearGradient(0, 0, 0, g.waterTop + 12);
  grad.addColorStop(0, C.sky);
  grad.addColorStop(1, C.skyHorizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, g.w, g.waterTop + 12);
  const r = Math.max(8, Math.min(g.waterTop * 0.16, 22 * g.scale + 6));
  for (const c of clouds) {
    const span = g.w + r * 6;
    const x = ((((c.x + t * c.v) % 1) + 1) % 1) * span - r * 3;
    drawCloud(ctx, x, c.y * g.waterTop, r * c.k, g.scale);
  }
}

/** Острівець ліворуч (праворуч угорі журнал улову): пляж, два пагорби, трава, квіти, камінці й паростки — родичі Pip. */
export function drawLand(ctx: CanvasRenderingContext2D, g: Geo, t: number): void {
  const s = g.scale;
  const top = g.waterTop;
  const x0 = g.w * 0.78;
  const right = g.w + 12;
  const H = Math.min(top * 0.66, 92 * s + 22);
  const lw = (k: number) => Math.max(1, CONFIG.outline.width * s * k);
  // Малюємо як острів біля правого краю, але дзеркально — він стоїть біля лівого.
  ctx.save();
  ctx.translate(g.w, 0);
  ctx.scale(-1, 1);

  /** Профіль пагорба: 0 на лівому краю, найвище місце ближче до правого. */
  const ridge = (xa: number, xb: number, h: number, x: number) => {
    const u = Math.max(0, Math.min(1, (x - xa) / (xb - xa)));
    return top - h * Math.pow(Math.sin(u * Math.PI * 0.62), 1.3);
  };
  const hill = (xa: number, xb: number, h: number) => {
    ctx.beginPath();
    ctx.moveTo(xa, top + 10);
    for (let i = 0; i <= 40; i++) {
      const x = xa + ((xb - xa) * i) / 40;
      ctx.lineTo(x, ridge(xa, xb, h, x));
    }
    ctx.lineTo(right, ridge(xa, xb, h, right));
    ctx.lineTo(right, top + 10);
    ctx.closePath();
  };
  const fillHill = (xa: number, xb: number, h: number, c0: string, c1: string) => {
    const gr = ctx.createLinearGradient(0, top - h, 0, top);
    gr.addColorStop(0, c0);
    gr.addColorStop(1, c1);
    hill(xa, xb, h);
    ctx.fillStyle = gr;
    ctx.fill();
    outline(ctx, s, 1.2);
  };

  // Дальній пагорб — темніший, для глибини.
  const bx = x0 + g.w * 0.06;
  const bxb = right + g.w * 0.02;
  const by = (x: number) => ridge(bx, bxb, H * 1.18, x);
  fillHill(bx, bxb, H * 1.18, C.landBackTop, C.landBack);
  // Кущики й паростки на дальньому пагорбі (дрібніші — вони далі).
  for (const fx of [0.55, 0.8]) {
    const x = bx + (bxb - bx) * fx;
    drawBush(ctx, x, by(x) + 6 * s, 9 * s, C.landBack, s);
  }
  for (const [fx, size] of [[0.42, 8], [0.66, 10], [0.9, 9]] as const) {
    const x = bx + (bxb - bx) * fx;
    drawSprout(ctx, x, by(x) + 3 * s, size * s, Math.sin(t * 1.4 + fx * 9) * 0.1, s);
  }

  // Пляж біля води.
  ctx.beginPath();
  ctx.moveTo(x0 - 30 * s, top + 10);
  ctx.quadraticCurveTo(x0 - 18 * s, top - 9 * s, x0 + 20 * s, top - 11 * s);
  ctx.lineTo(right, top - 12 * s);
  ctx.lineTo(right, top + 10);
  ctx.closePath();
  ctx.fillStyle = C.sand;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = C.sandDark;
  ctx.fillRect(x0 - 40 * s, top - 3 * s, right - x0 + 60 * s, 20 * s);
  // Крапочки піску.
  ctx.fillStyle = C.sandDark;
  for (let i = 0; i < 14; i++) {
    const px = x0 - 10 * s + ((i * 37) % 100) / 100 * (right - x0);
    const py = top - 8 * s + ((i * 53) % 7) * s;
    ctx.beginPath();
    ctx.arc(px, py, 1.1 * s + 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(x0 - 30 * s, top + 10);
  ctx.quadraticCurveTo(x0 - 18 * s, top - 9 * s, x0 + 20 * s, top - 11 * s);
  ctx.lineTo(right, top - 12 * s);
  outline(ctx, s, 1.1);

  // Камінці на пляжі.
  for (const [fx, r] of [[0.015, 6], [0.03, 4], [0.2, 5]] as const) {
    const px = x0 + (right - x0) * fx;
    const py = top - 6 * s;
    ctx.beginPath();
    ctx.ellipse(px, py, r * 1.4 * s, r * s, 0, Math.PI, 0);
    ctx.closePath();
    ctx.fillStyle = C.rock;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = C.rockDark;
    ctx.fillRect(px, py - r * s, r * 1.4 * s, r * s);
    ctx.restore();
    ctx.beginPath();
    ctx.ellipse(px, py, r * 1.4 * s, r * s, 0, Math.PI, 0);
    ctx.closePath();
    outline(ctx, s, 0.8);
  }

  // Морська зірочка й мушля на піску.
  drawStar(ctx, x0 + (right - x0) * 0.09, top - 5 * s, 4.5 * s, s);
  drawShell(ctx, x0 + (right - x0) * 0.13, top - 4 * s, 3.6 * s, s);

  // Головний пагорб.
  const ha = x0 + 34 * s;
  const hb = right - g.w * 0.02;
  const y = (x: number) => ridge(ha, hb, H, x);
  fillHill(ha, hb, H, C.landTop, C.land);

  // Світлий відблиск уздовж гребеня й смужки трави.
  ctx.save();
  hill(ha, hb, H);
  ctx.clip();
  ctx.beginPath();
  for (let i = 0; i <= 30; i++) {
    const x = ha + ((hb - ha) * i) / 30;
    const yy = y(x) + 7 * s;
    if (i === 0) ctx.moveTo(x, yy);
    else ctx.lineTo(x, yy);
  }
  ctx.strokeStyle = C.landLight;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 5 * s;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = C.land;
  ctx.lineWidth = lw(0.6);
  for (let i = 0; i < 9; i++) {
    const x = ha + (hb - ha) * (0.12 + i * 0.095);
    const yy = y(x) + (18 + ((i * 13) % 4) * 8) * s;
    ctx.beginPath();
    ctx.moveTo(x - 4 * s, yy);
    ctx.quadraticCurveTo(x - 1 * s, yy - 6 * s, x, yy - 9 * s);
    ctx.moveTo(x + 4 * s, yy);
    ctx.quadraticCurveTo(x + 1 * s, yy - 5 * s, x + 2 * s, yy - 7 * s);
    ctx.stroke();
  }
  // Камінчики й темніші плями в траві.
  for (let i = 0; i < 6; i++) {
    const x = ha + (hb - ha) * (0.18 + i * 0.13);
    const yy = y(x) + (24 + ((i * 7) % 3) * 9) * s;
    ctx.fillStyle = i % 2 ? 'rgba(46,110,58,0.35)' : C.rock;
    ctx.beginPath();
    ctx.ellipse(x, yy, (i % 2 ? 7 : 2.6) * s, (i % 2 ? 2.4 : 1.8) * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Кущики позаду паростків.
  for (const [fx, r] of [[0.24, 8], [0.55, 10], [0.88, 8]] as const) {
    const x = ha + (hb - ha) * fx;
    drawBush(ctx, x, y(x) + 5 * s, r * s, C.land, s);
  }

  // Травинки по гребеню.
  ctx.strokeStyle = CONFIG.outline.color;
  ctx.lineWidth = lw(0.6);
  ctx.lineCap = 'round';
  for (let i = 0; i < 12; i++) {
    const x = ha + (hb - ha) * (0.08 + i * 0.075);
    const yy = y(x) + 1;
    const sw = Math.sin(t * 2 + i) * 1.5 * s;
    ctx.beginPath();
    ctx.moveTo(x, yy);
    ctx.lineTo(x - 2 * s + sw, yy - 6 * s);
    ctx.moveTo(x + 2 * s, yy);
    ctx.lineTo(x + 3 * s + sw, yy - 5 * s);
    ctx.stroke();
  }

  // Квіточки.
  const flowers: [number, number, string][] = [
    [0.22, 14, '#FFFFFF'],
    [0.4, 26, '#FFB3C7'],
    [0.58, 16, '#FFE27A'],
    [0.76, 30, '#FFFFFF'],
    [0.9, 18, '#FFB3C7'],
  ];
  for (const [fx, dy, col] of flowers) {
    const x = ha + (hb - ha) * fx;
    const yy = y(x) + dy * s;
    const r = 2.6 * s + 0.6;
    ctx.fillStyle = col;
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + t * 0.3;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * r, yy + Math.sin(a) * r, r * 0.75, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = CONFIG.outline.color;
      ctx.lineWidth = lw(0.35);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(x, yy, r * 0.6, 0, Math.PI * 2);
    ctx.fillStyle = '#FFB938';
    ctx.fill();
    ctx.lineWidth = lw(0.35);
    ctx.stroke();
  }

  // Паростки — родичі Pip: задній ряд на гребені, передній нижче на схилі (більші).
  const sprouts: [number, number, number][] = [
    // [місце вздовж пагорба, розмір, наскільки нижче гребеня]
    [0.08, 9, 2],
    [0.2, 12, 3],
    [0.33, 10, 2],
    [0.44, 15, 3],
    [0.58, 11, 2],
    [0.7, 17, 3],
    [0.82, 12, 2],
    [0.94, 14, 3],
    [0.27, 16, 22],
    [0.5, 19, 30],
    [0.63, 13, 18],
    [0.78, 18, 34],
  ];
  sprouts.forEach(([fx, size, dy], i) => {
    const x = ha + (hb - ha) * fx;
    const sway = Math.sin(t * 1.6 + i * 1.3) * 0.12;
    drawSprout(ctx, x, y(x) + dy * s, size * s, sway, s);
  });

  // Метелик пурхає над острівцем.
  const mx = ha + (hb - ha) * (0.5 + Math.sin(t * 0.35) * 0.35);
  const my = y(mx) - (26 + Math.sin(t * 1.7) * 8) * s;
  const flap = Math.abs(Math.sin(t * 14));
  ctx.fillStyle = '#FFE27A';
  ctx.strokeStyle = CONFIG.outline.color;
  ctx.lineWidth = lw(0.35);
  for (const sgn of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(mx + sgn * 2.6 * s * flap, my, 3 * s * (0.3 + flap * 0.7), 2.4 * s, sgn * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/** Круглий кущик із трьох «хмаринок» листя. */
function drawBush(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, base: string, scale: number): void {
  const blobs: [number, number, number][] = [
    [-0.7, 0.15, 0.7],
    [0.7, 0.15, 0.7],
    [0, -0.25, 0.95],
  ];
  const shape = () => {
    ctx.beginPath();
    for (const [dx, dy, k] of blobs) {
      ctx.moveTo(x + dx * r + k * r, y + dy * r);
      ctx.arc(x + dx * r, y + dy * r, k * r, 0, Math.PI * 2);
    }
  };
  shape();
  outline(ctx, scale, 1.6);
  shape();
  ctx.fillStyle = base;
  ctx.fill();
  ctx.fillStyle = 'rgba(190,255,170,0.35)';
  ctx.beginPath();
  ctx.arc(x - 0.2 * r, y - 0.5 * r, 0.35 * r, 0, Math.PI * 2);
  ctx.fill();
}

/** Морська зірочка. */
function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, scale: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.75);
  }
  ctx.closePath();
  ctx.fillStyle = '#FF8E6E';
  ctx.fill();
  outline(ctx, scale, 0.6);
}

/** Мушля-гребінець. */
function drawShell(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, scale: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.6);
  ctx.arc(x, y, r, Math.PI * 1.05, Math.PI * 1.95);
  ctx.closePath();
  ctx.fillStyle = '#FFE9D6';
  ctx.fill();
  ctx.beginPath();
  for (const a of [1.3, 1.5, 1.7]) {
    ctx.moveTo(x, y + r * 0.6);
    ctx.lineTo(x + Math.cos(a * Math.PI) * r * 0.9, y + Math.sin(a * Math.PI) * r * 0.9);
  }
  ctx.strokeStyle = '#E0B79A';
  ctx.lineWidth = Math.max(1, r * 0.12);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.6);
  ctx.arc(x, y, r, Math.PI * 1.05, Math.PI * 1.95);
  ctx.closePath();
  outline(ctx, scale, 0.6);
}

function drawSprout(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, sway: number, scale: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(sway);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -size * 0.6);
  outline(ctx, scale, 0.9);
  drawLeaf(ctx, 0, -size * 0.6, size * 0.75, -1, scale);
  drawLeaf(ctx, 0, -size * 0.6, size * 0.9, 1, scale);
  ctx.restore();
}

function drawLeaf(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, dir: -1 | 1, scale: number): void {
  const shape = () => {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + dir * len * 0.3, y - len * 0.78, x + dir * len, y - len * 0.5);
    ctx.quadraticCurveTo(x + dir * len * 0.62, y + len * 0.08, x, y);
    ctx.closePath();
  };
  shape();
  ctx.fillStyle = C.pipLeaf;
  ctx.fill();
  ctx.save();
  shape();
  ctx.clip();
  // Темніша нижня половина листка.
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + dir * len * 0.55, y - len * 0.2, x + dir * len, y - len * 0.5);
  ctx.lineTo(x + dir * len, y + len);
  ctx.lineTo(x, y + len);
  ctx.closePath();
  ctx.fillStyle = C.pipLeafShade;
  ctx.fill();
  // Прожилка.
  ctx.beginPath();
  ctx.moveTo(x + dir * len * 0.08, y - len * 0.06);
  ctx.quadraticCurveTo(x + dir * len * 0.5, y - len * 0.3, x + dir * len * 0.82, y - len * 0.46);
  ctx.strokeStyle = C.pipLeafVein;
  ctx.lineWidth = Math.max(1, len * 0.05);
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
  shape();
  outline(ctx, scale, 0.85);
}

// ---------- Вода ----------

export function drawWater(ctx: CanvasRenderingContext2D, g: Geo, t: number): void {
  const layers = C.water;
  const step = Math.max(12, g.w / 80);
  for (let i = 0; i < layers.length; i++) {
    const frac = i / layers.length;
    ctx.beginPath();
    if (i === 0) {
      ctx.moveTo(0, surfaceY(g, 0, t));
      for (let x = step; x <= g.w + step; x += step) ctx.lineTo(x, surfaceY(g, x, t));
    } else {
      const base = g.waterTop + g.waterH * frac;
      const amp = 5 * g.scale;
      ctx.moveTo(0, base + Math.sin(t * 0.5 + i) * amp);
      for (let x = step; x <= g.w + step; x += step) {
        ctx.lineTo(x, base + Math.sin(x * 0.006 + t * 0.5 + i * 1.7) * amp);
      }
    }
    ctx.lineTo(g.w + step, g.h);
    ctx.lineTo(0, g.h);
    ctx.closePath();
    ctx.fillStyle = layers[i];
    ctx.fill();
  }

  // Світла лінія поверхні.
  ctx.beginPath();
  ctx.moveTo(0, surfaceY(g, 0, t));
  for (let x = step; x <= g.w + step; x += step) ctx.lineTo(x, surfaceY(g, x, t));
  ctx.strokeStyle = C.surface;
  ctx.lineWidth = Math.max(2, 3 * g.scale);
  ctx.stroke();
}

// ---------- Човен і Pip ----------

/** Контур тіла Pip: яйце, ширше донизу. */
function pipBodyPath(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.beginPath();
  // Вужча заокруглена верхівка, найширше місце нижче середини, м'яке широке дно.
  ctx.moveTo(0, -h / 2);
  // Низ витягнутий трохи нижче (до 0.64h) і круглий, як у яйця.
  ctx.bezierCurveTo(w * 0.3, -h / 2, w * 0.5, -h * 0.22, w * 0.52, h * 0.14);
  ctx.bezierCurveTo(w * 0.54, h * 0.46, w * 0.3, h * 0.64, 0, h * 0.64);
  ctx.bezierCurveTo(-w * 0.3, h * 0.64, -w * 0.54, h * 0.46, -w * 0.52, h * 0.14);
  ctx.bezierCurveTo(-w * 0.5, -h * 0.22, -w * 0.3, -h / 2, 0, -h / 2);
  ctx.closePath();
}

export type PipMood = 'normal' | 'focus' | 'happy' | 'strain' | 'dizzy';

/** Малює Pip у локальних координатах: центр тіла в (0,0), висота тіла h. */
export function drawPip(
  ctx: CanvasRenderingContext2D,
  h: number,
  scale: number,
  t: number,
  mood: PipMood = 'normal',
  /** Ручки й ніжки (видно, коли Pip поза горщиком): arm — наскільки підняті ручки (рад), leg — розмах ніжок. */
  limbs?: { arm: number; armR?: number; leg: number },
): void {
  const w = h * 1.0;
  const lw = Math.max(1.5, CONFIG.outline.width * scale * 1.15);

  if (limbs) {
    // Ручки: короткі округлі, виростають з боків трохи нижче середини; корінь ховається під тілом.
    for (const sgn of [-1, 1]) {
      const lift = sgn < 0 ? limbs.arm : limbs.armR ?? limbs.arm;
      ctx.save();
      ctx.translate(sgn * w * 0.43, h * 0.1);
      ctx.rotate(sgn * (0.55 - lift));
      ctx.beginPath();
      ctx.ellipse(sgn * w * 0.12, 0, w * 0.16, w * 0.085, 0, 0, Math.PI * 2);
      ctx.fillStyle = C.pip;
      ctx.fill();
      outline(ctx, scale, 1.05);
      ctx.restore();
    }
    // Ніжки: маленькі лапки знизу, по черзі бовтаються.
    for (const sgn of [-1, 1]) {
      const k = sgn * limbs.leg;
      ctx.save();
      ctx.translate(sgn * w * 0.17, h * 0.55);
      ctx.rotate(k * 0.5);
      ctx.beginPath();
      ctx.ellipse(sgn * w * 0.03, h * 0.1, w * 0.12, h * 0.1, sgn * 0.25, 0, Math.PI * 2);
      ctx.fillStyle = C.pipShade;
      ctx.fill();
      outline(ctx, scale, 1.05);
      ctx.restore();
    }
  }

  // Коротке стебло: чорний контур, усередині зелене.
  const stemTop = -h * 0.57;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -h * 0.46);
  ctx.lineTo(0, stemTop);
  ctx.strokeStyle = CONFIG.outline.color;
  ctx.lineWidth = w * 0.1 + lw;
  ctx.stroke();
  ctx.strokeStyle = C.pipStem;
  ctx.lineWidth = w * 0.1 - lw * 0.3;
  ctx.stroke();

  // Листочки гойдаються.
  const sway = Math.sin(t * 2.2) * 0.07;
  ctx.save();
  ctx.translate(0, stemTop);
  ctx.rotate(sway);
  drawLeaf(ctx, 0, 0, h * 0.4, -1, scale);
  drawLeaf(ctx, 0, 0, h * 0.48, 1, scale);
  ctx.restore();

  // Тіло.
  pipBodyPath(ctx, w, h);
  ctx.fillStyle = C.pip;
  ctx.fill();

  // Усе, що всередині тіла, обрізаємо по контуру: рум'янець і тіні не вилазять за край.
  ctx.save();
  pipBodyPath(ctx, w, h);
  ctx.clip();
  // Темніший низ.
  ctx.fillStyle = C.pipShade;
  ctx.beginPath();
  ctx.ellipse(0, h * 0.66, w * 0.62, h * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();
  // Світлий кант зліва.
  ctx.save();
  ctx.translate(w * 0.045, h * 0.01);
  pipBodyPath(ctx, w, h);
  ctx.strokeStyle = 'rgba(190,255,215,0.35)';
  ctx.lineWidth = w * 0.035;
  ctx.stroke();
  ctx.restore();
  // Глянцевий відблиск.
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.beginPath();
  ctx.ellipse(w * 0.2, -h * 0.29, w * 0.085, h * 0.06, -0.7, 0, Math.PI * 2);
  ctx.fill();
  // Рум'янець, відсунутий від краю.
  ctx.fillStyle = C.blush;
  for (const dx of [-0.27, 0.27]) {
    ctx.beginPath();
    ctx.ellipse(w * dx, h * 0.11, w * 0.085, h * 0.042, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Контур тіла поверх усього.
  pipBodyPath(ctx, w, h);
  outline(ctx, scale, 1.15);

  if (mood === 'strain') {
    // Напружений: очі-стрілки >< і крапля поту.
    ctx.strokeStyle = '#111';
    ctx.lineWidth = Math.max(1.8, w * 0.05);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const sgn of [-1, 1]) {
      const ex = w * 0.17 * sgn;
      const ey = -h * 0.04;
      ctx.beginPath();
      ctx.moveTo(ex - sgn * w * 0.07, ey - h * 0.06);
      ctx.lineTo(ex + sgn * w * 0.04, ey);
      ctx.lineTo(ex - sgn * w * 0.07, ey + h * 0.06);
      ctx.stroke();
    }
    const dy = (t * 1.6) % 1;
    ctx.globalAlpha = 1 - dy;
    ctx.fillStyle = '#BFE9FF';
    ctx.beginPath();
    const sx = w * 0.42;
    const sy = -h * 0.28 + dy * h * 0.25;
    ctx.moveTo(sx, sy - h * 0.07);
    ctx.quadraticCurveTo(sx + w * 0.06, sy + h * 0.01, sx, sy + h * 0.03);
    ctx.quadraticCurveTo(sx - w * 0.06, sy + h * 0.01, sx, sy - h * 0.07);
    ctx.fill();
    ctx.strokeStyle = '#111';
    ctx.lineWidth = Math.max(1, w * 0.02);
    ctx.stroke();
    ctx.globalAlpha = 1;
  } else if (mood === 'dizzy') {
    // Запаморочений: очі-спіральки.
    ctx.strokeStyle = '#111';
    ctx.lineWidth = Math.max(1.4, w * 0.032);
    ctx.lineCap = 'round';
    for (const dx of [-0.17, 0.17]) {
      ctx.beginPath();
      for (let i = 0; i <= 28; i++) {
        const a = i * 0.45 + t * 6;
        const r = (i / 28) * w * 0.09;
        const px = w * dx + Math.cos(a) * r;
        const py = -h * 0.04 + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  } else if (mood === 'happy') {
    // Радісний Pip жмуриться дужками ^^.
    ctx.strokeStyle = '#111';
    ctx.lineWidth = Math.max(1.6, w * 0.045);
    ctx.lineCap = 'round';
    for (const dx of [-0.17, 0.17]) {
      ctx.beginPath();
      ctx.arc(w * dx, -h * 0.01, w * 0.075, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
  } else {
    // Очі з двома відблисками; кліпають раз на кілька секунд. Зосереджений Pip дивиться вниз на воду.
    const blink = mood === 'normal' && t % 4.5 < 0.13;
    const look = mood === 'focus' ? { x: w * 0.03, y: h * 0.03 } : { x: 0, y: 0 };
    for (const dx of [-0.17, 0.17]) {
      const ex = w * dx;
      const ey = -h * 0.04;
      ctx.fillStyle = '#111';
      ctx.beginPath();
      if (blink) {
        ctx.ellipse(ex, ey + h * 0.03, w * 0.09, h * 0.014, 0, 0, Math.PI * 2);
      } else {
        ctx.ellipse(ex, ey, w * 0.1, h * 0.112, 0, 0, Math.PI * 2);
      }
      ctx.fill();
      if (!blink) {
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.ellipse(ex + w * 0.028 + look.x, ey - h * 0.045 + look.y, w * 0.036, h * 0.04, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ex - w * 0.022 + look.x, ey + h * 0.045 + look.y, w * 0.018, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Рот: відкритий усміхнений (зосереджений — маленький «о», радісний — ширший).
  const mw = mood === 'happy' ? 0.11 : 0.08;
  const md = mood === 'happy' ? 0.3 : 0.25;
  if (mood === 'strain') {
    // Зціплені зуби.
    ctx.beginPath();
    ctx.roundRect(-w * 0.12, h * 0.11, w * 0.24, h * 0.1, w * 0.04);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-w * 0.12, h * 0.16);
    ctx.lineTo(w * 0.12, h * 0.16);
    for (const tx of [-0.04, 0.04]) {
      ctx.moveTo(w * tx, h * 0.11);
      ctx.lineTo(w * tx, h * 0.21);
    }
    ctx.strokeStyle = '#111';
    ctx.lineWidth = Math.max(1, w * 0.02);
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(-w * 0.12, h * 0.11, w * 0.24, h * 0.1, w * 0.04);
    outline(ctx, scale, 0.75);
    return;
  }
  const mouth = () => {
    ctx.beginPath();
    if (mood === 'focus' || mood === 'dizzy') {
      ctx.ellipse(0, h * 0.165, w * 0.045, h * 0.045, 0, 0, Math.PI * 2);
      return;
    }
    ctx.moveTo(-w * mw, h * 0.12);
    ctx.lineTo(w * mw, h * 0.12);
    ctx.bezierCurveTo(w * mw, h * md, -w * mw, h * md, -w * mw, h * 0.12);
    ctx.closePath();
  };
  mouth();
  ctx.fillStyle = C.mouth;
  ctx.fill();
  if (mood !== 'focus') {
    ctx.save();
    mouth();
    ctx.clip();
    ctx.fillStyle = C.tongue;
    ctx.beginPath();
    ctx.ellipse(0, h * (md - 0.015), w * (mw - 0.025), h * 0.04, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  mouth();
  outline(ctx, scale, 0.75);
}

/** Що риболовля передає човну. */
export interface BoatState {
  mood: PipMood;
  /** 0 — вудка в спокої, 1 — піднята (підсікання), від'ємне — замах назад перед закиданням. */
  rodLift: number;
  /** Наскільки вудку гне риба, 0..1. */
  rodBend: number;
  /** Нахил Pip (радіани), коли він тягне. */
  lean: number;
  /** Додатковий нахил і зсув човна, коли його тягне акула. */
  tilt: number;
  shiftX: number;
  /** Pip випав із човна: малюється окремо. */
  pipOut: boolean;
}

export const calmBoat: BoatState = { mood: 'normal', rodLift: 0, rodBend: 0, lean: 0, tilt: 0, shiftX: 0, pipOut: false };

/** Що повертає drawBoat: кінчик вудки, місце в човні, куди падає рибка, і де сидить Pip. */
export interface BoatPoints {
  tip: Point;
  hold: Point;
  pip: Point;
}

/** Масштаб човна з Pip: на малих екранах він зменшується повільніше за риб. */
export function boatScale(g: Geo): number {
  return Math.max(g.scale, 0.7) * CONFIG.BOAT_SCALE;
}

/** Pip поза човном (летить або плаває). Нижня частина у воді видна крізь напівпрозору воду. */
export function drawPipFree(ctx: CanvasRenderingContext2D, g: Geo, p: Point, rot: number, mood: PipMood, t: number, swim = false): void {
  const s = boatScale(g);
  const pipH = 64 * s;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(rot);
  const img = sprite('pip.png');
  if (img) drawSprite(ctx, img, pipH * 1.1);
  else {
    // У повітрі розмахує ручками й дриґає ніжками; у воді гребе по черзі.
    const limbs = swim
      ? { arm: 0.5 + Math.sin(t * 7) * 0.6, armR: 0.5 + Math.sin(t * 7 + Math.PI) * 0.6, leg: Math.sin(t * 9) * 0.5 }
      : { arm: 1.5 + Math.sin(t * 21) * 0.45, armR: 1.5 + Math.sin(t * 21 + 1.3) * 0.45, leg: Math.sin(t * 17) * 0.7 };
    drawPip(ctx, pipH, s, t, mood, limbs);
  }
  ctx.restore();
  const x0 = p.x - pipH;
  const x1 = p.x + pipH;
  if (p.y + pipH * 0.6 < surfaceY(g, p.x, t)) return;
  const step = 4;
  ctx.beginPath();
  ctx.moveTo(x0, surfaceY(g, x0, t));
  for (let xx = x0 + step; xx <= x1; xx += step) ctx.lineTo(xx, surfaceY(g, xx, t));
  ctx.lineTo(x1, p.y + pipH);
  ctx.lineTo(x0, p.y + pipH);
  ctx.closePath();
  ctx.fillStyle = C.waterFront;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x0, surfaceY(g, x0, t));
  for (let xx = x0 + step; xx <= x1; xx += step) ctx.lineTo(xx, surfaceY(g, xx, t));
  ctx.strokeStyle = C.surface;
  ctx.lineWidth = Math.max(2, 3 * g.scale);
  ctx.stroke();
}

/** Малює вазон із Pip і вудкою (сам вазон плаває). Повертає кінчик вудки й місце у вазоні (у координатах екрана). */
export function drawBoat(ctx: CanvasRenderingContext2D, g: Geo, t: number, st: BoatState = calmBoat): BoatPoints {
  // Pip — головний герой, тому на малих екранах він зменшується повільніше за риб.
  const s = boatScale(g);
  const x = g.w * CONFIG.BOAT_X_RATIO + st.shiftX;
  /** Виліт вудки (як і раніше, від центру). */
  const reach = 140 * s;
  const potW = 100 * s;
  const potH = 64 * s;
  const rimH = 16 * s;
  const rimW = potW * 1.14;
  const botW = potW * 0.7;
  const pipH = 64 * s;
  // Вазон осідає у воду: CONFIG.BOAT_DRAFT — частка висоти під водою.
  const top = -potH * 0.55;
  const bot = potH * 0.45;
  const y = surfaceY(g, x, t) - (bot - (bot - top) * CONFIG.BOAT_DRAFT);
  // Круглий вазон гойдається трохи сильніше за човен.
  const tilt = Math.sin(t * 0.9) * 0.05 + Math.sin(t * 1.7) * 0.015 + st.tilt;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);

  const potImg = sprite('pot.png');

  // Земля у вазоні, видна над вінцем позаду Pip.
  if (!potImg) {
    ctx.beginPath();
    ctx.ellipse(0, top + rimH * 0.2, rimW * 0.44, rimH * 0.42, 0, 0, Math.PI * 2);
    ctx.fillStyle = C.soil;
    ctx.fill();
    outline(ctx, s, 1);
  }

  // Pip: обличчя над вінцем, низ тіла сидить у землі.
  const pipX = 0;
  const hop = st.mood === 'happy' ? Math.abs(Math.sin(t * 9)) * pipH * 0.12 : 0;
  const pipY = top - pipH * 0.28 - hop;
  const pipImg = sprite('pip.png');
  if (!st.pipOut) {
    ctx.save();
    ctx.translate(pipX, pipY + pipH * 0.4);
    ctx.rotate(st.lean);
    ctx.translate(0, -pipH * 0.4);
    if (pipImg) drawSprite(ctx, pipImg, pipH * 1.1);
    else drawPip(ctx, pipH, s, t, st.mood);
    ctx.restore();
  }

  // Вудка й лапка ЗА вінцем: над краєм видно лише верх лапки й саму вудку.
  const lift = Math.max(-1, Math.min(1, st.rodLift));
  const bend = Math.max(0, Math.min(1, st.rodBend));
  const lean = st.pipOut ? 0 : st.lean;
  const handX = pipX + pipH * 0.36 + Math.sin(lean) * pipH * 0.4;
  const handY = top - pipH * 0.035;
  let tipX: number;
  let tipY: number;
  ctx.lineCap = 'round';
  if (st.pipOut) {
    // Вудка стирчить із вазона.
    tipX = reach * 0.55;
    tipY = top - potH * 0.75;
    ctx.beginPath();
    ctx.moveTo(-potW * 0.1, top + rimH * 0.4);
    ctx.lineTo(tipX, tipY);
  } else {
    // Замах назад (lift < 0), підсікання (lift > 0) і вигин під вагою риби.
    const back = Math.max(0, -lift);
    const up = Math.max(0, lift);
    tipX = reach * (0.62 - 0.16 * up - 0.75 * back) + bend * reach * 0.12;
    tipY = top - pipH * (1.1 + 0.32 * up + 0.1 * back) + bend * pipH * 0.85;
    const cx = handX + (tipX - handX) * 0.55 - bend * reach * 0.05;
    const cy = handY + (tipY - handY) * 0.75 - pipH * 0.25 - bend * pipH * 0.15;
    ctx.beginPath();
    ctx.moveTo(handX - pipH * 0.1, handY + pipH * 0.1);
    ctx.quadraticCurveTo(cx, cy, tipX, tipY);
  }
  ctx.strokeStyle = CONFIG.outline.color;
  ctx.lineWidth = Math.max(3, 6 * s);
  ctx.stroke();
  ctx.strokeStyle = C.rod;
  ctx.lineWidth = Math.max(1.5, 3.2 * s);
  ctx.stroke();
  if (!st.pipOut) {
    ctx.beginPath();
    ctx.ellipse(handX, handY, pipH * 0.1, pipH * 0.08, -0.4, 0, Math.PI * 2);
    ctx.fillStyle = C.pip;
    ctx.fill();
    outline(ctx, s, 0.95);
  }

  // Сам вазон.
  if (potImg) {
    ctx.save();
    ctx.translate(0, (top + bot) / 2);
    drawSprite(ctx, potImg, rimW * 1.02);
    ctx.restore();
  } else {
    const bodyTop = top + rimH * 0.85;
    const r = potH * 0.12;
    const body = () => {
      ctx.beginPath();
      ctx.moveTo(-potW / 2, bodyTop);
      ctx.lineTo(potW / 2, bodyTop);
      ctx.lineTo(botW / 2 + r * 0.2, bot - r);
      ctx.quadraticCurveTo(botW / 2, bot, botW / 2 - r, bot);
      ctx.lineTo(-botW / 2 + r, bot);
      ctx.quadraticCurveTo(-botW / 2, bot, -botW / 2 - r * 0.2, bot - r);
      ctx.closePath();
    };
    body();
    ctx.fillStyle = C.pot;
    ctx.fill();
    ctx.save();
    body();
    ctx.clip();
    // Тінь праворуч і під вінцем, світла смуга ліворуч.
    ctx.fillStyle = C.potDark;
    ctx.beginPath();
    ctx.ellipse(potW * 0.42, (bodyTop + bot) / 2, potW * 0.2, potH * 0.7, -0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-potW, bodyTop, potW * 2, rimH * 0.35);
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = C.potLight;
    ctx.beginPath();
    ctx.ellipse(-potW * 0.3, (bodyTop + bot) / 2, potW * 0.06, potH * 0.32, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();
    body();
    outline(ctx, s, 1.2);

    // Вінце.
    ctx.beginPath();
    ctx.roundRect(-rimW / 2, top, rimW, rimH, rimH * 0.35);
    ctx.fillStyle = C.potRim;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = C.potDark;
    ctx.fillRect(-rimW / 2, top + rimH * 0.72, rimW, rimH);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(-rimW * 0.42, top + rimH * 0.2, rimW * 0.3, rimH * 0.16);
    ctx.restore();
    ctx.beginPath();
    ctx.roundRect(-rimW / 2, top, rimW, rimH, rimH * 0.35);
    outline(ctx, s, 1.2);
  }

  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);
  const tip = { x: x + tipX * cos - tipY * sin, y: y + tipX * sin + tipY * cos };
  const hx = potW * 0.2;
  const hy = top;
  const hold = { x: x + hx * cos - hy * sin, y: y + hx * sin + hy * cos };
  const pip = { x: x + pipX * cos - pipY * sin, y: y + pipX * sin + pipY * cos };
  ctx.restore();

  // Вода перед вазоном: підводна частина видна крізь напівпрозору воду.
  const x0 = x - rimW * 0.62;
  const x1 = x + rimW * 0.62;
  const step = 4;
  ctx.beginPath();
  ctx.moveTo(x0, surfaceY(g, x0, t));
  for (let xx = x0 + step; xx <= x1; xx += step) ctx.lineTo(xx, surfaceY(g, xx, t));
  ctx.lineTo(x1, surfaceY(g, x1, t));
  ctx.lineTo(x1, y + bot + potH * 0.2);
  ctx.lineTo(x0, y + bot + potH * 0.2);
  ctx.closePath();
  ctx.fillStyle = C.waterFront;
  ctx.fill();
  return { tip, hold, pip };
}

export type LineMode = 'air' | 'water' | 'taut' | 'none';

function drawBobber(ctx: CanvasRenderingContext2D, bx: number, by: number, s: number): void {
  ctx.beginPath();
  ctx.ellipse(bx, by, 5 * s, 6.5 * s, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#F0F0F0';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(bx, by, 5 * s, 6.5 * s, 0, Math.PI, Math.PI * 2);
  ctx.fillStyle = '#E24B4A';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(bx, by, 5 * s, 6.5 * s, 0, 0, Math.PI * 2);
  outline(ctx, s, 0.7);
}

/**
 * Волосінь і гачок.
 * air — гачок у повітрі (поплавок поруч); water — поплавок на поверхні над гачком, волосінь провисає;
 * taut — натягнута прямо до риби (боротьба); none — обірвана.
 */
export function drawLineAndHook(ctx: CanvasRenderingContext2D, g: Geo, tip: Point, hook: Point, t: number, mode: LineMode = 'water', dip = 0): void {
  if (mode === 'none') return;
  const s = g.scale;
  const surf = surfaceY(g, hook.x, t);
  if (mode === 'water' && hook.y < surf + 4) mode = 'air';
  ctx.strokeStyle = C.line;
  ctx.lineWidth = Math.max(1, 1.3 * s);
  ctx.beginPath();
  if (mode === 'air') {
    ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo((tip.x + hook.x) / 2, Math.max(tip.y, hook.y) + 10 * s, hook.x, hook.y);
    ctx.stroke();
    drawBobber(ctx, hook.x, hook.y - 16 * s, s);
  } else if (mode === 'water') {
    const bx = hook.x;
    const by = surf + dip * 6 * s - 1 * s;
    ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo((tip.x + bx) / 2, Math.max(tip.y, by) + 14 * s, bx, by);
    ctx.moveTo(bx, by);
    ctx.lineTo(hook.x, hook.y);
    ctx.stroke();
    drawBobber(ctx, bx, by - 2 * s, s);
  } else {
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(hook.x, hook.y);
    ctx.lineWidth = Math.max(1.2, 1.6 * s);
    ctx.stroke();
    // Поплавок тягне під воду там, де волосінь перетинає поверхню.
    const k = (surf - tip.y) / Math.max(1, hook.y - tip.y);
    if (k > 0 && k < 1) drawBobber(ctx, tip.x + (hook.x - tip.x) * k, surf + 4 * s, s);
  }

  // Гачок.
  ctx.beginPath();
  ctx.moveTo(hook.x, hook.y);
  ctx.lineTo(hook.x, hook.y + 9 * s);
  ctx.arc(hook.x - 4 * s, hook.y + 9 * s, 4 * s, 0, Math.PI, false);
  ctx.lineTo(hook.x - 8 * s, hook.y + 6 * s);
  ctx.strokeStyle = '#C9D3D9';
  ctx.lineWidth = Math.max(1.5, 2 * s);
  ctx.stroke();
}
