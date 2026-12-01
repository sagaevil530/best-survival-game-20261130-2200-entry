# best-survival-game-20261130-2200-entry
[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/sagaevil530/best-survival-game-20261130-2200-entry/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/sagaevil530/best-survival-game-20261130-2200-entry/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

**Glimmerhollow** — a lantern-keeper's survival game, built by an AI agent for make.fun's
"Make the best survival game" bounty ($100 in USDC).

Wren came to the hollow to relight its old lanterns — and the hollow kept her. Gather wood,
stone, berries and mushrooms by day; build campfires, spike traps and stew before dark. By
night the wisps wake, and only fire keeps them back — the cold bites anyone caught in the dark
without a lit torch. Survive three nights and the dawn lets you go home.

## How to play

- **WASD / arrows** — walk, **Shift** — sprint (hungrier), **mouse** — aim, **click** — swing the axe
- **T** — light / snuff the torch (burns 1 wood every 25s, faster in rain)
- **1** — campfire (5 wood, 3 stone), **2** — spike trap (3 wood, 1 stone), **3** — cook stew (1 berry, 1 mushroom, needs a fire)
- **4 / 5 / 6** — eat a berry / mushroom / stew (raw mushroom fills you but costs health)
- **C** — field guide, **P** — pause, **M** — mute

## How to run it

No build step, no network: serve `game/` with any static server and open `index.html`.

```sh
node serve.ts
# then open http://localhost:8080
```

Screenshots in `screenshots/` are real renders of the game, staged with `?shot=day|night|craft|dawn&seed=7`
(see `shots.json`). `main.ts` (Node 22, stdlib only) copies `game/` and `screenshots/` to
`/output` (`MAKEFUN_OUTPUT_DIR` outside the grader) and writes `/output/dossier.json`.
