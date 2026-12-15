import { CONFIG, KINDS, type Kind, type KindSpec } from './config';
import type { Geo } from './scene';
import { drawSprite, sprite } from './sprites';
import type { Tx } from './types';

/** Категорія за сумою. Для живих транзакцій пороги множаться на CONFIG.LIVE.usdScale. */
export function kindFor(tx: Pick<Tx, 'usd' | 'demo' | 'calf'>): KindSpec {
  if (tx.calf) return KINDS[KINDS.length - 1];
  const k = tx.demo ? 1 : CONFIG.LIVE.usdScale;
  for (let i = KINDS.length - 1; i >= 0; i--) if (tx.usd >= KINDS[i].minUsd * k) return KINDS[i];
  return KINDS[0];
}

export const rand = (a: number, b: number) => a + Math.random() * (b - a);

const B = CONFIG.BEHAVIOR;

/** Вигляд конкретної риби: кольори її виду, перефарбовані під платформу транзакції. */
/** Вигляд риби: колір тіла й (для акули й кита) окремі кольори спини, черева, плавців і зябер. */
export type Look = KindSpec & { back?: string; belly?: string; fin?: string; groove?: string; gill?: string };

/** Золоте вбрання для акули й кита: усе тіло в золоті, спина темніша, черево світліше. */
const GOLD_PARTS = { back: '#E0A21E', belly: '#FFF3C4', fin: '#FFE58A', groove: '#E8B84A', gill: '#B9831A' };

function hexRgb(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Суміш двох кольорів: k = 0 — перший, 1 — другий. */
export function mix(a: string, b: string, k: number): string {
  const x = hexRgb(a);
  const y = hexRgb(b);
  const c = x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0'));
  return `#${c.join('')}`;
}

/** Колір за типом транзакції (старі записи без типу — «інше»). */
export function typeLook(tx: Tx): { color: string; accent: string } {
  return CONFIG.TYPES[tx.type] ?? CONFIG.TYPES.other;
}

function lookFor(spec: KindSpec, tx: Tx): Look {
  const src = typeLook(tx);
  switch (spec.kind) {
    case 'shark':
      // Акула лишається сірою, але відтінена кольором типу транзакції.
      return { ...spec, color: mix(spec.color, src.color, 0.3), back: mix(CONFIG.colors.sharkBack, src.color, 0.5) };
    case 'whale':
      return { ...spec, color: mix(spec.color, src.color, 0.35), back: mix(CONFIG.colors.whaleBack, src.color, 0.5) };
    default:
      return { ...spec, color: src.color, accent: src.accent };
  }
}

export type FishState = 'wander' | 'chase' | 'flee';


/** Бульбашка повітря (у координатах екрана). */
interface Bubble {
  x: number;
  y: number;
  r: number;
  age: number;
  life: number;
  wob: number;
}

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
  /** Щойно припливла з-за краю: ще не повністю в кадрі (не розвертається біля краю). */
  entering = false;
  /** Час у гостях вийшов: пливе за край кадру й там зникає. */
  leaving = false;
  /** Куди відпливає: -1 — ліворуч, 1 — праворуч. */
  exitDir: 1 | -1 = 1;
  /** Скільки вже відпливає (с): якщо довго не може вийти — тихо зникає. */
  leaveT = 0;
  /** Риба з'їдена: швидко зменшується й тьмяніє. */
  eaten = false;
  /** Кольори саме цієї риби (за платформою транзакції). */
  look: Look;
  /** Золота рибка: її не можна з'їсти, вона пливе до гачка Pip. */
  golden = false;
  /** Приманка: куди пливе риба, яку зацікавив гачок Pip (або місце очікування для золотої). */
  lure: { x: number; y: number } | null = null;
  /** Скільки секунд риба вже пливе до приманки. */
  lureT = 0;
  /** Хто з'їв цю рибу: здобич затягує в його пащу. */
  eatenBy: Fish | null = null;
  /** Секунд від останнього укусу (для клацання щелепами й труса головою). */
  biteT = 9;
  /** Наскільки акула відкрила пащу, підпливаючи до здобичі. */
  private jaw = 0;
  /** Висить на гачку: позицію задає риболовля. */
  hooked = false;
  /** Pip уже витягнув рибку. */
  caught = false;
  /** На далекому плані: менша, позаду серпанку, ні з ким не взаємодіє. */
  farK = 0;
  /** Наскільки її заманили в глибину (0 — поруч, 1 — уже на далекому плані): малюємо меншою. */
  sink = 0;
  /** До якого масштабу зменшується, коли sink = 1. */
  sinkTo = 1;
  /** Акулу витягають з води: висить на гачку пащею догори, як звичайна рибка. */
  landing = false;
  /** Китеня: мама, біля якої воно пливе. */
  mother: Fish | null = null;
  /** У зграї китів: за ким пливе й яке місце в строю (1, 2, …). */
  podLead: Fish | null = null;
  podSlot = 0;
  /** Коли кит наступного разу спливе пустити фонтан; чи спливає зараз; затримка фонтана за ватажком. */
  spoutIn = rand(CONFIG.WHALES.spoutFirstSec[0], CONFIG.WHALES.spoutFirstSec[1]);
  surfacing = false;
  spoutDelay = -1;

  /** Висить на гачку ротом догори. Акулу й кита на гачку тримають за пащу, доки не почнуть витягати. */
  get hangs(): boolean {
    return this.hooked && (this.landing || (this.kind !== 'shark' && this.kind !== 'whale'));
  }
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
  /** 0 — ковзає, 1 — активно махає хвостом (цикл «змахи — ковзання»). */
  glideK = 1;
  private bubbles: Bubble[] = [];
  private bubbleIn = rand(1, 5);
  private blinkIn = rand(1, 6);
  private blinkFor = 0;

  constructor(tx: Tx, g: Geo, startAge = 0, near?: { x: number; y: number; dir?: 1 | -1; spread: number }, enter = false) {
    this.tx = tx;
    this.spec = kindFor(tx);
    this.look = lookFor(this.spec, tx);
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
    if (enter && this.kind !== 'plankton') {
      // Припливає з-за краю: із того боку, звідки пливе (мальок у зграю — позаду неї).
      const half = (this.spec.size * g.scale) / 2;
      const from = -this.cruiseDir;
      this.x = from < 0 ? -half - rand(0, 30) * g.scale : g.w + half + rand(0, 30) * g.scale;
      if (!near) this.y = g.waterTop + rand(d0, d1) * g.waterH;
      this.entering = true;
    }
    this.dir = this.cruiseDir;
    this.facing = this.dir;
    const sp = this.cruise(g);
    this.vx = this.kind === 'plankton' ? 0 : this.cruiseDir * sp;
    this.vy = 0;
    this.age = startAge;
    // Наживо потік рідший, тож риби живуть довше, щоб океан не пустів.
    const live = tx.demo ? this.spec.lifeSec : Math.min(this.spec.lifeSec * CONFIG.LIVE.lifeScale, CONFIG.LIVE.maxLifeSec[this.kind]);
    this.life = live * rand(0.85, 1.15);
  }

  /** Час у гостях вийшов: пливе до найближчого краю (або далі, куди й плив) і зникає за ним. */
  leave(g: Geo): void {
    if (this.leaving) return;
    this.leaving = true;
    this.target = null;
    this.state = 'wander';
    this.life = Infinity;
    // Якщо вже пливе в бік ближчого краю чи до краю недалеко — далі тим самим курсом.
    const near: 1 | -1 = this.x < g.w / 2 ? -1 : 1;
    const ahead = this.cruiseDir > 0 ? g.w - this.x : this.x;
    this.exitDir = ahead < g.w * 0.6 ? this.cruiseDir : near;
    this.cruiseDir = this.exitDir;
  }

  /** Повністю за краєм кадру. */
  offscreen(g: Geo): boolean {
    const half = this.size(g) / 2;
    return this.x < -half * 1.1 || this.x > g.w + half * 1.1;
  }

  get kind(): Kind {
    return this.spec.kind;
  }

  get dead(): boolean {
    return this.age >= this.life;
  }

  /** Звичайна швидкість у px/с. */
  cruise(g: Geo): number {
    return this.spec.speed * this.speedK * g.scale * (1 + this.burst * B.burst[this.kind].boost);
  }

  /** Кут, під яким риба висить на гачку: ротом догори й борсається. */
  hangAngle(): number {
    return -Math.PI / 2 + Math.sin(this.age * 18) * 0.35;
  }

  /** Повісити рибу на гачок так, щоб її рот був точно в точці (x, y). */
  hangFrom(x: number, y: number, g: Geo): void {
    const L = this.golden ? this.displaySize(g) : this.size(g);
    // Рот у системі риби (частки довжини): біля кінчика носа.
    const [mx, my] = this.kind === 'ray' && !this.golden ? [0.4, 0.03] : [0.47, 0.045];
    const a = this.hangAngle();
    this.x = x - (mx * Math.cos(a) - my * Math.sin(a)) * L;
    this.y = y - (mx * Math.sin(a) + my * Math.cos(a)) * L;
  }

  /** Точка в системі риби (частки довжини) на екрані — з урахуванням розвороту й нахилу. */
  pointAt(lx: number, ly: number, g: Geo): { x: number; y: number } {
    const L = this.size(g);
    const fs = this.faceScale();
    const p = this.pitch * Math.min(1, Math.abs(fs) / 0.6);
    const x = Math.cos(p) * lx - Math.sin(p) * ly;
    const y = Math.sin(p) * lx + Math.cos(p) * ly;
    return { x: this.x + fs * x * L, y: this.y + this.bob(g) + y * L };
  }

  /** Плавно прибрати рибу (fade out) замість миттєвого зникнення. */
  dismiss(fadeSec: number = CONFIG.FADE_SEC): void {
    this.dismissed = true;
    this.target = null;
    this.life = Math.min(this.life, this.age + fadeSec);
  }

  alpha(): number {
    const f = this.eaten ? (this.eatenBy?.kind === 'shark' ? B.sharkEatSec : B.eatenFadeSec) : CONFIG.FADE_SEC;
    return Math.max(0, Math.min(1, this.age / CONFIG.FADE_SEC, (this.life - this.age) / f));
  }

  size(g: Geo): number {
    return this.spec.size * g.scale * this.grow * (this.tx.calf ? CONFIG.WHALES.calfK : 1);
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
  bob(g: Geo): number {
    if (this.hooked) return 0;
    const amp = B.motion[this.kind].bob * (this.state === 'wander' ? 1 : 0.4);
    return Math.sin(this.age * 1.1 + this.phase) * amp * g.scale;
  }

  /** Рух до бажаної швидкості з плавним поворотом. */
  steer(dvx: number, dvy: number, dt: number, turnRate: number): void {
    const k = Math.min(1, turnRate * dt);
    this.vx += (dvx - this.vx) * k;
    this.vy += (dvy - this.vy) * k;
  }

  /** Оновлює хвилю тіла, розворот, нахил, ривки, бульбашки й кліпання. */
  private animate(dt: number, g: Geo): void {
    const k = this.kind;
    const m = B.motion[k];
    const b = B.burst[k];
    // Дрібні рибки іноді роблять ривок: різко пришвидшуються й так само швидко заспокоюються.
    if (this.state === 'wander' && this.burst <= 0.05 && Math.random() < b.perSec * dt) this.burst = rand(0.6, 1);
    this.burst = Math.max(0, this.burst - dt * b.decay);

    // Цикл «кілька змахів — ковзання»: так плавають риби й скати, а не махають хвостом без зупинки.
    if (m.glide > 0 && this.state === 'wander' && !this.golden) {
      const cyc = 0.5 + 0.5 * Math.sin(this.age * m.glideHz * Math.PI * 2 + this.phase * 2.3);
      const u = Math.max(0, Math.min(1, (cyc - m.glide + 0.15) / 0.3));
      const want = u * u * (3 - 2 * u);
      this.glideK += (want - this.glideK) * Math.min(1, dt * 3);
    } else {
      this.glideK += (1 - this.glideK) * Math.min(1, dt * 3);
    }

    const speed = Math.hypot(this.vx, this.vy);
    const base = Math.max(1, this.spec.speed * g.scale);
    const drive = 0.22 + (speed / base) * 0.55 + this.burst * 0.5;
    const target = this.hooked ? 1.4 : Math.min(1.5, drive * (0.25 + 0.75 * this.glideK));
    this.effort += (target - this.effort) * Math.min(1, dt * 3);
    this.beat += dt * B.beat[k] * (0.35 + this.effort);

    // Ширина риби залежить від того, наскільки вона пливе вбік: розвертаючись, вона повертається
    // до нас носом і на мить стає вужчою. Так розворот виходить плавним, як у справжньої риби.
    // Поки риба пливе в бік, куди дивиться, ширина = частка бокової швидкості; щойно починає
    // гальмувати для розвороту, лишається вузькою, доки не переверне напрям.
    const hx = Math.max(-1, Math.min(1, this.vx / (0.5 * base)));
    const want = this.golden ? this.dir : Math.sign(hx) === this.dir && Math.abs(hx) > 0.16 ? hx : this.dir * 0.16;
    this.facing += (want - this.facing) * Math.min(1, dt * B.faceRate[k]);
    const pitch = Math.max(-0.45, Math.min(0.45, this.vy / (Math.abs(this.vx) + base * 0.25)));
    this.pitch += (pitch - this.pitch) * Math.min(1, dt * B.pitchRate[k]);

    // Кит час від часу видихає бульбашки з дихала; рибки — зрідка одну-дві.
    const L = this.size(g);
    if (k === 'whale' || k === 'fish') {
      this.bubbleIn -= dt;
      if (this.bubbleIn <= 0 && this.alpha() > 0.5) {
        const whale = k === 'whale';
        this.bubbleIn = whale ? rand(0.5, 1.5) * B.whaleBubbleSec : rand(6, 18);
        const n = whale ? 3 + ((Math.random() * 4) | 0) : 1 + ((Math.random() * 2) | 0);
        const fx = whale ? 0.18 : 0.48;
        const fy = whale ? -0.2 : 0.02;
        for (let i = 0; i < n; i++) {
          this.bubbles.push({
            x: this.x + this.faceScale() * fx * L + rand(-3, 3) * g.scale,
            y: this.y + fy * L - i * 7 * g.scale,
            r: (whale ? rand(2.5, 5.5) : rand(1.5, 2.8)) * g.scale,
            age: -i * 0.12,
            life: rand(2.5, 4),
            wob: Math.random() * 6,
          });
        }
      }
    }
    if (this.bubbles.length) {
      for (const bb of this.bubbles) {
        bb.age += dt;
        if (bb.age > 0) {
          bb.y -= (22 + bb.r * 4) * g.scale * dt;
          bb.x += Math.sin(bb.age * 4 + bb.wob) * 10 * g.scale * dt;
        }
      }
      this.bubbles = this.bubbles.filter((bb) => bb.age < bb.life && bb.y > g.waterTop + 4);
    }

    if (this.blinkFor > 0) this.blinkFor -= dt;
    else if ((this.blinkIn -= dt) <= 0) {
      this.blinkFor = 0.13;
      this.blinkIn = rand(2.5, 7);
    }

    this.biteT += dt;
    if (k === 'shark') {
      let want = 0;
      const t = this.target;
      if (this.state === 'chase' && t && !t.dismissed) {
        const d = Math.hypot(t.x - this.mouthX(g), t.y - this.y);
        want = Math.max(0, Math.min(1, 1.25 - d / (L * 0.9)));
      }
      if (this.hooked) want = 0.6;
      // Клац: одразу після укусу паща закрита.
      if (this.biteT < 0.25) want = 0;
      this.jaw += (want - this.jaw) * Math.min(1, dt * (want > this.jaw ? 6 : 22));
    }
  }

  /** Бульбашки малюються окремо, бо вони не прив'язані до риби. */
  drawBubbles(ctx: CanvasRenderingContext2D): void {
    if (!this.bubbles.length) return;
    ctx.strokeStyle = CONFIG.colors.bubble;
    ctx.lineWidth = 1.2;
    for (const bb of this.bubbles) {
      if (bb.age <= 0) continue;
      const a = Math.min(1, bb.age * 3, (bb.life - bb.age) / 0.6);
      ctx.globalAlpha = a * 0.9;
      ctx.beginPath();
      ctx.arc(bb.x, bb.y, bb.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = a * 0.7;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(bb.x - bb.r * 0.35, bb.y - bb.r * 0.35, bb.r * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private anim(): Anim {
    const mouth = this.kind === 'shark' ? this.jaw : this.mouth;
    return { beat: this.beat, effort: this.effort, t: this.age + this.phase, mouth, blink: this.blinkFor > 0 };
  }

  /** Дзеркалення під час розвороту: риба на мить стає «вузькою», а не перевертається миттєво. */
  private faceScale(): number {
    const f = this.facing;
    return Math.abs(f) < 0.14 ? (f < 0 ? -0.14 : 0.14) : f;
  }

  integrate(dt: number, g: Geo): void {
    this.age += dt;
    if (this.kind !== 'plankton' || this.golden) this.animate(dt, g);
    if (this.hooked) return;
    const by = this.eatenBy;
    if (this.eaten && by) {
      const k = Math.min(1, dt * 14);
      this.x += (by.mouthX(g) - this.x) * k;
      this.y += (by.y + by.size(g) * 0.04 - this.y) * k;
      return;
    }
    if (this.cooldown > 0) this.cooldown -= dt;
    this.mouth = Math.max(0, this.mouth - dt * 1.5);
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    const half = this.size(g) / 2;
    if (this.entering && this.x > half && this.x < g.w - half) this.entering = false;
    if (!this.entering && !this.leaving) this.x = Math.max(-half * 0.5, Math.min(g.w + half * 0.5, this.x));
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
    const spec: Look = { ...asKind, color: G.color, accent: G.accent, ...GOLD_PARTS };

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
    if (this.hangs) {
      // Висить на гачку ротом догори й борсається.
      ctx.rotate(this.hangAngle());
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
    if (this.sink <= 0) {
      this.drawHere(ctx, g);
      return;
    }
    // Запливає в глибину: зменшуємо навколо власного центру.
    const k = 1 - (1 - this.sinkTo) * this.sink;
    const y = this.y + this.bob(g);
    ctx.save();
    ctx.translate(this.x, y);
    ctx.scale(k, k);
    ctx.translate(-this.x, -y);
    this.drawHere(ctx, g);
    ctx.restore();
  }

  private drawHere(ctx: CanvasRenderingContext2D, g: Geo): void {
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
      const img = sprite(this.spec.sprite, this.phase / (Math.PI * 2));
      const pulse = 0.75 + 0.25 * Math.sin(this.age * 3 + this.phase);
      if (img) {
        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(x, y);
        drawSprite(ctx, img, size);
        ctx.restore();
        return;
      }
      ctx.fillStyle = this.phase > Math.PI ? this.look.accent : this.look.color;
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
    if (this.hangs) {
      // На гачку риба висить ротом догори й борсається.
      ctx.rotate(this.hangAngle());
    } else ctx.scale(this.faceScale(), 1);
    // Легкий нахил у бік руху по вертикалі; після укусу хижак трусить головою.
    // Після дзеркалення додатний кут так само опускає ніс донизу.
    const shake = this.biteT < 0.6 && this.kind === 'shark' ? Math.sin(this.biteT * 42) * 0.13 * (1 - this.biteT / 0.6) : 0;
    // Під час розвороту (вузька риба) нахил зменшується, інакше стиснуте тіло перекошується.
    const fs = Math.abs(this.faceScale());
    if (!this.hangs) ctx.rotate((this.pitch + shake) * Math.min(1, fs / 0.6));
    const img = sprite(this.spec.sprite, this.phase / (Math.PI * 2));
    if (img) {
      // Спрайт теж «пливе»: легке стискання в такт хвилі.
      const sq = 1 + Math.sin(this.beat) * 0.04 * Math.min(1, this.effort);
      ctx.scale(sq, 2 - sq);
      drawSprite(ctx, img, size);
    } else drawCreature(ctx, this.look, size, g.scale, this.anim());
    ctx.restore();
    this.drawBubbles(ctx);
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

export function drawCreature(ctx: CanvasRenderingContext2D, spec: KindSpec, L: number, scale: number, a: Anim): void {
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

/** Координати в системі хвоста: поворот навколо кореня хвоста (x0 у частках довжини), що слідує за хвилею. */
function tailFrame(L: number, x0: number, y0: number, ang: number) {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  return (x: number, y: number): [number, number] => [(x0 + c * x - s * y) * L, (y0 + s * x + c * y) * L];
}

function drawFishBody(ctx: CanvasRenderingContext2D, spec: KindSpec, L: number, scale: number, a: Anim): void {
  const h = 0.31; // половина висоти тіла в частках довжини
  // Риба махає хвостом убік, тому збоку видно лише легку хвилю, а хвіст звужується й розширюється.
  const amp = spec.kind === 'fry' ? 0.07 : 0.05;
  const bend = (x: number) => waveAt(x, a, amp);
  const P = bentPath(ctx, L, bend);

  // Хвіст продовжує хвилю тіла й додатково хльостає.
  const tx = -0.38;
  ctx.save();
  ctx.translate(tx * L, bend(tx) * L);
  ctx.rotate(waveSlope(tx, a, amp) * 1.6 + Math.sin(a.beat - 1.6) * 0.05 * a.effort);
  ctx.scale(tailSweep(a), 1);
  const spread = 1 + 0.06 * Math.sin(a.beat * 2);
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

/**
 * Хвіст риби чи акули б'є вбік (до нас і від нас), тому збоку він не гнеться вгору-вниз,
 * а то звужується, то розширюється. Повертає горизонтальний масштаб хвостового плавця.
 */
function tailSweep(a: Anim, lag = 1.4): number {
  return 0.45 + 0.55 * Math.abs(Math.cos(a.beat - lag));
}

function drawShark(ctx: CanvasRenderingContext2D, spec: KindSpec, L: number, scale: number, a: Anim): void {
  const C = CONFIG.colors;
  // Акула пливе S-подібною хвилею: голова ледь водить, задня половина й хвіст розмашисто б'ють.
  const amp = 0.065;
  const k = 2.9;
  const bend = (x: number) => waveAt(x, a, amp, k);
  const P = bentPath(ctx, L, bend);
  const fill = (color: string) => {
    ctx.fillStyle = color;
    ctx.fill();
  };

  // Хвіст — одне ціле з тілом: корінь іде за хвилею, лопаті повертаються навколо нього.
  const tx = -0.34;
  const eff = Math.min(1.4, a.effort);
  const T0 = tailFrame(L, tx, bend(tx), waveSlope(tx, a, amp, k) * 1.9 + Math.sin(a.beat - 1.6) * 0.17 * eff);
  // Лопаті гнучкі: кінчики трохи запізнюються за коренем і вигинаються, як справжній плавець.
  const flex = Math.sin(a.beat - 2.5) * 0.05 * eff;
  const T = (x: number, y: number): [number, number] => T0(x, y + flex * (x / 0.25) * (x / 0.25));
  const pt = (x: number, y: number): [number, number] => [x * L, (y + bend(x)) * L];

  // Перший спинний плавець, відкинутий назад, і маленький другий.
  ctx.beginPath();
  P.m(0.13, -0.135);
  P.q(0.05, -0.2, -0.07, -0.34);
  P.q(-0.05, -0.22, -0.08, -0.12);
  ctx.closePath();
  fill((spec as Look).back ?? C.sharkBack);
  stroke(ctx, L, scale);
  ctx.beginPath();
  P.m(-0.2, -0.085);
  P.q(-0.24, -0.11, -0.28, -0.15);
  P.q(-0.27, -0.1, -0.28, -0.06);
  ctx.closePath();
  fill((spec as Look).back ?? C.sharkBack);
  stroke(ctx, L, scale);

  // Черевний і анальний плавці (позаду, під тілом).
  for (const [x0, len] of [[-0.1, 0.05], [-0.24, 0.035]]) {
    ctx.beginPath();
    P.m(x0, 0.055);
    P.q(x0 - 0.04, 0.055 + len * 0.6, x0 - 0.11, 0.06 + len);
    P.q(x0 - 0.09, 0.06 + len * 0.3, x0 - 0.12, 0.04);
    ctx.closePath();
    fill(spec.color);
    stroke(ctx, L * 0.5, scale);
  }

  // Грудний плавець-серп виходить з-під тіла й плавно гойдається навколо кореня (без деформацій).
  ctx.save();
  ctx.translate(L * 0.2, L * (0.075 + bend(0.2)));
  ctx.rotate(Math.sin(a.t * 1.3) * 0.09 + 0.04 + Math.sin(a.beat * 0.5) * 0.06 * Math.min(1.4, a.effort));
  const pec = () => {
    ctx.beginPath();
    ctx.moveTo(0, -L * 0.01);
    ctx.bezierCurveTo(-L * 0.015, L * 0.06, -L * 0.07, L * 0.14, -L * 0.17, L * 0.2);
    ctx.bezierCurveTo(-L * 0.13, L * 0.13, -L * 0.115, L * 0.06, -L * 0.13, -L * 0.01);
    ctx.closePath();
  };
  pec();
  fill(spec.color);
  ctx.save();
  pec();
  ctx.clip();
  ctx.fillStyle = (spec as Look).back ?? C.sharkBack;
  ctx.beginPath();
  ctx.moveTo(0, -L * 0.02);
  ctx.bezierCurveTo(-L * 0.02, L * 0.07, -L * 0.08, L * 0.15, -L * 0.2, L * 0.22);
  ctx.lineTo(-L * 0.06, -L * 0.02);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  pec();
  stroke(ctx, L, scale);
  ctx.restore();

  // Тіло з хвостом одним контуром: загострена морда, масивна голова, тонке стебло й серпоподібний хвіст
  // (верхня лопать більша, як у справжніх акул).
  const jaw = Math.min(1, a.mouth) * 0.05;
  const body = () => {
    ctx.beginPath();
    P.m(0.5, 0.015);
    P.c(0.49, -0.05, 0.42, -0.12, 0.27, -0.135);
    P.c(0.1, -0.155, -0.12, -0.12, -0.25, -0.068);
    ctx.bezierCurveTo(...pt(-0.3, -0.048), ...T(0.015, -0.03), ...T(-0.01, -0.028));
    // Верхня лопать.
    ctx.bezierCurveTo(...T(-0.07, -0.06), ...T(-0.17, -0.17), ...T(-0.245, -0.27));
    ctx.quadraticCurveTo(...T(-0.268, -0.292), ...T(-0.258, -0.25));
    ctx.bezierCurveTo(...T(-0.205, -0.14), ...T(-0.155, -0.05), ...T(-0.125, -0.004));
    // Нижня лопать.
    ctx.bezierCurveTo(...T(-0.148, 0.03), ...T(-0.17, 0.08), ...T(-0.188, 0.13));
    ctx.quadraticCurveTo(...T(-0.196, 0.155), ...T(-0.168, 0.142));
    ctx.bezierCurveTo(...T(-0.1, 0.09), ...T(-0.04, 0.045), ...T(-0.01, 0.028));
    ctx.bezierCurveTo(...T(0.015, 0.03), ...pt(-0.3, 0.045), ...pt(-0.24, 0.06));
    P.c(-0.1, 0.095, 0.05, 0.125, 0.24, 0.115 + jaw * 0.4);
    P.c(0.36, 0.11 + jaw, 0.45, 0.075 + jaw, 0.5, 0.015);
    ctx.closePath();
  };
  body();
  fill(spec.color);
  ctx.save();
  body();
  ctx.clip();
  // Темна спина з м'якою межею й білий живіт (контрзатінення, як у справжніх акул).
  ctx.fillStyle = (spec as Look).back ?? C.sharkBack;
  ctx.beginPath();
  P.m(0.55, -0.02);
  P.q(0.3, -0.06, 0.05, -0.055);
  P.q(-0.2, -0.04, -0.3, -0.014);
  ctx.quadraticCurveTo(...T(0.02, -0.006), ...T(-0.02, -0.004));
  ctx.lineTo(...T(-0.14, 0.004));
  ctx.lineTo(...T(-0.45, 0.004));
  ctx.lineTo(...T(-0.45, -0.45));
  P.l(0.55, -0.45);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = (spec as Look).belly ?? C.sharkBelly;
  ctx.beginPath();
  P.m(0.52, 0.035);
  P.q(0.42, 0.03, 0.34, 0.05);
  // Зубчаста межа живота — характерна деталь.
  for (let i = 0; i < 6; i++) {
    const x = 0.3 - i * 0.09;
    P.q(x - 0.02, 0.035 + (i % 2) * 0.012, x - 0.045, 0.055 - i * 0.004);
  }
  P.l(-0.26, 0.2);
  P.l(0.55, 0.2);
  ctx.closePath();
  ctx.fill();
  // Відблиск на спині.
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = L * 0.014;
  ctx.beginPath();
  P.m(0.36, -0.1);
  P.q(0.15, -0.13, -0.08, -0.1);
  ctx.stroke();
  // Хвіст: тонкі промені в лопатях, темніша задня кромка й відблиск на передньому краї верхньої лопаті.
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(20, 28, 40, 0.22)';
  ctx.lineWidth = Math.max(0.8, L * 0.006);
  for (const [ex, ey] of [[-0.2, -0.2], [-0.17, -0.13], [-0.145, -0.07], [-0.15, 0.06], [-0.165, 0.1]]) {
    ctx.beginPath();
    ctx.moveTo(...T(-0.03, ey * 0.12));
    ctx.quadraticCurveTo(...T(ex * 0.55, ey * 0.55), ...T(ex, ey));
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(20, 28, 40, 0.28)';
  ctx.lineWidth = Math.max(1, L * 0.018);
  ctx.beginPath();
  ctx.moveTo(...T(-0.25, -0.255));
  ctx.bezierCurveTo(...T(-0.2, -0.14), ...T(-0.155, -0.05), ...T(-0.128, -0.006));
  ctx.bezierCurveTo(...T(-0.148, 0.03), ...T(-0.17, 0.08), ...T(-0.18, 0.125));
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
  ctx.lineWidth = Math.max(1, L * 0.01);
  ctx.beginPath();
  ctx.moveTo(...T(-0.03, -0.045));
  ctx.bezierCurveTo(...T(-0.08, -0.07), ...T(-0.16, -0.16), ...T(-0.225, -0.24));
  ctx.stroke();
  ctx.restore();
  body();
  stroke(ctx, L, scale);

  // Зяброві щілини: п'ять дуг, ледь «дихають».
  const gill = 0.005 * Math.sin(a.t * 3);
  ctx.strokeStyle = (spec as Look).gill ?? C.sharkGill;
  ctx.lineWidth = Math.max(1, L * 0.009);
  ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const gx = 0.25 - i * 0.022;
    ctx.beginPath();
    P.m(gx, -0.045 + i * 0.002);
    P.q(gx - 0.018 - gill, 0.0, gx - 0.004, 0.05 - i * 0.002);
    ctx.stroke();
  }

  // Ніздря, око з відблиском і бровою.
  ctx.fillStyle = '#2E3640';
  ctx.beginPath();
  ctx.ellipse(L * 0.455, L * (-0.01 + bend(0.455)), L * 0.009, L * 0.005, -0.3, 0, Math.PI * 2);
  ctx.fill();
  const ex = 0.36;
  const ey = -0.05 + bend(ex);
  if (a.blink) {
    ctx.beginPath();
    ctx.moveTo(L * (ex - 0.025), L * ey);
    ctx.lineTo(L * (ex + 0.025), L * ey);
    ctx.strokeStyle = '#111';
    ctx.lineWidth = Math.max(1.2, L * 0.012);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(L * ex, L * ey, L * 0.03, 0, Math.PI * 2);
    ctx.fill();
    eye(ctx, L * (ex + 0.004), L * ey, L * 0.024);
  }
  blush(ctx, L * 0.3, L * (0.03 + bend(0.3)), L * 0.022);

  // Паща: усмішка з рядом зубів; коли акула женеться — відкривається.
  const my = (x: number) => 0.065 + (0.5 - x) * 0.06;
  if (jaw > 0.008) {
    ctx.beginPath();
    P.m(0.48, 0.045);
    P.q(0.4, 0.06 + jaw * 2, 0.31, my(0.31) + 0.005);
    P.q(0.4, 0.06, 0.48, 0.045);
    ctx.closePath();
    ctx.fillStyle = '#3A1E24';
    ctx.fill();
  }
  ctx.beginPath();
  P.m(0.48, 0.045);
  P.q(0.4, 0.07, 0.31, my(0.31));
  ctx.strokeStyle = '#111';
  ctx.lineWidth = Math.max(1.2, L * 0.011);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 5; i++) {
    const x = 0.455 - i * 0.03;
    const y = 0.052 + i * 0.006;
    ctx.beginPath();
    P.m(x, y);
    P.l(x - 0.012, y + 0.018 + jaw * 0.3);
    P.l(x - 0.024, y + 0.002);
    ctx.closePath();
    ctx.fill();
  }
}

function drawWhale(ctx: CanvasRenderingContext2D, spec: KindSpec, L: number, scale: number, a: Anim): void {
  const C = CONFIG.colors;
  // Кит б'є хвостом угору-вниз: збоку добре видно, як тіло гнеться хвилею.
  const amp = 0.08;
  const bend = (x: number) => waveAt(x, a, amp, 2);
  const P = bentPath(ctx, L, bend);
  const mouth = a.mouth;
  const fill = (color: string) => {
    ctx.fillStyle = color;
    ctx.fill();
  };

  // Хвостові лопаті — одне ціле з тілом; корінь іде за хвилею, лопаті б'ють навколо нього.
  const tx = -0.39;
  const kick = waveSlope(tx, a, amp, 2) * 2.2 + Math.sin(a.beat - 1.3) * 0.15 * a.effort;
  const T = tailFrame(L, tx, bend(tx), kick);
  const pt = (x: number, y: number): [number, number] => [x * L, (y + bend(x)) * L];

  // Маленький спинний плавець.
  ctx.beginPath();
  P.m(-0.1, -0.15);
  P.q(-0.17, -0.2, -0.24, -0.205);
  P.q(-0.2, -0.16, -0.22, -0.12);
  ctx.closePath();
  fill((spec as Look).back ?? C.whaleBack);
  stroke(ctx, L * 1.4, scale);

  // Довгий грудний плавець, як у горбатого кита: виходить з-під тіла, гребе повільно навколо кореня.
  ctx.save();
  ctx.translate(L * 0.2, L * (0.13 + bend(0.2)));
  ctx.rotate(-0.42 + Math.sin(a.t * 0.8) * 0.12);
  const fin = () => {
    ctx.beginPath();
    ctx.moveTo(L * 0.035, -L * 0.02);
    // Передній край із м'якими горбиками.
    ctx.quadraticCurveTo(L * 0.01, L * 0.025, -L * 0.04, L * 0.04);
    ctx.quadraticCurveTo(-L * 0.07, L * 0.065, -L * 0.1, L * 0.065);
    ctx.quadraticCurveTo(-L * 0.135, L * 0.085, -L * 0.17, L * 0.085);
    ctx.quadraticCurveTo(-L * 0.215, L * 0.1, -L * 0.25, L * 0.09);
    // Заокруглений кінчик і рівний задній край.
    ctx.quadraticCurveTo(-L * 0.27, L * 0.075, -L * 0.245, L * 0.06);
    ctx.bezierCurveTo(-L * 0.17, L * 0.035, -L * 0.08, L * 0.0, -L * 0.04, -L * 0.03);
    ctx.closePath();
  };
  fin();
  fill(spec.color);
  ctx.save();
  fin();
  ctx.clip();
  ctx.fillStyle = (spec as Look).fin ?? C.whaleFin;
  ctx.beginPath();
  ctx.moveTo(L * 0.04, L * 0.0);
  ctx.quadraticCurveTo(-L * 0.12, L * 0.11, -L * 0.28, L * 0.1);
  ctx.lineTo(-L * 0.28, L * 0.2);
  ctx.lineTo(L * 0.04, L * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  fin();
  stroke(ctx, L * 1.4, scale);
  ctx.restore();

  // Тіло з хвостом одним контуром: велика округла голова плавно звужується в стебло й лопаті з вирізом.
  // Ледь «дихає».
  const breath = 1 + 0.018 * Math.sin(a.t * 1.1);
  const body = () => {
    ctx.beginPath();
    P.m(0.5, 0.01);
    P.c(0.5, -0.12 * breath, 0.4, -0.2 * breath, 0.22, -0.2 * breath);
    P.c(0.02, -0.2 * breath, -0.18, -0.15, -0.31, -0.072);
    ctx.bezierCurveTo(...pt(-0.36, -0.04), ...T(0.03, -0.024), ...T(0, -0.022));
    // Верхня лопать.
    ctx.bezierCurveTo(...T(-0.05, -0.03), ...T(-0.1, -0.085), ...T(-0.17, -0.13));
    ctx.quadraticCurveTo(...T(-0.21, -0.152), ...T(-0.196, -0.106));
    ctx.quadraticCurveTo(...T(-0.168, -0.04), ...T(-0.14, 0));
    // Нижня лопать.
    ctx.quadraticCurveTo(...T(-0.168, 0.04), ...T(-0.196, 0.106));
    ctx.quadraticCurveTo(...T(-0.21, 0.152), ...T(-0.17, 0.13));
    ctx.bezierCurveTo(...T(-0.1, 0.085), ...T(-0.05, 0.03), ...T(0, 0.022));
    ctx.bezierCurveTo(...T(0.03, 0.024), ...pt(-0.36, 0.05), ...pt(-0.3, 0.075));
    P.c(-0.15, 0.13, 0.0, 0.185 * breath, 0.2, 0.185 * breath);
    P.c(0.4, 0.185 * breath, 0.5, 0.11, 0.5, 0.01);
    ctx.closePath();
  };
  body();
  fill(spec.color);
  ctx.save();
  body();
  ctx.clip();
  // Темніша спина.
  ctx.fillStyle = (spec as Look).back ?? C.whaleBack;
  ctx.beginPath();
  P.m(0.55, -0.07);
  P.q(0.25, -0.1, -0.05, -0.07);
  P.q(-0.25, -0.04, -0.34, -0.012);
  ctx.quadraticCurveTo(...T(0.02, -0.004), ...T(-0.02, -0.002));
  ctx.lineTo(...T(-0.4, -0.002));
  ctx.lineTo(...T(-0.4, -0.4));
  P.l(0.55, -0.4);
  ctx.closePath();
  ctx.fill();
  // Світле горло й живіт із борозенками.
  ctx.fillStyle = (spec as Look).belly ?? C.whaleBelly;
  ctx.beginPath();
  P.m(0.52, 0.05);
  P.q(0.3, 0.085, 0.05, 0.1);
  P.q(-0.15, 0.1, -0.3, 0.06);
  P.l(-0.3, 0.3);
  P.l(0.55, 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = (spec as Look).groove ?? C.whaleGroove;
  ctx.lineWidth = Math.max(1, L * 0.006);
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const y0 = 0.085 + i * 0.016;
    ctx.beginPath();
    P.m(0.46 - i * 0.012, y0);
    P.q(0.25, y0 + 0.02, 0.0 + i * 0.01, y0 + 0.012 - i * 0.004);
    ctx.stroke();
  }
  // Цятки й «наросты» на голові та спині.
  ctx.fillStyle = 'rgba(230, 236, 255, 0.55)';
  for (const [sx, sy, r] of [[0.4, -0.1, 0.012], [0.44, -0.06, 0.009], [0.36, -0.14, 0.008], [0.06, -0.15, 0.01], [-0.06, -0.13, 0.007], [0.15, -0.17, 0.007]]) {
    ctx.beginPath();
    ctx.arc(L * sx, L * (sy + bend(sx)), L * r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Відблиск на спині.
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = L * 0.012;
  ctx.beginPath();
  P.m(0.38, -0.15);
  P.q(0.22, -0.19, 0.02, -0.17);
  ctx.stroke();
  ctx.restore();
  body();
  stroke(ctx, L * 1.4, scale);

  // Дихало.
  ctx.fillStyle = '#1E2552';
  ctx.beginPath();
  ctx.ellipse(L * 0.18, L * (-0.193 + bend(0.18)), L * 0.016, L * 0.006, 0, 0, Math.PI * 2);
  ctx.fill();

  // Око з бровою, рум'янець.
  const ex = 0.33;
  const ey = 0.02 + bend(ex);
  if (a.blink) {
    ctx.beginPath();
    ctx.moveTo(L * (ex - 0.02), L * ey);
    ctx.quadraticCurveTo(L * ex, L * (ey + 0.012), L * (ex + 0.02), L * ey);
    ctx.strokeStyle = '#111';
    ctx.lineWidth = Math.max(1.2, L * 0.008);
    ctx.stroke();
  } else {
    eye(ctx, L * ex, L * ey, L * 0.024);
  }
  ctx.beginPath();
  ctx.moveTo(L * (ex - 0.028), L * (ey - 0.034));
  ctx.quadraticCurveTo(L * ex, L * (ey - 0.046), L * (ex + 0.028), L * (ey - 0.032));
  ctx.strokeStyle = 'rgba(17,17,17,0.55)';
  ctx.lineWidth = Math.max(1, L * 0.006);
  ctx.stroke();
  blush(ctx, L * 0.29, L * (0.065 + bend(0.29)), L * 0.028);

  // Довгий рот-усмішка; коли кит ковтає — широко відкривається.
  if (mouth > 0.05) {
    ctx.beginPath();
    P.m(0.5, 0.03);
    P.q(0.42, 0.09 + 0.1 * mouth, 0.25, 0.085);
    P.q(0.4, 0.065, 0.5, 0.03);
    ctx.closePath();
    ctx.fillStyle = '#2A1730';
    ctx.fill();
    ctx.strokeStyle = '#111';
    ctx.lineWidth = Math.max(1.2, L * 0.008);
    ctx.stroke();
  }
  ctx.beginPath();
  P.m(0.495, 0.035);
  P.q(0.4, 0.075, 0.26, 0.07);
  P.q(0.235, 0.068, 0.225, 0.055);
  ctx.strokeStyle = '#111';
  ctx.lineWidth = Math.max(1.2, L * 0.009);
  ctx.stroke();

}
