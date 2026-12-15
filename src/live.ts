// Живий потік Injective: транзакції й угоди з публічного Indexer API (gRPC-web, @injectivelabs/sdk-ts).
// Рибами стають лише ті, що переміщують вартість: перекази, свопи, угоди спот і деривативів.
import { resolveTradeTx } from './tradeTx';
import {
  IndexerGrpcDerivativesApi,
  IndexerGrpcDerivativesStreamV2,
  IndexerGrpcExplorerStreamV2,
  IndexerGrpcSpotApi,
  IndexerGrpcSpotStreamV2,
} from '@injectivelabs/sdk-ts';
import { getNetworkEndpoints, Network } from '@injectivelabs/networks';
import { CONFIG, KINDS, type Source, type TxType } from './config';
import type { Tx } from './types';

const L = CONFIG.LIVE;
/** Від цієї суми транзакція вже не планктон. */
const MIN_FISH = KINDS.find((k) => k.kind === 'fry')!.minUsd * L.usdScale;

interface Token {
  symbol: string;
  decimals: number;
}

interface Market {
  quote: string;
  quoteDecimals: number;
  base?: string;
  baseSymbol: string;
  quoteSymbol: string;
  spot: boolean;
}

type AnyObj = Record<string, unknown>;

const BECH = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';

/** Коротка адреса: inj1qy…4k9z або 0x12ab…cd34. */
export function shortAddr(a: string): string {
  if (!a) return '—';
  return `${a.slice(0, a.startsWith('0x') ? 6 : 8)}…${a.slice(-4)}`;
}

/** Ціле з рядка в число з урахуванням десяткових знаків (без втрати на великих значеннях). */
function units(raw: string, decimals: number): number {
  const s = String(raw).split('.')[0].replace(/^0+/, '') || '0';
  if (s.length <= 15) return Number(s) / 10 ** decimals;
  const cut = s.length - 15;
  return Number(s.slice(0, 15)) * 10 ** (cut - decimals);
}

// ---------- RLP (для EVM-транзакцій: кому й скільки INJ) ----------

function hexToBytes(h: string): Uint8Array {
  const s = h.replace(/^0x/, '');
  const out = new Uint8Array(s.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(s.substr(i * 2, 2), 16);
  return out;
}

function bytesToHex(b: Uint8Array): string {
  let s = '';
  for (const x of b) s += x.toString(16).padStart(2, '0');
  return s;
}

type Rlp = Uint8Array | Rlp[];

function rlpDecode(b: Uint8Array, pos = 0): [Rlp, number] {
  const p = b[pos];
  const len = (o: number, n: number) => {
    let v = 0;
    for (let i = 0; i < n; i++) v = v * 256 + b[o + i];
    return v;
  };
  if (p < 0x80) return [b.subarray(pos, pos + 1), pos + 1];
  if (p < 0xb8) return [b.subarray(pos + 1, pos + 1 + p - 0x80), pos + 1 + p - 0x80];
  if (p < 0xc0) {
    const n = p - 0xb7;
    const l = len(pos + 1, n);
    return [b.subarray(pos + 1 + n, pos + 1 + n + l), pos + 1 + n + l];
  }
  let start: number;
  let end: number;
  if (p < 0xf8) {
    start = pos + 1;
    end = start + p - 0xc0;
  } else {
    const n = p - 0xf7;
    start = pos + 1 + n;
    end = start + len(pos + 1, n);
  }
  const items: Rlp[] = [];
  let i = start;
  while (i < end) {
    const [it, next] = rlpDecode(b, i);
    items.push(it);
    i = next;
  }
  return [items, end];
}

/** Повертає адресу отримувача (0x…) і суму в wei для сирої EVM-транзакції. */
export function evmToValue(raw: string): { to: string; wei: string } | null {
  try {
    const b = hexToBytes(raw);
    let fields: Rlp[];
    let toIdx: number;
    if (b[0] >= 0xc0) {
      fields = rlpDecode(b)[0] as Rlp[];
      toIdx = 3; // legacy: nonce, gasPrice, gas, to, value
    } else {
      fields = rlpDecode(b, 1)[0] as Rlp[];
      toIdx = b[0] === 2 ? 5 : 4; // 0x02: chainId, nonce, tip, fee, gas, to; 0x01: chainId, nonce, gasPrice, gas, to
    }
    const to = fields[toIdx] as Uint8Array;
    const val = fields[toIdx + 1] as Uint8Array;
    if (!to || to.length !== 20) return null;
    return { to: '0x' + bytesToHex(to).toLowerCase(), wei: val.length ? BigInt('0x' + bytesToHex(val)).toString() : '0' };
  } catch {
    return null;
  }
}

function base64ToHex(s: string): string {
  try {
    const bin = atob(s);
    let h = '';
    for (let i = 0; i < bin.length; i++) h += bin.charCodeAt(i).toString(16).padStart(2, '0');
    return '0x' + h;
  } catch {
    return '';
  }
}

// ---------- Потік ----------

export type LiveStatus = 'connecting' | 'live' | 'failed';

export class LiveStream {
  status: LiveStatus = 'connecting';
  /** Зміна ціни INJ за 24 год, % (з найбільшого за обсягом ринку INJ/стейблкоїн); null — ще невідомо. */
  injChange: number | null = null;
  /** Ціна INJ кожної хвилини (для вітру: наскільки різко рухається за останні хвилини). */
  private injPrices: { t: number; p: number }[] = [];

  /** Зміна ціни INJ за останні CONFIG.WEATHER.windWindowMin хвилин, %; null — замало даних (менше 5 хв). */
  get injMove(): number | null {
    const h = this.injPrices;
    if (h.length < 2) return null;
    const now = h[h.length - 1];
    const from = now.t - CONFIG.WEATHER.windWindowMin * 60_000;
    const old = h.find((x) => x.t >= from) ?? h[0];
    if (now.t - old.t < 5 * 60_000 || !(old.p > 0)) return null;
    return ((now.p - old.p) / old.p) * 100;
  }
  /** Викликається один раз, коли живий потік не вдалося підняти (тоді вмикається демо). */
  onFail: (why: string) => void = () => {};
  /** Скільки транзакцій-риб прийшло (після фільтра) — для статистики. */
  count = 0;

  private queue: Tx[] = [];
  private readonly ep = getNetworkEndpoints(Network.Mainnet);
  private tokens = new Map<string, Token>();
  private prices = new Map<string, number>();
  private markets = new Map<string, Market>();
  private labels = new Map<string, Source | Promise<Source>>();
  private aborts: AbortController[] = [];
  private lastData = 0;
  private planktonBudget: number = L.planktonPerSec;
  private seen = new Set<string>();

  async start(): Promise<void> {
    try {
      await this.loadMarkets();
      await this.loadPrices();
    } catch (e) {
      return this.fail(`ринки/ціни: ${(e as Error).message}`);
    }
    window.setInterval(() => this.loadPrices().catch(() => {}), L.priceRefreshSec * 1000);
    this.subscribe();
    this.warmup().catch(() => {});
    this.lastData = performance.now();
    window.setTimeout(() => {
      if (this.status === 'connecting') this.fail('жодної події за ' + L.firstEventSec + ' с');
    }, L.firstEventSec * 1000);
  }

  /** Нові транзакції з минулого кадру. Планктону — не більше planktonPerSec на секунду, щоб боти не забили екран. */
  tick(dt: number): Tx[] {
    this.planktonBudget = Math.min(L.planktonPerSec, this.planktonBudget + L.planktonPerSec * dt);
    if (this.status === 'live' && performance.now() - this.lastData > L.silenceSec * 1000) {
      this.fail('потік замовк');
    }
    const out = this.queue;
    this.queue = [];
    return out;
  }

  private fail(why: string): void {
    if (this.status === 'failed') return;
    this.status = 'failed';
    for (const a of this.aborts) a.abort();
    console.warn('[injarium] живий потік недоступний:', why);
    this.onFail(why);
  }

  private alive(): void {
    this.lastData = performance.now();
    if (this.status === 'connecting') this.status = 'live';
  }

  private push(tx: Tx): void {
    if (this.status === 'failed') return;
    if (this.seen.has(tx.hash)) return;
    this.seen.add(tx.hash);
    if (this.seen.size > 5000) this.seen = new Set([...this.seen].slice(-2500));
    if (tx.risky) {
      this.queue.push(tx);
      return;
    }
    if (tx.usd < MIN_FISH) {
      if (this.planktonBudget < 1) return;
      this.planktonBudget -= 1;
    } else {
      this.count++;
      // Для угоди одразу шукаємо транзакцію ордера, щоб посилання вело на неї.
      if (!tx.old) resolveTradeTx(tx);
    }
    this.queue.push(tx);
  }

  // ---------- Довідники ----------

  private async loadMarkets(): Promise<void> {
    const ix = this.ep.indexer;
    const [spot, deriv] = await Promise.all([new IndexerGrpcSpotApi(ix).fetchMarkets(), new IndexerGrpcDerivativesApi(ix).fetchMarkets()]);
    this.tokens.set('inj', { symbol: 'INJ', decimals: 18 });
    for (const m of spot as unknown as AnyObj[]) {
      const b = m.baseToken as AnyObj | undefined;
      const q = m.quoteToken as AnyObj | undefined;
      if (b) this.tokens.set(m.baseDenom as string, { symbol: b.symbol as string, decimals: Number(b.decimals) });
      if (q) this.tokens.set(m.quoteDenom as string, { symbol: q.symbol as string, decimals: Number(q.decimals) });
      this.markets.set(m.marketId as string, {
        spot: true,
        base: m.baseDenom as string,
        quote: m.quoteDenom as string,
        quoteDecimals: Number(q?.decimals ?? 6),
        baseSymbol: (b?.symbol as string) ?? '?',
        quoteSymbol: (q?.symbol as string) ?? '?',
      });
    }
    for (const m of deriv as unknown as AnyObj[]) {
      const q = m.quoteToken as AnyObj | undefined;
      if (q) this.tokens.set(m.quoteDenom as string, { symbol: q.symbol as string, decimals: Number(q.decimals) });
      const ticker = String(m.ticker ?? '');
      this.markets.set(m.marketId as string, {
        spot: false,
        quote: m.quoteDenom as string,
        quoteDecimals: Number(q?.decimals ?? 6),
        baseSymbol: ticker.split('/')[0] || '?',
        quoteSymbol: (q?.symbol as string) ?? '?',
      });
    }
    // Стейблкоїни — по $1.
    for (const [denom, t] of this.tokens) if (L.stables.includes(t.symbol.toUpperCase())) this.prices.set(denom, 1);
  }

  /** Ціни токенів у $ з підсумків спот-ринків Injective (раз на хвилину). */
  private async loadPrices(): Promise<void> {
    const r = await fetch(`${this.ep.indexer}/api/chronos/v1/spot/market_summary_all?resolution=24h`);
    if (!r.ok) throw new Error(`chronos ${r.status}`);
    const rows = (await r.json()) as { marketId: string; price: number; volume: number; change?: number }[];
    // Для погоди: як змінилася ціна INJ за добу.
    let injVol = -1;
    let injPrice = 0;
    for (const row of rows) {
      const m = this.markets.get(row.marketId);
      if (!m || m.baseSymbol.toUpperCase() !== 'INJ' || !L.stables.includes(m.quoteSymbol.toUpperCase())) continue;
      if (typeof row.change === 'number' && Number.isFinite(row.change) && row.volume > injVol) {
        injVol = row.volume;
        this.injChange = row.change;
        injPrice = row.price;
      }
    }
    if (injPrice > 0) {
      const now = Date.now();
      this.injPrices.push({ t: now, p: injPrice });
      this.injPrices = this.injPrices.filter((x) => now - x.t <= 2 * CONFIG.WEATHER.windWindowMin * 60_000);
    }
    const best = new Map<string, { usd: number; vol: number }>();
    const consider = (pass: 'stable' | 'inj') => {
      for (const row of rows) {
        const m = this.markets.get(row.marketId);
        if (!m?.base || !(row.price > 0)) continue;
        const qp = this.prices.get(m.quote);
        const quoteIsStable = L.stables.includes(m.quoteSymbol.toUpperCase());
        if (pass === 'stable' ? !quoteIsStable : quoteIsStable || qp === undefined) continue;
        const usd = row.price * (quoteIsStable ? 1 : qp!);
        const vol = row.volume * (quoteIsStable ? 1 : qp!);
        const cur = best.get(m.base);
        if (!cur || vol > cur.vol) best.set(m.base, { usd, vol });
      }
      for (const [d, v] of best) if (!L.stables.includes(this.tokens.get(d)?.symbol.toUpperCase() ?? '')) this.prices.set(d, v.usd);
    };
    consider('stable');
    consider('inj');
  }

  private usdOf(denom: string, amount: string): { usd: number; token: string } | null {
    const t = this.tokens.get(denom);
    const p = this.prices.get(denom);
    const symbol = t?.symbol ?? (denom.split('/').pop() ?? denom).slice(0, 10);
    if (!t || p === undefined) return { usd: 0, token: symbol };
    return { usd: units(amount, t.decimals) * p, token: t.symbol };
  }

  // ---------- Підписки ----------

  private subscribe(): void {
    const ix = this.ep.indexer;
    const signal = () => {
      const a = new AbortController();
      this.aborts.push(a);
      return a.signal;
    };
    new IndexerGrpcExplorerStreamV2(ix).streamTransactions({
      signal: signal(),
      callback: (r) => {
        this.alive();
        this.onTx((r as unknown as AnyObj).block as AnyObj);
      },
    });
    const trade = (spot: boolean) => (r: unknown) => {
      this.alive();
      const t = (r as AnyObj).trade as AnyObj | undefined;
      if (t) this.onTrade(t, spot);
    };
    new IndexerGrpcSpotStreamV2(ix).streamTrades({ marketIds: [], executionSide: 'taker', signal: signal(), callback: trade(true) });
    new IndexerGrpcDerivativesStreamV2(ix).streamTrades({ marketIds: [], executionSide: 'taker', signal: signal(), callback: trade(false) });
  }

  /** Перші хвилини: свіжі спот-угоди, щоб океан не був порожнім. */
  private async warmup(): Promise<void> {
    const now = Date.now();
    const r = await new IndexerGrpcSpotApi(this.ep.indexer).fetchTrades({
      startTime: now - L.warmupMin * 60_000,
      endTime: now,
      executionSide: 'taker' as never,
      pagination: { limit: L.warmupMax },
    });
    for (const t of r.trades as unknown as AnyObj[]) this.onTrade(t, true, true);
  }

  // ---------- Угоди (спот і деривативи) ----------

  private onTrade(t: AnyObj, spot: boolean, old = false): void {
    if (t.executionSide && t.executionSide !== 'taker') return;
    const m = this.markets.get(t.marketId as string);
    if (!m) return;
    let quoteAmount: number;
    if (spot) {
      // Ціна й кількість у форматі ланцюга: добуток — сума в найменших одиницях котирувального токена.
      const price = Number((t.price as AnyObj | string | undefined) && typeof t.price === 'object' ? (t.price as AnyObj).price : t.price);
      const qty = Number(typeof t.price === 'object' ? (t.price as AnyObj).quantity : t.quantity);
      quoteAmount = (price * qty) / 10 ** m.quoteDecimals;
    } else {
      const price = Number(t.executionPrice ?? (t.positionDelta as AnyObj | undefined)?.executionPrice);
      const qty = Number(t.executionQuantity ?? (t.positionDelta as AnyObj | undefined)?.executionQuantity);
      quoteAmount = (price / 10 ** m.quoteDecimals) * qty;
    }
    const qp = this.prices.get(m.quote) ?? 0;
    const usd = quoteAmount * qp;
    if (!Number.isFinite(usd)) return;
    const fr = String(t.feeRecipient ?? '');
    const source: Source = L.helixFeeRecipients.includes(fr) ? 'helix' : 'other';
    const tradeId = String(t.tradeId ?? '');
    const block = tradeId.split('_')[0];
    const sub = String(t.subaccountId ?? '');
    const oh = String(t.orderHash ?? '');
    this.push({
      // Справжній хеш ордера; якщо він порожній (одні нулі) — ідентифікатор угоди.
      hash: /^0x0*$/i.test(oh) ? `trade-${tradeId}` : oh,
      usd: Math.round(usd * 100) / 100,
      token: m.baseSymbol,
      from: sub ? subaccountToInj(sub) : '—',
      time: Number(t.executedAt) || Date.now(),
      source,
      type: spot ? 'spot' : 'deriv',
      link: /^\d+$/.test(block) ? CONFIG.EXPLORER_BLOCK_URL.replace('{block}', block) : undefined,
      what: spot ? 'what.spot' : 'what.deriv',
      sub: sub.toLowerCase(),
      block: Number(block) || undefined,
      old,
    });
  }

  // ---------- Транзакції ----------

  private onTx(t: AnyObj | undefined): void {
    if (!t || Number(t.code) !== 0) return;
    let msgs: AnyObj[];
    try {
      msgs = JSON.parse(String(t.messages || '[]'));
    } catch {
      return;
    }
    // Ризикований дозвіл: authz-грант без обмежень на переказ токенів (так працюють фішингові дрейнери).
    for (const m of msgs) {
      if (!String(m.type).endsWith('MsgGrant')) continue;
      const v = (m.value ?? {}) as AnyObj;
      const auth = ((v.grant as AnyObj | undefined)?.authorization ?? {}) as AnyObj;
      if (String(auth['@type'] ?? '').endsWith('GenericAuthorization') && String(auth.msg ?? '').endsWith('bank.v1beta1.MsgSend')) {
        this.push({
          hash: String(t.hash ?? ''),
          usd: 0,
          token: '',
          from: shortAddr(String(v.granter ?? '')),
          time: Date.now(),
          type: 'other',
          source: 'other',
          risky: { grantee: shortAddr(String(v.grantee ?? '')) },
        });
        return;
      }
    }
    // Розгортаємо authz MsgExec.
    const flat: { type: string; v: AnyObj }[] = [];
    for (const m of msgs) {
      const type = String(m.type);
      const v = (m.value ?? {}) as AnyObj;
      if (type.endsWith('MsgExec')) {
        for (const x of (v.msgs as AnyObj[]) ?? []) flat.push({ type: String(x['@type']), v: x });
      } else flat.push({ type, v });
    }
    let usd = 0;
    let token = '';
    let from = '';
    let contract = '';
    let evmTo = '';
    let kind: TxType | '' = '';
    for (const { type, v } of flat) {
      // Оракули, ордери, голосування тощо не переміщують вартість.
      if (!L.valueMsgs.some((s) => type.endsWith(s))) continue;
      const add = (denom: string, amount: string) => {
        const r = this.usdOf(denom, amount);
        if (!r) return;
        if (!token || r.usd > usd) token = r.token;
        usd += r.usd;
      };
      if (type.endsWith('MsgSend')) {
        kind ||= 'transfer';
        from ||= String(v.from_address ?? '');
        for (const c of (v.amount as AnyObj[]) ?? []) add(String(c.denom), String(c.amount));
      } else if (type.endsWith('MsgMultiSend')) {
        const ins = (v.inputs as AnyObj[]) ?? [];
        kind ||= 'transfer';
        from ||= String(ins[0]?.address ?? '');
        for (const i of ins) for (const c of (i.coins as AnyObj[]) ?? []) add(String(c.denom), String(c.amount));
      } else if (type.endsWith('MsgTransfer')) {
        kind ||= 'bridge';
        from ||= String(v.sender ?? '');
        const c = v.token as AnyObj | undefined;
        if (c) add(String(c.denom), String(c.amount));
      } else if (type.endsWith('MsgSendToEth')) {
        kind ||= 'bridge';
        from ||= String(v.sender ?? '');
        const c = v.amount as AnyObj | undefined;
        if (c) add(String(c.denom), String(c.amount));
      } else if (type.endsWith('MsgExecuteContract') || type.endsWith('MsgExecuteContractCompat')) {
        const funds = v.funds;
        const list: AnyObj[] = Array.isArray(funds) ? funds : [];
        if (!list.length) continue; // без коштів — не своп (або cw20, ціни якого ми не знаємо)
        kind ||= 'defi';
        from ||= String(v.sender ?? '');
        contract ||= String(v.contract ?? '');
        for (const c of list) add(String(c.denom), String(c.amount));
      } else if (type.endsWith('MsgEthereumTx')) {
        const e = evmToValue(String(v.raw ?? ''));
        if (!e) continue;
        kind ||= 'defi';
        evmTo ||= e.to;
        from ||= base64ToHex(String(v.from ?? ''));
        if (e.wei !== '0') add('inj', e.wei);
        else token ||= 'EVM';
      } else if (type.endsWith('MsgDelegate') || type.endsWith('MsgUndelegate') || type.endsWith('MsgBeginRedelegate')) {
        kind ||= 'stake';
        from ||= String(v.delegator_address ?? '');
        const c = v.amount as AnyObj | undefined;
        if (c) add(String(c.denom), String(c.amount));
      } else if (type.endsWith('MsgWithdrawDelegatorReward')) {
        // Забрати нагороду: суми в повідомленні немає — це дрібний планктон.
        kind ||= 'stake';
        from ||= String(v.delegator_address ?? '');
        token ||= 'INJ';
      }
    }
    if (!token) return;
    const tx: Tx = {
      hash: String(t.hash ?? ''),
      usd: Math.round(usd * 100) / 100,
      token,
      from: shortAddr(from),
      time: Date.now(),
      source: 'other',
      type: kind || 'other',
    };
    if (evmTo) {
      tx.source = sourceOfEvm(evmTo);
      // EVM-виклик без INJ (продаж токена, своп ERC-20) — ціни не знаємо, тож це планктон.
      if (tx.source === 'other' && tx.usd === 0) return;
      this.push(tx);
    } else if (contract) {
      void this.sourceOfContract(contract).then((s) => {
        tx.source = s;
        this.push(tx);
      });
    } else this.push(tx);
  }

  /** Платформа за міткою CosmWasm-контракту (кешується). */
  private sourceOfContract(addr: string): Promise<Source> {
    const c = this.labels.get(addr);
    if (c !== undefined) return Promise.resolve(c);
    const p = fetch(L.contractInfoUrl.replace('{addr}', addr))
      .then((r) => (r.ok ? r.json() : null))
      .then((j: AnyObj | null) => {
        const label = String(j?.label ?? '');
        const s: Source = L.choiceLabel.test(label) ? 'choice' : L.helixLabel.test(label) ? 'helix' : 'other';
        this.labels.set(addr, s);
        return s;
      })
      .catch(() => 'other' as Source);
    this.labels.set(addr, p);
    return p;
  }
}

function sourceOfEvm(to: string): Source {
  if (L.sproutEvm.includes(to)) return 'sprout';
  if (L.choiceEvm.includes(to)) return 'choice';
  return 'other';
}

/** Субакаунт (0x + 20 байт адреси + 12 байт номера) → inj1… адреса, скорочено. */
function subaccountToInj(sub: string): string {
  const hex = sub.replace(/^0x/, '').slice(0, 40);
  if (hex.length !== 40) return '—';
  return shortAddr(bech32('inj', hexToBytes(hex)));
}

function bech32(hrp: string, data: Uint8Array): string {
  // 8 біт → 5 біт
  const words: number[] = [];
  let acc = 0;
  let bits = 0;
  for (const b of data) {
    acc = (acc << 8) | b;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      words.push((acc >> bits) & 31);
    }
  }
  if (bits > 0) words.push((acc << (5 - bits)) & 31);
  const G = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  const polymod = (v: number[]) => {
    let chk = 1;
    for (const x of v) {
      const top = chk >> 25;
      chk = ((chk & 0x1ffffff) << 5) ^ x;
      for (let i = 0; i < 5; i++) if ((top >> i) & 1) chk ^= G[i];
    }
    return chk;
  };
  const hrpExp = [...hrp].map((c) => c.charCodeAt(0) >> 5).concat([0], [...hrp].map((c) => c.charCodeAt(0) & 31));
  const pm = polymod(hrpExp.concat(words, [0, 0, 0, 0, 0, 0])) ^ 1;
  const chk = [0, 1, 2, 3, 4, 5].map((i) => (pm >> (5 * (5 - i))) & 31);
  return hrp + '1' + words.concat(chk).map((w) => BECH[w]).join('');
}
