# best-flight-game-01-run-20261219

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/alenoathera/best-flight-game-01-run-20261219/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/alenoathera/best-flight-game-01-run-20261219/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**Sunward Courier** is a golden-hour archipelago flight game built with a custom Canvas 2D pseudo-3D polygon renderer, procedural WebAudio cockpit sound, and lit aviation tape instruments. Pilot a single-propeller bush courier across a seeded chain of islands to thread canyon and sea rings, execute precision harbour parcel drops, and stick a crosswind tarmac landing.

## Missions

1. **Ring Courier Run** — Thread the sequence of golden aerial rings across the archipelago while managing fuel and airspeed.
2. **Harbour Drop** — Line up over the harbour town drop zone and release the courier parcel (`X` or click) for an accuracy bonus.
3. **Runway Landing** — Touch down safely on the coastal airstrip with controlled sink rate, alignment, and speed to complete the sortie.

## Controls

| Action | Keys |
| :--- | :--- |
| Pitch Up / Down | `W` / `S` or `↑` / `↓` |
| Bank / Turn | `A` / `D` or `←` / `→` |
| Rudder Trim | `Q` / `E` |
| Throttle Up / Down | `Shift` / `Ctrl` or `R` / `F` or Mouse Wheel |
| Airbrake / Flaps | `Space` or `B` |
| Drop Parcel | `X` or Left Click |
| Toggle Camera (Chase / Cockpit) | `C` |
| Pause / Mute | `P` / `M` |
| Start / Restart | `Enter` or `R` |

## Run Locally

```bash
node serve.ts
# Open http://localhost:8080
```

## Build Dossier Output

```bash
MAKEFUN_OUTPUT_DIR=out node main.ts
```
