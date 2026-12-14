// Взаємодія з глядачем поза рибками: клік по воді — корм, різкий рух — переляк,
// наведення на паросток на острові чи на Pip — посилання на їхні сайти.
// Увесь текст — через textContent.
import { CONFIG } from './config';
import type { Ocean } from './ecosystem';
import { t, onLangChange, type Key } from './i18n';
import { islandSproutBox, type Geo } from './scene';
import { fishAt } from './tooltip';

type Target = 'sprout' | 'pip';

const NAMES: Record<Target, string> = { sprout: 'Sprout Fun', pip: 'Pip' };
const LINK_KEYS: Record<Target, Key> = { sprout: 'link.sprout', pip: 'link.pip' };

/** pip() — центр і радіус Pip на екрані (Pip рухається разом із вазоном). */
export function initInteract(
  canvas: HTMLCanvasElement,
  ocean: Ocean,
  geo: () => Geo,
  pip: () => { x: number; y: number; r: number },
): void {
  const tip = document.getElementById('link-tip')!;
  const U = CONFIG.INTERACT;
  let shown: Target | null = null;
  let hideTimer = 0;
  let overTip = false;
  let last = { x: 0, y: 0, t: 0 };
  let lastScare = 0;

  const targetAt = (x: number, y: number): Target | null => {
    const g = geo();
    const b = islandSproutBox(g);
    if (CONFIG.LINKS.sprout && x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1) return 'sprout';
    const p = pip();
    if (CONFIG.LINKS.pip && Math.hypot(x - p.x, y - p.y) < p.r) return 'pip';
    return null;
  };

  const render = (which: Target): void => {
    tip.textContent = '';
    const name = document.createElement('strong');
    name.textContent = NAMES[which];
    const a = document.createElement('a');
    a.href = CONFIG.LINKS[which];
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = t(LINK_KEYS[which]);
    tip.append(name, a);
  };

  const show = (which: Target, x: number, y: number): void => {
    window.clearTimeout(hideTimer);
    if (shown !== which) render(which);
    shown = which;
    tip.hidden = false;
    const g = geo();
    const w = tip.offsetWidth;
    const h = tip.offsetHeight;
    const left = Math.max(8, Math.min(g.w - w - 8, x - w / 2));
    let top = y + 18;
    if (top + h > g.h - 8) top = y - h - 18;
    tip.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  };
  const hide = (): void => {
    shown = null;
    tip.hidden = true;
  };
  const hideSoon = (): void => {
    window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(() => {
      if (!overTip) hide();
    }, 400);
  };

  const point = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  canvas.addEventListener('pointermove', (e) => {
    const p = point(e);
    const now = performance.now();
    // Переляк: швидкий рух над водою.
    const dt = (now - last.t) / 1000;
    if (dt > 0 && dt < 0.2) {
      const v = Math.hypot(p.x - last.x, p.y - last.y) / dt;
      if (v > U.scareMinSpeed && p.y > geo().waterTop && now - lastScare > 60) {
        ocean.scare(p.x, p.y);
        lastScare = now;
      }
    }
    last = { x: p.x, y: p.y, t: now };
    if (e.pointerType !== 'mouse') return;
    const target = fishAt(ocean, geo(), p.x, p.y) ? null : targetAt(p.x, p.y);
    if (target) {
      show(target, p.x, p.y);
      canvas.style.cursor = 'pointer';
    } else if (shown) {
      canvas.style.cursor = '';
      hideSoon();
    }
  });

  canvas.addEventListener('pointerdown', (e) => {
    const p = point(e);
    const g = geo();
    if (fishAt(ocean, g, p.x, p.y)) return; // рибкою займається підказка
    const target = targetAt(p.x, p.y);
    if (target) {
      if (e.pointerType === 'mouse') window.open(CONFIG.LINKS[target], '_blank', 'noopener');
      else show(target, p.x, p.y);
      return;
    }
    hide();
    if (p.y > g.waterTop) ocean.feed(p.x, p.y, g);
  });

  tip.addEventListener('pointerenter', () => {
    overTip = true;
    window.clearTimeout(hideTimer);
  });
  tip.addEventListener('pointerleave', () => {
    overTip = false;
    hideSoon();
  });
  onLangChange(() => {
    if (shown) render(shown);
  });
}
