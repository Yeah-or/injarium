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
  const waterTop = Math.round(Math.max(h * CONFIG.SKY_HEIGHT_RATIO, Math.min(CONFIG.SKY_MIN_PX, h * 0.3)));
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
  // Хмара — це злиття кругленьких «пуфів» і пласкої основи. Малюємо їх одним контуром:
  // спершу товста чорна обвідка всіх частин, потім біла заливка поверх — внутрішні лінії зникають,
  // лишається один гладкий зовнішній контур без гачків на стиках.
  const shape = () => {
    ctx.beginPath();
    const puffs: [number, number, number][] = [
      [-1.05, 0.12, 0.6],
      [-0.42, -0.3, 0.74],
      [0.4, -0.38, 0.86],
      [1.1, 0.08, 0.62],
    ];
    for (const [dx, dy, rr] of puffs) {
      ctx.moveTo(x + dx * r + rr * r, y + dy * r);
      ctx.arc(x + dx * r, y + dy * r, rr * r, 0, Math.PI * 2);
    }
    ctx.roundRect(x - r * 1.65, y - r * 0.1, r * 3.35, r * 0.82, r * 0.41);
  };
  const lw = Math.max(1.5, CONFIG.outline.width * scale * 0.8);
  shape();
  ctx.strokeStyle = CONFIG.outline.color;
  ctx.lineWidth = lw * 2;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.fillStyle = C.cloud;
  ctx.fill();
  // М'яка тінь знизу, обрізана по формі хмари.
  ctx.save();
  shape();
  ctx.clip();
  const sh = ctx.createLinearGradient(0, y + r * 0.1, 0, y + r * 0.72);
  sh.addColorStop(0, 'rgba(214, 230, 247, 0)');
  sh.addColorStop(0.45, C.cloudShade);
  sh.addColorStop(1, C.cloudShade);
  ctx.fillStyle = sh;
  ctx.fillRect(x - r * 2, y + r * 0.1, r * 4, r);
  // Відблиск на верхньому пуфі.
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.ellipse(x + r * 0.25, y - r * 0.78, r * 0.22, r * 0.09, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Де сонце: частка ширини й висоти смуги неба. Від нього ж падають промені у воду. */
const SUN = { x: 0.6, y: 0.42 };

export function sunPos(g: Geo): Point {
  return { x: g.w * SUN.x, y: g.waterTop * SUN.y };
}

function drawSun(ctx: CanvasRenderingContext2D, g: Geo, t: number): void {
  const { x, y } = sunPos(g);
  const r = Math.max(9, Math.min(g.waterTop * 0.2, 24 * g.scale + 4));
  const glow = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 3.2);
  glow.addColorStop(0, 'rgba(255, 246, 200, 0.55)');
  glow.addColorStop(1, 'rgba(255, 246, 200, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r * 3.2, 0, Math.PI * 2);
  ctx.fill();
  const body = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
  body.addColorStop(0, '#FFF6C4');
  body.addColorStop(1, '#FFD24A');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(x, y, r * (1 + Math.sin(t * 1.2) * 0.02), 0, Math.PI * 2);
  ctx.fill();
  outline(ctx, g.scale, 0.8);
}

export function drawSky(ctx: CanvasRenderingContext2D, g: Geo, t: number): void {
  const grad = ctx.createLinearGradient(0, 0, 0, g.waterTop + 12);
  grad.addColorStop(0, C.sky);
  grad.addColorStop(1, C.skyHorizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, g.w, g.waterTop + 12);
  drawSun(ctx, g, t);
  const r = Math.max(8, Math.min(g.waterTop * 0.16, 22 * g.scale + 6));
  for (const c of clouds) {
    const span = g.w + r * 6;
    const x = ((((c.x + t * c.v) % 1) + 1) % 1) * span - r * 3;
    drawCloud(ctx, x, c.y * g.waterTop, r * c.k, g.scale);
  }
}

/** Маленький піщаний острівець серед моря з одним високим паростком (як острів із пальмою в мультиках). */
/** Розміри острівця: масштаб і центр (паросток на ньому має вміститися в смугу неба). */
function islandMetrics(g: Geo): { s: number; cx: number } {
  const s = Math.min(g.scale, (g.waterTop - 8) / 112);
  return { s, cx: Math.max(70 * s + 10, g.w * 0.17) };
}

/** Прямокутник довкола паростка на острові (для наведення мишею). */
export function islandSproutBox(g: Geo): { x0: number; y0: number; x1: number; y1: number } {
  const { s, cx } = islandMetrics(g);
  const bx = cx - 92 * s * 0.08;
  const by = g.waterTop - 30 * s * 0.96;
  return { x0: bx - 30 * s, y0: by - 66 * s - 26 * s, x1: bx + 66 * s * 0.22 + 42 * s, y1: by + 6 * s };
}

export function drawLand(ctx: CanvasRenderingContext2D, g: Geo, t: number): void {
  const top = g.waterTop;
  const { s, cx } = islandMetrics(g);
  const W = 92 * s;
  const H = 30 * s;
  const lw = (k: number) => Math.max(1, CONFIG.outline.width * s * k);

  // Піщаний горбик.
  const mound = () => {
    ctx.beginPath();
    ctx.moveTo(cx - W, top + 4);
    ctx.bezierCurveTo(cx - W * 0.75, top - H * 0.55, cx - W * 0.4, top - H, cx, top - H);
    ctx.bezierCurveTo(cx + W * 0.4, top - H, cx + W * 0.75, top - H * 0.55, cx + W, top + 4);
    ctx.closePath();
  };
  mound();
  const gr = ctx.createLinearGradient(0, top - H, 0, top);
  gr.addColorStop(0, '#FBE6B4');
  gr.addColorStop(1, C.sand);
  ctx.fillStyle = gr;
  ctx.fill();
  ctx.save();
  mound();
  ctx.clip();
  // Мокрий пісок біля води.
  ctx.fillStyle = C.sandDark;
  ctx.fillRect(cx - W, top - 5 * s, W * 2, 12 * s);
  // Крапочки піску.
  for (let i = 0; i < 12; i++) {
    const px = cx - W * 0.7 + ((i * 37) % 100) / 100 * W * 1.4;
    const py = top - H * 0.15 - ((i * 53) % 9) / 9 * H * 0.6;
    ctx.beginPath();
    ctx.arc(px, py, 1.1 * s + 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  mound();
  outline(ctx, s, 1.1);

  // Мушля, зірочка й камінчик.
  drawStar(ctx, cx + W * 0.5, top - H * 0.32, 5 * s, s);
  drawShell(ctx, cx - W * 0.55, top - H * 0.25, 4 * s, s);
  ctx.beginPath();
  ctx.ellipse(cx + W * 0.22, top - H * 0.72, 5 * s, 3.2 * s, 0, Math.PI, 0);
  ctx.closePath();
  ctx.fillStyle = C.rock;
  ctx.fill();
  outline(ctx, s, 0.7);

  // Єдиний паросток: довге вигнуте стебло, як у пальми, і два великі листки на верхівці.
  const bx = cx - W * 0.08;
  const by = top - H * 0.96;
  const sway = Math.sin(t * 1.2) * 0.05;
  const len = 66 * s;
  const tipX = bx + len * 0.22 + Math.sin(t * 1.2) * 3 * s;
  const tipY = by - len;
  const stem = () => {
    ctx.beginPath();
    ctx.moveTo(bx, by + 2 * s);
    ctx.bezierCurveTo(bx - len * 0.05, by - len * 0.45, bx + len * 0.28, by - len * 0.6, tipX, tipY);
  };
  ctx.lineCap = 'round';
  stem();
  ctx.strokeStyle = CONFIG.outline.color;
  ctx.lineWidth = 7 * s + lw(1.6);
  ctx.stroke();
  stem();
  ctx.strokeStyle = C.pipStem;
  ctx.lineWidth = 7 * s;
  ctx.stroke();
  // Кілька травинок біля основи.
  ctx.strokeStyle = CONFIG.outline.color;
  ctx.lineWidth = lw(0.6);
  for (const dx of [-9, -5, 6, 10]) {
    const sw = Math.sin(t * 2 + dx) * 1.2 * s;
    ctx.beginPath();
    ctx.moveTo(bx + dx * s, by + 3 * s);
    ctx.lineTo(bx + dx * 1.3 * s + sw, by - 5 * s);
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(tipX, tipY);
  ctx.rotate(sway);
  drawLeaf(ctx, 0, 0, 30 * s, -1, s);
  drawLeaf(ctx, 0, 0, 36 * s, 1, s);
  ctx.restore();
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

/** Пилинки в товщі води («морський сніг»): частки ширини/висоти, розмір, швидкість, фаза. */
const motes = Array.from({ length: 70 }, () => ({
  x: Math.random(),
  y: Math.random(),
  r: 0.6 + Math.random() * 1.4,
  v: 0.004 + Math.random() * 0.01,
  p: Math.random() * Math.PI * 2,
}));
/** Промені світла з поверхні: позиція (частка ширини), ширина, фаза мерехтіння. */
const rays = Array.from({ length: 7 }, (_, i) => ({
  x: (i + 0.2 + Math.random() * 0.6) / 7,
  w: 0.025 + Math.random() * 0.035,
  p: Math.random() * Math.PI * 2,
}));
/** Водорості на дні: позиція (частка ширини), висота, кількість стебел, відтінок. */
const weeds = Array.from({ length: 9 }, (_, i) => ({
  x: (i + 0.15 + Math.random() * 0.7) / 9,
  h: 0.55 + Math.random() * 0.6,
  n: 2 + ((Math.random() * 2) | 0),
  dark: Math.random() < 0.5,
}));

let waterGrad: { key: string; fill: CanvasGradient; sand: CanvasGradient } | null = null;

/** Плавна хвиляста межа: однакова формула для всіх x, без зламів. */
function bandY(g: Geo, base: number, x: number, t: number, i: number): number {
  const s = g.scale;
  return base + Math.sin(x * 0.0045 + t * 0.35 + i * 1.7) * 7 * s + Math.sin(x * 0.011 - t * 0.22 + i) * 3 * s;
}

export function drawWater(ctx: CanvasRenderingContext2D, g: Geo, t: number): void {
  const layers = C.water;
  const s = g.scale;
  const step = Math.max(8, g.w / 120);
  const x0 = -step;
  const x1 = g.w + step;
  const sandTop = g.h - Math.max(14, g.waterH * 0.045);

  // Основа: м'який градієнт від світлої поверхні до темної глибини.
  const key = `${g.w}x${g.h}x${g.waterTop}`;
  if (!waterGrad || waterGrad.key !== key) {
    const fill = ctx.createLinearGradient(0, g.waterTop, 0, g.h);
    layers.forEach((c, i) => fill.addColorStop(i / (layers.length - 1), c));
    const sand = ctx.createLinearGradient(0, sandTop - 10 * s, 0, g.h);
    sand.addColorStop(0, '#3C6E8C');
    sand.addColorStop(0.35, '#4F7F8E');
    sand.addColorStop(1, '#35596E');
    waterGrad = { key, fill, sand };
  }
  ctx.beginPath();
  ctx.moveTo(x0, surfaceY(g, x0, t));
  for (let x = x0 + step; x <= x1; x += step) ctx.lineTo(x, surfaceY(g, x, t));
  ctx.lineTo(x1, g.h);
  ctx.lineTo(x0, g.h);
  ctx.closePath();
  ctx.fillStyle = waterGrad.fill;
  ctx.fill();

  // Легкі хвилясті шари глибини: напівпрозорі, з розмитим верхнім краєм — без різких сходинок.
  for (let i = 1; i < layers.length; i++) {
    const base = g.waterTop + (g.waterH * i) / layers.length;
    const soft = 26 * s;
    ctx.beginPath();
    ctx.moveTo(x0, bandY(g, base, x0, t, i));
    for (let x = x0 + step; x <= x1; x += step) ctx.lineTo(x, bandY(g, base, x, t, i));
    ctx.lineTo(x1, g.h);
    ctx.lineTo(x0, g.h);
    ctx.closePath();
    const gr = ctx.createLinearGradient(0, base - 10 * s, 0, base + soft);
    gr.addColorStop(0, 'rgba(8, 30, 70, 0)');
    gr.addColorStop(1, 'rgba(8, 30, 70, 0.07)');
    ctx.fillStyle = gr;
    ctx.fill();
  }

  // Промені сонця: віялом розходяться від сонця вглиб — кожен падає під тим кутом, під яким до нього світить сонце.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const sun = sunPos(g);
  const rayLen = g.waterH * 0.8;
  for (const r of rays) {
    const a = 0.045 + 0.03 * Math.sin(t * 0.35 + r.p);
    if (a <= 0.012) continue;
    // Точка входу у воду: віяло навколо сонця, повільно «дихає».
    const ex = sun.x + (r.x - 0.5) * g.w * 0.9 + Math.sin(t * 0.12 + r.p) * 12 * s;
    const ey = surfaceY(g, ex, t);
    const dx = ex - sun.x;
    const dy = ey - sun.y;
    const len = Math.hypot(dx, dy) || 1;
    // Під водою промінь трохи крутіше (заломлення): горизонтальна складова зменшується.
    const ux = (dx / len) * 0.75;
    const uy = dy / len;
    const k = rayLen / Math.hypot(ux, uy);
    const hx = ex + ux * k;
    const hy = ey + uy * k;
    const w0 = r.w * g.w * 0.25;
    const w1 = r.w * g.w * 0.9;
    // Перпендикуляр до променя.
    const px = -uy / Math.hypot(ux, uy);
    const py = ux / Math.hypot(ux, uy);
    const gr = ctx.createLinearGradient(ex, ey, hx, hy);
    gr.addColorStop(0, `rgba(200, 238, 255, ${a})`);
    gr.addColorStop(0.6, `rgba(200, 238, 255, ${a * 0.35})`);
    gr.addColorStop(1, 'rgba(200, 238, 255, 0)');
    ctx.fillStyle = gr;
    // Два шари: широкий блідий і вузький яскравіший — краї виходять м'якими.
    for (const [kw, ka] of [[1, 0.6], [0.5, 1]] as const) {
      ctx.globalAlpha = ka;
      ctx.beginPath();
      ctx.moveTo(ex - px * w0 * kw, ey - py * w0 * kw);
      ctx.lineTo(ex + px * w0 * kw, ey + py * w0 * kw);
      ctx.lineTo(hx + px * w1 * kw, hy + py * w1 * kw);
      ctx.lineTo(hx - px * w1 * kw, hy - py * w1 * kw);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // Відблиски біля поверхні: тонкі хвилясті риски, що мерехтять.
  ctx.strokeStyle = 'rgba(210, 242, 255, 0.22)';
  ctx.lineWidth = Math.max(1, 1.4 * s);
  ctx.lineCap = 'round';
  const glints = Math.round(g.w / 70);
  for (let i = 0; i < glints; i++) {
    const ph = i * 2.39;
    const k = Math.sin(t * 0.9 + ph);
    if (k < 0.15) continue;
    const gx = ((i * 0.618 * g.w + t * 6 * s) % (g.w + 60)) - 30;
    const gy = g.waterTop + (10 + ((i * 37) % 60)) * s;
    const len = (10 + ((i * 13) % 16)) * s * k;
    ctx.beginPath();
    ctx.moveTo(gx - len, gy);
    ctx.quadraticCurveTo(gx, gy - 2.5 * s, gx + len, gy);
    ctx.stroke();
  }

  // Дно: піщаний пагорбок і водорості, що гойдаються.
  ctx.beginPath();
  ctx.moveTo(x0, g.h);
  for (let x = x0; x <= x1; x += step) ctx.lineTo(x, sandTop + Math.sin(x * 0.006 + 1.3) * 6 * s + Math.sin(x * 0.017) * 2.5 * s);
  ctx.lineTo(x1, g.h);
  ctx.closePath();
  ctx.fillStyle = waterGrad.sand;
  ctx.fill();
  ctx.lineCap = 'round';
  for (const w of weeds) {
    const bx = w.x * g.w;
    const by = sandTop + Math.sin(bx * 0.006 + 1.3) * 6 * s + 4 * s;
    for (let j = 0; j < w.n; j++) {
      const hh = w.h * (1 - j * 0.22) * 46 * s;
      const ox = (j - (w.n - 1) / 2) * 6 * s;
      const sw = Math.sin(t * 0.9 + w.x * 9 + j) * 7 * s;
      ctx.beginPath();
      ctx.moveTo(bx + ox, by);
      ctx.bezierCurveTo(bx + ox + sw * 0.4 - 5 * s, by - hh * 0.35, bx + ox + sw * 0.8 + 5 * s, by - hh * 0.7, bx + ox + sw, by - hh);
      ctx.strokeStyle = w.dark ? 'rgba(24, 92, 84, 0.75)' : 'rgba(40, 128, 104, 0.7)';
      ctx.lineWidth = Math.max(2, 3.4 * s);
      ctx.stroke();
    }
  }

  // Пилинки, що повільно спливають і хитаються.
  ctx.fillStyle = 'rgba(220, 245, 255, 0.35)';
  for (const m of motes) {
    const y = g.waterTop + 12 * s + (((m.y - t * m.v) % 1) + 1) % 1 * (g.waterH - 24 * s);
    const x = m.x * g.w + Math.sin(t * 0.5 + m.p) * 8 * s;
    const tw = 0.5 + 0.5 * Math.sin(t * 1.3 + m.p);
    ctx.globalAlpha = 0.4 + 0.6 * tw;
    ctx.beginPath();
    ctx.arc(x, y, m.r * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Світла лінія поверхні.
  ctx.beginPath();
  ctx.moveTo(x0, surfaceY(g, x0, t));
  for (let x = x0 + step; x <= x1; x += step) ctx.lineTo(x, surfaceY(g, x, t));
  ctx.strokeStyle = C.surface;
  ctx.lineWidth = Math.max(2, 3 * g.scale);
  ctx.lineJoin = 'round';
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
      ctx.fillStyle = C.pip;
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
    // Тужиться: губи міцно стиснуті в хвилясту риску, щічки надуті й червоніють, над головою — риски зусилля.
    const puff = 0.5 + 0.5 * Math.sin(t * 9);
    ctx.save();
    ctx.globalAlpha = 0.45 + 0.25 * puff;
    ctx.fillStyle = '#FF6B6B';
    for (const dx of [-0.29, 0.29]) {
      ctx.beginPath();
      ctx.ellipse(w * dx, h * 0.12, w * (0.1 + 0.015 * puff), h * (0.05 + 0.008 * puff), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = '#111';
    ctx.lineWidth = Math.max(1.6, w * 0.04);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const mw2 = w * 0.1;
    const my = h * 0.15;
    for (let i = 0; i <= 4; i++) {
      const x = -mw2 + (i / 4) * mw2 * 2;
      const y = my + (i % 2 ? -1 : 1) * h * 0.018;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    // Риски зусилля над маківкою, що тремтять.
    ctx.lineWidth = Math.max(1.4, w * 0.035);
    const jit = Math.sin(t * 30) * w * 0.01;
    for (const [ax, ay, ang] of [[-0.5, -0.42, -2.4], [0.5, -0.42, -0.74], [-0.58, -0.18, -2.9], [0.58, -0.18, -0.24]] as const) {
      const x0 = w * ax + jit;
      const y0 = h * ay;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + Math.cos(ang) * w * 0.12, y0 + Math.sin(ang) * w * 0.12);
      ctx.stroke();
    }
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
  // Горщик із Pip над водою займає ~120 px при масштабі 1: не даємо йому вилізти за верх екрана.
  return Math.min(Math.max(g.scale, 0.7) * CONFIG.BOAT_SCALE, (g.waterTop - 6) / 120);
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
  if (p.y + pipH * 0.6 < surfaceY(g, p.x, t)) return;
  // Вода перед Pip — лише в межах його силуету, без прямокутника навколо.
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.ellipse(0, pipH * 0.05, pipH * 0.42, pipH * 0.62, 0, 0, Math.PI * 2);
  ctx.ellipse(0, -pipH * 0.6, pipH * 0.55, pipH * 0.3, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.rotate(-rot);
  ctx.translate(-p.x, -p.y);
  waterFront(ctx, g, t, p.x - pipH, p.x + pipH, p.y + pipH);
  ctx.restore();
}

/** Напівпрозора вода від поверхні до bottom між x0 і x1 (викликається всередині clip). */
function waterFront(ctx: CanvasRenderingContext2D, g: Geo, t: number, x0: number, x1: number, bottom: number): void {
  const step = 4;
  ctx.beginPath();
  ctx.moveTo(x0, surfaceY(g, x0, t));
  for (let xx = x0 + step; xx <= x1; xx += step) ctx.lineTo(xx, surfaceY(g, xx, t));
  ctx.lineTo(x1, bottom);
  ctx.lineTo(x0, bottom);
  ctx.closePath();
  ctx.fillStyle = C.waterFront;
  ctx.fill();
  // Лінія поверхні на силуеті, як і на воді навколо.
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

    // Логотип Injective на боці вазона: біла емблема на кружечку кольору логотипа.
    const br = Math.min(potH * 0.25, botW * 0.32);
    drawInjectiveBadge(ctx, 0, bodyTop + br * 1.55, br, s);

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

  // Вода перед вазоном: підводна частина видна крізь напівпрозору воду.
  // Тонуємо лише сам вазон (обрізка по силуету), щоб риби поруч не опинялися «за склом».
  ctx.save();
  ctx.beginPath();
  const bodyTop = top + rimH * 0.85;
  ctx.moveTo(-potW / 2 - 1, bodyTop);
  ctx.lineTo(potW / 2 + 1, bodyTop);
  ctx.lineTo(botW / 2 + 1, bot + 1);
  ctx.lineTo(-botW / 2 - 1, bot + 1);
  ctx.closePath();
  ctx.rect(-rimW / 2 - 1, top - 1, rimW + 2, rimH + 2);
  ctx.clip();
  ctx.rotate(-tilt);
  ctx.translate(-x, -y);
  waterFront(ctx, g, t, x - rimW, x + rimW, y + bot + potH);
  ctx.restore();
  ctx.restore();
  return { tip, hold, pip };
}

/** Офіційний контур логотипа Injective (два штрихи), поле 400×400. */
const INJ_LOGO = new Path2D(
  'M48.5,69.1C51,66,53.6,63,56.2,60c0.1-0.1,0.4-0.2,0.5-0.3c0.2-0.3,0.6-0.5,0.9-0.8l0.2-0.3c1.8-1.7,3.8-3.5,6-5.2c8-6,16.2-10.6,24.9-13.7c28-9.8,59.1-3.8,83.5,19.3c34.1,31.9,31,83.4,3.8,117.6c-34.4,51-93.4,122.1-11.7,185.8c14.7,11.5,25.6,20.9,71.9,34.3c-30.3,5.6-58.4,3.8-89.6-4.1c-22.1-12.5-56.9-39.2-68.7-75.3c-17.9-54.7,31.5-136.6,55.3-168.1c32.7-43.6-20.2-90.8-59.3-38.1C53.7,138.6,18,216.3,30.4,274c7.2,32.7,16.9,56.5,55.2,89.3c-7.1-4.2-14-8.9-20.7-14.3C-24,266.1-13.7,137.9,48.5,69.1z' +
    'M351.5,330.9c-2.5,3.1-5.1,6.1-7.7,9.1c-0.1,0.1-0.4,0.2-0.5,0.3c-0.2,0.3-0.6,0.5-0.9,0.8l-0.2,0.3c-1.8,1.7-3.8,3.5-6,5.1c-8,6-16.2,10.6-24.9,13.7c-28,9.8-59.1,3.8-83.5-19.3c-34.1-31.9-31-83.4-3.8-117.6c34.4-51,93.4-122.1,11.7-185.8c-14.7-11.5-25.6-20.9-71.9-34.3c30.3-5.6,58.4-3.8,89.6,4.1c22.1,12.5,56.9,39.2,68.7,75.3c17.9,54.7-31.5,136.6-55.3,168.1c-32.7,43.6,20.2,90.8,59.3,38.1c20.4-27.5,56.1-105.2,43.7-162.9c-7.2-32.7-16.9-56.5-55.2-89.3c7.1,4.2,14,8.9,20.7,14.3C424,133.9,413.7,262.1,351.5,330.9z',
);

/** Кружечок із логотипом Injective (центр cx, cy, радіус r). */
function drawInjectiveBadge(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, scale: number): void {
  const grad = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
  grad.addColorStop(0, '#7A70FF');
  grad.addColorStop(1, '#3A2EE0');
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  outline(ctx, scale, 0.75);
  ctx.save();
  const k = (r * 1.5) / 400;
  ctx.translate(cx - 200 * k, cy - 200 * k);
  ctx.scale(k, k);
  ctx.fillStyle = '#fff';
  ctx.fill(INJ_LOGO);
  ctx.restore();
  // Легкий відблиск зверху.
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.8, Math.PI * 1.15, Math.PI * 1.55);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = Math.max(1, r * 0.12);
  ctx.lineCap = 'round';
  ctx.stroke();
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
export function drawLineAndHook(ctx: CanvasRenderingContext2D, g: Geo, tip: Point, hook: Point, t: number, mode: LineMode = 'water', dip = 0, inMouth = false): void {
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

  if (inMouth) {
    // Гачок у роті: волосінь заходить у рот, назовні видно лише гострий кінчик біля губи.
    ctx.beginPath();
    ctx.arc(hook.x + 2.2 * s, hook.y, 2.6 * s, Math.PI * 0.95, Math.PI * 1.9, false);
    ctx.strokeStyle = '#111';
    ctx.lineWidth = Math.max(2, 3 * s);
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = '#D8E1E7';
    ctx.lineWidth = Math.max(1.2, 1.7 * s);
    ctx.stroke();
    return;
  }

  // Гачок із вушком і жалом.
  const hx = hook.x;
  const hy = hook.y;
  const hookPath = () => {
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx, hy + 10 * s);
    ctx.arc(hx - 4.5 * s, hy + 10 * s, 4.5 * s, 0, Math.PI, false);
    ctx.lineTo(hx - 9 * s, hy + 6 * s);
    ctx.lineTo(hx - 7 * s, hy + 8 * s);
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  hookPath();
  ctx.strokeStyle = '#111';
  ctx.lineWidth = Math.max(2.4, 3.4 * s);
  ctx.stroke();
  hookPath();
  ctx.strokeStyle = '#D8E1E7';
  ctx.lineWidth = Math.max(1.4, 2 * s);
  ctx.stroke();

  // Черв'ячок, накручений на гачок: тіло обвиває вигин, кінчик звисає й звивається.
  const wig = Math.sin(t * 5.5) * 3 * s;
  const wig2 = Math.sin(t * 5.5 + 1.4) * 2 * s;
  const worm = () => {
    ctx.beginPath();
    ctx.moveTo(hx - 7.5 * s, hy + 3 * s);
    ctx.bezierCurveTo(hx - 2 * s, hy + 1 * s, hx + 3.5 * s, hy + 6 * s, hx - 0.5 * s, hy + 11 * s);
    ctx.bezierCurveTo(hx - 3 * s, hy + 14 * s, hx - 7 * s, hy + 14.5 * s, hx - 4 * s, hy + 17 * s);
    ctx.bezierCurveTo(hx - 1 * s + wig2, hy + 20 * s, hx + 3 * s + wig, hy + 21 * s, hx + 2 * s + wig * 1.6, hy + 26 * s);
  };
  worm();
  ctx.strokeStyle = '#111';
  ctx.lineWidth = 5.4 * s + 1.4;
  ctx.stroke();
  worm();
  ctx.strokeStyle = '#F28AA0';
  ctx.lineWidth = 5.4 * s;
  ctx.stroke();
  // Кільця на тілі й відблиск.
  ctx.strokeStyle = 'rgba(176, 58, 92, 0.55)';
  ctx.lineWidth = Math.max(0.8, 0.9 * s);
  for (const [x, y] of [[-4.5, 2.6], [0.2, 4.6], [1.6, 8.2], [-3.2, 13.2], [-3, 18.5], [0.5, 21]] as const) {
    ctx.beginPath();
    ctx.arc(hx + x * s, hy + y * s, 2 * s, 0.3, Math.PI - 0.3);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(hx - 3.5 * s, hy + 2.2 * s, 1.6 * s, 0.8 * s, -0.2, 0, Math.PI * 2);
  ctx.fill();
  // Жало гачка проколює черв'ячка й видно поверх.
  ctx.beginPath();
  ctx.moveTo(hx - 9 * s, hy + 7.5 * s);
  ctx.lineTo(hx - 9 * s, hy + 5.5 * s);
  ctx.lineTo(hx - 7.3 * s, hy + 7.4 * s);
  ctx.strokeStyle = '#D8E1E7';
  ctx.lineWidth = Math.max(1.2, 1.6 * s);
  ctx.stroke();
}
