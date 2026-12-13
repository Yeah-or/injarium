import { CONFIG, KINDS, type Kind, type KindSpec } from './config';
import type { Geo } from './scene';
import { drawSprite, sprite } from './sprites';
import type { Tx } from './types';

export function kindFor(usd: number): KindSpec {
  for (let i = KINDS.length - 1; i >= 0; i--) if (usd >= KINDS[i].minUsd) return KINDS[i];
  return KINDS[0];
}

export const rand = (a: number, b: number) => a + Math.random() * (b - a);

export type FishState = 'wander' | 'chase' | 'flee';

/** Частота хвилі тіла (рад/с при звичайній швидкості): дрібні махають часто, кит — повільно. */
const BEAT: Record<Kind, number> = { plankton: 0, fry: 15, fish: 10, ray: 3.2, shark: 4.6, whale: 1.6 };

/** Ривки: як часто (раз на секунду), наскільки прискорюють і як швидко згасають. */
const BURST: Record<Kind, { perSec: number; boost: number; decay: number }> = {
  plankton: { perSec: 0, boost: 0, decay: 1 },
  fry: { perSec: 0.12, boost: 1.4, decay: 1.8 },
  fish: { perSec: 0.1, boost: 1.1, decay: 1.4 },
  ray: { perSec: 0.04, boost: 0.6, decay: 0.8 },
  shark: { perSec: 0.03, boost: 0.7, decay: 0.9 },
  whale: { perSec: 0, boost: 0, decay: 1 },
};

export class Fish {
  readonly tx: Tx;
  readonly spec: KindSpec;
  readonly rank: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Куди дивиться риба: 1 праворуч, -1 ліворуч. */
  dir: 1 | -1;
  /** Куди пливе, коли нічим не зайнята. */
  cruiseDir: 1 | -1;
  state: FishState = 'wander';
  target: Fish | null = null;
  chaseT = 0;
  cooldown = 0;
  age: number;
  life: number;
  /** Множник розміру: хижаки ростуть після кожної здобичі. */
  grow = 1;
  /** Риба вже зникає (через ліміт або з'їдена). */
  dismissed = false;
  /** Риба з'їдена: швидко зменшується й тьмяніє. */
  eaten = false;
  /** Золота рибка: її не можна з'їсти, вона пливе до гачка Pip. */
  golden = false;
  /** Куди пливе золота рибка (місце біля гачка); задає риболовля. */
  goldTarget: { x: number; y: number } | null = null;
  /** Висить на гачку: позицію задає риболовля. */
  hooked = false;
  /** Pip уже витягнув рибку. */
  caught = false;
  /** Наскільки відкритий рот кита, 0..1. */
  mouth = 0;
  readonly phase = Math.random() * Math.PI * 2;
  readonly speedK = rand(0.85, 1.15);

  // ---- Анімація (лише для малювання) ----
  /** Фаза хвилі тіла: швидше, коли риба пливе швидше. */
  private beat = Math.random() * Math.PI * 2;
  /** Згладжена «старанність» руху, 0.2..1.5. */
  private effort = 0.4;
  /** Плавний розворот: від -1 до 1, проходить через «вузьку» рибу. */
  private facing = 1;
  /** Згладжений нахил носа вгору/вниз. */
  private pitch = 0;
  /** Ривок: короткочасне прискорення, яке згасає. */
  burst = 0;
  private blinkIn = rand(1, 6);
  private blinkFor = 0;

  constructor(tx: Tx, g: Geo, startAge = 0, near?: { x: number; y: number; dir?: 1 | -1; spread: number }) {
    this.tx = tx;
    this.spec = kindFor(tx.usd);
    this.rank = KINDS.indexOf(this.spec);
    const [d0, d1] = this.spec.depth;
    if (near) {
      this.x = near.x + rand(-near.spread, near.spread);
      this.y = near.y + rand(-near.spread, near.spread) * 0.6;
    } else {
      this.x = rand(0.04, 0.96) * g.w;
      this.y = g.waterTop + rand(d0, d1) * g.waterH;
    }
    this.cruiseDir = near?.dir ?? (Math.random() < 0.5 ? 1 : -1);
    this.dir = this.cruiseDir;
    this.facing = this.dir;
    const sp = this.cruise(g);
    this.vx = this.kind === 'plankton' ? 0 : this.cruiseDir * sp;
    this.vy = 0;
    this.age = startAge;
    this.life = this.spec.lifeSec * rand(0.9, 1.1);
  }

  get kind(): Kind {
    return this.spec.kind;
  }

  get dead(): boolean {
    return this.age >= this.life;
  }

  /** Звичайна швидкість у px/с. */
  cruise(g: Geo): number {
    return this.spec.speed * this.speedK * g.scale * (1 + this.burst * BURST[this.kind].boost);
  }

  /** Плавно прибрати рибу (fade out) замість миттєвого зникнення. */
  dismiss(fadeSec: number = CONFIG.FADE_SEC): void {
    this.dismissed = true;
    this.target = null;
    this.life = Math.min(this.life, this.age + fadeSec);
  }

  alpha(): number {
    const f = this.eaten ? CONFIG.BEHAVIOR.eatenFadeSec : CONFIG.FADE_SEC;
    return Math.max(0, Math.min(1, this.age / CONFIG.FADE_SEC, (this.life - this.age) / f));
  }

  size(g: Geo): number {
    return this.spec.size * g.scale * this.grow;
  }

  /** Розмір на екрані: золотий планктон малюється рибкою. */
  displaySize(g: Geo): number {
    // Золота рибка завжди не менша за звичайну рибку, щоб її було видно на гачку.
    return this.golden ? Math.max(this.size(g), KINDS[2].size * g.scale * 0.85, 22) : this.size(g);
  }

  /** Точка рота (спереду по ходу руху). */
  mouthX(g: Geo): number {
    return this.x + this.dir * this.size(g) * 0.4;
  }

  /** Зсув по вертикалі для «живого» погойдування під час малювання. */
  private bob(g: Geo): number {
    const amp = this.kind === 'plankton' ? 3 : this.state === 'wander' && this.burst < 0.1 ? 4 + this.spec.size * 0.03 : 1.5;
    return Math.sin(this.age * 1.1 + this.phase) * amp * g.scale;
  }

  /** Рух до бажаної швидкості з плавним поворотом. */
  steer(dvx: number, dvy: number, dt: number, turnRate: number): void {
    const k = Math.min(1, turnRate * dt);
    this.vx += (dvx - this.vx) * k;
    this.vy += (dvy - this.vy) * k;
  }

  /** Оновлює хвилю тіла, розворот, нахил, ривки й кліпання. */
  private animate(dt: number, g: Geo): void {
    const b = BURST[this.kind];
    // Іноді риба робить ривок: різко пришвидшується й так само швидко заспокоюється.
    if (this.state === 'wander' && this.burst <= 0.05 && Math.random() < b.perSec * dt) this.burst = rand(0.6, 1);
    this.burst = Math.max(0, this.burst - dt * b.decay);

    const speed = Math.hypot(this.vx, this.vy);
    const base = Math.max(1, this.spec.speed * g.scale);
    const target = this.hooked ? 1.4 : Math.min(1.5, 0.22 + (speed / base) * 0.55 + this.burst * 0.5);
    this.effort += (target - this.effort) * Math.min(1, dt * 4);
    this.beat += dt * BEAT[this.kind] * (0.35 + this.effort);

    this.facing += (this.dir - this.facing) * Math.min(1, dt * 7);
    const pitch = Math.max(-0.35, Math.min(0.35, this.vy / (Math.abs(this.vx) + 1)));
    this.pitch += (pitch - this.pitch) * Math.min(1, dt * 5);

    if (this.blinkFor > 0) this.blinkFor -= dt;
    else if ((this.blinkIn -= dt) <= 0) {
      this.blinkFor = 0.13;
      this.blinkIn = rand(2.5, 7);
    }
  }

  private anim(): Anim {
    const chase = this.state === 'chase' && this.kind === 'shark' ? 0.7 : 0;
    return { beat: this.beat, effort: this.effort, t: this.age + this.phase, mouth: Math.max(this.mouth, chase), blink: this.blinkFor > 0 };
  }

  /** Дзеркалення під час розвороту: риба на мить стає «вузькою», а не перевертається миттєво. */
  private faceScale(): number {
    const f = this.facing;
    return Math.abs(f) < 0.12 ? (f < 0 ? -0.12 : 0.12) : f;
  }

  integrate(dt: number, g: Geo): void {
    this.age += dt;
    if (this.kind !== 'plankton' || this.golden) this.animate(dt, g);
    if (this.hooked) return;
    if (this.cooldown > 0) this.cooldown -= dt;
    this.mouth = Math.max(0, this.mouth - dt * 1.5);
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    const half = this.size(g) / 2;
    this.x = Math.max(-half * 0.5, Math.min(g.w + half * 0.5, this.x));
    this.y = Math.max(g.waterTop + half * 0.3 + 4, Math.min(g.h - half * 0.3, this.y));
    const turn = 6 * g.scale;
    if (this.vx > turn) this.dir = 1;
    else if (this.vx < -turn) this.dir = -1;
  }

  /** Золота рибка: ореол, іскорки й золоте тіло; на гачку висить ротом догори. */
  private drawGolden(ctx: CanvasRenderingContext2D, g: Geo, x: number, y: number, a: number): void {
    const G = CONFIG.GOLDEN;
    // Золотий планктон і мальків малюємо рибкою, щоб Pip було що ловити.
    const asKind = this.rank < 2 ? KINDS[2] : this.spec;
    const size = this.displaySize(g) * (this.caught ? Math.max(0.3, a) : 1);
    const spec: KindSpec = { ...asKind, color: G.color, accent: G.accent };

    ctx.save();
    ctx.globalAlpha = a;
    // Ореол.
    const pulse = 0.75 + 0.25 * Math.sin(this.age * 4);
    ctx.fillStyle = 'rgba(255, 214, 90, 0.16)';
    ctx.beginPath();
    ctx.arc(x, y, size * 0.75 * pulse + 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 230, 140, 0.22)';
    ctx.beginPath();
    ctx.arc(x, y, size * 0.5 + 3, 0, Math.PI * 2);
    ctx.fill();
    // Іскорки навколо.
    ctx.fillStyle = '#FFF6C8';
    for (let i = 0; i < 4; i++) {
      const ang = this.age * 1.6 + (i * Math.PI) / 2;
      const r = size * 0.7 + 8;
      const sx = x + Math.cos(ang) * r;
      const sy = y + Math.sin(ang) * r * 0.7;
      const k = 1.5 + Math.sin(this.age * 6 + i) * 1.2;
      ctx.beginPath();
      ctx.moveTo(sx, sy - k * 2);
      ctx.lineTo(sx + k * 0.6, sy);
      ctx.lineTo(sx, sy + k * 2);
      ctx.lineTo(sx - k * 0.6, sy);
      ctx.closePath();
      ctx.fill();
    }

    ctx.translate(x, y);
    if (this.hooked) {
      // Висить на гачку ротом догори й борсається.
      ctx.rotate(-Math.PI / 2 + Math.sin(this.age * 18) * 0.35);
    } else {
      ctx.scale(this.faceScale(), 1);
      ctx.rotate(this.pitch);
    }
    const img = sprite('golden.png');
    if (img) drawSprite(ctx, img, size);
    else drawCreature(ctx, spec, size, g.scale, { ...this.anim(), mouth: 0 });
    ctx.restore();
  }

  draw(ctx: CanvasRenderingContext2D, g: Geo): void {
    const a = this.alpha();
    if (a <= 0) return;
    const x = this.x;
    const y = this.y + this.bob(g);
    const size = this.size(g) * (this.eaten ? 0.4 + 0.6 * a : 1);

    if (this.golden) {
      this.drawGolden(ctx, g, x, y, a);
      return;
    }

    if (this.kind === 'plankton') {
      const img = sprite(this.spec.sprite);
      const pulse = 0.75 + 0.25 * Math.sin(this.age * 3 + this.phase);
      if (img) {
        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(x, y);
        drawSprite(ctx, img, size);
        ctx.restore();
        return;
      }
      const colors = CONFIG.PLANKTON_COLORS;
      ctx.fillStyle = colors[Math.floor((this.phase / (Math.PI * 2)) * colors.length) % colors.length];
      ctx.globalAlpha = a * 0.22 * pulse;
      ctx.beginPath();
      ctx.arc(x, y, size * 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = a * (0.6 + 0.4 * pulse);
      ctx.beginPath();
      ctx.arc(x, y, Math.max(1.3, size * 0.38), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      return;
    }

    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(x, y);
    ctx.scale(this.faceScale(), 1);
    // Легкий нахил у бік руху по вертикалі.
    // Після дзеркалення додатний кут так само опускає ніс донизу.
    ctx.rotate(this.pitch);
    const img = sprite(this.spec.sprite);
    if (img) {
      // Спрайт теж «пливе»: легке стискання в такт хвилі.
      const sq = 1 + Math.sin(this.beat) * 0.04 * Math.min(1, this.effort);
      ctx.scale(sq, 2 - sq);
      drawSprite(ctx, img, size);
    } else drawCreature(ctx, this.spec, size, g.scale, this.anim());
    ctx.restore();
  }
}


// ---------- Заглушки в стилі Pip: товстий контур, великі очі, рум'янець ----------

function stroke(ctx: CanvasRenderingContext2D, size: number, scale: number): void {
  ctx.strokeStyle = CONFIG.outline.color;
  ctx.lineWidth = Math.max(1.4, Math.min(CONFIG.outline.width * scale * 1.2, size * 0.07));
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

function eye(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.fillStyle = '#111';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  if (r > 1.6) {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x + r * 0.3, y - r * 0.35, r * 0.38, 0, Math.PI * 2);
    ctx.fill();
  }
}

function blush(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number): void {
  ctx.fillStyle = CONFIG.colors.blush;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, rx * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Стан анімації, який риба передає малюванню. */
export interface Anim {
  /** Фаза хвилі тіла (радіани): росте швидше, коли риба пливе швидше. */
  beat: number;
  /** Наскільки активно пливе: 0.2 — ледь ворушиться, 1.5 — ривок. */
  effort: number;
  /** Загальний час життя, для повільних рухів (плавці, дихання). */
  t: number;
  /** Рот кита / пащека акули, 0..1. */
  mouth: number;
  blink: boolean;
}

function drawCreature(ctx: CanvasRenderingContext2D, spec: KindSpec, L: number, scale: number, a: Anim): void {
  switch (spec.kind) {
    case 'fry':
    case 'fish':
      return drawFishBody(ctx, spec, L, scale, a);
    case 'ray':
      return drawRay(ctx, spec, L, scale, a);
    case 'shark':
      return drawShark(ctx, spec, L, scale, a);
    case 'whale':
      return drawWhale(ctx, spec, L, scale, a);
    default:
      return;
  }
}

/**
 * Хвиля вздовж тіла: голова майже нерухома, до хвоста розмах росте.
 * x — від +0.5 (ніс) до -0.5 (хвіст) у частках довжини. Повертає зсув у частках довжини.
 */
function waveAt(x: number, a: Anim, amp: number, k = 3.2): number {
  const env = Math.max(0, 0.55 - x) ** 2;
  return amp * Math.min(1.3, a.effort) * env * Math.sin(a.beat - x * k);
}

/** Кут нахилу хвилі в точці x (для хвоста, що продовжує тіло). */
function waveSlope(x: number, a: Anim, amp: number, k = 3.2): number {
  const d = 0.01;
  return Math.atan((waveAt(x + d, a, amp, k) - waveAt(x - d, a, amp, k)) / (2 * d));
}

/** Шлях із точками, зігнутими хвилею (координати в частках довжини). */
function bentPath(ctx: CanvasRenderingContext2D, L: number, bend: (x: number) => number) {
  const p = (x: number, y: number): [number, number] => [x * L, (y + bend(x)) * L];
  return {
    m: (x: number, y: number) => ctx.moveTo(...p(x, y)),
    l: (x: number, y: number) => ctx.lineTo(...p(x, y)),
    q: (x1: number, y1: number, x: number, y: number) => ctx.quadraticCurveTo(...p(x1, y1), ...p(x, y)),
    c: (x1: number, y1: number, x2: number, y2: number, x: number, y: number) =>
      ctx.bezierCurveTo(...p(x1, y1), ...p(x2, y2), ...p(x, y)),
  };
}

function drawFishBody(ctx: CanvasRenderingContext2D, spec: KindSpec, L: number, scale: number, a: Anim): void {
  const h = 0.31; // половина висоти тіла в частках довжини
  const amp = spec.kind === 'fry' ? 0.22 : 0.17;
  const bend = (x: number) => waveAt(x, a, amp);
  const P = bentPath(ctx, L, bend);

  // Хвіст продовжує хвилю тіла й додатково хльостає.
  const tx = -0.38;
  ctx.save();
  ctx.translate(tx * L, bend(tx) * L);
  ctx.rotate(waveSlope(tx, a, amp) * 1.6 + Math.sin(a.beat - 1.6) * 0.12 * a.effort);
  const spread = 1 + 0.12 * Math.sin(a.beat * 2);
  ctx.beginPath();
  ctx.moveTo(L * 0.03, 0);
  ctx.lineTo(-L * 0.28, -L * h * 0.85 * spread);
  ctx.quadraticCurveTo(-L * 0.18, 0, -L * 0.28, L * h * 0.85 * spread);
  ctx.closePath();
  ctx.fillStyle = spec.color;
  ctx.fill();
  stroke(ctx, L, scale);
  ctx.restore();

  // Спинний плавець колишеться.
  const dorsal = Math.sin(a.t * 3 + a.beat * 0.5) * 0.04;
  ctx.beginPath();
  P.m(0.12, -h * 0.85);
  P.q(0.0, -h * 1.45, -0.16 + dorsal, -h * 1.25);
  P.q(-0.1, -h * 0.95, -0.2, -h * 0.7);
  ctx.closePath();
  ctx.fillStyle = spec.color;
  ctx.fill();
  stroke(ctx, L, scale);

  // Тіло зігнуте хвилею.
  const body = () => {
    ctx.beginPath();
    P.m(0.5, 0);
    P.c(0.42, -h * 1.24, -0.3, -h * 1.24, -0.42, 0);
    P.c(-0.3, h * 1.24, 0.42, h * 1.24, 0.5, 0);
    ctx.closePath();
  };
  body();
  ctx.fillStyle = spec.color;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = spec.accent;
  ctx.beginPath();
  ctx.ellipse(0, L * (h * 0.85 + bend(0)), L * 0.5, L * h * 0.52, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  body();
  stroke(ctx, L, scale);

  // Грудний плавець гребе, частіше, коли риба пливе повільно (так рибки «зависають»).
  const row = Math.sin(a.t * (6 + 4 * (1 - Math.min(1, a.effort))) + a.beat * 0.3);
  ctx.save();
  ctx.translate(L * 0.1, L * (h * 0.35 + bend(0.1)));
  ctx.rotate(0.5 + row * 0.45);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-L * 0.08, L * 0.1, -L * 0.17, L * 0.05);
  ctx.quadraticCurveTo(-L * 0.08, L * 0.01, 0, 0);
  ctx.fillStyle = spec.accent;
  ctx.fill();
  stroke(ctx, L * 0.8, scale);
  ctx.restore();

  // Обличчя.
  const ey = -h * 0.16 + bend(0.22) / 1;
  if (a.blink) {
    ctx.beginPath();
    ctx.moveTo(L * 0.16, L * ey);
    ctx.lineTo(L * 0.28, L * ey);
    ctx.strokeStyle = '#111';
    ctx.lineWidth = Math.max(1.2, L * 0.04);
    ctx.stroke();
  } else {
    eye(ctx, L * 0.22, L * ey, L * 0.085);
  }
  if (spec.kind === 'fish') blush(ctx, L * 0.12, L * (h * 0.32 + bend(0.12)), L * 0.06);
  // Ротик: «дихає» — ледь відкривається.
  if (spec.kind === 'fish') {
    const o = 0.5 + 0.5 * Math.sin(a.t * 2.4);
    ctx.beginPath();
    ctx.ellipse(L * 0.46, L * (0.05 + bend(0.46)), L * 0.018, L * (0.008 + 0.018 * o), 0, 0, Math.PI * 2);
    ctx.fillStyle = CONFIG.colors.mouth;
    ctx.fill();
  }
}

function drawRay(ctx: CanvasRenderingContext2D, spec: KindSpec, L: number, scale: number, a: Anim): void {
  // Хвіст-батіг: хвиля біжить від тіла до кінчика.
  ctx.lineCap = 'round';
  ctx.beginPath();
  const n = 8;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const x = -L * (0.16 + 0.5 * u);
    const y = Math.sin(a.beat * 1.3 - u * 4) * L * 0.07 * u;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = CONFIG.outline.color;
  ctx.lineWidth = Math.max(3, L * 0.06);
  ctx.stroke();
  ctx.strokeStyle = spec.color;
  ctx.lineWidth = Math.max(1.5, L * 0.03);
  ctx.stroke();

  // Крила махають хвилею: передній край піднімається раніше за задній.
  const flap = (x: number) => Math.sin(a.beat - (0.32 - x) * 2.4) * Math.min(1.2, 0.5 + a.effort * 0.6);
  // Розмах крила: 1 — повністю розкрите, менше — підняте/опущене (у профіль коротше).
  const span = (x: number) => 0.5 + 0.5 * Math.cos(Math.asin(Math.max(-1, Math.min(1, flap(x) * 0.92))));
  const lift = (x: number) => flap(x) * 0.1;
  const body = () => {
    ctx.beginPath();
    ctx.moveTo(L * 0.32, L * lift(0.32));
    ctx.bezierCurveTo(L * 0.32, L * (-0.2 * span(0.3) + lift(0.3)), L * 0.12, L * (-0.4 * span(0.12) + lift(0.12)), -L * 0.06, L * (-0.36 * span(-0.06) + lift(-0.06)));
    ctx.bezierCurveTo(-L * 0.2, L * (-0.32 * span(-0.2) + lift(-0.2)), -L * 0.24, L * (-0.1 * span(-0.24)), -L * 0.2, 0);
    ctx.bezierCurveTo(-L * 0.24, L * (0.1 * span(-0.24)), -L * 0.2, L * (0.32 * span(-0.2) - lift(-0.2) * 0.4), -L * 0.06, L * (0.36 * span(-0.06) - lift(-0.06) * 0.4));
    ctx.bezierCurveTo(L * 0.12, L * (0.4 * span(0.12) - lift(0.12) * 0.4), L * 0.32, L * (0.2 * span(0.3) - lift(0.3) * 0.4), L * 0.32, L * lift(0.32));
    ctx.closePath();
  };
  body();
  ctx.fillStyle = spec.color;
  ctx.fill();
  ctx.save();
  body();
  ctx.clip();
  // Тінь на крилі, що піднімається, і світліша середина з плямками.
  ctx.fillStyle = 'rgba(70, 40, 15, 0.18)';
  ctx.beginPath();
  ctx.ellipse(0, -L * 0.3, L * 0.4, L * 0.12 * Math.max(0, flap(0)), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = spec.accent;
  ctx.beginPath();
  ctx.ellipse(L * 0.06, 0, L * 0.22, L * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(90, 50, 20, 0.35)';
  for (const [sx, sy, r] of [[-0.02, -0.2, 0.035], [0.06, -0.14, 0.025], [-0.02, 0.2, 0.035], [0.06, 0.14, 0.025], [-0.08, 0.04, 0.02]]) {
    ctx.beginPath();
    ctx.arc(L * sx, L * (sy * span(sx) + lift(sx) * (sy < 0 ? 1 : -0.4)), L * r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  body();
  ctx.strokeStyle = CONFIG.outline.color;
  ctx.lineWidth = Math.max(1.4, Math.min(CONFIG.outline.width * scale * 1.2, L * 0.07));
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Обличчя спереду.
  const ly = lift(0.22);
  if (a.blink) {
    ctx.strokeStyle = '#111';
    ctx.lineWidth = Math.max(1, L * 0.015);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(L * 0.2, L * (s * 0.055 + ly));
      ctx.lineTo(L * 0.25, L * (s * 0.055 + ly));
      ctx.stroke();
    }
  } else {
    eye(ctx, L * 0.22, L * (-0.055 + ly), L * 0.035);
    eye(ctx, L * 0.22, L * (0.055 + ly), L * 0.035);
  }
  blush(ctx, L * 0.15, L * (-0.1 + ly), L * 0.025);
  blush(ctx, L * 0.15, L * (0.1 + ly), L * 0.025);
}

function drawShark(ctx: CanvasRenderingContext2D, spec: KindSpec, L: number, scale: number, a: Anim): void {
  const amp = 0.15;
  const bend = (x: number) => waveAt(x, a, amp, 2.6);
  const P = bentPath(ctx, L, bend);

  // Хвіст продовжує хвилю тіла.
  const tx = -0.4;
  ctx.save();
  ctx.translate(tx * L, bend(tx) * L);
  ctx.rotate(waveSlope(tx, a, amp, 2.6) * 1.8 + Math.sin(a.beat - 1.4) * 0.1 * a.effort);
  ctx.beginPath();
  ctx.moveTo(L * 0.03, -L * 0.03);
  ctx.lineTo(-L * 0.14, -L * 0.2);
  ctx.quadraticCurveTo(-L * 0.1, -L * 0.02, -L * 0.1, L * 0.02);
  ctx.lineTo(-L * 0.1, L * 0.13);
  ctx.lineTo(L * 0.03, L * 0.03);
  ctx.closePath();
  ctx.fillStyle = spec.color;
  ctx.fill();
  stroke(ctx, L, scale);
  ctx.restore();

  // Спинний плавець.
  ctx.beginPath();
  P.m(-0.06, -0.1);
  P.q(-0.02, -0.24, -0.1, -0.28);
  P.q(0.06, -0.2, 0.12, -0.11);
  ctx.fillStyle = spec.color;
  ctx.fill();
  stroke(ctx, L, scale);

  // Тіло; пащека відкривається, коли акула женеться або щойно схопила здобич.
  const jaw = Math.min(1, a.mouth) * 0.06;
  const body = () => {
    ctx.beginPath();
    P.m(0.5, 0.01 - jaw * 0.3);
    P.c(0.4, -0.15, -0.1, -0.15, -0.42, -0.03);
    P.l(-0.42, 0.03);
    P.c(-0.1, 0.14, 0.4, 0.13 + jaw, 0.47, 0.02 + jaw);
    ctx.closePath();
  };
  body();
  ctx.fillStyle = spec.color;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = spec.accent;
  ctx.beginPath();
  ctx.ellipse(L * 0.08, L * (0.12 + bend(0.08)), L * 0.48, L * 0.07, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  body();
  stroke(ctx, L, scale);

  // Грудний плавець ледь гребе.
  ctx.save();
  ctx.translate(L * 0.14, L * (0.06 + bend(0.14)));
  ctx.rotate(Math.sin(a.t * 2.2) * 0.18);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-L * 0.12, L * 0.14, -L * 0.18, L * 0.14);
  ctx.quadraticCurveTo(-L * 0.1, L * 0.04, -L * 0.1, 0);
  ctx.fillStyle = spec.color;
  ctx.fill();
  stroke(ctx, L, scale);
  ctx.restore();

  // Зябра «дихають», око, зуби.
  const gill = 0.004 * Math.sin(a.t * 3);
  ctx.strokeStyle = '#5F6B78';
  ctx.lineWidth = Math.max(1, L * 0.008);
  for (const gx of [0.22, 0.25, 0.28]) {
    ctx.beginPath();
    P.m(gx, -0.03);
    P.q(gx - 0.015 - gill, 0.01, gx, 0.05);
    ctx.stroke();
  }
  if (a.blink) {
    ctx.beginPath();
    P.m(0.36, -0.04);
    P.l(0.4, -0.04);
    ctx.strokeStyle = '#111';
    ctx.lineWidth = Math.max(1, L * 0.01);
    ctx.stroke();
  } else {
    eye(ctx, L * 0.38, L * (-0.04 + bend(0.38)), L * 0.022);
  }
  if (jaw > 0.01) {
    ctx.beginPath();
    P.m(0.5, 0.01 - jaw * 0.3);
    P.l(0.33, 0.06);
    P.l(0.47, 0.02 + jaw);
    ctx.closePath();
    ctx.fillStyle = '#3A1E24';
    ctx.fill();
  }
  ctx.beginPath();
  P.m(0.34, 0.055);
  for (let i = 1; i <= 4; i++) P.l(0.34 + i * 0.025, (i % 2 ? 0.075 : 0.055) + jaw * (i / 4));
  ctx.strokeStyle = '#111';
  ctx.lineWidth = Math.max(1, L * 0.01);
  ctx.stroke();
}

function drawWhale(ctx: CanvasRenderingContext2D, spec: KindSpec, L: number, scale: number, a: Anim): void {
  // Кит рухає хвостом угору-вниз: тіло ледь гнеться по вертикалі.
  const amp = 0.09;
  const bend = (x: number) => waveAt(x, a, amp, 2.2);
  const P = bentPath(ctx, L, bend);
  const mouth = a.mouth;

  // Хвіст-плавник іде за хвилею.
  const tx = -0.42;
  ctx.save();
  ctx.translate(tx * L, (bend(tx) - 0.02) * L);
  ctx.rotate(-0.25 + waveSlope(tx, a, amp, 2.2) * 2 + Math.sin(a.beat - 1.2) * 0.12 * a.effort);
  ctx.beginPath();
  ctx.moveTo(L * 0.02, -L * 0.01);
  ctx.quadraticCurveTo(-L * 0.06, -L * 0.04, -L * 0.14, -L * 0.12);
  ctx.quadraticCurveTo(-L * 0.08, -L * 0.02, -L * 0.15, L * 0.06);
  ctx.quadraticCurveTo(-L * 0.06, L * 0.03, L * 0.02, L * 0.04);
  ctx.closePath();
  ctx.fillStyle = spec.color;
  ctx.fill();
  stroke(ctx, L * 1.4, scale);
  ctx.restore();

  // Тіло трохи «дихає».
  const breath = 1 + 0.015 * Math.sin(a.t * 1.3);
  const body = () => {
    ctx.beginPath();
    P.m(0.5, 0);
    P.c(0.5, -0.24 * breath, 0.1, -0.24 * breath, -0.2, -0.12);
    P.q(-0.36, -0.06, -0.44, -0.02);
    P.l(-0.42, 0.04);
    P.q(-0.2, 0.16, 0.1, 0.17 * breath);
    P.c(0.38, 0.17 * breath, 0.5, 0.1, 0.5, 0);
    ctx.closePath();
  };
  body();
  ctx.fillStyle = spec.color;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = spec.accent;
  ctx.beginPath();
  ctx.ellipse(L * 0.18, L * (0.17 + bend(0.18)), L * 0.34, L * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8F9CCF';
  ctx.lineWidth = Math.max(1, L * 0.006);
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    P.m(0.42, 0.1 + i * 0.016);
    P.l(-0.05, 0.13 + i * 0.012);
    ctx.stroke();
  }
  ctx.restore();
  body();
  stroke(ctx, L * 1.4, scale);

  // Плавник повільно гребе.
  ctx.save();
  ctx.translate(L * 0.2, L * (0.1 + bend(0.2)));
  ctx.rotate(Math.sin(a.t * 1.4) * 0.22);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-L * 0.08, L * 0.14, -L * 0.18, L * 0.15);
  ctx.quadraticCurveTo(-L * 0.12, L * 0.04, -L * 0.1, 0);
  ctx.fillStyle = spec.color;
  ctx.fill();
  stroke(ctx, L * 1.4, scale);
  ctx.restore();

  // Обличчя.
  if (a.blink) {
    ctx.beginPath();
    P.m(0.34, -0.01);
    P.l(0.385, -0.01);
    ctx.strokeStyle = '#111';
    ctx.lineWidth = Math.max(1.2, L * 0.009);
    ctx.stroke();
  } else {
    eye(ctx, L * 0.36, L * (-0.01 + bend(0.36)), L * 0.026);
  }
  blush(ctx, L * 0.32, L * (0.05 + bend(0.32)), L * 0.03);
  if (mouth > 0.05) {
    ctx.beginPath();
    P.m(0.5, 0.03);
    P.q(0.42, 0.08 + 0.09 * mouth, 0.33, 0.075);
    P.q(0.42, 0.07, 0.5, 0.03);
    ctx.fillStyle = '#2A1730';
    ctx.fill();
    ctx.strokeStyle = '#111';
    ctx.lineWidth = Math.max(1.2, L * 0.008);
    ctx.stroke();
  }
  ctx.beginPath();
  P.m(0.48, 0.05);
  P.q(0.42, 0.09, 0.36, 0.075);
  ctx.strokeStyle = '#111';
  ctx.lineWidth = Math.max(1.2, L * 0.008);
  ctx.stroke();
}
