// Угода на біржі не має власного хеша транзакції: її зводить сама біржа в кінці блоку.
// Але ордер, з якого вийшла угода (taker), подано транзакцією в тому самому блоці.
// Знаходимо її за субакаунтом трейдера, щоб посилання вело на транзакцію в Explorer, а не лише на блок.
import { CONFIG } from './config';
import type { Tx } from './types';

type BlockTxs = { hash: string; text: string }[];
const blocks = new Map<number, Promise<BlockTxs | null>>();
const listeners: ((tx: Tx) => void)[] = [];

/** Викликається, коли для якоїсь угоди знайшлася транзакція (щоб перемалювати підказку). */
export function onTradeTxResolved(f: (tx: Tx) => void): void {
  listeners.push(f);
}

function loadBlock(n: number): Promise<BlockTxs | null> {
  let p = blocks.get(n);
  if (!p) {
    p = fetch(CONFIG.LIVE.blockInfoUrl.replace('{block}', String(n)))
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const txs = (j?.data?.txs ?? []) as { hash?: string; code?: number; messages?: unknown }[];
        return txs
          .filter((t) => t.hash && !t.code)
          .map((t) => ({ hash: String(t.hash), text: JSON.stringify(t.messages ?? '').toLowerCase() }));
      })
      .catch(() => null);
    blocks.set(n, p);
    if (blocks.size > 300) blocks.delete(blocks.keys().next().value!);
  }
  return p;
}

const pending = new WeakSet<Tx>();

/** Шукає транзакцію ордера для угоди; коли знайде — оновлює tx.txHash і tx.link. */
export function resolveTradeTx(tx: Tx): void {
  if (tx.txHash || !tx.sub || !tx.block || pending.has(tx)) return;
  pending.add(tx);
  attempt(tx, 0);
}

// Explorer індексує блок на 1–3 с пізніше, ніж приходить угода, тож пробуємо кілька разів.
const RETRY_MS = [0, 2500, 6000, 15000];

function attempt(tx: Tx, i: number): void {
  window.setTimeout(() => {
    void loadBlock(tx.block!).then((txs) => {
      const hit = txs?.find((t) => t.text.includes(tx.sub!));
      if (!hit) {
        blocks.delete(tx.block!);
        if (i + 1 < RETRY_MS.length) attempt(tx, i + 1);
        return;
      }
      tx.txHash = hit.hash;
      tx.link = CONFIG.EXPLORER_TX_URL.replace('{hash}', encodeURIComponent(hit.hash.replace(/^0x/i, '')));
      for (const f of listeners) f(tx);
    });
  }, RETRY_MS[i]);
}
