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
    return this.spec.speed * this.speedK * g.scale;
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
    const amp = this.kind === 'plankton' ? 3 : this.state === 'wander' ? 4 + this.spec.size * 0.03 : 1.5;
    return Math.sin(this.age * 1.1 + this.phase) * amp * g.scale;
  }

  /** Рух до бажаної швидкості з плавним поворотом. */
  steer(dvx: number, dvy: number, dt: number, turnRate: number): void {
    const k = Math.min(1, turnRate * dt);
    this.vx += (dvx - this.vx) * k;
    this.vy += (dvy - this.vy) * k;
  }

  integrate(dt: number, g: Geo): void {
    this.age += dt;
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
      if (this.dir < 0) ctx.scale(-1, 1);
      ctx.rotate(Math.max(-0.35, Math.min(0.35, this.vy / (Math.abs(this.vx) + 1))));
    }
    const img = sprite('golden.png');
    if (img) drawSprite(ctx, img, size);
    else drawCreature(ctx, spec, size, g.scale, this.age * 1.6 + this.phase, 0);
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
    if (this.dir < 0) ctx.scale(-1, 1);
    // Легкий нахил у бік руху по вертикалі.
    // Після дзеркалення додатний кут так само опускає ніс донизу.
    ctx.rotate(Math.max(-0.35, Math.min(0.35, this.vy / (Math.abs(this.vx) + 1))));
    const img = sprite(this.spec.sprite);
    if (img) drawSprite(ctx, img, size);
    else drawCreature(ctx, this.spec, size, g.scale, this.age * (this.state === 'wander' ? 1 : 1.8) + this.phase, this.mouth);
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

function drawCreature(ctx: CanvasRenderingContext2D, spec: KindSpec, L: number, scale: number, t: number, mouth: number): void {
  switch (spec.kind) {
    case 'fry':
    case 'fish':
      return drawFishBody(ctx, spec, L, scale, t);
    case 'ray':
      return drawRay(ctx, spec, L, scale, t);
    case 'shark':
      return drawShark(ctx, spec, L, scale, t);
    case 'whale':
      return drawWhale(ctx, spec, L, scale, t, mouth);
    default:
      return;
  }
}

function drawFishBody(ctx: CanvasRenderingContext2D, spec: KindSpec, L: number, scale: number, t: number): void {
  const H = L * 0.62;
  const wag = Math.sin(t * 9) * 0.18;
  // Хвіст.
  ctx.save();
  ctx.translate(-L * 0.38, 0);
  ctx.rotate(wag);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-L * 0.28, -H * 0.42);
  ctx.quadraticCurveTo(-L * 0.2, 0, -L * 0.28, H * 0.42);
  ctx.closePath();
  ctx.fillStyle = spec.color;
  ctx.fill();
  stroke(ctx, L, scale);
  ctx.restore();
  // Тіло.
  ctx.beginPath();
  ctx.moveTo(L * 0.5, 0);
  ctx.bezierCurveTo(L * 0.42, -H * 0.62, -L * 0.3, -H * 0.62, -L * 0.42, 0);
  ctx.bezierCurveTo(-L * 0.3, H * 0.62, L * 0.42, H * 0.62, L * 0.5, 0);
  ctx.closePath();
  ctx.fillStyle = spec.color;
  ctx.fill();
  // Світлий живіт.
  ctx.save();
  ctx.clip();
  ctx.fillStyle = spec.accent;
  ctx.beginPath();
  ctx.ellipse(0, H * 0.42, L * 0.5, H * 0.26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(L * 0.5, 0);
  ctx.bezierCurveTo(L * 0.42, -H * 0.62, -L * 0.3, -H * 0.62, -L * 0.42, 0);
  ctx.bezierCurveTo(-L * 0.3, H * 0.62, L * 0.42, H * 0.62, L * 0.5, 0);
  stroke(ctx, L, scale);
  // Обличчя.
  eye(ctx, L * 0.22, -H * 0.08, L * 0.085);
  if (spec.kind === 'fish') blush(ctx, L * 0.12, H * 0.16, L * 0.06);
}

function drawRay(ctx: CanvasRenderingContext2D, spec: KindSpec, L: number, scale: number, t: number): void {
  // Хвіст-батіг.
  const wave = Math.sin(t * 3) * L * 0.05;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-L * 0.16, 0);
  ctx.quadraticCurveTo(-L * 0.38, wave, -L * 0.62, -wave * 0.6);
  ctx.strokeStyle = CONFIG.outline.color;
  ctx.lineWidth = Math.max(3, L * 0.06);
  ctx.stroke();
  ctx.strokeStyle = spec.color;
  ctx.lineWidth = Math.max(1.5, L * 0.03);
  ctx.stroke();

  // «Крила» змахують: тіло стискається по вертикалі.
  ctx.save();
  ctx.scale(1, 0.7 + 0.3 * Math.abs(Math.sin(t * 2.2)));
  const body = () => {
    ctx.beginPath();
    ctx.moveTo(L * 0.32, 0);
    ctx.bezierCurveTo(L * 0.32, -L * 0.2, L * 0.12, -L * 0.4, -L * 0.06, -L * 0.36);
    ctx.bezierCurveTo(-L * 0.2, -L * 0.32, -L * 0.24, -L * 0.1, -L * 0.2, 0);
    ctx.bezierCurveTo(-L * 0.24, L * 0.1, -L * 0.2, L * 0.32, -L * 0.06, L * 0.36);
    ctx.bezierCurveTo(L * 0.12, L * 0.4, L * 0.32, L * 0.2, L * 0.32, 0);
    ctx.closePath();
  };
  body();
  ctx.fillStyle = spec.color;
  ctx.fill();
  ctx.save();
  body();
  ctx.clip();
  // Світліша середина й плямки.
  ctx.fillStyle = spec.accent;
  ctx.beginPath();
  ctx.ellipse(L * 0.06, 0, L * 0.22, L * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(90, 50, 20, 0.35)';
  for (const [sx, sy, r] of [[-0.02, -0.2, 0.035], [0.06, -0.14, 0.025], [-0.02, 0.2, 0.035], [0.06, 0.14, 0.025], [-0.08, 0.04, 0.02]]) {
    ctx.beginPath();
    ctx.arc(L * sx, L * sy, L * r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  body();
  ctx.strokeStyle = CONFIG.outline.color;
  ctx.lineWidth = Math.max(1.4, Math.min(CONFIG.outline.width * scale * 1.2, L * 0.07));
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();

  // Обличчя спереду.
  eye(ctx, L * 0.22, -L * 0.055, L * 0.035);
  eye(ctx, L * 0.22, L * 0.055, L * 0.035);
  blush(ctx, L * 0.15, -L * 0.1, L * 0.025);
  blush(ctx, L * 0.15, L * 0.1, L * 0.025);
}

function drawShark(ctx: CanvasRenderingContext2D, spec: KindSpec, L: number, scale: number, t: number): void {
  const wag = Math.sin(t * 4) * 0.14;
  // Хвіст.
  ctx.save();
  ctx.translate(-L * 0.4, 0);
  ctx.rotate(wag);
  ctx.beginPath();
  ctx.moveTo(L * 0.02, -L * 0.03);
  ctx.lineTo(-L * 0.14, -L * 0.2);
  ctx.quadraticCurveTo(-L * 0.1, -L * 0.02, -L * 0.1, L * 0.02);
  ctx.lineTo(-L * 0.1, L * 0.13);
  ctx.lineTo(L * 0.02, L * 0.03);
  ctx.closePath();
  ctx.fillStyle = spec.color;
  ctx.fill();
  stroke(ctx, L, scale);
  ctx.restore();
  // Спинний плавець.
  ctx.beginPath();
  ctx.moveTo(-L * 0.06, -L * 0.1);
  ctx.quadraticCurveTo(-L * 0.02, -L * 0.24, -L * 0.1, -L * 0.28);
  ctx.quadraticCurveTo(L * 0.06, -L * 0.2, L * 0.12, -L * 0.11);
  ctx.fillStyle = spec.color;
  ctx.fill();
  stroke(ctx, L, scale);
  // Тіло.
  const body = () => {
    ctx.beginPath();
    ctx.moveTo(L * 0.5, L * 0.01);
    ctx.bezierCurveTo(L * 0.4, -L * 0.15, -L * 0.1, -L * 0.15, -L * 0.42, -L * 0.03);
    ctx.lineTo(-L * 0.42, L * 0.03);
    ctx.bezierCurveTo(-L * 0.1, L * 0.14, L * 0.4, L * 0.13, L * 0.5, L * 0.01);
    ctx.closePath();
  };
  body();
  ctx.fillStyle = spec.color;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = spec.accent;
  ctx.beginPath();
  ctx.ellipse(L * 0.08, L * 0.12, L * 0.48, L * 0.07, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  body();
  stroke(ctx, L, scale);
  // Грудний плавець.
  ctx.beginPath();
  ctx.moveTo(L * 0.14, L * 0.06);
  ctx.quadraticCurveTo(L * 0.02, L * 0.2, -L * 0.04, L * 0.2);
  ctx.quadraticCurveTo(L * 0.04, L * 0.1, L * 0.04, L * 0.06);
  ctx.fillStyle = spec.color;
  ctx.fill();
  stroke(ctx, L, scale);
  // Зябра, око, зуби.
  ctx.strokeStyle = '#5F6B78';
  ctx.lineWidth = Math.max(1, L * 0.008);
  for (const gx of [0.22, 0.25, 0.28]) {
    ctx.beginPath();
    ctx.moveTo(L * gx, -L * 0.03);
    ctx.quadraticCurveTo(L * (gx - 0.015), L * 0.01, L * gx, L * 0.05);
    ctx.stroke();
  }
  eye(ctx, L * 0.38, -L * 0.04, L * 0.022);
  ctx.beginPath();
  ctx.moveTo(L * 0.34, L * 0.055);
  for (let i = 1; i <= 4; i++) ctx.lineTo(L * (0.34 + i * 0.025), L * (i % 2 ? 0.075 : 0.055));
  ctx.strokeStyle = '#111';
  ctx.lineWidth = Math.max(1, L * 0.01);
  ctx.stroke();
}

function drawWhale(ctx: CanvasRenderingContext2D, spec: KindSpec, L: number, scale: number, t: number, mouth: number): void {
  const flick = Math.sin(t * 1.2) * 0.1;
  // Хвіст-плавник.
  ctx.save();
  ctx.translate(-L * 0.42, -L * 0.02);
  ctx.rotate(-0.25 + flick);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-L * 0.06, -L * 0.04, -L * 0.14, -L * 0.12);
  ctx.quadraticCurveTo(-L * 0.08, -L * 0.02, -L * 0.15, L * 0.06);
  ctx.quadraticCurveTo(-L * 0.06, L * 0.03, 0, L * 0.04);
  ctx.closePath();
  ctx.fillStyle = spec.color;
  ctx.fill();
  stroke(ctx, L * 1.4, scale);
  ctx.restore();
  // Тіло.
  const body = () => {
    ctx.beginPath();
    ctx.moveTo(L * 0.5, 0);
    ctx.bezierCurveTo(L * 0.5, -L * 0.24, L * 0.1, -L * 0.24, -L * 0.2, -L * 0.12);
    ctx.quadraticCurveTo(-L * 0.36, -L * 0.06, -L * 0.44, -L * 0.02);
    ctx.lineTo(-L * 0.42, L * 0.04);
    ctx.quadraticCurveTo(-L * 0.2, L * 0.16, L * 0.1, L * 0.17);
    ctx.bezierCurveTo(L * 0.38, L * 0.17, L * 0.5, L * 0.1, L * 0.5, 0);
    ctx.closePath();
  };
  body();
  ctx.fillStyle = spec.color;
  ctx.fill();
  // Світлий живіт із борозенками.
  ctx.save();
  ctx.clip();
  ctx.fillStyle = spec.accent;
  ctx.beginPath();
  ctx.ellipse(L * 0.18, L * 0.17, L * 0.34, L * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8F9CCF';
  ctx.lineWidth = Math.max(1, L * 0.006);
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(L * 0.42, L * (0.1 + i * 0.016));
    ctx.lineTo(-L * 0.05, L * (0.13 + i * 0.012));
    ctx.stroke();
  }
  ctx.restore();
  body();
  stroke(ctx, L * 1.4, scale);
  // Плавник.
  ctx.beginPath();
  ctx.moveTo(L * 0.2, L * 0.1);
  ctx.quadraticCurveTo(L * 0.12, L * 0.24, L * 0.02, L * 0.25);
  ctx.quadraticCurveTo(L * 0.08, L * 0.14, L * 0.1, L * 0.1);
  ctx.fillStyle = spec.color;
  ctx.fill();
  stroke(ctx, L * 1.4, scale);
  // Обличчя.
  eye(ctx, L * 0.36, -L * 0.01, L * 0.026);
  blush(ctx, L * 0.32, L * 0.05, L * 0.03);
  if (mouth > 0.05) {
    ctx.beginPath();
    ctx.moveTo(L * 0.5, L * 0.03);
    ctx.quadraticCurveTo(L * 0.42, L * (0.08 + 0.09 * mouth), L * 0.33, L * 0.075);
    ctx.quadraticCurveTo(L * 0.42, L * 0.07, L * 0.5, L * 0.03);
    ctx.fillStyle = '#2A1730';
    ctx.fill();
    ctx.strokeStyle = '#111';
    ctx.lineWidth = Math.max(1.2, L * 0.008);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(L * 0.48, L * 0.05);
  ctx.quadraticCurveTo(L * 0.42, L * 0.09, L * 0.36, L * 0.075);
  ctx.strokeStyle = '#111';
  ctx.lineWidth = Math.max(1.2, L * 0.008);
  ctx.stroke();
}
