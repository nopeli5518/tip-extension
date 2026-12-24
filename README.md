# Chaturbate Tip Bot

A WXT-powered browser extension for Chaturbate tipping automation. The bot runs
on broadcaster pages, watches chat commands, and exposes a modern React +
Tailwind floating control panel.

> This automates real token tips and token purchases. Test carefully and make
> sure this use is permitted by the site's terms before using it.

## Stack

- **WXT** — extension framework and build/zip tooling.
- **React** — floating control panel UI.
- **Tailwind CSS** — isolated styling inside a shadow-root content-script UI.
- **Main-world content script** — the bot logic runs in the page context so it
  can use Chaturbate's same-origin tipping and purchase UI.

## Source Layout

- `wxt.config.ts` — WXT config, manifest metadata, React module, Tailwind Vite plugin.
- `src/entrypoints/background.ts` — toolbar click handler; toggles the panel.
- `src/entrypoints/chaturbate-page.content.js` — main-world bot logic and command handling.
- `src/entrypoints/chaturbate-ui.content.jsx` — React/Tailwind shadow-root UI entrypoint.
- `src/components/TipBotPanel.jsx` — panel component and UI-to-bot message bridge.
- `src/entrypoints/tipbot.css` — Tailwind import and panel CSS boundary.

## Install Dependencies

```sh
npm install
```

## Development

```sh
# Chrome/Chromium target
npm run dev

# Firefox target
npm run dev:firefox
```

WXT opens a browser with the extension installed. Visit a Chaturbate broadcaster
page; the panel appears automatically and the toolbar button toggles it.

## Build

```sh
npm run build
npm run build:firefox
npm run zip
npm run zip:firefox
```

Build output is written under `.output/`.

## Control Panel

The floating panel lets you change settings without chat commands:

- **Number tips** — bare numbers from the broadcaster tip that amount when enabled.
- **Max tip / Limit / Rate per min** — safety controls; `-1` means unlimited.
- **Random** — enables `tip random` and `repeat random` ranges.
- **Guess game** — three guesses against your private target number.
- **Regex** — tips based on regex matches in broadcaster messages.
- **Buying** — gated controls for one-click token package purchases.
- **Spending** — pulls and caches token spending totals from Chaturbate token stats.

Settings persist in page `localStorage` and are owned by the main-world bot
entrypoint. The React panel sends settings over `window.postMessage`; the bot
sends live status back the same way.

## Guess Game

When **Guess game** is enabled, bare broadcaster numbers are guesses instead of
normal number-tip commands:

- Guess 1 and 2 — the bot replies with rotating hint variants, e.g. `⬆️`,
  `up`, `bigger`, `larger`, `lower`, `⬇️`, `down`, or `smaller`.
- Exact match — the bot tips twice the guessed amount immediately, then resets
  for another three guesses.
- Guess 3 — the bot tips the guessed amount when the guess is below or equal to
  your target number, then resets for another three guesses.
- Guess-game tips intentionally bypass **Max tip**, cumulative **Limit**, and
  **Rate per min**, and are not counted against those limits.

## Chat Commands

Broadcaster-only:

- `<number>` — tip that many tokens, unless Guess game is enabled.
- `tip random` — tip a random amount from the configured range.
- `token balance` — report available tokens after cumulative limit.
- `tip balance` — tip the full available balance; bypasses max-tip, rate-limited.
- `repeat <amount> <times> [delaySeconds]` — repeat a fixed tip.
- `repeat random <times> [delaySeconds]` — repeat fresh random draws.
- `ladder <n> [delaySeconds]` — tip `1, 2, 3, … n`.
- `stop repeat` — stop active repeat/ladder tipping.
- `buy <amount>` — buy an allowed token package when buying is enabled.
- `packages` — list currently buyable packages.

Anyone:

- `max tip <n>` — set per-tip cap; `-1` means unlimited.
- `limit <n>` — set cumulative cap; `-1` means unlimited.
- `rate <n>` — set tokens-per-minute cap; `-1` means unlimited.
- `update limits` — open the legacy in-page settings prompt.

## 1.2.9 PM preview branch

This branch ports the previously distributed 1.2.9 compiled preview back into
the WXT/React sources. The original command descriptions above document the
upstream version; they do not all apply to this preview. The active listener
handles incoming broadcaster PMs only: standalone positive integers, `tip random`
and the first enabled matching regex rule. Public chat, repeat, ladder, and
buying commands are **not active** in this preview. The legacy functions remain
in the source for review but are not started.

The guess game works over PM. While it is on, a number PM is a guess rather
than a number tip, even when Number tips is off. Guesses 1 and 2 get a hint
reply in the PM. An exact guess tips double. A third guess at or below the
target tips the guessed amount. Either way a new game starts. Unlike the
upstream version, guess-game tips stay within Max tip, Limit and Rate per
minute, count towards the Tipped total, and ask for confirmation when it is on.
The guess count resets on reload.

Settings are stored in Chrome extension storage and validated before use.
Confirmation resets to on at each reload; limits default to zero and the
migration treats legacy unlimited values conservatively. The cumulative and
rolling-minute spending counters are still per page/session; they are not
global or a durable spending ledger. Do not treat them as hard account-wide
limits. The page/extension message bridge is not an authentication boundary.

Run `npm test` for offline storage tests and `npm run build` to compile.
PM tipping has been used on the live site. No token purchases were made.

## Disclaimer

By using TipBot you accept the following:

- **Use at your own risk.** TipBot is provided as is, with no guarantees. You
  are responsible for every tip it sends from your account. Tokens that have
  been tipped can't be got back.
- **The limits and the confirmation pop-up are safety aids, not guarantees.**
  A bug, a change to the website or something unexpected could make them fail,
  and TipBot could then tip more than you set. If that happens, the loss is
  yours. There is no refund or compensation from TipBot or its developers. Only
  use TipBot with an amount of tokens you can afford to lose, and keep an eye
  on your balance.
- TipBot is an independent tool. It is **not affiliated with or endorsed by
  Chaturbate**. Check that the site's rules allow you to use it.
- **Install only one copy of TipBot.** If two copies are on in Chrome at the
  same time, both react to the same message, and every tip is sent twice.
