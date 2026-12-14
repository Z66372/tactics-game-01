# Emberfall Tactics

[![make.fun bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Z66372/tactics-game-01/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Z66372/tactics-game-01/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

A complete, original turn-based tactics game that runs offline in a desktop
browser from static files. Built for the make.fun bounty "Make the best
turn-based tactics game".

Five heroes — Knight, Lancer, Archer, Mage, Cleric — fight across three maps
(Ember Ford, Ashen Grove, Warden's Keep). Units act in speed order on a
visible turn bar. Forest, hills, forts, rivers and walls change every plan:
cover cuts hit chance, hills extend bow range, forts heal. Hover any foe for
a damage forecast (damage, hit %, crit, counterattack) before you commit.
Class abilities combine: guard auras, charge damage, long volleys, splash
novas and healing, all against an AI that scores kills, cover, counters and
positioning with the same forecast math. Synthesized sound, keyboard + mouse,
pause/help, and campaign progress saved in localStorage.

## Play

Serve the folder and open the game, e.g. `node serve.ts` then
http://localhost:8080 (or any static server pointed at `game/`).

Controls: mouse or WASD/arrows + Enter, E wait, Q ability, Esc undo/back,
H help, P pause, M mute.

## Layout

- `main.ts` — hands the entry in: copies `game/` + `screenshots/` to
  `/output` and writes `dossier.json` via `vendor/makefun-game.ts`.
- `game/src/config.js` — classes, terrain, tuning. `maps.js` — campaign.
- `game/src/state.js` — battle state and turn order.
  `pathfinding.js` — movement ranges and attack tiles.
- `game/src/combat.js` — forecasts, strikes, counters, abilities.
  `ai.js` — enemy planning. `render.js` — all drawing.
- `game/src/main.js` — flow, animation, input. `audio.js` — synth SFX.
  `shots.js` — staged screenshot states of the real game.

MIT licensed; see `LICENSE`.
