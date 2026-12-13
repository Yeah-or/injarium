// Риболовля Pip: гачок опускається до золотої рибки, Pip підсікає й витягує її в човен.
// Якщо золотих рибок кілька, вони чекають біля гачка й Pip ловить їх по черзі.
import { CONFIG } from './config';
import type { Fish } from './fish';
import type { Geo, Point } from './scene';

export type Mood = 'normal' | 'focus' | 'happy';
type Phase = 'idle' | 'lower' | 'bite' | 'strike' | 'reel' | 'land' | 'celebrate';

const ease = (u: number) => (u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2);
const clamp01 = (u: number) => Math.max(0, Math.min(1, u));

export class Fisher {
  private queue: Fish[] = [];
  private current: Fish | null = null;
  private phase: Phase = 'idle';
  private pt = 0;
  private hookReady = false;
  private from: Point = { x: 0, y: 0 };
  /** Де зараз гачок. */
  hook: Point = { x: 0, y: 0 };
  /** Наскільки піднята вудка, 0..1. */
  rodLift = 0;
  mood: Mood = 'normal';
  /** Поплавок смикається, коли клює. */
  bobberDip = 0;
  /** Викликається, коли рибка опинилась у човні. */
  onCatch?: (f: Fish) => void;

  add(f: Fish): void {
    this.queue.push(f);
  }

  /** Скільки золотих рибок чекають або ловляться зараз. */
  get busy(): number {
    return this.queue.length + (this.current ? 1 : 0);
  }

  /**
   * tip — кінчик вудки з попереднього кадру, boat — куди падає рибка в човні.
   */
  update(dt: number, g: Geo, tip: Point, boat: Point, t: number): void {
    const G = CONFIG.GOLDEN;
    const s = g.scale;
    const rest: Point = {
      x: tip.x + Math.sin(t * 0.8) * 6 * s,
      y: g.waterTop + g.waterH * CONFIG.HOOK_REST_DEPTH + Math.sin(t * 1.3) * 4 * s,
    };
    if (!this.hookReady) {
      this.hook = { ...rest };
      this.hookReady = true;
    }
    this.pt += dt;

    // Черга: рибки чекають біля гачка, по черзі ліворуч і праворуч.
    this.queue = this.queue.filter((f) => !f.dead && !f.caught);
    this.queue.forEach((f, i) => {
      const side = i % 2 === 0 ? 1 : -1;
      const ring = Math.floor(i / 2);
      f.goldTarget = { x: rest.x + side * (60 + ring * 40) * s, y: rest.y + (45 + ring * 22) * s };
    });

    const f = this.current;
    const hang = (fish: Fish) => {
      fish.x = this.hook.x;
      fish.y = this.hook.y + fish.displaySize(g) * 0.42;
    };

    switch (this.phase) {
      case 'idle': {
        this.follow(rest, dt, 4);
        this.rodLift = Math.max(0, this.rodLift - dt * 2);
        this.bobberDip = 0;
        if (this.mood !== 'normal' && this.pt > 0.2) this.mood = 'normal';
        const next = this.queue.shift();
        if (next) {
          this.current = next;
          this.go('lower');
          this.mood = 'focus';
        }
        break;
      }
      case 'lower': {
        if (!f) return this.go('idle');
        // Гачок іде назустріч рибці, рибка пливе до гачка.
        const mouthY = f.y - f.displaySize(g) * 0.42;
        const dx = f.x - this.hook.x;
        const dy = mouthY - this.hook.y;
        const d = Math.hypot(dx, dy);
        const step = 170 * s * dt;
        if (d > step) {
          this.hook.x += (dx / d) * step;
          this.hook.y += (dy / d) * step;
        }
        // Гачок не виходить вище за поверхню.
        this.hook.y = Math.max(g.waterTop + 10 * s, this.hook.y);
        f.goldTarget = { x: this.hook.x, y: this.hook.y + f.displaySize(g) * 0.42 };
        if (d < 14 * s || this.pt > G.lowerMaxSec * 3) {
          f.hooked = true;
          hang(f);
          this.go('bite');
        }
        break;
      }
      case 'bite': {
        if (!f) return this.go('idle');
        this.bobberDip = Math.sin(this.pt * 28) * 0.8;
        this.hook.y += Math.sin(this.pt * 30) * 0.6 * s;
        hang(f);
        if (this.pt > G.biteSec) {
          this.from = { ...this.hook };
          this.go('strike');
        }
        break;
      }
      case 'strike': {
        if (!f) return this.go('idle');
        // Підсікання: різкий ривок вудки вгору.
        const u = clamp01(this.pt / G.strikeSec);
        this.rodLift = ease(u);
        this.bobberDip = 0;
        this.hook.y = this.from.y - 24 * s * ease(u);
        hang(f);
        if (u >= 1) {
          this.from = { ...this.hook };
          this.go('reel');
        }
        break;
      }
      case 'reel': {
        if (!f) return this.go('idle');
        // Витягує рибку з води до кінчика вудки; вудка тремтить.
        const u = clamp01(this.pt / G.reelSec);
        const e = ease(u);
        const to = { x: tip.x, y: tip.y + 26 * s + f.displaySize(g) * 0.1 };
        this.hook.x = this.from.x + (to.x - this.from.x) * e + Math.sin(this.pt * 22) * 3 * s * (1 - u);
        this.hook.y = this.from.y + (to.y - this.from.y) * e;
        this.rodLift = 0.85 + Math.sin(this.pt * 26) * 0.08;
        hang(f);
        if (u >= 1) {
          this.from = { x: f.x, y: f.y };
          f.caught = true;
          f.dismiss(G.landSec);
          this.go('land');
        }
        break;
      }
      case 'land': {
        if (!f) return this.go('idle');
        // Рибка перелітає дугою в човен.
        const u = clamp01(this.pt / G.landSec);
        f.x = this.from.x + (boat.x - this.from.x) * u;
        f.y = this.from.y + (boat.y - this.from.y) * u - Math.sin(Math.PI * u) * 50 * s;
        this.rodLift = Math.max(0.3, this.rodLift - dt * 1.5);
        this.follow({ x: tip.x, y: tip.y + 26 * s }, dt, 6);
        if (u >= 1) {
          this.onCatch?.(f);
          this.current = null;
          this.mood = 'happy';
          this.go('celebrate');
        }
        break;
      }
      case 'celebrate': {
        this.rodLift = Math.max(0, this.rodLift - dt);
        this.follow(rest, dt, 2);
        if (this.pt > G.celebrateSec) this.go('idle');
        break;
      }
    }
  }

  private go(p: Phase): void {
    this.phase = p;
    this.pt = 0;
  }

  private follow(p: Point, dt: number, k: number): void {
    const a = Math.min(1, dt * k);
    this.hook.x += (p.x - this.hook.x) * a;
    this.hook.y += (p.y - this.hook.y) * a;
  }
}
