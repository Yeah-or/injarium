// Риба-вудильник: з'являється, коли хтось дає іншій адресі право переказувати ВСІ свої токени
// (authz-дозвіл на MsgSend без обмежень). Саме так працюють фішингові «дрейнери», хоча так роблять
// і торгові боти, тож це «ризикований дозвіл», а не доведений злам. Вудильник ваблить світлом, як фішинг:
// повільно пропливає в глибині, а рибки поруч від нього тікають.
import { CONFIG } from './config';
import type { Ocean } from './ecosystem';
import type { Geo } from './scene';
import type { Tx } from './types';

const A = CONFIG.ANGLER;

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
  private readonly phase = Math.random() * 10;
  private scareT = 0;

  constructor(tx: Tx, g: Geo) {
    this.tx = tx;
    this.dir = Math.random() < 0.5 ? 1 : -1;
    const L = this.size(g);
    this.x = this.dir === 1 ? -L : g.w + L;
    this.y = g.waterTop + g.waterH * (A.depth[0] + Math.random() * (A.depth[1] - A.depth[0]));
  }

  size(g: Geo): number {
    return A.size * Math.max(0.55, g.scale);
  }

  bob(): number {
    return Math.sin(this.age * 0.9 + this.phase) * 6;
  }

  alpha(): number {
    return 1;
  }

  /** Де світиться приманка (екранні координати). */
  lure(g: Geo): { x: number; y: number } {
    const L = this.size(g);
    const sw = Math.sin(this.age * 1.7 + this.phase);
    return { x: this.x + this.dir * L * (0.62 + sw * 0.04), y: this.y + this.bob() - L * (0.42 + sw * 0.03) };
  }

  update(dt: number, g: Geo, ocean: Ocean): void {
    this.age += dt;
    this.x += this.dir * A.speed * Math.max(0.6, g.scale) * dt;
    this.y += Math.sin(this.age * 0.4 + this.phase) * 4 * dt;
    // Рибки поруч відчувають небезпеку й розпливаються.
    this.scareT -= dt;
    if (this.scareT <= 0) {
      this.scareT = A.scareEverySec;
      ocean.scare(this.x, this.y);
    }
    const L = this.size(g);
    if ((this.dir === 1 && this.x > g.w + L * 1.2) || (this.dir === -1 && this.x < -L * 1.2)) this.dismissed = true;
  }

  draw(ctx: CanvasRenderingContext2D, g: Geo, t: number): void {
    const L = this.size(g);
    ctx.save();
    ctx.translate(this.x, this.y + this.bob());
    ctx.scale(this.dir, 1);
    drawAngler(ctx, L, t + this.phase);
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

  update(dt: number, g: Geo, ocean: Ocean): void {
    for (const a of this.list) a.update(dt, g, ocean);
    for (let i = this.list.length - 1; i >= 0; i--) if (this.list[i].dismissed) this.list.splice(i, 1);
  }

  draw(ctx: CanvasRenderingContext2D, g: Geo, t: number): void {
    for (const a of this.list) a.draw(ctx, g, t);
  }

  /** Вудильник під точкою (для підказки). */
  at(x: number, y: number, g: Geo): Angler | null {
    for (const a of this.list) {
      const L = a.size(g);
      const dx = (a.x - x) / (L * 0.55);
      const dy = (a.y + a.bob() - y) / (L * 0.4);
      if (dx * dx + dy * dy < 1) return a;
    }
    return null;
  }
}

const C = {
  ink: '#121016',
  back: '#3A2F48',
  side: '#55466A',
  belly: '#7B6A86',
  fin: '#2C2338',
  tooth: '#F1ECDD',
  mouth: '#1A0710',
  lure: '#FF4F6E',
  lureCore: '#FFE3E8',
  eye: '#E8E2D0',
  spot: '#6C5A80',
};

/** Малює вудильника мордою вправо, центр тіла в (0,0), довжина L. */
function drawAngler(ctx: CanvasRenderingContext2D, L: number, t: number): void {
  const lw = Math.max(1.5, L * 0.025);
  const P = (x: number, y: number): [number, number] => [x * L, y * L];
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = lw;
  const sway = Math.sin(t * 2.2) * 0.12;
  const open = 0.5 + 0.5 * Math.sin(t * 0.8);

  // Хвіст: віяло з рваним краєм.
  ctx.save();
  ctx.translate(...P(-0.42, 0.02));
  ctx.rotate(sway);
  ctx.beginPath();
  ctx.moveTo(0, -0.05 * L);
  ctx.lineTo(-0.2 * L, -0.2 * L);
  ctx.lineTo(-0.17 * L, -0.1 * L);
  ctx.lineTo(-0.23 * L, -0.04 * L);
  ctx.lineTo(-0.18 * L, 0.02 * L);
  ctx.lineTo(-0.23 * L, 0.1 * L);
  ctx.lineTo(-0.19 * L, 0.18 * L);
  ctx.lineTo(0, 0.06 * L);
  ctx.closePath();
  ctx.fillStyle = C.fin;
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Спинний гребінь-колючки.
  for (let i = 0; i < 4; i++) {
    const x = -0.05 - i * 0.08;
    ctx.beginPath();
    ctx.moveTo(...P(x + 0.04, -0.22 + i * 0.04));
    ctx.lineTo(...P(x - 0.02, -0.34 + i * 0.06));
    ctx.lineTo(...P(x - 0.03, -0.2 + i * 0.04));
    ctx.closePath();
    ctx.fillStyle = C.fin;
    ctx.fill();
    ctx.stroke();
  }

  // Паща: темна порожнина між щелепами.
  const jawA = 0.12 + open * 0.22;
  ctx.beginPath();
  ctx.moveTo(...P(0.05, 0.05));
  ctx.lineTo(...P(0.44, -0.06));
  ctx.lineTo(...P(0.05 + Math.cos(jawA) * 0.42, 0.05 + Math.sin(jawA) * 0.42));
  ctx.closePath();
  ctx.fillStyle = C.mouth;
  ctx.fill();

  // Тіло: велика кругла голова, що звужується до хвоста.
  const body = new Path2D();
  body.moveTo(...P(-0.44, -0.04));
  body.quadraticCurveTo(...P(-0.3, -0.22), ...P(-0.05, -0.27));
  body.quadraticCurveTo(...P(0.3, -0.3), ...P(0.44, -0.06));
  body.lineTo(...P(0.12, 0.03));
  body.quadraticCurveTo(...P(0.02, 0.2), ...P(-0.15, 0.17));
  body.quadraticCurveTo(...P(-0.35, 0.12), ...P(-0.44, 0.06));
  body.closePath();
  const bg = ctx.createLinearGradient(0, -0.28 * L, 0, 0.2 * L);
  bg.addColorStop(0, C.back);
  bg.addColorStop(0.6, C.side);
  bg.addColorStop(1, C.belly);
  ctx.fillStyle = bg;
  ctx.fill(body);
  // Плями-бородавки.
  ctx.save();
  ctx.clip(body);
  ctx.fillStyle = C.spot;
  for (const [x, y, r] of [[-0.1, -0.16, 0.025], [0.08, -0.2, 0.02], [-0.25, -0.08, 0.02], [0.2, -0.17, 0.015], [-0.02, -0.06, 0.018], [-0.3, 0.04, 0.015]]) {
    ctx.beginPath();
    ctx.arc(...P(x, y), r * L, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.stroke(body);

  // Верхні зуби: довгі голки, криво стирчать донизу.
  const upper: [number, number, number][] = [[0.4, -0.05, 0.1], [0.33, -0.03, 0.13], [0.26, -0.015, 0.09], [0.19, 0.0, 0.12], [0.13, 0.015, 0.08]];
  for (const [x, y, l] of upper) {
    ctx.beginPath();
    ctx.moveTo(...P(x - 0.015, y));
    ctx.lineTo(...P(x + 0.015, y - 0.005));
    ctx.lineTo(...P(x - 0.01, y + l));
    ctx.closePath();
    ctx.fillStyle = C.tooth;
    ctx.fill();
    ctx.lineWidth = lw * 0.5;
    ctx.stroke();
  }

  // Нижня щелепа виступає вперед, із рядом голок угору.
  ctx.save();
  ctx.translate(...P(0.05, 0.05));
  ctx.rotate(jawA - 0.12);
  const jaw = new Path2D();
  jaw.moveTo(0, 0);
  jaw.lineTo(0.44 * L, -0.02 * L);
  jaw.quadraticCurveTo(0.46 * L, 0.06 * L, 0.36 * L, 0.08 * L);
  jaw.quadraticCurveTo(0.15 * L, 0.12 * L, -0.04 * L, 0.06 * L);
  jaw.closePath();
  for (const [x, l] of [[0.4, 0.13], [0.33, 0.1], [0.26, 0.14], [0.19, 0.09], [0.12, 0.11]]) {
    ctx.beginPath();
    ctx.moveTo((x - 0.015) * L, 0);
    ctx.lineTo((x + 0.015) * L, 0);
    ctx.lineTo((x + 0.01) * L, -l * L);
    ctx.closePath();
    ctx.fillStyle = C.tooth;
    ctx.fill();
    ctx.lineWidth = lw * 0.5;
    ctx.stroke();
  }
  ctx.fillStyle = C.belly;
  ctx.fill(jaw);
  ctx.lineWidth = lw;
  ctx.stroke(jaw);
  ctx.restore();

  // Грудний плавець.
  ctx.save();
  ctx.translate(...P(-0.08, 0.06));
  ctx.rotate(Math.sin(t * 2.6) * 0.25);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-0.1 * L, 0.05 * L, -0.14 * L, 0.14 * L);
  ctx.lineTo(-0.08 * L, 0.11 * L);
  ctx.lineTo(-0.05 * L, 0.14 * L);
  ctx.quadraticCurveTo(0.0, 0.08 * L, 0.04 * L, 0.01 * L);
  ctx.closePath();
  ctx.fillStyle = C.fin;
  ctx.fill();
  ctx.lineWidth = lw * 0.8;
  ctx.stroke();
  ctx.restore();

  // Маленьке злe око з крихітною зіницею.
  ctx.lineWidth = lw * 0.7;
  ctx.beginPath();
  ctx.arc(...P(0.2, -0.16), 0.045 * L, 0, Math.PI * 2);
  ctx.fillStyle = C.eye;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(...P(0.215, -0.16), 0.014 * L, 0, Math.PI * 2);
  ctx.fillStyle = C.ink;
  ctx.fill();
  // Насуплена брова.
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(...P(0.14, -0.235));
  ctx.lineTo(...P(0.27, -0.19));
  ctx.stroke();

  // Вудилище з чола й приманка, що світиться.
  const sw = Math.sin(t * 1.7);
  const lx = 0.62 + sw * 0.04;
  const ly = -0.42 - sw * 0.03;
  ctx.lineWidth = lw * 0.8;
  ctx.beginPath();
  ctx.moveTo(...P(0.12, -0.27));
  ctx.quadraticCurveTo(...P(0.3, -0.62), ...P(lx, ly));
  ctx.stroke();
  const [ex, ey] = P(lx, ly + 0.03);
  const pulse = 0.75 + 0.25 * Math.sin(t * 4);
  const glow = ctx.createRadialGradient(ex, ey, 0, ex, ey, 0.32 * L);
  glow.addColorStop(0, `rgba(255,79,110,${0.55 * pulse})`);
  glow.addColorStop(1, 'rgba(255,79,110,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(ex, ey, 0.32 * L, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ex, ey, 0.05 * L, 0, Math.PI * 2);
  ctx.fillStyle = C.lure;
  ctx.fill();
  ctx.lineWidth = lw * 0.7;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(ex - 0.015 * L, ey - 0.015 * L, 0.018 * L, 0, Math.PI * 2);
  ctx.fillStyle = C.lureCore;
  ctx.fill();
}
