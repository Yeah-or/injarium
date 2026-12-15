import { CONFIG } from './config';
import { drawSprite, sprite } from './sprites';
import type { Weather } from './weather';

const C = CONFIG.colors;

/** Погода й свята: задає main.ts. Без неї сцена звичайна. */
let wx: Weather | null = null;
export function setWeather(w: Weather): void {
  wx = w;
}
const festive = () => !!wx?.holiday;

/** Змішати два кольори #RRGGBB, k = 0..1. */
function mix(a: string, b: string, k: number): string {
  const p = (c: string, i: number) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16);
  const ch = (i: number) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * k).toString(16).padStart(2, '0');
  return `#${ch(0)}${ch(1)}${ch(2)}`;
}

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
  const k = wx?.waves ?? 1;
  return g.waterTop + (Math.sin(x * 0.018 + t * 1.4) * 3 * g.scale + Math.sin(x * 0.007 - t * 0.8) * 2 * g.scale) * k;
}

// ---------- Небо й суша ----------

/** Пухкі хмарки: x — частка ширини, y — частка висоти неба, k — розмір, v — швидкість дрейфу. */
const clouds = Array.from({ length: 14 }, (_, i) => ({
  // Перші п'ять рівномірно по небу; решта додаються, коли хмарніє.
  x: i < 5 ? (i + Math.random() * 0.6) / 5 : Math.random(),
  y: 0.14 + Math.random() * 0.46,
  k: 0.7 + Math.random() * 0.6,
  v: 0.004 + Math.random() * 0.006,
}));

function drawCloud(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, scale: number, grey = 0): void {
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
  ctx.fillStyle = grey > 0 ? mix(C.cloud, '#8E99A8', grey) : C.cloud;
  ctx.fill();
  // М'яка тінь знизу, обрізана по формі хмари.
  ctx.save();
  shape();
  ctx.clip();
  const sh = ctx.createLinearGradient(0, y + r * 0.1, 0, y + r * 0.72);
  sh.addColorStop(0, 'rgba(214, 230, 247, 0)');
  const shade = grey > 0 ? mix(C.cloudShade, '#6F7C8E', grey) : C.cloudShade;
  sh.addColorStop(0.45, shade);
  sh.addColorStop(1, shade);
  ctx.fillStyle = sh;
  ctx.fillRect(x - r * 2, y + r * 0.1, r * 4, r);
  // Відблиск на верхньому пуфі.
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.ellipse(x + r * 0.25, y - r * 0.78, r * 0.22, r * 0.09, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawSky(ctx: CanvasRenderingContext2D, g: Geo, t: number): void {
  const grey = wx?.grey ?? 0;
  const deck = deckBottom(g);
  if (deck !== null) {
    // Суцільно затягнуте небо: жодного синього — лише сірі снігові хмари, світлішають до обрію.
    const storm = Math.max(0, (wx?.gloom ?? 0) - 0.5) * 2;
    const oc = ctx.createLinearGradient(0, 0, 0, g.waterTop + 12);
    oc.addColorStop(0, mix('#98A2AE', '#6B7684', storm));
    oc.addColorStop(1, mix('#BAC2CB', '#949EAA', storm));
    ctx.fillStyle = oc;
    ctx.fillRect(0, 0, g.w, g.waterTop + 12);
    drawCloudDeck(ctx, g, t, deck, storm);
    return;
  }
  const grad = ctx.createLinearGradient(0, 0, 0, g.waterTop + 12);
  grad.addColorStop(0, grey > 0 ? mix(C.sky, '#6E7F95', grey * 0.8) : C.sky);
  grad.addColorStop(1, grey > 0 ? mix(C.skyHorizon, '#C3CCD6', grey) : C.skyHorizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, g.w, g.waterTop + 12);
  const r = Math.max(8, Math.min(g.waterTop * 0.16, 22 * g.scale + 6));
  const n = wx ? wx.clouds : 5;
  const wind = wx ? wx.wind * 2.2 : 1;
  for (let i = 0; i < Math.min(n, clouds.length); i++) {
    const c = clouds[i];
    const span = g.w + r * 6;
    const x = ((((c.x + t * c.v * wind) % 1) + 1) % 1) * span - r * 3;
    drawCloud(ctx, x, c.y * g.waterTop, r * c.k, g.scale, grey);
  }
}

/** Смуги сильного вітру: білі завитки мчать над водою й у небі, коли ціна INJ різко рухається. */
function drawWindStreaks(ctx: CanvasRenderingContext2D, g: Geo, t: number, k: number): void {
  const s = g.scale;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = Math.max(1.2, 2 * s);
  const n = Math.round(14 * k);
  for (let i = 0; i < n; i++) {
    const sp = (420 + hash(i, 3) * 380) * s;
    const len = (90 + hash(i, 5) * 140) * s;
    const span = g.w + len * 2;
    const x = ((t * sp + hash(i, 7) * span) % span) - len;
    const y = g.waterTop * (0.08 + hash(i, 11) * 0.95);
    const life = ((t * sp + hash(i, 7) * span) % span) / span;
    ctx.globalAlpha = k * 0.55 * Math.sin(life * Math.PI);
    ctx.beginPath();
    const curl = hash(i, 13) > 0.6;
    for (let j = 0; j <= 12; j++) {
      const u = j / 12;
      const px = x + u * len;
      const py = y + Math.sin(u * 6 + t * 3 + i) * 3 * s;
      if (j === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    if (curl) {
      // Завиток на кінці.
      const ex = x + len;
      ctx.arc(ex, y - 8 * s, 8 * s, Math.PI / 2, -Math.PI, true);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** Нижній край суцільної хмарності (на свята чи в негоду); null — небо з окремими хмарками. */
function deckBottom(g: Geo): number | null {
  if (!wx) return null;
  const k = wx.holiday ? 1 : Math.max(0, Math.min(1, (wx.gloom - 0.45) / 0.3));
  if (k <= 0.02) return null;
  return g.waterTop * (0.1 + 0.42 * k);
}

/** Детермінований «шум» 0..1 для номера пуфа. */
const hash = (i: number, k = 1) => {
  const v = Math.sin(i * 127.1 * k + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/**
 * Суцільна снігова хмарність: два ряди пухких хмар, що повільно пливуть.
 * Задній ряд сіріший і повільніший, передній — білий, з тінню знизу; обидва злиті в один контур.
 */
function drawCloudDeck(ctx: CanvasRenderingContext2D, g: Geo, t: number, bottom: number, storm: number): void {
  const s = g.scale;
  const R = Math.max(16, g.waterTop * 0.24);
  const wind = wx ? 0.6 + wx.wind : 1;
  // Три ряди пухких хмар без контуру: кожен трохи світліший й нижчий, тож переходи м'які.
  const rows = [
    { y: bottom - R * 0.7, v: 2.5, base: '#8A95A2', k: 1.35, seed: 3 },
    { y: bottom - R * 0.3, v: 3.8, base: '#9DA7B3', k: 1.2, seed: 2 },
    { y: bottom, v: 5.5, base: '#B0B9C3', k: 1, seed: 1 },
  ];
  for (const row of rows) {
    const step = R * 1.45 * row.k;
    const n = Math.ceil((g.w + R * 4) / step) + 1;
    const span = n * step;
    const off = t * row.v * s * wind;
    const puffs: [number, number, number][] = [];
    for (let i = 0; i < n; i++) {
      const x = ((((i * step + off) % span) + span) % span) - R * 2;
      const r = R * row.k * (0.7 + 0.5 * hash(i, row.seed));
      const cy = row.y - r * 0.55 + (hash(i, row.seed + 5) - 0.5) * R * 0.22;
      puffs.push([x, cy, r]);
    }
    const shape = (grow: number) => {
      ctx.beginPath();
      ctx.rect(-20, -20, g.w + 40, row.y - R * 0.45 + 20);
      for (const [x, cy, r] of puffs) {
        ctx.moveTo(x + r + grow, cy);
        ctx.arc(x, cy, r + grow, 0, Math.PI * 2);
      }
    };
    const base = mix(row.base, '#76818F', storm * 0.8);
    // Розмитий край: кілька напівпрозорих «ореолів» трохи ширших за хмару.
    ctx.fillStyle = base;
    for (const [grow, a] of [[R * 0.22, 0.18], [R * 0.11, 0.3]] as const) {
      ctx.globalAlpha = a;
      shape(grow);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    shape(0);
    const gr = ctx.createLinearGradient(0, row.y - R * 1.4, 0, row.y + R * 0.1);
    gr.addColorStop(0, mix(row.base, '#FFFFFF', 0.12));
    gr.addColorStop(0.6, base);
    gr.addColorStop(1, mix(base, '#9AA6B4', 0.35));
    ctx.fillStyle = gr;
    ctx.fill();
    // Світлі маківки пуфів.
    ctx.save();
    shape(0);
    ctx.clip();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    for (const [x, cy, r] of puffs) {
      ctx.beginPath();
      ctx.ellipse(x - r * 0.2, cy - r * 0.5, r * 0.45, r * 0.18, -0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

/** Сніжинки й краплі: частки ширини/висоти, розмір, швидкість, фаза. */
const flakes = Array.from({ length: 220 }, () => ({
  x: Math.random(),
  y: Math.random(),
  r: 0.8 + Math.random() * 1.6,
  v: 0.7 + Math.random() * 0.6,
  p: Math.random() * Math.PI * 2,
}));

/** Опади над водою (сніг чи дощ) і спалах блискавки. Малюється поверх сцени. */
export function drawPrecip(ctx: CanvasRenderingContext2D, g: Geo, t: number): void {
  if (!wx) return;
  const s = g.scale;
  const n = Math.round(flakes.length * wx.precip);
  const bottom = g.waterTop + 4 * s;
  // Сніг і дощ падають з самого верху неба (крізь хмари) до води — видно одразу, що йде сніг.
  const from = -10 * s;
  const range = bottom - from;
  const wind = wx.wind;
  // Порив вітру: сніжинки й краплі ще й летять убік.
  const drift = wx.gust * 140 * s;
  if (n > 0) {
    if (wx.snow) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      for (let i = 0; i < n; i++) {
        const f = flakes[i];
        // Спокійно падає й гойдається; у шторм летить косо й швидше.
        const fall = (18 + 40 * wx.gloom) * f.v * s;
        const d = (((f.y * range + t * fall) % range) + range) % range;
        const y = from + d;
        const x = ((((f.x * g.w + d * wind * 0.6 + t * drift * f.v + Math.sin(t * 0.8 + f.p) * 10 * s) % g.w) + g.w) % g.w);
        // Біля самого краю неба проявляється, біля води — тане.
        ctx.globalAlpha = Math.min(1, d / (range * 0.03), (range - d) / (range * 0.08));
        ctx.beginPath();
        ctx.arc(x, y, f.r * s + 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else {
      ctx.strokeStyle = 'rgba(220, 235, 250, 0.55)';
      ctx.lineWidth = Math.max(1, 1.2 * s);
      ctx.lineCap = 'round';
      for (let i = 0; i < n; i++) {
        const f = flakes[i];
        const fall = 420 * f.v * s;
        const y = from + ((((f.y * range + t * fall) % range) + range) % range);
        const x = ((((f.x * g.w + y * wind + t * drift) % g.w) + g.w) % g.w);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - wind * 8 * s, y - 12 * s);
        ctx.stroke();
      }
    }
  }
  if (wx.gust > 0.05) drawWindStreaks(ctx, g, t, wx.gust);
  if (wx.flash > 0) {
    // Блискавка: ламана лінія з хмари донизу й спалах усього неба.
    ctx.fillStyle = `rgba(255, 255, 255, ${wx.flash * 0.35})`;
    ctx.fillRect(0, 0, g.w, g.h);
    if (wx.flash > 0.6) {
      const seed = Math.floor(t * 0.37) * 7.3;
      let x = g.w * (0.2 + ((seed * 13) % 60) / 100);
      let y = g.waterTop * 0.25;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let i = 1; i <= 6; i++) {
        x += Math.sin(seed + i * 2.1) * 12 * s;
        y = g.waterTop * 0.25 + (g.waterTop * 0.75 * i) / 6;
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = `rgba(255, 250, 210, ${wx.flash})`;
      ctx.lineWidth = Math.max(2, 3 * s);
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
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
  // Крижини пропливають позаду острівця.
  if (festive()) drawFloes(ctx, g, t, false);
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

  if (festive()) drawIslandSnow(ctx, g, cx, top, W, H, s, t);

  // Мушля, зірочка й камінчик (узимку їх засипало снігом — натомість сніговик).
  if (!festive()) {
    drawStar(ctx, cx + W * 0.5, top - H * 0.32, 5 * s, s);
    drawShell(ctx, cx - W * 0.55, top - H * 0.25, 4 * s, s);
    ctx.beginPath();
    ctx.ellipse(cx + W * 0.22, top - H * 0.72, 5 * s, 3.2 * s, 0, Math.PI, 0);
    ctx.closePath();
    ctx.fillStyle = C.rock;
    ctx.fill();
    outline(ctx, s, 0.7);
  } else drawSnowman(ctx, cx + W * 0.5, top - H * 0.42, s, t);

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
  if (festive()) {
    // Замет снігу біля стебла.
    ctx.beginPath();
    ctx.ellipse(bx, by + 1 * s, 10 * s, 5 * s, 0, Math.PI, 0);
    ctx.closePath();
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    outline(ctx, s, 0.6);
  }
  // Кілька травинок біля основи.
  ctx.strokeStyle = CONFIG.outline.color;
  ctx.lineWidth = lw(0.6);
  for (const dx of festive() ? [] : [-9, -5, 6, 10]) {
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
  if (festive()) decorateLeaves(ctx, s, t);
  ctx.restore();
  if (festive()) {
    // Гірлянда спіраллю вздовж стебла: вогники мерехтять по черзі.
    const pt = (u: number) => {
      const m = 1 - u;
      const x0 = bx, y0 = by + 2 * s, x1 = bx - len * 0.05, y1 = by - len * 0.45, x2 = bx + len * 0.28, y2 = by - len * 0.6;
      return {
        x: m * m * m * x0 + 3 * m * m * u * x1 + 3 * m * u * u * x2 + u * u * u * tipX,
        y: m * m * m * y0 + 3 * m * m * u * y1 + 3 * m * u * u * y2 + u * u * u * tipY,
      };
    };
    ctx.strokeStyle = 'rgba(20, 30, 20, 0.85)';
    ctx.lineWidth = Math.max(0.8, 1 * s);
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const u = 0.08 + (i / 40) * 0.84;
      const p = pt(u);
      const x = p.x + Math.sin(u * Math.PI * 7) * 3.6 * s;
      if (i === 0) ctx.moveTo(x, p.y);
      else ctx.lineTo(x, p.y);
    }
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const u = 0.12 + (i / 7) * 0.78;
      const p = pt(u);
      const x = p.x + Math.sin(u * Math.PI * 7) * 3.6 * s;
      bulb(ctx, x, p.y, 2.3 * s, i, t);
    }
    // Золота зірка на верхівці.
    // Зірка сидить на маленькому паростку-верхівці між листками, а не висить у повітрі.
    const sx = tipX + Math.sin(sway) * 14 * s;
    const sy = tipY - 17 * s;
    for (const [w, col] of [[3.2 * s + lw(1.4), CONFIG.outline.color], [3.2 * s, C.pipStem]] as const) {
      ctx.beginPath();
      ctx.moveTo(tipX, tipY + 2 * s);
      ctx.quadraticCurveTo(tipX + (sx - tipX) * 0.3, tipY - 8 * s, sx, sy + 4 * s);
      ctx.strokeStyle = col;
      ctx.lineWidth = w;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    drawXmasStar(ctx, sx, sy, 7.5 * s, s, t);
  }
}

/** Кольори вогників гірлянди. */
const BULBS = ['#FF4D5E', '#FFD23F', '#4DD0FF', '#7CFF6B', '#FF8AD8'];

/** Вогник гірлянди: світиться по черзі, з ореолом. */
function bulb(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, i: number, t: number): void {
  const on = 0.55 + 0.45 * Math.sin(t * 2.4 + i * 1.9);
  const c = BULBS[i % BULBS.length];
  ctx.save();
  ctx.globalAlpha = 0.35 * on;
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.arc(x, y, r * 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.6 + 0.4 * on;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#111';
  ctx.lineWidth = Math.max(0.6, r * 0.35);
  ctx.stroke();
  ctx.restore();
}

/** Новорічна п'ятикутна зірка з відблиском, що ледь пульсує. */
function drawXmasStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, scale: number, t: number): void {
  const k = 1 + Math.sin(t * 2) * 0.05;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.fillStyle = 'rgba(255, 220, 90, 0.3)';
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  const gr = ctx.createLinearGradient(0, -r, 0, r);
  gr.addColorStop(0, '#FFF3A6');
  gr.addColorStop(1, '#F5B514');
  ctx.fillStyle = gr;
  ctx.fill();
  ctx.lineJoin = 'round';
  outline(ctx, scale, 0.7);
  ctx.restore();
}

/** Точки на краях листка (той самий контур, що в drawLeaf). v: 0 — кінчик, 1 — основа. */
function leafLower(len: number, dir: -1 | 1, v: number): { x: number; y: number } {
  const m = 1 - v;
  return { x: m * m * dir * len + 2 * m * v * dir * len * 0.62, y: m * m * -len * 0.5 + 2 * m * v * len * 0.08 };
}
function leafUpper(len: number, dir: -1 | 1, u: number): { x: number; y: number } {
  return { x: 2 * (1 - u) * u * dir * len * 0.3 + u * u * dir * len, y: 2 * (1 - u) * u * -len * 0.78 + u * u * -len * 0.5 };
}

/** Прикраси на листках паростка: сніг, що лежить зверху, і кульки, що висять на ниточках просто з нижнього краю. */
function decorateLeaves(ctx: CanvasRenderingContext2D, s: number, t: number): void {
  // Сніг шапкою по верхньому краю кожного листка: товщий посередині, з пухкими горбиками.
  for (const [len, dir] of [[30 * s, -1], [36 * s, 1]] as const) {
    const n = 18;
    const u0 = 0.12;
    const u1 = 0.97;
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const u = u0 + ((u1 - u0) * i) / n;
      const p = leafUpper(len, dir, u);
      if (i === 0) ctx.moveTo(p.x, p.y + 0.6 * s);
      else ctx.lineTo(p.x, p.y + 0.6 * s);
    }
    for (let i = n; i >= 0; i--) {
      const u = u0 + ((u1 - u0) * i) / n;
      const p = leafUpper(len, dir, u);
      const th = (1.6 + 4.2 * Math.sin(((u - u0) / (u1 - u0)) * Math.PI)) * s * (1 + 0.18 * Math.sin(i * 2.3));
      ctx.lineTo(p.x, p.y - th);
    }
    ctx.closePath();
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    outline(ctx, s, 0.5);
    // Блакитна тінь знизу шапки.
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const p = leafUpper(len, dir, u0 + ((u1 - u0) * i) / n);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.strokeStyle = 'rgba(150, 185, 220, 0.8)';
    ctx.lineWidth = Math.max(0.8, 1 * s);
    ctx.stroke();
  }
  // Кульки: ниточка починається рівно на нижньому краї листка; зверху — металевий ковпачок.
  for (const [dir, v, c, th] of [[-1, 0.3, '#FF4D5E', 5], [-1, 0.62, '#B36BFF', 8], [1, 0.22, '#4DA8FF', 7], [1, 0.55, '#FFD23F', 4.5]] as const) {
    const len = (dir < 0 ? 30 : 36) * s;
    const a = leafLower(len, dir, v);
    const sw = Math.sin(t * 1.6 + v * 7 + dir) * 0.18;
    const sl = th * s;
    const bx = a.x + Math.sin(sw) * sl;
    const by = a.y + Math.cos(sw) * sl;
    ctx.strokeStyle = '#111';
    ctx.lineWidth = Math.max(0.6, 0.7 * s);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(bx, by);
    ctx.stroke();
    // Петелька там, де ниточка тримається листка.
    ctx.beginPath();
    ctx.arc(a.x, a.y + 0.6 * s, 0.9 * s, 0, Math.PI * 2);
    ctx.stroke();
    const r = 3.3 * s;
    const cy = by + 1.2 * s + r;
    const gr = ctx.createRadialGradient(bx - r * 0.35, cy - r * 0.35, r * 0.1, bx, cy, r);
    gr.addColorStop(0, '#FFFFFF');
    gr.addColorStop(0.35, c);
    gr.addColorStop(1, c);
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(bx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = Math.max(0.7, 0.9 * s);
    ctx.stroke();
    // Ковпачок.
    ctx.fillStyle = '#D9B54A';
    ctx.beginPath();
    ctx.rect(bx - 1.3 * s, by, 2.6 * s, 1.8 * s);
    ctx.fill();
    ctx.lineWidth = Math.max(0.5, 0.6 * s);
    ctx.stroke();
  }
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
  x: (i - 0.6 + Math.random() * 0.6) / 7,
  w: 0.02 + Math.random() * 0.025,
  p: Math.random() * Math.PI * 2,
}));
/** Водорості на дні: позиція (частка ширини), висота, кількість стебел, відтінок. */
const weeds = Array.from({ length: 11 }, (_, i) => ({
  x: (i + 0.15 + Math.random() * 0.7) / 11,
  h: 0.55 + Math.random() * 0.6,
  n: 2 + ((Math.random() * 2) | 0),
  dark: Math.random() < 0.5,
}));

/** Що лежить на дні: 0 — камінець, 1 — мушля, 2 — зірочка. */
const bedBits = Array.from({ length: 14 }, (_, i) => ({
  x: (i + 0.1 + Math.random() * 0.8) / 14,
  kind: i % 5 === 2 ? 2 : i % 3 === 1 ? 1 : 0,
  r: 4.5 + Math.random() * 3.5,
  dy: 5 + Math.random() * 9,
  alt: Math.random() < 0.5,
}));

/** Крижини (на свята): час від часу одна повільно пропливає через кадр. */
const floes = [
  { dir: 1 as const, k: 1, gap: 35, off: 8, seed: 1 },
  { dir: -1 as const, k: 0.75, gap: 55, off: 70, seed: 2 },
];

/** Де зараз крижина (або null, якщо вона за кадром) і її розмір. */
function floeAt(g: Geo, t: number, f: (typeof floes)[number]): { x: number; r: number } | null {
  const s = g.scale;
  const r = 34 * s * f.k;
  const v = 10 * s;
  const cross = (g.w + r * 4) / v;
  const period = cross + f.gap;
  const tau = (t + f.off) % period;
  if (tau > cross) return null;
  return { x: f.dir > 0 ? -r * 2 + v * tau : g.w + r * 2 - v * tau, r };
}

/** under = false — надводна частина (позаду острова), true — бліда підводна частина під водою. */
function drawFloes(ctx: CanvasRenderingContext2D, g: Geo, t: number, under: boolean): void {
  const s = g.scale;
  for (const f of floes) {
    const p = floeAt(g, t, f);
    if (!p) continue;
    const { x, r } = p;
    const y = surfaceY(g, x, t) + Math.sin(t * 0.9 + f.seed) * 1.5 * s;
    const tilt = Math.sin(t * 0.7 + f.seed * 2) * 0.035;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    if (under) {
      // Підводна частина крижини — велика, бліда, згасає вглиб.
      const gr = ctx.createLinearGradient(0, 0, 0, r * 1.3);
      gr.addColorStop(0, 'rgba(190, 235, 252, 0.45)');
      gr.addColorStop(1, 'rgba(190, 235, 252, 0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.moveTo(-r * 1.05, 0);
      ctx.lineTo(-r * 0.85, r * 0.7);
      ctx.lineTo(-r * 0.2, r * 1.3);
      ctx.lineTo(r * 0.6, r * 1.05);
      ctx.lineTo(r * 1.1, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      continue;
    }
    const lw = Math.max(1.2, CONFIG.outline.width * s * 0.7);
    // Бічна льодяна стінка: світла зверху, бірюзова біля води.
    const body = () => {
      ctx.beginPath();
      ctx.moveTo(-r * 1.08, r * 0.15);
      ctx.lineTo(-r * 0.98, -r * 0.22);
      ctx.lineTo(-r * 0.62, -r * 0.34);
      ctx.lineTo(-r * 0.1, -r * 0.3);
      ctx.lineTo(r * 0.38, -r * 0.4);
      ctx.lineTo(r * 0.92, -r * 0.28);
      ctx.lineTo(r * 1.12, r * 0.15);
      ctx.closePath();
    };
    body();
    const ig = ctx.createLinearGradient(0, -r * 0.4, 0, r * 0.15);
    ig.addColorStop(0, '#E9F8FE');
    ig.addColorStop(1, '#86CFEA');
    ctx.fillStyle = ig;
    ctx.fill();
    ctx.save();
    body();
    ctx.clip();
    // Тріщини й грані льоду.
    ctx.strokeStyle = 'rgba(70, 150, 190, 0.55)';
    ctx.lineWidth = Math.max(0.8, 1 * s);
    ctx.beginPath();
    ctx.moveTo(-r * 0.5, -r * 0.1);
    ctx.lineTo(-r * 0.35, r * 0.1);
    ctx.moveTo(r * 0.25, -r * 0.15);
    ctx.lineTo(r * 0.4, r * 0.02);
    ctx.lineTo(r * 0.32, r * 0.14);
    ctx.moveTo(r * 0.75, -r * 0.05);
    ctx.lineTo(r * 0.85, r * 0.12);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.beginPath();
    ctx.moveTo(-r * 0.9, -r * 0.05);
    ctx.lineTo(-r * 0.75, -r * 0.08);
    ctx.lineTo(-r * 0.82, r * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    body();
    ctx.strokeStyle = CONFIG.outline.color;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.stroke();
    // Товстий сніг зверху з м'якими горбиками.
    const snow = () => {
      ctx.beginPath();
      ctx.moveTo(-r * 1.02, -r * 0.16);
      ctx.quadraticCurveTo(-r * 0.95, -r * 0.5, -r * 0.55, -r * 0.52);
      ctx.quadraticCurveTo(-r * 0.3, -r * 0.62, -r * 0.05, -r * 0.5);
      ctx.quadraticCurveTo(r * 0.35, -r * 0.7, r * 0.7, -r * 0.52);
      ctx.quadraticCurveTo(r * 1.0, -r * 0.45, r * 0.98, -r * 0.2);
      ctx.quadraticCurveTo(r * 0.8, -r * 0.24, r * 0.66, -r * 0.16);
      ctx.quadraticCurveTo(r * 0.5, -r * 0.27, r * 0.3, -r * 0.2);
      ctx.quadraticCurveTo(r * 0.05, -r * 0.3, -r * 0.2, -r * 0.18);
      ctx.quadraticCurveTo(-r * 0.55, -r * 0.3, -r * 0.75, -r * 0.14);
      ctx.quadraticCurveTo(-r * 0.9, -r * 0.2, -r * 1.02, -r * 0.16);
      ctx.closePath();
    };
    snow();
    const sg = ctx.createLinearGradient(0, -r * 0.65, 0, -r * 0.15);
    sg.addColorStop(0, '#FFFFFF');
    sg.addColorStop(1, '#D9E8F5');
    ctx.fillStyle = sg;
    ctx.fill();
    ctx.lineWidth = lw;
    ctx.stroke();
    // Блискітки на снігу.
    for (let i = 0; i < 3; i++) {
      const tw = Math.sin(t * 3 + i * 2.1 + f.seed);
      if (tw < 0.4) continue;
      const sx = (-0.5 + i * 0.45) * r;
      const sy = -r * (0.45 + 0.05 * i);
      const k = 2.2 * s * tw;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.lineWidth = Math.max(0.8, 0.9 * s);
      ctx.beginPath();
      ctx.moveTo(sx - k, sy);
      ctx.lineTo(sx + k, sy);
      ctx.moveTo(sx, sy - k);
      ctx.lineTo(sx, sy + k);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/** Товстий шар снігу на острівці: пухка шапка з наметами по краях, тінню знизу й блискітками. */
function drawIslandSnow(ctx: CanvasRenderingContext2D, g: Geo, cx: number, top: number, W: number, H: number, s: number, t: number): void {
  void g;
  const T = 9 * s;
  const cap = () => {
    ctx.beginPath();
    ctx.moveTo(cx - W * 0.92, top - H * 0.08);
    ctx.bezierCurveTo(cx - W * 0.86, top - H * 0.5 - T * 0.5, cx - W * 0.5, top - H - T, cx - W * 0.1, top - H - T);
    ctx.bezierCurveTo(cx + W * 0.35, top - H - T * 1.05, cx + W * 0.8, top - H * 0.62 - T, cx + W * 0.92, top - H * 0.08);
    // Нижній край — пухкі «подушки» снігу.
    const n = 8;
    for (let i = n; i > 0; i--) {
      const u0 = i / n;
      const u1 = (i - 1) / n;
      const x0 = cx - W * 0.92 + u0 * W * 1.84;
      const x1 = cx - W * 0.92 + u1 * W * 1.84;
      const yb = (u: number) => top - H * (0.08 + 0.34 * Math.sin(u * Math.PI));
      const dip = (i % 2 ? 5 : 3) * s;
      ctx.quadraticCurveTo((x0 + x1) / 2, Math.max(yb(u0), yb(u1)) + dip, x1, yb(u1));
    }
    ctx.closePath();
  };
  cap();
  const sg = ctx.createLinearGradient(0, top - H - T, 0, top - H * 0.05);
  sg.addColorStop(0, '#FFFFFF');
  sg.addColorStop(0.65, '#F1F7FC');
  sg.addColorStop(1, '#C9DCEE');
  ctx.fillStyle = sg;
  ctx.fill();
  ctx.save();
  cap();
  ctx.clip();
  // Блакитна тінь на правому схилі й світлий відблиск зліва.
  ctx.fillStyle = 'rgba(150, 185, 220, 0.3)';
  ctx.beginPath();
  ctx.ellipse(cx + W * 0.55, top - H * 0.3, W * 0.45, H * 0.6, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.beginPath();
  ctx.ellipse(cx - W * 0.4, top - H * 0.85 - T * 0.4, W * 0.18, T * 0.28, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  cap();
  ctx.lineJoin = 'round';
  outline(ctx, s, 0.9);
  // Блискітки.
  for (let i = 0; i < 5; i++) {
    const tw = Math.sin(t * 2.6 + i * 1.7);
    if (tw < 0.5) continue;
    const sx = cx + (-0.6 + i * 0.3) * W;
    const sy = top - H * (0.35 + 0.4 * Math.sin((0.2 + i * 0.15) * Math.PI)) - T * 0.3;
    const k = 2 * s * tw;
    ctx.strokeStyle = 'rgba(255, 255, 255, 1)';
    ctx.lineWidth = Math.max(0.8, 0.9 * s);
    ctx.beginPath();
    ctx.moveTo(sx - k, sy);
    ctx.lineTo(sx + k, sy);
    ctx.moveTo(sx, sy - k);
    ctx.lineTo(sx, sy + k);
    ctx.stroke();
  }
}

/** Маленький сніговик: три кулі, відерце, морквяний ніс, шарфик і руки-гілочки. */
function drawSnowman(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, t: number): void {
  const lw = Math.max(1, CONFIG.outline.width * s * 0.7);
  const balls: [number, number][] = [[0, 8], [-12.5, 6], [-22, 4.6]];
  // Руки-гілочки.
  ctx.strokeStyle = '#6B4423';
  ctx.lineWidth = Math.max(1, 1.4 * s);
  ctx.lineCap = 'round';
  const wave = Math.sin(t * 2) * 0.15;
  for (const d of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x + d * 4 * s, y - 13 * s);
    ctx.lineTo(x + d * 12 * s, y - (17 + (d > 0 ? wave * 10 : 0)) * s);
    ctx.stroke();
  }
  for (const [dy, r] of balls) {
    ctx.beginPath();
    ctx.arc(x, y + dy * s, r * s, 0, Math.PI * 2);
    const gr = ctx.createRadialGradient(x - r * 0.35 * s, y + (dy - r * 0.35) * s, r * 0.1 * s, x, y + dy * s, r * s);
    gr.addColorStop(0, '#FFFFFF');
    gr.addColorStop(1, '#D3E2F0');
    ctx.fillStyle = gr;
    ctx.fill();
    ctx.strokeStyle = CONFIG.outline.color;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
  // Шарфик.
  ctx.fillStyle = '#E8414E';
  ctx.beginPath();
  ctx.roundRect(x - 5 * s, y - 18.3 * s, 10 * s, 2.6 * s, 1.3 * s);
  ctx.roundRect(x + 1.5 * s, y - 17 * s, 2.6 * s, 6 * s, 1.2 * s);
  ctx.fill();
  ctx.lineWidth = Math.max(0.7, lw * 0.6);
  ctx.stroke();
  // Очі, ґудзики й ніс-морквинка.
  ctx.fillStyle = '#111';
  for (const [dx, dy] of [[-1.6, -23], [1.6, -23], [0, -14], [0, -10.5], [0, -2], [0, 2]] as const) {
    ctx.beginPath();
    ctx.arc(x + dx * s, y + dy * s, 0.75 * s + 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#FF8A2A';
  ctx.beginPath();
  ctx.moveTo(x, y - 21.6 * s);
  ctx.lineTo(x + 5 * s, y - 21 * s);
  ctx.lineTo(x, y - 20.3 * s);
  ctx.closePath();
  ctx.fill();
  // Відерце на голові.
  ctx.fillStyle = '#4C6A8A';
  ctx.beginPath();
  ctx.moveTo(x - 3.6 * s, y - 25.8 * s);
  ctx.lineTo(x - 2.6 * s, y - 30 * s);
  ctx.lineTo(x + 2.6 * s, y - 30 * s);
  ctx.lineTo(x + 3.6 * s, y - 25.8 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = CONFIG.outline.color;
  ctx.lineWidth = Math.max(0.8, lw * 0.8);
  ctx.stroke();
}

let waterGrad: { key: string; fill: CanvasGradient; sand: CanvasGradient } | null = null;

/** Заливка води (для серпанку на істотах, що переходять з далекого плану). */
export function waterFill(): CanvasGradient | null {
  return waterGrad ? waterGrad.fill : null;
}

/** Плавна хвиляста межа: однакова формула для всіх x, без зламів. */
function bandY(g: Geo, base: number, x: number, t: number, i: number): number {
  const s = g.scale;
  return base + Math.sin(x * 0.0045 + t * 0.35 + i * 1.7) * 7 * s + Math.sin(x * 0.011 - t * 0.22 + i) * 3 * s;
}

export function drawWater(ctx: CanvasRenderingContext2D, g: Geo, t: number, far?: () => void): void {
  const layers = C.water;
  const s = g.scale;
  const step = Math.max(8, g.w / 120);
  const x0 = -step;
  const x1 = g.w + step;
  const sandTop = g.h - Math.max(18, g.waterH * 0.06);

  // Основа: м'який градієнт від світлої поверхні до темної глибини.
  const key = `${g.w}x${g.h}x${g.waterTop}`;
  if (!waterGrad || waterGrad.key !== key) {
    const fill = ctx.createLinearGradient(0, g.waterTop, 0, g.h);
    layers.forEach((c, i) => fill.addColorStop(i / (layers.length - 1), c));
    const sand = ctx.createLinearGradient(0, sandTop - 10 * s, 0, g.h);
    sand.addColorStop(0, '#6E8E8A');
    sand.addColorStop(0.3, '#8FA48C');
    sand.addColorStop(1, '#6B7F72');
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

  if (far) {
    // Далекий план (мегалодон і зайві мешканці) — позаду, крізь серпанок води.
    far();
    ctx.save();
    ctx.globalAlpha = CONFIG.FAR.haze;
    ctx.beginPath();
    ctx.moveTo(x0, surfaceY(g, x0, t));
    for (let x = x0 + step; x <= x1; x += step) ctx.lineTo(x, surfaceY(g, x, t));
    ctx.lineTo(x1, g.h);
    ctx.lineTo(x0, g.h);
    ctx.closePath();
    ctx.fillStyle = waterGrad.fill;
    ctx.fill();
    ctx.restore();
  }

  if (festive()) drawFloes(ctx, g, t, true);

  // Промені світла: починаються рівно від поверхні, йдуть вглиб з однаковим легким нахилом,
  // розширюються й згасають. Усе обрізано по воді, тож над поверхню вони не вилазять.
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x0, surfaceY(g, x0, t));
  for (let x = x0 + step; x <= x1; x += step) ctx.lineTo(x, surfaceY(g, x, t));
  ctx.lineTo(x1, g.h);
  ctx.lineTo(x0, g.h);
  ctx.closePath();
  ctx.clip();
  ctx.globalCompositeOperation = 'lighter';
  const rayLen = g.waterH * 0.7;
  const slant = 0.22;
  const rg = ctx.createLinearGradient(0, g.waterTop, 0, g.waterTop + rayLen);
  rg.addColorStop(0, 'rgba(200, 238, 255, 1)');
  rg.addColorStop(0.5, 'rgba(200, 238, 255, 0.35)');
  rg.addColorStop(1, 'rgba(200, 238, 255, 0)');
  ctx.fillStyle = rg;
  for (const r of rays) {
    const a = 0.03 + 0.03 * Math.sin(t * 0.3 + r.p);
    if (a <= 0.008) continue;
    const ex = r.x * g.w + Math.sin(t * 0.1 + r.p) * 14 * s;
    const top = g.waterTop - 6 * s;
    const w0 = r.w * g.w * 0.3;
    const w1 = r.w * g.w;
    const bx = ex + rayLen * slant;
    const by = g.waterTop + rayLen;
    // Два шари: широкий блідий і вужчий яскравіший — краї м'які.
    for (const [kw, ka] of [[1, 0.55], [0.45, 1]] as const) {
      ctx.globalAlpha = a * ka;
      ctx.beginPath();
      ctx.moveTo(ex - w0 * kw, top);
      ctx.lineTo(ex + w0 * kw, top);
      ctx.lineTo(bx + w1 * kw, by);
      ctx.lineTo(bx - w1 * kw, by);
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
  const sandY = (x: number) => sandTop + Math.sin(x * 0.006 + 1.3) * 6 * s + Math.sin(x * 0.017) * 2.5 * s;
  // Деталі на піску: брижі, камінці, мушлі й зірочки.
  ctx.strokeStyle = 'rgba(30, 60, 80, 0.25)';
  ctx.lineWidth = Math.max(1, 1.2 * s);
  ctx.lineCap = 'round';
  for (let i = 0; i < Math.round(g.w / 60); i++) {
    const x = ((i * 0.618) % 1) * g.w;
    const y = sandY(x) + (6 + ((i * 7) % 8)) * s;
    ctx.beginPath();
    ctx.moveTo(x - 9 * s, y);
    ctx.quadraticCurveTo(x, y - 3 * s, x + 9 * s, y);
    ctx.stroke();
  }
  for (const b of bedBits) {
    const x = b.x * g.w;
    const y = sandY(x) + b.dy * s;
    if (b.kind === 0) {
      ctx.beginPath();
      ctx.ellipse(x, y, b.r * s, b.r * 0.62 * s, 0, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = b.alt ? '#6E7F8C' : '#57707E';
      ctx.fill();
      ctx.strokeStyle = 'rgba(17,17,17,0.7)';
      ctx.lineWidth = Math.max(1, 1.4 * s);
      ctx.stroke();
    } else if (b.kind === 1) drawShell(ctx, x, y - 2 * s, b.r * 0.8 * s, s);
    else drawStar(ctx, x, y - 2 * s, b.r * s, s);
  }
  ctx.lineCap = 'round';
  const fest = festive();
  for (const w of weeds) {
    const bx = w.x * g.w;
    const by = sandTop + Math.sin(bx * 0.006 + 1.3) * 6 * s + 4 * s;
    for (let j = 0; j < w.n; j++) {
      const hh = w.h * (1 - j * 0.22) * 70 * s;
      const ox = (j - (w.n - 1) / 2) * 6 * s;
      const sw = Math.sin(t * 0.9 + w.x * 9 + j) * 7 * s;
      const p0x = bx + ox, p1x = bx + ox + sw * 0.4 - 5 * s, p2x = bx + ox + sw * 0.8 + 5 * s, p3x = bx + ox + sw;
      const p1y = by - hh * 0.35, p2y = by - hh * 0.7, p3y = by - hh;
      ctx.beginPath();
      ctx.moveTo(p0x, by);
      ctx.bezierCurveTo(p1x, p1y, p2x, p2y, p3x, p3y);
      ctx.strokeStyle = w.dark ? 'rgba(24, 92, 84, 0.85)' : 'rgba(40, 128, 104, 0.8)';
      ctx.lineWidth = Math.max(2, 3.4 * s);
      ctx.stroke();
      if (fest && j === 0) {
        // Гірлянда обвиває водорість: вогники по черзі вздовж стебла.
        for (let k = 0; k < 5; k++) {
          const u = 0.15 + k * 0.19;
          const m = 1 - u;
          const x = m * m * m * p0x + 3 * m * m * u * p1x + 3 * m * u * u * p2x + u * u * u * p3x + (k % 2 ? 3 : -3) * s;
          const y = m * m * m * by + 3 * m * m * u * p1y + 3 * m * u * u * p2y + u * u * u * p3y;
          bulb(ctx, x, y, 2.4 * s, k + Math.round(w.x * 10), t);
        }
      }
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

  // Похмура погода приглушує воду.
  const dim = wx ? Math.max(0, wx.gloom - 0.3) * 0.28 : 0;
  if (dim > 0.005) {
    ctx.beginPath();
    ctx.moveTo(x0, surfaceY(g, x0, t));
    for (let x = x0 + step; x <= x1; x += step) ctx.lineTo(x, surfaceY(g, x, t));
    ctx.lineTo(x1, g.h);
    ctx.lineTo(x0, g.h);
    ctx.closePath();
    ctx.fillStyle = `rgba(14, 24, 44, ${dim})`;
    ctx.fill();
  }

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

export type PipMood = 'normal' | 'focus' | 'happy' | 'strain' | 'dizzy' | 'scared';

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
  if (!festive()) {
    drawPipBody(ctx, h, scale, t, mood, limbs, false);
    return;
  }
  // На свята: Pip у червоній шапці з білим хутром і помпоном, паросток визирає з маківки шапки.
  drawPipBody(ctx, h, scale, t, mood, limbs, true);
  drawSantaHat(ctx, h, scale, t);
  pipSprout(ctx, h, scale, t, -h * 0.6, -h * 0.76);
}

/** Стебло й листочки Pip від base до top (y у локальних координатах). */
function pipSprout(ctx: CanvasRenderingContext2D, h: number, scale: number, t: number, base: number, top: number): void {
  const w = h;
  const lw = Math.max(1.5, CONFIG.outline.width * scale * 1.15);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, base);
  ctx.lineTo(0, top);
  ctx.strokeStyle = CONFIG.outline.color;
  ctx.lineWidth = w * 0.1 + lw;
  ctx.stroke();
  ctx.strokeStyle = C.pipStem;
  ctx.lineWidth = w * 0.1 - lw * 0.3;
  ctx.stroke();
  const sway = Math.sin(t * 2.2) * 0.07;
  ctx.save();
  ctx.translate(0, top);
  ctx.rotate(sway);
  drawLeaf(ctx, 0, 0, h * 0.4, -1, scale);
  drawLeaf(ctx, 0, 0, h * 0.48, 1, scale);
  ctx.restore();
}

/** Шапка Діда Мороза: м'який червоний ковпак, що звисає набік, пухнасте хутро й помпон. */
function drawSantaHat(ctx: CanvasRenderingContext2D, h: number, scale: number, t: number): void {
  const w = h;
  const swing = Math.sin(t * 1.8) * 0.06;
  // Кінчик ковпака з помпоном звисає праворуч і трохи гойдається.
  const tipX = w * (0.5 + swing * 0.5);
  const tipY = -h * (0.46 - swing);
  const cone = () => {
    ctx.beginPath();
    ctx.moveTo(-w * 0.38, -h * 0.3);
    ctx.bezierCurveTo(-w * 0.36, -h * 0.62, -w * 0.12, -h * 0.74, w * 0.08, -h * 0.72);
    ctx.bezierCurveTo(w * 0.3, -h * 0.7, w * 0.44, -h * 0.62, tipX, tipY);
    ctx.bezierCurveTo(w * 0.4, -h * 0.5, w * 0.36, -h * 0.42, w * 0.38, -h * 0.3);
    ctx.closePath();
  };
  cone();
  const gr = ctx.createLinearGradient(-w * 0.3, -h * 0.72, w * 0.35, -h * 0.3);
  gr.addColorStop(0, '#FF5A5A');
  gr.addColorStop(1, '#C81E2E');
  ctx.fillStyle = gr;
  ctx.fill();
  // Складка й тінь на ковпаку.
  ctx.save();
  cone();
  ctx.clip();
  ctx.fillStyle = 'rgba(110, 0, 20, 0.22)';
  ctx.beginPath();
  ctx.ellipse(w * 0.3, -h * 0.5, w * 0.16, h * 0.2, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.beginPath();
  ctx.ellipse(-w * 0.14, -h * 0.6, w * 0.1, h * 0.05, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  cone();
  ctx.lineJoin = 'round';
  outline(ctx, scale, 1.05);

  // Пухнаста хутряна облямівка: ряд кругляшів, обведений одним контуром.
  const fur = () => {
    ctx.beginPath();
    const n = 7;
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const x = -w * 0.46 + u * w * 0.92;
      const y = -h * 0.29 - Math.sin(u * Math.PI) * h * 0.035;
      const r = h * 0.075;
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
    ctx.roundRect(-w * 0.46, -h * 0.35, w * 0.92, h * 0.12, h * 0.06);
  };
  const lw = Math.max(1.5, CONFIG.outline.width * scale * 1.05);
  fur();
  ctx.strokeStyle = CONFIG.outline.color;
  ctx.lineWidth = lw * 2;
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.save();
  fur();
  ctx.clip();
  ctx.fillStyle = '#DDE7F0';
  ctx.fillRect(-w * 0.6, -h * 0.27, w * 1.2, h * 0.1);
  ctx.restore();

  // Помпон.
  const pr = h * 0.1;
  ctx.beginPath();
  ctx.arc(tipX, tipY + pr * 0.4, pr, 0, Math.PI * 2);
  const pg = ctx.createRadialGradient(tipX - pr * 0.4, tipY, pr * 0.1, tipX, tipY + pr * 0.4, pr);
  pg.addColorStop(0, '#FFFFFF');
  pg.addColorStop(1, '#DDE7F0');
  ctx.fillStyle = pg;
  ctx.fill();
  outline(ctx, scale, 1);
}

function drawPipBody(
  ctx: CanvasRenderingContext2D,
  h: number,
  scale: number,
  t: number,
  mood: PipMood,
  limbs: { arm: number; armR?: number; leg: number } | undefined,
  noSprout: boolean,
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

  // Коротке стебло: чорний контур, усередині зелене (у шапці його малюємо окремо — поверх неї).
  const stemTop = -h * 0.57;
  if (!noSprout) {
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
  }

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
  } else if (mood === 'scared') {
    // Наляканий: широко розплющені білі очі з крихітними зіницями, що тремтять, і краплі поту.
    const jit = Math.sin(t * 47) * w * 0.008;
    for (const dx of [-0.17, 0.17]) {
      const ex = w * dx;
      const ey = -h * 0.05;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.ellipse(ex, ey, w * 0.12, h * 0.135, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#111';
      ctx.lineWidth = Math.max(1.4, w * 0.035);
      ctx.stroke();
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.arc(ex + jit, ey + h * 0.01, w * 0.03, 0, Math.PI * 2);
      ctx.fill();
    }
    // Брови вгору.
    ctx.lineWidth = Math.max(1.4, w * 0.035);
    ctx.lineCap = 'round';
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(w * 0.1 * sgn, -h * 0.25);
      ctx.lineTo(w * 0.27 * sgn, -h * 0.3);
      ctx.stroke();
    }
    for (const [sx0, ph] of [[0.44, 0], [-0.46, 0.5]] as const) {
      const dy = (t * 2 + ph) % 1;
      ctx.globalAlpha = 1 - dy;
      ctx.fillStyle = '#BFE9FF';
      const sx = w * sx0;
      const sy = -h * 0.3 + dy * h * 0.3;
      ctx.beginPath();
      ctx.moveTo(sx, sy - h * 0.07);
      ctx.quadraticCurveTo(sx + w * 0.06, sy + h * 0.01, sx, sy + h * 0.03);
      ctx.quadraticCurveTo(sx - w * 0.06, sy + h * 0.01, sx, sy - h * 0.07);
      ctx.fill();
      ctx.lineWidth = Math.max(1, w * 0.02);
      ctx.stroke();
      ctx.globalAlpha = 1;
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
    if (mood === 'scared') {
      // Рот широко роззявлений від жаху.
      ctx.ellipse(0, h * 0.19, w * 0.075, h * 0.085, 0, 0, Math.PI * 2);
      return;
    }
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
  /** Горщик підкинуто вгору (px, від'ємне — вище) і він крутиться (рад). */
  lift: number;
  spin: number;
}

export const calmBoat: BoatState = { mood: 'normal', rodLift: 0, rodBend: 0, lean: 0, tilt: 0, shiftX: 0, pipOut: false, lift: 0, spin: 0 };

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
  const y = surfaceY(g, x, t) - (bot - (bot - top) * CONFIG.BOAT_DRAFT) + st.lift;
  // Круглий вазон гойдається трохи сильніше за човен.
  const tilt = Math.sin(t * 0.9) * 0.05 + Math.sin(t * 1.7) * 0.015 + st.tilt + st.spin;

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
