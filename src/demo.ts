// Режим симуляції: випадкові транзакції для розробки й як запасний варіант.
import { makePrettyHash, makePrettySum } from './beauty';
import { CONFIG, KINDS, type Kind, type Source, type TxType } from './config';
import type { Tx } from './types';

const HEX = '0123456789ABCDEF';
const BECH = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';

function randomHash(): string {
  let s = '';
  for (let i = 0; i < 64; i++) s += HEX[(Math.random() * 16) | 0];
  return s;
}

function randomAddress(): string {
  let s = 'inj1';
  for (let i = 0; i < 38; i++) s += BECH[(Math.random() * 32) | 0];
  return `${s.slice(0, 8)}…${s.slice(-4)}`;
}

function pickKind(): Kind {
  const w = CONFIG.DEMO.weights;
  const total = KINDS.reduce((a, k) => a + w[k.kind], 0);
  let r = Math.random() * total;
  for (const k of KINDS) {
    r -= w[k.kind];
    if (r <= 0) return k.kind;
  }
  return 'plankton';
}

function randomUsd(kind: Kind): number {
  const i = KINDS.findIndex((k) => k.kind === kind);
  const lo = Math.max(1, KINDS[i].minUsd);
  const hi = KINDS[i + 1]?.minUsd ?? CONFIG.DEMO.maxUsd;
  // Рівномірно в логарифмічній шкалі всередині категорії.
  return Math.exp(Math.log(lo) + Math.random() * (Math.log(hi) - Math.log(lo)));
}

function pickType(): TxType {
  const w = CONFIG.DEMO.types;
  const keys = Object.keys(w) as TxType[];
  let r = Math.random() * keys.reduce((a, k) => a + w[k], 0);
  for (const k of keys) {
    r -= w[k];
    if (r <= 0) return k;
  }
  return 'other';
}

/** Платформа для демо: угоди — Helix, DeFi — Choice або Sprout, решта без платформи. */
function sourceFor(type: TxType): Source {
  if (type === 'spot' || type === 'deriv') return Math.random() < 0.6 ? 'helix' : 'other';
  if (type === 'defi') return Math.random() < 0.5 ? 'choice' : 'sprout';
  return 'other';
}

/** Гарна транзакція для демо: гарна сума або гарний хеш. */
export function prettyTx(): Tx {
  const tx = randomTx(Math.random() < 0.7 ? 'fish' : 'fry');
  if (Math.random() < 0.5) tx.usd = makePrettySum();
  else tx.hash = makePrettyHash(tx.hash);
  return tx;
}

export function randomTx(kind: Kind = pickKind()): Tx {
  const tokens = CONFIG.DEMO.tokens;
  const type = pickType();
  return {
    hash: randomHash(),
    usd: Math.round(randomUsd(kind) * 100) / 100,
    token: tokens[(Math.random() * tokens.length) | 0],
    from: randomAddress(),
    type,
    source: sourceFor(type),
    time: Date.now(),
    demo: true,
  };
}

/** Генератор потоку: викликайте tick(dt) щокадру, він повертає нові транзакції. */
export class DemoStream {
  private readonly k: number;
  private nextFish: number;
  private nextPlankton: number;
  private nextGold: number;
  private readonly goldEvery: number;
  private nextRisky = 8;
  private nextPod: number = CONFIG.WHALES.demoPodEverySec * 0.4;
  /** Відкладені транзакції: [через скільки секунд, транзакція]. */
  private later: [number, Tx][] = [];

  /** k — множник частоти (для стрес-тесту). */
  constructor(k = 1, goldEvery: number = CONFIG.DEMO.goldenEverySec) {
    this.k = k;
    this.goldEvery = goldEvery;
    this.nextGold = gap(1 / goldEvery) * 0.5;
    this.nextFish = gap(CONFIG.DEMO.txPerSec * k);
    this.nextPlankton = gap(CONFIG.DEMO.planktonPerSec * k);
  }

  tick(dt: number): Tx[] {
    const out: Tx[] = [];
    this.nextFish -= dt;
    while (this.nextFish <= 0) {
      out.push(randomTx());
      this.nextFish += gap(CONFIG.DEMO.txPerSec * this.k);
    }
    this.nextGold -= dt;
    if (this.nextGold <= 0) {
      out.push(prettyTx());
      this.nextGold = gap(1 / this.goldEvery);
    }
    this.nextRisky -= dt;
    if (this.nextRisky <= 0) {
      out.push({ ...randomTx('fry'), usd: 0, token: '', risky: { grantee: randomAddress() } });
      this.nextRisky = gap(1 / CONFIG.ANGLER.demoEverySec);
    }
    // Кити: інколи кілька поспіль (зграя), а за китом часто йде менша транзакція з тієї ж адреси (китеня).
    this.nextPod -= dt;
    if (this.nextPod <= 0) {
      this.nextPod = gap(1 / CONFIG.WHALES.demoPodEverySec);
      for (let i = 0; i < 3; i++) this.later.push([i * 2.5, randomTx('whale')]);
    }
    for (const it of this.later) it[0] -= dt;
    for (const it of this.later) if (it[0] <= 0) out.push(it[1]);
    this.later = this.later.filter((x) => x[0] > 0);
    const whaleMin = KINDS[KINDS.length - 1].minUsd;
    for (const tx of out) {
      if (tx.usd >= whaleMin && !tx.risky && Math.random() < CONFIG.WHALES.demoCalfChance) this.later.push([3 + Math.random() * 4, { ...randomTx('fish'), from: tx.from }]);
    }
    this.later = this.later.filter((x) => x[0] > 0);
    this.nextPlankton -= dt;
    while (this.nextPlankton <= 0) {
      out.push(randomTx('plankton'));
      this.nextPlankton += gap(CONFIG.DEMO.planktonPerSec * this.k);
    }
    return out;
  }
}

/** Експоненційні інтервали, як у справжнього випадкового потоку. */
function gap(perSec: number): number {
  return -Math.log(1 - Math.random()) / perSec;
}
