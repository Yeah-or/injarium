import { CONFIG } from './config';

/**
 * Погода над океаном залежить від того, як змінилася ціна INJ за 24 години
 * (Injective Indexer, chronos market_summary, поле change у %).
 *
 *   +5% і більше — ясно;  0..+5% — легкі хмарки;  0..−5% — хмарно;
 *   −5..−10% — опади й вищі хвилі;  −10% і нижче — шторм із блискавками.
 *
 * Узимку опади — сніг, в інший час — дощ. На свята (CONFIG.WEATHER.holiday) завжди йде легкий сніжок
 * і небо в снігових хмарках, а ціна робить його світлішим або похмурішим.
 */
const W = CONFIG.WEATHER;

export type Sky = 'clear' | 'light' | 'cloudy' | 'precip' | 'storm';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Чи зараз свята: з 1 грудня до 15 січня; ?holiday=0/1 перемикає вручну. */
export function isHoliday(): boolean {
  const p = new URLSearchParams(location.search).get('holiday');
  if (p !== null) return p !== '0';
  const d = new Date();
  const m = d.getMonth();
  return (m === 11 && d.getDate() >= W.holidayFrom) || (m === 0 && d.getDate() <= W.holidayTo);
}

/** Зима (грудень–лютий): опади — сніг. */
function isWinter(): boolean {
  const m = new Date().getMonth();
  return m === 11 || m <= 1;
}

export class Weather {
  /** Зміна ціни INJ за 24 год, %; null — ще невідомо. */
  change: number | null = null;
  /** Плавне «похмуре» значення 0 (ясно) … 1 (шторм). */
  gloom = 0.3;
  readonly holiday = isHoliday();
  readonly snow = this.holiday || isWinter();
  /** Спалах блискавки 0..1. */
  flash = 0;
  private flashIn = 5;
  private readonly fixed: number | null;
  private demoT = 0;

  /** Демо: погода сама йде по колу. */
  demo: boolean;

  constructor(demo: boolean) {
    this.demo = demo;
    const p = new URLSearchParams(location.search).get('weather');
    this.fixed = p !== null && p !== '' && Number.isFinite(Number(p)) ? Number(p) : null;
    if (this.fixed !== null) this.change = this.fixed;
    this.gloom = this.target();
  }

  /** Нове значення зміни ціни з живих даних. */
  setChange(v: number | null): void {
    if (this.fixed === null && v !== null && Number.isFinite(v)) this.change = v;
  }

  private target(): number {
    if (this.change === null) return 0.3;
    // +5% → 0, −10% → 1.
    return clamp01((W.clearAt - this.change) / (W.clearAt - W.stormAt));
  }

  get sky(): Sky {
    const c = this.change;
    if (c === null) return 'light';
    if (c >= W.clearAt) return 'clear';
    if (c >= 0) return 'light';
    if (c > W.precipAt) return 'cloudy';
    if (c > W.stormAt) return 'precip';
    return 'storm';
  }

  update(dt: number): void {
    if (this.demo && this.fixed === null) {
      // Демо проходить усі стани по колу: від +8% до −12% і назад.
      this.demoT += dt;
      this.change = -2 + 10 * Math.sin((this.demoT / W.demoCycleSec) * Math.PI * 2);
    }
    const tg = this.target();
    this.gloom += (tg - this.gloom) * Math.min(1, dt / W.easeSec);
    // Блискавка лише в шторм.
    this.flash = Math.max(0, this.flash - dt * 3);
    if (this.gloom > 0.9) {
      this.flashIn -= dt;
      if (this.flashIn <= 0) {
        this.flash = 1;
        this.flashIn = 4 + Math.random() * 7;
      }
    }
  }

  /** Скільки хмар на небі. */
  get clouds(): number {
    const base = 3 + this.gloom * 9;
    return Math.round(this.holiday ? Math.max(8, base) : base);
  }

  /** Наскільки сірі хмари й небо, 0..1. На свята — лише світло-сірі снігові. */
  get grey(): number {
    const g = clamp01((this.gloom - 0.25) / 0.75);
    return this.holiday ? 0.06 + g * 0.34 : g;
  }

  /** Сила опадів 0..1 (на свята — щонайменше легкий сніжок). */
  get precip(): number {
    const p = clamp01((this.gloom - 0.55) / 0.45);
    return this.holiday ? Math.max(W.holidaySnow, p) : p;
  }

  /** Вітер: нахил опадів і хмар. */
  get wind(): number {
    return 0.15 + this.gloom * 0.9;
  }

  /** У скільки разів вищі хвилі. */
  get waves(): number {
    return 1 + clamp01((this.gloom - 0.5) / 0.5) * 1.6;
  }
}
