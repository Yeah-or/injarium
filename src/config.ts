// Усі числа й налаштування проєкту живуть тут.

export type Kind = 'plankton' | 'fry' | 'fish' | 'turtle' | 'shark' | 'whale';

export interface KindSpec {
  kind: Kind;
  label: string;
  /** Нижня межа суми в $ (включно). */
  minUsd: number;
  /** Зона глибини: частки висоти води, 0 = поверхня, 1 = дно. */
  depth: [number, number];
  /** Скільки живе на екрані, секунд. */
  lifeSec: number;
  /** Довжина тіла в px при масштабі 1. */
  size: number;
  /** Швидкість у px/с при масштабі 1. */
  speed: number;
  /** Файл спрайта в public/assets/. Спрайт має дивитися праворуч. */
  sprite: string;
  color: string;
  /** Колір другого плану (живіт, панцир, плями). */
  accent: string;
}

// Від найменших до найбільших. Категорію визначає перший рядок знизу, чий minUsd <= сума.
export const KINDS: KindSpec[] = [
  { kind: 'plankton', label: 'Планктон', minUsd: 0, depth: [0.03, 0.97], lifeSec: 6, size: 5, speed: 6, sprite: 'plankton.png', color: '#9FE1CB', accent: '#C0F0DA' },
  { kind: 'fry', label: 'Мальки', minUsd: 100, depth: [0.04, 0.32], lifeSec: 15, size: 18, speed: 46, sprite: 'fry.png', color: '#FFA45C', accent: '#FFD0A0' },
  { kind: 'fish', label: 'Рибки', minUsd: 1_000, depth: [0.15, 0.5], lifeSec: 25, size: 34, speed: 38, sprite: 'fish-1.png', color: '#5DCAA5', accent: '#C8F2E2' },
  { kind: 'turtle', label: 'Черепахи', minUsd: 10_000, depth: [0.35, 0.68], lifeSec: 50, size: 58, speed: 18, sprite: 'turtle.png', color: '#97C459', accent: '#C0DD97' },
  { kind: 'shark', label: 'Акули', minUsd: 100_000, depth: [0.5, 0.88], lifeSec: 90, size: 120, speed: 32, sprite: 'shark.png', color: '#8C9BAB', accent: '#E4EAEF' },
  { kind: 'whale', label: 'Кити', minUsd: 1_000_000, depth: [0.62, 0.9], lifeSec: 180, size: 250, speed: 14, sprite: 'whale.png', color: '#5B6FB8', accent: '#C9D2F0' },
];

export const CONFIG = {
  GOLDEN_PER_DAY: 50,

  /** Частка висоти екрана під небо. */
  SKY_HEIGHT_RATIO: 0.15,
  /** Де стоїть човен: частка ширини екрана. */
  BOAT_X_RATIO: 0.38,
  /** Додатковий множник розміру човна з Pip. */
  BOAT_SCALE: 1.25,
  /** Глибина гачка в спокої: частка висоти води. */
  HOOK_REST_DEPTH: 0.08,

  /** Тривалість появи й зникнення риби, секунд. */
  FADE_SEC: 1.2,

  /** Ліміти на екрані. Акули й кити через ліміт не зникають. */
  LIMITS: { plankton: 350, others: 150 },

  /** Масштаб сцени: розміри в config задані для екрана ~1400×900. */
  SCALE: { refWidth: 1400, refHeight: 900, min: 0.45, max: 1.4 },

  DEMO: {
    /** Середня кількість транзакцій за секунду. */
    txPerSec: 4,
    /** Скільки транзакцій одразу показати під час старту. */
    warmup: 80,
    /** Ймовірність кожної категорії в демо-потоці. */
    weights: { plankton: 0.5, fry: 0.26, fish: 0.16, turtle: 0.06, shark: 0.015, whale: 0.003 } as Record<Kind, number>,
    /** Верхня межа суми для китів у демо. */
    maxUsd: 8_000_000,
    tokens: ['INJ', 'USDT', 'USDC', 'WETH', 'ATOM', 'TIA'],
  },

  outline: { color: '#111111', width: 2.5 },

  colors: {
    sky: '#0B4A2C',
    star: '#C0DD97',
    land: '#3B6D11',
    landTop: '#4F8A1A',
    sprout: '#22EE66',
    /** Шари води від поверхні до дна. */
    water: ['#0F6E56', '#0B5E4A', '#084E3E', '#053A2F', '#032720'],
    surface: '#5DCAA5',
    pip: '#12CC70',
    pipLeaf: '#22EE66',
    blush: '#E89090',
    mouth: '#8F3535',
    boat: '#A0622D',
    boatDark: '#7A4A20',
    rod: '#5F3B17',
    line: '#DDE8E2',
  },
} as const;
