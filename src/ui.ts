// Банер улову, журнал уловів і кнопка «Поділитися в X».
// Увесь текст ставимо через textContent: дані з мережі ніколи не потрапляють у HTML.
import { CONFIG } from './config';
import type { Tx } from './types';

export function formatUsd(v: number): string {
  if (v >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(1)}k`;
  if (v >= 1) return `$${v.toFixed(0)}`;
  return `$${v.toFixed(2)}`;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function shortHash(h: string): string {
  const x = h.replace(/^0x/i, '');
  return `${x.slice(0, 6)}…${x.slice(-4)}`;
}

function explorerUrl(tx: Tx): string | null {
  if (tx.demo) return null;
  return CONFIG.EXPLORER_TX_URL.replace('{hash}', encodeURIComponent(tx.hash.replace(/^0x/i, '')));
}

function shareUrl(tx: Tx, escape = false): string {
  const what = escape ? 'Акула на ' + formatUsd(tx.usd) + ' ' + tx.token + ' стягнула Pip у воду в Injarium 🦈💦' : `Pip спіймав золоту рибку в Injarium 🐟✨ ${formatUsd(tx.usd)} ${tx.token}`;
  const text = tx.demo ? `${what} (демо)` : `${what} on @injective`;
  const u = new URL('https://x.com/intent/post');
  u.searchParams.set('text', text);
  u.searchParams.set('url', explorerUrl(tx) ?? CONFIG.SITE_URL);
  return u.toString();
}

function time(ms: number): string {
  return new Date(ms).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
}

export interface CatchUi {
  addCatch(tx: Tx, total: number, golden: boolean): void;
  addEscape(tx: Tx): void;
  setOdds(oneIn: number, demo: boolean): void;
}

export function initCatchUi(): CatchUi {
  const banner = document.getElementById('catch-banner')!;
  const log = document.getElementById('catch-log')!;
  const toggle = document.getElementById('catch-toggle') as HTMLButtonElement;
  const count = document.getElementById('catch-count')!;
  const list = document.getElementById('catch-list')!;
  const odds = document.getElementById('catch-odds')!;
  const empty = document.getElementById('catch-empty')!;
  empty.textContent = 'Pip закинув вудку й чекає, хто клюне…';
  let timer = 0;

  toggle.addEventListener('click', () => {
    const open = log.classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(open));
  });
  // На широких екранах журнал відкритий одразу.
  if (window.matchMedia('(min-width: 700px)').matches) {
    log.classList.add('open');
    toggle.setAttribute('aria-expanded', 'true');
  }

  const hide = () => banner.classList.remove('show');

  function showBanner(tx: Tx, escape = false): void {
    banner.textContent = '';
    banner.classList.toggle('escape', escape);
    const close = el('button', 'close', '×');
    close.type = 'button';
    close.setAttribute('aria-label', 'Закрити');
    close.addEventListener('click', hide);
    const title = el('strong', 'title', escape ? 'Акула стягнула Pip у воду!' : 'Pip спіймав золоту рибку!');
    const sum = el('div', 'sum', `${formatUsd(tx.usd)} ${tx.token}`);
    const from = el('div', 'from', `від ${tx.from}`);
    const actions = el('div', 'actions');
    const url = explorerUrl(tx);
    if (url) {
      const a = el('a', 'btn ghost', `Транзакція ${shortHash(tx.hash)}`);
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      actions.append(a);
    } else {
      actions.append(el('span', 'note', 'демо-транзакція'));
    }
    const share = el('a', 'btn x', 'Поділитися в X');
    share.href = shareUrl(tx, escape);
    share.target = '_blank';
    share.rel = 'noopener noreferrer';
    actions.append(share);
    banner.append(close, title, sum, from, actions);
    banner.classList.add('show');
    window.clearTimeout(timer);
    timer = window.setTimeout(hide, CONFIG.GOLDEN.bannerSec * 1000);
  }

  function addRow(tx: Tx, kind: 'gold' | 'fish' | 'escape'): void {
    empty.hidden = true;
    const li = el('li', kind);
    li.append(el('span', 'time', time(tx.time)));
    const label = kind === 'escape' ? '🦈 втекла ' : kind === 'gold' ? '★ ' : '';
    li.append(el('span', 'sum', `${label}${formatUsd(tx.usd)} ${tx.token}`));
    const url = explorerUrl(tx);
    if (url) {
      const a = el('a', 'hash', shortHash(tx.hash));
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      li.append(a);
    } else {
      li.append(el('span', 'hash', 'демо'));
    }
    list.prepend(li);
    while (list.children.length > CONFIG.GOLDEN.logSize) list.lastElementChild!.remove();
  }

  return {
    addEscape(tx) {
      showBanner(tx, true);
      addRow(tx, 'escape');
    },
    addCatch(tx, total, golden) {
      count.textContent = String(total);
      if (golden) showBanner(tx);
      addRow(tx, golden ? 'gold' : 'fish');
      toggle.classList.remove('bump');
      void toggle.offsetWidth;
      toggle.classList.add('bump');
    },
    setOdds(oneIn, demo) {
      odds.textContent = demo
        ? `Золота — приблизно 1 з ${oneIn.toLocaleString('uk-UA')} транзакцій (демо)`
        : `Золота — приблизно 1 з ${oneIn.toLocaleString('uk-UA')} транзакцій · ${CONFIG.GOLDEN_PER_DAY} на добу`;
    },
  };
}
