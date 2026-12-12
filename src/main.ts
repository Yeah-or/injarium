import './style.css';
import { CONFIG, KINDS } from './config';
import { DemoStream, randomTx } from './demo';
import { Fish } from './fish';
import { drawBoat, drawLand, drawLineAndHook, drawSky, drawWater, makeGeo, type Geo } from './scene';
import { loadSprites } from './sprites';
import type { Tx } from './types';

const params = new URLSearchParams(location.search);
const showFps = params.has('fps');

const canvas = document.getElementById('ocean') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const demoBadge = document.getElementById('demo-badge')!;
const fpsEl = document.getElementById('fps')!;

loadSprites(['pip.png', 'boat.png', ...KINDS.map((k) => k.sprite)]);

let geo: Geo = makeGeo(window.innerWidth, window.innerHeight);

function resize(): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  geo = makeGeo(w, h);
}
window.addEventListener('resize', resize);
resize();

// Риби, розкладені за категоріями (індекс = ранг у KINDS).
const buckets: Fish[][] = KINDS.map(() => []);

/** Прибирає найстаріших дрібних, якщо перевищено ліміти. Акули й кити не зникають. */
function enforceLimits(): void {
  const alive = (arr: Fish[]) => arr.filter((f) => !f.dismissed);
  const plankton = alive(buckets[0]);
  for (let i = 0; i < plankton.length - CONFIG.LIMITS.plankton; i++) plankton[i].dismiss();

  const protectedFrom = KINDS.findIndex((k) => k.kind === 'shark');
  let others = 0;
  for (let r = 1; r < buckets.length; r++) others += alive(buckets[r]).length;
  let excess = others - CONFIG.LIMITS.others;
  for (let r = 1; r < protectedFrom && excess > 0; r++) {
    for (const f of alive(buckets[r])) {
      if (excess <= 0) break;
      f.dismiss();
      excess--;
    }
  }
}

function addTx(tx: Tx, startAge = 0): void {
  const f = new Fish(tx, geo, startAge);
  buckets[f.rank].push(f);
  enforceLimits();
}

// Джерело даних. Живий потік Injective з'явиться на етапі 4; поки що завжди демо.
const demo = new DemoStream();
demoBadge.hidden = false;
// Під час старту показуємо всіх шість категорій, щоб океан не був порожнім.
for (const k of KINDS) addTx(randomTx(k.kind), Math.random() * 5);
for (let i = 0; i < CONFIG.DEMO.warmup; i++) addTx(randomTx(), Math.random() * 5);
for (let i = 0; i < CONFIG.DEMO.planktonPerSec * 5; i++) addTx(randomTx('plankton'), Math.random() * 5);

let last = performance.now();
let t = 0;
let frames = 0;
let fpsTime = 0;

function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  t += dt;

  for (const tx of demo.tick(dt)) addTx(tx);

  for (const bucket of buckets) {
    for (const f of bucket) f.update(dt, geo);
    let j = 0;
    for (const f of bucket) if (!f.dead) bucket[j++] = f;
    bucket.length = j;
  }

  const g = geo;
  drawSky(ctx, g, t);
  drawLand(ctx, g, t);
  drawWater(ctx, g, t);

  // Великі позаду, дрібні попереду.
  for (let r = buckets.length - 1; r >= 0; r--) for (const f of buckets[r]) f.draw(ctx, g);

  const tip = drawBoat(ctx, g, t);
  const hook = {
    x: tip.x + Math.sin(t * 0.8) * 6 * g.scale,
    y: g.waterTop + g.waterH * CONFIG.HOOK_REST_DEPTH + Math.sin(t * 1.3) * 4 * g.scale,
  };
  drawLineAndHook(ctx, g, tip, hook, t);

  if (showFps) {
    frames++;
    fpsTime += dt;
    if (fpsTime >= 0.5) {
      const count = buckets.reduce((a, b) => a + b.length, 0);
      fpsEl.textContent = `${Math.round(frames / fpsTime)} fps · ${count} істот`;
      frames = 0;
      fpsTime = 0;
    }
  }

  requestAnimationFrame(frame);
}

fpsEl.hidden = !showFps;
requestAnimationFrame(frame);
