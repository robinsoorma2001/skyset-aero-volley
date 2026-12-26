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
- `Z` receives, `X` sets, and `C` spikes along your active camera look ray. Jump before `C` for a spike arc.
- `F` dives, `Q` performs an AERO flip in the air, and `Space` near a side rail wall-runs or wall-kicks away from the glass.
- `F` performs a forward physics dive, with diving save reach near the ball.
- `Q` performs an aerial AERO flip. Hold a wall rail and press `Space` for a wall kick. Failed trick landings use the core ragdoll.
- `V` launches the nearby teammate into a readable aerial spike followed by a live ragdoll tumble.
- `R` resets a fresh run. In the practice arena, `T` applies a real Rapier jointed ragdoll impulse test and `P` exits practice.

The menu also includes a local-duel toggle. The solo CPU return has a generous timing window so the opening rally stays playable.

## Prototype systems

- Close over-the-shoulder third-person camera that keeps the player, ball, and net in the same composition.
- Sleek glossy AEROSET-style stickmen (~2.06 units tall, ~60% of net height) with a compact floating spherical head, slender inverted-teardrop torso, tight liquid-glass outer shell, four thin continuous noodle limbs with visible neck/shoulder/hip air gaps, dynamic secondary spring inertia, and distinct receive forearm-platform, overhead set, spike whip, jump, and run poses.
- Cobalt glass gym, fluorescent ceiling strips, sky and green horizon beyond the glass, hanging plants, reflective court lines, digital wall board, translucent floor rings, and a restrained early-2000s chrome/cyan interface.
- Real Rapier 3D 11-body spherical-jointed ragdoll (`createImpulseJoint`) colliding against floor, glass walls, and net at 90Hz substeps, transitioning smoothly from settled world poses back to standing control via a recovery blend. Dives, wall-kick wipeouts, trick failures, teammate launches, and mistimed CPU reads all enter this shared physical state.
- Side-rail wall runs, wall kicks, floating trick hoops, and failed-trick wipeouts that hand back into the jointed ragdoll.
- Cooperative teammate auto-sets incoming balls when the player is out of position, while CPU returns use readable reach odds and mistimed low-ball ragdolls so rallies have a real skill gap.
- Cyan wall rails and floating trick hoops create an AERO parkour line through the glass hall.
- Deterministic camera/look-ray ball aiming (zero randomness on player touches) with a screen-center crosshair, floor aim reticle, and closed-form ballistic trajectory solving for receive, set, and spike. Ball state machine with receive, set, spike, dive save, teammate launch, CPU return, bounce, point reset, and first-to-five set flow.
- Four-second safe opening serve. If that serve is missed, the ball is respawned without awarding a point. A run cannot end until the player has had a live rally and the score reaches five.
- Render loop is `requestAnimationFrame` with a capped pixel ratio for 60–120 FPS when the browser and hardware allow it.

## Known limitation

This is a focused browser MVP. The Rapier ragdoll uses unconstrained spherical joints (ball-and-socket without per-axis twist/cone limits or full muscle PD torque controllers during normal locomotion, where lightweight spring-damper inertia is used instead), and the local-duel mode is intentionally lightweight. The court, camera, actions, look-ray aiming, and state machine are built to validate the reference clip feel and immediate playability.
