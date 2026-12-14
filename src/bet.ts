// Ставка на кита: маленька плашка в кутку. Глядач вгадує, чи пропливе кит за наступні кілька хвилин.
// Без грошей і без гаманців: рахунок вгадувань зберігається лише в цьому браузері.
import { CONFIG, KINDS } from './config';
import { onLangChange, t } from './i18n';
import { formatUsd } from './ui';

type Choice = 'yes' | 'no';
interface Score {
  won: number;
  total: number;
}

const KEY = 'injarium.bets';

function loadScore(): Score {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '') as Score;
    if (Number.isFinite(s.won) && Number.isFinite(s.total)) return s;
  } catch {
    /* немає або зіпсоване */
  }
  return { won: 0, total: 0 };
}

export interface Bet {
  /** Кит з'явився (викликати з ocean.events.onWhale). */
  whale(): void;
  /** Перемалювати (змінився режим: наживо чи демо). */
  refresh(): void;
}

/** isDemo — чи зараз демо (у демо кит — від $1M вигаданих, наживо — від реального порогу). */
export function initBet(isDemo: () => boolean): Bet {
  const box = document.getElementById('bet')!;
  const B = CONFIG.BET;
  let score = loadScore();
  let choice: Choice | null = null;
  let deadline = 0;
  let result: 'won' | 'lost' | null = null;
  let resultTimer = 0;
  let tickTimer = 0;

  const whaleUsd = (): number => {
    const min = KINDS.find((k) => k.kind === 'whale')!.minUsd;
    return isDemo() ? min : min * CONFIG.LIVE.usdScale;
  };

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };

  function render(): void {
    box.textContent = '';
    box.setAttribute('aria-label', t('bet.aria'));
    const icon = el('span', 'icon', '🐋');
    icon.setAttribute('aria-hidden', 'true');
    box.append(icon);
    if (result) {
      box.className = `bet ${result}`;
      box.append(el('span', 'text', t(result === 'won' ? 'bet.won' : 'bet.lost')));
    } else if (choice) {
      box.className = 'bet wait';
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      const time = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
      box.append(el('span', 'text', t('bet.wait', { choice: t(choice === 'yes' ? 'bet.yes' : 'bet.no'), time })));
    } else {
      box.className = 'bet';
      box.append(el('span', 'text', t('bet.q', { sum: formatUsd(whaleUsd()).replace(/\.0+(?=[kM])/, ''), min: B.minutes })));
      for (const c of ['yes', 'no'] as Choice[]) {
        const b = el('button', 'pick', t(c === 'yes' ? 'bet.yes' : 'bet.no'));
        b.type = 'button';
        b.addEventListener('click', () => place(c));
        box.append(b);
      }
    }
    if (score.total) {
      const sc = el('span', 'score', `${score.won}/${score.total}`);
      sc.title = t('bet.scoreTitle');
      box.append(sc);
    }
  }

  function place(c: Choice): void {
    choice = c;
    deadline = Date.now() + B.minutes * 60_000;
    window.clearInterval(tickTimer);
    tickTimer = window.setInterval(() => {
      if (Date.now() >= deadline) finish(false);
      else render();
    }, 1000);
    render();
  }

  /** whaleCame — кит з'явився до кінця часу. */
  function finish(whaleCame: boolean): void {
    if (!choice) return;
    const won = (choice === 'yes') === whaleCame;
    score = { won: score.won + (won ? 1 : 0), total: score.total + 1 };
    try {
      localStorage.setItem(KEY, JSON.stringify(score));
    } catch {
      /* приватний режим */
    }
    choice = null;
    window.clearInterval(tickTimer);
    result = won ? 'won' : 'lost';
    render();
    window.clearTimeout(resultTimer);
    resultTimer = window.setTimeout(() => {
      result = null;
      render();
    }, B.resultSec * 1000);
  }

  onLangChange(render);
  render();
  box.hidden = false;
  return {
    whale() {
      if (choice) finish(true);
    },
    refresh: render,
  };
}
