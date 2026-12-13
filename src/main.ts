import './style.css';
import { CONFIG, KINDS } from './config';
import { DemoStream, randomTx } from './demo';
import { Ocean } from './ecosystem';
import type { Fish } from './fish';
import { Fisher } from './fishing';
import { GoldenThreshold } from './golden';
import { drawBoat, drawLand, drawLineAndHook, drawSky, drawWater, makeGeo, type Geo, type Point } from './scene';
import { loadSprites } from './sprites';
import { formatUsd, initCatchUi } from './ui';

const params = new URLSearchParams(location.search);
const showFps = params.has('fps');
/** ?stress=1 — у 4 рази більше транзакцій, щоб перевірити продуктивність на лімітах. */
const stress = params.has('stress');
/** ?gold=N — у демо золота рибка в середньому раз на N секунд (для перевірки риболовлі). */
const goldEvery = Number(params.get('gold')) || CONFIG.DEMO.goldenEverySec;

const canvas = document.getElementById('ocean') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const demoBadge = document.getElementById('demo-badge')!;
const fpsEl = document.getElementById('fps')!;
const whaleBanner = document.getElementById('whale-banner')!;

loadSprites(['pip.png', 'boat.png', 'golden.png', ...KINDS.map((k) => k.sprite)]);

let geo: Geo = makeGeo(window.innerWidth, window.innerHeight);
const ocean = new Ocean();
const fisher = new Fisher();
const golden = new GoldenThreshold();
const ui = initCatchUi();

function resize(): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const next = makeGeo(w, h);
  ocean.resize(geo, next);
  geo = next;
}
window.addEventListener('resize', resize);
resize();

// ---------- Банер кита ----------

let bannerTimer = 0;
ocean.events.onWhale = (f) => {
  whaleBanner.textContent = '';
  const title = document.createElement('strong');
  title.textContent = 'Кит у воді!';
  const sum = document.createElement('span');
  sum.className = 'sum';
  sum.textContent = `${formatUsd(f.tx.usd)} ${f.tx.token}`;
  const from = document.createElement('span');
  from.className = 'from';
  from.textContent = f.tx.from;
  whaleBanner.append(title, sum, from);
  whaleBanner.classList.add('show');
  window.clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(() => whaleBanner.classList.remove('show'), CONFIG.WHALE_BANNER_SEC * 1000);
};

// ---------- Золоті рибки ----------

ocean.events.onGolden = (f) => fisher.add(f);
let catches = 0;
fisher.onCatch = (f: Fish) => {
  catches++;
  ui.addCatch(f.tx, catches);
};

/** Додає транзакцію в океан; золота вона чи ні, вирішує поріг за хешем. */
function addTx(tx: Parameters<Ocean['add']>[0], g: Geo): void {
  ocean.add(tx, g, { golden: golden.isGolden(tx.hash) });
}

// ---------- Джерело даних ----------

// Живий потік Injective з'явиться на етапі 4; поки що завжди демо.
const demo = new DemoStream(stress ? 4 : 1);
demoBadge.hidden = false;
// У демо N24 рахуємо з темпу демо-потоку так, щоб золота рибка була раз на goldEvery секунд.
const demoRate = (CONFIG.DEMO.txPerSec + CONFIG.DEMO.planktonPerSec) * (stress ? 4 : 1);
golden.set(CONFIG.GOLDEN_PER_DAY, CONFIG.GOLDEN_PER_DAY * goldEvery * demoRate);
ui.setOdds(golden.oneIn, true);

// Під час старту показуємо всіх шість категорій, щоб океан не був порожнім. Золотих серед них немає.
const warm = { silent: true };
for (const k of KINDS) ocean.add(randomTx(k.kind), geo, { ...warm, startAge: Math.random() * 5 });
for (let i = 0; i < CONFIG.DEMO.warmup; i++) ocean.add(randomTx(), geo, { ...warm, startAge: Math.random() * 5 });
for (let i = 0; i < CONFIG.DEMO.planktonPerSec * 5; i++) {
  ocean.add(randomTx('plankton'), geo, { ...warm, startAge: Math.random() * 5 });
}

// ---------- Головний цикл ----------

let last = performance.now();
let t = 0;
let frames = 0;
let fpsTime = 0;
let workMs = 0;
let tip: Point = { x: geo.w * CONFIG.BOAT_X_RATIO, y: geo.waterTop * 0.5 };
let hold: Point = { ...tip };

function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  t += dt;
  const t0 = performance.now();
  const g = geo;

  for (const tx of demo.tick(dt)) addTx(tx, g);
  // Риболовля рахується від кінчика вудки з минулого кадру: різниця в один кадр непомітна.
  fisher.update(dt, g, tip, hold, t);
  ocean.update(dt, g);

  drawSky(ctx, g, t);
  drawLand(ctx, g, t);
  drawWater(ctx, g, t);

  // Великі позаду, дрібні попереду; золоті — поверх усіх.
  const buckets = ocean.buckets;
  const gold: Fish[] = [];
  for (let r = buckets.length - 1; r >= 0; r--) {
    for (const f of buckets[r]) {
      if (f.golden) gold.push(f);
      else f.draw(ctx, g);
    }
  }
  for (const f of gold) if (!f.caught) f.draw(ctx, g);

  const boat = drawBoat(ctx, g, t, { mood: fisher.mood, rodLift: fisher.rodLift, catches });
  tip = boat.tip;
  hold = boat.hold;
  drawLineAndHook(ctx, g, tip, fisher.hook, t, fisher.bobberDip);
  // Рибка, що летить у човен, малюється поверх човна.
  for (const f of gold) if (f.caught) f.draw(ctx, g);

  workMs += performance.now() - t0;
  if (showFps) {
    frames++;
    fpsTime += dt;
    if (fpsTime >= 0.5) {
      fpsEl.textContent = `${Math.round(frames / fpsTime)} fps · ${(workMs / frames).toFixed(1)} мс/кадр · ${ocean.count} істот · з'їдено ${ocean.eatenFish}`;
      frames = 0;
      fpsTime = 0;
      workMs = 0;
    }
  }

  requestAnimationFrame(frame);
}

fpsEl.hidden = !showFps;
requestAnimationFrame(frame);

// Для налагодження з консолі браузера.
Object.assign(window, { ocean, fisher, golden });
