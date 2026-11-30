# Cinder Atoll — A Cartographer's Survival

[![make.fun competition](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![make.fun rank](https://make.fun/badge/best-survival-game-20261130-2200/ghulamchaidar/best-survival-game-20261130-0200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![make.fun reward](https://make.fun/badge/best-survival-game-20261130-2200/ghulamchaidar/best-survival-game-20261130-0200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

Wren, a cartographer, washes ashore on **Cinder Atoll** with nothing but a map case and a lamp. By day, gather wood, stone, fibre and berries from the island. By night, gloomhounds hunt in the dark — firelight holds them back. Build campfires, walls and traps, cook your berries by the fire, craft a spear, and see how many dawns you can survive.

An original game for make.fun's **Make the best survival game** bounty: all art is drawn procedurally on canvas and all sound is synthesized live with WebAudio — no copied assets, no network requests, no libraries.

## Play

```sh
node serve.ts
# open http://localhost:8080
```

Or open `game/index.html` from any static server. Desktop Chrome, keyboard + mouse.

| Input | Does |
| --- | --- |
| WASD / arrow keys | Move Wren |
| Click | Chop a tree, mine a rock, pick a bush, strike a hound |
| `1` Campfire (3 wood + 2 stone) | Light that repels gloomhounds; cook berries beside it |
| `2` Wood wall (4 wood) | Blocks hounds — they chew through it |
| `3` Spike trap (2 wood + 1 fibre) | Wounds the first hound that steps on it |
| `4` Torch (1 wood + 1 fibre) | A small circle of light |
| `5` Spear (2 wood + 1 stone) | Triple strike damage |
| `F` | Eat a berry (or a cooked meal) |
| `E` | Cook all berries by a campfire |
| `M` | Mute |

Hunger drains over time; at zero, health ticks down. Each dawn raises the score — days survived, things built, hounds beaten, harvests gathered.

## Layout

- `game/` — the playable game as static files: `index.html`, `style.css`, `src/` (one file per job: `config`, `random`, `world`, `player`, `creatures`, `crafting`, `audio`, `input`, `render`, `shots`, `main`)
- `game/shots.json` — the four staged scenes (`?shot=day|night|build|hunt`)
- `screenshots/` — four real renders of the game
- `main.ts` — the entry program: copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with `buildDossier` from `vendor/makefun-game.ts`
- `serve.ts` — a tiny static server for local play-testing (`node serve.ts`)
- `vendor/makefun-game.ts` — make.fun's dossier library, copied from the kit unchanged

## License

MIT — see [LICENSE](LICENSE).
