// Підказка над рибкою: наведіть мишку (або торкніться на телефоні) — видно тип, суму, платформу
// й посилання на транзакцію в Explorer. Клік по рибці відкриває посилання одразу.
// Увесь текст — через textContent: дані з мережі не потрапляють у HTML.
import type { Angler, Anglers } from './angler';
import type { Ocean } from './ecosystem';
import { typeLook, type Fish } from './fish';
import { onLangChange, t } from './i18n';
import type { Geo } from './scene';
import { onTradeTxResolved, resolveTradeTx } from './tradeTx';
import { explorerUrl, formatUsd, linkTitle, srcLabel } from './ui';

export interface Tooltip {
  /** Щокадру: тримає підказку над рибкою, поки та пливе. */
  update(g: Geo): void;
}

/** Найближча до точки рибка (дрібні й золоті — пріоритетніші, бо намальовані поверх). */
export function fishAt(ocean: Ocean, g: Geo, x: number, y: number): Fish | null {
  let best: Fish | null = null;
  let bestD = Infinity;
  for (const b of ocean.buckets) {
    for (const f of b) {
      if (f.dismissed || f.caught || f.alpha() < 0.3) continue;
      const fy = f.y + f.bob(g);
      const r = Math.max(14, f.size(g) * (f.kind === 'whale' || f.kind === 'shark' ? 0.4 : 0.6));
      const dx = (f.x - x) / (r * 1.3);
      const dy = (fy - y) / r;
      // Еліпс: риби довші, ніж високі. Золоті — з невеликою перевагою.
      const d = dx * dx + dy * dy - (f.golden ? 0.3 : 0);
      if (d < 1 && d < bestD) {
        bestD = d;
        best = f;
      }
    }
  }
  return best;
}

/** Над чим підказка: звичайна рибка або вудильник (ризикований дозвіл). */
type Target = Fish | Angler;

export function initTooltip(canvas: HTMLCanvasElement, ocean: Ocean, geo: () => Geo, anglers: Anglers): Tooltip {
  const targetAt = (x: number, y: number): Target | null => fishAt(ocean, geo(), x, y) ?? anglers.at(x, y, geo());
  const tip = document.getElementById('fish-tip')!;
  let fish: Target | null = null;
  let hideTimer = 0;
  let overTip = false;

  const hide = (): void => {
    fish = null;
    tip.hidden = true;
    canvas.style.cursor = '';
  };
  const hideSoon = (): void => {
    window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(() => {
      if (!overTip) hide();
    }, 500);
  };

  function render(f: Target): void {
    const tx = f.tx;
    tip.textContent = '';
    if (tx.risky) {
      renderRisky(f);
      return;
    }
    const head = document.createElement('div');
    head.className = 'head';
    const dot = document.createElement('span');
    dot.className = f.golden ? 'src-dot gold' : 'src-dot';
    if (!f.golden) dot.style.background = typeLook(tx).color;
    const kind = document.createElement('span');
    kind.textContent = t(f.golden ? 'kind.golden' : f.tx.calf ? 'kind.calf' : `kind.${f.kind}`);
    const sum = document.createElement('strong');
    sum.textContent = `${formatUsd(tx.usd)} ${tx.token}`;
    head.append(dot, kind, sum);
    const from = document.createElement('div');
    from.className = 'from';
    from.textContent = t('catch.from', { src: srcLabel(tx), from: tx.from });
    tip.append(head, from);
    const url = explorerUrl(tx);
    if (url) {
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = `${linkTitle(tx)} · ${t('tip.open')}`;
      tip.append(a);
    } else {
      const n = document.createElement('div');
      n.className = 'note';
      n.textContent = t('tip.demo');
      tip.append(n);
    }
  }

  /** Вудильник: хто кому дав право переказувати всі токени. */
  function renderRisky(f: Target): void {
    const tx = f.tx;
    const head = document.createElement('div');
    head.className = 'head';
    const dot = document.createElement('span');
    dot.className = 'src-dot';
    dot.style.background = '#FF4F6E';
    const kind = document.createElement('span');
    kind.textContent = t('kind.angler');
    const what = document.createElement('strong');
    what.textContent = t('risky.what');
    head.append(dot, kind, what);
    const from = document.createElement('div');
    from.className = 'from';
    from.textContent = t('risky.from', { from: tx.from, to: tx.risky!.grantee });
    const note = document.createElement('div');
    note.className = 'note';
    note.textContent = t('risky.note');
    tip.append(head, from, note);
    const url = explorerUrl(tx);
    if (url) {
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = `${linkTitle(tx)} · ${t('tip.open')}`;
      tip.append(a);
    }
  }

  function show(f: Target): void {
    window.clearTimeout(hideTimer);
    if (fish !== f) {
      fish = f;
      resolveTradeTx(f.tx);
      render(f);
    }
    tip.hidden = false;
    canvas.style.cursor = explorerUrl(f.tx) ? 'pointer' : 'help';
    place(geo());
  }

  function place(g: Geo): void {
    if (!fish) return;
    const fy = fish.y + fish.bob(g);
    const w = tip.offsetWidth;
    const h = tip.offsetHeight;
    const gap = fish.size(g) * 0.35 + 10;
    let left = fish.x - w / 2;
    let top = fy - gap - h;
    if (top < 8) top = fy + gap; // мало місця зверху — під рибкою
    left = Math.max(8, Math.min(g.w - w - 8, left));
    top = Math.max(8, Math.min(g.h - h - 8, top));
    tip.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  }

  const point = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const p = point(e);
    const f = targetAt(p.x, p.y);
    if (f) show(f);
    else if (fish) {
      canvas.style.cursor = '';
      hideSoon();
    }
  });
  canvas.addEventListener('pointerleave', () => {
    if (fish) hideSoon();
  });
  canvas.addEventListener('pointerdown', (e) => {
    const p = point(e);
    const f = targetAt(p.x, p.y);
    if (e.pointerType === 'mouse') {
      // Клік по рибці — одразу в Explorer.
      const url = f && explorerUrl(f.tx);
      if (url) window.open(url, '_blank', 'noopener');
      return;
    }
    // Дотик: показати підказку (посилання — у ній), дотик повз рибку ховає.
    if (f) show(f);
    else hide();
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
    if (fish) render(fish);
  });
  onTradeTxResolved(() => {
    if (fish) render(fish);
  });

  return {
    update(g) {
      if (!fish) return;
      if (fish.dismissed || fish.caught) {
        if (!overTip) hide();
        return;
      }
      if (!overTip) place(g);
    },
  };
}
