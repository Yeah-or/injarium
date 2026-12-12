# Injarium

Живий ончейн-океан мережі Injective: кожна транзакція стає рибою, а Pip у човні ловить золоті рибки.
Сайт: https://yeah-or.github.io/injarium/ (демо-режим: `?demo=1`, лічильник fps: `?fps=1`).

## Запуск локально

```bash
npm install
npm run dev
```

Відкрийте http://localhost:5173/injarium/?demo=1

## Налаштування

Усі числа, ліміти, швидкості й кольори лежать у `src/config.ts`.

## Свій арт

Покладіть PNG у `public/assets/`; якщо файлу немає, малюється заглушка. Риби мають дивитися праворуч.

| Файл | Що це |
|---|---|
| `pip.png` | Pip (без човна) |
| `boat.png` | човен |
| `plankton.png` | планктон |
| `fry.png` | мальки |
| `fish-1.png` | рибки |
| `turtle.png` | черепахи/скати |
| `shark.png` | акули |
| `whale.png` | кити |
