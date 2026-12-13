// Мегалодон: транзакція від $100k. Видно лише спину й плавники над самим дном.
// Пропливає через екран (~7 с), за 5 с повертається у зворотному напрямі й зникає.
import { CONFIG } from './config';
import type { Geo } from './scene';
import type { Tx } from './types';

const M = CONFIG.MEGALODON;

interface Pass {
  tx: Tx;
  /** Час від початку події: прохід туди, пауза, прохід назад. */
  t: number;
  dir: 1 | -1;
}

export class Megalodon {
  private cur: Pass | null = null;
  private lastAt = -Infinity;
  private clock = 0;
  /** Коли мегалодон з'являється (для банера). */
  onAppear: (tx: Tx) => void = () => {};

  get active(): boolean {
    return this.cur !== null;
  }

  /** Спроба випустити мегалодона: одночасно лише один і не частіше, ніж раз на minGapSec. */
  trigger(tx: Tx): boolean {
    if (this.cur || this.clock - this.lastAt < M.minGapSec) return false;
    this.cur = { tx, t: 0, dir: Math.random() < 0.5 ? 1 : -1 };
    this.lastAt = this.clock;
    this.onAppear(tx);
    return true;
  }

  update(dt: number): void {
    this.clock += dt;
    if (!this.cur) return;
    this.cur.t += dt;
    if (this.cur.t > M.passSec * 2 + M.pauseSec) this.cur = null;
  }

  draw(ctx: CanvasRenderingContext2D, g: Geo, time: number): void {
    const p = this.cur;
    if (!p) return;
    let u: number;
    let dir: 1 | -1;
    if (p.t < M.passSec) {
      u = p.t / M.passSec;
      dir = p.dir;
    } else if (p.t < M.passSec + M.pauseSec) return;
    else {
      u = (p.t - M.passSec - M.pauseSec) / M.passSec;
      dir = p.dir === 1 ? -1 : 1;
    }
    const s = Math.max(g.scale, 0.6);
    const len = Math.max(M.length * s, g.w * 0.45);
    // Від краю до краю з запасом, щоб заходив і виходив повністю.
    const from = dir === 1 ? -len * 0.6 : g.w + len * 0.6;
    const to = dir === 1 ? g.w + len * 0.6 : -len * 0.6;
    const x = from + (to - from) * u;
    // Над дном видно лише верх спини; трохи «дихає» по висоті.
    const rise = M.rise * s * (0.92 + Math.sin(time * 1.3) * 0.08);
    drawBack(ctx, x, g.h, len, rise, dir, time, s);
  }
}

/** Спина з плавниками: центр голови-хвоста по x, низ екрана yb, висота видимої частини rise. */
function drawBack(ctx: CanvasRenderingContext2D, x: number, yb: number, len: number, rise: number, dir: 1 | -1, t: number, s: number): void {
  const C = CONFIG.colors;
  const lw = Math.max(1.5, CONFIG.outline.width * s * 1.2);
  ctx.save();
  ctx.translate(x, yb);
  ctx.scale(dir, 1);
  const half = len / 2;
  const wave = Math.sin(t * 2.2) * 0.06;

  // Тінь-каламуть під спиною.
  const shade = ctx.createRadialGradient(0, 0, rise * 0.4, 0, 0, half * 1.1);
  shade.addColorStop(0, 'rgba(5,20,45,0.45)');
  shade.addColorStop(1, 'rgba(5,20,45,0)');
  ctx.fillStyle = shade;
  ctx.fillRect(-half * 1.2, -rise * 3, half * 2.4, rise * 3);

  // Хвіст (верхня лопать) позаду, махає.
  ctx.save();
  ctx.translate(-half * 0.92, -rise * 0.1);
  ctx.rotate(-0.35 + wave * 3);
  const tail = () => {
    ctx.beginPath();
    ctx.moveTo(0, rise * 0.3);
    ctx.quadraticCurveTo(-rise * 0.5, -rise * 0.6, -rise * 1.25, -rise * 1.55);
    ctx.quadraticCurveTo(-rise * 0.35, -rise * 0.75, rise * 0.35, -rise * 0.05);
    ctx.closePath();
  };
  tail();
  ctx.fillStyle = M.back;
  ctx.fill();
  ctx.strokeStyle = CONFIG.outline.color;
  ctx.lineWidth = lw;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();

  // Спина — верх великого еліпса, решта тіла під дном.
  const back = () => {
    ctx.beginPath();
    ctx.moveTo(-half, rise * 0.2);
    ctx.bezierCurveTo(-half * 0.6, -rise * 0.85, -half * 0.05, -rise * 1.05, half * 0.45, -rise * 0.8);
    ctx.bezierCurveTo(half * 0.8, -rise * 0.6, half * 0.98, -rise * 0.15, half, rise * 0.4);
    ctx.lineTo(-half, rise * 0.4);
    ctx.closePath();
  };

  // Спинний плавник — великий, трохи хилиться назад.
  const fin = (fx: number, h: number, w: number) => {
    ctx.beginPath();
    ctx.moveTo(fx + w * 0.55, -rise * 0.9);
    ctx.quadraticCurveTo(fx + w * 0.25, -rise * 0.95 - h * 0.6, fx - w * 0.35, -rise * 0.95 - h);
    ctx.quadraticCurveTo(fx - w * 0.2, -rise * 0.95 - h * 0.45, fx - w * 0.6, -rise * 0.85);
    ctx.closePath();
  };
  const bigFin = () => fin(half * 0.05, rise * 1.55, rise * 1.3);
  const smallFin = () => fin(-half * 0.55, rise * 0.45, rise * 0.5);
  for (const f of [bigFin, smallFin]) {
    f();
    ctx.fillStyle = M.back;
    ctx.fill();
    ctx.save();
    f();
    ctx.clip();
    // Світліший край плавника.
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(-half, -rise * 4, half * 2, rise * 3.15);
    ctx.restore();
    f();
    ctx.strokeStyle = CONFIG.outline.color;
    ctx.lineWidth = lw;
    ctx.stroke();
  }

  back();
  const gr = ctx.createLinearGradient(0, -rise, 0, rise * 0.4);
  gr.addColorStop(0, M.back);
  gr.addColorStop(0.7, M.back);
  gr.addColorStop(1, C.water[C.water.length - 1]);
  ctx.fillStyle = gr;
  ctx.fill();
  // Шрами й плями на спині.
  ctx.save();
  back();
  ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = Math.max(1, 2 * s);
  ctx.lineCap = 'round';
  for (const [a, b] of [[-0.3, 0.12], [0.25, 0.1], [0.32, 0.08]] as const) {
    ctx.beginPath();
    ctx.moveTo(half * a, -rise * 0.72);
    ctx.lineTo(half * (a + b), -rise * 0.5);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  for (const a of [-0.7, -0.45, -0.15, 0.6]) {
    ctx.beginPath();
    ctx.ellipse(half * a, -rise * 0.45, rise * 0.12, rise * 0.07, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Світлий відблиск уздовж хребта.
  ctx.save();
  back();
  ctx.clip();
  ctx.beginPath();
  ctx.moveTo(-half * 0.9, -rise * 0.15 + rise * 0.12);
  ctx.bezierCurveTo(-half * 0.6, -rise * 0.73, -half * 0.05, -rise * 0.93, half * 0.45, -rise * 0.68);
  ctx.strokeStyle = 'rgba(220,235,250,0.35)';
  ctx.lineWidth = rise * 0.12;
  ctx.stroke();
  ctx.restore();
  // Контур лише по верху спини (низ ховається за краєм екрана).
  ctx.beginPath();
  ctx.moveTo(-half, rise * 0.2);
  ctx.bezierCurveTo(-half * 0.6, -rise * 0.85, -half * 0.05, -rise * 1.05, half * 0.45, -rise * 0.8);
  ctx.bezierCurveTo(half * 0.8, -rise * 0.6, half * 0.98, -rise * 0.15, half, rise * 0.4);
  ctx.strokeStyle = CONFIG.outline.color;
  ctx.lineWidth = lw;
  ctx.stroke();
  ctx.restore();
}
