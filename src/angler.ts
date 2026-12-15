// Риба-вудильник: з'являється, коли хтось дає іншій адресі право переказувати ВСІ свої токени
// (authz-дозвіл на MsgSend без обмежень). Саме так працюють фішингові «дрейнери», хоча так роблять
// і торгові боти, тож це «ризикований дозвіл», а не доведений злам.
// Вудильник пропливає на далекому плані, у глибині. Його світна приманка ваблить дрібних рибок, як фішинг:
// вони запливають у глибину (стають меншими), а коли підпливають до світла — вудильник їх ковтає.
// Інколи він і сам випливає з глибини на передній план по наживку Pip — і той, витягнувши його,
// з переляку відштовхує вудильника назад у воду.
import { CONFIG } from './config';
import type { Ocean } from './ecosystem';
import type { Fish } from './fish';
import type { Fisher } from './fishing';
import { fx } from './fx';
import { surfaceY, waterFill, type Geo } from './scene';
import type { Tx } from './types';

const A = CONFIG.ANGLER;
type V = [number, number];

/** Де в тілі (одиниці довжини, мордою вправо) світиться приманка й де паща. */
function lureLocal(t: number): V {
  const sw = Math.sin(t * 1.7);
  return [0.6 + sw * 0.04, -0.47 - sw * 0.03];
}
const MOUTH: V = [0.3, 0.0];

export class Angler {
  readonly tx: Tx;
  readonly kind = 'angler' as const;
  readonly golden = false;
  readonly caught = false;
  x: number;
  y: number;
  dir: 1 | -1;
  age = 0;
  dismissed = false;
  /** Рибки, яких зараз ваблить приманка. */
  prey: { f: Fish; from: number }[] = [];
  /** Ривок пащі, коли ковтає (1 → 0). */
  snap = 0;
  /** roam — полює в глибині; bait — пливе по наживку Pip; held — на гачку; thrown — летить назад у воду; back — повертається в глибину. */
  mode: 'roam' | 'bait' | 'held' | 'thrown' | 'back' = 'roam';
  /** 1 — на далекому плані, 0 — на передньому. */
  depth = 1;
  /** Де висить на гачку (ставить Fisher). */
  hold: { x: number; y: number } | null = null;
  /** Коли знову спробує схопити наживку. */
  baitT: number;
  private readonly phase = Math.random() * 10;
  private nextLure: number;
  private homeY: number;
  private vx = 0;
  private vy = 0;
  private modeT = 0;
  private baitFrom = 1;

  constructor(tx: Tx, g: Geo) {
    this.tx = tx;
    this.dir = Math.random() < 0.5 ? 1 : -1;
    const L = this.size(g);
    this.x = this.dir === 1 ? -L : g.w + L;
    this.y = g.waterTop + g.waterH * (A.depth[0] + Math.random() * (A.depth[1] - A.depth[0]));
    this.nextLure = A.lureFirstSec;
    this.homeY = this.y;
    this.baitT = A.baitFirstSec[0] + Math.random() * (A.baitFirstSec[1] - A.baitFirstSec[0]);
  }

  /** Масштаб: на далекому плані менший. */
  get k(): number {
    return 1 - (1 - A.farK) * ease(this.depth);
  }

  /** Довжина тіла до зменшення далеким планом. */
  size(g: Geo): number {
    return A.size * Math.max(0.55, g.scale);
  }

  bob(): number {
    return Math.sin(this.age * 0.9 + this.phase) * 6;
  }

  alpha(): number {
    return 1;
  }

  private get time(): number {
    return this.age + this.phase;
  }

  /** Точка тіла (одиниці довжини) на екрані: з напрямом, гойданням і зменшенням далеким планом. */
  private toScreen(p: V, g: Geo): { x: number; y: number } {
    const L = this.size(g) * this.k;
    return { x: this.x + this.dir * p[0] * L, y: this.y + this.bob() + p[1] * L };
  }

  lure(g: Geo): { x: number; y: number } {
    const [lx, ly] = lureLocal(this.time);
    return this.toScreen([lx, ly + 0.03], g);
  }

  update(dt: number, g: Geo, ocean: Ocean, fisher: Fisher): void {
    this.age += dt;
    this.modeT += dt;
    this.snap = Math.max(0, this.snap - dt * 2.2);
    const s = g.scale;
    const L = this.size(g);
    switch (this.mode) {
      case 'roam':
        this.x += this.dir * A.speed * Math.max(0.6, s) * dt;
        this.y += Math.sin(this.age * 0.4 + this.phase) * 4 * dt;
        this.baitT -= dt;
        this.hunt(dt, g, ocean);
        break;
      case 'bait': {
        // Випливає з глибини до наживки: що ближче, то більший (переходить на передній план).
        if (!fisher.baitFree() || !fisher.anglerComing) {
          fisher.anglerComing = false;
          this.goBack();
          break;
        }
        const hook = fisher.hookAt;
        const m = this.toScreen(MOUTH, g);
        const dx = hook.x - m.x;
        const dy = hook.y - m.y;
        const d = Math.hypot(dx, dy);
        if (Math.abs(hook.x - this.x) > L * 0.3) this.dir = hook.x > this.x ? 1 : -1;
        const step = Math.min(d, A.baitSpeed * Math.max(0.6, s) * dt);
        this.x += (dx / (d || 1)) * step;
        this.y += (dy / (d || 1)) * step;
        // Глибина зменшується плавно й з обмеженою швидкістю: без стрибків розміру.
        const want = Math.max(0, Math.min(1, (d / this.baitFrom - 0.12) / 0.8));
        this.depth += Math.max(-dt / 2.2, Math.min(0, want - this.depth));
        if (d < 8 * s && this.depth < 0.04) {
          this.mode = 'held';
          this.depth = 0;
          fisher.takeAngler(this);
        }
        break;
      }
      case 'held':
        // Висить на гачку пащею догори; положення задає Fisher.
        if (this.hold) {
          this.x = this.hold.x;
          this.y = this.hold.y + L * 0.32 - this.bob();
        }
        break;
      case 'thrown': {
        // Летить дугою й шубовсть у воду.
        const above = this.y < surfaceY(g, this.x, this.age);
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        if (above) this.vy += 1100 * s * dt;
        else {
          if (this.vy > 0 && this.y - this.vy * dt < surfaceY(g, this.x, this.age)) {
            fx.splash(this.x, surfaceY(g, this.x, this.age), s, 1.8);
            fx.bubbles(this.x, this.y + 20 * s, 10, s, 1.2);
          }
          this.vx *= 1 - Math.min(1, dt * 2);
          this.vy *= 1 - Math.min(1, dt * 3);
        }
        if (this.modeT > 1.1) this.goBack();
        break;
      }
      case 'back':
        // Ображено пливе геть і назад у глибину.
        this.x += this.dir * A.speed * 1.8 * Math.max(0.6, s) * dt;
        this.y += (this.homeY - this.y) * Math.min(1, dt * 0.8);
        this.depth = Math.min(1, this.depth + dt / 3);
        if (this.depth >= 1) {
          this.mode = 'roam';
          this.modeT = 0;
        }
        break;
    }
    if ((this.mode === 'roam' || this.mode === 'back') && ((this.dir === 1 && this.x > g.w + L * 1.2) || (this.dir === -1 && this.x < -L * 1.2))) {
      this.dismissed = true;
      this.release();
    }
  }

  /** Почати плисти по наживку Pip. */
  startBait(g: Geo, fisher: Fisher): void {
    this.release();
    this.mode = 'bait';
    this.modeT = 0;
    const m = this.toScreen(MOUTH, g);
    this.baitFrom = Math.max(60 * g.scale, Math.hypot(fisher.hookAt.x - m.x, fisher.hookAt.y - m.y));
    fisher.anglerComing = true;
  }

  /** Pip з переляку відштовхнув: летить назад у воду. */
  throwBack(vx: number, vy: number): void {
    this.mode = 'thrown';
    this.modeT = 0;
    this.hold = null;
    this.vx = vx;
    this.vy = vy;
    this.dir = vx > 0 ? 1 : -1;
    this.baitT = A.baitEverySec[0] + Math.random() * (A.baitEverySec[1] - A.baitEverySec[0]);
  }

  private goBack(): void {
    this.mode = 'back';
    this.modeT = 0;
    this.hold = null;
  }

  /** Ваблить дрібних рибок світлом і ковтає тих, хто підплив до приманки. */
  private hunt(dt: number, g: Geo, ocean: Ocean): void {
    const lure = this.lure(g);
    const s = g.scale;
    this.prey = this.prey.filter(({ f }) => !f.dismissed && !f.eaten && !f.hooked && !f.caught);
    for (const p of this.prey) {
      const f = p.f;
      // Кружляє довкола світла, поступово запливаючи в глибину.
      f.lure = { x: lure.x + Math.cos(this.age * 2 + p.from) * 6 * s, y: lure.y + 8 * s };
      f.lureT = 0;
      f.sinkTo = A.farK;
      const d = Math.hypot(f.x - lure.x, f.y - lure.y);
      f.sink = Math.max(f.sink, Math.min(1, 1 - d / p.from));
      if (d < A.biteDist * s) this.gulp(f, g, ocean);
    }
    this.nextLure -= dt;
    if (this.nextLure > 0 || this.prey.length || this.x < 0 || this.x > g.w) return;
    this.nextLure = A.lureEverySec[0] + Math.random() * (A.lureEverySec[1] - A.lureEverySec[0]);
    const r = A.lureRadius * s;
    const near: Fish[] = [];
    ocean.nearby(lure.x, lure.y, r, (f: Fish) => {
      if ((f.kind === 'fry' || f.kind === 'fish') && !f.golden && !f.lure && !f.hooked && !f.caught && !f.eaten && !f.dismissed && !f.leaving && !f.entering) near.push(f);
    });
    near.sort((a, b) => Math.hypot(a.x - lure.x, a.y - lure.y) - Math.hypot(b.x - lure.x, b.y - lure.y));
    for (const f of near.slice(0, A.preyPerLure)) this.prey.push({ f, from: Math.max(40 * s, Math.hypot(f.x - lure.x, f.y - lure.y)) });
  }

  private gulp(f: Fish, g: Geo, ocean: Ocean): void {
    this.snap = 1;
    const m = this.toScreen(MOUTH, g);
    f.lure = null;
    f.eaten = true;
    f.x = m.x;
    f.y = m.y;
    f.dismiss(0.2);
    ocean.eatenFish++;
    fx.bubbles(m.x, m.y, 6, g.scale * this.k, 1);
    this.prey = this.prey.filter((p) => p.f !== f);
  }

  /** Відпускає рибок, якщо вудильник поплив геть. */
  release(): void {
    for (const { f } of this.prey) {
      f.lure = null;
      f.lureT = 0;
      f.sink = 0;
    }
    this.prey = [];
  }

  /** Серпанок, що лишається на ньому, поки він між планами (на далекому — серпанок самої сцени). */
  get tint(): number {
    return this.mode === 'held' || this.depth >= 1 ? 0 : CONFIG.FAR.haze * ease(this.depth);
  }

  draw(ctx: CanvasRenderingContext2D, g: Geo): void {
    const tint = this.tint;
    const fill = waterFill();
    if (tint < 0.01 || !fill) {
      this.paint(ctx, g);
      return;
    }
    // Малюємо окремо й накриваємо кольором води лише його силует.
    const L = this.size(g) * this.k;
    const bx = Math.floor(this.x - L * 0.8);
    const by = Math.floor(this.y + this.bob() - L * 1.05);
    const w = Math.ceil(L * 1.6);
    const h = Math.ceil(L * 1.55);
    const dpr = ctx.getTransform().a || 1;
    const cv = (tintCv ??= document.createElement('canvas'));
    const cw = Math.ceil(w * dpr);
    const ch = Math.ceil(h * dpr);
    if (cv.width < cw) cv.width = cw;
    if (cv.height < ch) cv.height = ch;
    const oc = cv.getContext('2d')!;
    oc.setTransform(1, 0, 0, 1, 0, 0);
    oc.globalCompositeOperation = 'source-over';
    oc.globalAlpha = 1;
    oc.clearRect(0, 0, cw, ch);
    oc.setTransform(dpr, 0, 0, dpr, -bx * dpr, -by * dpr);
    this.paint(oc, g);
    oc.globalCompositeOperation = 'source-atop';
    oc.globalAlpha = tint;
    oc.fillStyle = fill;
    oc.fillRect(bx, by, w, h);
    ctx.drawImage(cv, 0, 0, cw, ch, bx, by, w, h);
  }

  private paint(ctx: CanvasRenderingContext2D, g: Geo): void {
    const L = this.size(g);
    ctx.save();
    if (this.mode === 'held' && this.hold) {
      // Висить на гачку пащею догори й звивається.
      ctx.translate(this.hold.x, this.hold.y);
      ctx.rotate(-Math.PI / 2 + Math.sin(this.age * 7) * 0.25);
      ctx.translate(-MOUTH[0] * L, 0);
      drawAngler(ctx, L, this.time, Math.max(0.6, this.snap));
      ctx.restore();
      return;
    }
    ctx.translate(this.x, this.y + this.bob());
    const k = this.k;
    ctx.scale(this.dir * k, k);
    // Помітно ширше відкриває пащу, коли ваблить рибок, і клацає, коли ковтає.
    const open = Math.max(0.25 + 0.2 * Math.sin(this.time * 0.8) + (this.prey.length ? 0.25 : 0), this.snap);
    drawAngler(ctx, L, this.time, open);
    ctx.restore();
  }
}

/** Усі вудильники в океані. */
export class Anglers {
  readonly list: Angler[] = [];

  add(tx: Tx, g: Geo): Angler | null {
    if (this.list.length >= A.maxAlive) return null;
    const a = new Angler(tx, g);
    this.list.push(a);
    return a;
  }

  update(dt: number, g: Geo, ocean: Ocean, fisher: Fisher): void {
    for (const a of this.list) a.update(dt, g, ocean, fisher);
    // Інколи один із вудильників випливає по наживку Pip.
    if (fisher.baitFree() && !fisher.anglerComing && !this.list.some((a) => a.mode !== 'roam')) {
      const a = this.list.find((x) => x.mode === 'roam' && x.baitT <= 0 && x.x > g.w * 0.1 && x.x < g.w * 0.9);
      if (a) a.startBait(g, fisher);
    }
    for (let i = this.list.length - 1; i >= 0; i--) if (this.list[i].dismissed) this.list.splice(i, 1);
  }

  /**
   * far — ті, що в глибині (за серпанком сцени); mid — що випливають чи повертаються (позаду риб, з власним серпанком);
   * near — ті, що вже на передньому плані чи на гачку.
   */
  draw(ctx: CanvasRenderingContext2D, g: Geo, plane: 'far' | 'mid' | 'near'): void {
    for (const a of this.list) {
      const p = a.mode === 'held' || a.depth < 0.4 ? 'near' : a.depth >= 1 ? 'far' : 'mid';
      if (p === plane) a.draw(ctx, g);
    }
  }

  /** Вудильник під точкою (для підказки). */
  at(x: number, y: number, g: Geo): Angler | null {
    for (const a of this.list) {
      const L = a.size(g) * a.k;
      const dx = (a.x - x) / (L * 0.55);
      const dy = (a.y + a.bob() - y) / (L * 0.4);
      if (dx * dx + dy * dy < 1) return a;
    }
    return null;
  }
}

/** Плавний перехід 0..1. */
function ease(x: number): number {
  const v = Math.max(0, Math.min(1, x));
  return v * v * (3 - 2 * v);
}

let tintCv: HTMLCanvasElement | null = null;

const C = {
  ink: '#121016',
  back: '#2F2540',
  side: '#4C3D60',
  belly: '#7A6886',
  lip: '#8C7A98',
  fin: '#271E33',
  tooth: '#F1ECDD',
  mouth: '#14040B',
  gum: '#5A1830',
  lure: '#FF4F6E',
  lureCore: '#FFE3E8',
  eye: '#F0E6B8',
  spot: '#5E4D74',
  pore: '#1E1728',
};

/**
 * Хвостовий плавець: широка основа на кінці стебла, 9 вигнутих променів, що віялом розходяться в заокруглену лопать,
 * фестончаста перетинка між кінчиками, темна біля основи й напівпрозора світліша до краю.
 */
function drawCaudal(ctx: CanvasRenderingContext2D, L: number, lw: number, by: number, ang: number, lag: number): void {
  const n = 9;
  const bx = -0.475;
  const half = 0.05;
  const nx = -Math.sin(ang);
  const ny = Math.cos(ang);
  const base: V[] = [];
  const ctrl: V[] = [];
  const tip: V[] = [];
  for (let i = 0; i < n; i++) {
    const u = (i / (n - 1)) * 2 - 1;
    const b: V = [bx + nx * u * half * 0.25, by + ny * u * half];
    // Середні промені найдовші — лопать заокруглена; крайні трохи товщі й коротші.
    const len = 0.29 * (1 - 0.22 * u * u);
    const a = ang + u * 0.7;
    const al = a + lag * (0.6 + 0.4 * Math.abs(u));
    base.push(b);
    ctrl.push([b[0] + Math.cos(a) * len * 0.55, b[1] + Math.sin(a) * len * 0.55]);
    tip.push([b[0] + Math.cos(al) * len, b[1] + Math.sin(al) * len]);
  }
  const X = (p: V): [number, number] => [p[0] * L, p[1] * L];
  const fin = new Path2D();
  fin.moveTo(...X(base[0]));
  fin.quadraticCurveTo(...X(ctrl[0]), ...X(tip[0]));
  for (let i = 1; i < n; i++) {
    const a = tip[i - 1];
    const b = tip[i];
    const c = ctrl[i];
    // Перетинка між кінчиками провисає до основи.
    const mx = (a[0] + b[0]) / 2;
    const my = (a[1] + b[1]) / 2;
    const m: V = [mx + (c[0] - mx) * 0.1, my + (c[1] - my) * 0.1];
    fin.quadraticCurveTo(...X(m), ...X(b));
  }
  fin.quadraticCurveTo(...X(ctrl[n - 1]), ...X(base[n - 1]));
  fin.closePath();

  const ex = bx + Math.cos(ang) * 0.29;
  const ey = by + Math.sin(ang) * 0.29;
  const gr = ctx.createLinearGradient(bx * L, by * L, ex * L, ey * L);
  gr.addColorStop(0, '#2A2037');
  gr.addColorStop(0.55, 'rgba(62,48,82,0.95)');
  gr.addColorStop(1, 'rgba(120,100,145,0.8)');
  ctx.fillStyle = gr;
  ctx.fill(fin);

  ctx.save();
  ctx.clip(fin);
  // Промені: тонкі вигнуті кісточки з поперечними члениками.
  for (let i = 0; i < n; i++) {
    const b = X(base[i]);
    const c = X(ctrl[i]);
    const e = X(tip[i]);
    ctx.strokeStyle = 'rgba(160,140,190,0.55)';
    ctx.lineWidth = lw * (i === 0 || i === n - 1 ? 0.85 : 0.5);
    ctx.beginPath();
    ctx.moveTo(...b);
    ctx.quadraticCurveTo(...c, ...e);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(25,18,34,0.45)';
    ctx.lineWidth = lw * 0.35;
    for (let k = 0.45; k < 0.95; k += 0.14) {
      const px = (1 - k) * (1 - k) * b[0] + 2 * (1 - k) * k * c[0] + k * k * e[0];
      const py = (1 - k) * (1 - k) * b[1] + 2 * (1 - k) * k * c[1] + k * k * e[1];
      const r = L * 0.007;
      ctx.beginPath();
      ctx.moveTo(px - nx * r, py - ny * r);
      ctx.lineTo(px + nx * r, py + ny * r);
      ctx.stroke();
    }
  }
  // Світла облямівка по краю лопаті.
  ctx.strokeStyle = 'rgba(190,175,215,0.35)';
  ctx.lineWidth = lw * 2.2;
  ctx.stroke(fin);
  // Тінь біля основи, щоб плавець «виростав» зі стебла.
  const sg = ctx.createRadialGradient(bx * L, by * L, 0, bx * L, by * L, 0.09 * L);
  sg.addColorStop(0, 'rgba(10,6,16,0.55)');
  sg.addColorStop(1, 'rgba(10,6,16,0)');
  ctx.fillStyle = sg;
  ctx.fillRect((bx - 0.1) * L, (by - 0.1) * L, 0.2 * L, 0.2 * L);
  ctx.restore();

  // Контур — лише зовнішній край, без лінії по основі (там плавець зливається зі стеблом).
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(...X(base[0]));
  ctx.quadraticCurveTo(...X(ctrl[0]), ...X(tip[0]));
  for (let i = 1; i < n; i++) {
    const a = tip[i - 1];
    const b = tip[i];
    const c = ctrl[i];
    const mx = (a[0] + b[0]) / 2;
    const my = (a[1] + b[1]) / 2;
    ctx.quadraticCurveTo(...X([mx + (c[0] - mx) * 0.1, my + (c[1] - my) * 0.1]), ...X(b));
  }
  ctx.quadraticCurveTo(...X(ctrl[n - 1]), ...X(base[n - 1]));
  ctx.stroke();
}

/**
 * Малює вудильника мордою вправо, центр тіла в (0,0), довжина L.
 * Нижня щелепа — частина того самого силуету: паща — виріз у тілі, щелепа відкривається навколо кутика рота.
 */
export function drawAngler(ctx: CanvasRenderingContext2D, L: number, t: number, open: number): void {
  const lw = Math.max(1.5, L * 0.022);
  const P = (x: number, y: number): V => [x * L, y * L];
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = lw;
  const sway = Math.sin(t * 2.2) * 0.12;

  // Кутик рота й поворот нижньої щелепи навколо нього.
  const K: V = [0.08, 0.035];
  const ja = 0.05 + open * 0.32;
  const rot = (x: number, y: number): V => {
    const dx = x - K[0];
    const dy = y - K[1];
    const c = Math.cos(ja);
    const s = Math.sin(ja);
    return P(K[0] + dx * c - dy * s, K[1] + dx * s + dy * c);
  };
  const qb = (a: V, c: V, b: V, k: number): V => [
    (1 - k) * (1 - k) * a[0] + 2 * (1 - k) * k * c[0] + k * k * b[0],
    (1 - k) * (1 - k) * a[1] + 2 * (1 - k) * k * c[1] + k * k * b[1],
  ];
  // Губи (екранні точки): верхня від кутика до кінчика морди, нижня від кутика до кінчика щелепи.
  const UP_C: V = P(0.27, -0.03);
  const UP_E: V = P(0.42, -0.06);
  const LO_C: V = rot(0.3, 0.06);
  const LO_E: V = rot(0.5, -0.01);
  const KK: V = P(K[0], K[1]);

  /** Віяло-плавець із променями: основа (bx,by), кут, довжина, ширина віяла. */
  const fan = (bx: number, by: number, ang: number, len: number, spread: number, n: number, fill = C.fin) => {
    const pts: V[] = [];
    for (let i = 0; i <= n; i++) {
      const a = ang - spread / 2 + (spread * i) / n;
      const l = len * (0.82 + 0.18 * Math.sin(i * 2.1 + 1));
      pts.push([bx + Math.cos(a) * l, by + Math.sin(a) * l]);
    }
    ctx.beginPath();
    ctx.moveTo(...P(bx, by));
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (i === 0) ctx.lineTo(...P(p[0], p[1]));
      else {
        const q = pts[i - 1];
        // Між променями — увігнута перетинка.
        const mx = (p[0] + q[0]) / 2;
        const my = (p[1] + q[1]) / 2;
        ctx.quadraticCurveTo(...P(bx + (mx - bx) * 0.86, by + (my - by) * 0.86), ...P(p[0], p[1]));
      }
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(120,100,140,0.45)';
    ctx.lineWidth = lw * 0.45;
    for (const p of pts) {
      ctx.beginPath();
      ctx.moveTo(...P(bx, by));
      ctx.lineTo(...P(p[0], p[1]));
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = lw;
    ctx.stroke();
  };

  // Хвостова хвиля: стебло ледь гойдається, кінчик плавця запізнюється й гнеться сильніше.
  const ph = t * 2.2;
  const tailY = Math.sin(ph) * 0.018;
  const tailA = Math.PI + Math.sin(ph - 0.6) * 0.22;
  const tailLag = Math.sin(ph - 1.3) * 0.16;

  // Задній спинний і анальний плавці — за тілом.
  fan(-0.27, -0.15, Math.PI * 1.22, 0.13, 0.9, 5);
  fan(-0.24, 0.13, Math.PI * 0.8 + sway * 0.4, 0.1, 0.8, 4);
  // Дальній грудний плавець.
  fan(-0.05, 0.08, Math.PI * 0.72 + Math.sin(t * 2.6 + 1) * 0.2, 0.13, 0.9, 5, '#1D1627');

  // Паща зсередини: темна горлянка між губами (видно крізь виріз у тілі).
  ctx.beginPath();
  ctx.moveTo(...KK);
  ctx.quadraticCurveTo(...UP_C, ...UP_E);
  ctx.lineTo(...LO_E);
  ctx.quadraticCurveTo(...LO_C, ...KK);
  ctx.closePath();
  const [mx, my] = P(0.12, 0.03);
  const mg = ctx.createRadialGradient(mx, my, 0, mx, my, 0.4 * L);
  mg.addColorStop(0, '#000');
  mg.addColorStop(0.6, C.mouth);
  mg.addColorStop(1, C.gum);
  ctx.fillStyle = mg;
  ctx.fill();

  // Тіло разом із нижньою щелепою — один суцільний силует.
  const body = new Path2D();
  body.moveTo(...P(-0.5, tailY - 0.042));
  body.quadraticCurveTo(...P(-0.41, -0.05), ...P(-0.34, -0.12));
  body.quadraticCurveTo(...P(-0.22, -0.24), ...P(-0.02, -0.27));
  body.quadraticCurveTo(...P(0.24, -0.31), ...P(0.37, -0.17));
  body.quadraticCurveTo(...P(0.44, -0.11), ...UP_E);
  body.quadraticCurveTo(...UP_C, ...KK);
  body.quadraticCurveTo(...LO_C, ...LO_E);
  body.quadraticCurveTo(...rot(0.53, 0.05), ...rot(0.42, 0.1));
  body.quadraticCurveTo(...rot(0.22, 0.19), ...P(-0.04, 0.17));
  body.quadraticCurveTo(...P(-0.24, 0.15), ...P(-0.34, 0.11));
  body.quadraticCurveTo(...P(-0.41, 0.06), ...P(-0.5, tailY + 0.042));
  body.closePath();
  const bg = ctx.createLinearGradient(0, -0.3 * L, 0, 0.22 * L);
  bg.addColorStop(0, C.back);
  bg.addColorStop(0.55, C.side);
  bg.addColorStop(1, C.belly);
  ctx.fillStyle = bg;
  ctx.fill(body);

  ctx.save();
  ctx.clip(body);
  // Плями й бородавки.
  for (const [x, y, r] of [
    [-0.1, -0.17, 0.028], [0.06, -0.21, 0.022], [-0.24, -0.09, 0.022], [0.22, -0.22, 0.016], [-0.02, -0.08, 0.02],
    [-0.3, 0.03, 0.016], [0.13, -0.1, 0.014], [-0.16, 0.06, 0.014], [0.3, 0.12, 0.016], [0.18, 0.13, 0.012],
  ]) {
    ctx.fillStyle = C.spot;
    ctx.beginPath();
    ctx.arc(...P(x, y), r * L, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.arc(...P(x - r * 0.3, y - r * 0.3), r * L * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Бічна лінія з порами.
  ctx.fillStyle = C.pore;
  for (let i = 0; i < 8; i++) {
    const x = 0.02 - i * 0.05;
    ctx.beginPath();
    ctx.arc(...P(x, -0.03 + i * 0.008), 0.007 * L, 0, Math.PI * 2);
    ctx.fill();
  }
  // Тінь під верхньою губою й світло на спині — для об'єму.
  ctx.strokeStyle = 'rgba(200,185,220,0.22)';
  ctx.lineWidth = lw * 2.5;
  ctx.beginPath();
  ctx.moveTo(...P(-0.3, -0.17));
  ctx.quadraticCurveTo(...P(-0.02, -0.27), ...P(0.3, -0.21));
  ctx.stroke();
  // Губи: світліша облямівка, щоб щелепа читалася, але була з тілом одним цілим.
  ctx.strokeStyle = C.lip;
  ctx.lineWidth = lw * 2.2;
  ctx.beginPath();
  ctx.moveTo(...KK);
  ctx.quadraticCurveTo(...UP_C, ...UP_E);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(...KK);
  ctx.quadraticCurveTo(...LO_C, ...LO_E);
  ctx.stroke();
  // Шкірні складки за кутиком рота.
  ctx.strokeStyle = 'rgba(15,10,22,0.6)';
  ctx.lineWidth = lw * 0.7;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(...P(0.05 - i * 0.03, -0.01 - i * 0.01));
    ctx.quadraticCurveTo(...P(0.02 - i * 0.03, 0.05), ...P(0.06 - i * 0.03, 0.1 + i * 0.01));
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = lw;
  ctx.stroke(body);

  drawCaudal(ctx, L, lw, tailY, tailA, tailLag);

  // Зуби-голки: ростуть із губ, кривуваті, частина стирчить назовні.
  const tooth = (base: V, dir: V, len: number, w: number) => {
    const [bx, by] = base;
    const nx = -dir[1];
    const ny = dir[0];
    ctx.beginPath();
    ctx.moveTo(bx - nx * w - dir[0] * w, by - ny * w - dir[1] * w);
    ctx.lineTo(bx + nx * w - dir[0] * w, by + ny * w - dir[1] * w);
    ctx.quadraticCurveTo(bx + dir[0] * len * 0.6 + nx * w * 0.6, by + dir[1] * len * 0.6 + ny * w * 0.6, bx + dir[0] * len - nx * w * 0.8, by + dir[1] * len - ny * w * 0.8);
    ctx.closePath();
    ctx.fillStyle = C.tooth;
    ctx.fill();
    ctx.lineWidth = lw * 0.45;
    ctx.stroke();
  };
  const lens = [0.09, 0.13, 0.08, 0.12, 0.07, 0.1, 0.06];
  for (let i = 0; i < 7; i++) {
    const k = 0.25 + (i / 6) * 0.7;
    const b = qb(KK, UP_C, UP_E, k);
    const a = Math.PI / 2 + 0.25 - k * 0.2;
    tooth(b, [Math.cos(a), Math.sin(a)], lens[i] * L, L * 0.011);
  }
  for (let i = 0; i < 7; i++) {
    const k = 0.25 + (i / 6) * 0.72;
    const b = qb(KK, LO_C, LO_E, k);
    const a = -Math.PI / 2 - 0.2 + ja + k * 0.25;
    tooth(b, [Math.cos(a), Math.sin(a)], lens[(i + 3) % 7] * L * 1.1, L * 0.011);
  }

  // Ближній грудний плавець.
  fan(-0.06, 0.07, Math.PI * 0.8 + Math.sin(t * 2.6) * 0.22, 0.16, 1.0, 6);
  // Колючки першого спинного плавця з перетинкою.
  for (let i = 0; i < 3; i++) {
    const bx = -0.08 - i * 0.07;
    const by = -0.255 + i * 0.03;
    ctx.beginPath();
    ctx.moveTo(...P(bx + 0.03, by + 0.02));
    ctx.quadraticCurveTo(...P(bx, by - 0.06), ...P(bx - 0.03, by - 0.1 + i * 0.02));
    ctx.lineTo(...P(bx - 0.035, by + 0.025));
    ctx.closePath();
    ctx.fillStyle = C.fin;
    ctx.fill();
    ctx.stroke();
  }

  // Маленьке зле око з блиском і насупленою бровою.
  const [ex, ey] = P(0.2, -0.155);
  ctx.lineWidth = lw * 0.7;
  ctx.beginPath();
  ctx.arc(ex, ey, 0.046 * L, 0, Math.PI * 2);
  ctx.fillStyle = C.eye;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(ex + 0.012 * L, ey + 0.004 * L, 0.017 * L, 0, Math.PI * 2);
  ctx.fillStyle = C.ink;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ex - 0.012 * L, ey - 0.014 * L, 0.009 * L, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.fillStyle = C.back;
  ctx.beginPath();
  ctx.moveTo(...P(0.13, -0.235));
  ctx.quadraticCurveTo(...P(0.2, -0.24), ...P(0.28, -0.18));
  ctx.lineTo(...P(0.27, -0.16));
  ctx.quadraticCurveTo(...P(0.2, -0.2), ...P(0.14, -0.2));
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = lw * 0.8;
  ctx.stroke();

  // Вудилище з чола: сегментоване, на кінці — світна приманка з ниточками.
  const [lx, ly] = lureLocal(t);
  const r0 = P(0.12, -0.27);
  const rc = P(0.3, -0.66);
  const r1 = P(lx, ly);
  ctx.lineWidth = lw * 0.9;
  ctx.beginPath();
  ctx.moveTo(...r0);
  ctx.quadraticCurveTo(...rc, ...r1);
  ctx.stroke();
  ctx.fillStyle = C.ink;
  for (let k = 0.2; k < 0.95; k += 0.18) {
    const [sx, sy] = qb(r0, rc, r1, k);
    ctx.beginPath();
    ctx.arc(sx, sy, lw * 0.75, 0, Math.PI * 2);
    ctx.fill();
  }
  const [gx, gy] = P(lx, ly + 0.03);
  const pulse = 0.75 + 0.25 * Math.sin(t * 4);
  const glow = ctx.createRadialGradient(gx, gy, 0, gx, gy, 0.34 * L);
  glow.addColorStop(0, `rgba(255,79,110,${0.6 * pulse})`);
  glow.addColorStop(1, 'rgba(255,79,110,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(gx, gy, 0.34 * L, 0, Math.PI * 2);
  ctx.fill();
  // Ниточки, що звисають із приманки.
  ctx.strokeStyle = 'rgba(255,140,160,0.8)';
  ctx.lineWidth = lw * 0.5;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(gx + i * 0.015 * L, gy + 0.04 * L);
    ctx.quadraticCurveTo(gx + i * 0.03 * L + Math.sin(t * 3 + i) * 0.01 * L, gy + 0.08 * L, gx + i * 0.02 * L, gy + 0.11 * L);
    ctx.stroke();
  }
  ctx.strokeStyle = C.ink;
  ctx.beginPath();
  ctx.arc(gx, gy, 0.05 * L, 0, Math.PI * 2);
  ctx.fillStyle = C.lure;
  ctx.fill();
  ctx.lineWidth = lw * 0.7;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(gx - 0.015 * L, gy - 0.015 * L, 0.018 * L, 0, Math.PI * 2);
  ctx.fillStyle = C.lureCore;
  ctx.fill();
}
