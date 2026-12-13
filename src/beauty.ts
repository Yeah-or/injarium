// Золота рибка — «гарна» транзакція: гарна сума або гарний хеш.
// Правила прості й перевіряються очима: банер підсвічує саме те місце, яке зробило рибку золотою.
import type { Key } from './i18n';
import { CONFIG } from './config';

export interface Beauty {
  /** Де краса: у сумі чи в хеші. */
  where: 'sum' | 'hash';
  /** Рядок, у якому підсвічуємо (сума без розділювачів або повний хеш у нижньому регістрі). */
  text: string;
  /** Підсвічена частина: [start, end). */
  start: number;
  end: number;
  /** Чим саме гарна: ключ перекладу (src/i18n.ts, why.*) і число для нього. */
  why: WhyKey;
  n?: number;
}

export type WhyKey = Extract<Key, `why.${string}`>;

const HEXORD = '0123456789abcdef';
const B = CONFIG.BEAUTY;

/** Найдовша серія однакових символів: [start, length]. */
function longestRun(s: string): [number, number] {
  let best = 0;
  let at = 0;
  for (let i = 0; i < s.length; ) {
    let j = i + 1;
    while (j < s.length && s[j] === s[i]) j++;
    if (j - i > best) {
      best = j - i;
      at = i;
    }
    i = j;
  }
  return [at, best];
}

/** Найдовша «сходинка» (кожен наступний символ на 1 більший або на 1 менший): [start, length]. */
function longestStraight(s: string, order: string): [number, number] {
  let best = 1;
  let at = 0;
  for (const step of [1, -1]) {
    let len = 1;
    for (let i = 1; i < s.length; i++) {
      const a = order.indexOf(s[i - 1]);
      const b = order.indexOf(s[i]);
      len = a >= 0 && b - a === step ? len + 1 : 1;
      if (len > best) {
        best = len;
        at = i - len + 1;
      }
    }
  }
  return [at, best];
}

/** Ціла частина суми в $ як рядок цифр, наприклад "7777". */
export function sumDigits(usd: number): string {
  return String(Math.floor(usd));
}

function sumBeauty(usd: number): Beauty | null {
  if (usd < B.minUsd) return null;
  const d = sumDigits(usd);
  const n = d.length;
  const text = `$${d}`;
  const hit = (start: number, end: number, why: WhyKey, n?: number): Beauty => ({ where: 'sum', text, start: start + 1, end: end + 1, why, n });

  const [ra, rl] = longestRun(d);
  if (rl === n) return hit(0, n, 'why.sumSame');
  if (n >= 4 && /^[1-9]0+$/.test(d)) return hit(0, n, 'why.sumRound');
  if (rl >= 4 && d[ra] !== '0') return hit(ra, ra + rl, 'why.sumRun', rl);
  const [sa, sl] = longestStraight(d, '0123456789');
  if (sl >= 4) return hit(sa, sa + sl, 'why.sumStraight');
  if (n >= 5 && d === [...d].reverse().join('')) return hit(0, n, 'why.sumMirror');
  if (n >= 4 && n % 2 === 0 && d.slice(0, 2).repeat(n / 2) === d && d[0] !== d[1]) return hit(0, n, 'why.sumPattern');
  return null;
}

function hashBeauty(hash: string): Beauty | null {
  const h = hash.replace(/^0x/i, '').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(h)) return null;
  // Порожній хеш (одні нулі, як в ордерів без хеша) — не краса, а заглушка.
  if (/^(.)\1{63}$/.test(h)) return null;
  const hit = (start: number, end: number, why: WhyKey, n?: number): Beauty => ({ where: 'hash', text: h, start, end, why, n });

  const [ra, rl] = longestRun(h);
  if (rl >= B.hashRun) return hit(ra, ra + rl, 'why.hashRun', rl);
  if (rl >= B.hashEdgeRun && (ra === 0 || ra + rl === h.length)) {
    return hit(ra, ra + rl, ra === 0 ? 'why.hashStart' : 'why.hashEnd', rl);
  }
  const [sa, sl] = longestStraight(h, HEXORD);
  if (sl >= B.hashStraight) return hit(sa, sa + sl, 'why.hashStraight');
  return null;
}

/** Чим гарна транзакція, або null. Спершу дивимось на суму: її видно одразу. */
export function findBeauty(tx: { usd: number; hash: string }): Beauty | null {
  return sumBeauty(tx.usd) ?? hashBeauty(tx.hash);
}

// ---------- Для демо: зробити транзакцію гарною ----------

const PRETTY_SUMS = ['777', '5555', '1234', '1000', '12321', '4545', '88888', '2222', '6789', '50000', '999', '3333', '45678'];

export function makePrettySum(): number {
  const d = PRETTY_SUMS[(Math.random() * PRETTY_SUMS.length) | 0];
  return Number(d) + Math.round(Math.random() * 99) / 100;
}

export function makePrettyHash(hash: string): string {
  const h = hash.toLowerCase().split('');
  const c = HEXORD[(Math.random() * 16) | 0];
  const r = Math.random();
  let piece: string;
  let at: number;
  if (r < 0.45) {
    piece = c.repeat(6 + ((Math.random() * 3) | 0));
    at = (Math.random() * (64 - piece.length)) | 0;
  } else if (r < 0.75) {
    const s = (Math.random() * 10) | 0;
    piece = HEXORD.slice(s, s + 6);
    if (Math.random() < 0.5) piece = [...piece].reverse().join('');
    at = (Math.random() * (64 - piece.length)) | 0;
  } else {
    piece = '0'.repeat(5 + ((Math.random() * 2) | 0));
    at = 0;
  }
  h.splice(at, piece.length, ...piece);
  return h.join('');
}
