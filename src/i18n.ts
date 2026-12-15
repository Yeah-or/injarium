// Мови сайту: українська, англійська, китайська, іспанська.
// Основна мова — англійська. Інша береться з ?lang= або з вибору користувача (localStorage).

export const LANGS = ['en', 'uk', 'zh', 'es'] as const;
export type Lang = (typeof LANGS)[number];

/** Назва мови в перемикачі. */
export const LANG_NAMES: Record<Lang, string> = { en: 'EN', uk: 'УКР', zh: '中文', es: 'ES' };
/** Локаль для часу й чисел. */
export const LOCALES: Record<Lang, string> = { uk: 'uk-UA', en: 'en-US', zh: 'zh-CN', es: 'es-ES' };

const uk = {
  lang: 'Мова',
  'badge.demo': 'демо',
  'badge.live': 'наживо',
  'badge.demoTitle': 'Симуляція (?demo=1)',
  'power.label': "💪 Сила Pip: 🐟 {fish} · 🦈 {sharks} · 🐋 {whales}.",
  'power.drift': "Ще {n} 🐟 — і він довше втримає акулу.",
  'power.shark': "Ще {n} 🐟 — і він упіймає акулу.",
  'power.whale': "Ще {n} 🦈 — і він упіймає кита.",
  'power.max': "Тепер йому під силу й кит!",
  'wx.label': 'INJ {pct} за добу',
  'wx.title': 'Погода залежить від зміни ціни INJ за 24 години: ріст — ясно, падіння — хмари, сніг чи дощ, обвал — шторм; різкий рух ціни — сильний вітер 💨',
  'badge.demoFail': 'Injective API недоступний ({why}), показуємо симуляцію',
  'badge.liveTitle': 'Справжні транзакції Injective',
  'banner.whale': 'Кит у воді!',
  'banner.pod': 'Зграя китів: {n}!',
  'pod.note': 'великі гроші рухаються разом',
  'banner.mega': 'Мегалодон пропливає в глибині!',
  'legend.aria': 'Колір риби — тип транзакції',
  'legend.gold': 'золота рибка',
  'src.other': 'Інші',
  'type.spot': 'Спот',
  'type.deriv': 'Ф\'ючерси',
  'type.transfer': 'Переказ',
  'type.stake': 'Стейкінг',
  'type.defi': 'DeFi',
  'type.bridge': 'Міст',
  'type.other': 'Інше',
  'log.aria': 'Журнал уловів',
  'log.toggle': 'Улов',
  'log.empty': 'Pip закинув вудку й чекає, хто клюне…',
  'log.rules': 'Золота рибка — гарна сума (777, 5555, 1234, 10000…) або гарний хеш (777777, abcdef…)',
  'log.escaped': 'втекла',
  'log.window': 'Улов за останні 24 години',
  demo: 'демо',
  'catch.title': 'Pip спіймав золоту рибку!',
  'catch.escape': 'Акула стягнула Pip у воду!',
  close: 'Закрити',
  'catch.whySum': 'Гарна сума: {why}',
  'catch.whyHash': 'Гарний хеш: {why}',
  'catch.from': '{src} · від {from}',
  'catch.tx': 'Транзакція {hash}',
  'catch.demoTx': 'демо-транзакція',
  'catch.share': 'Поділитися в X',
  block: 'Блок {n}',
  'what.spot': 'угода спот',
  'what.deriv': 'угода деривативу',
  'what.trade': 'угода',
  'share.gold': 'Pip спіймав золоту рибку в Injarium 🐟✨ {b}',
  'share.escape': 'Акула на {sum} стягнула Pip у воду в Injarium 🦈💦',
  'share.sum': 'сума {x}',
  'share.hash': 'хеш …{x}…',
  'share.demo': '(демо)',
  'why.sumSame': 'усі цифри суми однакові',
  'why.sumRound': 'кругла сума',
  'why.sumRun': '{n} однакові цифри поспіль',
  'why.sumStraight': 'цифри йдуть сходинкою',
  'why.sumMirror': 'дзеркальна сума',
  'why.sumPattern': 'візерунок, що повторюється',
  'why.hashRun': '{n} однакових символів поспіль',
  'why.hashStart': 'хеш починається з {n} однакових символів',
  'why.hashEnd': 'хеш закінчується {n} однаковими символами',
  'why.hashStraight': 'символи йдуть сходинкою',
  'kind.plankton': 'Планктон',
  'kind.fry': 'Мальок',
  'kind.fish': 'Рибка',
  'kind.ray': 'Скат',
  'kind.shark': 'Акула',
  'kind.whale': 'Кит',
  'kind.calf': 'Китеня (з адреси кита)',
  'kind.angler': "Риба-вудильник",
  'banner.risky': "⚠️ Ризикований дозвіл",
  'risky.what': "доступ до всіх токенів",
  'risky.from': "{from} дав адресі {to} право переказувати всі свої токени",
  'risky.note': "Так працюють фішингові «дрейнери», хоча так роблять і торгові боти. Не обов'язково злам — просто ризик.",
  'kind.golden': 'Золота рибка',
  'tip.open': 'Відкрити в Explorer ↗',
  'tip.demo': 'Демо-транзакція: посилання немає',
  'tip.hint': 'Наведіть на рибку, щоб побачити транзакцію',
  'link.sprout': 'Перейти на Sprout Fun ↗',
  'link.pip': 'Сайт Pip ↗',
};

type Dict = Record<keyof typeof uk, string>;

const en: Dict = {
  lang: 'Language',
  'badge.demo': 'demo',
  'badge.live': 'live',
  'badge.demoTitle': 'Simulation (?demo=1)',
  'power.label': "💪 Pip's strength: 🐟 {fish} · 🦈 {sharks} · 🐋 {whales}.",
  'power.drift': "{n} more 🐟 and he holds a shark longer.",
  'power.shark': "{n} more 🐟 and he catches a shark.",
  'power.whale': "{n} more 🦈 and he catches a whale.",
  'power.max': "Now he can even land a whale!",
  'wx.label': 'INJ {pct} · 24h',
  'wx.title': 'The weather follows the 24-hour INJ price change: up means clear skies, down brings clouds, snow or rain, a crash brings a storm; a sharp price move brings strong wind 💨',
  'badge.demoFail': 'Injective API unavailable ({why}), showing a simulation',
  'badge.liveTitle': 'Real Injective transactions',
  'banner.whale': 'A whale in the water!',
  'banner.pod': 'A pod of {n} whales!',
  'pod.note': 'big money moving together',
  'banner.mega': 'A megalodon is passing in the deep!',
  'legend.aria': 'Fish color shows the transaction type',
  'legend.gold': 'golden fish',
  'src.other': 'Others',
  'type.spot': 'Spot',
  'type.deriv': 'Futures',
  'type.transfer': 'Transfer',
  'type.stake': 'Staking',
  'type.defi': 'DeFi',
  'type.bridge': 'Bridge',
  'type.other': 'Other',
  'log.aria': 'Catch log',
  'log.toggle': 'Catch',
  'log.empty': 'Pip has cast the line and is waiting for a bite…',
  'log.rules': 'Golden fish: a pretty amount (777, 5555, 1234, 10000…) or a pretty hash (777777, abcdef…)',
  'log.escaped': 'escaped',
  'log.window': 'Catch for the last 24 hours',
  demo: 'demo',
  'catch.title': 'Pip caught a golden fish!',
  'catch.escape': 'A shark pulled Pip into the water!',
  close: 'Close',
  'catch.whySum': 'Pretty amount: {why}',
  'catch.whyHash': 'Pretty hash: {why}',
  'catch.from': '{src} · from {from}',
  'catch.tx': 'Transaction {hash}',
  'catch.demoTx': 'demo transaction',
  'catch.share': 'Share on X',
  block: 'Block {n}',
  'what.spot': 'spot trade',
  'what.deriv': 'derivatives trade',
  'what.trade': 'trade',
  'share.gold': 'Pip caught a golden fish in Injarium 🐟✨ {b}',
  'share.escape': 'A {sum} shark pulled Pip into the water in Injarium 🦈💦',
  'share.sum': 'amount {x}',
  'share.hash': 'hash …{x}…',
  'share.demo': '(demo)',
  'why.sumSame': 'all digits are the same',
  'why.sumRound': 'a round amount',
  'why.sumRun': '{n} identical digits in a row',
  'why.sumStraight': 'digits form a staircase',
  'why.sumMirror': 'a mirrored amount',
  'why.sumPattern': 'a repeating pattern',
  'why.hashRun': '{n} identical characters in a row',
  'why.hashStart': 'the hash starts with {n} identical characters',
  'why.hashEnd': 'the hash ends with {n} identical characters',
  'why.hashStraight': 'characters form a staircase',
  'kind.plankton': 'Plankton',
  'kind.fry': 'Fry',
  'kind.fish': 'Fish',
  'kind.ray': 'Ray',
  'kind.shark': 'Shark',
  'kind.whale': 'Whale',
  'kind.calf': 'Whale calf (from the whale’s address)',
  'kind.angler': "Anglerfish",
  'banner.risky': "⚠️ Risky permission",
  'risky.what': "access to all tokens",
  'risky.from': "{from} let {to} move all of its tokens",
  'risky.note': "Phishing drainers work this way, though trading bots do it too. Not necessarily a hack, just a risk.",
  'kind.golden': 'Golden fish',
  'tip.open': 'Open in Explorer ↗',
  'tip.demo': 'Demo transaction: no link',
  'tip.hint': 'Hover a fish to see its transaction',
  'link.sprout': 'Open Sprout Fun ↗',
  'link.pip': "Visit Pip's site ↗",
};

const zh: Dict = {
  lang: '语言',
  'badge.demo': '演示',
  'badge.live': '实时',
  'badge.demoTitle': '模拟（?demo=1）',
  'power.label': "💪 Pip 的力量：🐟 {fish} · 🦈 {sharks} · 🐋 {whales}。",
  'power.drift': "再钓 {n} 条 🐟，就能和鲨鱼坚持更久。",
  'power.shark': "再钓 {n} 条 🐟，就能钓到鲨鱼。",
  'power.whale': "再钓 {n} 条 🦈，就能钓到鲸鱼。",
  'power.max': "现在连鲸鱼都能钓上来了！",
  'wx.label': 'INJ 24小时 {pct}',
  'wx.title': '天气取决于 INJ 24 小时价格变化：上涨晴朗，下跌多云、下雪或下雨，暴跌则有风暴；价格剧烈波动时刮大风 💨',
  'badge.demoFail': 'Injective API 不可用（{why}），正在显示模拟',
  'badge.liveTitle': '真实的 Injective 交易',
  'banner.whale': '鲸鱼出现了！',
  'banner.pod': '{n} 头鲸鱼结群了！',
  'pod.note': '大资金一起流动',
  'banner.mega': '巨齿鲨正从深处游过！',
  'legend.aria': '鱼的颜色代表交易类型',
  'legend.gold': '金鱼',
  'src.other': '其他',
  'type.spot': '现货',
  'type.deriv': '合约',
  'type.transfer': '转账',
  'type.stake': '质押',
  'type.defi': 'DeFi',
  'type.bridge': '跨链桥',
  'type.other': '其他',
  'log.aria': '渔获记录',
  'log.toggle': '渔获',
  'log.empty': 'Pip 已经抛竿，正在等鱼上钩……',
  'log.rules': '金鱼：漂亮的金额（777、5555、1234、10000…）或漂亮的哈希（777777、abcdef…）',
  'log.escaped': '逃走了',
  'log.window': '最近 24 小时的渔获',
  demo: '演示',
  'catch.title': 'Pip 钓到了一条金鱼！',
  'catch.escape': '鲨鱼把 Pip 拖进了水里！',
  close: '关闭',
  'catch.whySum': '漂亮金额：{why}',
  'catch.whyHash': '漂亮哈希：{why}',
  'catch.from': '{src} · 来自 {from}',
  'catch.tx': '交易 {hash}',
  'catch.demoTx': '演示交易',
  'catch.share': '分享到 X',
  block: '区块 {n}',
  'what.spot': '现货成交',
  'what.deriv': '衍生品成交',
  'what.trade': '成交',
  'share.gold': 'Pip 在 Injarium 钓到了一条金鱼 🐟✨ {b}',
  'share.escape': '一条 {sum} 的鲨鱼在 Injarium 把 Pip 拖进了水里 🦈💦',
  'share.sum': '金额 {x}',
  'share.hash': '哈希 …{x}…',
  'share.demo': '（演示）',
  'why.sumSame': '所有数字都相同',
  'why.sumRound': '整数金额',
  'why.sumRun': '连续 {n} 个相同数字',
  'why.sumStraight': '数字依次递增或递减',
  'why.sumMirror': '回文金额',
  'why.sumPattern': '重复的图案',
  'why.hashRun': '连续 {n} 个相同字符',
  'why.hashStart': '哈希以 {n} 个相同字符开头',
  'why.hashEnd': '哈希以 {n} 个相同字符结尾',
  'why.hashStraight': '字符依次递增或递减',
  'kind.plankton': '浮游生物',
  'kind.fry': '鱼苗',
  'kind.fish': '小鱼',
  'kind.ray': '鳐鱼',
  'kind.shark': '鲨鱼',
  'kind.whale': '鲸鱼',
  'kind.calf': '小鲸鱼（来自鲸鱼的地址）',
  'kind.angler': "鮟鱇鱼",
  'banner.risky': "⚠️ 高风险授权",
  'risky.what': "可动用全部代币",
  'risky.from': "{from} 允许 {to} 转走其全部代币",
  'risky.note': "钓鱼盗币程序就是这样运作的，但交易机器人也会这样做。不一定是被盗，只是有风险。",
  'kind.golden': '金鱼',
  'tip.open': '在浏览器中查看 ↗',
  'tip.demo': '演示交易：没有链接',
  'tip.hint': '把鼠标移到鱼上查看交易',
  'link.sprout': '前往 Sprout Fun ↗',
  'link.pip': 'Pip 官网 ↗',
};

const es: Dict = {
  lang: 'Idioma',
  'badge.demo': 'demo',
  'badge.live': 'en vivo',
  'badge.demoTitle': 'Simulación (?demo=1)',
  'power.label': "💪 Fuerza de Pip: 🐟 {fish} · 🦈 {sharks} · 🐋 {whales}.",
  'power.drift': "{n} 🐟 más y aguantará más a un tiburón.",
  'power.shark': "{n} 🐟 más y atrapará un tiburón.",
  'power.whale': "{n} 🦈 más y atrapará una ballena.",
  'power.max': "¡Ya puede atrapar hasta una ballena!",
  'wx.label': 'INJ {pct} · 24 h',
  'wx.title': 'El clima sigue el cambio de precio de INJ en 24 horas: si sube, despejado; si baja, nubes, nieve o lluvia; si se desploma, tormenta; un movimiento brusco del precio trae viento fuerte 💨',
  'badge.demoFail': 'La API de Injective no está disponible ({why}), mostramos una simulación',
  'badge.liveTitle': 'Transacciones reales de Injective',
  'banner.whale': '¡Una ballena en el agua!',
  'banner.pod': '¡Una manada de {n} ballenas!',
  'pod.note': 'mucho dinero moviéndose a la vez',
  'banner.mega': '¡Un megalodón pasa por las profundidades!',
  'legend.aria': 'El color del pez indica el tipo de transacción',
  'legend.gold': 'pez dorado',
  'src.other': 'Otros',
  'type.spot': 'Spot',
  'type.deriv': 'Futuros',
  'type.transfer': 'Transferencia',
  'type.stake': 'Staking',
  'type.defi': 'DeFi',
  'type.bridge': 'Puente',
  'type.other': 'Otro',
  'log.aria': 'Registro de capturas',
  'log.toggle': 'Capturas',
  'log.empty': 'Pip lanzó la caña y espera a que algo pique…',
  'log.rules': 'Pez dorado: un monto bonito (777, 5555, 1234, 10000…) o un hash bonito (777777, abcdef…)',
  'log.escaped': 'escapó',
  'log.window': 'Capturas de las últimas 24 horas',
  demo: 'demo',
  'catch.title': '¡Pip atrapó un pez dorado!',
  'catch.escape': '¡Un tiburón arrastró a Pip al agua!',
  close: 'Cerrar',
  'catch.whySum': 'Monto bonito: {why}',
  'catch.whyHash': 'Hash bonito: {why}',
  'catch.from': '{src} · de {from}',
  'catch.tx': 'Transacción {hash}',
  'catch.demoTx': 'transacción demo',
  'catch.share': 'Compartir en X',
  block: 'Bloque {n}',
  'what.spot': 'operación spot',
  'what.deriv': 'operación de derivados',
  'what.trade': 'operación',
  'share.gold': 'Pip atrapó un pez dorado en Injarium 🐟✨ {b}',
  'share.escape': 'Un tiburón de {sum} arrastró a Pip al agua en Injarium 🦈💦',
  'share.sum': 'monto {x}',
  'share.hash': 'hash …{x}…',
  'share.demo': '(demo)',
  'why.sumSame': 'todos los dígitos son iguales',
  'why.sumRound': 'un monto redondo',
  'why.sumRun': '{n} dígitos iguales seguidos',
  'why.sumStraight': 'los dígitos forman una escalera',
  'why.sumMirror': 'un monto capicúa',
  'why.sumPattern': 'un patrón que se repite',
  'why.hashRun': '{n} caracteres iguales seguidos',
  'why.hashStart': 'el hash empieza con {n} caracteres iguales',
  'why.hashEnd': 'el hash termina con {n} caracteres iguales',
  'why.hashStraight': 'los caracteres forman una escalera',
  'kind.plankton': 'Plancton',
  'kind.fry': 'Alevín',
  'kind.fish': 'Pez',
  'kind.ray': 'Raya',
  'kind.shark': 'Tiburón',
  'kind.whale': 'Ballena',
  'kind.calf': 'Ballenato (de la dirección de la ballena)',
  'kind.angler': "Rape abisal",
  'banner.risky': "⚠️ Permiso arriesgado",
  'risky.what': "acceso a todos los tokens",
  'risky.from': "{from} permitió a {to} mover todos sus tokens",
  'risky.note': "Así funcionan los drenadores de phishing, aunque los bots de trading también lo hacen. No es necesariamente un hackeo, solo un riesgo.",
  'kind.golden': 'Pez dorado',
  'tip.open': 'Abrir en Explorer ↗',
  'tip.demo': 'Transacción demo: sin enlace',
  'tip.hint': 'Pasa el cursor sobre un pez para ver su transacción',
  'link.sprout': 'Abrir Sprout Fun ↗',
  'link.pip': 'Sitio de Pip ↗',
};

const DICTS: Record<Lang, Dict> = { uk, en, zh, es };
export type Key = keyof Dict;

function detect(): Lang {
  const isLang = (v: unknown): v is Lang => LANGS.includes(v as Lang);
  const q = new URLSearchParams(location.search).get('lang');
  if (isLang(q)) return q;
  try {
    const saved = localStorage.getItem('injarium.lang');
    if (isLang(saved)) return saved;
  } catch {
    /* приватний режим */
  }
  // Англійська — основна мова; інші вмикаються перемикачем або ?lang=.
  return 'en';
}

export let lang: Lang = detect();
const listeners: (() => void)[] = [];

/** Переклад за ключем; {name} у тексті замінюються значеннями з vars. */
export function t(key: Key, vars?: Record<string, string | number>): string {
  let s = DICTS[lang][key] ?? en[key];
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

export function setLang(l: Lang): void {
  if (l === lang) return;
  lang = l;
  try {
    localStorage.setItem('injarium.lang', l);
  } catch {
    /* приватний режим */
  }
  applyStatic();
  for (const f of listeners) f();
}

export function onLangChange(f: () => void): void {
  listeners.push(f);
}

/** Тексти з index.html (атрибут data-i18n / data-i18n-aria). */
export function applyStatic(): void {
  document.documentElement.lang = lang;
  for (const e of document.querySelectorAll<HTMLElement>('[data-i18n]')) e.textContent = t(e.dataset.i18n as Key);
  for (const e of document.querySelectorAll<HTMLElement>('[data-i18n-aria]')) e.setAttribute('aria-label', t(e.dataset.i18nAria as Key));
}

/** Перемикач мови в HUD. */
export function initLangSwitch(): void {
  const sel = document.getElementById('lang') as HTMLSelectElement | null;
  if (!sel) return;
  for (const l of LANGS) {
    const o = document.createElement('option');
    o.value = l;
    o.textContent = LANG_NAMES[l];
    sel.append(o);
  }
  const label = document.getElementById('lang-label');
  const showLabel = () => {
    if (label) label.textContent = LANG_NAMES[lang];
  };
  sel.value = lang;
  showLabel();
  sel.addEventListener('change', () => setLang(sel.value as Lang));
  onLangChange(() => {
    sel.value = lang;
    showLabel();
    sel.setAttribute('aria-label', t('lang'));
  });
  sel.setAttribute('aria-label', t('lang'));
  applyStatic();
}
