// Мегалодон: транзакція від $100k. Стародавнє чудовисько пропливає на далекому плані, за серпанком:
// горбата туша в шрамах і ранах, пошарпані плавці, кілька рядів зубів, жовті очі, у пащі — старі гачки.
// Пропливає через екран, після паузи повертається у зворотному напрямі й зникає.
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
    // Велетенське чудовисько на далекому плані: повільно пропливає через увесь океан позаду всіх.
    const len = Math.max(M.length * Math.max(g.scale, 0.6), g.w * M.widthK);
    const from = dir === 1 ? -len * 0.75 : g.w + len * 0.75;
    const to = dir === 1 ? g.w + len * 0.75 : -len * 0.75;
    const x = from + (to - from) * u;
    const y = g.waterTop + g.waterH * (M.depth + Math.sin(time * 0.25) * 0.03);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir, 1);
    ctx.rotate(Math.sin(time * 0.45) * 0.025);
    drawMonster(ctx, len, time, 0.45 + 0.4 * Math.sin(time * 0.55));
    ctx.restore();
  }
}

type V = [number, number];

/** Детермінований генератор, щоб шрами й плями не мерехтіли від кадру до кадру. */
function rng(seed: number): () => number {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

const R = rng(1977);
/** Плями на шкурі: x, y, радіус, світла чи темна. */
const BLOTCHES = Array.from({ length: 70 }, () => [R() * 0.95 - 0.47, R() * 0.26 - 0.17, 0.006 + R() * 0.02, R() < 0.3 ? 1 : 0]);
/** Зуби: положення вздовж щелепи, довжина, ширина, зламаний. */
const TEETH_UP = Array.from({ length: 15 }, (_, i) => [i / 14 + (R() - 0.5) * 0.02, 0.022 + R() * 0.022, 0.011 + R() * 0.006, R() < 0.2 ? 1 : 0]);
const TEETH_LOW = Array.from({ length: 13 }, (_, i) => [i / 12 + (R() - 0.5) * 0.03, 0.018 + R() * 0.02, 0.01 + R() * 0.006, R() < 0.2 ? 1 : 0]);
const TEETH_BACK = Array.from({ length: 10 }, (_, i) => [0.1 + i / 11, 0.012 + R() * 0.012, 0.008 + R() * 0.004]);

const C = {
  ink: '#0C1116',
  top: '#232C35',
  mid: '#3B4752',
  side: '#66716F',
  belly: '#959C90',
  fin: '#29333C',
  finFar: '#1C242B',
  mouth: '#2A0709',
  gum: '#6E1A1E',
  tooth: '#E6DEC4',
  toothDark: '#B7AA88',
  wound: '#5C0E12',
  woundIn: '#A3262B',
  rim: '#C9A094',
  scar: '#B8C0BA',
  barnacle: '#A5A28A',
  eye: '#E9F25C',
  glow: '#C8FF3A',
  rust: '#7E4A22',
  line: '#C9D1CF',
  lume: '#7CF2CF',
};

/**
 * Малює чудовисько мордою вправо: центр тіла в (0,0), довжина L.
 * open — наскільки розкрита паща (0..1).
 */
export function drawMonster(ctx: CanvasRenderingContext2D, L: number, t: number, open: number): void {
  // Хвиля тіла: хвіст метляється сильніше за голову.
  const wave = (x: number) => Math.sin(t * 1.2 - x * 5) * 0.02 * Math.max(0, 0.32 - x) / 0.8;
  const P = (x: number, y: number): V => [x * L, (y + wave(x)) * L];
  const lw = Math.max(1.5, L * 0.0045);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = lw;

  const poly = (pts: V[], close = true) => {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    if (close) ctx.closePath();
  };
  const smooth = (pts: V[]) => {
    const n = pts.length;
    const mid = (a: V, b: V): V => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    ctx.beginPath();
    const m0 = mid(pts[n - 1], pts[0]);
    ctx.moveTo(m0[0], m0[1]);
    for (let i = 0; i < n; i++) {
      const m = mid(pts[i], pts[(i + 1) % n]);
      ctx.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]);
    }
    ctx.closePath();
  };
  const shape = (pts: V[], fill: string | CanvasGradient, holes: [number, number, number][] = []) => {
    poly(pts);
    for (const [hx, hy, hr] of holes) {
      const [cx, cy] = P(hx, hy);
      ctx.moveTo(cx + hr * L, cy);
      ctx.arc(cx, cy, hr * L, 0, Math.PI * 2);
    }
    ctx.fillStyle = fill;
    ctx.fill('evenodd');
    ctx.stroke();
  };
  /** Повертає точки навколо (ox,oy) на кут a (одиниці довжини тіла), потім кладе на хвилю. */
  const turn = (pts: V[], ox: number, oy: number, a: number): V[] => {
    const c = Math.cos(a);
    const s = Math.sin(a);
    return pts.map(([x, y]) => P(ox + x * c - y * s, oy + x * s + y * c));
  };

  /**
   * Плавець із плавними краями: передній край — крива від основи до кінчика, задній — рваний, з вирвами (tears)
   * і дірками; усередині — тонкі промені. map переводить точки плавця в екран (з поворотом, хвилею).
   */
  interface FinSpec {
    b0: V;
    c1: V;
    tip: V;
    c2: V;
    b1: V;
    tears?: [number, number][];
    holes?: [number, number, number][];
    rays?: number;
    dark?: boolean;
  }
  const qb = (a: V, c: V, b: V, k: number): V => [
    (1 - k) * (1 - k) * a[0] + 2 * (1 - k) * k * c[0] + k * k * b[0],
    (1 - k) * (1 - k) * a[1] + 2 * (1 - k) * k * c[1] + k * k * b[1],
  ];
  const fin = (f: FinSpec, map: (x: number, y: number) => V) => {
    const bm: V = [(f.b0[0] + f.b1[0]) / 2, (f.b0[1] + f.b1[1]) / 2];
    const pts: V[] = [];
    for (let i = 0; i <= 12; i++) pts.push(qb(f.b0, f.c1, f.tip, i / 12));
    const N = 36;
    for (let i = 1; i <= N; i++) {
      const k = i / N;
      let [x, y] = qb(f.tip, f.c2, f.b1, k);
      for (const [tk, d] of f.tears ?? []) {
        const m = Math.max(0, 1 - Math.abs(k - tk) / 0.06);
        x += (bm[0] - x) * d * m;
        y += (bm[1] - y) * d * m;
      }
      // Дрібна пошарпаність краю.
      const j = Math.sin(k * 57 + f.tip[0] * 90) * 0.0025;
      pts.push([x + j, y - j]);
    }
    const scr = pts.map(([x, y]) => map(x, y));
    poly(scr);
    for (const [hx0, hy0, hr] of f.holes ?? []) {
      const [cx, cy] = map(hx0, hy0);
      ctx.moveTo(cx + hr * L, cy);
      ctx.arc(cx, cy, hr * L, 0, Math.PI * 2);
    }
    const g0 = map(bm[0], bm[1]);
    const g1 = map(f.tip[0], f.tip[1]);
    const fg = ctx.createLinearGradient(g0[0], g0[1], g1[0], g1[1]);
    fg.addColorStop(0, f.dark ? C.finFar : C.mid);
    fg.addColorStop(0.6, f.dark ? '#151B21' : C.fin);
    fg.addColorStop(1, f.dark ? '#10151A' : '#1E262E');
    ctx.fillStyle = fg;
    ctx.fill('evenodd');
    // Промені плавця.
    ctx.save();
    ctx.clip('evenodd');
    ctx.strokeStyle = 'rgba(8,12,16,0.4)';
    ctx.lineWidth = lw * 0.55;
    const n = f.rays ?? 6;
    for (let r = 1; r <= n; r++) {
      const k = r / (n + 1);
      const from = map(f.b0[0] + (f.b1[0] - f.b0[0]) * k, f.b0[1] + (f.b1[1] - f.b0[1]) * k);
      const to = map(...qb(f.tip, f.c2, f.b1, k * 0.85));
      ctx.beginPath();
      ctx.moveTo(from[0], from[1]);
      ctx.lineTo(to[0], to[1]);
      ctx.stroke();
    }
    // Світлий відблиск уздовж переднього краю.
    ctx.strokeStyle = 'rgba(190,205,215,0.25)';
    ctx.lineWidth = lw * 1.6;
    ctx.beginPath();
    pts.slice(0, 13).forEach(([x, y], i) => {
      const [sx, sy] = map(x, y);
      if (i) ctx.lineTo(sx, sy);
      else ctx.moveTo(sx, sy);
    });
    ctx.stroke();
    ctx.restore();
    poly(scr);
    for (const [hx0, hy0, hr] of f.holes ?? []) {
      const [cx, cy] = map(hx0, hy0);
      ctx.moveTo(cx + hr * L, cy);
      ctx.arc(cx, cy, hr * L, 0, Math.PI * 2);
    }
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = lw;
    ctx.stroke();
  };
  /** Точки навколо (ox,oy), повернуті на кут a, — як map для плавця. */
  const around = (ox: number, oy: number, a: number) => {
    const c = Math.cos(a);
    const s = Math.sin(a);
    return (x: number, y: number) => P(ox + x * c - y * s, oy + x * s + y * c);
  };

  // Темний ореол: вода довкола чудовиська темнішає.
  const aura = ctx.createRadialGradient(0, 0, L * 0.1, 0, 0, L * 0.62);
  aura.addColorStop(0, 'rgba(4,10,20,0.35)');
  aura.addColorStop(1, 'rgba(4,10,20,0)');
  ctx.fillStyle = aura;
  ctx.fillRect(-L * 0.7, -L * 0.6, L * 1.4, L * 1.2);

  // Контур тіла: горбата спина, тупа масивна голова.
  const TOP: V[] = [
    [0.505, 0.0], [0.49, -0.05], [0.45, -0.095], [0.38, -0.128], [0.28, -0.152], [0.16, -0.168], [0.04, -0.158],
    [-0.08, -0.132], [-0.2, -0.097], [-0.3, -0.062], [-0.38, -0.036], [-0.45, -0.02],
  ];
  const topY = (x: number) => {
    for (let i = 0; i < TOP.length - 1; i++) {
      const [x0, y0] = TOP[i];
      const [x1, y1] = TOP[i + 1];
      if (x <= x0 && x >= x1) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
    }
    return -0.02;
  };
  const BODY: V[] = [
    ...TOP,
    [-0.47, -0.012], [-0.47, 0.012], [-0.45, 0.022], [-0.38, 0.042], [-0.28, 0.072], [-0.15, 0.1], [0.0, 0.116],
    [0.12, 0.116], [0.22, 0.1], [0.28, 0.07], [0.32, 0.054], [0.4, 0.044], [0.46, 0.034], [0.5, 0.016],
  ];

  // Хвіст: дві лопаті з вирваними шматками.
  const ts = Math.sin(t * 1.2 + 2.3) * 0.2;
  const tailMap = around(-0.455, 0, ts);
  fin({ b0: [0.02, 0.018], c1: [-0.04, 0.09], tip: [-0.13, 0.15], c2: [-0.08, 0.05], b1: [-0.06, 0.0], tears: [[0.45, 0.22]], rays: 5 }, tailMap);
  fin({ b0: [0.02, -0.02], c1: [-0.05, -0.12], tip: [-0.17, -0.25], c2: [-0.09, -0.1], b1: [-0.06, 0.005], tears: [[0.3, 0.2], [0.62, 0.16]], holes: [[-0.07, -0.1, 0.008]], rays: 7 }, tailMap);

  // Дальній грудний і черевний плавці — темніші, за тілом.
  fin({ b0: [0.05, 0.0], c1: [0.0, 0.08], tip: [-0.1, 0.15], c2: [-0.06, 0.07], b1: [-0.04, 0.0], tears: [[0.5, 0.2]], dark: true, rays: 5 }, around(0.22, 0.07, Math.sin(t * 0.9) * 0.08));
  fin({ b0: [-0.12, 0.1], c1: [-0.17, 0.15], tip: [-0.23, 0.17], c2: [-0.2, 0.12], b1: [-0.2, 0.088], tears: [[0.5, 0.25]], rays: 4 }, P);
  fin({ b0: [-0.31, 0.06], c1: [-0.33, 0.1], tip: [-0.37, 0.115], c2: [-0.36, 0.08], b1: [-0.36, 0.045], rays: 3 }, P);

  // Спинний плавець, високий, пошарпаний, із дірками.
  fin({ b0: [0.17, -0.158], c1: [0.12, -0.3], tip: [-0.045, -0.345], c2: [0.0, -0.22], b1: [0.0, -0.152], tears: [[0.22, 0.22], [0.5, 0.18], [0.78, 0.15]], holes: [[0.07, -0.25, 0.01], [0.035, -0.3, 0.006]], rays: 9 }, P);
  // Маленький задній спинний плавець.
  fin({ b0: [-0.29, -0.065], c1: [-0.31, -0.11], tip: [-0.37, -0.125], c2: [-0.35, -0.08], b1: [-0.36, -0.04], tears: [[0.5, 0.25]], rays: 3 }, P);
  // Кістяні роги на потилиці, загнуті назад (основа ховається в тілі).
  for (const [x, h] of [[0.37, 0.05], [0.325, 0.068], [0.28, 0.05]] as V[]) {
    const y = topY(x);
    shape([P(x + 0.022, y + 0.02), P(x - 0.008, y - h * 0.6), P(x - 0.045, y - h), P(x - 0.022, y - h * 0.42), P(x - 0.016, y + 0.02)], C.fin);
  }
  // Кістяний гребінь уздовж спини.
  for (let x = -0.04; x > -0.42; x -= 0.034) {
    const y = topY(x);
    const h = 0.03 * (1 - Math.abs(x + 0.15) * 1.6) + 0.012;
    shape([P(x + 0.014, y + 0.01), P(x - 0.012, y - h), P(x - 0.016, y + 0.01)], C.fin);
  }

  // Паща: нижня щелепа відкривається навколо шарніра.
  const hx = 0.25;
  const hy = 0.066;
  const a = 0.07 + open * 0.28;
  // Нижня щелепа виступає вперед за верхню (як у стародавніх панцирних риб).
  const LOW_EDGE: V[] = [[0.0, -0.002], [0.1, -0.01], [0.19, -0.02], [0.262, -0.032]];
  const JAW: V[] = [...LOW_EDGE, [0.275, -0.012], [0.26, 0.02], [0.2, 0.046], [0.12, 0.06], [0.04, 0.058], [-0.02, 0.042]];
  const UP_EDGE: V[] = [[0.28, 0.056], [0.4, 0.043], [0.46, 0.033], [0.497, 0.018]];
  const along = (edge: V[], u: number): V => {
    const f = Math.max(0, Math.min(1, u)) * (edge.length - 1);
    const i = Math.min(edge.length - 2, Math.floor(f));
    const k = f - i;
    return [edge[i][0] + (edge[i + 1][0] - edge[i][0]) * k, edge[i][1] + (edge[i + 1][1] - edge[i][1]) * k];
  };
  // Порожнина пащі й горлянка.
  const lowEdgeW = turn(LOW_EDGE, hx, hy, a);
  const cavity: V[] = [P(hx - 0.01, hy - 0.01), ...UP_EDGE.map(([x, y]) => P(x, y)), ...lowEdgeW.slice().reverse()];
  const mg = ctx.createLinearGradient(hx * L, 0, 0.5 * L, 0);
  mg.addColorStop(0, '#050102');
  mg.addColorStop(1, C.mouth);
  poly(cavity);
  ctx.fillStyle = mg;
  ctx.fill();
  // Тьмяне червоне жарево з горлянки.
  ctx.save();
  poly(cavity);
  ctx.clip();
  const [gx0, gy0] = P(hx + 0.03, hy + 0.01);
  const glow = ctx.createRadialGradient(gx0, gy0, 0, gx0, gy0, 0.12 * L);
  glow.addColorStop(0, `rgba(190,30,25,${0.35 + 0.15 * Math.sin(t * 1.7)})`);
  glow.addColorStop(1, 'rgba(190,30,25,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(gx0 - 0.15 * L, gy0 - 0.15 * L, 0.3 * L, 0.3 * L);
  ctx.restore();
  // Задні ряди зубів у глибині пащі.
  for (const [u, l, w] of TEETH_BACK) {
    const [bx, by] = along(UP_EDGE, u);
    const p0 = P(bx - w / 2 - 0.012, by + 0.004);
    const p1 = P(bx + w / 2 - 0.012, by + 0.004);
    const tp = P(bx - 0.016, by + 0.004 + l);
    poly([p0, p1, tp]);
    ctx.fillStyle = C.toothDark;
    ctx.fill();
  }
  // Ясна.
  ctx.save();
  ctx.strokeStyle = C.gum;
  ctx.lineWidth = lw * 2.2;
  poly(UP_EDGE.map(([x, y]) => P(x, y + 0.004)), false);
  ctx.stroke();
  poly(lowEdgeW, false);
  ctx.stroke();
  ctx.restore();
  // Зуби нижньої щелепи (стирчать угору).
  for (const [u, l, w, broken] of TEETH_LOW) {
    const [bx, by] = along(LOW_EDGE, u);
    const tip: V = broken ? [bx + 0.004, by - l * 0.45] : [bx + 0.006, by - l];
    const pts: V[] = broken ? [[bx - w / 2, by + 0.006], [bx + w / 2, by + 0.006], [bx + w * 0.3, tip[1]], [bx - w * 0.2, tip[1] + 0.004]] : [[bx - w / 2, by + 0.006], [bx + w / 2, by + 0.006], tip];
    shape(turn(pts, hx, hy, a), C.tooth);
  }
  // Спільний градієнт шкіри для тіла й щелепи, щоб вони були одним цілим.
  const bg = ctx.createLinearGradient(0, -0.17 * L, 0, 0.13 * L);
  bg.addColorStop(0, C.top);
  bg.addColorStop(0.5, C.mid);
  bg.addColorStop(0.75, C.side);
  bg.addColorStop(1, C.belly);
  // Шкірна перетинка в кутику пащі: з'єднує щелепу з головою.
  const corner: V[] = [P(hx - 0.07, hy - 0.04), P(hx + 0.045, hy - 0.012), ...turn([[0.05, 0.004], [0.03, 0.04], [-0.04, 0.05]], hx, hy, a)];
  smooth(corner);
  ctx.fillStyle = bg;
  ctx.fill();
  // Нижня щелепа.
  const jaw = turn(JAW, hx, hy, a);
  smooth(jaw);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.save();
  smooth(jaw);
  ctx.clip();
  for (const [bx, by, r, light] of BLOTCHES) {
    const [cx, cy] = turn([[bx * 0.3 + 0.13, by * 0.2 + 0.03]], hx, hy, a)[0];
    ctx.globalAlpha = light ? 0.15 : 0.22;
    ctx.fillStyle = light ? '#C9D0C4' : '#10161C';
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * L, r * L * 0.7, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Тінь від голови на щелепі.
  const [sx0, sy0] = turn([[0.1, 0.0]], hx, hy, a)[0];
  const sh = ctx.createLinearGradient(sx0, sy0, sx0, sy0 + 0.03 * L);
  sh.addColorStop(0, 'rgba(5,8,12,0.45)');
  sh.addColorStop(1, 'rgba(5,8,12,0)');
  ctx.fillStyle = sh;
  ctx.fillRect(sx0 - 0.2 * L, sy0 - 0.01 * L, 0.45 * L, 0.06 * L);
  ctx.restore();
  smooth(jaw);
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = lw;
  ctx.stroke();
  // Шрами на нижній щелепі.
  ctx.save();
  ctx.strokeStyle = C.scar;
  ctx.lineWidth = lw * 0.7;
  const js = turn([[0.06, 0.012], [0.12, 0.026], [0.15, 0.02]], hx, hy, a);
  poly(js, false);
  ctx.stroke();
  ctx.restore();
  // Зуби верхньої щелепи (вниз), кривуваті.
  for (const [u, l, w, broken] of TEETH_UP) {
    const [bx, by] = along(UP_EDGE, u);
    const lean = 0.004 + (u - 0.5) * 0.006;
    const pts: V[] = broken
      ? [[bx - w / 2, by - 0.006], [bx + w / 2, by - 0.006], [bx + w * 0.25, by + l * 0.45], [bx - w * 0.3, by + l * 0.4]]
      : [[bx - w / 2, by - 0.006], [bx + w / 2, by - 0.006], [bx - lean, by + l]];
    shape(pts.map(([x, y]) => P(x, y)), C.tooth);
  }

  // Два довгі ікла зверху.
  for (const u of [0.32, 0.78]) {
    const [bx, by] = along(UP_EDGE, u);
    shape([P(bx - 0.011, by - 0.008), P(bx + 0.011, by - 0.008), P(bx - 0.004, by + 0.058)], C.tooth);
  }

  // Тіло: темна спина, хвороблива бліда черева.
  const bodyPts = BODY.map(([x, y]) => P(x, y));
  smooth(bodyPts);
  ctx.fillStyle = bg;
  ctx.fill();

  // Усе, що на шкурі, — в межах тіла.
  ctx.save();
  smooth(bodyPts);
  ctx.clip();
  // Плями й крапини.
  for (const [bx, by, r, light] of BLOTCHES) {
    const [cx, cy] = P(bx, by);
    ctx.globalAlpha = light ? 0.18 : 0.28;
    ctx.fillStyle = light ? '#C9D0C4' : '#10161C';
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * L * 1.4, r * L, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Старі шрами: блідi рубці від кігтів і зубів.
  ctx.strokeStyle = C.scar;
  ctx.lineWidth = lw * 0.8;
  const scars: V[][] = [
    [[0.14, -0.13], [0.1, -0.08], [0.085, -0.03]],
    [[0.17, -0.12], [0.13, -0.07], [0.115, -0.025]],
    [[0.2, -0.11], [0.165, -0.06], [0.15, -0.02]],
    [[-0.34, -0.03], [-0.27, -0.01], [-0.2, -0.02]],
    [[0.36, -0.115], [0.31, -0.09]],
  ];
  for (const sc of scars) {
    poly(sc.map(([x, y]) => P(x, y)), false);
    ctx.stroke();
    // Насічки рубця.
    for (let i = 0; i < sc.length - 1; i++) {
      const [x0, y0] = sc[i];
      const [x1, y1] = sc[i + 1];
      for (let k = 0.25; k < 1; k += 0.25) {
        const x = x0 + (x1 - x0) * k;
        const y = y0 + (y1 - y0) * k;
        const nx = -(y1 - y0);
        const ny = x1 - x0;
        const m = Math.hypot(nx, ny) || 1;
        poly([P(x - (nx / m) * 0.006, y - (ny / m) * 0.006), P(x + (nx / m) * 0.006, y + (ny / m) * 0.006)], false);
        ctx.stroke();
      }
    }
  }
  // Свіжі рани: розсічення з червоним м'ясом.
  const gash = (x: number, y: number, l: number, w: number, ang: number) => {
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const q = (u: number, v: number) => P(x + u * c - v * s, y + u * s + v * c);
    const lens = (k: number) => {
      const a0 = q(-l / 2 * k, 0);
      const a1 = q(l / 2 * k, 0);
      const up = q(0, -w * k);
      const dn = q(0, w * k);
      ctx.beginPath();
      ctx.moveTo(a0[0], a0[1]);
      ctx.quadraticCurveTo(up[0], up[1], a1[0], a1[1]);
      ctx.quadraticCurveTo(dn[0], dn[1], a0[0], a0[1]);
      ctx.closePath();
    };
    lens(1.25);
    ctx.fillStyle = C.rim;
    ctx.globalAlpha = 0.55;
    ctx.fill();
    ctx.globalAlpha = 1;
    lens(1);
    ctx.fillStyle = C.wound;
    ctx.fill();
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = lw * 0.6;
    ctx.stroke();
    lens(0.45);
    ctx.fillStyle = C.woundIn;
    ctx.fill();
  };
  gash(-0.1, -0.03, 0.1, 0.012, -0.45);
  gash(-0.075, 0.01, 0.09, 0.011, -0.45);
  gash(-0.05, 0.048, 0.07, 0.009, -0.45);
  gash(0.06, 0.07, 0.05, 0.007, 0.2);
  gash(-0.3, 0.035, 0.05, 0.006, 0.1);
  // Вирваний шмат зі спини: глибока рвана рана з краями, що відходять, і слідами зубів довкола.
  {
    const cx = -0.21;
    const lo: V[] = [];
    const hi: V[] = [];
    for (let i = 0; i <= 16; i++) {
      const k = i / 16;
      const x = cx - 0.075 + k * 0.15;
      const w = Math.sin(Math.PI * k);
      const rag = Math.sin(i * 2.7) * 0.004 * w;
      hi.push([x, topY(x) + 0.006 + rag]);
      lo.push([x, topY(x) + 0.008 + w * 0.045 + rag * 1.5]);
    }
    const gouge = [...hi, ...lo.slice().reverse()].map(([x, y]) => P(x, y));
    poly(gouge);
    const [w0x, w0y] = P(cx, topY(cx));
    const wg = ctx.createLinearGradient(w0x, w0y, w0x, w0y + 0.05 * L);
    wg.addColorStop(0, '#2A0507');
    wg.addColorStop(0.6, C.wound);
    wg.addColorStop(1, C.woundIn);
    ctx.fillStyle = wg;
    ctx.fill();
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = lw * 0.7;
    ctx.stroke();
    // Блідий край розірваної шкіри.
    ctx.strokeStyle = C.rim;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = lw * 0.9;
    poly(lo.slice(2, 15).map(([x, y]) => P(x, y + 0.004)), false);
    ctx.stroke();
    ctx.globalAlpha = 1;
    // Проколи від зубів уздовж рани.
    ctx.fillStyle = '#1A0406';
    for (let i = 1; i < 16; i += 2) {
      const [x, y] = lo[i];
      const [px, py] = P(x, y + 0.016);
      ctx.beginPath();
      ctx.ellipse(px, py, 0.0035 * L, 0.006 * L, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Зябра: п'ять рваних щілин.
  for (let i = 0; i < 5; i++) {
    const gx = 0.2 + i * 0.016;
    const top = P(gx + 0.008, -0.055 + i * 0.003);
    const mid = P(gx - 0.006, 0.0);
    const bot = P(gx + 0.004, 0.06 - i * 0.004);
    ctx.beginPath();
    ctx.moveTo(top[0], top[1]);
    ctx.quadraticCurveTo(mid[0] - 0.008 * L, mid[1], bot[0], bot[1]);
    ctx.quadraticCurveTo(mid[0] + 0.006 * L, mid[1], top[0], top[1]);
    ctx.fillStyle = '#3A0A0D';
    ctx.fill();
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = lw * 0.7;
    ctx.stroke();
  }
  // Світні цятки вздовж бічної лінії — мерехтять у темряві.
  ctx.fillStyle = C.lume;
  for (let i = 0; i < 14; i++) {
    const x = 0.17 - i * 0.042;
    const [px, py] = P(x, -0.02 + Math.sin(i * 1.7) * 0.006 + (x < 0 ? -x * 0.04 : 0));
    ctx.globalAlpha = 0.35 + 0.35 * Math.sin(t * 2 + i * 0.9);
    ctx.beginPath();
    ctx.arc(px, py, 0.0045 * L, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Обʼєм: світло зверху по спині й тінь під черевом.
  ctx.strokeStyle = 'rgba(185,205,220,0.22)';
  ctx.lineWidth = lw * 3;
  poly(TOP.slice(1).map(([x, y]) => P(x, y + 0.012)), false);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(5,8,12,0.3)';
  ctx.lineWidth = lw * 5;
  poly(BODY.slice(TOP.length + 3, BODY.length - 4).map(([x, y]) => P(x, y - 0.006)), false);
  ctx.stroke();
  ctx.restore();

  // Контур тіла поверх усього на шкурі.
  smooth(bodyPts);
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = lw;
  ctx.stroke();

  // Клапті подертої шкіри, що звисають із черева: шкіра зверху, м'ясо зі споду.
  for (const [fx0, len0] of [[-0.02, 0.04], [0.045, 0.028], [-0.21, 0.032]] as V[]) {
    const sw = Math.sin(t * 1.6 + fx0 * 20) * 0.008;
    const base = 0.113 - Math.abs(fx0) * 0.05;
    const flap: V[] = [P(fx0 - 0.016, base - 0.006), P(fx0 + 0.014, base - 0.006), P(fx0 + 0.01 + sw, base + len0 * 0.5), P(fx0 + 0.002 + sw * 1.4, base + len0), P(fx0 - 0.006 + sw * 1.2, base + len0 * 0.7), P(fx0 - 0.012 + sw, base + len0 * 0.4)];
    poly(flap);
    ctx.fillStyle = C.belly;
    ctx.fill();
    ctx.stroke();
    poly([flap[0], flap[1], P(fx0 + 0.004 + sw, base + len0 * 0.45)]);
    ctx.fillStyle = C.wound;
    ctx.fill();
  }

  // Мушлі-нарости.
  const barn = (x: number, y: number, r: number) => {
    const [px, py] = P(x, y);
    ctx.fillStyle = C.barnacle;
    ctx.beginPath();
    ctx.arc(px, py, r * L, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = lw * 0.6;
    ctx.stroke();
    ctx.fillStyle = '#2A2C26';
    ctx.beginPath();
    ctx.arc(px, py, r * L * 0.4, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const [x, y, r] of [
    [0.33, -0.128, 0.009], [0.345, -0.12, 0.006], [0.318, -0.118, 0.005], [0.25, -0.15, 0.008], [0.237, -0.142, 0.005],
    [-0.14, -0.108, 0.007], [-0.152, -0.1, 0.005], [0.46, -0.07, 0.005], [0.12, 0.1, 0.006], [0.135, 0.094, 0.004],
  ]) barn(x, y, r);

  // Кістяний надбрівний гребінь.
  shape([P(0.45, -0.088), P(0.432, -0.108), P(0.42, -0.094), P(0.402, -0.116), P(0.39, -0.098), P(0.37, -0.118), P(0.36, -0.092), P(0.4, -0.075)], C.fin);
  // Очі: головне — глибоко посаджене, жовте з вертикальною щілиною; поруч менші.
  const eye = (x: number, y: number, r: number) => {
    const [px, py] = P(x, y);
    ctx.fillStyle = '#05080A';
    ctx.beginPath();
    ctx.ellipse(px, py, r * L * 1.8, r * L * 1.5, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.shadowColor = C.glow;
    ctx.shadowBlur = r * L * 3;
    ctx.fillStyle = C.eye;
    ctx.globalAlpha = 0.8 + 0.2 * Math.sin(t * 3 + x * 40);
    ctx.beginPath();
    ctx.arc(px, py, r * L, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(px, py, r * L * 0.22, r * L * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  eye(0.418, -0.06, 0.012);
  eye(0.383, -0.07, 0.006);
  eye(0.362, -0.054, 0.0045);
  // Рубець через око.
  ctx.strokeStyle = C.scar;
  ctx.lineWidth = lw * 0.9;
  poly([P(0.445, -0.105), P(0.425, -0.06), P(0.4, -0.02)], false);
  ctx.stroke();
  // Ніздря.
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = lw * 0.8;
  poly([P(0.478, -0.03), P(0.49, -0.022)], false);
  ctx.stroke();

  // Ікла нижньої щелепи стирчать назовні, поверх верхньої губи.
  for (const [x, l] of [[0.235, 0.06], [0.205, 0.045]] as V[]) {
    shape(turn([[x - 0.012, -0.004], [x + 0.01, -0.01], [x + 0.012, -0.004 - l]], hx, hy, a), C.tooth);
  }
  // Шкірні складки в кутику пащі.
  ctx.strokeStyle = 'rgba(8,12,16,0.55)';
  ctx.lineWidth = lw * 0.7;
  for (let i = 0; i < 3; i++) {
    const f0 = P(hx + 0.035 + i * 0.012, hy - 0.035 - i * 0.004);
    const f1 = P(hx + 0.02 + i * 0.012, hy - 0.005);
    ctx.beginPath();
    ctx.moveTo(f0[0], f0[1]);
    ctx.quadraticCurveTo(f0[0] - 0.012 * L, (f0[1] + f1[1]) / 2, f1[0], f1[1]);
    ctx.stroke();
  }
  // Вуса-щупальця під підборіддям: звужуються донизу й повільно колишуться.
  for (const [u, l] of [[0.13, 0.08], [0.19, 0.11]] as V[]) {
    const [bx, by] = turn([[u, 0.054]], hx, hy, a)[0];
    const sw = Math.sin(t * 1.3 + u * 30) * 0.02 * L;
    const ex = bx - 0.03 * L + sw * 1.8;
    const ey = by + l * L;
    const cx0 = bx - 0.01 * L + sw;
    const cy0 = by + l * 0.55 * L;
    const w0 = 0.007 * L;
    ctx.beginPath();
    ctx.moveTo(bx - w0, by);
    ctx.quadraticCurveTo(cx0 - w0 * 0.6, cy0, ex, ey);
    ctx.quadraticCurveTo(cx0 + w0 * 0.6, cy0, bx + w0, by);
    ctx.closePath();
    ctx.fillStyle = C.side;
    ctx.fill();
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = lw * 0.8;
    ctx.stroke();
  }

  // Ближній грудний плавець: великий, серпоподібний, рваний.
  fin({ b0: [0.05, -0.012], c1: [0.0, 0.09], tip: [-0.13, 0.17], c2: [-0.07, 0.07], b1: [-0.05, 0.0], tears: [[0.35, 0.2], [0.7, 0.16]], holes: [[-0.04, 0.07, 0.007]], rays: 7 }, around(0.17, 0.075, Math.sin(t * 0.9 + 1) * 0.1));

  // Гарпун у спині з обірваною мотузкою.
  const [h0x, h0y] = P(-0.05, topY(-0.05) + 0.03);
  const [h1x, h1y] = P(-0.12, topY(-0.05) - 0.12);
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = lw * 2.4;
  poly([[h0x, h0y], [h1x, h1y]], false);
  ctx.stroke();
  ctx.strokeStyle = '#6E5638';
  ctx.lineWidth = lw * 1.2;
  ctx.stroke();
  ctx.strokeStyle = C.line;
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = lw * 0.6;
  ctx.beginPath();
  ctx.moveTo(h1x, h1y);
  ctx.bezierCurveTo(h1x - 0.05 * L, h1y - 0.02 * L + Math.sin(t) * 0.02 * L, h1x - 0.1 * L, h1y + 0.03 * L, h1x - 0.16 * L, h1y + Math.sin(t * 1.3) * 0.03 * L);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Старі іржаві гачки в губі з обірваними волосінями — чудовисько зривалося вже не раз.
  for (const [x, y, k] of [[0.44, 0.04, 0], [0.38, 0.05, 1], [0.47, 0.028, 2]]) {
    const [px, py] = P(x, y);
    const r = 0.008 * L;
    ctx.strokeStyle = C.rust;
    ctx.lineWidth = lw * 1.1;
    ctx.beginPath();
    ctx.arc(px, py + r, r, -Math.PI / 2, Math.PI * 0.9);
    ctx.stroke();
    ctx.strokeStyle = C.line;
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = lw * 0.5;
    ctx.beginPath();
    ctx.moveTo(px, py);
    const sw = Math.sin(t * 1.1 + k * 2) * 0.02 * L;
    ctx.quadraticCurveTo(px - 0.02 * L + sw, py + 0.06 * L, px - 0.05 * L + sw * 2, py + (0.1 + k * 0.03) * L);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}
