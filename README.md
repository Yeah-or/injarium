# Injarium

**English** · [Українська](README.uk.md)

A live on-chain ocean of the Injective network. Every transaction becomes a fish, and Pip, a little green sprout in a
clay pot, fishes for "golden fish": transactions with a pretty amount or a pretty hash.

**Site:** https://yeah-or.github.io/injarium/ · demo: https://yeah-or.github.io/injarium/?demo=1

- Real Injective mainnet transactions in real time, with no backend and no wallets.
- Hover a fish (tap it on a phone) to see the type, amount, platform, sender and a link to
  [Injective Explorer](https://explorer.injective.network/). Clicking a fish opens its transaction.
- Creatures don't pop up out of nowhere: each new fish swims in from the left or right edge, stays for a while (a shark
  for 2–3 minutes, a whale up to 4) and then swims off past the edge. Plankton specks still fade in and out.
- Click the water to drop food: nearby fish swim over and eat it. A quick swipe through the water scares the fish away.
- Hover the sprout on the island for a link to [Sprout Fun](https://sprout.fun/); Pip can link to its own site too
  (`LINKS` in the config).
- Languages: English (default), Українська, 中文, Español (switcher at the top left, or `?lang=en|uk|zh|es`).

## How it works

| Fish | Demo | Live |
|---|---|---|
| plankton | under $100 | under $1 |
| fry | from $100 | from $1 |
| fish | from $1k | from $10 |
| rays | from $10k | from $100 |
| sharks | from $100k | from $1k |
| whales | from $1M | from $10k |
| megalodon (huge, in the far background) | from $100k | from $100k |

The network is quiet right now (only a few trades of $100+ per hour), so live thresholds are 100× lower
(`CONFIG.LIVE.usdScale = 0.01`) and fish live 4× longer (`CONFIG.LIVE.lifeScale`). **The amount in the tooltip, banner
and log is always the real one**: only the fish is bigger. Set both values to 1 to use the thresholds from `KINDS`.

Fish color is the transaction type: pink is a spot trade, violet is a futures (derivatives) trade, light blue is a
transfer, green is staking, orange is DeFi and other smart contracts, white is a bridge (IBC or Ethereum), grey is
everything else. Golden fish stay gold.

## Golden fish: check it yourself

A golden fish is a transaction whose beauty you can see with your own eyes. The catch banner highlights exactly the part
that made it golden, and its button opens that transaction in Explorer. Rules live in `src/beauty.ts`, thresholds in
`CONFIG.BEAUTY`.

**Pretty amount**: the whole-dollar part of the amount, from $100:

- all digits the same: 777, 5555;
- 4+ identical digits in a row: 15555;
- a round amount: 1000, 50000;
- a staircase of 4+ digits: 1234, 98765;
- a mirrored amount of 5+ digits: 12321;
- a repeating pattern: 4545, 7878.

**Pretty hash**: the transaction hash (64 hex characters, without `0x`):

- 5+ identical characters in a row: `…77777…`;
- 4+ identical characters at the very start or end: `0000…`, `…ffff`;
- a staircase of 6+ characters: `012345`, `abcdef`, `fedcba`.

**How many.** For a random hash the chance is ≈ 0.15% (5 in a row ≈ 0.09%, 4 at an edge ≈ 0.05%). Live, about
0.4 transactions and trades arrive per second (~36k per day, December 2026), which gives **about 50 golden fish per
day**. Pretty amounts of $100+ are rare right now. There are at least 15 s between two golden fish (`BEAUTY.minGapSec`).

**How to verify:** open the link from the banner or the log. The hash in Explorer matches the highlighted one. The dollar
amount is the token amount × the price on Injective spot markets at that moment (stablecoins count as $1).

**Exchange trades** have no hash of their own: the exchange matches them at the end of the block. So the site finds the
transaction the trader used to place the order in the same block (by subaccount, via the Explorer API), links to it and
checks the beauty of that hash. If the transaction isn't found, the link goes to the block and the trade can only become
golden by its amount.

## Live data

The browser talks directly to the public Injective Indexer API (mainnet, gRPC-web) through `@injectivelabs/sdk-ts`.
Server addresses come from the official `@injectivelabs/networks`.

- **Streams:** all transactions (`IndexerGrpcExplorerStreamV2.streamTransactions`) and spot and derivatives trades
  (`streamTrades`, taker side only, so a trade isn't counted twice).
- **What becomes a fish:** transfers (`MsgSend`, `MsgMultiSend`), IBC and Peggy transfers, contract calls with funds
  (swaps), EVM transactions and exchange trades. Oracles, unfilled orders and votes don't.
- **Prices:** `/api/chronos/v1/spot/market_summary_all`, refreshed every minute. A token without a price becomes plankton.
- **Type:** taken from the transaction's messages (send, delegate, IBC transfer, contract call, EVM call); trades
  come from the spot and derivatives trade streams.
- **Platform** (shown in the tooltip): Choice is CosmWasm contracts labelled "Choice …" plus Choice EVM contracts; Sprout Fun is the launchpad
  EVM contracts (addresses verified on-chain); Helix is trades with the fee recipient address that helixapp.com sets
  (it is a shared exchange address, so this is an approximation).
- **Fallback demo:** if the API is down or the stream goes silent, the site switches to the demo with a yellow "demo"
  badge. Live, a green "live" badge is shown. In the demo, amounts are made up and there are no links.

## Weather and holidays

The weather follows the 24-hour INJ price change (`change` from the Indexer's
`/api/chronos/v1/spot/market_summary_all?resolution=24h`, the INJ/stablecoin market with the largest volume,
refreshed every minute):

| INJ over 24h | Weather |
|---|---|
| +5% or more | clear sky |
| 0…+5% | light clouds |
| 0…−5% | cloudy |
| −5…−10% | snow (in winter) or rain, higher waves |
| −10% or less | storm with lightning |

The chip next to the title shows the current change. In the demo the weather cycles through every state;
`?weather=-12` pins a value for testing.

Snow and rain fall from the very top of the sky. When the price moves sharply (1–3% within ~15 minutes, or more than
8% over 24 hours) a strong wind rises: snow flies sideways, clouds race, waves grow, white wind streaks rush over the
water and the chip shows 💨. In the demo a gust comes every 45 s; `?wind=0..1` pins it.

From December 1 to January 15 the ocean is festive: the sky is covered with slowly drifting snow clouds and calm
snow falls from under them, a thick layer of snow and a snowman on the island,
the sprout dressed as a Christmas tree (lights wound round the stem, baubles hanging from the leaf edges, snow lying on
the leaves, a star on top), Pip in a Santa hat, an ice floe drifting by now and then
and fairy lights on the seaweed. `?holiday=0` or `?holiday=1` switches it by hand.

## Fishing, catch log, megalodon

- Pip casts the line at different depths. Any nearby fish can bite (except plankton), and a golden fish swims
  to the hook first.
- **Pip gets stronger** with every catch (shown in the catch log). At first a shark simply pulls him into the water after
  5–10 s. After 2 small fish he holds on longer: the shark drags Pip and his pot across the water, he falls out further
  away, spends 2 s coming to in the water (dizzy eyes), and then small fish press tightly around him and carry him
  back to the pot. After 4 small fish he lands the shark.
- **Whale life** (`CONFIG.WHALES`):
  - *Pod:* when 2+ whales ($1M+ each) are in the water at once, they swim in a wedge behind the oldest one, with a
    banner "A pod of N whales!": big money moving together.
  - *Calf:* a smaller transaction from the address of a whale that is still in the water becomes a calf that swims
    at its mother's side and leaves with her.
  - *Feeding:* a whale sucks a plankton cloud into its mouth in a swirl and swallows it whole.
  - *Spout:* about once a minute or two a whale rises to the surface and blows a spout; its pod and calf answer.
- **Whales** can be caught only after 3 sharks. Before that a hooked whale rises under the pot and its blowhole spout
  tosses Pip, pot and all, above the sky; 1–2 s later he comes crashing back down (`FISHING.power`).
- **Catch log** (top right) covers the last 24 hours and is kept in the browser between visits (`GOLDEN.logWindowHours`).
- **Megalodon:** a transaction of $100k+ (no lowered thresholds). An ancient scarred monster almost as wide as the screen
  (torn fins, open wounds, rows of teeth, old hooks in its lip) glides through the far background, behind the haze: it crosses in 18 s and comes back. At most once every 90 s (`CONFIG.MEGALODON`).
- **Anglerfish (risky permission):** when someone gives another address an unlimited right to send all of their
  tokens (an authz `GenericAuthorization` for `MsgSend`), an anglerfish with a glowing lure swims through the far
  background. Its light lures small fish: they swim from the front into the deep, toward the red glow, and it eats
  them. Now and then it rises to the front for Pip's bait; Pip reels it out, gets terrified at the sight of the
  teeth and shoves it back into the water. Phishing drainers use exactly this, but so do trading bots, so it means "risky", not "hacked".
  Hover it to see who granted access to whom (`CONFIG.ANGLER`).
- **Far plane:** when the ocean is nearly full, new creatures swim by further back, smaller and hazier (`CONFIG.FAR`).
- Fry swim in schools of 3 to 14, depending on how many fish there are (`BEHAVIOR.school`).

## Run locally

Requires Node.js 20.19+ or 22.12+.

```bash
npm install
npm run dev
```

Open http://localhost:5173/injarium/ (live) or http://localhost:5173/injarium/?demo=1 (demo).
Build with `npm run build` (output in `dist/`).

**Deploy:** every push to `main` runs GitHub Actions (`.github/workflows/deploy.yml`), which builds the site and
publishes it to GitHub Pages within a few minutes.

## Your own art

Put PNG files into `public/assets/` and push: the sprite replaces the drawn placeholder. The site only loads files that
are in the folder at build time (no 404 errors); with `npm run dev` a new file is picked up right away.

| File | What it is |
|---|---|
| `pip.png` | Pip (without the pot) |
| `pot.png` | the pot |
| `plankton.png` | plankton |
| `fry.png` | fry |
| `fish-1.png` | fish |
| `ray.png` | rays |
| `shark.png` | sharks |
| `whale.png` | whales |
| `golden.png` | golden fish |

- Fish face right on a transparent background. Any size works: the sprite is scaled to the placeholder's width, keeping
  its proportions. A width of 2× the `size` in `KINDS` looks good (for example, 240 px for a shark).
- **Variants:** `fish-1.png`, `fish-2.png`, `fish-3.png`… Each fish randomly gets one of them (works for any file
  name ending in a number).
- Sprites aren't recolored to the type color: the color only shows on placeholders.

## Settings

All numbers, limits, speeds and colors are in [`src/config.ts`](src/config.ts). Texts in every language are in
[`src/i18n.ts`](src/i18n.ts).

| What | Where in `src/config.ts` |
|---|---|
| Fish thresholds, sizes, speeds | `KINDS` |
| Live mode: threshold scale, lifetime, platforms | `LIVE` |
| Beauty rules and golden fish rate | `BEAUTY` |
| Fishing, banner, log | `FISHING`, `GOLDEN` |
| Behavior: schools, predators, limits | `BEHAVIOR`, `LIMITS` |
| Megalodon | `MEGALODON` |
| Fish colors by transaction type, platform names, scene colors | `TYPES`, `SOURCES`, `colors` |
| Food, scaring, sprout and Pip links | `INTERACT`, `LINKS` |
| Weather thresholds and holiday dates | `WEATHER` |
| Smoothness (automatic quality) | `QUALITY` |

**URL parameters:** `?demo=1` demo · `?lang=uk` language · `?fps=1` fps counter · `?q=0…4` fixed quality ·
`?stress=1` 4× more transactions · `?gold=5` a golden fish every ~5 s in the demo · `?mega=1` megalodon right away.

## Smoothness and phones

The site watches its own frame times: if frames are slow, it first lowers canvas sharpness, then the number of
creatures, and restores quality once things speed up. On a laptop a frame takes 3–6 ms even under `?stress=1`
(~580 creatures), well within 60 fps. The canvas uses the real height of the phone window and rebuilds on rotation.

## Structure

```
src/
  main.ts        main loop, banners, data source
  live.ts        live Injective stream (transactions, trades, prices, platforms)
  tradeTx.ts     finds the order transaction for an exchange trade
  demo.ts        demo stream
  beauty.ts      beauty rules (golden fish)
  ecosystem.ts   the ocean: schools, predators, limits
  fish.ts        fish and placeholders
  fishing.ts     Pip and fishing
  megalodon.ts   megalodon
  angler.ts      anglerfish (risky permissions)
  scene.ts       sky, island, water, pot, Pip
  tooltip.ts     the tooltip over a fish
  interact.ts    food, scaring, sprout and Pip links
  weather.ts     weather from the INJ 24h price change, holiday season
  ui.ts          catch banner, log, legend
  i18n.ts        translations
  sprites.ts     PNG sprites from public/assets/
  config.ts      all settings
```

No wallets, keys or rewards: the site only reads public data.
