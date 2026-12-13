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
  /** Вигадана транзакція з демо-режиму. */
  demo?: boolean;
}
