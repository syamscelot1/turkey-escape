# 🦃 TURKEY RUN — Night of Fire

[![Bounty](https://make.fun/badge/turkey-run-game-01.svg)](https://make.fun/bounty/turkey-run-game-01)
[![Rank](https://make.fun/badge/turkey-run-game-01/syamscelot1/turkey-escape/rank.svg)](https://make.fun/bounty/turkey-run-game-01)
[![Reward](https://make.fun/badge/turkey-run-game-01/syamscelot1/turkey-escape/reward.svg)](https://make.fun/bounty/turkey-run-game-01)

You are **Giblet**, the turkey. Tonight you are the main course — and the barn is
**on fire**. Run **1500 m** through the storm, the burning barn and the kitchen at
night, and reach the forest gate **before dawn breaks at 06:00** — dodge the fire
walls, leap the low ember strips, dodge the carving knives and the falling burning
debris, leap the ovens, grab the corn — and do **NOT** get caught by **Farmer Hodge**,
who chases with his lantern, searches, and sprints after you.

## How to play

| Control | Action |
|---|---|
| A / D or ← / → | Dodge left / right |
| SPACE (or click) | Jump |
| SHIFT | Dash |
| Mouse | Steers (pointer position = target lane) |
| P / Esc | Pause |
| R | Restart |

- 🌽 Corn **+10**, 🌽 golden corn **+50** and shoves the farmer back, 🪶 feather = shield (one free hit).
- Tripping on hay, fences, pumpkins or crates lets the farmer gain on you. Knives, ovens and fire walls cost a life — you have 3 hearts.
- If Farmer Hodge's gap reaches 0, you are **CAUGHT**. If dawn breaks at 06:00 before you reach the gate, you are **DINNER**. Reach the forest gate at 1500 m and you are **ESCAPED**.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

No build step, no network: the game is static files under `game/` (Three.js r160
vendored at `game/vendor/three.module.min.js`), and all sound is synthesised
with WebAudio. Screenshots are staged deterministically with
`?shot=start|play|kitchen|end&seed=N`.

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

An entry for the make.fun bounty
[Make the best turkey escape game](https://make.fun/bounty/turkey-run-game-01).
