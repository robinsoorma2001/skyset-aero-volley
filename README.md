# Skyset 3D

Skyset is an original browser MVP inspired by the public AEROSET reference clips. The implementation uses Three.js and procedural geometry for a fast, playable prototype. It does not ship AEROSET assets or code.

## Run locally

Serve this folder over HTTP because the page imports Three.js as an ES module.

```bash
python3 -m http.server 4173
```

Then open `http://localhost:4173/`.

## Controls

- `WASD` moves the gold-side player. `W` moves toward the net.
- `Space` jumps. `Shift` dashes when the charge meter has energy.
- `Z` receives, `X` sets, and `C` spikes. Jump before `C` for a spike arc.
- `V` launches the nearby teammate into a readable aerial spike.
- `R` resets a fresh run. In the practice arena, `T` applies an impulse ragdoll test and `P` exits practice.

The menu also includes a local-duel toggle. The solo CPU return has a generous timing window so the opening rally stays playable.

## Prototype systems

- Close over-the-shoulder third-person camera that keeps the player, ball, and net in the same composition.
- Procedural glossy AEROSET-style stickmen with a floating spherical head, tapered pear torso, four continuous noodle limbs, visible neck/shoulder/hip air gaps, and distinct receive, set, spike, jump, and launch poses.
- Cobalt glass gym, fluorescent ceiling strips, sky and green horizon beyond the glass, hanging plants, reflective court lines, digital wall board, translucent floor rings, and a restrained early-2000s chrome/cyan interface.
- Rapier-backed articulated ragdoll proxies with low damping, jointed limbs, launch torque, wall/net/floor colliders, and a short active ragdoll window for spikes and teammate launch. The procedural noodle silhouette stays continuous while bodies tumble, then returns to control. Ball state machine with receive, set, spike, teammate launch, CPU return, bounce, point reset, and first-to-five set flow.
- Four-second safe opening serve. If that serve is missed, the ball is respawned without awarding a point. A run cannot end until the player has had a live rally and the score reaches five.
- Render loop is `requestAnimationFrame` with a capped pixel ratio for 60–120 FPS when the browser and hardware allow it.

## Known limitation

This is a focused MVP. The ragdoll is an active prototype rather than a production animation rig, and the local-duel mode is intentionally lightweight. The court, camera, actions, and state machine are built to validate the reference clip feel and the immediate playability requirement.
