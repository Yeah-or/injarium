// Усі числа й налаштування проєкту живуть тут.

export type Source = 'choice' | 'sprout' | 'helix' | 'other';
/** Тип транзакції — від нього залежить колір риби. */
export type TxType = 'spot' | 'deriv' | 'transfer' | 'stake' | 'defi' | 'bridge' | 'other';

export type Kind = 'plankton' | 'fry' | 'fish' | 'ray' | 'shark' | 'whale';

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
  { kind: 'plankton', label: 'Планктон', minUsd: 0, depth: [0.03, 0.97], lifeSec: 6, size: 10, speed: 6, sprite: 'plankton.png', color: '#9FE1CB', accent: '#C0F0DA' },
  { kind: 'fry', label: 'Мальки', minUsd: 100, depth: [0.04, 0.32], lifeSec: 15, size: 18, speed: 46, sprite: 'fry.png', color: '#FFA45C', accent: '#FFD0A0' },
  { kind: 'fish', label: 'Рибки', minUsd: 1_000, depth: [0.15, 0.5], lifeSec: 25, size: 34, speed: 38, sprite: 'fish-1.png', color: '#5DCAA5', accent: '#C8F2E2' },
  { kind: 'ray', label: 'Скати', minUsd: 10_000, depth: [0.35, 0.68], lifeSec: 50, size: 66, speed: 22, sprite: 'ray.png', color: '#D39A62', accent: '#EBC08F' },
  { kind: 'shark', label: 'Акули', minUsd: 100_000, depth: [0.5, 0.88], lifeSec: 150, size: 120, speed: 32, sprite: 'shark.png', color: '#8C9BAB', accent: '#E4EAEF' },
  { kind: 'whale', label: 'Кити', minUsd: 1_000_000, depth: [0.62, 0.9], lifeSec: 180, size: 250, speed: 14, sprite: 'whale.png', color: '#5B6FB8', accent: '#C9D2F0' },
];

export const CONFIG = {
  /**
   * Де зроблена транзакція — від цього залежить колір риби.
   * Акули й кити зберігають свій вигляд, але спина в них відтінена кольором платформи.
   */


  /** Взаємодія з глядачем: корм (клік по воді) і переляк (різкий рух мишею чи пальцем). */
  INTERACT: {
    /** Скільки крихт за один клік, на скільки px розсипаються, розмір і швидкість, з якою тонуть (px/с). */
    crumbs: 12,
    crumbSpread: 22,
    /** Крихти сиплються по черзі, з такою паузою (с). Після крихти рибка стільки секунд не їсть. */
    crumbStagger: 0.07,
    snackPauseSec: 1.2,
    crumbSize: 2.8,
    crumbSinkSpeed: 14,
    /** Скільки живе крихта, якщо її ніхто не з'їв (с), і скільки крихт найбільше одночасно. */
    crumbLifeSec: 16,
    maxCrumbs: 60,
    /** З якої відстані рибка помічає корм (px) і наскільки швидше пливе до нього. */
    smellRadius: 230,
    feedSpeed: 1.5,
    /** Швидкість руху (px/с), з якої він лякає рибу; радіус переляку; скільки він триває; прискорення втечі. */
    scareMinSpeed: 1300,
    scareRadius: 130,
    scareSec: 0.7,
    scareSpeed: 1.25,
  },

  /** Назви платформ (показуються в підказці поруч із типом транзакції). */
  SOURCES: {
    choice: 'Choice',
    sprout: 'Sprout Fun',
    helix: 'Helix',
    other: '',
  } as Record<Source, string>,

  /** Колір риби за типом транзакції (порядок — як у легенді). Золото лишається за золотими рибками. */
  TYPES: {
    spot: { color: '#FF6B9A', accent: '#FFD0E0' },
    deriv: { color: '#9D6BFF', accent: '#DDCCFF' },
    transfer: { color: '#36C4F4', accent: '#C6F0FF' },
    stake: { color: '#3BD97A', accent: '#C9F7DA' },
    defi: { color: '#FF8A3D', accent: '#FFD3AE' },
    bridge: { color: '#F4F1EA', accent: '#FFFFFF' },
    other: { color: '#8C95B8', accent: '#D7DCEE' },
  } as Record<TxType, { color: string; accent: string }>,

  /**
   * Золота рибка — транзакція з гарною сумою (777, 5555, 1234, 10000, 12321, 4545…)
   * або гарним хешем (6+ однакових символів поспіль, 012345 / abcdef, 00000 на початку чи в кінці).
   * Щоб океан не засипало золотом, між двома золотими рибками щонайменше minGapSec секунд.
   */
  BEAUTY: {
    /** Найменша сума в $, на яку дивимось (ціла частина від 3 цифр). */
    minUsd: 100,
    /**
     * Скільки однакових символів поспіль у хеші вважається гарним. Шанс для випадкового хеша:
     * 5 поспіль ≈ 0,09%, 4 на початку чи в кінці ≈ 0,05% — разом близько 50 золотих рибок на добу
     * при ~36 тис. транзакцій і угод (грудень 2026).
     */
    hashRun: 5,
    /** Те саме для початку чи кінця хеша. */
    hashEdgeRun: 4,
    /** Довжина «сходинки» в хеші: 012345, abcdef, fedcba… */
    hashStraight: 6,
    minGapSec: 15,
  },

  /** Посилання на транзакцію в офіційному Injective Explorer. */
  EXPLORER_TX_URL: 'https://explorer.injective.network/transaction/{hash}',
  /** Посилання на блок (для угод на біржі: у них немає окремого хеша транзакції). */
  EXPLORER_BLOCK_URL: 'https://explorer.injective.network/block/{block}',
  /** Адреса сайту для кнопки «Поділитися в X». */
  SITE_URL: 'https://yeah-or.github.io/injarium/',
  /** Куди ведуть паросток на острові й Pip, коли на них навести. Порожній рядок — без посилання. */
  LINKS: {
    sprout: 'https://sprout.fun/',
    pip: 'https://piponsprout.com/',
  },

  /** Риболовля Pip. Відстані — px при масштабі 1, глибина — частка висоти води. */
  FISHING: {
    /** Куди закидає: глибина гачка й відстань праворуч від човна (частка ширини екрана). */
    castDepth: [0.08, 0.72] as [number, number],
    castDist: [0.1, 0.34] as [number, number],
    /** Скільки секунд Pip чекає, перш ніж змотати й закинути знову. */
    waitSec: [12, 22] as [number, number],
    /** Раз на скільки секунд перевіряти, чи хтось зацікавився гачком, і з якою ймовірністю. */
    biteCheckSec: 0.5,
    biteChance: 0.07,
    /** Радіус, у якому риби помічають гачок, і скільки секунд вони до нього пливуть, перш ніж передумати. */
    lureRadius: 170,
    lureMaxSec: 7,
    /** Хто може клюнути й наскільки охоче (вага). Планктон не клює. */
    biters: { fry: 1, fish: 1, ray: 0.8, shark: 0.7, whale: 0.5 } as Partial<Record<Kind, number>>,
    /** Як швидко тоне гачок (px/с). */
    sinkSpeed: 95,
    /** Скат пручається стільки секунд, перш ніж Pip його витягне. */
    raySec: [1.5, 2.5] as [number, number],
    /** Боротьба з акулою: скільки триває, перш ніж акула стягне Pip у воду. */
    sharkFightSec: [5, 10] as [number, number],
    /** Скільки Pip плаває, перш ніж залізти назад у човен. */
    swimSec: 2.8,
    /** Скільки секунд Pip оглушений у воді після дрейфу, поки рибки підпливають. */
    dazeSec: 2,
    /** Вудильник на гачку: скільки Pip його витягає й скільки лякається, перш ніж відштовхнути. */
    anglerReelSec: 1.8,
    anglerFrightSec: 1.6,
    /**
     * Сила Pip. Після driftAfterFish впійманих рибок він довше бореться з акулою й дрейфує за нею (потім усе ж
     * падає, і рибки допомагають йому повернутися); після sharkAfterFish — ловить акулу.
     * Кита можна впіймати після whaleAfterSharks акул; до того кит фонтаном підкидає Pip у небо.
     */
    power: { driftAfterFish: 2, sharkAfterFish: 4, whaleAfterSharks: 3 },
    driftFightSec: [9, 13] as [number, number],
    winFightSec: [7, 10] as [number, number],
    sharkReelSec: 2.4,
    whaleFightSec: [9, 13] as [number, number],
    whaleShowSec: 4,
    /** Кит спливає під горщик стільки секунд, а Pip висить у небі стільки. */
    whaleRiseSec: 2.2,
    airSec: [1, 2] as [number, number],
    /** Скільки рибок і з якого радіуса допомагають Pip повернутися в горщик. */
    helpers: 4,
    helperRadius: 320,
  },

  /** Золоті рибки й риболовля Pip. */
  GOLDEN: {
    /** Швидкість, з якою золота рибка пливе до гачка (px/с при масштабі 1). */
    swimSpeed: 90,
    /** Колір золотої рибки. */
    color: '#FFC83D',
    accent: '#FFF0B0',
    /** Тривалість фаз риболовлі, секунд. */
    biteSec: 0.5,
    strikeSec: 0.35,
    reelSec: 1.6,
    landSec: 0.7,
    celebrateSec: 1.4,
    /** Скільки секунд гачок максимум опускається до рибки. */
    lowerMaxSec: 3,
    /** Скільки секунд показувати банер улову. */
    bannerSec: 12,
    /** Скільки останніх уловів у журналі. */
    logSize: 10,
    /** Журнал і лічильник уловів показують останні стільки годин (зберігаються в браузері). */
    logWindowHours: 24,
  },

  /** Частка висоти екрана під небо. */
  SKY_HEIGHT_RATIO: 0.15,
  /** Але не менше стількох пікселів (телефон у ландшафті), щоб горщик із Pip не ставав крихітним. */
  SKY_MIN_PX: 90,
  /** Де стоїть човен: частка ширини екрана. */
  BOAT_X_RATIO: 0.38,
  /** Додатковий множник розміру човна з Pip. */
  BOAT_SCALE: 1.05,
  /** Яка частка висоти борту човна під водою (0..1). */
  BOAT_DRAFT: 0.42,
  /** Глибина гачка в спокої: частка висоти води. */
  HOOK_REST_DEPTH: 0.08,

  /** Тривалість появи й зникнення риби, секунд. */
  FADE_SEC: 1.2,

  /** Кольори планктону-заглушки. */
  PLANKTON_COLORS: ['#9FE1CB', '#D6FFE8', '#FFE9A8', '#B9E6FF'],

  /** Поведінка. Відстані задані в px при масштабі 1. */
  BEHAVIOR: {
    /** Розмір клітинки просторової сітки для пошуку сусідів. */
    gridCell: 120,
    /** Як швидко риба повертає до бажаної швидкості (1/с). */
    turnRate: 2.2,
    /** Хто кого їсть. Золоту рибку не їсть ніхто. */
    diet: {
      plankton: [],
      fry: [],
      fish: ['plankton', 'fry'],
      ray: ['plankton', 'fry'],
      shark: ['fry', 'fish', 'ray'],
      whale: ['plankton'],
    } as Record<Kind, Kind[]>,
    /** Радіус, у якому хижак помічає здобич. */
    sense: { plankton: 0, fry: 0, fish: 50, ray: 70, shark: 300, whale: 260 } as Record<Kind, number>,
    /** У скільки разів хижак пришвидшується, коли женеться. */
    chaseSpeed: { plankton: 1, fry: 1, fish: 1.35, ray: 1.5, shark: 2.6, whale: 2.8 } as Record<Kind, number>,
    /** Скільки секунд хижак женеться, перш ніж здатися, і скільки відпочиває після. */
    chaseMaxSec: 7,
    chaseCooldownSec: 3,
    /** Пауза після здобичі, перш ніж шукати нову. */
    mealCooldownSec: { plankton: 0, fry: 0, fish: 5, ray: 6, shark: 7, whale: 2.5 } as Record<Kind, number>,
    /** Ріст хижака після кожної здобичі та межа росту. */
    growPerMeal: 0.06,
    /**
     * Коли риб стає забагато (частка від LIMITS.others), акули голоднішають: бачать далі,
     * відпочивають менше й женуться швидше. Так океан сам себе «прорiджує».
     */
    frenzy: { at: 0.6, senseK: 1.8, cooldownK: 0.3, chaseK: 1.15 },
    /** Скільки секунд здобич акули затягує в пащу. */
    sharkEatSec: 0.45,
    /** Кит росте повільніше: за кожен ковток хмари. */
    growPerGulp: 0.02,
    /**
     * Характер руху кожного виду.
     * turn — як швидко змінює швидкість і напрям (менше = плавніше, великі тварини розвертаються широкою дугою);
     * meander — наскільки пливе хвилями вгору-вниз (частка крейсерської швидкості), meanderHz — як часто;
     * speedVar — наскільки повільно «дихає» швидкість; glide — частка часу, коли риба ковзає без змахів;
     * glideHz — як часто чергуються змахи й ковзання; bob — легке погойдування на місці (px).
     */
    motion: {
      plankton: { turn: 1, meander: 0, meanderHz: 0, speedVar: 0, glide: 0, glideHz: 0, bob: 3 },
      fry: { turn: 3.2, meander: 0.22, meanderHz: 0.9, speedVar: 0.15, glide: 0, glideHz: 0, bob: 1.5 },
      fish: { turn: 2, meander: 0.18, meanderHz: 0.4, speedVar: 0.2, glide: 0.45, glideHz: 0.32, bob: 1.5 },
      ray: { turn: 0.9, meander: 0.24, meanderHz: 0.2, speedVar: 0.25, glide: 0.5, glideHz: 0.16, bob: 0 },
      shark: { turn: 0.85, meander: 0.22, meanderHz: 0.17, speedVar: 0.25, glide: 0.2, glideHz: 0.12, bob: 1.5 },
      whale: { turn: 0.35, meander: 0.12, meanderHz: 0.07, speedVar: 0.12, glide: 0.15, glideHz: 0.06, bob: 0 },
    } as Record<Kind, { turn: number; meander: number; meanderHz: number; speedVar: number; glide: number; glideHz: number; bob: number }>,
    /** Частота змахів хвостом (рад/с при звичайній швидкості): мальки — часто, кит — повільно. */
    beat: { plankton: 0, fry: 15, fish: 10, ray: 3.2, shark: 4.2, whale: 1.5 } as Record<Kind, number>,
    /** Ривки (лише дрібні риби): як часто (раз на секунду), наскільки прискорюють і як швидко згасають. */
    burst: {
      plankton: { perSec: 0, boost: 0, decay: 1 },
      fry: { perSec: 0.1, boost: 1.1, decay: 1.6 },
      fish: { perSec: 0.04, boost: 0.7, decay: 1.2 },
      ray: { perSec: 0, boost: 0, decay: 1 },
      // Акула зрідка робить потужний ривок хвостом і знову ковзає.
      shark: { perSec: 0.05, boost: 0.9, decay: 0.8 },
      whale: { perSec: 0, boost: 0, decay: 1 },
    } as Record<Kind, { perSec: number; boost: number; decay: number }>,
    /** Як швидко риба розвертається (1/с) і повертає носом угору-вниз. */
    faceRate: { plankton: 1, fry: 9, fish: 6, ray: 3, shark: 3, whale: 1.4 } as Record<Kind, number>,
    pitchRate: { plankton: 1, fry: 6, fish: 5, ray: 2.5, shark: 2.2, whale: 1.3 } as Record<Kind, number>,
    /** Кит видихає бульбашки раз на стільки секунд (у середньому). */
    whaleBubbleSec: 5,
    growMax: 1.5,
    /** Як швидко зникає з'їдена риба, секунд. */
    eatenFadeSec: 0.3,
    /** Зграї мальків. */
    /**
     * Зграя мальків. Розмір зграї росте з кількістю риб в океані:
     * size = minSize + (усіх риб, крім планктону) / fishPerMember, але не більше за maxSize.
     * Коли зграя вже повна, новий малюк пливе сам, а зайві відпливають.
     */
    school: { radius: 80, align: 1.0, cohesion: 0.45, separation: 28, joinChance: 0.7, spawnSpread: 70, minSize: 3, maxSize: 14, fishPerMember: 10 },
    /** Втеча від хижаків: радіус і прискорення. */
    flee: { radius: 120, speed: 1.9 },
    /** Риба, якій час іти, відпливає за край з такою швидкістю (частка звичайної); якщо за стільки секунд не вийшла — тане.
     *  Якщо риб більше за ліміт на стільки штук — зайві тануть одразу, а не відпливають. */
    leaveSpeed: 1.25,
    leaveMaxSec: 45,
    leaveOverflow: 25,
    /** Кит ковтає хмару планктону: мінімум цяток у роті й радіус ковтка (частка довжини кита). */
    whaleGulp: { min: 3, radiusK: 0.45 },
    /** Більшість планктону розсипана рівномірно; невелика частина — маленькими купками навколо центрів, що дрейфують. */
    planktonCloud: { joinChance: 0.3, spread: 20, count: 12, lifeSec: 10 },
  },

  /** Скільки секунд показувати банер про появу кита. */
  WHALE_BANNER_SEC: 7,

  /** Мегалодон: транзакція від $100k (справжні долари, без LIVE.usdScale). Стародавнє чудовисько пропливає на далекому плані. */
  /**
   * Кити.
   * pod — скільки китів одночасно у воді збираються в зграю (і пливуть строєм за найстаршим);
   * calfK — розмір китеняти відносно мами; spoutFirstSec / spoutEverySec — коли кит спливає й пускає фонтан;
   * suck — кит засмоктує планктон перед пащею: радіус (частка радіуса ковтка) і сила.
   */
  WHALES: {
    pod: 2,
    calfK: 0.4,
    spoutFirstSec: [12, 35] as [number, number],
    spoutEverySec: [55, 100] as [number, number],
    suck: { radiusK: 2.4, pull: 1.8 },
    demoPodEverySec: 150,
    demoCalfChance: 0.6,
  },

  MEGALODON: {
    minUsd: 100_000,
    /** Скільки секунд триває один прохід через екран. */
    passSec: 18,
    /** Пауза перед зворотним проходом. */
    pauseSec: 6,
    /** Не частіше, ніж раз на стільки секунд. */
    minGapSec: 90,
    /** Довжина тіла (px при масштабі 1; на вузьких екранах не менше 45% ширини). */
    length: 560,
    /** Скільки спини видно над дном (px при масштабі 1). */
    rise: 58,
    /** Довжина як частка ширини екрана й глибина (частка висоти води). */
    widthK: 0.95,
    depth: 0.55,
    back: '#5E718A',
    belly: '#C9D3DE',
  },

  /** Ліміти на екрані. Акули й кити через ліміт не зникають. */
  LIMITS: { plankton: 350, others: 150 },
  /**
   * Риба-вудильник: ризикований дозвіл — хтось дав іншій адресі право переказувати всі свої токени
   * (authz GenericAuthorization на MsgSend). Пропливає на далекому плані (farK — масштаб), не більше maxAlive.
   * Раз на lureEverySec світлом ваблить до preyPerLure дрібних рибок у радіусі lureRadius і ковтає тих,
   * хто підплив ближче за biteDist. У демо з'являється раз на demoEverySec.
   */
  ANGLER: {
    size: 210,
    farK: 0.68,
    speed: 22,
    depth: [0.45, 0.75] as [number, number],
    maxAlive: 3,
    lureFirstSec: 3,
    lureEverySec: [6, 11] as [number, number],
    lureRadius: 340,
    preyPerLure: 2,
    biteDist: 14,
    /** Коли вперше й як часто вудильник випливає на передній план по наживку Pip, і як швидко пливе. */
    baitFirstSec: [6, 14] as [number, number],
    baitEverySec: [25, 45] as [number, number],
    baitSpeed: 90,
    demoEverySec: 40,
  },
  /**
   * Далекий план: коли океан майже повний (частка crowdAt від LIMITS.others), нові мешканці пропливають
   * позаду, глибше від екрана — у scale разів менші, крізь серпанок haze. Не більше max одночасно.
   */
  FAR: { crowdAt: 0.85, max: 30, scale: [0.55, 0.7] as [number, number], speedK: 0.7, haze: 0.28 },
  /**
   * Плавність. Якщо середній кадр довший за slowMs, якість знижується на крок:
   * спершу чіткість (dpr), далі — кількість істот (частка від LIMITS). Якщо кадри знову швидкі
   * (коротші за fastMs) довше за recoverSec, крок повертається назад.
   */
  QUALITY: {
    steps: [
      { dpr: 2, limits: 1 },
      { dpr: 1.5, limits: 1 },
      { dpr: 1, limits: 1 },
      { dpr: 1, limits: 0.6 },
      { dpr: 1, limits: 0.4 },
    ],
    slowMs: 22,
    /** Кількість істот зменшуємо лише при справді повільних кадрах (iPhone в енергозбереженні сам тримає 30 fps). */
    verySlowMs: 40,
    fastMs: 13,
    windowSec: 2,
    recoverSec: 12,
    /** Скільки транзакцій максимум додати за кадр (після повернення на вкладку черга не вибухне). */
    maxPerFrame: 40,
  },

  /** Масштаб сцени: розміри в config задані для екрана ~1400×900. */
  /**
   * Погода — за зміною ціни INJ за 24 год (%): ясно від clearAt, опади нижче precipAt, шторм від stormAt.
   * easeSec — як плавно змінюється (ціна наживо оновлюється раз на LIVE.priceRefreshSec); demoCycleSec — період у демо.
   * Свята: з holidayFrom грудня до holidayTo січня — сніжок (щонайменше holidaySnow), ялинка, шапка Pip.
   */
  WEATHER: {
    clearAt: 5,
    precipAt: -5,
    stormAt: -10,
    easeSec: 6,
    demoCycleSec: 150,
    holidayFrom: 1,
    holidayTo: 15,
    holidaySnow: 0.3,
    /**
     * Сильний вітер, коли ціна INJ різко рухається: за останні windWindowMin хвилин змінилася на windMoveAt%
     * (на windMoveMax% — буревій) або за добу більш ніж на windDayAt% (windDayMax% — буревій).
     */
    windWindowMin: 15,
    windMoveAt: 1,
    windMoveMax: 3,
    windDayAt: 8,
    windDayMax: 15,
    gustEaseSec: 3,
    /** Демо: пориви вітру раз на demoGustEverySec приблизно на demoGustSec. */
    demoGustEverySec: 45,
    demoGustSec: 12,
  },

  SCALE: { refWidth: 1700, refHeight: 1100, min: 0.4, max: 1.2 },

  /** Живий потік Injective (Indexer API, mainnet). Адреси перевірені в мережі та в коді самих платформ. */
  LIVE: {
    /**
     * Множник порогів категорій для справжніх транзакцій. Мережа зараз тиха: угод від $100 лише кілька на годину,
     * тож наживо пороги в 100 разів нижчі: планктон до $1, мальки від $1, рибки від $10, скати від $100,
     * акули від $1k, кити від $10k. Поставте 1, щоб повернути пороги з таблиці KINDS.
     */
    usdScale: 0.01,
    /** Наживо транзакцій мало, тому кожна риба живе в стільки разів довше, ніж у таблиці KINDS. */
    lifeScale: 4,
    /** Але не довше за стільки секунд у кадрі: акула гостює 2–3 хв, кит до 4 хв, потім пливе далі. */
    maxLifeSec: { plankton: 30, fry: 60, fish: 100, ray: 150, shark: 150, whale: 240 } as Record<Kind, number>,
    /** Якщо за стільки секунд не прийшло жодної події — вмикаємо демо. */
    firstEventSec: 20,
    /** Якщо потік замовк на стільки секунд — вмикаємо демо. */
    silenceSec: 90,
    /** Як часто оновлювати ціни токенів. */
    priceRefreshSec: 60,
    /** Скільки планктону (транзакцій до $100) пускати за секунду: боти шлють тисячі дрібних переказів. */
    planktonPerSec: 12,
    /** На старті показуємо спот-угоди за стільки хвилин. */
    warmupMin: 10,
    warmupMax: 100,
    /** Ці токени вважаємо за $1. */
    stables: ['USDT', 'USDC', 'USDE', 'DAI', 'USDY', 'AUSD'] as string[],
    /** Типи повідомлень, що переміщують вартість (усе інше — не риба). */
    valueMsgs: ['bank.v1beta1.MsgSend', 'MsgMultiSend', 'MsgTransfer', 'MsgSendToEth', 'MsgExecuteContract', 'MsgExecuteContractCompat', 'MsgEthereumTx', 'MsgDelegate', 'MsgUndelegate', 'MsgBeginRedelegate', 'MsgWithdrawDelegatorReward'],
    /** Мітка CosmWasm-контракту за адресою (Injective Explorer API). */
    /** Блок із транзакціями (щоб знайти транзакцію ордера, з якої вийшла угода на біржі). */
    blockInfoUrl: 'https://sentry.explorer.grpc-web.injective.network/api/explorer/v1/blocks/{block}',
    contractInfoUrl: 'https://sentry.explorer.grpc-web.injective.network/api/explorer/v1/wasm/contracts/{addr}',
    /** Контракти Choice мають мітки «Choice CLMM Pool …», «Choice Farm …», «choice-pool-seeder-…». */
    choiceLabel: /^choice[\s-]/i,
    helixLabel: /^helix swap/i,
    /** EVM-контракти Choice (з коду sprout.fun, куди переходять токени після бондинг-кривої). */
    choiceEvm: [
      '0xdf242d1937cfaf2f3f5245cfbd5a8f2012cda856', // universalRouter
      '0x6a4085bb379e5213df84dc2dd52562559602b029', // clPoolManager
    ] as string[],
    /** EVM-контракти Sprout Fun (launchpadCore, поточний і старіші, з коду sprout.fun). */
    sproutEvm: [
      '0x1333692eb905823df110762525c26f7489bb9300',
      '0xd948740da926e8908a08414879490d0d8f96d463',
      '0xebf62508f322137ee0986935ee3b4a60a3f0d227',
    ] as string[],
    /** Адреса, яку фронтенд Helix ставить отримувачем комісії в ордери (з коду helixapp.com). */
    helixFeeRecipients: ['inj1zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3t5qxqh'] as string[],
  },

  DEMO: {
    /** У демо гарна транзакція (золота рибка) з'являється в середньому раз на стільки секунд. */
    goldenEverySec: 40,
    /** Частка транзакцій кожного типу в демо. */
    types: { spot: 0.3, deriv: 0.25, transfer: 0.2, stake: 0.08, defi: 0.1, bridge: 0.05, other: 0.02 } as Record<TxType, number>,
    /** Середня кількість транзакцій-риб за секунду (усе, крім планктону). */
    txPerSec: 2,
    /** Середня кількість дрібних транзакцій до $100 (планктон) за секунду. */
    planktonPerSec: 22,
    /** Скільки транзакцій одразу показати під час старту. */
    warmup: 80,
    /** Ймовірність кожної категорії в демо-потоці. */
    weights: { plankton: 0, fry: 0.55, fish: 0.33, ray: 0.08, shark: 0.02, whale: 0.004 } as Record<Kind, number>,
    /** Верхня межа суми для китів у демо. */
    maxUsd: 8_000_000,
    tokens: ['INJ', 'USDT', 'USDC', 'WETH', 'ATOM', 'TIA'],
  },

  outline: { color: '#111111', width: 2.5 },

  colors: {
    /** Небо: градієнт від верху до горизонту. */
    sky: '#4AA0E2',
    skyHorizon: '#BFE7FB',
    cloud: '#FFFFFF',
    cloudShade: '#DCEFFB',
    sand: '#F4D9A0',
    sandDark: '#D9B574',
    rock: '#AEB9C4',
    rockDark: '#8794A1',
    sprout: '#22EE66',
    /** Шари води від поверхні до дна. */
    water: ['#3FA6DC', '#2F8DC8', '#2373B0', '#1A5A93', '#123F72'],
    surface: '#A8E4FA',
    pip: '#12CC70',
    pipShade: '#0EAE60',
    pipStem: '#1BD861',
    pipLeaf: '#2BF06C',
    pipLeafShade: '#1ED45C',
    pipLeafVein: '#16B04C',
    blush: '#EE9A9A',
    mouth: '#4A1414',
    tongue: '#D9575B',
    // Глиняний вазон, у якому плаває Pip.
    pot: '#D9744A',
    potDark: '#B4562F',
    potRim: '#E88D5E',
    potLight: '#F6B48C',
    soil: '#5B3A20',
    /** Крихти корму. */
    crumb: '#C98A4B',
    /** Напівпрозора вода перед підводною частиною човна. */
    sharkBack: '#6F8092',
    sharkBelly: '#F1F4F7',
    sharkGill: '#56667A',
    whaleBack: '#45579A',
    whaleBelly: '#DCE2F7',
    whaleGroove: '#9EAAD9',
    whaleFin: '#E9EDFB',
    bubble: 'rgba(220, 245, 255, 0.75)',
    waterFront: 'rgba(63, 166, 220, 0.6)',
    foam: 'rgba(234, 247, 239, 0.85)',
    rod: '#5F3B17',
    line: '#DDE8E2',
  },
} as const;
