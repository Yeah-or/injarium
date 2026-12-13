/** Транзакція, яка стає рибою. */
export interface Tx {
  hash: string;
  usd: number;
  token: string;
  /** Коротка адреса відправника, наприклад inj1qy…4k9z */
  from: string;
  /** Час у мс (Date.now()). */
  time: number;
  /** Вигадана транзакція з демо-режиму. */
  demo?: boolean;
}
