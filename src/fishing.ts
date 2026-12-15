// Риболовля Pip.
// Pip сильнішає з кожною впійманою рибкою: спершу акула просто стягує його у воду; після кількох рибок
// він тримається довше й дрейфує з горщиком за акулою, а рибки допомагають йому повернутися; ще трохи —
// і він ловить акулу. Кита можна впіймати лише після кількох акул; до того кит фонтаном підкидає Pip у небо.
// Pip закидає вудку щоразу на іншу глибину й чекає. Риба, що пропливає поруч, може зацікавитися
// й сама підплисти до гачка: клюнути може будь-хто, крім планктону й китів. Золота рибка завжди
// пливе до гачка першою. Мальків і рибок Pip витягає одразу, скат трохи пручається, а з акулою
// починається боротьба на 5–10 секунд, після якої акула зриває волосінь і стягує Pip у воду.
import type { Angler } from './angler';
import { CONFIG } from './config';
import type { Ocean } from './ecosystem';
import type { Fish } from './fish';
import { fx } from './fx';
import { boatScale, surfaceY, type BoatPoints, type BoatState, type Geo, type LineMode, type PipMood, type Point } from './scene';

type Phase =
  | 'idle'
  | 'windup'
  | 'throw'
  | 'sink'
  | 'wait'
  | 'retrieve'
  | 'bite'
  | 'strike'
  | 'struggle'
  | 'reel'
  | 'land'
  | 'celebrate'
  | 'fight'
  | 'yank'
  | 'swim'
  | 'daze'
  | 'abite'
  | 'areel'
  | 'afright'
  | 'ashove'
  | 'climb'
  | 'rise'
  | 'launch'
  | 'air'
  | 'drop'
  | 'show';

const F = CONFIG.FISHING;
const ease = (u: number) => (u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2);
const clamp01 = (u: number) => Math.max(0, Math.min(1, u));
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
/** Акула чи кит: тримаємо за пащу, а не підвішуємо одразу. */
const big = (f: Fish) => f.kind === 'shark' || f.kind === 'whale';

export class Fisher {
  private queue: Fish[] = [];
  /** Риба, що пливе до гачка або вже на ньому. */
  private fish: Fish | null = null;
  phase: Phase = 'idle';
  private pt = 0;
  private dur = 1;
  private from: Point = { x: 0, y: 0 };
  private to: Point = { x: 0, y: 0 };
  private checkIn = 0;
  private splashIn = 0;
  /** Звідки акула тягне: 1 — праворуч від човна, -1 — ліворуч. */
  private away = 1;
  private jerk = 0;
  /** Як закінчиться боротьба: lose — стягне у воду, drift — Pip дрейфує за акулою й падає далі, win — улов. */
  private mode: 'lose' | 'drift' | 'win' = 'lose';
  /** Риба-вудильник на гачку (з далекого плану припливла по наживку). */
  private angler: Angler | null = null;
  /** Вудильник уже пливе до наживки: інших рибок не кличемо. */
  anglerComing = false;
  /** Рибки, що допомагають Pip повернутися в горщик. */
  private helpers: Fish[] = [];
  /** Сила Pip: скільки впіймано дрібних рибок, акул і китів. */
  power = { fish: 0, sharks: 0, whales: 0 };
  onPower?: () => void;

  hook: Point = { x: 0, y: 0 };
  /** Кінчик вудки з останнього кадру: звідти йде волосінь. */
  private tip: Point = { x: 0, y: 0 };
  private hookReady = false;
  line: LineMode = 'air';
  bobberDip = 0;
  /** Стан човна для малювання. */
  boat: BoatState = { mood: 'normal', rodLift: 0, rodBend: 0, lean: 0, tilt: 0, shiftX: 0, pipOut: false, lift: 0, spin: 0 };
  /** Pip поза човном. */
  pipPos: Point = { x: 0, y: 0 };
  pipRot = 0;

  onCatch?: (f: Fish) => void;
  onEscape?: (f: Fish) => void;

  private ocean: Ocean;

  constructor(ocean: Ocean) {
    this.ocean = ocean;
  }

  /** Золота рибка: стає в чергу й пливе до гачка першою. */
  add(f: Fish): void {
    this.queue.push(f);
  }

  get busy(): number {
    return this.queue.length + (this.fish ? 1 : 0);
  }

  get mood(): PipMood {
    return this.boat.mood;
  }

  /** Риба, яку зараз ловлять (для налагодження). */
  get current(): Fish | null {
    return this.fish;
  }

  update(dt: number, g: Geo, pts: BoatPoints, t: number): void {
    this.tip = pts.tip;
    const s = g.scale;
    const tip = pts.tip;
    const B = this.boat;
    if (!this.hookReady) {
      this.hook = { x: tip.x + 4 * s, y: tip.y + 30 * s };
      this.hookReady = true;
    }
    this.pt += dt;
    const u = clamp01(this.pt / this.dur);
    const surf = surfaceY(g, this.hook.x, t);

    // Човен повертається до спокою, коли його ніхто не тягне.
    if (this.phase !== 'fight') {
      B.tilt += (0 - B.tilt) * Math.min(1, dt * 2);
      B.shiftX += (0 - B.shiftX) * Math.min(1, dt * 0.8);
      B.rodBend += (0 - B.rodBend) * Math.min(1, dt * 4);
      if (this.phase !== 'struggle') B.lean += (0 - B.lean) * Math.min(1, dt * 4);
    }

    this.updateQueue(g, t);

    const f = this.fish;
    // Риба висить на гачку: гачок у роті, волосінь іде просто в рот.
    const hangAt = (fish: Fish) => fish.hangFrom(this.hook.x, this.hook.y, g);

    switch (this.phase) {
      case 'idle': {
        // Гачок висить біля кінчика вудки.
        this.line = 'air';
        this.follow({ x: tip.x + 4 * s, y: tip.y + 30 * s }, dt, 8);
        B.rodLift += (0 - B.rodLift) * Math.min(1, dt * 4);
        if (this.pt > this.dur) {
          B.mood = 'focus';
          this.go('windup', 0.5);
        }
        break;
      }
      case 'windup': {
        // Замах назад.
        B.rodLift = -ease(u);
        this.follow({ x: tip.x + 4 * s, y: tip.y + 26 * s }, dt, 14);
        if (u >= 1) {
          const bx = g.w * CONFIG.BOAT_X_RATIO;
          const lx = Math.min(g.w - 50 * s, bx + rand(F.castDist[0], F.castDist[1]) * g.w);
          this.from = { ...this.hook };
          this.to = { x: lx, y: surfaceY(g, lx, t) };
          this.target = g.waterTop + rand(F.castDepth[0], F.castDepth[1]) * g.waterH;
          this.go('throw', 0.75);
        }
        break;
      }
      case 'throw': {
        // Вудка різко йде вперед, гачок летить дугою.
        B.rodLift = u < 0.25 ? lerp(-1, 0.45, u / 0.25) : lerp(0.45, 0, (u - 0.25) / 0.75);
        const e = 1 - (1 - u) * (1 - u);
        this.hook.x = lerp(this.from.x, this.to.x, e);
        this.hook.y = lerp(this.from.y, this.to.y, e) - Math.sin(Math.PI * e) * 90 * s;
        this.line = 'air';
        if (u >= 1) {
          fx.splash(this.hook.x, surfaceY(g, this.hook.x, t), s, 0.35);
          B.mood = 'normal';
          this.go('sink', 99);
        }
        break;
      }
      case 'sink': {
        this.line = 'water';
        this.hook.y = Math.max(surf + 6 * s, this.hook.y + F.sinkSpeed * s * dt);
        if (this.hook.y >= this.target) {
          this.hook.y = this.target;
          this.checkIn = F.biteCheckSec;
          this.go('wait', rand(F.waitSec[0], F.waitSec[1]));
        }
        break;
      }
      case 'wait': {
        this.line = 'water';
        this.hook.x += Math.sin(t * 0.7) * 4 * s * dt;
        this.hook.y = this.target + Math.sin(t * 1.1) * 4 * s;
        this.bobberDip = 0;
        if (f) {
          // Хтось пливе до гачка.
          B.mood = 'focus';
          this.bobberDip = Math.sin(t * 9) * 0.15;
          this.steerToHook(f, g);
          f.lureT += dt;
          const L = f.displaySize(g);
          const d = Math.hypot(f.x - f.lure!.x, f.y - f.lure!.y);
          if (d < Math.max(12 * s, L * 0.18)) {
            this.hookFish(f, g);
            break;
          }
          if (f.lureT > F.lureMaxSec || f.dismissed || f.eaten) this.release();
        } else if (this.anglerComing) {
          // З глибини пливе вудильник — Pip насторожено дивиться у воду.
          B.mood = 'focus';
          this.bobberDip = Math.sin(t * 5) * 0.08;
        } else {
          B.mood = 'normal';
          this.pickBiter(dt, g);
        }
        if (!this.fish && !this.anglerComing && this.pt > this.dur) this.go('retrieve', 1.4);
        break;
      }
      case 'retrieve': {
        // Змотує: гачок спливає й повертається до вудки.
        this.from = this.from.x ? this.from : { ...this.hook };
        const target = { x: tip.x + 4 * s, y: tip.y + 30 * s };
        this.follow(target, dt, 3.2);
        this.line = this.hook.y > surf ? 'water' : 'air';
        B.rodLift = Math.sin(this.pt * 12) * 0.05;
        if (u >= 1) this.go('idle', rand(0.6, 1.4));
        break;
      }
      case 'bite': {
        if (!f) return this.go('idle', 1);
        // Поплавок смикається.
        this.bobberDip = Math.sin(this.pt * 28) * 0.9;
        this.hook.y += Math.sin(this.pt * 30) * 0.6 * s;
        if (big(f)) this.holdShark(f, g);
        else hangAt(f);
        if (u >= 1) this.go('strike', 0.35);
        break;
      }
      case 'strike': {
        if (!f) return this.go('idle', 1);
        // Підсікання.
        B.rodLift = ease(u);
        this.bobberDip = 0;
        if (big(f)) {
          this.holdShark(f, g);
          if (u >= 1) {
            this.away = f.x >= g.w * CONFIG.BOAT_X_RATIO + this.boat.shiftX ? 1 : -1;
            this.from = { x: f.x, y: f.y };
            this.splashIn = 0;
            const P = F.power;
            if (f.kind === 'whale') {
              // Кит: до кількох впійманих акул — фонтан підкидає Pip; після — улов.
              this.mode = this.power.sharks >= P.whaleAfterSharks ? 'win' : 'lose';
              if (this.mode === 'lose') this.go('rise', F.whaleRiseSec);
              else this.go('fight', rand(F.whaleFightSec[0], F.whaleFightSec[1]));
            } else {
              this.mode = this.power.fish >= P.sharkAfterFish ? 'win' : this.power.fish >= P.driftAfterFish ? 'drift' : 'lose';
              const sec = this.mode === 'lose' ? F.sharkFightSec : this.mode === 'drift' ? F.driftFightSec : F.winFightSec;
              this.go('fight', rand(sec[0], sec[1]));
            }
          }
          break;
        }
        this.hook.y -= 18 * s * dt * 3;
        hangAt(f);
        if (u >= 1) {
          if (f.kind === 'ray') this.go('struggle', rand(F.raySec[0], F.raySec[1]));
          else this.startReel();
        }
        break;
      }
      case 'struggle': {
        if (!f) return this.go('idle', 1);
        // Скат пручається: смикає волосінь у різні боки.
        B.mood = 'strain';
        B.rodLift = 0.6;
        B.rodBend = 0.45 + Math.sin(this.pt * 11) * 0.15;
        B.lean = -0.12 + Math.sin(this.pt * 9) * 0.05;
        this.hook.x += Math.sin(this.pt * 7) * 60 * s * dt;
        this.hook.y += Math.cos(this.pt * 5) * 40 * s * dt;
        this.line = 'taut';
        hangAt(f);
        if (Math.random() < dt * 2) fx.bubbles(f.x, f.y, 2, s);
        if (u >= 1) this.startReel();
        break;
      }
      case 'reel': {
        if (!f) return this.go('idle', 1);
        // Витягує рибу з води до кінчика вудки; вудка тремтить.
        const e = ease(u);
        const to = { x: tip.x, y: tip.y + 26 * s + f.displaySize(g) * 0.1 };
        this.hook.x = lerp(this.from.x, to.x, e) + Math.sin(this.pt * 22) * 3 * s * (1 - u);
        this.hook.y = lerp(this.from.y, to.y, e);
        B.rodLift = 0.85 + Math.sin(this.pt * 26) * 0.08;
        B.mood = 'focus';
        this.line = 'taut';
        hangAt(f);
        if (this.hook.y < surf && this.from.y > surf && !this.splashIn) {
          fx.splash(this.hook.x, surf, s, 0.6);
          this.splashIn = 1;
        }
        if (u >= 1) {
          this.from = { x: f.x, y: f.y };
          f.caught = true;
          f.dismiss(CONFIG.GOLDEN.landSec);
          this.go('land', CONFIG.GOLDEN.landSec);
        }
        break;
      }
      case 'land': {
        if (!f) return this.go('idle', 1);
        if (f.kind === 'whale') {
          this.whaleShow(f, g, pts, t, u);
          break;
        }
        // Риба дугою летить у човен.
        f.x = lerp(this.from.x, pts.hold.x, u);
        f.y = lerp(this.from.y, pts.hold.y, u) - Math.sin(Math.PI * u) * 50 * s;
        B.rodLift = Math.max(0.3, B.rodLift - dt * 1.5);
        this.line = 'air';
        this.follow({ x: tip.x + 4 * s, y: tip.y + 30 * s }, dt, 6);
        if (u >= 1) {
          this.countCatch(f);
          this.onCatch?.(f);
          this.fish = null;
          B.mood = 'happy';
          this.go('celebrate', CONFIG.GOLDEN.celebrateSec * (f.kind === 'shark' ? 1.8 : 1));
        }
        break;
      }
      case 'celebrate': {
        if (this.bounce > 0) {
          // Горщик ще кілька разів підстрибує після жорсткого падіння.
          this.bounce = Math.max(0, this.bounce - dt * 0.9);
          B.lift = -Math.abs(Math.sin(this.pt * 9)) * 26 * s * this.bounce * this.bounce;
          B.tilt = Math.sin(this.pt * 11) * 0.25 * this.bounce;
          if (this.bounce === 0) {
            B.lift = 0;
            B.tilt = 0;
          }
        }
        B.rodLift = Math.max(0, B.rodLift - dt);
        this.line = 'air';
        this.follow({ x: tip.x + 4 * s, y: tip.y + 30 * s }, dt, 6);
        if (u >= 1) {
          B.mood = 'normal';
          this.go('idle', rand(0.8, 1.6));
        }
        break;
      }
      case 'fight': {
        if (!f) return this.go('idle', 1);
        this.fightShark(f, dt, g, t, u);
        if (u >= 1) {
          if (this.mode !== 'win') this.startYank(f, g, pts, t);
          else if (f.kind === 'whale') {
            // Кит утомився: спливає біля горщика й пускає святковий фонтан.
            this.from = { x: f.x, y: f.y };
            this.line = 'taut';
            this.go('land', F.whaleShowSec);
          } else {
            // Акула втомилася: Pip витягає її з води.
            f.landing = true;
            this.startReel(F.sharkReelSec);
          }
        }
        break;
      }
      case 'rise': {
        // Кит спливає просто під горщик…
        if (!f) return this.go('idle', 1);
        const bx = pts.pip.x;
        const L = f.size(g);
        const tx = bx + this.away * L * 0.1;
        const ty = surfaceY(g, tx, t) + L * 0.26;
        const e = ease(u);
        f.x = lerp(this.from.x, tx, e);
        f.y = lerp(this.from.y, ty, e);
        f.vx = 0;
        f.vy = 0;
        f.dir = this.away > 0 ? -1 : 1;
        this.holdShark(f, g);
        this.line = 'taut';
        B.mood = 'strain';
        B.rodBend = 0.5 + Math.sin(this.pt * 9) * 0.1;
        B.lean = -this.away * 0.15;
        if (Math.random() < dt * 4) fx.bubbles(f.x, f.y - L * 0.2, 2, s, 1.2);
        if (u >= 1) {
          // …і фонтаном зі свого дихала підкидає Pip разом із горщиком вище неба.
          const bh = f.pointAt(0.08, -0.2, g);
          fx.spout(bh.x, surfaceY(g, bh.x, t), s, 1.6);
          f.hooked = false;
          f.lure = null;
          f.life = f.age + 40;
          f.cruiseDir = this.away > 0 ? 1 : -1;
          this.onEscape?.(f);
          this.fish = null;
          this.line = 'none';
          B.mood = 'dizzy';
          this.go('launch', 0.7);
        }
        break;
      }
      case 'launch': {
        // Горщик злітає вгору й крутиться, фонтан б'є слідом.
        B.lift = -ease(u) * this.skyHigh(g);
        B.spin += dt * 9 * this.away;
        B.rodBend = 0;
        B.lean = 0;
        if (Math.random() < dt * 14) fx.spout(pts.pip.x, surfaceY(g, pts.pip.x, t), s, 1.2 * (1 - u));
        if (u >= 1) this.go('air', rand(F.airSec[0], F.airSec[1]));
        break;
      }
      case 'air': {
        // Pip десь у небі…
        B.lift = -this.skyHigh(g);
        if (u >= 1) this.go('drop', 0.55);
        break;
      }
      case 'drop': {
        // …і з розгону плюхається назад: великий сплеск, горщик підстрибує.
        B.lift = -this.skyHigh(g) * (1 - u * u);
        B.spin *= 1 - Math.min(1, dt * 6);
        if (u >= 1) {
          B.lift = 0;
          B.spin = 0;
          fx.splash(pts.pip.x, surfaceY(g, pts.pip.x, t), s, 2.6);
          fx.splash(pts.pip.x - 30 * s, surfaceY(g, pts.pip.x, t), s, 1.4);
          fx.splash(pts.pip.x + 30 * s, surfaceY(g, pts.pip.x, t), s, 1.4);
          fx.bubbles(pts.pip.x, surfaceY(g, pts.pip.x, t) + 30 * s, 10, s, 1.2);
          this.bounce = 1;
          this.hook = { x: tip.x + 4 * s, y: tip.y + 30 * s };
          this.line = 'air';
          B.mood = 'dizzy';
          this.go('celebrate', 2.2);
        }
        break;
      }
      case 'yank': {
        // Pip летить із човна в бік акули й плюхається у воду.
        const e = u;
        this.pipPos = {
          x: lerp(this.from.x, this.to.x, e),
          // Дуга не вища за край екрана: Pip завжди видно.
          y: lerp(this.from.y, this.to.y, e) - Math.sin(Math.PI * e) * Math.min(95 * s, Math.max(0, this.from.y - 64 * boatScale(g) * 0.75)),
        };
        this.pipRot = this.away * e * Math.PI * 1.6;
        B.mood = 'dizzy';
        if (u >= 1) {
          fx.splash(this.pipPos.x, surfaceY(g, this.pipPos.x, t), s, 1.4);
          fx.bubbles(this.pipPos.x, this.pipPos.y + 20 * s, 6, s);
          this.from = { ...this.pipPos };
          if (this.mode === 'drift') {
            // Упав далеко: спершу ~2 с приходить до тями, поки рибки підпливають.
            this.callHelpers(g);
            this.go('daze', F.dazeSec);
          } else this.go('swim', F.swimSec);
        }
        break;
      }
      case 'abite': {
        // Вудильник схопив наживку: поплавок пірнає, вудка гнеться.
        const a = this.angler;
        if (!a) return this.go('idle', 1);
        B.mood = 'focus';
        this.line = 'taut';
        this.bobberDip = 0.5;
        B.rodBend = 0.45 + Math.sin(this.pt * 20) * 0.1;
        this.hook.x += Math.sin(this.pt * 13) * 30 * s * dt;
        a.hold = { ...this.hook };
        if (u >= 1) {
          this.from = { ...this.hook };
          this.splashIn = 0;
          this.go('areel', F.anglerReelSec);
        }
        break;
      }
      case 'areel': {
        // Pip витягає… щось велике й темне.
        const a = this.angler;
        if (!a) return this.go('idle', 1);
        const e = ease(u);
        // Тримає на витягнутій вудці, подалі від себе.
        const side = tip.x >= pts.pip.x ? 1 : -1;
        const to = { x: tip.x + side * 55 * s, y: tip.y + 4 * s };
        this.hook.x = lerp(this.from.x, to.x, e) + Math.sin(this.pt * 22) * 3 * s * (1 - u);
        this.hook.y = lerp(this.from.y, to.y, e);
        B.rodLift = 0.85 + Math.sin(this.pt * 26) * 0.08;
        B.mood = 'strain';
        this.line = 'taut';
        a.hold = { ...this.hook };
        if (this.hook.y < surf && !this.splashIn) {
          fx.splash(this.hook.x, surf, s, 1.1);
          this.splashIn = 1;
        }
        if (u >= 1) this.go('afright', F.anglerFrightSec);
        break;
      }
      case 'afright': {
        // Перед носом — зубата паща зі світлом. Pip до смерті лякається: труситься й відхиляється.
        const a = this.angler;
        if (!a) return this.go('idle', 1);
        B.mood = 'scared';
        B.lean = -0.28;
        B.tilt = Math.sin(this.pt * 42) * 0.05;
        B.rodLift = 0.9 + Math.sin(this.pt * 34) * 0.05;
        const side = tip.x >= pts.pip.x ? 1 : -1;
        this.hook.x = tip.x + side * 55 * s + Math.sin(this.pt * 7) * 6 * s;
        this.hook.y = tip.y + 4 * s;
        this.line = 'taut';
        a.hold = { ...this.hook };
        a.snap = 0.55 + 0.45 * Math.sin(this.pt * 9);
        if (u >= 1) this.go('ashove', 0.5);
        break;
      }
      case 'ashove': {
        // …і з переляку щосили відштовхує її вудкою назад у воду.
        const a = this.angler;
        B.mood = 'scared';
        B.lean = lerp(-0.28, 0.22, ease(Math.min(1, u * 2)));
        B.tilt = 0;
        B.rodLift = lerp(0.9, 0.1, ease(u));
        const side = tip.x >= pts.pip.x ? 1 : -1;
        if (a) {
          this.hook = { x: tip.x + side * (55 + 40 * u) * s, y: tip.y + 4 * s - 10 * s * u };
          a.hold = { ...this.hook };
          if (u >= 0.4) {
            a.throwBack(side * 380 * s, -260 * s);
            this.angler = null;
            this.line = 'air';
          }
        } else this.follow({ x: tip.x + 4 * s, y: tip.y + 30 * s }, dt, 8);
        if (u >= 1) this.go('idle', 2.2);
        break;
      }
      case 'daze': {
        // Pip оглушений гойдається на воді, а рибки зграйкою підпливають до нього.
        const pipH = 64 * boatScale(g);
        const x = this.from.x + Math.sin(t * 0.9) * 4 * s;
        this.pipPos = { x, y: surfaceY(g, x, t) - pipH * 0.2 + Math.sin(t * 2.4) * 4 * s };
        this.pipRot = Math.sin(t * 1.6) * 0.35;
        B.mood = 'dizzy';
        if (this.helpers.length) this.guideHelpers(g, dt, false);
        if (Math.random() < dt * 2) fx.bubbles(x, this.pipPos.y + pipH * 0.3, 1, s);
        if (u >= 1) {
          this.from = { ...this.pipPos };
          this.go('swim', F.swimSec * (this.helpers.length ? 1.5 : 1));
        }
        break;
      }
      case 'swim': {
        // Pip пливе до човна; після дрейфу його несуть рибки, що щільно притулилися до нього.
        if (this.helpers.length) this.guideHelpers(g, dt, true);
        const target = { x: pts.pip.x + this.away * 70 * boatScale(g), y: 0 };
        const x = lerp(this.from.x, target.x, ease(u));
        const pipH = 64 * boatScale(g);
        this.pipPos = { x, y: surfaceY(g, x, t) - pipH * 0.24 + Math.sin(t * 3) * 3 * s };
        this.pipRot = Math.sin(t * 2.2) * 0.15 * (1 - u * 0.5);
        B.mood = u < 0.55 ? 'dizzy' : 'normal';
        if (Math.random() < dt * 1.5) fx.bubbles(x, this.pipPos.y + pipH * 0.3, 1, s);
        if (u >= 1) {
          this.from = { ...this.pipPos };
          fx.splash(this.pipPos.x, surfaceY(g, this.pipPos.x, t), s, 0.7);
          this.go('climb', this.helpers.length ? 1.1 : 0.8);
        }
        break;
      }
      case 'climb': {
        // Застрибує назад у човен.
        const e = ease(u);
        this.pipPos = {
          x: lerp(this.from.x, pts.pip.x, e),
          y: lerp(this.from.y, pts.pip.y, e) - Math.sin(Math.PI * u) * Math.min(70 * s, Math.max(0, pts.pip.y - 64 * boatScale(g) * 0.75)),
        };
        this.pipRot = lerp(0, -this.away * Math.PI * 2, e);
        B.mood = 'happy';
        if (this.helpers.length) {
          // Рибки підштовхують Pip знизу.
          this.guideHelpers(g, dt, true);
          if (Math.random() < dt * 6) fx.bubbles(this.pipPos.x, this.pipPos.y + 30 * s, 2, s, 0.8);
        }
        if (u >= 1) {
          this.releaseHelpers();
          B.pipOut = false;
          this.pipRot = 0;
          B.mood = 'normal';
          this.hook = { x: tip.x + 4 * s, y: tip.y + 30 * s };
          this.line = 'air';
          this.go('idle', rand(1.2, 2));
        }
        break;
      }
    }
  }

  private target = 0;

  private go(p: Phase, dur: number): void {
    this.phase = p;
    this.pt = 0;
    this.dur = dur;
    if (p === 'retrieve') this.from = { x: 0, y: 0 };
  }

  private follow(p: Point, dt: number, k: number): void {
    const a = Math.min(1, dt * k);
    this.hook.x += (p.x - this.hook.x) * a;
    this.hook.y += (p.y - this.hook.y) * a;
  }

  /** Золоті рибки чекають неподалік, доки гачок не опиниться у воді. */
  private updateQueue(g: Geo, t: number): void {
    this.queue = this.queue.filter((q) => !q.dead && !q.caught && !q.dismissed && q !== this.fish);
    const s = g.scale;
    const bx = g.w * CONFIG.BOAT_X_RATIO + g.w * 0.2;
    const by = g.waterTop + g.waterH * 0.22;
    this.queue.forEach((q, i) => {
      const a = t * 0.4 + i * 2.1;
      q.lure = { x: bx + Math.cos(a) * (50 + i * 25) * s, y: by + Math.sin(a) * 25 * s };
    });
  }

  /** Ціль для риби, що пливе до гачка: так, щоб рот опинився біля гачка. */
  private steerToHook(f: Fish, g: Geo): void {
    const L = f.displaySize(g);
    const side = this.hook.x >= f.x ? 1 : -1;
    f.lure = { x: this.hook.x - side * L * 0.42, y: this.hook.y + (f.kind === 'shark' ? -L * 0.04 : 0) };
  }

  /** Хто зацікавиться гачком: спершу золота рибка, потім будь-хто поруч. */
  private pickBiter(dt: number, g: Geo): void {
    const gold = this.queue.shift();
    if (gold) {
      this.lureFish(gold, g);
      return;
    }
    this.checkIn -= dt;
    if (this.checkIn > 0) return;
    this.checkIn = F.biteCheckSec;
    if (Math.random() > F.biteChance) return;
    const r = F.lureRadius * g.scale;
    const cands: Fish[] = [];
    let total = 0;
    this.ocean.nearby(this.hook.x, this.hook.y, r, (o) => {
      const w = F.biters[o.kind];
      if (!w || o.dismissed || o.eaten || o.golden || o.lure || o.hooked || o.tx.calf || o.podLead || o.state !== 'wander') return;
      if ((o.x - this.hook.x) ** 2 + (o.y - this.hook.y) ** 2 > r * r) return;
      cands.push(o);
      total += w;
    });
    let pick = Math.random() * total;
    for (const o of cands) {
      pick -= F.biters[o.kind]!;
      if (pick <= 0) {
        this.lureFish(o, g);
        return;
      }
    }
  }

  private lureFish(f: Fish, g: Geo): void {
    this.fish = f;
    f.lureT = 0;
    f.life = Infinity;
    f.state = 'wander';
    f.target = null;
    this.steerToHook(f, g);
  }

  /** Риба передумала: відпускаємо. */
  private release(): void {
    const f = this.fish;
    if (!f) return;
    f.lure = null;
    f.hooked = false;
    if (!f.golden) f.life = f.age + 15;
    else this.queue.unshift(f);
    this.fish = null;
  }

  private hookFish(f: Fish, g: Geo): void {
    f.hooked = true;
    f.lure = null;
    fx.bubbles(this.hook.x, this.hook.y, 4, g.scale, 0.8);
    this.go('bite', 0.5);
  }

  private startReel(sec: number = CONFIG.GOLDEN.reelSec): void {
    this.from = { ...this.hook };
    this.splashIn = 0;
    this.go('reel', sec);
  }

  private bounce = 0;

  /** На скільки підкинути горщик, щоб він сховався за верхнім краєм неба. */
  private skyHigh(g: Geo): number {
    return g.waterTop + 160 * boatScale(g);
  }

  /** Улов рахується в силу Pip. */
  private countCatch(f: Fish): void {
    if (f.kind === 'whale') this.power.whales++;
    else if (f.kind === 'shark') this.power.sharks++;
    else this.power.fish++;
    this.onPower?.();
  }

  /** Кличе кілька рибок поруч, щоб підштовхнули Pip назад у горщик. */
  private callHelpers(g: Geo): void {
    const r = F.helperRadius * g.scale;
    const cand: Fish[] = [];
    this.ocean.nearby(this.pipPos.x, this.pipPos.y + 60 * g.scale, r, (o: Fish) => {
      if ((o.kind === 'fry' || o.kind === 'fish') && !o.dismissed && !o.eaten && !o.golden && !o.lure && !o.hooked && !o.leaving) cand.push(o);
    });
    cand.sort((a, b) => Math.hypot(a.x - this.pipPos.x, a.y - this.pipPos.y) - Math.hypot(b.x - this.pipPos.x, b.y - this.pipPos.y));
    this.helpers = cand.slice(0, F.helpers);
  }

  /** Рибки-помічники тримаються під Pip; k — наскільки близько (1 — щільно під ним). */
  /**
   * Рибки-помічники. carry = false: підпливають до Pip. carry = true: щільно притуляються до нього знизу й з боків
   * (ставимо їх просто на місця) і пливуть разом із ним, тягнучи до горщика.
   */
  private guideHelpers(g: Geo, dt: number, carry: boolean): void {
    const pipH = 64 * boatScale(g);
    this.helpers = this.helpers.filter((h) => !h.dead && !h.dismissed && !h.eaten);
    const n = this.helpers.length;
    const to = this.away > 0 ? -1 : 1;
    this.helpers.forEach((h, i) => {
      // Місця довкола нижньої половини Pip: дугою від боку до боку.
      const a = Math.PI * (0.15 + 0.7 * (n > 1 ? i / (n - 1) : 0.5));
      const slot = { x: this.pipPos.x + Math.cos(a) * pipH * 0.42, y: this.pipPos.y + pipH * 0.08 + Math.sin(a) * pipH * 0.38 };
      h.lure = slot;
      h.lureT = 0;
      if (!carry) return;
      // Підтягуємо до свого місця: далеких — швидким ривком, близьких — щільно притискаємо.
      const dx = slot.x - h.x;
      const dy = slot.y - h.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.5) {
        const step = Math.min(d, Math.max(d * Math.min(1, dt * 10), 320 * g.scale * dt));
        h.x += (dx / d) * step;
        h.y += (dy / d) * step;
      }
      h.y += Math.sin(this.pt * 9 + i * 2) * 0.6;
      // Дивляться туди, куди тягнуть.
      h.vx = to * 40 * g.scale;
      h.vy = 0;
      h.cruiseDir = to;
    });
  }

  private releaseHelpers(): void {
    for (const h of this.helpers) {
      h.lure = null;
      h.lureT = 0;
    }
    this.helpers = [];
  }

  /** Впійманий кит спливає біля горщика, пускає святковий фонтан і повільно відпливає. */
  private whaleShow(f: Fish, g: Geo, pts: BoatPoints, t: number, u: number): void {
    const s = g.scale;
    const B = this.boat;
    const L = f.size(g);
    const tx = pts.pip.x + this.away * L * 0.62;
    const ty = surfaceY(g, tx, t) + L * 0.18;
    const e = ease(Math.min(1, u * 2.5));
    f.x = lerp(this.from.x, tx, e);
    f.y = lerp(this.from.y, ty, e);
    f.vx = 0;
    f.vy = 0;
    f.dir = this.away > 0 ? -1 : 1;
    this.holdShark(f, g);
    this.line = u < 0.4 ? 'taut' : 'none';
    B.mood = u < 0.4 ? 'strain' : 'happy';
    B.rodBend = u < 0.4 ? 0.4 : 0;
    B.lean = 0;
    if (u > 0.35 && Math.random() < 0.2) {
      const bh = f.pointAt(0.08, -0.2, g);
      fx.spout(bh.x, surfaceY(g, bh.x, t), s, 0.8);
    }
    if (u >= 1) {
      this.countCatch(f);
      this.onCatch?.(f);
      // Кита відпускаємо: він повільно відпливає за край.
      f.hooked = false;
      f.lure = null;
      f.caught = false;
      f.life = f.age + 30;
      f.cruiseDir = this.away > 0 ? 1 : -1;
      this.fish = null;
      this.hook = { x: this.tip.x + 4 * s, y: this.tip.y + 30 * s };
      this.line = 'air';
      B.mood = 'happy';
      this.go('celebrate', CONFIG.GOLDEN.celebrateSec * 2);
    }
  }

  /** Де поплавок, коли волосінь натягнута: там, де вона перетинає поверхню (так його й малюємо). */
  private bobberAt(g: Geo, t: number): Point | null {
    const tip = this.tip;
    const surf = surfaceY(g, this.hook.x, t);
    const k = (surf - tip.y) / Math.max(1, this.hook.y - tip.y);
    if (k <= 0 || k >= 1) return null;
    const x = tip.x + (this.hook.x - tip.x) * k;
    return { x, y: surfaceY(g, x, t) };
  }

  /** Акула на гачку: гачок у куточку пащі. */
  private holdShark(f: Fish, g: Geo): void {
    const p = f.pointAt(0.43, 0.058, g);
    this.hook.x = p.x;
    this.hook.y = p.y;
  }

  /** Гачок зараз у роті в риби (тоді малюємо лише кінчик біля губи, без черв'ячка). */
  get inMouth(): boolean {
    return (!!this.fish && this.fish.hooked && !this.fish.caught) || !!this.angler;
  }

  /** Чи вільна наживка для вудильника: гачок у воді, ніхто інший не пливе й не клює. */
  baitFree(): boolean {
    return this.phase === 'wait' && !this.fish && !this.angler && this.pt < this.dur - 3;
  }

  get hookAt(): Point {
    return this.hook;
  }

  /** Вудильник схопив наживку. */
  takeAngler(a: Angler): void {
    this.anglerComing = false;
    this.angler = a;
    fx.bubbles(this.hook.x, this.hook.y, 6, 1, 1);
    this.go('abite', 0.6);
  }

  /** Боротьба: акула тягне геть від човна, смикається; вудка гнеться, човен кренить, Pip упирається. */
  private fightShark(f: Fish, dt: number, g: Geo, t: number, u: number): void {
    const s = g.scale;
    const B = this.boat;
    const a = this.away;
    const L = f.size(g);
    // Ривки.
    if (Math.random() < dt * 1.4) this.jerk = 1;
    this.jerk = Math.max(0, this.jerk - dt * 2.5);
    const tx = Math.max(L * 0.6, Math.min(g.w - L * 0.6, this.from.x + B.shiftX + a * (40 + 150 * u) * s + Math.sin(this.pt * 1.7) * 35 * s + a * this.jerk * 30 * s));
    const ty = Math.max(g.waterTop + L * 0.4, Math.min(g.h - L * 0.3, this.from.y + (20 + 50 * u) * s + Math.sin(this.pt * 2.3) * 28 * s));
    const px = f.x;
    const py = f.y;
    const k = Math.min(1, dt * (2 + this.jerk * 4));
    f.x += (tx - f.x) * k;
    f.y += (ty - f.y) * k;
    const base = f.spec.speed * s;
    f.dir = a > 0 ? 1 : -1;
    f.vx = a * base * (1.2 + this.jerk);
    f.vy = (f.y - py) / Math.max(dt, 1e-3);
    void px;
    this.holdShark(f, g);
    this.line = 'taut';

    B.mood = 'strain';
    B.rodLift = 0.5;
    B.rodBend = 0.65 + Math.sin(this.pt * 8) * 0.12 + this.jerk * 0.2;
    B.tilt += (a * (0.1 + this.jerk * 0.06 + Math.sin(this.pt * 9) * 0.03) - B.tilt) * Math.min(1, dt * 5);
    // Сильніший Pip не падає одразу: горщик дрейфує по воді слідом за акулою.
    const driftTo = this.mode === 'drift' ? Math.min(g.w * 0.28, this.pt * 30 * s) : this.mode === 'win' ? Math.min(g.w * 0.12, this.pt * 18 * s) : Math.min(40 * s, this.pt * 9 * s);
    const bx0 = g.w * CONFIG.BOAT_X_RATIO;
    const room = a > 0 ? g.w - 80 * s - bx0 : bx0 - 80 * s;
    B.shiftX += (a * Math.min(driftTo, room) - B.shiftX) * Math.min(1, dt * 1.5);
    if (this.mode !== 'lose' && Math.random() < dt * 5) fx.splash(this.tip.x - a * 60 * s, surfaceY(g, this.tip.x - a * 60 * s, t), s, 0.3);
    B.lean = -a * (0.22 + Math.sin(this.pt * 7) * 0.06) + a * this.jerk * 0.15;

    // Бризки там, де волосінь входить у воду, і бульбашки від акули.
    this.splashIn -= dt;
    if (this.splashIn <= 0) {
      this.splashIn = rand(0.25, 0.45);
      const b = this.bobberAt(g, t);
      if (b) fx.splash(b.x, b.y, s, 0.35 + this.jerk * 0.4);
    }
    if (Math.random() < dt * 3) fx.bubbles(f.mouthX(g), f.y, 2, s);
  }

  /** Акула зриває волосінь і стягує Pip у воду. */
  private startYank(f: Fish, g: Geo, pts: BoatPoints, t: number): void {
    const s = g.scale;
    f.hooked = false;
    f.lure = null;
    f.life = f.age + 40;
    f.cruiseDir = this.away > 0 ? 1 : -1;
    f.vx = this.away * f.spec.speed * s * 2.5;
    this.onEscape?.(f);
    this.fish = null;
    this.line = 'none';
    this.boat.pipOut = true;
    this.boat.rodBend = 0;
    this.boat.lean = 0;
    this.from = { ...pts.pip };
    const lx = pts.pip.x + this.away * (this.mode === 'drift' ? 170 : 110) * boatScale(g);
    this.to = { x: lx, y: surfaceY(g, lx, t) - 64 * boatScale(g) * 0.24 };
    this.pipPos = { ...this.from };
    fx.splash(pts.pip.x + this.away * 40 * s, surfaceY(g, pts.pip.x, t), s, 0.8);
    this.go('yank', 0.9);
  }
}
