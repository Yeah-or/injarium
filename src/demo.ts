// Режим симуляції: випадкові транзакції для розробки й як запасний варіант.
import { CONFIG, KINDS, type Kind } from './config';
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

export function randomTx(kind: Kind = pickKind()): Tx {
  const tokens = CONFIG.DEMO.tokens;
  return {
    hash: randomHash(),
    usd: Math.round(randomUsd(kind) * 100) / 100,
    token: tokens[(Math.random() * tokens.length) | 0],
    from: randomAddress(),
    time: Date.now(),
  };
}

/** Генератор потоку: викликайте tick(dt) щокадру, він повертає нові транзакції. */
export class DemoStream {
  private next = this.interval();

  private interval(): number {
    // Експоненційні інтервали, як у справжнього випадкового потоку.
    return -Math.log(1 - Math.random()) / CONFIG.DEMO.txPerSec;
  }

  tick(dt: number): Tx[] {
    const out: Tx[] = [];
    this.next -= dt;
    while (this.next <= 0) {
      out.push(randomTx());
      this.next += this.interval();
    }
    return out;
  }
}
