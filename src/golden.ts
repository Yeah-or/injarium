// Золота рибка: транзакція, хеш якої проходить поріг
//
//   golden = (hash як 256-бітне число) / 2^256 < GOLDEN_PER_DAY / N24
//
// N24 — кількість транзакцій-риб за останні 24 години. Поріг однаковий для всіх
// відвідувачів, тому будь-хто може перевірити, що рибка справді золота.

const SHIFT = 256n - 53n;

export class GoldenThreshold {
  /** Поріг як 256-бітне число: hash < limit означає «золота». */
  private limit = 0n;
  /** Ймовірність для однієї транзакції (GOLDEN_PER_DAY / N24). */
  p = 0;
  /** N24, з якого порахований поріг. */
  n24 = 0;

  set(goldenPerDay: number, n24: number): void {
    this.n24 = n24;
    this.p = Math.min(1, goldenPerDay / Math.max(1, n24));
    // p * 2^256 з точністю до 53 біт (точність double), решта бітів — нулі.
    this.limit = BigInt(Math.floor(this.p * 2 ** 53)) << SHIFT;
  }

  /** «1 з X»: скільки транзакцій у середньому припадає на одну золоту. */
  get oneIn(): number {
    return this.p > 0 ? Math.round(1 / this.p) : Infinity;
  }

  isGolden(hash: string): boolean {
    const hex = hash.replace(/^0x/i, '');
    if (!/^[0-9a-fA-F]{64}$/.test(hex)) return false;
    return BigInt('0x' + hex) < this.limit;
  }
}

/** Частка хеша в [0, 1): (hash як число) / 2^256. Для показу й перевірки. */
export function hashFraction(hash: string): number {
  const hex = hash.replace(/^0x/i, '').slice(0, 13);
  return parseInt(hex, 16) / 16 ** hex.length;
}
