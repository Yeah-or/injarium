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

const stars = Array.from({ length: 40 }, () => ({ x: Math.random(), y: Math.random() * 0.85, r: 0.6 + Math.random() * 1.1, p: Math.random() * 6 }));

export function drawSky(ctx: CanvasRenderingContext2D, g: Geo, t: number): void {
  ctx.fillStyle = C.sky;
  ctx.fillRect(0, 0, g.w, g.waterTop + 12);
  ctx.fillStyle = C.star;
  for (const s of stars) {
    ctx.globalAlpha = 0.45 + 0.45 * Math.sin(t * 1.3 + s.p);
    ctx.beginPath();
    ctx.arc(s.x * g.w, s.y * g.waterTop, s.r * Math.max(0.8, g.scale), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawLand(ctx: CanvasRenderingContext2D, g: Geo, t: number): void {
  const top = g.waterTop;
  const x0 = g.w * 0.8;
  const hillH = Math.min(top * 0.75, 90 * g.scale + 20);
  ctx.beginPath();
  ctx.moveTo(x0 - 20 * g.scale, top + 10);
  ctx.bezierCurveTo(x0 + g.w * 0.03, top - hillH, x0 + g.w * 0.12, top - hillH * 1.05, g.w + 10, top - hillH * 0.7);
  ctx.lineTo(g.w + 10, top + 10);
  ctx.closePath();
  ctx.fillStyle = C.land;
  ctx.fill();
  outline(ctx, g.scale, 1.2);

  // Паростки на пагорбі: родичі Pip.
  const spots = [0.86, 0.92, 0.97];
  spots.forEach((fx, i) => {
    const x = g.w * fx;
    const y = top - hillH * (0.62 + 0.18 * Math.sin(i * 2.1)) + 4 * g.scale;
    const sway = Math.sin(t * 1.6 + i) * 0.12;
    drawSprout(ctx, x, y, (12 + i * 3) * g.scale, sway, g.scale);
  });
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
  ctx.bezierCurveTo(w * 0.3, -h / 2, w * 0.5, -h * 0.22, w * 0.52, h * 0.16);
  ctx.bezierCurveTo(w * 0.54, h * 0.44, w * 0.34, h / 2, 0, h / 2);
  ctx.bezierCurveTo(-w * 0.34, h / 2, -w * 0.54, h * 0.44, -w * 0.52, h * 0.16);
  ctx.bezierCurveTo(-w * 0.5, -h * 0.22, -w * 0.3, -h / 2, 0, -h / 2);
  ctx.closePath();
}

export type PipMood = 'normal' | 'focus' | 'happy';

/** Малює Pip у локальних координатах: центр тіла в (0,0), висота тіла h. */
export function drawPip(ctx: CanvasRenderingContext2D, h: number, scale: number, t: number, mood: PipMood = 'normal'): void {
  const w = h * 1.0;
  const lw = Math.max(1.5, CONFIG.outline.width * scale * 1.15);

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
  ctx.ellipse(0, h * 0.5, w * 0.62, h * 0.3, 0, 0, Math.PI * 2);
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

  // Радісний Pip жмуриться дужками ^^.
  if (mood === 'happy') {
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
  const mouth = () => {
    ctx.beginPath();
    if (mood === 'focus') {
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

/** Що риболовля передає човну: настрій Pip і наскільки піднята вудка. */
export interface BoatState {
  mood: PipMood;
  /** 0 — вудка в спокої, 1 — піднята (підсікання). */
  rodLift: number;
  /** Скільки золотих рибок уже в човні (видно кілька хвостиків). */
  catches: number;
}

/** Що повертає drawBoat: кінчик вудки й місце в човні, куди падає рибка. */
export interface BoatPoints {
  tip: Point;
  hold: Point;
}

/** Малює човен із Pip і вудкою. Повертає кінчик вудки й місце в човні (у координатах екрана). */
export function drawBoat(ctx: CanvasRenderingContext2D, g: Geo, t: number, st: BoatState = { mood: 'normal', rodLift: 0, catches: 0 }): BoatPoints {
  // Pip — головний герой, тому на малих екранах він зменшується повільніше за риб.
  const s = Math.max(g.scale, 0.7) * CONFIG.BOAT_SCALE;
  const x = g.w * CONFIG.BOAT_X_RATIO;
  const hullW = 140 * s;
  const hullH = 34 * s;
  const pipH = 64 * s;
  // Човен осідає у воду: CONFIG.BOAT_DRAFT — частка висоти борту під водою.
  const top = -hullH * 0.75;
  const bot = hullH * 0.35;
  const y = surfaceY(g, x, t) - (bot - (bot - top) * CONFIG.BOAT_DRAFT);
  const tilt = Math.sin(t * 0.9) * 0.035;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);

  const boatImg = sprite('boat.png');

  // Внутрішня частина човна, видна над бортом позаду Pip.
  if (!boatImg) {
    ctx.beginPath();
    ctx.ellipse(0, top, hullW * 0.47, hullH * 0.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = C.boatInside;
    ctx.fill();
    outline(ctx, s, 1);
  }

  // Pip: обличчя над бортом, низ тіла захований у човні.
  const pipX = -hullW * 0.08;
  const hop = st.mood === 'happy' ? Math.abs(Math.sin(t * 9)) * pipH * 0.12 : 0;
  const pipY = top - pipH * 0.3 - hop;
  const pipImg = sprite('pip.png');
  ctx.save();
  ctx.translate(pipX, pipY);
  if (pipImg) drawSprite(ctx, pipImg, pipH * 1.1);
  else drawPip(ctx, pipH, s, t, st.mood);
  ctx.restore();

  // Корпус човна.
  if (boatImg) {
    ctx.save();
    ctx.translate(0, (top + bot) / 2);
    drawSprite(ctx, boatImg, hullW * 1.05);
    ctx.restore();
  } else {
    const hull = () => {
      ctx.beginPath();
      ctx.moveTo(-hullW * 0.52, top - hullH * 0.08);
      ctx.lineTo(hullW * 0.52, top - hullH * 0.08);
      ctx.bezierCurveTo(hullW * 0.48, bot * 0.6, hullW * 0.36, bot, hullW * 0.22, bot);
      ctx.lineTo(-hullW * 0.22, bot);
      ctx.bezierCurveTo(-hullW * 0.36, bot, -hullW * 0.48, bot * 0.6, -hullW * 0.52, top - hullH * 0.08);
      ctx.closePath();
    };
    hull();
    ctx.fillStyle = C.boat;
    ctx.fill();
    ctx.save();
    hull();
    ctx.clip();
    // Темніше днище.
    ctx.fillStyle = C.boatDark;
    ctx.beginPath();
    ctx.ellipse(0, bot + hullH * 0.05, hullW * 0.5, hullH * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    // Дошки.
    ctx.strokeStyle = C.boatDark;
    ctx.lineWidth = Math.max(1, 2 * s);
    for (const py of [-0.32, 0.02]) {
      ctx.beginPath();
      ctx.moveTo(-hullW * 0.6, hullH * py);
      ctx.quadraticCurveTo(0, hullH * (py + 0.08), hullW * 0.6, hullH * py);
      ctx.stroke();
    }
    // Світлий планшир зверху.
    ctx.fillStyle = C.boatRim;
    ctx.fillRect(-hullW * 0.6, top - hullH * 0.1, hullW * 1.2, hullH * 0.22);
    ctx.beginPath();
    ctx.moveTo(-hullW * 0.6, top + hullH * 0.12);
    ctx.lineTo(hullW * 0.6, top + hullH * 0.12);
    ctx.strokeStyle = CONFIG.outline.color;
    ctx.lineWidth = Math.max(1, 1.6 * s);
    ctx.stroke();
    ctx.restore();
    hull();
    outline(ctx, s, 1.2);
  }

  // Улов: золоті хвостики стирчать із човна над бортом (до трьох).
  for (let i = 0; i < Math.min(3, st.catches); i++) {
    const fx = hullW * (0.2 + i * 0.1);
    const fy = top - hullH * 0.02;
    const L = pipH * 0.3;
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(-0.35 + i * 0.3 + Math.sin(t * 3 + i * 1.7) * 0.1);
    ctx.beginPath();
    ctx.moveTo(-L * 0.12, 0);
    ctx.lineTo(-L * 0.08, -L * 0.55);
    ctx.lineTo(-L * 0.42, -L);
    ctx.quadraticCurveTo(0, -L * 0.8, L * 0.42, -L);
    ctx.lineTo(L * 0.08, -L * 0.55);
    ctx.lineTo(L * 0.12, 0);
    ctx.closePath();
    ctx.fillStyle = CONFIG.GOLDEN.color;
    ctx.fill();
    outline(ctx, s, 0.8);
    ctx.restore();
  }

  // Вудка й лапка Pip поверх борту: Pip тримається за край човна.
  const handX = pipX + pipH * 0.42;
  const handY = top - pipH * 0.02;
  const lift = Math.max(0, Math.min(1, st.rodLift));
  const tipX = hullW * (0.62 - 0.16 * lift);
  const tipY = top - pipH * (1.1 + 0.32 * lift);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(handX - pipH * 0.08, handY + pipH * 0.05);
  ctx.quadraticCurveTo(tipX * 0.7, tipY * 0.55, tipX, tipY);
  ctx.strokeStyle = CONFIG.outline.color;
  ctx.lineWidth = Math.max(3, 6 * s);
  ctx.stroke();
  ctx.strokeStyle = C.rod;
  ctx.lineWidth = Math.max(1.5, 3.2 * s);
  ctx.stroke();
  // Лапка Pip на вудці.
  ctx.beginPath();
  ctx.ellipse(handX, handY, pipH * 0.1, pipH * 0.08, -0.4, 0, Math.PI * 2);
  ctx.fillStyle = C.pip;
  ctx.fill();
  outline(ctx, s, 0.95);

  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);
  const tip = { x: x + tipX * cos - tipY * sin, y: y + tipX * sin + tipY * cos };
  const hx = hullW * 0.25;
  const hy = top;
  const hold = { x: x + hx * cos - hy * sin, y: y + hx * sin + hy * cos };
  ctx.restore();

  // Вода перед човном: підводна частина видна крізь напівпрозору воду.
  const x0 = x - hullW * 0.62;
  const x1 = x + hullW * 0.62;
  const step = 4;
  ctx.beginPath();
  ctx.moveTo(x0, surfaceY(g, x0, t));
  for (let xx = x0 + step; xx <= x1; xx += step) ctx.lineTo(xx, surfaceY(g, xx, t));
  ctx.lineTo(x1, surfaceY(g, x1, t));
  ctx.lineTo(x1, y + bot + hullH * 0.5);
  ctx.lineTo(x0, y + bot + hullH * 0.5);
  ctx.closePath();
  ctx.fillStyle = C.waterFront;
  ctx.fill();
  // Лінія поверхні поверх човна.
  ctx.beginPath();
  ctx.moveTo(x0, surfaceY(g, x0, t));
  for (let xx = x0 + step; xx <= x1; xx += step) ctx.lineTo(xx, surfaceY(g, xx, t));
  ctx.strokeStyle = C.surface;
  ctx.lineWidth = Math.max(2, 3 * g.scale);
  ctx.stroke();
  // Піна біля бортів.
  ctx.strokeStyle = C.foam;
  ctx.lineWidth = Math.max(1.5, 2.2 * s);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const fx = x + side * hullW * (0.5 + i * 0.09 + 0.02 * Math.sin(t * 2 + i));
      const fy = surfaceY(g, fx, t);
      const r = (6 - i * 2) * s;
      ctx.beginPath();
      ctx.arc(fx, fy + r * 0.2, r, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    }
  }

  return { tip, hold };
}

/** Волосінь від кінчика вудки до гачка, поплавок на поверхні й сам гачок. */
export function drawLineAndHook(ctx: CanvasRenderingContext2D, g: Geo, tip: Point, hook: Point, t: number, dip = 0): void {
  const s = g.scale;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.quadraticCurveTo((tip.x + hook.x) / 2 + 6 * s, (tip.y + hook.y) / 2, hook.x, hook.y);
  ctx.strokeStyle = C.line;
  ctx.lineWidth = Math.max(1, 1.3 * s);
  ctx.stroke();

  // Поплавок там, де волосінь перетинає поверхню.
  const k = (surfaceY(g, hook.x, t) - tip.y) / Math.max(1, hook.y - tip.y);
  if (k > 0 && k < 1) {
    const bx = tip.x + (hook.x - tip.x) * k + 3 * s;
    const by = surfaceY(g, bx, t) + dip * 5 * s;
    ctx.beginPath();
    ctx.ellipse(bx, by - 2 * s, 5 * s, 6.5 * s, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#F0F0F0';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(bx, by - 2 * s, 5 * s, 6.5 * s, 0, Math.PI, Math.PI * 2);
    ctx.fillStyle = '#E24B4A';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(bx, by - 2 * s, 5 * s, 6.5 * s, 0, 0, Math.PI * 2);
    outline(ctx, s, 0.7);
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
