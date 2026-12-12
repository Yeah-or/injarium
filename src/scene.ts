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
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + dir * len * 0.35, y - len * 0.75, x + dir * len, y - len * 0.45);
  ctx.quadraticCurveTo(x + dir * len * 0.55, y + len * 0.05, x, y);
  ctx.closePath();
  ctx.fillStyle = C.pipLeaf;
  ctx.fill();
  outline(ctx, scale, 0.8);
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

/** Малює Pip у локальних координатах: центр тіла в (0,0), висота тіла h. */
export function drawPip(ctx: CanvasRenderingContext2D, h: number, scale: number, t: number): void {
  const w = h * 0.86;
  // Стебло й листочки.
  ctx.beginPath();
  ctx.moveTo(0, -h * 0.48);
  ctx.lineTo(0, -h * 0.64);
  outline(ctx, scale, 1.2);
  const sway = Math.sin(t * 2.2) * 0.08;
  ctx.save();
  ctx.translate(0, -h * 0.64);
  ctx.rotate(sway);
  drawLeaf(ctx, 0, 0, h * 0.42, -1, scale);
  drawLeaf(ctx, 0, 0, h * 0.5, 1, scale);
  ctx.restore();

  // Тіло-яйце.
  ctx.beginPath();
  ctx.moveTo(0, -h / 2);
  ctx.bezierCurveTo(w * 0.62, -h / 2, w * 0.56, h / 2, 0, h / 2);
  ctx.bezierCurveTo(-w * 0.56, h / 2, -w * 0.62, -h / 2, 0, -h / 2);
  ctx.closePath();
  ctx.fillStyle = C.pip;
  ctx.fill();
  outline(ctx, scale, 1.2);

  // Відблиск.
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.ellipse(w * 0.18, -h * 0.28, w * 0.09, h * 0.06, -0.6, 0, Math.PI * 2);
  ctx.fill();

  // Очі (кліпають раз на кілька секунд).
  const blink = t % 4 < 0.12;
  for (const dx of [-0.17, 0.17]) {
    const ex = w * dx;
    const ey = -h * 0.04;
    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.ellipse(ex, ey, w * 0.1, blink ? h * 0.012 : h * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
    if (!blink) {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(ex + w * 0.025, ey - h * 0.035, w * 0.035, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex - w * 0.02, ey + h * 0.035, w * 0.018, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Рум'янець і рот.
  ctx.fillStyle = C.blush;
  for (const dx of [-0.32, 0.32]) {
    ctx.beginPath();
    ctx.ellipse(w * dx, h * 0.12, w * 0.09, h * 0.045, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(-w * 0.07, h * 0.12);
  ctx.quadraticCurveTo(0, h * 0.24, w * 0.07, h * 0.12);
  ctx.closePath();
  ctx.fillStyle = C.mouth;
  ctx.fill();
  outline(ctx, scale, 0.6);
}

/** Малює човен із Pip і вудкою. Повертає кінчик вудки (у координатах екрана). */
export function drawBoat(ctx: CanvasRenderingContext2D, g: Geo, t: number): Point {
  // Pip — головний герой, тому на малих екранах він зменшується повільніше за риб.
  const s = Math.max(g.scale, 0.7) * CONFIG.BOAT_SCALE;
  const x = g.w * CONFIG.BOAT_X_RATIO;
  const y = surfaceY(g, x, t) + 2 * s;
  const tilt = Math.sin(t * 0.9) * 0.035;
  const hullW = 140 * s;
  const hullH = 30 * s;
  const pipH = 64 * s;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);

  // Pip сидить у човні; нижню частину ховає борт.
  // Обличчя Pip над бортом, низ тіла захований у човні.
  const pipY = -hullH * 0.75 - pipH * 0.3;
  const pipImg = sprite('pip.png');
  ctx.save();
  ctx.translate(-hullW * 0.08, pipY);
  if (pipImg) drawSprite(ctx, pipImg, pipH * 1.1);
  else drawPip(ctx, pipH, s, t);
  ctx.restore();

  // Вудка: від руки Pip угору й праворуч.
  const handX = -hullW * 0.08 + pipH * 0.34;
  const handY = pipY + pipH * 0.3;
  const tipX = hullW * 0.62;
  const tipY = -hullH * 0.6 - pipH * 1.1;
  ctx.beginPath();
  ctx.moveTo(handX, handY);
  ctx.quadraticCurveTo(tipX * 0.7, tipY * 0.55, tipX, tipY);
  ctx.strokeStyle = C.rod;
  ctx.lineWidth = Math.max(2, 4 * s);
  ctx.lineCap = 'round';
  ctx.stroke();
  // Ручка Pip на вудці.
  ctx.beginPath();
  ctx.ellipse(handX, handY, pipH * 0.09, pipH * 0.07, 0, 0, Math.PI * 2);
  ctx.fillStyle = C.pip;
  ctx.fill();
  outline(ctx, s, 0.9);

  // Корпус човна.
  const boatImg = sprite('boat.png');
  if (boatImg) {
    ctx.save();
    ctx.translate(0, -hullH * 0.3);
    drawSprite(ctx, boatImg, hullW * 1.05);
    ctx.restore();
  } else {
    ctx.beginPath();
    ctx.moveTo(-hullW / 2, -hullH * 0.75);
    ctx.lineTo(hullW / 2, -hullH * 0.75);
    ctx.quadraticCurveTo(hullW * 0.46, hullH * 0.35, hullW * 0.3, hullH * 0.35);
    ctx.lineTo(-hullW * 0.3, hullH * 0.35);
    ctx.quadraticCurveTo(-hullW * 0.46, hullH * 0.35, -hullW / 2, -hullH * 0.75);
    ctx.closePath();
    ctx.fillStyle = C.boat;
    ctx.fill();
    outline(ctx, s, 1.2);
    ctx.beginPath();
    ctx.moveTo(-hullW * 0.42, -hullH * 0.2);
    ctx.lineTo(hullW * 0.42, -hullH * 0.2);
    ctx.strokeStyle = C.boatDark;
    ctx.lineWidth = Math.max(1.5, 2.5 * s);
    ctx.stroke();
  }

  // Кінчик вудки в координатах екрана.
  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);
  const tip = { x: x + tipX * cos - tipY * sin, y: y + tipX * sin + tipY * cos };
  ctx.restore();
  return tip;
}

/** Волосінь від кінчика вудки до гачка, поплавок на поверхні й сам гачок. */
export function drawLineAndHook(ctx: CanvasRenderingContext2D, g: Geo, tip: Point, hook: Point, t: number): void {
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
    const by = surfaceY(g, bx, t);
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
