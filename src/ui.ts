// Банер улову, журнал уловів і кнопка «Поділитися в X».
// Увесь текст ставимо через textContent: дані з мережі ніколи не потрапляють у HTML.
import { CONFIG, type TxType } from './config';
import { typeLook } from './fish';
import type { Tx } from './types';
import { LOCALES, lang, onLangChange, t } from './i18n';

export function formatUsd(v: number): string {
  if (v >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(1)}k`;
  if (v >= 1) return `$${Math.floor(v)}`;
  return `$${v.toFixed(2)}`;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Тип транзакції поточною мовою, а якщо відома платформа — і вона: «DeFi · Choice». */
export function srcLabel(tx: Tx): string {
  const type = t(`type.${tx.type in CONFIG.TYPES ? tx.type : 'other'}`);
  const platform = CONFIG.SOURCES[tx.source] ?? '';
  return platform ? `${type} · ${platform}` : type;
}

/** Підпис посилання: для угоди на біржі — блок, для транзакції — скорочений хеш. */
export function linkLabel(tx: Tx): string {
  if (tx.txHash) return shortHash(tx.txHash);
  const block = tx.link?.match(/\/block\/(\d+)/)?.[1];
  return block ? t('block', { n: block }) : shortHash(tx.hash);
}

/** Повний підпис посилання: «Угода спот · Блок N» або «Транзакція abc…». */
export function linkTitle(tx: Tx): string {
  return tx.link ? `${cap(t(tx.what ?? 'what.trade'))} · ${linkLabel(tx)}` : t('catch.tx', { hash: shortHash(tx.hash) });
}

export function shortHash(h: string): string {
  const x = h.replace(/^0x/i, '');
  return `${x.slice(0, 6)}…${x.slice(-4)}`;
}

export function explorerUrl(tx: Tx): string | null {
  if (tx.demo) return null;
  if (tx.link) return tx.link;
  return CONFIG.EXPLORER_TX_URL.replace('{hash}', encodeURIComponent(tx.hash.replace(/^0x/i, '')));
}

/** Коротко про красу для твіта: «сума $7777» або «хеш …777777…». */
function beautyShort(tx: Tx): string {
  const b = tx.beauty;
  if (!b) return `${formatUsd(tx.usd)} ${tx.token}`;
  if (b.where === 'sum') return t('share.sum', { x: `${b.text} ${tx.token}` });
  return t('share.hash', { x: b.text.slice(b.start, b.end) });
}

function shareUrl(tx: Tx, escape = false): string {
  const what = escape ? t('share.escape', { sum: `${formatUsd(tx.usd)} ${tx.token}` }) : t('share.gold', { b: beautyShort(tx) });
  const text = tx.demo ? `${what} ${t('share.demo')}` : `${what} on @injective`;
  const u = new URL('https://x.com/intent/post');
  u.searchParams.set('text', text);
  u.searchParams.set('url', explorerUrl(tx) ?? CONFIG.SITE_URL);
  return u.toString();
}

function time(ms: number): string {
  return new Date(ms).toLocaleTimeString(LOCALES[lang], { hour: '2-digit', minute: '2-digit' });
}

export interface CatchUi {
  addCatch(tx: Tx, golden: boolean): void;
  addEscape(tx: Tx): void;
  setRules(demo: boolean): void;
}

/** Рядок із підсвіченою гарною частиною. Для хеша показуємо лише шматок навколо неї. */
function beautyLine(b: NonNullable<Tx['beauty']>): HTMLElement {
  const line = el('div', `beauty ${b.where}`);
  let from = 0;
  let to = b.text.length;
  if (b.where === 'hash') {
    from = Math.max(0, b.start - 8);
    to = Math.min(b.text.length, b.end + 8);
  }
  if (from > 0) line.append('…');
  line.append(b.text.slice(from, b.start));
  line.append(el('mark', undefined, b.text.slice(b.start, b.end)));
  line.append(b.text.slice(b.end, to));
  if (to < b.text.length) line.append('…');
  return line;
}

function sourceDot(tx: Tx): HTMLElement {
  const d = el('span', 'src-dot');
  d.style.background = typeLook(tx).color;
  d.title = srcLabel(tx);
  return d;
}

/** Легенда: колір риби — тип транзакції. */
function initLegend(): void {
  const box = document.getElementById('legend');
  if (!box) return;
  box.textContent = '';
  for (const [k, s] of Object.entries(CONFIG.TYPES) as [TxType, { color: string }][]) {
    const item = el('span', 'item');
    const d = el('span', 'src-dot');
    d.style.background = s.color;
    item.append(d, t(`type.${k}`));
    box.append(item);
  }
  const g = el('span', 'item');
  const d = el('span', 'src-dot gold');
  g.append(d, t('legend.gold'));
  box.append(g);
}

export function initCatchUi(): CatchUi {
  const banner = document.getElementById('catch-banner')!;
  const log = document.getElementById('catch-log')!;
  const toggle = document.getElementById('catch-toggle') as HTMLButtonElement;
  const count = document.getElementById('catch-count')!;
  const list = document.getElementById('catch-list')!;
  const odds = document.getElementById('catch-odds')!;
  const empty = document.getElementById('catch-empty')!;
  let timer = 0;
  let demoRules = false;
  /**
   * Улов за останні 24 години: зберігається в браузері (localStorage) між візитами,
   * старші записи зникають самі. Живий і демо-улов зберігаються окремо.
   */
  type Row = { tx: Tx; kind: 'gold' | 'fish' | 'escape'; at: number };
  const WINDOW_MS = CONFIG.GOLDEN.logWindowHours * 3600_000;
  let rows: Row[] = [];
  const storeKey = () => (demoRules ? 'injarium.catches.demo' : 'injarium.catches');
  const save = () => {
    try {
      localStorage.setItem(storeKey(), JSON.stringify(rows));
    } catch {
      /* приватний режим або немає місця */
    }
  };
  const load = () => {
    try {
      const v = JSON.parse(localStorage.getItem(storeKey()) ?? '[]');
      rows = Array.isArray(v) ? (v as Row[]).filter((r) => r && r.tx && typeof r.at === 'number') : [];
    } catch {
      rows = [];
    }
  };
  /** Прибирає записи, старші за 24 години, і перемальовує лічильник і список. */
  const refresh = () => {
    const from = Date.now() - WINDOW_MS;
    const before = rows.length;
    rows = rows.filter((r) => r.at >= from);
    if (rows.length !== before) save();
    count.textContent = String(rows.filter((r) => r.kind !== 'escape').length);
    list.textContent = '';
    empty.hidden = rows.length > 0;
    for (const r of rows.slice(-CONFIG.GOLDEN.logSize)) renderRow(r);
  };
  const texts = () => {
    empty.textContent = t('log.empty');
    windowEl.textContent = t('log.window');
    odds.textContent = `${t('log.rules')}${demoRules ? ` · ${t('demo')}` : ''}`;
    toggle.title = t('log.window');
    initLegend();
  };
  const windowEl = document.getElementById('catch-window')!;
  texts();
  onLangChange(() => {
    texts();
    hide();
    refresh();
  });
  // Раз на хвилину відкидаємо улов, якому вже більше доби.
  window.setInterval(refresh, 60_000);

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
    close.setAttribute('aria-label', t('close'));
    close.addEventListener('click', hide);
    const title = el('strong', 'title', t(escape ? 'catch.escape' : 'catch.title'));
    const b = !escape ? tx.beauty : null;
    const sum = el('div', 'sum');
    if (b?.where === 'sum') {
      const cents = String(Math.round((tx.usd % 1) * 100) % 100).padStart(2, '0');
      sum.append(beautyLine(b), el('span', 'cents', `.${cents}`), ` ${tx.token}`);
    } else sum.textContent = `${formatUsd(tx.usd)} ${tx.token}`;
    const from = el('div', 'from');
    from.append(sourceDot(tx), t('catch.from', { src: srcLabel(tx), from: tx.from }));
    const extra: HTMLElement[] = [];
    if (b) {
      const why = t(b.why, { n: b.n ?? '' });
      extra.push(el('div', 'why', t(b.where === 'sum' ? 'catch.whySum' : 'catch.whyHash', { why })));
      if (b.where === 'hash') extra.push(beautyLine(b));
    }
    const actions = el('div', 'actions');
    const url = explorerUrl(tx);
    if (url) {
      const a = el('a', 'btn ghost', linkTitle(tx));
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      actions.append(a);
    } else {
      actions.append(el('span', 'note', t('catch.demoTx')));
    }
    const share = el('a', 'btn x', t('catch.share'));
    share.href = shareUrl(tx, escape);
    share.target = '_blank';
    share.rel = 'noopener noreferrer';
    actions.append(share);
    banner.append(close, title, ...extra, sum, from, actions);
    banner.classList.add('show');
    window.clearTimeout(timer);
    timer = window.setTimeout(hide, CONFIG.GOLDEN.bannerSec * 1000);
  }

  function addRow(tx: Tx, kind: Row['kind']): void {
    rows.push({ tx, kind, at: Date.now() });
    save();
    refresh();
  }

  function renderRow({ tx, kind, at }: Row): void {
    const li = el('li', kind);
    li.append(sourceDot(tx), el('span', 'time', time(at)));
    const label = kind === 'escape' ? `🦈 ${t('log.escaped')} ` : kind === 'gold' ? '★ ' : '';
    li.append(el('span', 'sum', `${label}${formatUsd(tx.usd)} ${tx.token}`));
    const url = explorerUrl(tx);
    if (url) {
      const a = el('a', 'hash', linkLabel(tx));
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      li.append(a);
    } else {
      li.append(el('span', 'hash', t('demo')));
    }
    list.prepend(li);
  }

  return {
    addEscape(tx) {
      showBanner(tx, true);
      addRow(tx, 'escape');
    },
    addCatch(tx, golden) {
      if (golden) showBanner(tx);
      addRow(tx, golden ? 'gold' : 'fish');
      toggle.classList.remove('bump');
      void toggle.offsetWidth;
      toggle.classList.add('bump');
    },
    setRules(demo) {
      demoRules = demo;
      texts();
      load();
      refresh();
    },
  };
}
