# 🦃 TURKEY RUN — The Great Thanksgiving Escape

[![Bounty](https://make.fun/badge/turkey-run-game-01.svg)](https://make.fun/bounty/turkey-run-game-01)
[![Rank](https://make.fun/badge/turkey-run-game-01/syamscelot1/turkey-escape/rank.svg)](https://make.fun/bounty/turkey-run-game-01)
[![Reward](https://make.fun/badge/turkey-run-game-01/syamscelot1/turkey-escape/reward.svg)](https://make.fun/bounty/turkey-run-game-01)

You are **Giblet**, the turkey. Tonight you are the main course. Run **1500 m** from
the farmyard, through the barn at dusk and into the kitchen at night — dodge the
carving knives, leap the ovens, grab the corn — and do **NOT** get caught by
**Farmer Hodge**, who chases, searches, and sprints after you.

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
- Tripping on hay, fences, pumpkins or crates lets the farmer gain on you. Knives and ovens cost a life — you have 3 hearts.
- If Farmer Hodge's gap reaches 0, you are **CAUGHT**. Reach the forest gate at 1500 m and you are **ESCAPED**.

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
