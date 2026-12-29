# SKYSET // AERO VOLLEY

A fast, stylized browser volleyball game inspired by the camera language, mannequin silhouettes, jump arcs, and glossy Frutiger Aero presentation of the supplied AEROSET reference clips.

The build is an original implementation using Three.js, procedural geometry, and Rapier physics. It does not include AEROSET code or proprietary assets.

## Live demo

[Play SKYSET online](https://skyset-aero-volley-mvp-20261226.dewypistachio4096.chatgpt.site)

[Public GitHub repository](https://github.com/robinsoorma2001/skyset-aero-volley)

## Gameplay snapshots

The screenshots below are captured from the hosted build during the live tutorial and match-flow audit.

### Playable tutorial

The first drill shows the live court, the ball in the player’s palm, the exact movement action, and the `0 / 3` progress gate.

![Playable tutorial drill](docs/screenshots/tutorial-drill-1.png)

### Match flow

Exiting the tutorial restores the regular match deck with the opponent roster and opening volleyball visible.

![Match start](docs/screenshots/match-start.png)

## Gameplay loops

These short loops show the live ball flight, court spacing, and rally composition in motion.

### Rally flow

![SKYSET rally flow](docs/gifs/rally-flow.gif)

### Match flow

![SKYSET match flow](docs/gifs/match-flow.gif)

## What is playable

- Solo matches against a readable CPU with real misses, blocks, setter dumps, and ragdoll recoveries
- Local Duel for two players on one keyboard
- Five courts with distinct flight, gravity, wind, and style characteristics
- A scoreless playable tutorial with live ball feeds and three-success action gates
- Practice mode for movement, wall runs, tricks, ragdoll testing, and camera iteration
- Teammate assists that follow a readable receive, set, finish rhythm
- Look-directed serves, receives, sets, spikes, curves, and topspin
- Wall runs, wall kicks, dives, trick charges, slow motion, hitstop, and flashy point finishes

## Controls

| Input | Action |
| --- | --- |
| `W A S D` | Move on the court |
| Mouse drag or click | Look and aim |
| `Space` | Jump or wall kick |
| `Shift` | Dash |
| `Enter` | Serve or start the opening arc |
| `Z` | Receive or parry |
| `X` | Set |
| `C` | Spike while airborne |
| `F` | Dive save |
| `Q` | Aero Flip and trick charge |
| `V` | Teammate boost |
| `R` | Restart the current run |
| `P` | Pause a match or exit Practice and Tutorial modes |
| `T` | Apply a ragdoll test impulse in Practice |
| `Arrow keys` | Local Duel Player 2 movement |
| `J`, `K`, `L` | Local Duel Player 2 receive, set, and spike |

Player actions use the current camera aim. Move under the ball first, then choose the contact that matches its height.

## Playable tutorial

Choose **PLAYABLE TUTORIAL** from the start deck. The tutorial runs on the real court and uses the same movement, camera, ball, and contact systems as a match.

The deck teaches seven drills

1. Move with `WASD`, jump with `Space`, and dash with `Shift`
2. Serve three times with `Enter`
3. Receive three live feeds with `Z`
4. Set three live feeds with `X`
5. Jump and spike three feeds with `C`
6. Save three low balls with `F`
7. Perform three airborne Aero Flips with `Q`

Each drill shows the exact input, the current section, and a live `0 / 3 CORRECT` counter. A missed action keeps the player in the current drill. The ball remains visible in the player’s palm during the opening movement lesson.

## Courts

| Court | Character |
| --- | --- |
| Sun Deck | Balanced flight and open-sky baseline |
| Bliss Meadow | Slow loft, waterlight, and a net updraft |
| Tideglass Cove | Sea breeze and high bounce |
| Aurora Hex | Midnight glass, crosswind, and wall-kick routes |
| Solar Matrix | Tight angles and a stronger style bonus |

## Run locally

The game uses browser ES modules, so serve the folder over HTTP.

```bash
python3 -m http.server 4173
```

Open [http://localhost:4173](http://localhost:4173) in a modern desktop browser.

A local static server is required because the page imports Three.js and Rapier as modules.

## Project layout

| Path | Purpose |
| --- | --- |
| `index.html` | Start deck, HUD, tutorial panel, and styling |
| `three_game.js` | Main game runtime |
| `assets/mannequin.glb` | Mannequin source asset |
| `dist/` | Static hosting bundle |
| `.openai/hosting.json` | Static deployment configuration |

## Technical highlights

- Three.js rendering with a close third-person camera
- Rapier 3D jointed ragdoll with recovery blending
- Deterministic look-ray aiming and ballistic flight solving
- Physical teammate launches and CPU contests
- Glass architecture, reflections, bubbles, plants, fluorescent strips, court rings, and early-2000s chrome UI
- RequestAnimationFrame loop with a capped pixel ratio for 60–120 FPS when hardware permits

## Deployment

The hosted demo uses the static files in `dist/`.

```bash
git add .
git commit -m "Describe the change"
git push origin main
```

The public GitHub mirror is available at [github.com/robinsoorma2001/skyset-aero-volley](https://github.com/robinsoorma2001/skyset-aero-volley).

## Current scope

This is a focused browser MVP. The ragdoll uses spherical joints with spring-damper locomotion and recovery blending. Local Duel is intentionally lightweight. The core court, camera, movement, ball state machine, tutorial, CPU, teammate, and ragdoll systems are playable end to end.
