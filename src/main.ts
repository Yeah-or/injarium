import './style.css';
import { CONFIG, KINDS } from './config';
import { DemoStream, randomTx } from './demo';
import { Ocean } from './ecosystem';
import { drawBoat, drawLand, drawLineAndHook, drawSky, drawWater, makeGeo, type Geo } from './scene';
import { loadSprites } from './sprites';

const params = new URLSearchParams(location.search);
const showFps = params.has('fps');
/** ?stress=1 — у 4 рази більше транзакцій, щоб перевірити продуктивність на лімітах. */
const stress = params.has('stress');

const canvas = document.getElementById('ocean') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const demoBadge = document.getElementById('demo-badge')!;
const fpsEl = document.getElementById('fps')!;
const whaleBanner = document.getElementById('whale-banner')!;

loadSprites(['pip.png', 'boat.png', ...KINDS.map((k) => k.sprite)]);

let geo: Geo = makeGeo(window.innerWidth, window.innerHeight);
const ocean = new Ocean();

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

function formatUsd(v: number): string {
  if (v >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(1)}k`;
  return `$${v.toFixed(0)}`;
}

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

// ---------- Джерело даних ----------

// Живий потік Injective з'явиться на етапі 4; поки що завжди демо.
const demo = new DemoStream(stress ? 4 : 1);
demoBadge.hidden = false;
// Під час старту показуємо всіх шість категорій, щоб океан не був порожнім.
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

function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  t += dt;
  const t0 = performance.now();

  for (const tx of demo.tick(dt)) ocean.add(tx, geo);
  ocean.update(dt, geo);

  const g = geo;
  drawSky(ctx, g, t);
  drawLand(ctx, g, t);
  drawWater(ctx, g, t);

  // Великі позаду, дрібні попереду.
  const buckets = ocean.buckets;
  for (let r = buckets.length - 1; r >= 0; r--) for (const f of buckets[r]) f.draw(ctx, g);

  const tip = drawBoat(ctx, g, t);
  const hook = {
    x: tip.x + Math.sin(t * 0.8) * 6 * g.scale,
    y: g.waterTop + g.waterH * CONFIG.HOOK_REST_DEPTH + Math.sin(t * 1.3) * 4 * g.scale,
  };
  drawLineAndHook(ctx, g, tip, hook, t);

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
(window as unknown as { ocean: Ocean }).ocean = ocean;
