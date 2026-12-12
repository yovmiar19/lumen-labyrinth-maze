# 🦊 Lumen Labyrinth — Sunset Garden Maze

[![make.fun](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounties/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/yovmiar19/lumen-labyrinth-maze/rank.svg)](https://make.fun/bounties/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/yovmiar19/lumen-labyrinth-maze/reward.svg)](https://make.fun/bounties/best-maze-game-20261212-1200)

Guide **Pip the lantern fox** through 8 seeded sunset hedge mazes in 3D.
Grab the spinning gold, steal the key, dodge the patrol owls — and reach the
glowing **EXIT portal** under its green sky-beacon before par time.

![Cover](screenshots/01-cover.jpg)

## The maze essentials, on screen

- **A maze you can see** — bright low-poly 3D hedges with flowers, trees,
  lanterns, drifting clouds and a low sunset sun; drag to orbit, scroll to zoom.
- **A way out, marked** — the EXIT portal glows green, shoots a thick beacon
  into the sky, carries a floating EXIT sign, the HUD counts down the metres,
  and an always-on green **EXIT edge-pointer** clamps to the screen edge in
  the exit's direction, so the way out is marked even off-screen.
- **A map that fills as you go** — the minimap starts dark and lights up
  around Pip, drawing your orange trail (breadcrumb dots in the 3D world
  too), ✕-marking dead ends you blunder into, and replaying your best
  clear as a dashed cyan **ghost** to race. Legend: YOU / EXIT / KEY /
  GUARD / YOUR PATH / BEST / DEAD END.
- **A run timed and counted** — big timer with a par-progress bar, steps,
  coins, keys, hearts and live score across the top of the screen.
  Consecutive coins build a 🔥 **streak** (+10 bonus per link, 4s window)
  with floating +points popups; an owl catch breaks the flame.

## Content

- **8 levels**, 11×11 up to 31×31, seeded procedural mazes with braided loops:
  Dawn Hedge → Marigold Rows → Sunset Spiral → Lantern Court → Firefly Hollow
  → Amber Thicket → Twilight Maze → Ember Crown.
- **3 difficulties** (Sprout / Garden / Wildfire): hearts, owl speed, par time
  and score multiplier all change.
- **Keys & locked gates** on the solution path; the key always hides off-path.
- **4 power-ups**: 🧭 Sun Compass (arrow to EXIT), 🥾 Ember Boots (speed),
  🗺 Firefly Map (reveal all), ❄ Frost Bell (freeze the owls).
- **Patrol owls** pathfind the corridors; a catch costs a heart and adds
  seconds to your clock.
- **3 stars per level** (finish / beat par / 60% of coins), level select with
  saved stars, pause, restart, win/lose screens, confetti at the portal.
- **Ghost racing** — your fastest clear per level is saved (localStorage)
  and drawn as cyan dots in-world + a dashed trail on the minimap; Pip
  wears a pulsing hero ring so the fox is never lost behind a hedge, and
  SHIFT-dashing kicks the camera FOV wider.
- **All sound synthesised** with WebAudio — footsteps, coin chimes, key
  jingle, owl hoots, win arpeggio. No audio or image files; every visual is
  built from Three.js primitives and canvas sprites.

## Controls

| Input | Action |
| --- | --- |
| WASD / arrow keys | Move Pip (camera-relative) |
| Mouse drag | Orbit camera |
| Scroll wheel | Zoom |
| SHIFT | Dash |
| P / Esc | Pause · R restart · M mute |

## Run it

Static files, no build step, no network requests:

```sh
cd game && python3 -m http.server 8080   # then open http://localhost:8080
```

Hand-in program (copies `game/` + `screenshots/` to `/output`, writes
`dossier.json`): `MAKEFUN_OUTPUT_DIR=out node main.ts` (Node 22).

Screenshots are real renders of the game posed mid-run via
`?demo=1&level=3&reveal=0.6` — the same code path as normal play.

## Layout

```
game/index.html        HUD, minimap, menu / pause / win / lose panels
game/css/style.css     bright sunset UI, readable at 768px
game/js/levels.js      8 levels, 3 difficulties, star + score rules
game/js/maze-generator.js  seeded backtracker, braid, BFS, item placement
game/js/renderer3d.js  Three.js scene: hedges, portal+beacon, fox, owls
game/js/player.js      movement + wall collision + step counting
game/js/guards.js      owl patrol brains (BFS)
game/js/minimap.js     fog-of-war map that fills as you go
game/js/powerups.js    compass / boots / map / freeze
game/js/hud.js         chips, toasts, compass, level grid
game/js/audio.js       WebAudio synth SFX
game/js/main.js        state machine, input, demo posing
game/vendor/three.min.js  vendored Three.js (MIT)
main.ts                hand-in program (kit starter, retitled)
vendor/makefun-game.ts kit library, unchanged
```

MIT licensed — see `LICENSE`.
