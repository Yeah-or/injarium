// Океан: зберігає риб, просторову сітку й поведінку (зграї, втеча, полювання, кити).
import { fx } from './fx';
import { CONFIG, KINDS, type Kind } from './config';
import { Fish, kindFor, rand } from './fish';
import type { Geo } from './scene';
import type { Tx } from './types';

const B = CONFIG.BEHAVIOR;
const RANK: Record<Kind, number> = Object.fromEntries(KINDS.map((k, i) => [k.kind, i])) as Record<Kind, number>;
const SHARK = RANK.shark;
const U = CONFIG.INTERACT;

/** Крихта корму, яку кинув глядач. */
interface Crumb {
  x: number;
  y: number;
  age: number;
  life: number;
  wob: number;
  eaten: boolean;
}

/** Місце, де глядач різко махнув мишею чи пальцем: риби поруч кидаються врозтіч. */
interface Scare {
  x: number;
  y: number;
  age: number;
}

/** Проста просторова сітка: пошук сусідів без перебору всіх пар. */
class Grid {
  private cell = 120;
  private cols = 1;
  private rows = 1;
  private cells: Fish[][] = [];

  rebuild(g: Geo, fish: Iterable<Fish>): void {
    this.cell = Math.max(40, B.gridCell * g.scale);
    this.cols = Math.max(1, Math.ceil(g.w / this.cell) + 2);
    this.rows = Math.max(1, Math.ceil(g.h / this.cell) + 2);
    const n = this.cols * this.rows;
    while (this.cells.length < n) this.cells.push([]);
    for (let i = 0; i < n; i++) this.cells[i].length = 0;
    for (const f of fish) this.cells[this.index(f.x, f.y)].push(f);
  }

  private index(x: number, y: number): number {
    const cx = Math.max(0, Math.min(this.cols - 1, Math.floor(x / this.cell) + 1));
    const cy = Math.max(0, Math.min(this.rows - 1, Math.floor(y / this.cell) + 1));
    return cy * this.cols + cx;
  }

  /** Викликає cb для кожної риби в квадраті навколо (x, y) з напівстороною r. */
  near(x: number, y: number, r: number, cb: (f: Fish) => void): void {
    const x0 = Math.max(0, Math.floor((x - r) / this.cell) + 1);
    const x1 = Math.min(this.cols - 1, Math.floor((x + r) / this.cell) + 1);
    const y0 = Math.max(0, Math.floor((y - r) / this.cell) + 1);
    const y1 = Math.min(this.rows - 1, Math.floor((y + r) / this.cell) + 1);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const arr = this.cells[cy * this.cols + cx];
        for (let i = 0; i < arr.length; i++) cb(arr[i]);
      }
    }
  }
}

export interface OceanEvents {
  /** Кит з'явився (не під час початкового наповнення). */
  onWhale?: (f: Fish) => void;
  /** З'явилася золота рибка. */
  onGolden?: (f: Fish) => void;
  /** Кити зібралися в зграю (скільки їх). */
  onPod?: (n: number) => void;
}

export class Ocean {
  /** Риби за категоріями (індекс = ранг у KINDS). */
  readonly buckets: Fish[][] = KINDS.map(() => []);
  private grid = new Grid();
  /** Частка від CONFIG.LIMITS (знижується на слабких пристроях). */
  limitK = 1;
  /** Найбільша зграя зараз (залежить від кількості риб). */
  schoolMax: number = B.school.minSize;
  active: Fish[] = [];
  /** Скільки риб (без планктону) з'їли хижаки за сесію. */
  eatenFish = 0;
  /** Скільки цяток планктону з'їли. */
  eatenPlankton = 0;
  /** Скільки разів кити ковтнули хмару планктону. */
  whaleGulps = 0;
  /** Скільки разів кити пускали фонтан; скільки китів зараз у зграї. */
  spouts = 0;
  podSize = 0;
  /** Скільки транзакцій-риб прийшло за сесію. */
  spawned = 0;
  events: OceanEvents = {};
  /** Риб забагато — акули голодні. */
  frenzy = false;
  /** Останній розмір сцени (для відпливання зайвих риб під час add). */
  private geo: Geo | null = null;
  /** Корм від глядача й місця, де він налякав рибу. */
  crumbs: Crumb[] = [];
  private scares: Scare[] = [];
  /** Коли рибка востаннє з'їла крихту (час життя рибки): після цього кілька миттєвостей не їсть. */
  private snacked = new WeakMap<Fish, number>();

  /** Кинути жменьку корму в точку (x, y). */
  feed(x: number, y: number, g: Geo): void {
    const s = g.scale;
    const y0 = Math.max(g.waterTop + 6 * s, y);
    for (let i = 0; i < U.crumbs; i++) {
      this.crumbs.push({ x: x + rand(-1, 1) * U.crumbSpread * s, y: y0 + rand(-0.6, 0.6) * U.crumbSpread * s, age: -i * U.crumbStagger, life: rand(0.8, 1.2) * U.crumbLifeSec, wob: Math.random() * 6, eaten: false });
    }
    if (this.crumbs.length > U.maxCrumbs) this.crumbs.splice(0, this.crumbs.length - U.maxCrumbs);
    if (y0 - g.waterTop < 30 * s) fx.splash(x, g.waterTop, s, 0.35);
    else fx.bubbles(x, y0, 3, s);
  }

  /** Різкий рух у точці (x, y): риби поруч тікають. */
  scare(x: number, y: number): void {
    this.scares.push({ x, y, age: 0 });
    if (this.scares.length > 12) this.scares.shift();
  }

  /** Крихти корму: повільно тонуть і погойдуються. */
  drawCrumbs(ctx: CanvasRenderingContext2D, g: Geo): void {
    if (!this.crumbs.length) return;
    const s = g.scale;
    const r = U.crumbSize * s;
    ctx.lineWidth = Math.max(1, 1.1 * s);
    ctx.strokeStyle = CONFIG.outline.color;
    for (const c of this.crumbs) {
      if (c.age < 0 || c.eaten) continue;
      ctx.globalAlpha = Math.min(1, c.age * 4, (c.life - c.age) / 1.5);
      ctx.fillStyle = CONFIG.colors.crumb;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, r, r * 0.8, c.wob, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath();
      ctx.arc(c.x - r * 0.3, c.y - r * 0.3, r * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private updateCrumbs(dt: number, g: Geo): void {
    const s = g.scale;
    for (const c of this.crumbs) {
      c.age += dt;
      if (c.age <= 0) continue;
      if (c.y < g.h - 20 * s) {
        c.y += U.crumbSinkSpeed * s * dt;
        c.x += Math.sin(c.age * 2.2 + c.wob) * 8 * s * dt;
      }
    }
    this.crumbs = this.crumbs.filter((c) => !c.eaten && c.age < c.life);
    for (const sc of this.scares) sc.age += dt;
    this.scares = this.scares.filter((sc) => sc.age < U.scareSec);
  }

  /** Найближча крихта в радіусі для рибки, що хоче поїсти. */
  private nearestCrumb(f: Fish, g: Geo): Crumb | null {
    const r = U.smellRadius * g.scale;
    let best: Crumb | null = null;
    let bestD = r * r;
    for (const c of this.crumbs) {
      if (c.age < 0 || c.eaten) continue;
      const dx = c.x - f.x;
      const dy = c.y - f.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD) {
        bestD = d2;
        best = c;
      }
    }
    return best;
  }

  /** Свіжий переляк поруч з рибою. */
  private scareNear(f: Fish, g: Geo): Scare | null {
    const r = U.scareRadius * g.scale;
    for (const sc of this.scares) {
      const dx = f.x - sc.x;
      const dy = f.y - sc.y;
      if (dx * dx + dy * dy < r * r) return sc;
    }
    return null;
  }

  /** Сусіди в радіусі (для риболовлі). */
  nearby(x: number, y: number, r: number, cb: (f: Fish) => void): void {
    this.grid.near(x, y, r, cb);
  }
  /** Центри хмар планктону (частки ширини й висоти води); повільно дрейфують і зникають. */
  private clouds: { x: number; y: number; vx: number; vy: number; ttl: number }[] = [];

  private updateClouds(dt: number): void {
    const c = B.planktonCloud;
    for (const cl of this.clouds) {
      cl.ttl -= dt;
      cl.x += cl.vx * dt;
      cl.y += cl.vy * dt;
    }
    this.clouds = this.clouds.filter((cl) => cl.ttl > 0 && cl.x > 0.03 && cl.x < 0.97 && cl.y > 0.05 && cl.y < 0.95);
    while (this.clouds.length < c.count) {
      this.clouds.push({
        x: rand(0.08, 0.92),
        y: rand(0.08, 0.92),
        vx: rand(-0.004, 0.004),
        vy: rand(-0.003, 0.003),
        ttl: rand(c.lifeSec * 0.6, c.lifeSec * 1.4),
      });
    }
  }

  get count(): number {
    let n = 0;
    for (const b of this.buckets) n += b.length;
    return n;
  }

  /** Робить рибку золотою вже після появи (угода, для якої щойно знайшли гарний хеш транзакції). */
  promote(f: Fish): boolean {
    if (f.dismissed || f.caught || f.eaten || f.golden) return false;
    f.golden = true;
    f.life = Infinity;
    // Золоту рибку не відпускаємо за край: вона чекає на Pip.
    f.leaving = false;
    this.events.onGolden?.(f);
    return true;
  }

  /** Мешканці далекого плану (позаду, крізь серпанок). */
  readonly far: Fish[] = [];

  /** Чи океан уже майже повний — тоді нові пропливають на далекому плані. */
  private crowded(): boolean {
    let n = 0;
    for (let r = 1; r < this.buckets.length; r++) for (const f of this.buckets[r]) if (!f.dismissed && !f.leaving) n++;
    return n >= CONFIG.LIMITS.others * this.limitK * CONFIG.FAR.crowdAt;
  }

  add(tx: Tx, g: Geo, opts: { startAge?: number; silent?: boolean; golden?: boolean } = {}): Fish {
    const kind = kindFor(tx).kind;
    if (kind !== 'plankton' && !tx.calf && !opts.golden && opts.startAge === undefined && this.far.length < CONFIG.FAR.max * this.limitK && this.crowded()) {
      // Океан повний: ця істота пропливе позаду, на далекому плані.
      const f = new Fish(tx, g, 0, undefined, true);
      const [k0, k1] = CONFIG.FAR.scale;
      f.farK = k0 + Math.random() * (k1 - k0);
      f.y = g.waterTop + (0.12 + Math.random() * 0.7) * g.waterH;
      f.life = Infinity;
      f.leaving = true;
      f.exitDir = f.cruiseDir;
      this.far.push(f);
      this.spawned++;
      if (kind === 'whale' && !opts.silent) this.events.onWhale?.(f);
      return f;
    }
    let near: ConstructorParameters<typeof Fish>[3];
    if (kind === 'fry' && Math.random() < B.school.joinChance) {
      const mate = this.randomAlive(RANK.fry);
      if (mate && this.schoolSize(mate, g) < this.schoolMax) near = { x: mate.x, y: mate.y, dir: mate.cruiseDir, spread: B.school.spawnSpread * g.scale };
    } else if (kind === 'plankton' && Math.random() < B.planktonCloud.joinChance) {
      const c = this.clouds[(Math.random() * this.clouds.length) | 0];
      if (c) near = { x: c.x * g.w, y: g.waterTop + c.y * g.waterH, spread: B.planktonCloud.spread * g.scale };
    }
    // Нові мешканці припливають з-за краю; ті, що вже були на старті (розігрів), — одразу в кадрі.
    const f = new Fish(tx, g, opts.startAge ?? 0, opts.golden ? undefined : near, opts.startAge === undefined);
    if (opts.golden) {
      f.golden = true;
      // Золота рибка живе, доки Pip її не витягне.
      f.life = Infinity;
    }
    this.buckets[f.rank].push(f);
    if (kind !== 'plankton') this.spawned++;
    this.enforceLimits();
    if (kind === 'whale' && !tx.calf && !opts.silent && !f.golden) this.events.onWhale?.(f);
    if (f.golden) this.events.onGolden?.(f);
    return f;
  }

  private randomAlive(rank: number): Fish | null {
    const b = this.buckets[rank];
    for (let tries = 0; tries < 4 && b.length; tries++) {
      const f = b[(Math.random() * b.length) | 0];
      if (!f.dismissed) return f;
    }
    return null;
  }

  /** Скільки мальків поруч із f (разом із ним) — розмір його зграї. */
  private schoolSize(f: Fish, g: Geo): number {
    const r = B.school.radius * g.scale;
    let n = 0;
    for (const o of this.buckets[RANK.fry]) {
      if (o.dismissed) continue;
      const dx = o.x - f.x;
      const dy = o.y - f.y;
      if (dx * dx + dy * dy <= r * r) n++;
    }
    return n;
  }

  /** Прибирає найстаріших дрібних, якщо перевищено ліміти. Акули й кити не зникають через ліміт. */
  private enforceLimits(): void {
    const plankton = this.buckets[0].filter((f) => !f.dismissed && !f.golden && !f.lure && !f.hooked);
    for (let i = 0; i < plankton.length - Math.round(CONFIG.LIMITS.plankton * this.limitK); i++) plankton[i].dismiss();

    let others = 0;
    for (let r = 1; r < this.buckets.length; r++) for (const f of this.buckets[r]) if (!f.dismissed && !f.leaving) others++;
    let excess = others - Math.round(CONFIG.LIMITS.others * this.limitK);
    for (let r = 1; r < SHARK && excess > 0; r++) {
      for (const f of this.buckets[r]) {
        if (excess <= 0) break;
        if (f.dismissed || f.leaving || f.golden || f.lure || f.hooked) continue;
        // Зайві не зникають, а відпливають; якщо риб занадто багато — тануть, щоб не гальмувати.
        if (excess > B.leaveOverflow) f.dismiss();
        else if (this.geo) f.leave(this.geo);
        else f.dismiss();
        excess--;
      }
    }
  }

  /** Перерахунок позицій після зміни розміру екрана. */
  resize(from: Geo, to: Geo): void {
    for (const b of this.buckets) {
      for (const f of b) {
        f.x = (f.x / from.w) * to.w;
        f.y = to.waterTop + ((f.y - from.waterTop) / from.waterH) * to.waterH;
      }
    }
  }

  /** Далекий план: пливуть повільно через увесь екран і зникають за краєм. */
  private updateFar(dt: number, g: Geo): void {
    for (let i = this.far.length - 1; i >= 0; i--) {
      const f = this.far[i];
      const cruise = f.cruise(g) * CONFIG.FAR.speedK;
      f.steer(f.exitDir * cruise, Math.sin(f.age * 0.4 + f.phase) * cruise * 0.15, dt, 1);
      f.integrate(dt, g);
      if (!f.entering && f.offscreen(g)) this.far.splice(i, 1);
    }
  }

  /** Малює далекий план: менші істоти, масштабовані навколо своєї позиції. */
  drawFar(ctx: CanvasRenderingContext2D, g: Geo): void {
    for (const f of this.far) {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.scale(f.farK, f.farK);
      ctx.translate(-f.x, -f.y);
      f.draw(ctx, g);
      ctx.restore();
    }
  }

  update(dt: number, g: Geo): void {
    this.geo = g;
    this.updateFar(dt, g);
    this.updateClouds(dt);
    this.updateCrumbs(dt, g);
    this.active.length = 0;
    for (const b of this.buckets) for (const f of b) if (!f.dismissed) this.active.push(f);
    this.grid.rebuild(g, this.active);
    this.updatePods(g);
    let crowd = 0;
    for (let r = 1; r <= 3; r++) for (const f of this.buckets[r]) if (!f.dismissed) crowd++;
    this.frenzy = crowd > CONFIG.LIMITS.others * this.limitK * B.frenzy.at;
    let fish = 0;
    for (let r = 1; r < this.buckets.length; r++) fish += this.buckets[r].length;
    this.schoolMax = Math.min(B.school.maxSize, B.school.minSize + Math.floor(fish / B.school.fishPerMember));

    for (const b of this.buckets) {
      for (const f of b) {
        // Час у гостях вийшов — пливе за край (планктон, як і раніше, просто тане).
        if (!f.leaving && !f.dismissed && !f.golden && !f.eaten && !f.hooked && !f.lure && f.kind !== 'plankton' && f.age >= f.life - CONFIG.FADE_SEC) f.leave(g);
        if (f.leaving) {
          f.leaveT += dt;
          if (f.offscreen(g)) f.life = f.age;
          else if (f.leaveT > B.leaveMaxSec && !f.dismissed) f.dismiss();
        }
        if (!f.dismissed) this.think(f, dt, g);
        f.integrate(dt, g);
      }
    }

    for (const b of this.buckets) {
      let j = 0;
      for (const f of b) if (!f.dead) b[j++] = f;
      b.length = j;
    }
  }

  // ---------- Поведінка однієї риби ----------

  private think(f: Fish, dt: number, g: Geo): void {
    const s = g.scale;
    const cruise = f.cruise(g);

    if (f.hooked || f.caught) return;
    if (f.lure || f.golden) {
      const tgt = f.lure;
      if (tgt) {
        const dx = tgt.x - f.x;
        const dy = tgt.y - f.y;
        const d = Math.hypot(dx, dy) || 1;
        const sp = Math.max(CONFIG.GOLDEN.swimSpeed * s, cruise * 1.3) * Math.min(1, d / (40 * s));
        // Біля цілі неквапливо кружляє.
        const swirl = d < 50 * s ? 18 * s : 0;
        f.steer((dx / d) * sp + Math.cos(f.age * 1.3 + f.phase) * swirl, (dy / d) * sp + Math.sin(f.age * 1.3 + f.phase) * swirl * 0.5, dt, Math.max(1.5, B.motion[f.kind].turn * 2));
        if (Math.abs(dx) > 4) f.cruiseDir = dx > 0 ? 1 : -1;
      }
      return;
    }

    if (f.kind === 'plankton') {
      // Повільний дрейф.
      f.steer(Math.sin(f.age * 0.7 + f.phase) * cruise, Math.cos(f.age * 0.5 + f.phase) * cruise * 0.4, dt, 1);
      return;
    }

    const m = B.motion[f.kind];
    const half = f.size(g) / 2;
    const [d0, d1] = f.spec.depth;
    const zTop = g.waterTop + d0 * g.waterH;
    const zBot = g.waterTop + d1 * g.waterH;

    // Відпливає за край: не полює й не тримається зграї, лише тікає від хижака.
    if (f.leaving) {
      const pr = this.nearestPredator(f, g);
      let dvy = Math.sin(f.age * m.meanderHz * Math.PI * 2 + f.phase) * cruise * m.meander;
      if (f.y < zTop) dvy += cruise * 0.5;
      else if (f.y > zBot) dvy -= cruise * 0.5;
      if (pr) dvy += (f.y >= pr.y ? 1 : -1) * cruise;
      f.steer(f.exitDir * cruise * B.leaveSpeed, dvy, dt, m.turn * 1.5);
      return;
    }

    if (f.kind === 'whale') {
      const v = this.whaleSocial(f, dt, g, cruise);
      if (v) {
        f.steer(v.vx, v.vy, dt, m.turn * 3);
        return;
      }
    }

    // Базове бажання: пливти вперед хвилями й тримати свою зону глибини.
    // Великі тварини починають розворот заздалегідь, щоб пройти широку дугу, а не зупинитися біля краю.
    const margin = half + cruise / m.turn;
    if (f.entering) {
      // Щойно припливла: пливе вглиб кадру, не розвертаючись біля краю.
      f.cruiseDir = f.x < g.w / 2 ? 1 : -1;
    } else if (f.x < margin && f.cruiseDir < 0) f.cruiseDir = 1;
    else if (f.x > g.w - margin && f.cruiseDir > 0) f.cruiseDir = -1;
    const tau = Math.PI * 2;
    const pace = 1 + m.speedVar * Math.sin(f.age * 0.23 * tau * (0.5 + m.meanderHz) + f.phase * 1.7);
    // Під час ковзання риба трохи сповільнюється, під час змахів — набирає швидкість.
    const glide = 0.85 + 0.15 * f.glideK;
    let dvx = f.cruiseDir * cruise * pace * glide;
    let dvy = Math.sin(f.age * m.meanderHz * tau + f.phase) * cruise * m.meander;
    if (f.y < zTop) dvy += Math.min(1, (zTop - f.y) / 60) * cruise * 0.8;
    else if (f.y > zBot) dvy -= Math.min(1, (f.y - zBot) / 60) * cruise * 0.8;
    let turn = m.turn;

    // 1. Втеча від хижака поруч (або від різкого руху глядача — для дрібних і середніх риб).
    const scared = f.rank <= RANK.ray ? this.scareNear(f, g) : null;
    const predator = this.nearestPredator(f, g) ?? scared;
    if (predator) {
      f.state = 'flee';
      f.target = null;
      const dx = f.x - predator.x;
      const dy = f.y - predator.y;
      const d = Math.hypot(dx, dy) || 1;
      const sp = cruise * B.flee.speed * (scared && predator === scared ? U.scareSpeed : 1);
      dvx = (dx / d) * sp;
      dvy = (dy / d) * sp * 0.8;
      f.cruiseDir = dx >= 0 ? 1 : -1;
      turn *= 2.2;
    } else if (f.state === 'flee') {
      f.state = 'wander';
    }

    // 2. Корм від глядача: дрібні рибки підпливають і з'їдають крихти.
    let feeding = false;
    const full = (this.snacked.get(f) ?? -99) > f.age - U.snackPauseSec;
    if (!predator && !full && (f.kind === 'fry' || f.kind === 'fish')) {
      const c = this.nearestCrumb(f, g);
      if (c) {
        feeding = true;
        const dx = c.x - f.mouthX(g);
        const dy = c.y - f.y;
        const d = Math.hypot(dx, dy) || 1;
        const sp = cruise * U.feedSpeed * Math.min(1, d / (20 * s) + 0.35);
        dvx = (dx / d) * sp;
        dvy = (dy / d) * sp;
        f.cruiseDir = dx >= 0 ? 1 : -1;
        turn *= 2.5;
        if (d < f.size(g) * 0.12 + U.crumbSize * s) {
          c.eaten = true;
          this.snacked.set(f, f.age);
          f.mouth = 1;
          fx.bubbles(c.x, c.y, 2, s);
        }
      }
    }

    // 3. Полювання.
    const diet = B.diet[f.kind];
    if (!predator && !feeding && diet.length) {
      if (f.kind === 'whale') {
        const ty = this.whaleFeed(f, g, dt);
        if (ty !== null) {
          dvx *= B.chaseSpeed.whale;
          dvy = Math.max(-1, Math.min(1, (ty - f.y) / (60 * s))) * cruise * B.chaseSpeed.whale * 0.8;
        }
      } else {
        const t = this.huntTarget(f, dt, g);
        if (t) {
          const dx = t.x - f.mouthX(g);
          const dy = t.y - f.y;
          const d = Math.hypot(dx, dy) || 1;
          const sp = cruise * B.chaseSpeed[f.kind] * (this.frenzy && f.kind === 'shark' ? B.frenzy.chaseK : 1);
          dvx = (dx / d) * sp;
          dvy = (dy / d) * sp;
          turn *= 2;
          if (d < Math.max(8 * s, f.size(g) * 0.22 + t.size(g) * 0.3)) this.eat(f, t, g);
        }
      }
    }

    // 4. Великі не налазять одне на одного.
    if (f.rank >= RANK.ray) {
      const r = f.size(g) * 0.7;
      this.grid.near(f.x, f.y, r, (o) => {
        if (o === f || o.rank !== f.rank || o.dismissed || o.tx.calf || f.tx.calf) return;
        const dx = f.x - o.x;
        const dy = f.y - o.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d > r) return;
        const push = ((r - d) / r) * cruise * 1.5;
        dvx += (dx / d) * push;
        dvy += (dy / d) * push;
      });
    }

    // 5. Зграя мальків.
    if (f.kind === 'fry' && f.state !== 'flee' && !feeding) {
      const r = B.school.radius * s;
      let n = 0;
      let ax = 0;
      let ay = 0;
      let cx = 0;
      let cy = 0;
      let sx = 0;
      let sy = 0;
      const sep = B.school.separation * s;
      this.grid.near(f.x, f.y, r, (o) => {
        if (o === f || o.rank !== f.rank) return;
        const dx = o.x - f.x;
        const dy = o.y - f.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > r * r) return;
        n++;
        ax += o.vx;
        ay += o.vy;
        cx += dx;
        cy += dy;
        if (d2 < sep * sep) {
          const d = Math.sqrt(d2) || 1;
          sx -= (dx / d) * (sep - d);
          sy -= (dy / d) * (sep - d);
        }
      });
      if (n) {
        // Зграя переповнена: не тягнемося до центру, а потроху відпливаємо від нього.
        const coh = n + 1 > this.schoolMax ? -B.school.cohesion * 0.6 : B.school.cohesion;
        dvx += (ax / n - f.vx) * B.school.align * 0.5 + (cx / n) * coh + sx * 2;
        dvy += (ay / n - f.vy) * B.school.align * 0.5 + (cy / n) * coh + sy * 2;
        // Підхоплюємо напрямок зграї.
        if (Math.abs(ax) > n * cruise * 0.3) f.cruiseDir = ax > 0 ? 1 : -1;
        const sp = Math.hypot(dvx, dvy);
        const max = cruise * 1.4;
        if (sp > max) {
          dvx = (dvx / sp) * max;
          dvy = (dvy / sp) * max;
        }
      }
    }

    f.steer(dvx, dvy, dt, turn);
  }

  private canEat(p: Fish, prey: Fish): boolean {
    return !prey.dismissed && !prey.golden && !prey.hooked && !prey.lure && !p.hooked && !p.lure && prey.rank < p.rank && B.diet[p.kind].includes(prey.kind);
  }

  private nearestPredator(f: Fish, g: Geo): Fish | null {
    const r = B.flee.radius * g.scale * (f.kind === 'fry' ? 1 : 0.8);
    let best: Fish | null = null;
    let bestD = r * r;
    this.grid.near(f.x, f.y, r, (o) => {
      if (o.rank <= f.rank || !this.canEat(o, f)) return;
      // Тікаємо лише від тих, хто полює або дуже близько.
      const dx = o.x - f.x;
      const dy = o.y - f.y;
      const d2 = dx * dx + dy * dy;
      // Від того, хто женеться саме за нею, риба тікає здалеку; від інших — лише зовсім поруч.
      const close = o.target === f ? d2 : d2 * 6;
      if (close < bestD) {
        bestD = close;
        best = o;
      }
    });
    return best;
  }

  private huntTarget(f: Fish, dt: number, g: Geo): Fish | null {
    const t = f.target;
    if (t && this.canEat(f, t) && f.chaseT < B.chaseMaxSec) {
      f.chaseT += dt;
      return t;
    }
    if (t) {
      // Не наздогнав: відпочиває.
      f.target = null;
      f.state = 'wander';
      f.cooldown = B.chaseCooldownSec;
    }
    if (f.cooldown > 0) return null;

    const r = B.sense[f.kind] * g.scale * (this.frenzy && f.kind === 'shark' ? B.frenzy.senseK : 1);
    const mx = f.mouthX(g);
    let best: Fish | null = null;
    let bestScore = Infinity;
    this.grid.near(mx, f.y, r, (o) => {
      if (!this.canEat(f, o)) return;
      const dx = o.x - mx;
      const dy = o.y - f.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > r * r) return;
      // Дрібні хижаки бачать лише попереду себе.
      if (f.kind !== 'shark' && dx * f.dir < -f.size(g) * 0.2) return;
      // Акули віддають перевагу більшій здобичі.
      const score = d2 / (1 + o.rank * (f.kind === 'shark' ? 1.5 : 0));
      if (score < bestScore) {
        bestScore = score;
        best = o;
      }
    });
    if (best) {
      f.target = best;
      f.state = 'chase';
      f.chaseT = 0;
    } else {
      f.state = 'wander';
    }
    return best;
  }

  private eat(p: Fish, prey: Fish, g: Geo, grow = true): void {
    prey.eaten = true;
    prey.eatenBy = p;
    prey.dismiss(p.kind === 'shark' ? B.sharkEatSec : B.eatenFadeSec);
    p.biteT = 0;
    if (prey.kind !== 'plankton') fx.bite(p.mouthX(g), p.y, prey.look.color, g.scale, p.kind === 'shark');
    if (prey.kind === 'plankton') this.eatenPlankton++;
    else this.eatenFish++;
    if (grow) p.grow = Math.min(B.growMax, p.grow + (p.kind === 'whale' ? B.growPerGulp : B.growPerMeal));
    p.target = null;
    p.state = 'wander';
    p.cooldown = B.mealCooldownSec[p.kind] * rand(0.7, 1.3) * (this.frenzy && p.kind === 'shark' ? B.frenzy.cooldownK : 1);
  }

  // ---------- Кити: зграя, китеня, фонтан ----------

  /** Хто в зграї: коли у воді кілька китів, решта пливе строєм за найстаршим. */
  private updatePods(g: Geo): void {
    const whales = this.active.filter((f) => f.kind === 'whale' && !f.tx.calf && !f.leaving && !f.hooked && !f.caught && !f.lure && !f.eaten);
    for (const f of this.active) if (f.kind === 'whale') {
      f.podLead = null;
      f.podSlot = 0;
    }
    const n = whales.length >= CONFIG.WHALES.pod ? whales.length : 0;
    if (n) {
      whales.sort((a, b) => b.age - a.age);
      whales.forEach((w, i) => {
        if (i === 0) return;
        w.podLead = whales[0];
        w.podSlot = i;
      });
    }
    if (n > this.podSize) this.events.onPod?.(n);
    this.podSize = n;
    // Китеня йде слідом за мамою, навіть коли та відпливає.
    for (const c of this.active) {
      if (!c.tx.calf || c.leaving) continue;
      const m = c.mother;
      if (!m || m.dead || m.dismissed || m.caught || m.eaten) {
        c.mother = null;
        c.life = Math.min(c.life, c.age + 20);
      } else if (m.leaving) {
        c.leave(g);
        c.exitDir = m.exitDir;
      } else c.life = Infinity;
    }
  }

  /** Куди пливе кит, що тримається когось (зграя, мама) або спливає по фонтан. null — звичайна поведінка. */
  private whaleSocial(f: Fish, dt: number, g: Geo, cruise: number): { vx: number; vy: number } | null {
    const s = g.scale;
    const L = f.size(g);
    const top = g.waterTop + L * 0.16;
    // Фонтан за ватажком чи мамою: коли ті пустили свій, цей теж, із затримкою.
    if (f.spoutDelay >= 0) {
      f.spoutDelay -= dt;
      if (f.spoutDelay < 0 && f.y < g.waterTop + L * 0.6) this.spout(f, g, f.tx.calf ? 0.45 : 0.9);
    }
    const lead = f.tx.calf ? f.mother : f.podLead;
    if (lead) {
      const Ll = lead.size(g);
      const dir = lead.cruiseDir;
      let tx: number;
      let ty: number;
      if (f.tx.calf) {
        // Китеня — під боком у мами, трохи позаду й нижче.
        tx = lead.x - dir * Ll * 0.12;
        ty = lead.y + Ll * 0.24;
      } else {
        // Стрій «клином»: по черзі зверху й знизу, кожна пара — трохи позаду.
        const row = Math.ceil(f.podSlot / 2);
        const side = f.podSlot % 2 ? 1 : -1;
        tx = lead.x - dir * Ll * 0.62 * row;
        ty = lead.y + side * Ll * 0.4 * row;
      }
      ty = Math.max(top, Math.min(g.waterTop + g.waterH - L * 0.2, ty));
      const dx = tx - f.x;
      const dy = ty - f.y;
      const max = cruise * 2.2;
      let vx = lead.vx + dx * 1.1;
      let vy = lead.vy + dy * 1.1;
      const sp = Math.hypot(vx, vy);
      if (sp > max) {
        vx = (vx / sp) * max;
        vy = (vy / sp) * max;
      }
      f.cruiseDir = Math.abs(dx) > L * 0.5 ? (dx > 0 ? 1 : -1) : dir;
      return { vx, vy };
    }
    if (f.tx.calf || f.entering) return null;
    // Рідко спливає до поверхні й пускає фонтан.
    f.spoutIn -= dt;
    if (f.spoutIn <= 0 && !f.surfacing && f.state !== 'chase') f.surfacing = true;
    if (!f.surfacing) return null;
    const dy = top - f.y;
    if (Math.abs(dy) < 6 * s) {
      f.surfacing = false;
      const [a, b] = CONFIG.WHALES.spoutEverySec;
      f.spoutIn = rand(a, b);
      this.spout(f, g, 1.1);
      // Зграя й китеня підхоплюють.
      for (const o of this.active) if (o.podLead === f || o.mother === f) o.spoutDelay = 0.35 + (o.tx.calf ? 0.2 : o.podSlot * 0.3);
      return null;
    }
    return { vx: f.cruiseDir * cruise * 0.7, vy: Math.sign(dy) * Math.min(cruise * 1.3, Math.abs(dy) * 1.5) };
  }

  private spout(f: Fish, g: Geo, power: number): void {
    const bh = f.pointAt(0.08, -0.2, g);
    fx.spout(bh.x, g.waterTop, g.scale, power);
    fx.splash(bh.x, g.waterTop, g.scale, power * 0.6);
    this.spouts++;
  }

  /** Кит пливе до найгустішої хмари планктону й ковтає її всю разом. */
  /** Повертає висоту хмари, до якої пливе кит, або null. */
  private whaleFeed(w: Fish, g: Geo, dt: number): number | null {
    const L = w.size(g);
    const mx = w.mouthX(g);
    const gulpR = L * B.whaleGulp.radiusK;
    // Засмоктує: планктон перед пащею пливе в неї вихором, паща прочиняється.
    const S = CONFIG.WHALES.suck;
    const suckR = gulpR * S.radiusK;
    let sucking = 0;
    if (w.cooldown <= 0) {
      this.grid.near(mx, w.y, suckR, (o) => {
        if (o.kind !== 'plankton' || !this.canEat(w, o) || (o.x - mx) * w.dir < -gulpR * 0.3) return;
        const dx = mx - o.x;
        const dy = w.y - o.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d > suckR) return;
        sucking++;
        const k = Math.min(1, dt * S.pull * (1.2 - d / suckR));
        // Підтягуємо й закручуємо.
        o.x += dx * k - (dy / d) * 14 * g.scale * dt;
        o.y += dy * k + (dx / d) * 14 * g.scale * dt;
      });
      if (sucking >= B.whaleGulp.min) {
        w.mouth = Math.max(w.mouth, 0.55);
        if (Math.random() < dt * 3) fx.bubbles(mx + w.dir * gulpR * 0.6, w.y, 1, g.scale);
      }
    }
    const inMouth: Fish[] = [];
    this.grid.near(mx, w.y, gulpR, (o) => {
      if (o.kind !== 'plankton' || !this.canEat(w, o)) return;
      if ((o.x - mx) ** 2 + (o.y - w.y) ** 2 < gulpR * gulpR) inMouth.push(o);
    });
    if (inMouth.length >= B.whaleGulp.min && w.cooldown <= 0) {
      // Уся хмара — одна здобич: кит росте один раз за ковток.
      inMouth.forEach((o, i) => this.eat(w, o, g, i === 0));
      w.mouth = 1;
      this.whaleGulps++;
      fx.bubbles(w.mouthX(g), w.y, 6, g.scale);
      return null;
    }
    if (w.cooldown > 0) return null;
    // Шукаємо попереду, де планктону більше, і злегка повертаємо туди по вертикалі.
    const r = B.sense.whale * g.scale;
    let sumY = 0;
    let n = 0;
    this.grid.near(mx + w.dir * r * 0.5, w.y, r * 0.6, (o) => {
      if (o.kind !== 'plankton' || o.dismissed) return;
      sumY += o.y;
      n++;
    });
    if (n >= B.whaleGulp.min) {
      w.state = 'chase';
      return sumY / n;
    }
    w.state = 'wander';
    return null;
  }
}
