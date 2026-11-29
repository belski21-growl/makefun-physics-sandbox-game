# SIEGEWORKS

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/belski21-growl/makefun-physics-sandbox-game/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/belski21-growl/makefun-physics-sandbox-game/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

**Competition:** [best-physics-sandbox-game-20261129-0300 — Make the best physics sandbox game](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

A 2D physics siege sandbox: build a siege machine from a parts hotbar, drive it with the keyboard, and destroy the tower. Score is parts vs par plus time plus damage.

## How to play

- **Build** — pick parts from the hotbar (8 parts, each with a price) and snap them onto the machine frame.
- **Drive** — keyboard controls move the machine toward the tower.
- **Destroy** — smash the tower. The breach meter tracks destruction progress per level (4 levels).
- **Score** — fewer parts, faster time, more damage.

## Run it

Static files, no network, no build step. Serve the `game/` folder over HTTP and open it in a desktop browser:

```sh
python3 -m http.server --directory game
```

`main.ts` is the submission packer, not the game: it copies `game/` plus the four screenshots into `MAKEFUN_OUTPUT_DIR` and writes `dossier.json` (`mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`).

Physics is Matter.js, vendored locally under `vendor/` (`matter.min.js`). No CDN.

## Screenshots

Four real captures live in `screenshots/`: mid-collapse cover, parts in motion, build toolbar, and breach result.
