// Мегалодон: транзакція від $100k. Видно лише спину й плавники над самим дном.
// Пропливає через екран (~7 с), за 5 с повертається у зворотному напрямі й зникає.
import { CONFIG, KINDS } from './config';
import { drawCreature } from './fish';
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
    // Велетенська акула на далекому плані: повільно пропливає через увесь океан позаду всіх.
    const len = Math.max(M.length * Math.max(g.scale, 0.6), g.w * M.widthK);
    const from = dir === 1 ? -len * 0.7 : g.w + len * 0.7;
    const to = dir === 1 ? g.w + len * 0.7 : -len * 0.7;
    const x = from + (to - from) * u;
    const y = g.waterTop + g.waterH * (M.depth + Math.sin(time * 0.25) * 0.03);
    const spec = KINDS.find((k) => k.kind === 'shark')!;
    const look = { ...spec, color: M.back, accent: M.belly, back: M.back, belly: M.belly };
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir, 1);
    ctx.rotate(Math.sin(time * 0.6) * 0.03);
    drawCreature(ctx, look, len, Math.max(g.scale, 0.6) * 2.2, { beat: time * 2.2, effort: 0.6, t: time, mouth: 0.15 + 0.1 * Math.sin(time * 0.7), blink: false });
    ctx.restore();
  }
}
