import './style.css';
import { CONFIG, KINDS } from './config';
import { DemoStream, randomTx } from './demo';
import { Ocean } from './ecosystem';
import { kindFor, type Fish } from './fish';
import { Fisher } from './fishing';
import { fx } from './fx';
import { findBeauty } from './beauty';
import { Megalodon } from './megalodon';
import { boatScale, drawBoat, drawLand, drawLineAndHook, drawPipFree, drawPrecip, drawSky, drawWater, makeGeo, setWeather, type BoatPoints, type Geo } from './scene';
import { Weather } from './weather';
import { loadSprites } from './sprites';
import { formatUsd, initCatchUi } from './ui';
import { initLangSwitch, onLangChange, t as tr } from './i18n';
import { initTooltip } from './tooltip';
import { Anglers } from './angler';
import { initInteract } from './interact';
import { onTradeTxResolved } from './tradeTx';
import type { Tx } from './types';

const params = new URLSearchParams(location.search);
const showFps = params.has('fps');
/** ?stress=1 — у 4 рази більше транзакцій, щоб перевірити продуктивність на лімітах. */
const stress = params.has('stress');
/** ?gold=N — у демо золота рибка в середньому раз на N секунд (для перевірки риболовлі). */
const goldEvery = Number(params.get('gold')) || CONFIG.DEMO.goldenEverySec;

const canvas = document.getElementById('ocean') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const demoBadge = document.getElementById('demo-badge')!;
const wxBadge = document.getElementById('weather')!;
const fpsEl = document.getElementById('fps')!;
const whaleBanner = document.getElementById('whale-banner')!;

loadSprites(['pip.png', 'pot.png', 'golden.png', ...KINDS.map((k) => k.sprite)]);

let geo: Geo = makeGeo(window.innerWidth, window.innerHeight);
const ocean = new Ocean();
const fisher = new Fisher(ocean);
initLangSwitch();
const ui = initCatchUi();
const anglers = new Anglers();
const tooltip = initTooltip(canvas, ocean, () => geo, anglers);

/** Поточний крок якості (CONFIG.QUALITY.steps): чіткість і кількість істот. */
const Q = CONFIG.QUALITY;
let quality = 0;
let viewW = 0;
let viewH = 0;

function resize(force = false): void {
  // На телефонах 100vh не збігається з видимою висотою (рядок адреси), тож беремо справжні розміри вікна.
  const w = Math.round(window.visualViewport?.width ?? window.innerWidth);
  const h = Math.round(window.innerHeight);
  if (!force && w === viewW && h === viewH) return;
  viewW = w;
  viewH = h;
  const dpr = Math.min(window.devicePixelRatio || 1, Q.steps[quality].dpr);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const next = makeGeo(w, h);
  ocean.resize(geo, next);
  geo = next;
}
const onResize = (): void => resize();
window.addEventListener('resize', onResize);
window.visualViewport?.addEventListener('resize', onResize);
window.addEventListener('orientationchange', () => setTimeout(onResize, 200));
resize(true);

/** Змінює крок якості: dpr полотна й ліміти істот. */
function setQuality(step: number): void {
  step = Math.max(0, Math.min(Q.steps.length - 1, step));
  if (step === quality) return;
  quality = step;
  ocean.limitK = Q.steps[step].limits;
  resize(true);
}

// ---------- Банер кита ----------

let bannerTimer = 0;
function showBanner(title: string, tx: { usd: number; token: string; from: string }, cls = '', sumText?: string): void {
  whaleBanner.textContent = '';
  whaleBanner.className = cls;
  const head = document.createElement('strong');
  head.textContent = title;
  const sum = document.createElement('span');
  sum.className = 'sum';
  sum.textContent = sumText ?? `${formatUsd(tx.usd)} ${tx.token}`;
  const from = document.createElement('span');
  from.className = 'from';
  from.textContent = tx.from;
  whaleBanner.append(head, sum, from);
  // Перезапуск анімації появи.
  void whaleBanner.offsetWidth;
  whaleBanner.classList.add('show');
  window.clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(() => whaleBanner.classList.remove('show'), CONFIG.WHALE_BANNER_SEC * 1000);
}
ocean.events.onWhale = (f) => {
  if (!mega.active) showBanner(tr('banner.whale'), f.tx);
};
ocean.events.onPod = (n) => {
  if (!mega.active) showBanner(tr('banner.pod', { n }), { usd: 0, token: '', from: '' }, 'pod', tr('pod.note'));
};

// ---------- Мегалодон ----------

const mega = new Megalodon();
mega.onAppear = (tx) => showBanner(tr('banner.mega'), tx, 'mega');

// ---------- Золоті рибки ----------

ocean.events.onGolden = (f) => fisher.add(f);
fisher.onCatch = (f: Fish) => {
  ui.addCatch(f.tx, f.golden);
};
fisher.onEscape = (f: Fish) => ui.addEscape(f.tx);

/** Сила Pip у панелі улову: скільки впіймано й що відкриється далі. */
const powerEl = document.getElementById('catch-power')!;
function renderPower(): void {
  const p = fisher.power;
  const P = CONFIG.FISHING.power;
  let hint: string;
  if (p.fish < P.driftAfterFish) hint = tr('power.drift', { n: P.driftAfterFish - p.fish });
  else if (p.fish < P.sharkAfterFish) hint = tr('power.shark', { n: P.sharkAfterFish - p.fish });
  else if (p.sharks < P.whaleAfterSharks) hint = tr('power.whale', { n: P.whaleAfterSharks - p.sharks });
  else hint = tr('power.max');
  powerEl.textContent = `${tr('power.label', { fish: p.fish, sharks: p.sharks, whales: p.whales })} ${hint}`;
}
fisher.onPower = renderPower;
onLangChange(renderPower);
renderPower();

/**
 * Додає транзакцію в океан. Гарна сума чи гарний хеш роблять рибку золотою (не частіше, ніж раз на minGapSec).
 * Угода на біржі не має власного хеша: її хеш перевіряємо, коли знайдеться транзакція ордера
 * (саме цей хеш видно за посиланням в Explorer, тож красу можна перевірити очима).
 */
let lastGold = -Infinity;
const tradeFish = new WeakMap<Tx, Fish>();
function addTx(tx: Tx, g: Geo): void {
  if (tx.risky) {
    // Ризикований дозвіл: у глибині пропливає риба-вудильник.
    if (anglers.add(tx, g) && !mega.active) showBanner(tr('banner.risky'), tx, 'risky', tr('risky.what'));
    return;
  }
  if (tx.old) {
    // Події з розігріву: просто наповнюють океан, без золота й банерів.
    ocean.add(tx, g, { silent: true, startAge: Math.random() * 5 });
    return;
  }
  // Менша транзакція з адреси кита, що зараз у воді, — китеня біля мами.
  if (tx.from && kindFor(tx).kind !== 'whale') {
    const mom = ocean.active.find((o) => o.kind === 'whale' && !o.tx.calf && o.tx.from === tx.from && !o.leaving && !o.dismissed && !o.caught);
    if (mom && !ocean.active.some((o) => o.mother === mom && !o.dismissed)) {
      tx.calf = true;
      ocean.add(tx, g).mother = mom;
      return;
    }
  }
  if (tx.usd >= CONFIG.MEGALODON.minUsd) mega.trigger(tx);
  const trade = !!tx.what;
  const b = findBeauty(trade ? { usd: tx.usd, hash: tx.txHash ?? '' } : tx);
  const golden = !!b && t - lastGold >= CONFIG.BEAUTY.minGapSec;
  if (golden) {
    lastGold = t;
    tx.beauty = b;
  }
  const f = ocean.add(tx, g, { golden });
  if (trade && !golden && !tx.txHash) tradeFish.set(tx, f);
}
onTradeTxResolved((tx) => {
  const f = tradeFish.get(tx);
  if (!f || !tx.txHash) return;
  tradeFish.delete(tx);
  const b = findBeauty({ usd: 0, hash: tx.txHash });
  if (!b || t - lastGold < CONFIG.BEAUTY.minGapSec) return;
  tx.beauty = b;
  if (ocean.promote(f)) lastGold = t;
});

// ---------- Джерело даних ----------

/** Звідки беремо транзакції: живий потік Injective або демо (?demo=1 чи коли API недоступний). */
let stream: { tick(dt: number): Parameters<Ocean['add']>[0][] };

/** Позначка «демо» / «наживо» поточною мовою. */
let badgeMode: { live: boolean; why?: string } = { live: false };
function renderBadge(): void {
  demoBadge.hidden = false;
  demoBadge.textContent = tr(badgeMode.live ? 'badge.live' : 'badge.demo');
  demoBadge.className = badgeMode.live ? 'badge live' : 'badge';
  demoBadge.title = badgeMode.live
    ? tr('badge.liveTitle')
    : badgeMode.why
      ? tr('badge.demoFail', { why: badgeMode.why })
      : tr('badge.demoTitle');
}
onLangChange(renderBadge);

// ---------- Погода (за зміною ціни INJ за 24 год) ----------

const weather = new Weather(params.has('demo') || stress);
setWeather(weather);
const WX_ICON = { clear: '☀️', light: '⛅', cloudy: '☁️', precip: '🌧️', storm: '⛈️' } as const;
let wxShown = '';
function renderWeather(): void {
  const c = weather.change;
  if (c === null) {
    wxBadge.hidden = true;
    return;
  }
  const sky = weather.sky;
  const icon = sky === 'precip' && weather.snow ? '🌨️' : WX_ICON[sky];
  const pct = `${c > 0 ? '+' : c < 0 ? '−' : ''}${Math.abs(c).toFixed(1)}%`;
  const text = `${icon}${weather.windy ? '💨' : ''} ${tr('wx.label', { pct })}`;
  if (text === wxShown && !wxBadge.hidden) return;
  wxShown = text;
  wxBadge.hidden = false;
  wxBadge.textContent = text;
  wxBadge.title = tr('wx.title');
}
onLangChange(() => {
  wxShown = '';
  renderWeather();
});

function startDemo(why?: string): void {
  weather.demo = true;
  stream = new DemoStream(stress ? 4 : 1, goldEvery);
  badgeMode = { live: false, why };
  renderBadge();
  ui.setRules(true);
  // Під час старту показуємо всіх шість категорій, щоб океан не був порожнім. Золотих серед них немає.
  const warm = { silent: true };
  for (const k of KINDS) ocean.add(randomTx(k.kind), geo, { ...warm, startAge: Math.random() * 5 });
  for (let i = 0; i < CONFIG.DEMO.warmup; i++) ocean.add(randomTx(), geo, { ...warm, startAge: Math.random() * 5 });
  for (let i = 0; i < CONFIG.DEMO.planktonPerSec * 5; i++) {
    ocean.add(randomTx('plankton'), geo, { ...warm, startAge: Math.random() * 5 });
  }
}

if (params.has('demo') || stress) startDemo();
else {
  // Поки вантажиться SDK Injective — порожній потік; якщо завантаження впаде, вмикаємо демо.
  stream = { tick: () => [] };
  badgeMode = { live: true };
  renderBadge();
  ui.setRules(false);
  import('./live')
    .then(({ LiveStream }) => {
      const live = new LiveStream();
      stream = live;
      live.onFail = (why) => startDemo(why);
      void live.start();
      Object.assign(window, { live });
    })
    .catch((e) => startDemo(`SDK: ${(e as Error).message}`));
}

// ---------- Головний цикл ----------

let last = performance.now();
let t = 0;
let frames = 0;
let fpsTime = 0;
let workMs = 0;
const p0 = { x: geo.w * CONFIG.BOAT_X_RATIO, y: geo.waterTop * 0.5 };
let pts: BoatPoints = { tip: p0, hold: p0, pip: p0 };
initInteract(canvas, ocean, () => geo, () => {
  const p = fisher.boat.pipOut ? fisher.pipPos : pts.pip;
  return { x: p.x, y: p.y, r: 36 * boatScale(geo) };
});

// Стежимо за справжньою тривалістю кадрів (а не лише за роботою JS: малювання на GPU теж рахується).
let qTime = 0;
let qFrames = 0;
let qFast = 0;
const fixedQuality = params.has('q');
if (fixedQuality) setQuality(Number(params.get('q')) || 0);

function frame(now: number): void {
  const raw = now - last;
  const dt = Math.min(0.05, raw / 1000);
  last = now;
  tick(dt);
  // Довгі паузи (вкладка у фоні, згорнуте вікно) — не про продуктивність, їх пропускаємо.
  if (!fixedQuality && raw < 100 && document.visibilityState === 'visible') {
    qTime += raw;
    qFrames++;
    if (qTime >= Q.windowSec * 1000) {
      const avg = qTime / qFrames;
      const next = Q.steps[quality + 1];
      if (next && avg > (next.limits < 1 ? Q.verySlowMs : Q.slowMs)) {
        setQuality(quality + 1);
        qFast = 0;
      } else if (avg < Q.fastMs && quality > 0) {
        qFast += qTime / 1000;
        if (qFast >= Q.recoverSec) {
          setQuality(quality - 1);
          qFast = 0;
        }
      } else qFast = 0;
      qTime = 0;
      qFrames = 0;
    }
  }
  requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange', () => {
  // Після повернення на вкладку починаємо вимір з нуля.
  last = performance.now();
  qTime = 0;
  qFrames = 0;
});

/** Один кадр симуляції й малювання. */
function tick(dt: number): void {
  t += dt;
  const t0 = performance.now();
  const g = geo;

  // Після повернення на вкладку в черзі може бути багато подій: додаємо найновіші, решту пропускаємо.
  const batch = stream.tick(dt);
  for (let i = Math.max(0, batch.length - Q.maxPerFrame); i < batch.length; i++) addTx(batch[i], g);
  // Риболовля рахується від кінчика вудки з минулого кадру: різниця в один кадр непомітна.
  fisher.update(dt, g, pts, t);
  ocean.update(dt, g);
  mega.update(dt);
  anglers.update(dt, g, ocean, fisher);
  const lv = (window as unknown as { live?: { injChange: number | null; injMove: number | null } }).live;
  if (lv) {
    weather.setChange(lv.injChange);
    weather.setMove(lv.injMove);
  }
  weather.update(dt);
  renderWeather();
  fx.surface = g.waterTop;
  fx.update(dt);

  drawSky(ctx, g, t);
  drawLand(ctx, g, t);
  drawWater(ctx, g, t, () => {
    mega.draw(ctx, g, t);
    anglers.draw(ctx, g, 'far');
    ocean.drawFar(ctx, g);
  });
  // Вудильник між планами — позаду риб, крізь свій серпанок, що поступово тане.
  anglers.draw(ctx, g, 'mid');
  ocean.drawCrumbs(ctx, g);

  // Великі позаду, дрібні попереду; золоті й ті, що на гачку, — поверх усіх.
  const buckets = ocean.buckets;
  const front: Fish[] = [];
  for (let r = buckets.length - 1; r >= 0; r--) {
    for (const f of buckets[r]) {
      if (f.golden || f.hooked || f.caught || f.lure) front.push(f);
      else f.draw(ctx, g);
    }
  }
  for (const f of front) if (!f.caught) f.draw(ctx, g);
  fx.draw(ctx);

  pts = drawBoat(ctx, g, t, fisher.boat);
  drawLineAndHook(ctx, g, pts.tip, fisher.hook, t, fisher.line, fisher.bobberDip, fisher.inMouth);
  // Вудильник, що виплив на передній план (по наживку чи на гачку).
  anglers.draw(ctx, g, 'near');
  // Риба, що летить у човен, і Pip поза човном — поверх човна.
  for (const f of front) if (f.caught) f.draw(ctx, g);
  if (fisher.boat.pipOut) drawPipFree(ctx, g, fisher.pipPos, fisher.pipRot, fisher.boat.mood, t, fisher.phase === 'swim');
  drawPrecip(ctx, g, t);

  tooltip.update(g);
  workMs += performance.now() - t0;
  if (showFps) {
    frames++;
    fpsTime += dt;
    if (fpsTime >= 0.5) {
      fpsEl.textContent = `${Math.round(frames / fpsTime)} fps · якість ${quality} · ${(workMs / frames).toFixed(1)} мс/кадр · ${ocean.count} істот · з'їдено ${ocean.eatenFish}`;
      frames = 0;
      fpsTime = 0;
      workMs = 0;
    }
  }

}

fpsEl.hidden = !showFps;
requestAnimationFrame(frame);

// Для налагодження з консолі браузера.
Object.assign(window, { ocean, fisher, fx, tick, findBeauty, mega, setQuality, weather, anglers });
// ?mega=1 — мегалодон одразу після старту (для перевірки).
if (params.has('mega')) mega.trigger({ ...randomTx('whale'), usd: 250_000 });
