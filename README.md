# PEBBLEWAKE — Loch Cairn Pavilion Curling

[![make.fun Competition](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![Rank](https://make.fun/badge/best-curling-game-20261228-2125/clytjpgemini/pebblewake-curling-mf/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![Reward](https://make.fun/badge/best-curling-game-20261228-2125/clytjpgemini/pebblewake-curling-mf/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)

An original, offline-playable desktop browser curling game crafted for the [make.fun "Make the best curling game" bounty](https://make.fun/bounty/best-curling-game-20261228-2125).

## Signature Mechanic: Persistent Pebble Wakes (Ice Memory)

Real curling ice is pebbled with frozen droplets; sweeping melts a glistening micro-film of water beneath the broom. In **PEBBLEWAKE**, every broom stroke writes polish and scraped frost into a real 2D ice-condition grid (`game/src/ice.js`), painting luminous liquid-glass sapphire wakes across the pebbled sheet. Those wakes **persist across the entire end** (re-pebbled cleanly between ends): sweeping straightens and extends the current shot right now **and** lowers friction and curl for every stone—yours or your opponent's—that glides through that lane afterward.

## Features

- **Full-Bleed Overhead Highland Pavilion (`1280x720`)**: Oiled cedar sideboards, brass yardage plaques, wrought-iron amber lanterns, racked wooden brooms, rubber delivery hack, velvet waiting trays, cushioned catch tray, vintage Loch Cairn compass-thistle crest frozen under center ice, and a Heritage Club hanging scoreboard displaying live scores, `END`, Golden `HAMMER` badge, stone pips, and end-by-end ledger tiles.
- **Deterministic 120 Hz Curling Physics (`game/src/physics.js`)**: Speed-dependent pebble drag, late-breaking asymmetric curl modulated by live sweeping and persistent Pebble Wakes, elastic granite-on-granite collisions (`e = 0.88`) with spin transfer, shockwaves, and frost shards.
- **Official Rules (`game/src/rules.js`)**: 5-rock Free Guard Zone protection & guard restoration, hog-line removal, back-line removal, Biters, exact edge-to-button scoring, authentic Hammer handoff (blank ends retain Hammer), and a pivoting **Golden Brass Biter Caliper** on end finishes.
- **Smart AI Skip & Modes (`game/src/ai.js`, `game/src/match.js`)**: 6-End Classic vs AI Skip (`Club` / `Skip` / `Master`), 4-End Quick, 2-Player Hotseat, and Practice Ice.
- **Procedural Offline Web Audio (`game/src/audio.js`)**: Granite pebble rumble, rhythmic broom hiss, impulse-scaled granite clacks, brass end-bell chime, and wooden UI taps—zero external files or network requests.

## Controls

| Action | Input |
| --- | --- |
| Aim | Move cursor on ice or `↑` / `↓` (`W` / `S`) |
| Handle Turn | `Q` Out-Turn (`↺`) · `E` In-Turn (`↻`) |
| Weight | Drag weight meter, mouse wheel, `←` / `→`, or `1`–`7` presets |
| Deliver | Click ice, click **DELIVER**, or press `Space` / `Enter` |
| Sweep | Hold `Space`, tap `A`/`D`, or scrub cursor beside stone |
| Utility | `H` Help · `M` Mute/Unmute · `R` New Match |

## Screenshots

- `screenshots/1-cover.jpg` — Mid-End 4 (`3–3`, Crimson Hammer): active come-around draw curving down a glossy melted Pebble Wake with animated dual sweepers.
- `screenshots/2-aim-tactics.jpg` — Tactical Aiming & Ice Memory (`End 3`, `2–2`, Amber Hammer): dual curl preview arc crossing a persistent wake (`WAKE BOOST · +11.2ft`) with FGZ active.
- `screenshots/3-takeout-clash.jpg` — Double Take-Out collision (`End 5`, `4–3`, Amber Hammer): granite impact shockwave, frost shards, and deflected Amber stones.
- `screenshots/4-end-measure.jpg` — Final Hammer Finish (`End 6`, Crimson `+2`, `6–4`): Golden Brass Biter Caliper (`29.2 cm` vs `62.3 cm`) and left-side Final Summary card.

## Architecture

```
game/
  index.html          # Full-bleed scoreboard + canvas + control deck layout
  styles.css          # Heritage oak/brass pavilion styling (system fonts only)
  src/
    config.js         # Sheet geometry, calibrated shot weight zones, palettes
    ice.js            # Procedural pebbled ice + persistent 2D Pebble Wake grid
    sweep.js          # Dual overhead sweepers, broom heat, frost spray
    physics.js        # 120 Hz drag, late-breaking curl, elastic collisions
    rules.js          # FGZ 5-rock rule, hog/back lines, Hammer & scoring
    ai.js             # Tactical AI Skip (guards, draws, freezes, take-outs)
    audio.js          # Procedural offline Web Audio synthesizer
    renderer.js       # Overhead Canvas 2D renderer & Brass Biter Caliper
    scoreboard.js     # Heritage Club hanging scoreboard controller
    hud.js            # Bottom control deck, End card, Title/Help overlays
    input.js          # Mouse & keyboard aiming, weight, turn & sweeping
    match.js          # Match state machine & deterministic ?shot= presets
    main.js           # Bootstrap & fixed-timestep animation loop
main.ts               # Deterministic dossier packager (makefun-game.ts)
serve.ts              # Local static HTTP dev server (Node 22 stdlib)
vendor/makefun-game.ts# Unchanged competition dossier library
```

## Run Locally

```bash
node serve.ts
# Open http://localhost:8080
```

Package dossier deterministically:

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see [LICENSE](LICENSE).
