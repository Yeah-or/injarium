import type { Source } from './config';
import type { Beauty } from './beauty';

/** Транзакція, яка стає рибою. */
export interface Tx {
  hash: string;
  usd: number;
  token: string;
  /** Коротка адреса відправника, наприклад inj1qy…4k9z */
  from: string;
  /** Час у мс (Date.now()). */
  time: number;
  /** Де зроблена (колір риби). */
  source: Source;
  /** Чим гарна, якщо це золота рибка. */
  beauty?: Beauty | null;
  /** Посилання в Explorer, якщо не за хешем (угоди на біржі ведуть на блок). */
  link?: string;
  /** Для угоди на біржі: субакаунт трейдера й блок (щоб знайти транзакцію ордера). */
  sub?: string;
  block?: number;
  /** Хеш транзакції ордера, з якої вийшла угода (коли знайдено). */
  txHash?: string;
  /** Що це: угода спот чи деривативу (ключ перекладу). */
  what?: 'what.spot' | 'what.deriv';
  /** Стара подія з розігріву на старті: не золота й без банерів. */
  old?: boolean;
  /** Вигадана транзакція з демо-режиму. */
  demo?: boolean;
}
