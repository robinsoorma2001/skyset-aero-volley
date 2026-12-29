import * as THREE from 'three';
import RAPIER from 'https://cdn.jsdelivr.net/npm/@dimforge/rapier3d-compat@0.21.0/dist/rapier.mjs';
import { RoomEnvironment } from 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/environments/RoomEnvironment.js';
await RAPIER.init();

const canvas = document.getElementById('game');
const frame = document.getElementById('game-frame');
const ui = {
  player: document.getElementById('player-score'), enemy: document.getElementById('enemy-score'), rally: document.getElementById('rally'), rallyScore: document.getElementById('rally-score'), rallyYou: document.getElementById('rally-you'), rallyCpu: document.getElementById('rally-cpu'), rallyPractice: document.getElementById('rally-practice'), message: document.getElementById('message'),
  energy: document.getElementById('energy-bar'), energyLabel: document.getElementById('energy-label'), styleBar: document.getElementById('style-bar'), styleLabel: document.getElementById('style-label'), start: document.getElementById('start-overlay'), end: document.getElementById('end-overlay'), endTitle: document.getElementById('end-title'), endRank: document.getElementById('end-rank'), endCopy: document.getElementById('end-copy'),
  callout: document.getElementById('action-callout'), word: document.getElementById('action-word'), sub: document.getElementById('action-sub'), pauseBadge: document.getElementById('pause-badge'), mapDetail: document.getElementById('map-detail'),
  practicePanel: document.getElementById('practice-panel'), practiceTitle: document.getElementById('practice-title'), practiceCrosshair: document.getElementById('practice-crosshair'), practiceSpeed: document.getElementById('practice-speed'), practiceAccel: document.getElementById('practice-accel'), practiceBrake: document.getElementById('practice-brake'), practiceReadout: document.getElementById('practice-readout'), practiceHint: document.getElementById('practice-hint'), practiceExit: document.getElementById('practice-exit'), tutorialPlayHud: document.getElementById('tutorial-play-hud'), tutorialPlayStep: document.getElementById('tutorial-play-step'), tutorialPlayObjective: document.getElementById('tutorial-play-objective'), tutorialPlayAction: document.getElementById('tutorial-play-action'), tutorialPlayCopy: document.getElementById('tutorial-play-copy'), tutorialPlayProgress: document.getElementById('tutorial-play-progress'), tutorialPlayStatus: document.getElementById('tutorial-play-status'),
  tutorial: document.getElementById('tutorial-overlay'), tutorialKicker: document.getElementById('tutorial-kicker'), tutorialTitle: document.getElementById('tutorial-title'), tutorialCopy: document.getElementById('tutorial-copy'), tutorialRule: document.getElementById('tutorial-rule'), tutorialControls: document.getElementById('tutorial-controls'), tutorialProgress: document.getElementById('tutorial-progress'), tutorialCount: document.getElementById('tutorial-count'), tutorialPrev: document.getElementById('tutorial-prev'), tutorialNext: document.getElementById('tutorial-next')
};
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = t => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c); };
const lerpAngle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
const damp = (current, target, lambda, dt) => lerp(current, target, 1 - Math.exp(-lambda * dt));
const approach = (current, target, delta) => current < target ? Math.min(current + delta, target) : Math.max(current - delta, target);
const dampAngle = (current, target, lambda, dt) => lerpAngle(current, target, 1 - Math.exp(-lambda * dt));
const wrapAngle = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const keys = Object.create(null), just = Object.create(null), inputBuffer = Object.create(null);
const look = { yaw: 0, pitch: 0.04, sensitivity: .0024, dragging: false, locked: false, skipNextLockMove: false, lastX: 0, lastY: 0 };
const practice = { active: false, speed: 8, accel: 64, brake: 92 };
const tutorialState = { open: false, index: 0 };
const tutorialPlay = { active: false, step: 0, successes: 0, moved: false, jumped: false, dashed: false, wallRun: false, diveUsed: false, awaitLanding: false, completed: false, startedAt: 0 };
const TUTORIAL_DRILLS = [
  { title: 'MOVE THE LINE', action: 'WASD · SPACE · SHIFT', copy: 'Walk with WASD, jump with SPACE, then spend one dash burst with SHIFT.', status: () => `${[tutorialPlay.moved, tutorialPlay.jumped, tutorialPlay.dashed].filter(Boolean).length} / 3`, marks: () => [tutorialPlay.moved, tutorialPlay.jumped, tutorialPlay.dashed] },
  { title: 'OWN THE SERVE', action: 'PRESS ENTER', copy: 'Aim with the mouse and press ENTER. The opening point is always yours.', status: () => tutorialPlay.awaitLanding ? 'IN FLIGHT' : 'ENTER TO SERVE', marks: () => [tutorialPlay.awaitLanding] },
  { title: 'RECEIVE THE RETURN', action: 'PRESS Z', copy: 'Move under the incoming ball and press Z inside the contact window.', status: () => tutorialPlay.awaitLanding ? 'CONTACT!' : 'Z TO RECEIVE', marks: () => [tutorialPlay.awaitLanding] },
  { title: 'LIFT A SET', action: 'PRESS X', copy: 'Use X when the ball is in front of you. A set creates the spike window.', status: () => tutorialPlay.awaitLanding ? 'CONTACT!' : 'X TO SET', marks: () => [tutorialPlay.awaitLanding] },
  { title: 'FINISH IN THE AIR', action: 'JUMP · PRESS C', copy: 'Jump into the ball and press C at the top of your arc. Your look direction aims the spike.', status: () => tutorialPlay.awaitLanding ? 'CONTACT!' : 'SPACE + C', marks: () => [tutorialPlay.awaitLanding] },
  { title: 'SAVE THE IMPOSSIBLE', action: 'PRESS F', copy: 'F launches a physical dive. Misses can ragdoll, recover, and keep the rally alive.', status: () => tutorialPlay.awaitLanding ? 'DIVE!' : 'F TO DIVE', marks: () => [tutorialPlay.awaitLanding] },
  { title: 'STYLE THE RALLY', action: 'JUMP · PRESS Q', copy: 'Press Q in the air for an Aero Flip. Land it to complete the deck, then explore the full court.', status: () => tutorialPlay.completed ? 'DECK COMPLETE' : 'Q IN AIR', marks: () => [tutorialPlay.completed] }
];
function updateTutorialPlayHud() {
  if (!ui.tutorialPlayHud || !ui.tutorialPlayStep || !ui.tutorialPlayObjective || !ui.tutorialPlayAction || !ui.tutorialPlayCopy || !ui.tutorialPlayProgress || !ui.tutorialPlayStatus) return;
  const drill = TUTORIAL_DRILLS[tutorialPlay.step] || TUTORIAL_DRILLS[TUTORIAL_DRILLS.length - 1];
  ui.tutorialPlayStep.textContent = `DRILL ${Math.min(tutorialPlay.step + 1, TUTORIAL_DRILLS.length)} / ${TUTORIAL_DRILLS.length}`;
  ui.tutorialPlayObjective.textContent = drill.title;
  ui.tutorialPlayAction.textContent = tutorialPlay.step === 0 ? drill.action : tutorialPlay.completed ? 'FREE PLAY UNLOCKED' : `${drill.action} · 3 TIMES`;
  ui.tutorialPlayCopy.textContent = drill.copy;
  ui.tutorialPlayStatus.textContent = tutorialPlay.step === 0 ? drill.status() : `${Math.min(tutorialPlay.successes, 3)} / 3 CORRECT${tutorialPlay.awaitLanding ? ' · FOLLOW THE ARC' : ''}`;
  ui.tutorialPlayProgress.innerHTML = TUTORIAL_DRILLS.map((_, i) => `<i class="${i <= tutorialPlay.step ? 'active' : ''}"></i>`).join('');
}
function tutorialSetMessage(text) { setMessage(text); updateTutorialPlayHud(); }
function tutorialFeedCurrent() {
  if (!tutorialPlay.active || tutorialPlay.step < 2 || tutorialPlay.step > 5) return;
  const x = clamp(player.x + (tutorialPlay.step === 5 ? (player.x < 5 ? 2.4 : -2.4) : .15), -7.3, 7.3);
  const source = v(clamp(x * .72, -5.4, 5.4), tutorialPlay.step === 5 ? 1.55 : 2.18, 6.55);
  const targetY = tutorialPlay.step === 2 ? 1.28 : tutorialPlay.step === 3 ? 2.18 : tutorialPlay.step === 4 ? 3.35 : .72;
  const targetZ = tutorialPlay.step === 5 ? -1.35 : -3.55;
  const target = v(x, targetY, targetZ);
  const solved = solveBallisticVelocity(source, target, tutorialPlay.step === 5 ? .62 : .92, tutorialPlay.step === 5 ? NET_TOP_Y + .25 : 3.7, true, tutorialPlay.step === 4 ? 1.5 : 0);
  ballGroup.visible = true;
  ballGroup.position.copy(source);
  ballState.vx = solved.vx; ballState.vy = solved.vy; ballState.vz = solved.vz;
  ballState.curveX = 0; ballState.topspin = tutorialPlay.step === 5 ? 1.1 : 0; ballState.bounces = 0; ballState.netLock = .02;
  ballState.contactTarget = null; ballState.contactStart = null; ballState.contactTimer = 0; ballState.serve = null;
  state.userActed = true; state.engaged = true; state.grace = 99; state.roundRally = 1; state.lastTouch = 'cpu'; state.playerTouched = false; state.touchCooldown = 0; state.cpuServe = false;
  tutorialPlay.awaitLanding = false; tutorialPlay.diveUsed = false;
  tutorialSetMessage(tutorialPlay.step === 2 ? 'return incoming · Z when it drops' : tutorialPlay.step === 3 ? 'high ball · X to set' : tutorialPlay.step === 4 ? 'jump into the arc · C to spike' : 'low wide ball · F to dive');
}
function tutorialAdvanceDrill() {
  tutorialPlay.awaitLanding = false;
  tutorialPlay.successes = 0;
  if (tutorialPlay.step >= TUTORIAL_DRILLS.length - 1) { tutorialPlay.completed = true; tutorialSetMessage('tutorial complete · free play unlocked'); showCallout('DECK COMPLETE', 'free play unlocked', '#fff36a'); return; }
  tutorialPlay.step++;
  if (tutorialPlay.step === 1) {
    resetRound();
    ballGroup.visible = true;
    tutorialSetMessage('enter · serve the opening arc');
  } else if (tutorialPlay.step >= 2 && tutorialPlay.step <= 5) {
    tutorialFeedCurrent();
  } else {
    tutorialSetMessage('q in air · style the rally');
  }
}
function tutorialHandleLanding() {
  if (!tutorialPlay.active) return false;
  ballState.bounces = 0;
  if (tutorialPlay.awaitLanding) {
    tutorialPlay.successes++;
    tutorialPlay.awaitLanding = false;
    if (tutorialPlay.successes >= 3) tutorialAdvanceDrill();
    else if (tutorialPlay.step === 1) { resetRound(); tutorialSetMessage(`correct serve · ${tutorialPlay.successes} / 3 · serve again`); }
    else if (tutorialPlay.step >= 2 && tutorialPlay.step <= 5) { tutorialFeedCurrent(); tutorialSetMessage(`correct action · ${tutorialPlay.successes} / 3 · repeat the drill`); }
  }
  else if (tutorialPlay.step >= 2 && tutorialPlay.step <= 5) tutorialFeedCurrent();
  return true;
}
function startTutorialMode() {
  tutorialState.open = false;
  if (ui.tutorial) ui.tutorial.hidden = true;
  tutorialPlay.active = true; tutorialPlay.step = 0; tutorialPlay.successes = 0; tutorialPlay.moved = false; tutorialPlay.jumped = false; tutorialPlay.dashed = false; tutorialPlay.wallRun = false; tutorialPlay.diveUsed = false; tutorialPlay.awaitLanding = false; tutorialPlay.completed = false; tutorialPlay.startedAt = performance.now();
  practice.active = false;
  state.mode = 'tutorial'; state.screen = 'live'; state.paused = false; state.scoreYou = 0; state.scoreCpu = 0; state.rally = 0; state.roundRally = 0; state.userActed = false; state.engaged = false; state.serveOwner = 'you'; state.cpuServe = false;
  ui.start.hidden = true; ui.end.hidden = true; ui.practicePanel.hidden = false; frame.classList.add('tutorial-mode');
  [mate, mateWing, cpu, cpuMate, cpuWing].forEach(a => { a.root.visible = false; a.ring.visible = false; a.shadow.visible = false; });
  trickHoops.forEach(hoop => { hoop.visible = true; });
  player.x = 0; player.z = -5.4; player.y = 0; player.vx = player.vz = player.vy = 0; player.energy = 100; resetAvatarRagdoll(player); clearBufferedInput();
  resetRound();
  ballGroup.visible = true; ballRing.visible = true; ballTrail.forEach(m => { m.visible = false; });
  if (ui.practiceTitle) ui.practiceTitle.textContent = 'PLAYABLE TUTORIAL';
  if (ui.practiceExit) ui.practiceExit.textContent = 'EXIT TUTORIAL';
  if (ui.tutorialPlayHud) ui.tutorialPlayHud.hidden = false;
  tutorialSetMessage('move · jump · dash to start');
  updateHud();
}
function exitTutorialMode() {
  tutorialPlay.active = false; tutorialPlay.completed = false; practice.active = false; state.mode = 'cpu'; state.screen = 'menu'; state.paused = false; frame.classList.remove('tutorial-mode');
  ui.practicePanel.hidden = true; ui.start.hidden = false; ballGroup.visible = true; ballRing.visible = true; ballTrail.forEach(m => { m.visible = true; });
  if (ui.tutorialPlayHud) ui.tutorialPlayHud.hidden = true;
  trickHoops.forEach(hoop => { hoop.visible = false; });
  [mate, mateWing, cpu, cpuMate, cpuWing].forEach(a => { a.root.visible = true; a.ring.visible = true; a.shadow.visible = true; });
  setMessage('ready on serve'); updateHud();
}
const TUTORIAL_STEPS = [
  { kicker: '01 // READ THE COURT', title: 'MOVE WITH THE LINE', copy: 'SKYSET is a fast third-person volleyball duel. Your mannequin follows the court plane, while the camera follows your aim. Keep the net and the landing ring in view before you commit.', rule: 'The ball is always the teacher. Move into its line, then touch it with the action that matches its height.', controls: [['WASD', 'move on court'], ['CLICK', 'look / pointer lock'], ['SPACE', 'jump'], ['SHIFT', 'dash burst']] },
  { kicker: '02 // START A POINT', title: 'SERVE THE OPENING ARC', copy: 'Every fresh point starts in your palm. Aim with the mouse and press ENTER to send the first ball. Your look direction bends the launch, so aim through the seam you want to attack.', rule: 'A point cannot end before you act. The opening serve is always yours in Solo and Gold’s in Local Duel.', controls: [['ENTER', 'serve'], ['MOUSE', 'aim the line'], ['R', 'reset the point'], ['P', 'pause a live rally']] },
  { kicker: '03 // BUILD THE RALLY', title: 'RECEIVE · SET · FINISH', copy: 'Use Z when the ball is arriving low or fast. Use X to lift a readable set. Jump, then press C at the top of your arc to spike into the place you are looking.', rule: 'The three-touch rhythm is the core rule. Receive gives you control, set creates height, spike closes the point.', controls: [['Z', 'receive / parry'], ['X', 'set high'], ['SPACE + C', 'jump spike'], ['LOOK', 'choose landing spot']] },
  { kicker: '04 // PLAY WITH YOUR TEAM', title: 'FEED THE FINISHER', copy: 'When the ball is outside your clean contact window, V launches a teammate assist if you have a valid lead. The teammate creates a physical arc you can cover, read, and finish.', rule: 'A boost is a setup, not a teleport. Lead the launch and be ready for the next ball.', controls: [['V', 'teammate boost'], ['X', 'feed a high ball'], ['C', 'finish the assist'], ['Q', 'aero trick / style']] },
  { kicker: '05 // SURVIVE THE CHAOS', title: 'DIVE · WALL · RECOVER', copy: 'F dives toward the ball and can trigger a real ragdoll when the save misses. Q charges a trick during airtime. Run toward a side wall to wall-run, then jump again to redirect your momentum.', rule: 'Ragdoll recovery is part of the game. You can be beaten by a hard angle, but you can also recover, cover, and turn the next touch.', controls: [['F', 'dive save'], ['Q', 'trick / style charge'], ['SPACE', 'jump or wall jump'], ['T', 'ragdoll test in Practice']] },
  { kicker: '06 // READ THE OPPONENT', title: 'MAKE THEM MISS', copy: 'The CPU has zones, timing, and a real chance to miss. Attack open seams, vary your height, and use a setter dump when the blockers are waiting for a spike.', rule: 'Blocks only trigger on a real spike. A receive or set can travel through the tape and punish a defender who jumps early.', controls: [['A / D', 'change the seam'], ['X', 'setter dump setup'], ['C', 'hard finish'], ['V', 'change the rhythm']] },
  { kicker: '07 // WIN THE SET', title: 'STYLE THE FINISH', copy: 'First to five points closes the set. Long rallies, boosts, tricks, clean spikes, and wipeout-free saves shape your grade. Ranked losses stay honest while decisive wins can reach A or S.', rule: 'The best route is readable teamwork. Rally, recover, finish, then choose another court from the match deck.', controls: [['5 POINTS', 'close the set'], ['S / A', 'top grades'], ['PRACTICE', 'learn without score'], ['LOCAL DUEL', 'two-player court']] }
];
function renderTutorial() {
  if (!ui.tutorial || !ui.tutorialTitle) return;
  const step = TUTORIAL_STEPS[tutorialState.index];
  ui.tutorialKicker.textContent = step.kicker; ui.tutorialTitle.textContent = step.title; ui.tutorialCopy.textContent = step.copy; ui.tutorialRule.textContent = step.rule;
  ui.tutorialControls.innerHTML = step.controls.map(([key, label]) => `<div class="tutorial-control"><b>${key}</b><span>${label}</span></div>`).join('');
  ui.tutorialProgress.innerHTML = TUTORIAL_STEPS.map((_, i) => `<i class="tutorial-dot${i === tutorialState.index ? ' active' : ''}"></i>`).join('');
  ui.tutorialCount.textContent = `${tutorialState.index + 1} / ${TUTORIAL_STEPS.length}`;
  ui.tutorialPrev.disabled = tutorialState.index === 0;
  ui.tutorialNext.textContent = tutorialState.index === TUTORIAL_STEPS.length - 1 ? 'TRY PRACTICE →' : 'NEXT →';
}
function setTutorialOpen(open) {
  tutorialState.open = open;
  if (ui.tutorial) ui.tutorial.hidden = !open;
  if (open) {
    state.paused = true; frame.classList.remove('in-game', 'callout');
    if (document.pointerLockElement === canvas) document.exitPointerLock?.();
    renderTutorial();
  } else {
    state.paused = false;
    if (state.screen === 'menu') ui.start.hidden = false;
  }
}
function advanceTutorial(delta) {
  if (tutorialState.index === TUTORIAL_STEPS.length - 1 && delta > 0) {
    tutorialState.index = 0;
    setTutorialOpen(false); setPracticeMode(true); return;
  }
  tutorialState.index = clamp(tutorialState.index + delta, 0, TUTORIAL_STEPS.length - 1); renderTutorial();
}
const BALL_GRAVITY = 17.5;
const NET_TOP_Y = 3.42;

function getLookBasis(yaw = look.yaw, pitch = 0) {
  const sy = Math.sin(yaw), cy = Math.cos(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  return {
    flatForward: { x: sy, z: cy },
    // Camera screen-right is forward x up. The camera looks down +Z, so at
    // yaw 0 screen-right is -X (verify: camera.matrixWorld column 0).
    right: { x: -cy, z: sy },
    forward3D: { x: sy * cp, y: sp, z: cy * cp }
  };
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0879ce);
scene.fog = new THREE.Fog(0x0a6fc2, 28, 75);
const camera = new THREE.PerspectiveCamera(58, 16 / 9, .1, 120);
camera.up.set(0, 1, 0);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
// Keep the small-window image crisp, then trade a little supersampling for a
// stable frame budget on large canvases where stacked translucent glass is the
// dominant cost. This only changes the internal drawing buffer, never the CSS
// layout or camera framing.
function renderPixelRatio() {
  const area = window.innerWidth * window.innerHeight;
  // Keep the interactive court at a predictable 60 FPS on high-DPI browser
  // surfaces. The source look comes from lighting and glass layers, so the
  // extra supersampling is less valuable than responsive movement and mouse
  // look during a rally.
  // AEROSET's gel limbs rely on clean silhouettes. A small amount of
  // supersampling removes the 1x-DPR shimmer on Retina panels while staying
  // below the cost of a full device-pixel render during a live rally.
  const cap = area >= 3000000 ? 1.10 : 1.15;
  return Math.min(window.devicePixelRatio || 1, cap);
}
renderer.setPixelRatio(renderPixelRatio());
renderer.setSize(window.innerWidth, window.innerHeight, false);
// Soft contact shadows ground the glossy stickmen and keep the camera readable
// during jumps without paying for a large cascaded shadow system.
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
// Neutral mapping keeps the cobalt floor and candy-gloss silhouettes saturated.
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1;
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), .04).texture;
// Keep the glassy highlight language while leaving enough directional contrast
// for the contact shadows and saturated AEROSET silhouettes to read.
scene.environmentIntensity = .28;

scene.add(new THREE.HemisphereLight(0xd8fbff, 0x0a1d6e, 1.0));
const sun = new THREE.DirectionalLight(0xfff0d8, 4.4); sun.position.set(-6, 15, -5); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.camera.left = -20; sun.shadow.camera.right = 20; sun.shadow.camera.top = 18; sun.shadow.camera.bottom = -18; sun.shadow.camera.near = .5; sun.shadow.camera.far = 48; sun.shadow.bias = -.00035; sun.shadow.radius = 4; scene.add(sun);
const cyanLight = new THREE.PointLight(0x26dbff, 3.8, 32, 2); cyanLight.position.set(-8, 6, -1); scene.add(cyanLight);
const pinkLight = new THREE.PointLight(0xff4fa7, .65, 28, 2); pinkLight.position.set(10, 5, 6); scene.add(pinkLight);
const goldLight = new THREE.PointLight(0xffbb31, 2, 22, 2); goldLight.position.set(-5, 4, -6); scene.add(goldLight);

function mat(color, opts = {}) { return new THREE.MeshPhysicalMaterial({ color, roughness: opts.roughness ?? .16, metalness: opts.metalness ?? .05, clearcoat: opts.clearcoat ?? .92, clearcoatRoughness: opts.clearcoatRoughness ?? .06, transmission: opts.transmission ?? 0, thickness: opts.thickness ?? .1, ior: opts.ior ?? 1.45, emissive: opts.emissive ?? 0, emissiveIntensity: opts.emissiveIntensity ?? 0, transparent: opts.transparent ?? false, opacity: opts.opacity ?? 1, side: opts.side ?? THREE.FrontSide }); }
const floorMat = mat(0x075ac4, { roughness: .62, metalness: .01, clearcoat: 0 });
// The mirror pass supplies the wet look. Clearcoat here only adds a pale glare patch in front of the camera.
floorMat.specularIntensity = .23;
const frameMat = mat(0x052e87, { roughness: .18, metalness: .45, clearcoat: .86 });
const glassMat = mat(0x28c6f1, { roughness: .05, transparent: true, opacity: .07, side: THREE.DoubleSide });
const whiteMat = mat(0xe9ffff, { roughness: .16, clearcoat: 1 });
const courtLineMat = mat(0xe9ffff, { roughness: .4, clearcoat: .3, emissive: 0xe9ffff, emissiveIntensity: .55 });
const cyanMat = new THREE.MeshBasicMaterial({ color: 0x9cffff, transparent: true, opacity: .84 });
const glowMat = new THREE.MeshBasicMaterial({ color: 0xa8ffff, transparent: true, opacity: .18, side: THREE.DoubleSide });

// Soft additive aero glows provide the reel-like sun bloom and fluorescent
// streaks without enabling a full-screen post-processing pass. Sprite layers
// stay cheap on integrated GPUs and keep the playable silhouettes crisp.
function radialTexture(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); const gradient = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  for (const [at, color] of stops) gradient.addColorStop(at, color);
  g.fillStyle = gradient; g.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(c); texture.colorSpace = THREE.SRGBColorSpace; return texture;
}
const aeroGlowTexture = radialTexture([[0, 'rgba(255,255,232,.95)'], [.22, 'rgba(255,246,184,.58)'], [.58, 'rgba(255,224,122,.18)'], [1, 'rgba(255,210,90,0)']]);
const aeroStreakTexture = radialTexture([[0, 'rgba(255,255,255,.68)'], [.3, 'rgba(174,255,255,.34)'], [.72, 'rgba(86,222,255,.10)'], [1, 'rgba(86,222,255,0)']]);
// A flat-based cumulus: blue-grey body puffs with white lit tops.
function cumulusTexture(seed) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'), rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, puffs = [];
  const heads = [[.30 + rnd() * .1, .75], [.55 + rnd() * .12, 1], [.76, .55]];
  for (let i = 0; i < 46; i++) { const t = rnd(), lift = Math.max(...heads.map(([h, k]) => k * Math.exp(-(((t - h) / .16) ** 2)))), r = 16 + lift * 24 + rnd() * 12; puffs.push([44 + t * 424, 192 - r * .5 - rnd() * lift * 104, r]); }
  puffs.sort((a, b) => a[1] - b[1]);
  const puff = (x, y, r, rgb, a) => { const q = g.createRadialGradient(x, y, r * .3, x, y, r); q.addColorStop(0, `rgba(${rgb},${a})`); q.addColorStop(.8, `rgba(${rgb},${a * .8})`); q.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
  for (const [x, y, r] of puffs) { puff(x, y, r, '176,212,242', .95); puff(x - r * .12, y - r * .2, r * .84, '255,255,255', .96); }
  g.globalCompositeOperation = 'destination-out'; const cut = g.createLinearGradient(0, 184, 0, 206); cut.addColorStop(0, 'rgba(0,0,0,0)'); cut.addColorStop(1, 'rgba(0,0,0,1)'); g.fillStyle = cut; g.fillRect(0, 184, 512, 72);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const aeroGlowGroup = new THREE.Group(); scene.add(aeroGlowGroup);
const sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: aeroGlowTexture, color: 0xfff3bd, transparent: true, opacity: .58, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
sunHalo.position.set(-15, 10.5, 21); sunHalo.scale.set(15, 10, 1); aeroGlowGroup.add(sunHalo);
const aeroStreaks = [];
for (const [x, y, z, sx, sy] of [[-11, 7.2, 20, 8.5, .44], [-2.5, 8.5, 23, 6.2, .32], [6.8, 6.7, 25, 7.2, .38]]) {
  const streak = new THREE.Sprite(new THREE.SpriteMaterial({ map: aeroStreakTexture, color: 0xcfffff, transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  streak.position.set(x, y, z); streak.scale.set(sx, sy, 1); aeroGlowGroup.add(streak); aeroStreaks.push(streak);
}

function box(size, pos, material, parent = scene) { const m = new THREE.Mesh(new THREE.BoxGeometry(...size), material); m.position.set(...pos); parent.add(m); return m; }
// Thin uprights beside the court. One that stands between the camera and you turns see-through.
const uprights = [];
const upright = m => { m.material = m.material.clone(); m.material.transparent = true; uprights.push([m, m.material.opacity]); return m; };
function line(a, b, material, parent = scene) { const g = new THREE.BufferGeometry().setFromPoints([a.clone ? a : v(...a), b.clone ? b : v(...b)]); const m = new THREE.Line(g, material); parent.add(m); return m; }
function torus(radius, tube, material, parent = scene) { const m = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 12, 48), material); parent.add(m); return m; }

const practiceGroup = new THREE.Group(); practiceGroup.visible = false; scene.add(practiceGroup);
const practiceGrid = new THREE.GridHelper(24, 24, 0x9cffff, 0x155a9c); practiceGrid.scale.z = .32; practiceGrid.position.set(0, .015, -4.5); practiceGroup.add(practiceGrid);
const practicePad = torus(.62, .03, new THREE.MeshBasicMaterial({ color: 0xffe52c, transparent: true, opacity: .9 }), practiceGroup); practicePad.rotation.x = -Math.PI / 2; practicePad.position.y = .05;
const practiceHeading = new THREE.Group(); practiceGroup.add(practiceHeading);
box([.06, .03, 3.2], [0, .06, 1.6], new THREE.MeshBasicMaterial({ color: 0x9cffff, transparent: true, opacity: .8 }), practiceHeading);
box([.28, .035, .52], [0, .06, 3.15], new THREE.MeshBasicMaterial({ color: 0xffe52c, transparent: true, opacity: .95 }), practiceHeading);

// Subtle look-ray court target indicator so the player can read their exact aim on the floor.
const aimRingHalo = torus(.42, .058, new THREE.MeshBasicMaterial({ color: 0x03184f, transparent: true, opacity: .82, depthWrite: false }));
aimRingHalo.rotation.x = -Math.PI / 2;
aimRingHalo.position.set(0, .046, 4.5);
aimRingHalo.renderOrder = -.9;
aimRingHalo.visible = false;
scene.add(aimRingHalo);
const aimRing = torus(.42, .024, new THREE.MeshBasicMaterial({ color: 0x8efaff, transparent: true, opacity: .95, depthWrite: false }));
aimRing.rotation.x = -Math.PI / 2;
aimRing.position.set(0, .048, 4.5);
aimRing.renderOrder = -.8;
aimRing.visible = false;
scene.add(aimRing);
const aimDotHalo = new THREE.Mesh(new THREE.CircleGeometry(.2, 16), new THREE.MeshBasicMaterial({ color: 0x03184f, transparent: true, opacity: .88, depthWrite: false }));
aimDotHalo.rotation.x = -Math.PI / 2;
aimDotHalo.position.set(0, .05, 4.5);
aimDotHalo.renderOrder = -.9;
aimDotHalo.visible = false;
scene.add(aimDotHalo);
const aimDot = new THREE.Mesh(new THREE.CircleGeometry(.15, 16), new THREE.MeshBasicMaterial({ color: 0xfff58a, transparent: true, opacity: .98, depthWrite: false }));
aimDot.rotation.x = -Math.PI / 2;
aimDot.position.set(0, .052, 4.5);
aimDot.renderOrder = -.7;
aimDot.visible = false;
scene.add(aimDot);

// Real Rapier 3D world with floor, glass walls, and net colliders + spherical-jointed active ragdolls.
const physics = new RAPIER.World({ x: 0, y: -20, z: 0 });
if (physics.integrationParameters) {
  physics.integrationParameters.numSolverIterations = 8;
  physics.integrationParameters.numAdditionalFrictionIterations = 2;
}
const physicsFloor = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -.18, 0));
physics.createCollider(RAPIER.ColliderDesc.cuboid(18, .18, 16).setFriction(.55).setRestitution(.22).setCollisionGroups(0x00020001), physicsFloor);
const arenaShell = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed());
for (const [x, y, z, hx, hy, hz] of [
  [-17.3, 5.8, 0, .16, 6, 14.5],
  [17.3, 5.8, 0, .16, 6, 14.5],
  [0, 5.8, -14.3, 17.3, 6, .16],
  [0, 5.8, 14.3, 17.3, 6, .16],
  [0, 1.65, 0, 13.25, 1.65, .1]
]) {
  physics.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(.4).setRestitution(.3).setCollisionGroups(0x00020001), arenaShell);
}

// Sleek AEROSET local skeleton proportions (~2.06 units tall vs 3.42 net -> ~60% net height).
const RIG = {
  torsoY: 1.24,
  headY: 1.88,
  pelvisY: .84,
  shoulderLocal: { x: .22, y: .27, z: 0 },
  hipLocal: { x: .125, y: -.02, z: 0 },
  // The reels use long, loose noodle arms that can reach above the head
  // without turning the torso into a bulky capsule.
  armUpperLen: .34,
  armLowerLen: .31,
  legUpperLen: .39,
  legLowerLen: .38,
  // The source mannequins use soft, readable pill limbs. These radii keep the
  // detached-limb silhouette visible at the over-shoulder camera distance.
  // The reference rig reads as a narrow glossy noodle with a clear air gap at
  // every joint. Keep the taper visible at the over-shoulder distance instead
  // of letting the rim turn each limb into a uniform tube.
  // AEROSET's close over-shoulder read uses fuller gel limbs than the early
  // prototype. Keep the joints visibly separated while giving the capsules
  // enough volume to catch the hall strips and read at portrait scale.
  armR0: .070, armR1: .087,
  legR0: .090, legR1: .117
};

const ragdollKeys = ['torso', 'pelvis', 'head', 'upperL', 'lowerL', 'upperR', 'lowerR', 'thighL', 'shinL', 'thighR', 'shinR'];
// Rest offsets matching exact zero-error spherical joint anchors.
const RAGDOLL_REST = {
  torso:  v(0, 1.24, 0),
  pelvis: v(0, 0.84, 0),
  head:   v(0, 1.88, 0),
  upperL: v(-0.235, 1.32, 0),
  lowerL: v(-0.235, 0.98, 0),
  upperR: v(0.235, 1.32, 0),
  lowerR: v(0.235, 0.98, 0),
  thighL: v(-0.135, 0.54, 0),
  shinL:  v(-0.135, 0.16, 0),
  thighR: v(0.135, 0.54, 0),
  shinR:  v(0.135, 0.16, 0)
};

function makeRagdollRig(a) {
  const bodies = {};
  const joints = [];
  const makeBody = (key, shape, density, linDamp = .28, angDamp = .65) => {
    const rest = RAGDOLL_REST[key];
    const desc = RAPIER.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(a.x + rest.x, a.y + rest.y, a.z + rest.z)
      .setLinearDamping(linDamp)
      .setAngularDamping(angDamp)
      .setCcdEnabled(key === 'torso' || key === 'head');
    const body = physics.createRigidBody(desc);
    physics.createCollider(
      shape.setDensity(density).setFriction(.48).setRestitution(.10).setCollisionGroups(0x00010002),
      body
    );
    bodies[key] = body;
    return body;
  };

  makeBody('torso',  RAPIER.ColliderDesc.capsule(.18, .135), 1.35, .24, .55);
  makeBody('pelvis', RAPIER.ColliderDesc.ball(.12),          1.15, .24, .65);
  makeBody('head',   RAPIER.ColliderDesc.ball(.20),          0.75, .22, .6);
  // Long capsules keep the released mannequin reading as an articulated
  // figure during a dive. The old point colliders let every limb collapse
  // into a compact ball on impact, which looked like a fake hit reaction.
  makeBody('upperL', RAPIER.ColliderDesc.capsule(.115, .050), 0.55, .3,  .95);
  makeBody('lowerL', RAPIER.ColliderDesc.capsule(.115, .048), 0.48, .3,  .95);
  makeBody('upperR', RAPIER.ColliderDesc.capsule(.115, .050), 0.55, .3,  .95);
  makeBody('lowerR', RAPIER.ColliderDesc.capsule(.115, .048), 0.48, .3,  .95);
  makeBody('thighL', RAPIER.ColliderDesc.capsule(.145, .062), 0.72, .28, .92);
  makeBody('shinL',  RAPIER.ColliderDesc.capsule(.145, .053), 0.64, .28, .92);
  makeBody('thighR', RAPIER.ColliderDesc.capsule(.145, .062), 0.72, .28, .92);
  makeBody('shinR',  RAPIER.ColliderDesc.capsule(.145, .053), 0.64, .28, .92);

  // Real spherical impulse joints connecting every part with exact zero-error rest anchors.
  const link = (parentKey, childKey, a1, a2) => {
    const params = RAPIER.JointData.spherical(a1, a2);
    const j = physics.createImpulseJoint(params, bodies[parentKey], bodies[childKey], true);
    joints.push(j);
    return j;
  };
  link('torso',  'pelvis', { x: 0, y: -.34, z: 0 },     { x: 0, y: .06, z: 0 });
  link('torso',  'head',   { x: 0, y: .44, z: 0 },      { x: 0, y: -.20, z: 0 });
  link('torso',  'upperL', { x: -.21, y: .24, z: 0 },   { x: 0, y: .16, z: 0 });
  link('torso',  'upperR', { x: .21, y: .24, z: 0 },    { x: 0, y: .16, z: 0 });
  link('upperL', 'lowerL', { x: 0, y: -.16, z: 0 },     { x: 0, y: .18, z: 0 });
  link('upperR', 'lowerR', { x: 0, y: -.16, z: 0 },     { x: 0, y: .18, z: 0 });
  link('pelvis', 'thighL', { x: -.115, y: -.06, z: 0 }, { x: 0, y: .24, z: 0 });
  link('pelvis', 'thighR', { x: .115, y: -.06, z: 0 },  { x: 0, y: .24, z: 0 });
  link('thighL', 'shinL',  { x: 0, y: -.20, z: 0 },     { x: 0, y: .18, z: 0 });
  link('thighR', 'shinR',  { x: 0, y: -.20, z: 0 },     { x: 0, y: .18, z: 0 });

  return {
    bodies,
    joints,
    active: false,
    mode: 'none', // 'none' | 'ragdoll' | 'recover'
    timer: 0,
    duration: 0,
    recoverTimer: 0,
    // A slightly longer blend lets the mannequin settle through the elastic
    // snap-back seen in the source reels instead of standing up in one beat.
    // Give the articulated figure enough time to settle into the upright
    // pose. The old .42s blend looked like a hard snap after a floor tumble.
    recoverDuration: .52,
    recoverSnap: null,
    activeStrength: 0,
    elapsed: 0,
    recoverToAir: false,
    recoverAction: null
  };
}

const _tmpQ = new THREE.Quaternion();
const _tmpV = new THREE.Vector3();
const _tmpV2 = new THREE.Vector3();
const _aimRawFloor = new THREE.Vector3();
const _aimFloor = new THREE.Vector3();
const _aimRingTarget = new THREE.Vector3();
const _aimDotTarget = new THREE.Vector3();
const _rootQuat = new THREE.Quaternion();
const _limbDown = new THREE.Vector3(0, -1, 0);
const RAGDOLL_LIMBS = [['upperL', 'lowerL', 'handL'], ['upperR', 'lowerR', 'handR'], ['thighL', 'shinL', 'footL'], ['thighR', 'shinR', 'footR']];
const _worldQuat = new THREE.Quaternion();

function localToWorldAvatar(a, localPos, out = new THREE.Vector3()) {
  out.copy(localPos);
  out.applyQuaternion(a.root.quaternion);
  out.add(a.root.position);
  return out;
}

function syncRagdollPose(a) {
  if (!a.ragdoll || a.ragdoll.active) return;
  const p = a.parts, b = a.ragdoll.bodies;
  _rootQuat.copy(a.root.quaternion);
  _worldQuat.copy(_rootQuat).multiply(p.torso.quaternion);
  for (const key of ragdollKeys) {
    const src = p[key] ? p[key].position : RAGDOLL_REST[key];
    localToWorldAvatar(a, src, _tmpV);
    b[key].setTranslation({ x: _tmpV.x, y: Math.max(.08, _tmpV.y), z: _tmpV.z }, true);
    const q = key === 'torso' || key === 'pelvis' || key === 'head' ? _worldQuat : _rootQuat;
    b[key].setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
  }
  // Turn each limb body along the limb as drawn. Upright bodies placed on a
  // flat pose make the joints snap the whole figure upright on release.
  const aim = (key, dir) => {
    if (dir.lengthSq() < 1e-6) return;
    _tmpQ.setFromUnitVectors(_limbDown, dir.normalize()).premultiply(_rootQuat);
    b[key].setRotation({ x: _tmpQ.x, y: _tmpQ.y, z: _tmpQ.z, w: _tmpQ.w }, true);
  };
  for (const [up, low, tip] of RAGDOLL_LIMBS) {
    const upper = p[up].position, lower = p[low].position, end = p[tip].position;
    // The lower part sits 60% of the way from the joint to the tip.
    aim(up, _tmpV.copy(end).multiplyScalar(-.6).add(lower).multiplyScalar(2.5).sub(upper));
    aim(low, _tmpV2.copy(end).sub(lower));
  }
}

function captureRagdollSnapshot(a) {
  const r = a.ragdoll;
  const p = a.parts;
  const origin = v(a.x, 0, a.z);
  const invRootQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -(a.facing ?? 0));
  const toLocal = worldPos => worldPos.clone().sub(origin).applyQuaternion(invRootQ);
  const b = r.bodies;
  const readW = key => { const t = b[key].translation(); return v(t.x, t.y, t.z); };
  const tQ = b.torso.rotation();
  const torsoWorldQ = new THREE.Quaternion(tQ.x, tQ.y, tQ.z, tQ.w);
  const torsoLocalQ = invRootQ.clone().multiply(torsoWorldQ);
  return {
    torso: toLocal(r.active && p.ragdollLast?.torso ? p.ragdollLast.torso : readW('torso')),
    torsoQ: torsoLocalQ,
    head: r.active && p.ragdollLast?.head ? toLocal(p.ragdollLast.head) : toLocal(readW('head')),
    armL: p.ragdollLast ? p.ragdollLast.armL.map(pt => toLocal(pt)) : [toLocal(readW('torso')), toLocal(readW('upperL')), toLocal(readW('lowerL'))],
    armR: p.ragdollLast ? p.ragdollLast.armR.map(pt => toLocal(pt)) : [toLocal(readW('torso')), toLocal(readW('upperR')), toLocal(readW('lowerR'))],
    legL: p.ragdollLast ? p.ragdollLast.legL.map(pt => toLocal(pt)) : [toLocal(readW('pelvis')), toLocal(readW('thighL')), toLocal(readW('shinL'))],
    legR: p.ragdollLast ? p.ragdollLast.legR.map(pt => toLocal(pt)) : [toLocal(readW('pelvis')), toLocal(readW('thighR')), toLocal(readW('shinR'))]
  };
}

function ragdollImpulse(a, impulse, duration = 1.05, opts = {}) {
  if (!a.ragdoll) return;
  const r = a.ragdoll;
  // Sync bodies from current exact visual pose before releasing to Rapier dynamics.
  const wasActive = r.active;
  if (!wasActive) {
    r.active = false;
    syncRagdollPose(a);
  }
  r.active = true;
  r.mode = 'ragdoll';
  r.timer = duration;
  r.duration = duration;
  r.elapsed = 0;
  r.floorTime = 0;
  r.recoverTimer = 0;
  r.recoverSnap = null;
  r.activeStrength = opts.activeStrength ?? 0;
  const directLaunch = !!opts.direct;
  r.recoverToAir = !!opts.recoverToAir;
  r.recoverAction = opts.recoverAction ?? null;
  a.action = 'ragdoll';
  a.actionTimer = duration;
  a.poseCache = null;
  a.poseTargetCache = null;

  const ix = clamp(impulse.x || 0, -14, 14);
  const iy = clamp(impulse.y || 0, -6, 12);
  const iz = clamp(impulse.z || 0, -14, 14);
  const spinX = opts.spinX ?? (iz * .65 + (Math.random() - .5) * 4.5);
  const spinY = opts.spinY ?? ((Math.random() - .5) * 5.0);
  const spinZ = opts.spinZ ?? (-ix * .65 + (Math.random() - .5) * 4.5);

  // Launch the articulated body as one physical piece. Every part inherits
  // v0 + omega x r, so the head, torso and feet keep their spacing while the
  // whole mannequin rotates instead of folding from unrelated impulses.
  const rootBodyPos = r.bodies.torso.translation();
  const omega = new THREE.Vector3(spinX, spinY, spinZ);
  for (const key of ragdollKeys) {
    const body = r.bodies[key];
    body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    const pos = body.translation();
    const rVec = new THREE.Vector3(pos.x - rootBodyPos.x, pos.y - rootBodyPos.y, pos.z - rootBodyPos.z);
    const tangential = new THREE.Vector3().crossVectors(omega, rVec);
    body.setLinvel({
      x: (directLaunch ? 0 : a.vx * .85) + ix + tangential.x * (directLaunch ? .18 : 1),
      y: (directLaunch ? 0 : Math.max(0, a.vy * .7)) + iy + tangential.y * (directLaunch ? .18 : 1),
      z: (directLaunch ? 0 : a.vz * .85) + iz + tangential.z * (directLaunch ? .18 : 1)
    }, true);
    body.setLinearDamping?.(.28);
    body.setAngularDamping?.(1.6);
    const spinScale = key === 'torso' ? 1.0 : key === 'pelvis' ? .85 : .6;
    body.setAngvel({
      x: spinX * spinScale,
      y: spinY * spinScale,
      z: spinZ * spinScale
    }, true);
  }
}

function endRagdollToRecover(a) {
  const r = a.ragdoll;
  if (!r || !r.active) return;
  const bounds = a === cpu || a === cpuMate || a === cpuWing ? [0.75, 8.25] : [-8.25, -.75];
  const tPos = r.bodies.torso.translation();
  const tVel = r.bodies.torso.linvel();
  a.x = clamp(tPos.x, -12.1, 12.1);
  a.z = clamp(tPos.z, bounds[0], bounds[1]);
  if (r.recoverToAir) {
    a.y = clamp(tPos.y - RIG.torsoY, .06, 8.0);
    a.vx = tVel.x; a.vy = tVel.y; a.vz = tVel.z;
  } else {
    a.y = 0;
    a.vx = a.vy = a.vz = 0;
  }
  // The snapshot is stored in facing space, but the root sat at yaw 0 while limp.
  // The player always looks where the camera looks, so take that yaw before the snapshot.
  if (a === player) a.facing = look.yaw;
  a.root.rotation.y = a.facing ?? 0;
  r.recoverSnap = captureRagdollSnapshot(a);
  r.active = false;
  r.mode = 'recover';
  a.poseCache = null;
  a.poseTargetCache = null;
  r.timer = 0;
  // A saved dive earns a quick scramble back into the rally. Missed dives
  // retain the longer source-like tumble and stand-up beat.
  if (a.diveRecoverFast) {
    r.recoverDuration = .34;
    a.diveRecoverFast = false;
  } else {
    r.recoverDuration = .52;
  }
  r.recoverTimer = r.recoverDuration;
  a.action = r.recoverAction ?? 'idle';
  a.actionTimer = r.recoverAction ? .62 : 0;
  r.recoverToAir = false;
  r.recoverAction = null;
  for (const body of Object.values(r.bodies)) {
    body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
  }
}

function extendTip(aPos, bPos, extraLen, out) {
  out.subVectors(bPos, aPos);
  const len = out.length();
  if (len > 1e-4) out.multiplyScalar((len + extraLen) / len).add(aPos);
  else out.copy(bPos);
  return out;
}

function applyRagdollVisuals(a) {
  const r = a.ragdoll;
  if (!r?.active) return;
  const b = r.bodies;
  const p = a.parts;

  const readW = key => { const t = b[key].translation(); return v(t.x, t.y, t.z); };
  const tWorld = readW('torso');
  const pWorld = readW('pelvis');
  const hWorld = readW('head');
  const uLWorld = readW('upperL'), lLWorld = readW('lowerL');
  const uRWorld = readW('upperR'), lRWorld = readW('lowerR');
  const thLWorld = readW('thighL'), shLWorld = readW('shinL');
  const thRWorld = readW('thighR'), shRWorld = readW('shinR');

  const tRot = b.torso.rotation();
  const torsoQ = new THREE.Quaternion(tRot.x, tRot.y, tRot.z, tRot.w);
  const pRot = b.pelvis.rotation();
  const pelvisQ = new THREE.Quaternion(pRot.x, pRot.y, pRot.z, pRot.w);

  // Keep the floating source-style head visibly detached during tumbles.
  // Rapier's spherical neck joint is intentionally loose for the floppy
  // silhouette, but it can let the head center pass inside the torso during
  // a fast spin. Preserve the physical tumble while keeping the rendered
  // head at a readable minimum gap from the chest.
  const headDelta = hWorld.clone().sub(tWorld);
  const headGap = headDelta.length();
  // The torso shell reaches roughly .36m from its center and the head shell
  // is about .15m in radius. A .54m center gap keeps the glossy pieces visibly
  // separate through fast spins instead of letting their shells kiss.
  if (headGap < .54) {
    const fallback = headGap > .0001 ? headDelta.normalize() : v(0, 1, 0).applyQuaternion(torsoQ).normalize();
    hWorld.copy(tWorld).addScaledVector(fallback, .54);
  }

  // Track the real simulated torso position in world XZ and height.
  a.x = tWorld.x;
  a.z = tWorld.z;
  a.y = Math.max(0, tWorld.y - RIG.torsoY);
  const linv = b.torso.linvel();
  a.vx = linv.x; a.vy = linv.y; a.vz = linv.z;

  // Root sits on the floor directly beneath the real torso with identity rotation so all body world coords map cleanly.
  a.root.position.set(a.x, 0, a.z);
  a.root.rotation.set(0, 0, 0);
  const origin = v(a.x, 0, a.z);

  // World shoulder & hip anchors attached to real simulated torso & pelvis frames.
  const shL = v(-RIG.shoulderLocal.x, RIG.shoulderLocal.y, 0).applyQuaternion(torsoQ).add(tWorld);
  const shR = v(RIG.shoulderLocal.x, RIG.shoulderLocal.y, 0).applyQuaternion(torsoQ).add(tWorld);
  const hpL = v(-RIG.hipLocal.x, RIG.hipLocal.y, 0).applyQuaternion(pelvisQ).add(pWorld);
  const hpR = v(RIG.hipLocal.x, RIG.hipLocal.y, 0).applyQuaternion(pelvisQ).add(pWorld);

  // Mid joints (elbows/knees) and tips (hands/feet) derived from real Rapier limb bodies.
  const elbowL = uLWorld.clone().lerp(lLWorld, .45);
  const elbowR = uRWorld.clone().lerp(lRWorld, .45);
  const handL = extendTip(uLWorld, lLWorld, .14, v());
  const handR = extendTip(uRWorld, lRWorld, .14, v());
  const kneeL = thLWorld.clone().lerp(shLWorld, .48);
  const kneeR = thRWorld.clone().lerp(shRWorld, .48);
  const footL = extendTip(thLWorld, shLWorld, .14, v());
  const footR = extendTip(thRWorld, shRWorld, .14, v());

  // Rest the drawn body on the floor (y = -.03): keep each limb point one shell radius above it.
  const rest = (radius, ...points) => { for (const pt of points) pt.y = Math.max(radius * 1.22 - .03, pt.y); };
  rest(RIG.armR0, shL, shR); rest(RIG.armR1, elbowL, elbowR, handL, handR);
  rest(RIG.legR0, hpL, hpR); rest(RIG.legR1, kneeL, kneeR, footL, footR);

  const toL = wp => wp.clone().sub(origin);
  const tLocal = toL(tWorld);
  // How far the pear torso reaches below its centre at this tilt, from its widest rings.
  const down = v(0, -1, 0).applyQuaternion(torsoQ.clone().invert()), side = Math.hypot(down.x * 1.22, down.z * 1.05);
  let reach = 0;
  for (const [r, y] of [[.164, -.325], [.182, -.25], [.18, -.13], [.144, .15], [.088, .32], [0, .36]]) reach = Math.max(reach, r * side + y * 1.09 * down.y);
  tLocal.y = Math.max(reach - .03, tLocal.y);
  const hLocal = toL(hWorld);
  hLocal.y = Math.max(.165, hLocal.y);

  p.torso.position.copy(tLocal);
  p.torso.quaternion.copy(torsoQ);
  p.torsoShell.position.copy(tLocal);
  p.torsoShell.quaternion.copy(torsoQ);
  p.head.position.copy(hLocal);
  p.headShell.position.copy(hLocal);

  updateNoodleLimb(p.armL, toL(shL), toL(elbowL), toL(handL), RIG.armR0, RIG.armR1);
  updateNoodleLimb(p.armR, toL(shR), toL(elbowR), toL(handR), RIG.armR0, RIG.armR1);
  updateNoodleLimb(p.legL, toL(hpL), toL(kneeL), toL(footL), RIG.legR0, RIG.legR1);
  updateNoodleLimb(p.legR, toL(hpR), toL(kneeR), toL(footR), RIG.legR0, RIG.legR1);

  // Store world points for smooth recovery blend once ragdoll settles.
  // Keep the saved head above the same floor guard used for the active draw.
  hWorld.y = Math.max(.165, hWorld.y);
  p.ragdollLast = {
    torso: tLocal.clone().add(origin),
    head: hWorld.clone(),
    armL: [shL, elbowL, handL],
    armR: [shR, elbowR, handR],
    legL: [hpL, kneeL, footL],
    legR: [hpR, kneeR, footR]
  };
}

// Frutiger Aero training hall, with an open sky and saturated glass architecture.
const floor = new THREE.Mesh(new THREE.PlaneGeometry(36, 30), floorMat); floor.rotation.x = -Math.PI / 2; floor.position.y = -.03; floor.receiveShadow = true; scene.add(floor);
box([36, .08, .09], [0, .03, -14.5], courtLineMat); box([36, .08, .09], [0, .03, 14.5], courtLineMat); box([.09, .08, 29], [-17.5, .03, 0], courtLineMat); box([.09, .08, 29], [17.5, .03, 0], courtLineMat);
box([20, .045, .075], [0, .04, -7.2], courtLineMat); box([20, .045, .075], [0, .04, 7.2], courtLineMat); box([.075, .045, 14.4], [-10, .04, 0], courtLineMat); box([.075, .045, 14.4], [10, .04, 0], courtLineMat); box([20, .045, .05], [0, .04, 0], new THREE.MeshBasicMaterial({ color: 0x99ffff, transparent: true, opacity: .52 }));
// Blue glass walls and roof framing. Grouped so the open-air maps can hide them.
// Sun Deck hall after the AEROSET key art: a seamed cobalt deck on grey girders, boxed lights, a few
// open roof panels, white glazing bars and a tiled lower wall. Repeated parts are instanced, so the
// structure stays at about a dozen draw calls. Nothing here collides, casts shadows or moves.
const hall = new THREE.Group(), hallFrames = new THREE.Group(); scene.add(hall, hallFrames);
box([36, 12, .08], [0, 6, 14.5], glassMat, hall); box([36, 12, .08], [0, 6, -14.5], glassMat, hall); box([.08, 12, 29], [-17.5, 6, 0], glassMat, hall); box([.08, 12, 29], [17.5, 6, 0], glassMat, hall);
// Inner court glass apron keeps the parkour lane visually attached to the playable walls.
for (const side of [-1, 1]) { box([.045, 9.2, 21.5], [side * 12.65, 4.6, 0], glassMat, hall); }
{
  // Baked face shading: undersides catch the floor light, sides fall off.
  const unit = new THREE.BoxGeometry(1, 1, 1), shade = [];
  for (const s of [.84, .84, .55, 1, .76, .76]) for (let i = 0; i < 4; i++) shade.push(s, s, s);
  unit.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
  const slot = new THREE.Object3D();
  const instances = (geometry, material, list) => {
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach(([x, y, z, w = 1, h = 1, d = 1, rz = 0], i) => { slot.position.set(x, y, z); slot.rotation.set(0, 0, rz); slot.scale.set(w, h, d); slot.updateMatrix(); mesh.setMatrixAt(i, slot.matrix); });
    mesh.frustumCulled = false; hall.add(mesh); return mesh;
  };
  const bars = (color, list) => instances(unit, new THREE.MeshBasicMaterial({ color, vertexColors: true }), list);
  const paint = (w, h, draw) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  };
  const steps = (from, to, by) => { const out = []; for (let v = from; v <= to + 1e-6; v += by) out.push(v); return out; };
  const girderZ = steps(-12, 12, 4), lights = [];
  steps(-10, 10, 4).forEach((z, row) => (row % 2 ? [-10, 0, 10] : [-5, 5]).forEach(x => lights.push([x, z])));

  // Roof deck: 28 px per metre. Seams, uneven panel tone, light pools and open sky panels are painted in.
  const px = 28, skylights = [[-13, -4], [-3, -8], [7, -4], [-8, 4], [3, 4], [13, 4], [-3, 12], [9, 12], [-13, 12]];
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(36, 29), new THREE.MeshBasicMaterial({ map: paint(36 * px, 29 * px, (g, w, h) => {
    let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const at = (x, z) => [(x + 18) * px, (z + 14.5) * px];
    g.fillStyle = '#0a3da0'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < 36; x++) for (let z = -14; z < 15; z += 4) { g.fillStyle = `rgba(${rnd() < .5 ? '4,22,96' : '70,120,180'},${(.05 + rnd() * .13).toFixed(3)})`; const [a, b] = at(x - 18, z - 2); g.fillRect(a, b, px, 4 * px); }
    const pool = (x, z, r, c, o) => { const [a, b] = at(x, z), q = g.createRadialGradient(a, b, 0, a, b, r * px); q.addColorStop(0, `rgba(${c},${o})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(a - r * px, b - r * px, 2 * r * px, 2 * r * px); };
    for (const [x, z] of lights) pool(x, z, 4.2, '96,146,196', .42);
    for (const x of [-18, 18]) for (const z of steps(-12, 12, 6)) pool(x, z, 7, '96,150,200', .26);
    for (let x = 0; x <= 36; x++) { g.fillStyle = 'rgba(3,18,78,.72)'; g.fillRect(x * px - 1, 0, 2, h); g.fillStyle = 'rgba(128,176,226,.22)'; g.fillRect(x * px + 1, 0, 1, h); }
    for (const [x, z] of skylights) for (let i = 0; i < 2; i++) { const [a, b] = at(x - 1 + i, z - 1.7), q = g.createLinearGradient(0, b, 0, b + 3.4 * px); q.addColorStop(0, '#0f63cb'); q.addColorStop(.6, '#2f93ea'); q.addColorStop(1, '#a9dcff'); g.fillStyle = '#06205c'; g.fillRect(a, b, px, 3.4 * px); g.fillStyle = q; g.fillRect(a + 2, b + 2, px - 4, 3.4 * px - 4); }
  }) }));
  deck.rotation.x = Math.PI / 2; deck.scale.y = -1; deck.material.side = THREE.DoubleSide; deck.position.y = 11.9; hall.add(deck);

  bars(0x5b84b4, [...girderZ.map(z => [0, 11.16, z, 35.6, .07, .40]), ...[-1, 1].flatMap(s => girderZ.map(z => [s * 16.35, 10.36, z, 2.34, .12, .14, s * .78]))]);
  bars(0x2c5596, girderZ.map(z => [0, 11.46, z, 35.6, .56, .09]));
  bars(0x1c4590, [...steps(-16, 16, 2).map(x => [x, 11.76, 0, .10, .18, 28.8]), ...[-8.7, 8.7].map(x => [x, 11.24, 0, .13, .13, 28.8])]);

  // Boxed lights: raised frame, three tubes on a pale reflector, one soft glow card each.
  const down = new THREE.PlaneGeometry(1, 1); down.rotateX(Math.PI / 2);
  bars(0xd3e2f2, lights.flatMap(([x, z]) => [[x, 10.94, z - .48, 2.7, .20, .10], [x, 10.94, z + .48, 2.7, .20, .10], [x - 1.3, 10.94, z, .10, .20, .86], [x + 1.3, 10.94, z, .10, .20, .86], [x, 11.06, z, 2.7, .05, 1.0]]));
  const tubes = paint(128, 48, (g, w, h) => { g.fillStyle = '#bcd6f2'; g.fillRect(0, 0, w, h); for (let i = 0; i < 3; i++) { g.fillStyle = '#ffffff'; g.fillRect(4, 3 + i * 15, w - 8, 12); g.fillStyle = '#7fa3cd'; g.fillRect(0, 15.5 + i * 15, w, 1.5); } });
  instances(down, new THREE.MeshBasicMaterial({ map: tubes, toneMapped: false }), lights.map(([x, z]) => [x, 10.97, z, 2.5, 1, .86]));
  instances(down, new THREE.MeshBasicMaterial({ map: aeroStreakTexture, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), lights.map(([x, z]) => [x, 10.80, z, 5.2, 1, 3.0]));

  // Glazing bars over the tiled lower wall. The side walls are tiled up to the gallery.
  const ends = [-14.36, 14.36], sides = [-17.36, 17.36], END_TOP = 2.4, SIDE_TOP = 5.05;
  bars(0xe6f3ff, [
    ...ends.flatMap(z => [...steps(-16, 16, 2).map(x => [x, (END_TOP + 11.88) / 2, z, .07, 11.88 - END_TOP, .06]), ...[END_TOP, 5.2, 8, 10.8, 11.84].map(y => [0, y, z, 35, .07, .07])]),
    ...sides.flatMap(x => [...steps(-14, 14, 2).map(z => [x, (SIDE_TOP + 11.88) / 2, z, .06, 11.88 - SIDE_TOP, .07]), ...[8, 10.8, 11.84].map(y => [x, y, 0, .07, .07, 28.8])])
  ]);
  const wall = (metres, height, tile, base, line) => paint(metres * 56, Math.round(height * 56), (g, w, h) => {
    const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, base[0]); q.addColorStop(1, base[1]); g.fillStyle = q; g.fillRect(0, 0, w, h);
    g.fillStyle = line; for (let x = 0; x <= metres; x += tile) g.fillRect(x * 56 - 1.5, 0, 3, h); for (let y = height - .85; y > 0; y -= tile * .7) g.fillRect(0, y * 56, w, 3);
    const top = h - .85 * 56; g.fillStyle = '#b9d2e4'; g.fillRect(0, top, w, h - top); g.fillStyle = '#e6f5ff'; g.fillRect(0, top, w, 4);
    g.fillStyle = '#6f97bd'; g.font = 'italic 900 30px "Avenir Next", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let x = 3; x < metres; x += 6) g.fillText('S K Y S E T', x * 56, top + (h - top) * .55);
  });
  const endMat = new THREE.MeshBasicMaterial({ map: wall(35, END_TOP, 1.75, ['#8fc3dd', '#a9cfe2'], 'rgba(70,128,170,.55)') });
  const sideMat = new THREE.MeshBasicMaterial({ map: wall(29, SIDE_TOP, 1.8, ['#4a9fc6', '#5fb2d2'], 'rgba(20,84,132,.62)') });
  for (const z of ends) { const m = new THREE.Mesh(new THREE.PlaneGeometry(35, END_TOP), endMat); m.position.set(0, END_TOP / 2, z); m.rotation.y = z > 0 ? Math.PI : 0; hall.add(m); }
  for (const x of sides) { const m = new THREE.Mesh(new THREE.PlaneGeometry(29, SIDE_TOP), sideMat); m.position.set(x, SIDE_TOP / 2, 0); m.rotation.y = x > 0 ? -Math.PI / 2 : Math.PI / 2; hall.add(m); }

  // Gallery slab, fascia and balusters over the tiled walls.
  bars(0x7d9fc4, [-1, 1].flatMap(s => [[s * 16.6, 5.2, 0, 1.5, .12, 28.8], [s * 15.86, 5.12, 0, .07, .34, 28.8]]));
  bars(0xc6dcef, [-1, 1].flatMap(s => steps(-14, 14, 1).map(z => [s * 15.9, 5.72, z, .035, .96, .035])));
}
for (const side of [-1, 1]) for (const y of [5.75, 6.2]) box([.06, .06, 28.8], [side * 15.9, y, 0], whiteMat, hall);
// Ivy: a dense mat under the roof edge with strands hanging out of it. Unlit leaves in mixed light and dark greens.
const ivyLeaf = new THREE.BufferGeometry();
ivyLeaf.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -.40, -.36, .12, 0, -.46, -.04, .40, -.36, .12, 0, -1, .06], 3));
ivyLeaf.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 4, 3]);
const leaves = new THREE.InstancedMesh(ivyLeaf, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }), 7200); hall.add(leaves);
{ const m = new THREE.Object3D(), tint = new THREE.Color(); let seed = 7, n = 0; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const put = (x, y, z, size, light) => { if (n >= 7200) return; m.position.set(x, y, z); m.rotation.set((rnd() - .5) * 1.1, rnd() * 6.28, (rnd() - .5) * 1.5); m.scale.setScalar(size * (.8 + rnd() * .5)); m.updateMatrix(); leaves.setMatrixAt(n, m.matrix); leaves.setColorAt(n++, tint.setHSL(.285 + rnd() * .055, .82, light * (rnd() < .34 ? .42 : .72 + rnd() * .42))); };
  // x, z, width, and whether the wall runs along z
  for (const [x, z, w, side] of [[-15.2, 13.6, 3.4], [-10.2, 13.8, 2.8], [15.2, 13.6, 3.4], [10.8, 13.8, 2.8], [-16.6, 3, 3.2, 1], [16.6, -2, 3.2, 1]]) {
    const at = (a, y, d, size, light) => side ? put(x + d, y, z + a, size, light) : put(x + a, y, z + d, size, light);
    for (let i = 0; i < 420; i++) { const a = (rnd() + rnd() - 1) * w * .75, fall = rnd() * .95 * (1 - Math.abs(a) / w), d = (rnd() - .5) * .9; at(a, 11.75 - fall, d, .30, .20 + .20 * fall); }
    for (let k = 0; k < 17; k++) { const a0 = (rnd() - .5) * w * 1.15, d0 = (rnd() - .5) * .7, len = .9 + rnd() ** 1.5 * 4.2 * (1 - Math.abs(a0) / w * .7), sway = (rnd() - .5) * .5, ph = rnd() * 6; const count = Math.floor(len / .062);
      for (let i = 0; i < count; i++) { const t = i / count; at(a0 + sway * t + Math.sin(t * 5 + ph) * .07 + (i % 2 ? .055 : -.055), 11.5 - t * len, d0 + Math.cos(t * 4 + ph) * .05, .27 * (1 - t * .5), .24 + .16 * t); } } }
  leaves.count = n; leaves.instanceMatrix.needsUpdate = true; }
// One sky dome and one low-poly land ring surround every court. applyMap repaints
// the sky and reshapes the land, so each map is a place in every direction.
const WORLDS = {
  atrium: { sky: ['#0a3fb0', '#1273d2', '#74c8f4'], low: 0x3c9f3a, high: 0x9be05a, top: 6, height: (x, z) => 3 + 1.6 * Math.sin(x * .06 + 1) * Math.cos(z * .05) + 1.2 * Math.sin(x * .03 - z * .045) },
  pool: { sky: ['#1257d6', '#3fabff', '#b4e8ff'], low: 0x3fa535, high: 0x86d64a, top: 11, height: (x, z) => 5.5 + 3 * Math.sin(x * .07 + 1) * Math.cos(z * .06) + 2.2 * Math.sin(x * .045 - z * .05) },
  beach: { sky: ['#0968d4', '#32c8ec', '#d8fbff'], low: 0xe8c37b, high: 0x8ce6b1, top: .35, height: (x, z) => .12 + .08 * Math.sin(x * .06) * Math.cos(z * .05) + .05 * Math.sin(x * .025 + z * .04) },
  skyrail: { sky: ['#03051c', '#10154f', '#3b3aa0'], low: 0x141a52, high: 0x4a4fae, top: 20, height: (x, z) => Math.max(0, Math.hypot(x, z) - 52) * .32 * (.75 + .6 * Math.sin(x * .19 + z * .07) * Math.sin(z * .23 - x * .05)) },
  arcade: { sky: ['#f26a12', '#ff9a2e', '#ffd9a0'], low: 0xffb765, high: 0xffd9a8, top: 9, height: (x, z) => 3.4 + 2.6 * Math.sin(x * .05 + 2) * Math.cos(z * .055) }
};
const skyCanvas = document.createElement('canvas'); skyCanvas.width = 2048; skyCanvas.height = 512;
const skyCtx = skyCanvas.getContext('2d');
const skyTexture = new THREE.CanvasTexture(skyCanvas); skyTexture.colorSpace = THREE.SRGBColorSpace; skyTexture.wrapS = THREE.RepeatWrapping;
scene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ map: skyTexture, side: THREE.BackSide, fog: false, toneMapped: false })));
// A low, unlit horizon skirt closes the lower side/rear seam when the over-shoulder camera turns.
// It has no collider, writes no depth, and stays behind the court dressing.
const horizonSkirt = new THREE.Mesh(new THREE.CylinderGeometry(99.5, 99.5, 60, 48, 1, true), new THREE.MeshBasicMaterial({ color: 0x8bd8ff, side: THREE.BackSide, fog: false, toneMapped: false, depthWrite: false }));
horizonSkirt.position.y = -27; horizonSkirt.renderOrder = -2; scene.add(horizonSkirt);
const land = new THREE.Mesh(new THREE.RingGeometry(14, 100, 96, 18), new THREE.MeshLambertMaterial({ vertexColors: true })); land.rotation.x = -Math.PI / 2; land.position.y = -.08; scene.add(land);
land.geometry.setAttribute('color', land.geometry.attributes.normal.clone());
function redrawLand(mapId) {
  const { low, high, top, height } = WORLDS[mapId], { position, color } = land.geometry.attributes;
  const a = new THREE.Color(low), b = new THREE.Color(high), c = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = -position.getY(i), h = height(x, z) * clamp((Math.hypot(x, z) - 24) / 36, 0, 1);
    c.lerpColors(a, b, clamp(h / top, 0, 1)); color.setXYZ(i, c.r, c.g, c.b); position.setZ(i, h);
  }
  position.needsUpdate = color.needsUpdate = true; land.geometry.computeVertexNormals();
}
// Canvas bottom is the horizon and 5.7 px is one degree, both ways.
// One sun per sky. The soft halo is the sun on the day maps; Solar Matrix keeps
// its painted disc with the halo centred on it. 80 m keeps the glow far enough
// away that it does not slide as you strafe, and clear of the 100 m sky dome.
const SUN_SPOT = { day: [354, 407], arcade: [320, 400] };
function placeSunHalo(mapId) {
  const [sx, sy] = SUN_SPOT[mapId] || SUN_SPOT.day, phi = sx / 1024 * Math.PI, theta = sy / 1024 * Math.PI;
  sunHalo.position.set(-Math.cos(phi) * Math.sin(theta) * 80, Math.cos(theta) * 80, Math.sin(phi) * Math.sin(theta) * 80);
  sunHalo.scale.set(37, 25, 1);
}
function redrawSky(mapId) {
  const ctx = skyCtx, g = ctx.createLinearGradient(0, 0, 0, 512);
  WORLDS[mapId].sky.forEach((stop, i) => g.addColorStop([0, .62, 1][i], stop));
  ctx.fillStyle = g; ctx.fillRect(0, 0, 2048, 512);
  if (mapId === 'skyrail') {
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    for (let i = 0; i < 300; i++) ctx.fillRect((i * 137.5) % 2048, (i * 83.3) % 470, i % 5 ? 1 : 2, i % 5 ? 1 : 2);
  } else {
    if (mapId === 'arcade') {
      const [sx, sy] = SUN_SPOT.arcade, sr = 30;
      ctx.fillStyle = 'rgba(255,249,218,.22)'; ctx.beginPath(); ctx.arc(sx, sy, sr * 1.7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fffbe6'; ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
    }
    const cloudCore = mapId === 'arcade' ? '255,236,205' : '255,255,255';
    const flat = mapId === 'pool' ? .62 : .24;
    for (const half of [0, 1024]) for (const [x, y, s] of [[90, 425, 30], [330, 395, 38], [470, 445, 20], [610, 340, 26], [770, 430, 34], [930, 370, 28]]) {
      // Radial fade on each cloud cluster removes the hard cartoon scallop and
      // gives the horizon the soft photographic roll seen through the reels.
      const cloudGradient = ctx.createRadialGradient(half + x, y, 2, half + x, y, s * 3.2);
      cloudGradient.addColorStop(0, `rgba(${cloudCore},.42)`);
      cloudGradient.addColorStop(.5, `rgba(${cloudCore},.20)`);
      cloudGradient.addColorStop(1, `rgba(${cloudCore},0)`);
      ctx.fillStyle = cloudGradient;
      ctx.beginPath();
      for (let i = -3; i <= 3; i++) ctx.ellipse(half + x + i * s * .62, y - (3 - Math.abs(i)) * s * .2 * flat, s * (1 - Math.abs(i) * .2), s * (1 - Math.abs(i) * .2) * flat, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (mapId === 'atrium') {
      // A soft cloud-sea band gives the glass hall the layered horizon seen in
      // the reels instead of a single flat green dome behind the court.
      ctx.fillStyle = 'rgba(255,255,255,.18)';
      for (const [y, w, h] of [[286, 150, 18], [316, 110, 14], [350, 180, 22]]) {
        ctx.beginPath(); ctx.ellipse(1024, y, w, h, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(182,255,255,.22)'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(0, 448); ctx.quadraticCurveTo(512, 414, 1024, 448); ctx.quadraticCurveTo(1536, 482, 2048, 444); ctx.stroke();
    }
  }
  skyTexture.needsUpdate = true;
}
function redrawFloor(mapId) {
  const ctx = floorCtx;
  ctx.clearRect(0, 0, floorCanvas.width, floorCanvas.height);
  const hex = n => `#${n.toString(16).padStart(6, '0')}`;
  ctx.fillStyle = hex(MAPS[mapId]?.floor ?? MAPS.atrium.floor); ctx.fillRect(0, 0, 512, 512);
  if (mapId === 'pool') {
    // Bliss Meadow should read as wind-swept grass. The old concentric cyan
    // rings read like a tiled swimming pool and fought the white court lines.
    ctx.fillStyle = '#1f5f12'; ctx.fillRect(0, 0, 512, 512);
    let grassSeed = 7; const grassRand = () => (grassSeed = grassSeed * 16807 % 2147483647) / 2147483647;
    ctx.fillStyle = 'rgba(110,190,60,.10)'; ctx.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 9000; i++) {
      const x = grassRand() * 512, y = grassRand() * 512, h = 6 + grassRand() * 12, tint = grassRand();
      ctx.strokeStyle = tint < .45 ? 'rgba(8,40,6,.5)' : tint < .86 ? 'rgba(74,146,38,.5)' : 'rgba(150,206,88,.42)';
      ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (grassRand() - .5) * 6, y - h); ctx.stroke();
    }
  } else if (mapId === 'beach') {
    // Tideglass uses soft sculpted sand with small wind marks. Broad painted
    // teal stripes made the court look like a texture card instead of a coast.
    ctx.fillStyle = '#c99f5f'; ctx.fillRect(0, 0, 512, 512);
    let sandSeed = 11; const sandRand = () => (sandSeed = sandSeed * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 240; i++) {
      const x = sandRand() * 512, y = sandRand() * 512, w = 50 + sandRand() * 110, b = 6 + sandRand() * 14, q = (sandRand() - .5) * 10;
      ctx.strokeStyle = sandRand() < .55 ? 'rgba(140,88,40,.22)' : 'rgba(255,234,190,.30)'; ctx.lineWidth = 2 + sandRand() * 4;
      for (const ox of [0, -512]) { ctx.beginPath(); ctx.moveTo(x + ox, y); ctx.quadraticCurveTo(x + ox + w / 2, y - b, x + ox + w, y + q); ctx.stroke(); }
    }
    for (let i = 0; i < 6000; i++) { ctx.fillStyle = sandRand() < .5 ? 'rgba(110,70,32,.24)' : 'rgba(255,242,210,.30)'; ctx.fillRect(sandRand() * 512, sandRand() * 512, 1, 1); }
  } else if (mapId === 'skyrail') {
    ctx.strokeStyle = 'rgba(137,213,255,.30)'; ctx.lineWidth = 3;
    for (let i = 0; i <= 512; i += 32) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke(); }
  } else if (mapId === 'arcade') {
    // Solar Matrix keeps the source's luminous pale floor under the amber sky.
    ctx.fillStyle = 'rgba(226,248,255,.48)'; ctx.fillRect(0, 0, 512, 512);
    const tile = 64; for (let y = 0; y < 512; y += tile) for (let x = 0; x < 512; x += tile) if (((x / tile) + (y / tile)) % 2 === 0) { ctx.fillStyle = 'rgba(255,223,152,.25)'; ctx.fillRect(x, y, tile, tile); }
    ctx.strokeStyle = 'rgba(255,255,255,.62)'; ctx.lineWidth = 3; for (let i = 0; i <= 512; i += tile) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke(); }
  } else {
    ctx.strokeStyle = 'rgba(175,255,255,.05)'; ctx.lineWidth = 5;
    for (let i = -120; i < 620; i += 72) { ctx.beginPath(); ctx.moveTo(i, 512); ctx.quadraticCurveTo(i + 80, 360, i + 160, 0); ctx.stroke(); }
  }
  floorTexture.repeat.set(mapId === 'pool' ? 8 : mapId === 'beach' ? 5 : 1.4, mapId === 'pool' ? 6.7 : mapId === 'beach' ? 4.2 : 1.1);
  floorTexture.anisotropy = 8;
  floorTexture.needsUpdate = true;
}
const floorCanvas = document.createElement('canvas'); floorCanvas.width = 512; floorCanvas.height = 512;
const floorCtx = floorCanvas.getContext('2d');
const floorTexture = new THREE.CanvasTexture(floorCanvas); floorTexture.colorSpace = THREE.SRGBColorSpace; floorTexture.wrapS = THREE.RepeatWrapping; floorTexture.wrapT = THREE.RepeatWrapping; floorTexture.repeat.set(1.4, 1.1);
floorMat.map = floorTexture; floorMat.bumpMap = floorTexture; floorMat.bumpScale = .045; floorMat.needsUpdate = true;
const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .68 });
const cloudGroups = [];
for (const [x, y, s] of [[-12, 6.3, 1.3], [-5, 4.8, .8], [4, 6.2, 1.4], [12, 5.2, .9]]) { const c = new THREE.Group(); c.position.set(x, y, 14.33); for (let i = 0; i < 4; i++) { const q = new THREE.Mesh(new THREE.SphereGeometry(s * (.6 + i * .12), 12, 8), cloudMat); q.position.set((i - 1.5) * s * .7, Math.sin(i) * .13, 0); c.add(q); } scene.add(c); cloudGroups.push(c); }
const hill = new THREE.Mesh(new THREE.SphereGeometry(12, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x43b74a })); hill.scale.set(1, .14, .25); hill.position.set(0, .05, 14.28); scene.add(hill);
const aeroBubbles = [];
const bubbleGeometry = new THREE.SphereGeometry(1, 28, 20);
const bubbleSkin = () => { const m = new THREE.MeshBasicMaterial({ color: 0xe8ffff, transparent: true, opacity: .24, depthWrite: false }); m.onBeforeCompile = shader => {
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRimN; varying vec3 vRimV;').replace('#include <project_vertex>', '#include <project_vertex>\nvRimN = normalMatrix * normal; vRimV = -mvPosition.xyz;');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRimN; varying vec3 vRimV;').replace('#include <opaque_fragment>', `#include <opaque_fragment>
vec3 rn = normalize(vRimN); float rim = 1.0 - abs(dot(rn, normalize(vRimV))), glint = smoothstep(.955, .985, dot(rn, normalize(vec3(-.45, .62, .64))));
gl_FragColor.a = min(1.0, (.10 + smoothstep(.45, .95, rim) * 3.0 + glint * 3.2) * opacity);`);
}; return m; };
for (let i = 0; i < 26; i++) { const bubbleSize = i % 6 === 0 ? .22 : .08 + (i % 4) * .035; const b = new THREE.Mesh(bubbleGeometry, bubbleSkin()); b.scale.setScalar(bubbleSize); b.position.set((Math.random() - .5) * 30, 1.2 + Math.random() * 8, -12 + Math.random() * 26); b.userData.phase = Math.random() * 6.28; b.userData.speed = .08 + Math.random() * .12; scene.add(b); aeroBubbles.push(b); }
const scoreCanvas = document.createElement('canvas'); scoreCanvas.width = 640; scoreCanvas.height = 170; const scoreCtx = scoreCanvas.getContext('2d');
function paintWorldScore(you, cpu) {
  scoreCtx.clearRect(0, 0, 640, 170);
  scoreCtx.fillStyle = '#052367'; scoreCtx.fillRect(0, 0, 640, 170);
  scoreCtx.fillStyle = '#041a3c'; scoreCtx.fillRect(18, 18, 604, 134);
  scoreCtx.strokeStyle = '#7cf7ff'; scoreCtx.lineWidth = 8; scoreCtx.strokeRect(6, 6, 628, 158);
  scoreCtx.strokeStyle = '#3c8fca'; scoreCtx.lineWidth = 3; scoreCtx.beginPath(); scoreCtx.moveTo(320, 28); scoreCtx.lineTo(320, 142); scoreCtx.stroke();
  scoreCtx.font = '900 82px ui-monospace, monospace'; scoreCtx.textAlign = 'center';
  scoreCtx.fillStyle = '#d6fffa'; scoreCtx.shadowColor = '#19e6d0'; scoreCtx.shadowBlur = 18; scoreCtx.fillText(String(you).padStart(2, '0'), 210, 112);
  scoreCtx.fillText(String(cpu).padStart(2, '0'), 430, 112); scoreCtx.shadowBlur = 0;
}
paintWorldScore(0, 0); const scoreTexture = new THREE.CanvasTexture(scoreCanvas); scoreTexture.colorSpace = THREE.SRGBColorSpace; const scorePanel = new THREE.Mesh(new THREE.PlaneGeometry(6.1, 1.62), new THREE.MeshBasicMaterial({ map: scoreTexture, transparent: true, toneMapped: false, side: THREE.DoubleSide })); scorePanel.position.set(0, 8.72, 14.32); scorePanel.rotation.y = Math.PI; hall.add(scorePanel);
for (const x of [-2.6, 2.6]) box([.14, 9, .14], [x, 4.5, 14.45], frameMat, hall);
let worldScoreKey = '';
function updateWorldScore() {
  if (!scoreCtx || !scoreTexture) return;
  const nextKey = `${state.scoreYou}:${state.scoreCpu}`;
  if (nextKey === worldScoreKey) return;
  worldScoreKey = nextKey;
  paintWorldScore(state.scoreYou, state.scoreCpu); scoreTexture.needsUpdate = true;
}
// AERO trick course accents. Cyan wall rails and floating hoops make the glass hall read as a playable movement space.
const trickCourse = new THREE.Group(); hall.add(trickCourse);
const railMat = new THREE.MeshBasicMaterial({ color: 0x65f5ff, transparent: true, opacity: .42, depthWrite: false });
const railHotMat = new THREE.MeshBasicMaterial({ color: 0xfff06a, transparent: true, opacity: .68, depthWrite: false });
for (const side of [-1, 1]) {
  const x = side * 12.15;
  for (const z of [-9.2, -6.0, -2.8, .8, 4.4, 8.0]) {
    box([.045, 3.6, .07], [x, 2.0, z], railMat, trickCourse);
    const marker = box([.10, .045, .55], [x - side * .025, 2.85, z], railHotMat, trickCourse);
    marker.rotation.y = Math.PI * .5;
  }
}
const trickHoops = [];
for (const [x, y, z, color] of [[-7.8, 3.6, -1.8, 0x8efaff], [7.6, 4.3, 2.4, 0xfff06a], [0, 5.2, 6.1, 0xff82c5]]) {
  const hoop = torus(.58, .045, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .38, depthWrite: false }), trickCourse);
  hoop.position.set(x, y, z);
  hoop.rotation.y = Math.PI * .5;
  hoop.userData.hit = false; trickHoops.push(hoop);
}
trickHoops.forEach(hoop => { hoop.visible = false; });

// Map variants keep the same readable AEROSET court footprint while changing
// the colour grade, set dressing and one restrained flight rule.
const mapSetGroup = new THREE.Group(); scene.add(mapSetGroup);
const mapSetCache = new Map();
function applyMap(mapId = 'atrium') {
  const cfg = MAPS[mapId] || MAPS.atrium;
  state.map = mapId in MAPS ? mapId : 'atrium';
  floorMat.color.setHex(0xffffff); frameMat.color.setHex(cfg.frame); glassMat.color.setHex(cfg.glass);
  // The reference hall reads as cobalt glass first, with the sky and plants
  // visible through it. Give the enclosed court a slightly denser blue pane
  // while keeping the open maps airy.
  glassMat.opacity = state.map === 'atrium' ? .11 : .07;
  // Solar Matrix has a bright cyan floor, so its court geometry needs the
  // source-style cobalt edge contrast to survive the bloom and landing rings.
  // Tideglass uses warm white/turquoise court marks like the reels. Keeping
  // the deep arcade blue here made the near baseline read as a dark bar at the
  // bottom of the over-shoulder viewport.
  courtLineMat.color.setHex(state.map === 'arcade' ? 0x16458f : state.map === 'beach' ? 0xfff1bd : 0xe9ffff);
  courtLineMat.emissive.copy(courtLineMat.color); // glow in the line's own color, so Solar Matrix keeps its dark lines
  scene.background.setHex(cfg.bg); scene.fog.color.set(WORLDS[state.map].sky[2]); scene.fog.near = 45; scene.fog.far = 135; horizonSkirt.material.color.set(WORLDS[state.map].sky[2]);
  redrawSky(state.map); redrawLand(state.map); redrawFloor(state.map);
  hill.material.color.setHex(state.map === 'pool' ? 0x3bd8a1 : state.map === 'beach' ? 0x55c98c : state.map === 'arcade' ? 0x7f54c8 : 0x4cc56b);
  // Sun Deck is the glass hall. The other three courts are open places.
  hall.visible = hallFrames.visible = state.map === 'atrium';
  sun.intensity = state.map === 'skyrail' ? 1.1 : 4.4;
  // The painted horizon already carries the source-like clouds and green
  // horizon. Hide the stacked sphere placeholders so the silhouette stays
  // airy instead of reading as debug dressing.
  hill.visible = false;
  cloudGroups.forEach(c => { c.visible = false; });
  // Keep the additive atmosphere behind the court. Open maps get the warm
  // Frutiger sun and horizontal light streaks, while Skyrail keeps a restrained
  // cyan glint so the night palette stays deep instead of washing out.
  aeroGlowGroup.visible = true; placeSunHalo(state.map);
  sunHalo.material.color.setHex(state.map === 'skyrail' ? 0x6e7dff : state.map === 'arcade' ? 0xffc26c : 0xfff3bd);
  sunHalo.material.opacity = state.map === 'skyrail' ? .16 : state.map === 'beach' ? .72 : .58;
  aeroStreaks.forEach((streak, i) => {
    streak.material.color.setHex(state.map === 'skyrail' ? 0x8ea0ff : state.map === 'arcade' ? 0xffb36e : 0xcfffff);
    streak.material.opacity = state.map === 'skyrail' ? .08 : .18 + i * .025;
  });
  cyanLight.color.setHex(state.map === 'arcade' ? 0x7f8cff : 0x26dbff);
  pinkLight.color.setHex(state.map === 'pool' ? 0x55fff0 : 0xff4fa7);
  goldLight.color.setHex(state.map === 'skyrail' ? 0xfff06a : 0xffbb31);
  // Map dressing is built once and then reparented from a cache. Rebuilding
  // every mesh on a map click was the source of the cold 60–180 ms hitch that
  // could steal a serve beat after switching courts.
  const cachedSet = mapSetCache.get(state.map);
  mapSetGroup.clear();
  if (cachedSet) {
    mapSetGroup.add(cachedSet);
    if (ui.mapDetail) ui.mapDetail.textContent = `${cfg.title} · ${cfg.detail}`;
    document.querySelectorAll('.map-choice').forEach(button => button.classList.toggle('active', button.dataset.map === state.map));
    return;
  }
  const glow = color => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .72, depthWrite: false });
  if (state.map === 'atrium') {
    // Thick cobalt steel columns give the hall a real architectural rhythm.
    // They stay behind the play lanes and leave the scoreboard sightline open.
    const steelColumnMat = mat(0x6f9cc8, { roughness: .42, metalness: .12, clearcoat: .5, clearcoatRoughness: .2 });
    for (const x of [-12, -6, 6, 12]) {
      box([.26, 11.8, .30], [x, 5.9, 14.22], steelColumnMat, mapSetGroup);
      box([.26, 11.8, .30], [x, 5.9, -14.22], steelColumnMat, mapSetGroup);
    }
    for (const z of [-10, -5, 0, 5, 10]) {
      box([.30, 11.8, .26], [-17.22, 5.9, z], steelColumnMat, mapSetGroup);
      box([.30, 11.8, .26], [17.22, 5.9, z], steelColumnMat, mapSetGroup);
    }
    // Frutiger Aero perimeter glazing. These waist-high balustrades and cyan
    // mullions give the Sun Deck a real architectural edge in the over-shoulder
    // camera instead of a flat blue wall behind the players.
    const balusterGlass = new THREE.MeshPhysicalMaterial({ color: 0x9cf7ff, transparent: true, opacity: .18, roughness: .04, metalness: .08, clearcoat: .9, depthWrite: false, side: THREE.DoubleSide });
    for (const side of [-1, 1]) {
      const rail = box([.06, .06, 25.5], [side * 12.52, 2.38, 0], glow(0xbfffff), mapSetGroup); rail.material.opacity = .72;
      const glassRail = box([.045, 1.28, 25.5], [side * 12.52, 1.72, 0], balusterGlass, mapSetGroup);
      for (const z of [-12, -8, -4, 0, 4, 8, 12]) {
        const post = box([.08, 2.45, .08], [side * 12.52, 1.27, z], glow(0x5eefff), mapSetGroup); post.material.opacity = .78;
      }
    }
    // A shallow physical cloud band sits just beyond the glass wall. This is
    // visible from the court camera where a texture-only sky longitude can be
    // hidden by the hall's green horizon mesh.
    const cloudBand = new THREE.Group();
    [[-12.5, 5.3, 1.25], [-5.2, 4.7, .85], [1.8, 5.6, 1.1], [8.4, 4.9, 1.35], [15, 5.7, .95], [-1.6, 8.3, .7], [11.8, 8.7, .8]].forEach(([x, y, k], i) => {
      const cloud = new THREE.Sprite(new THREE.SpriteMaterial({ map: cumulusTexture(11 + i * 37), transparent: true, opacity: .94, depthWrite: false, fog: false, toneMapped: false }));
      cloud.scale.set(5.6 * k, 2.8 * k, 1); cloud.position.set(x, y, 18.4 + i * .05); cloudBand.add(cloud);
    });
    mapSetGroup.add(cloudBand);
  } else if (state.map === 'pool') {
    const meadowMat = mat(0x52d987, { roughness: .82, clearcoat: .08, transparent: true, opacity: .76 });
    for (const side of [-1, 1]) {
      const meadow = box([3.1, .06, 28], [side * 14.35, .05, 0], meadowMat, mapSetGroup);
      meadow.rotation.y = side * .018;
    }
    const lilyMat = new THREE.MeshBasicMaterial({ color: 0xb4ffe0, transparent: true, opacity: .42, depthWrite: false });
    for (const [x, z, s] of [[-13.6, -8.5, .9], [13.4, -3.2, .66], [-14.0, 2.8, .74], [13.7, 8.1, .86]]) {
      const lily = new THREE.Mesh(new THREE.CircleGeometry(s, 24), lilyMat);
      lily.rotation.x = -Math.PI / 2; lily.position.set(x, .085, z); mapSetGroup.add(lily);
    }
    const meadowRippleMat = new THREE.MeshBasicMaterial({ color: 0x9dfff1, transparent: true, opacity: .16, depthWrite: false });
    for (const [x, z, sx, sz] of [[-12.7, -11.2, 1.8, .42], [12.8, -8.4, 1.4, .34], [-12.9, 1.4, 1.1, .28], [12.6, 8.8, 1.7, .38]]) {
      const ripple = new THREE.Mesh(new THREE.TorusGeometry(.55, .018, 6, 28), meadowRippleMat); ripple.rotation.x = -Math.PI / 2; ripple.scale.set(sx, sz, 1); ripple.position.set(x, .095, z); mapSetGroup.add(ripple);
    }
    for (const x of [-13.35, 13.35]) upright(box([.08, 2.8, .08], [x, 1.4, 0], glow(0x8efaff), mapSetGroup));
    // Bliss Meadow dressing stays outside the playable apron. It reads as a soft
    // living horizon without adding colliders or stealing the ball silhouette.
    const flowerMat = glow(0xfff6b8), petalMat = glow(0xff9bd3);
    for (const [x, z] of [[-14.6, -10],[-14.8,-5],[-14.5,2],[-14.7,8],[14.6,-8],[14.8,-2],[14.5,5],[14.7,10]]) {
      const flower = new THREE.Group(); flower.position.set(x, .12, z); const stem = new THREE.Mesh(new THREE.CylinderGeometry(.018,.025,.32,6), flowerMat); stem.position.y=.16; flower.add(stem);
      for (let i=0;i<5;i++){const petal=new THREE.Mesh(new THREE.SphereGeometry(.07,8,6),petalMat); petal.scale.set(.7,.28,1); petal.position.set(Math.cos(i*1.256)*.09,.34,Math.sin(i*1.256)*.09); flower.add(petal);} mapSetGroup.add(flower);
    }
    // Wind-swept grass is instanced outside the apron so the meadow has depth
    // without turning the court into a ring obstacle course.
    const grassBladeGeometry = new THREE.ConeGeometry(.045, .62, 4);
    const meadowGrass = new THREE.InstancedMesh(grassBladeGeometry, mat(0x2ea956, { roughness: .66, clearcoat: .12 }), 180);
    const grassMatrix = new THREE.Matrix4(), grassQuat = new THREE.Quaternion(), grassScale = new THREE.Vector3();
    for (let i = 0; i < 180; i++) {
      const side = i % 2 ? 1 : -1, x = side * (10.7 + (i * 1.37) % 4.1), z = -13.2 + (i * 2.17) % 27;
      grassQuat.setFromEuler(new THREE.Euler(0, (i * .73) % 6.28, side * (.06 + (i % 5) * .025)));
      grassScale.set(1, .72 + (i % 6) * .12, 1); grassMatrix.compose(new THREE.Vector3(x, .31 * grassScale.y, z), grassQuat, grassScale); meadowGrass.setMatrixAt(i, grassMatrix);
    }
    meadowGrass.instanceMatrix.needsUpdate = true; mapSetGroup.add(meadowGrass);
    // Dense reed tufts give Bliss Meadow a foreground edge and break up the
    // otherwise flat green apron without entering the playable footprint.
    const reedMat = mat(0x3bf0a0, { roughness: .58, clearcoat: .12 });
    for (const [x, z, lean] of [[-12.6,-8,-.18],[-12.75,-2,.12],[-12.55,5,-.1],[-12.7,11,.16],[12.6,-7,.14],[12.75,0,-.12],[12.55,6,.1],[12.7,11,-.16]]) {
      const tuft = new THREE.Group(); tuft.position.set(x, .06, z); mapSetGroup.add(tuft);
      for (let i = 0; i < 4; i++) { const blade = box([.035, .5 + (i % 2) * .18, .045], [(i - 1.5) * .08, .25, 0], reedMat, tuft); blade.rotation.z = lean + (i - 1.5) * .07; }
    }
    const grassMat = mat(0x2ea956, { roughness: .66, clearcoat: .16 });
    for (const [x, z, s] of [[-12.35, 8.6, 1.15], [12.35, 9.4, 1.0], [-11.9, 13.1, .85], [11.9, 13.4, .9]]) {
      const clump = new THREE.Group(); clump.position.set(x, .02, z); mapSetGroup.add(clump);
      for (let i = 0; i < 7; i++) {
        const angle = (i - 3) * .24 + (x < 0 ? -.08 : .08);
        const blade = box([.052 * s, (.78 + (i % 3) * .18) * s, .052 * s], [Math.sin(angle) * .20 * s, .40 * s, Math.cos(angle) * .12 * s], grassMat, clump);
        blade.rotation.z = -Math.sin(angle) * .42; blade.rotation.y = angle;
      }
    }
  } else if (state.map === 'beach') {
    const sandMat = mat(0xd4aa65, { roughness: .9, clearcoat: .04, transparent: true, opacity: .82 });
    for (const side of [-1, 1]) box([3.2, .05, 28], [side * 14.35, .05, 0], sandMat, mapSetGroup);
    // Long wet-sand glints catch the new additive sun streak and break the
    // side aprons into layered sculpted bands instead of a single flat card.
    const sandGlint = new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: .28, depthWrite: false });
    for (let i = 0; i < 10; i++) {
      const z = -12.4 + i * 2.65;
      const lineL = box([2.25 + (i % 3) * .42, .012, .028], [-14.35, .11, z], sandGlint, mapSetGroup);
      const lineR = box([2.25 + ((i + 1) % 3) * .42, .012, .028], [14.35, .11, z + .34], sandGlint, mapSetGroup);
      lineL.rotation.y = -.035 + (i % 2) * .02; lineR.rotation.y = .035 - (i % 2) * .02;
    }
    for (const x of [-13.7, 13.7]) {
      const palm = new THREE.Group(); palm.position.set(x, .1, 9.5); mapSetGroup.add(palm);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.15, .24, 3.8, 8), glow(0xa96e3b)); trunk.position.y = 1.9; trunk.rotation.z = x < 0 ? -.08 : .08; palm.add(trunk);
      const leafMat = mat(0x47d784, { roughness: .55, clearcoat: .14 });
      for (let i = 0; i < 6; i++) {
        const angle = i * Math.PI / 3;
        const points = [v(0, 3.8, 0), v(Math.cos(angle) * .62, 4.03, Math.sin(angle) * .62), v(Math.cos(angle) * 1.42, 3.78, Math.sin(angle) * 1.42)];
        const curve = new THREE.CatmullRomCurve3(points);
        const leaf = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, .075, 5, false), leafMat); palm.add(leaf);
        // Flat canopy cards catch the bright sky from the source reels and
        // keep the palm silhouette full at the gameplay camera distance.
        const card = new THREE.Mesh(new THREE.PlaneGeometry(1.25, .22), new THREE.MeshBasicMaterial({ color: 0x7af0a2, transparent: true, opacity: .28, side: THREE.DoubleSide, depthWrite: false }));
        card.position.set(Math.cos(angle) * .68, 3.92, Math.sin(angle) * .68); card.rotation.y = -angle; card.rotation.z = -.24; palm.add(card);
      }
    }
    // Low sculpted dunes and shell markers add depth to the sand map while
    // remaining outside the court lines and collision shell.
    const duneMat = glow(0xfff0b2);
    for (const [x, z, sx, sy] of [[-13.8,-8,3.2,.42],[-14.2,1,2.8,.34],[13.8,-5,3.0,.38],[14.0,6,3.4,.45]]) {
      const dune = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8), duneMat);
      dune.scale.set(sx, sy, 1.8); dune.position.set(x, sy * .55, z); dune.material.opacity = .48; mapSetGroup.add(dune);
    }
    for (const [x, z, s] of [[-12.6,-10,.36],[-12.9,4,.28],[12.6,-1,.34],[12.8,9,.25]]) {
      const shell = new THREE.Mesh(new THREE.SphereGeometry(s, 12, 8), glow(0xffb7db)); shell.scale.set(1.4,.3,1); shell.position.set(x,.16,z); mapSetGroup.add(shell);
    }
    const beachLit = mat(0xe4bd6c, { roughness: .76, clearcoat: .08 });
    // Low-poly shoreline shelves replace the old smooth hemispheres. The
    // stepped silhouettes look like sculpted sandbars and cliffs at distance,
    // while staying outside the playable court footprint.
    for (const [x, z, sx, sy, rot] of [[-8.8, 15.8, 4.4, 1.0, -.08], [8.8, 16.8, 3.8, .82, .12], [-4.5, 19.8, 3.0, .7, .05], [5.5, 21.2, 4.2, .92, -.1]]) {
      const shelf = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.18, 1, 7, 1, false, 0, Math.PI * 1.08), beachLit);
      shelf.scale.set(sx, sy, 1.65); shelf.position.set(x, .06, z); shelf.rotation.y = rot; shelf.rotation.z = (rot * .6); mapSetGroup.add(shelf);
      const lip = box([sx * 1.55, .08, .16], [x, .14, z - 1.35], glow(0xffefae), mapSetGroup); lip.rotation.y = rot; lip.material.opacity = .3;
    }
    const shoreMat = mat(0xe1b768, { roughness: .88, clearcoat: .05, transparent: true, opacity: .9 });
    box([29.5, .055, 1.7], [0, .08, -13.55], shoreMat, mapSetGroup);
    const tideLine = box([29.4, .025, .08], [0, .14, -12.72], glow(0x7ff5eb), mapSetGroup); tideLine.material.opacity = .42;
    const coastRippleMat = new THREE.MeshBasicMaterial({ color: 0x9cffff, transparent: true, opacity: .18, depthWrite: false });
    for (const [x, z, sx, sz] of [[-10.8, -10.8, 2.2, .42], [10.6, -8.9, 1.8, .34], [-11.6, 3.4, 1.4, .28], [11.5, 9.4, 2.0, .38]]) {
      const ripple = new THREE.Mesh(new THREE.TorusGeometry(.62, .02, 6, 30), coastRippleMat); ripple.rotation.x = -Math.PI / 2; ripple.scale.set(sx, sz, 1); ripple.position.set(x, .11, z); mapSetGroup.add(ripple);
    }
    const oceanMat = mat(0x31d8e6, { roughness: .18, clearcoat: .7, emissive: 0x0a8493, emissiveIntensity: .12 });
    const ocean = box([140, .06, 42], [0, .17, 37], oceanMat, mapSetGroup);
    const headlandMat = mat(0x49a96a, { roughness: .88, clearcoat: 0 });
    const headland = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.18, 1, 7), headlandMat);
    headland.scale.set(6.8, 2.25, 2.1); headland.position.set(-11.5, .02, 24.5); headland.rotation.y = .18; mapSetGroup.add(headland);
    const headlandStep = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.12, 1, 6), headlandMat);
    headlandStep.scale.set(4.2, 1.35, 1.45); headlandStep.position.set(-7.7, .02, 27.2); headlandStep.rotation.y = -.22; mapSetGroup.add(headlandStep);
  } else if (state.map === 'skyrail') {
    const hexMat = glow(0x9d8cff);
    for (const side of [-1, 1]) for (const y of [1.8, 4.4, 7.0]) for (const z of [-7.5, -2.5, 2.5, 7.5, 12.5]) {
      const panel = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, .035, 6), hexMat);
      panel.position.set(side * 18, y, z); panel.rotation.z = Math.PI / 2; mapSetGroup.add(panel);
    }
    for (const x of [-13.35, 13.35]) {
      for (const y of [2.4, 5.0, 7.6]) {
        const rail = box([.08, .06, 5.6], [x, y, 0], glow(0xfff06a), mapSetGroup);
        // The rail runs down the side wall. Rotating it would send it across
        // the net and make the parkour lane look like a collision bar.
      }
    }
    for (const [x, z] of [[-14.15, -4.0], [14.15, -1.0], [-14.15, 4.5], [14.15, 6.5]]) {
      const pylon = upright(box([.18, 6.8, .18], [x, 3.4, z], glow(0x8efaff), mapSetGroup));
      pylon.rotation.z = x < 0 ? -.08 : .08;
    }
    // Aurora curtains wrap the whole night sky. Additive colour fades to black at
    // the top edge, so the glow needs no texture.
    for (const [color, radius, start, sweep, y] of [[0x35ffb0, 82, -1.5, 3.4, 13], [0x7a6bff, 88, .6, 3.0, 20], [0x2fd0ff, 84, 2.6, 2.6, 12]]) {
      const curtain = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 1, 72, 1, true, start, sweep), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .75, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, fog: false }));
      const p = curtain.geometry.attributes.position, base = new THREE.Color(color); curtain.geometry.setAttribute('color', curtain.geometry.attributes.normal.clone());
      for (let i = 0; i < p.count; i++) {
        const a = start + (i % 73) / 72 * sweep, top = p.getY(i) > 0, pull = 1 - .09 * (1 + Math.sin(a * 7)), glowAmt = top ? 0 : (.55 + .45 * Math.sin(a * 13)) * Math.min(1, 3 * Math.sin((i % 73) / 72 * Math.PI));
        p.setXYZ(i, p.getX(i) * pull, y + Math.sin(a * 4) * 3 + (top ? 17 + Math.sin(a * 9) * 5 : 0), p.getZ(i) * pull); curtain.geometry.attributes.color.setXYZ(i, base.r * glowAmt, base.g * glowAmt, base.b * glowAmt);
      }
      curtain.renderOrder = -1; mapSetGroup.add(curtain); // Before the side glass, which writes depth.
    }
    // Large hex gates give Aurora a separate skyline at match distance.
    for (const [x, y, z, s] of [[-10.5, 5.2, 17.5, 2.1], [10.5, 5.8, 17.5, 1.8]]) {
      const gate = new THREE.Mesh(new THREE.TorusGeometry(1.25 * s, .1, 8, 6), glow(0x8efaff)); mapSetGroup.add(gate);
      gate.position.set(x, y, z); gate.rotation.z = Math.PI / 6;
      gate.material.opacity = .62;
    }
    for (const x of [-10.4, 10.4]) {
      const beam = box([.12, 8.8, .12], [x, 4.4, 10.9], glow(0xb29bff), mapSetGroup);
      beam.rotation.z = x < 0 ? -.12 : .12;
    }
  } else if (state.map === 'arcade') {
    const cubeMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xffe2c0, emissiveIntensity: .35 });
    for (const [x, z, size, levels] of [[-17, 27, 3.2, 4], [-7, 34, 3.6, 3], [6, 30, 3, 5], [18, 28, 3.6, 3], [-30, 8, 3.4, 4], [-27, -12, 3, 3], [30, 4, 3.4, 5], [28, -14, 3.2, 3]]) {
      for (let level = 0; level < levels; level++) {
        const cube = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), cubeMat);
        cube.position.set(x + Math.sin(level * 2.3 + x) * size * .22, size * (.5 + level), z); cube.rotation.y = level * .4 + x; mapSetGroup.add(cube);
      }
    }
    for (const z of [-8.5, -4.5, 0, 4.5, 8.5]) {
      box([20, .025, .045], [0, .065, z], glow(z % 9 === 0 ? 0xff70c2 : 0x8efaff), mapSetGroup);
    }
    for (const x of [-9.5, -4.75, 0, 4.75, 9.5]) {
      const arch = box([.06, 5.4, .06], [x, 2.7, 13.9], glow(0x8efaff), mapSetGroup);
      arch.rotation.z = Math.PI * .03;
    }
    // The sky dome already paints the sun. Pixel motes float behind the court.
    for(let i=0;i<18;i++){const mote=new THREE.Mesh(new THREE.BoxGeometry(.035,.035,.02),glow(i%2?0xff70c2:0x8efaff)); mote.position.set(-15+(i*1.73)%30,3.2+(i*1.11)%6,13.98); mapSetGroup.add(mote);}
    for (const x of [-9.8, 0, 9.8]) {
      const arch = torus(1.35, .11, glow(0x8efaff), mapSetGroup);
      arch.position.set(x, 4.1, 13.6); arch.scale.set(1.0, 1.35, 1.0);
      arch.material.opacity = .34;
    }
    for (const x of [-11.2, 11.2]) box([.34, 6.2, .34], [x, 3.1, 10.7], glow(0xffd77a), mapSetGroup);
  }
  // The dressing catches the directional sun and ground contact shadows. This
  // gives the open courts the layered depth visible in the reels instead of a
  // flat colour card behind the playable rectangle.
  mapSetGroup.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const builtSet = new THREE.Group();
  while (mapSetGroup.children.length) builtSet.add(mapSetGroup.children[0]);
  mapSetCache.set(state.map, builtSet);
  mapSetGroup.add(builtSet);
  if (ui.mapDetail) ui.mapDetail.textContent = `${cfg.title} · ${cfg.detail}`;
  document.querySelectorAll('.map-choice').forEach(button => button.classList.toggle('active', button.dataset.map === state.map));
}
// Net, top tape, posts.
for (const x of [-13.25, 13.25]) upright(box([.16, 3.4, .16], [x, 1.7, 0], whiteMat)); const netTape = box([26.5, .14, .14], [0, NET_TOP_Y, 0], mat(0xe9ffff, { roughness: .16, clearcoat: 1, transparent: true })), netCable = box([26.5, .07, .08], [0, .25, 0], cyanMat.clone());
// One textured mesh instead of 1px lines, so the net keeps its weight at every distance.
const netCanvas = document.createElement('canvas'); netCanvas.width = netCanvas.height = 64;
{ const g = netCanvas.getContext('2d'); g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.strokeRect(0, 0, 64, 64); }
const netTexture = new THREE.CanvasTexture(netCanvas); netTexture.wrapS = netTexture.wrapT = THREE.RepeatWrapping; netTexture.repeat.set(26.5 / .24, 3.12 / .24); netTexture.anisotropy = 8;
const netCurtain = new THREE.Mesh(new THREE.PlaneGeometry(26.5, 3.12), new THREE.MeshBasicMaterial({ color: 0xd2f6f8, map: netTexture, transparent: true, opacity: .70, side: THREE.DoubleSide, depthWrite: false }));
netCurtain.position.set(0, 1.81, .012); scene.add(netCurtain);

const particles = [];
// Reuse the heavy transient geometries. Per-hit materials still carry their
// own opacity and colour, while these immutable buffers stay resident.
const burstGeometry = new THREE.SphereGeometry(1, 7, 6);
const burstSpecialGeometry = new THREE.SphereGeometry(1, 8, 7);
const impactRingGeometry = new THREE.TorusGeometry(.28, .007, 6, 48);
const wallRippleGeometry = new THREE.TorusGeometry(.18, .018, 8, 24);
const burstMaterials = new Map(), ringMaterials = new Map();
function cachedBurstMaterial(color, special) {
  const key = `${color}:${special ? 1 : 0}`;
  let material = burstMaterials.get(key);
  if (!material) {
    material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, blending: special ? THREE.AdditiveBlending : THREE.NormalBlending });
    burstMaterials.set(key, material);
  }
  return material;
}
function cachedRingMaterial(color) {
  const key = String(color);
  let material = ringMaterials.get(key);
  if (!material) {
    material = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).lerp(new THREE.Color(0xffffff), .7), transparent: true, opacity: .95, depthWrite: false });
    ringMaterials.set(key, material);
  }
  return material;
}
function burst(pos, color, count = 12) {
  const special = count >= 18;
  for (let i = 0; i < count; i++) {
    const radius = special ? .055 + Math.random() * .10 : .04 + Math.random() * .05;
    const m = new THREE.Mesh(special ? burstSpecialGeometry : burstGeometry, cachedBurstMaterial(color, special));
    m.scale.setScalar(radius); m.userData.sharedGeometry = true;
    m.position.copy(pos); m.userData.life = special ? .42 + Math.random() * .42 : .55 + Math.random() * .45; m.userData.maxLife = m.userData.life; m.userData.radius = radius; m.userData.burst = true; m.userData.sharedMaterial = true;
    const spread = special ? 7.5 : 5;
    m.userData.v = v((Math.random() - .5) * spread, Math.random() * (special ? 6.5 : 4) + 1, (Math.random() - .5) * spread);
    scene.add(m); particles.push(m);
  }
}
// Dive dust stays close to the floor and uses a small flattened capsule. The
// regular burst is intentionally explosive for hits, but those world-space
// spheres can cross the over-shoulder camera and briefly fill the frame.
function groundBurst(pos, color = 0x9cffff, count = 10) {
  for (let i = 0; i < count; i++) {
    const radius = .022 + Math.random() * .032;
    const m = new THREE.Mesh(burstGeometry, cachedBurstMaterial(color, false));
    m.scale.set(radius * 1.8, radius * .34, radius * 1.8);
    m.userData.sharedGeometry = true; m.userData.sharedMaterial = true;
    m.position.set(pos.x + (Math.random() - .5) * .42, .10 + Math.random() * .06, pos.z + (Math.random() - .5) * .42);
    m.userData.life = .24 + Math.random() * .18; m.userData.maxLife = m.userData.life;
    m.userData.radius = radius; m.userData.burst = true; m.userData.groundBurst = true;
    m.userData.v = v((Math.random() - .5) * 2.8, .32 + Math.random() * .75, (Math.random() - .5) * 2.8);
    scene.add(m); particles.push(m);
  }
}
function impactRing(pos, color = 0x9cffff) {
  // Rings need their own material so each hit can fade independently. Sharing
  // the material made the whole pool inherit the newest opacity and left old
  // rings growing at full brightness until they vanished.
  const ring = new THREE.Mesh(impactRingGeometry, new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).lerp(new THREE.Color(0xffffff), .68),
    transparent: true, opacity: .95, depthWrite: false
  }));
  ring.userData.sharedGeometry = true;
  ring.position.copy(pos);
  // Ground rings stay horizontal. Contact rings need to face the camera so a
  // freeze-frame reads as an impact halo instead of a one-pixel cyan bar.
  if (pos.y > .22) ring.quaternion.copy(camera.quaternion);
  else ring.rotation.x = Math.PI / 2;
  ring.userData.life = .30; ring.userData.v = v(0, 0, 0); ring.userData.ring = true; scene.add(ring); particles.push(ring);
  const inner = new THREE.Mesh(ring.geometry, ring.material); inner.scale.setScalar(.72); ring.add(inner);
}
// White-hot star on the hit itself: long thin cross plus a small core, gone in about .14s.
const starTexture = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); g.translate(128, 128); g.globalCompositeOperation = 'lighter';
  const core = g.createRadialGradient(0, 0, 0, 0, 0, 46); core.addColorStop(0, 'rgba(255,255,255,1)'); core.addColorStop(.35, 'rgba(255,255,255,.55)'); core.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = core; g.beginPath(); g.arc(0, 0, 46, 0, Math.PI * 2); g.fill();
  for (const [length, width, angle] of [[126, 9, 0], [126, 9, Math.PI / 2], [62, 6, Math.PI / 4], [62, 6, -Math.PI / 4]]) {
    g.save(); g.rotate(angle); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-length, 0); g.lineTo(0, -width); g.lineTo(length, 0); g.lineTo(0, width); g.closePath(); g.fill(); g.restore();
  }
  // Clear the middle so the rays frame the ball instead of covering it.
  const hole = g.createRadialGradient(0, 0, 0, 0, 0, 40);
  hole.addColorStop(0, '#000'); hole.addColorStop(.72, '#000'); hole.addColorStop(1, 'transparent');
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = hole; g.fillRect(-128, -128, 256, 256);
  return new THREE.CanvasTexture(c);
})();
function starFlash(pos, size = 1.5) {
  // Keep the white-hot contact cue behind the player silhouette. The previous
  // depth-disabled sprite could wash over the head and striking arm for the
  // first few frames of the hitstop beat.
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTexture, transparent: true, depthTest: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.position.copy(pos); s.scale.setScalar(size * .82); s.renderOrder = 8;
  s.userData.life = .14; s.userData.star = size * .82; scene.add(s); particles.push(s);
}
function wallRipple(side, y, z) {
  const r = new THREE.Mesh(wallRippleGeometry, new THREE.MeshBasicMaterial({ color: 0x8efaff, transparent: true, opacity: .9, depthWrite: false }));
  r.position.set(side * 12.65, y, z); r.rotation.y = Math.PI / 2;
  r.userData.life = .34; r.userData.v = v(0, 0, 0); r.userData.ring = true; r.userData.wall = true; r.userData.sharedGeometry = true;
  scene.add(r); particles.push(r);
}

function createAeroShellMaterial(color = 0xffffff) {
  // AEROSET's shell is thick clear gel: tinted by the body where they meet, clear in the middle, a crisp white outer edge.
  // Drawing the far side only keeps it a halo: the core hides it, so limbs pointing at the camera keep their colour.
  const m = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.BackSide });
  m.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRimN; varying vec3 vRimV;').replace('#include <project_vertex>', '#include <project_vertex>\nvRimN = normalMatrix * normal; vRimV = -mvPosition.xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRimN; varying vec3 vRimV;').replace('#include <opaque_fragment>', `#include <opaque_fragment>
float facing = dot(normalize(vRimN), normalize(vRimV)), across = sqrt(max(0.0, 1.0 - facing * facing));
float inner = smoothstep(.80, .90, across), edge = smoothstep(.952, .992, across);
vec3 gel = mix(mix(diffuseColor.rgb, vec3(1.0, .52, .62), .50), vec3(.90, .70, .92), inner);
gl_FragColor.rgb = mix(gel, vec3(1.0, .985, 1.0), edge);
gl_FragColor.a = (smoothstep(.60, .82, across) * mix(.80, .56, inner) + edge * .38) * opacity;`);
  };
  return m;
}

// AEROSET torso: narrow rounded shoulders widening to a broad, nearly flat base.
function createPearGeometry() {
  const profile = [
    new THREE.Vector2(0, -0.36),
    new THREE.Vector2(0.12, -0.355),
    new THREE.Vector2(0.164, -0.325),
    new THREE.Vector2(0.182, -0.25),
    new THREE.Vector2(0.18, -0.13),
    new THREE.Vector2(0.166, 0.02),
    new THREE.Vector2(0.144, 0.15),
    new THREE.Vector2(0.128, 0.225),
    new THREE.Vector2(0.112, 0.28),
    new THREE.Vector2(0.088, 0.32),
    new THREE.Vector2(0.056, 0.346),
    new THREE.Vector2(0.026, 0.357),
    new THREE.Vector2(0, 0.36)
  ];
  const geometry = new THREE.LatheGeometry(new THREE.SplineCurve(profile).getPoints(40), 40);
  geometry.computeVertexNormals();
  return geometry;
}

function createNoodleLimb(coreMaterial, shellMaterial, radius = .06) {
  const capRings = 7, bodyRings = 11;
  const rings = capRings + bodyRings + capRings, segments = 26, count = (rings + 1) * (segments + 1) * 3;
  const makeMesh = material => {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(count);
    const indices = [];
    for (let i = 0; i < rings; i++) {
      for (let j = 0; j <= segments; j++) {
        const a = i * (segments + 1) + j;
        const b = (i + 1) * (segments + 1) + j;
        const c = (i + 1) * (segments + 1) + ((j + 1) % (segments + 1));
        const d = i * (segments + 1) + ((j + 1) % (segments + 1));
        // Winding faces outward keeps the glossy shell and core lit from the
        // outside instead of producing the inside-out limb shading seen in v29.
        indices.push(a, d, b, b, d, c);
      }
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.userData.positions = positions;
    mesh.userData.capRings = capRings;
    mesh.userData.bodyRings = bodyRings;
    mesh.userData.rings = rings;
    mesh.userData.segments = segments;
    return mesh;
  };
  return { core: makeMesh(coreMaterial), shell: makeMesh(shellMaterial), radius };
}

let limbNormalFrame = 0;
function updateNoodleLimb(limb, p0, p1, p2, r0, r1, forceNormals = false) {
  // Continuous single-pill limb with a short fillet at the elbow or knee.
  const tStart = v(p1.x - p0.x, p1.y - p0.y, p1.z - p0.z);
  if (tStart.lengthSq() < 1e-8) tStart.set(0, -1, 0); else tStart.normalize();
  const tEnd = v(p2.x - p1.x, p2.y - p1.y, p2.z - p1.z);
  if (tEnd.lengthSq() < 1e-8) tEnd.copy(tStart); else tEnd.normalize();
  const c0 = p0.clone().addScaledVector(tStart, r0 * .95);
  const c2 = p2.clone().addScaledVector(tEnd, -r1 * .95);
  const updateMesh = (mesh, multiplier = 1) => {
    const { positions, capRings, bodyRings, rings, segments } = mesh.userData;
    const tangent = v(), normal = v(), binormal = v(), reference = v(0, 1, 0), point = v();
    const R0 = r0 * multiplier, R1 = r1 * multiplier;
    const d0 = c0.distanceTo(p1), d1 = p1.distanceTo(c2);
    const dir0 = p1.clone().sub(c0).normalize(), dir1 = c2.clone().sub(p1).normalize();
    const fillet = Math.min(.11, d0 * .45, d1 * .45);
    const f0 = p1.clone().addScaledVector(dir0, -fillet);
    const f1 = p1.clone().addScaledVector(dir1, fillet);
    const preLen = c0.distanceTo(f0), filletLen = Math.max(.01, fillet * 2.0), postLen = f1.distanceTo(c2), totalLen = preLen + filletLen + postLen;
    const pointOnPath = (t, outPoint, outTangent) => {
      const distance = clamp(t, 0, 1) * totalLen;
      if (distance <= preLen) {
        const u = preLen > .001 ? distance / preLen : 0;
        outPoint.copy(c0).lerp(f0, u); outTangent.copy(dir0);
      } else if (distance <= preLen + filletLen) {
        const u = (distance - preLen) / filletLen, omt = 1 - u;
        outPoint.set(omt * omt * f0.x + 2 * omt * u * p1.x + u * u * f1.x, omt * omt * f0.y + 2 * omt * u * p1.y + u * u * f1.y, omt * omt * f0.z + 2 * omt * u * p1.z + u * u * f1.z);
        outTangent.set(2 * omt * (p1.x - f0.x) + 2 * u * (f1.x - p1.x), 2 * omt * (p1.y - f0.y) + 2 * u * (f1.y - p1.y), 2 * omt * (p1.z - f0.z) + 2 * u * (f1.z - p1.z)).normalize();
      } else {
        const u = postLen > .001 ? (distance - preLen - filletLen) / postLen : 1;
        outPoint.copy(f1).lerp(c2, u); outTangent.copy(dir1);
      }
    };
    // Continuous parallel-transport (Bishop) frame prevents 90-degree normal flips / pinches on bent limbs.
    if (Math.abs(tStart.y) > .85) reference.set(1, 0, 0);
    else reference.set(0, 1, 0);
    normal.crossVectors(tStart, reference).normalize();
    const normals = mesh.geometry.attributes.normal.array, taper = (R0 - R1) / totalLen;
    for (let i = 0; i <= rings; i++) {
      let radius, nr = 1, na = taper;
      if (i < capRings) {
        const theta = (i / capRings) * (Math.PI * .5);
        point.copy(c0).addScaledVector(tStart, -Math.cos(theta) * R0);
        tangent.copy(tStart);
        nr = Math.sin(theta); na = -Math.cos(theta);
        radius = nr * R0;
      } else if (i > capRings + bodyRings) {
        const k = i - (capRings + bodyRings);
        const theta = (k / capRings) * (Math.PI * .5);
        point.copy(c2).addScaledVector(tEnd, Math.sin(theta) * R1);
        tangent.copy(tEnd);
        nr = Math.cos(theta); na = Math.sin(theta);
        radius = nr * R1;
      } else {
        const t = (i - capRings) / bodyRings;
        pointOnPath(t, point, tangent);
        radius = THREE.MathUtils.lerp(R0, R1, t);
      }
      normal.addScaledVector(tangent, -normal.dot(tangent));
      if (normal.lengthSq() < 1e-8) {
        if (Math.abs(tangent.y) > .85) reference.set(1, 0, 0);
        else reference.set(0, 1, 0);
        normal.crossVectors(tangent, reference);
      }
      normal.normalize();
      binormal.crossVectors(tangent, normal).normalize();
      for (let j = 0; j <= segments; j++) {
        const phi = (j / segments) * Math.PI * 2;
        const c = Math.cos(phi), s = Math.sin(phi);
        const index = (i * (segments + 1) + j) * 3;
        const x = normal.x * c + binormal.x * s, y = normal.y * c + binormal.y * s, z = normal.z * c + binormal.z * s;
        positions[index] = point.x + x * radius;
        positions[index + 1] = point.y + y * radius;
        positions[index + 2] = point.z + z * radius;
        normals[index] = x * nr + tangent.x * na;
        normals[index + 1] = y * nr + tangent.y * na;
        normals[index + 2] = z * nr + tangent.z * na;
      }
    }
    mesh.geometry.attributes.position.needsUpdate = true;
    // Normals come straight from the tube frame, so they are always current and cost almost nothing.
    mesh.geometry.attributes.normal.needsUpdate = true;
  };
  updateMesh(limb.core, 1.0);
  // A visible gel rim keeps the pill silhouette readable against the cobalt glass.
  updateMesh(limb.shell, 1.22);
}

const shadowCanvas = document.createElement('canvas'); shadowCanvas.width = 64; shadowCanvas.height = 64;
const shadowCtx = shadowCanvas.getContext('2d');
const shadowGradient = shadowCtx.createRadialGradient(32, 32, 2, 32, 32, 31);
shadowGradient.addColorStop(0, 'rgba(3,24,92,.56)'); shadowGradient.addColorStop(.42, 'rgba(3,24,92,.28)'); shadowGradient.addColorStop(1, 'rgba(3,24,92,0)');
shadowCtx.fillStyle = shadowGradient; shadowCtx.fillRect(0, 0, 64, 64);
const shadowTexture = new THREE.CanvasTexture(shadowCanvas); shadowTexture.colorSpace = THREE.SRGBColorSpace;
const shadowMaterial = new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false, opacity: .72 });

function createAvatar(color, accent, name) {
  // Sleek AEROSET stickman: slender tapered pear torso, compact floating head, thin continuous noodle limbs with crisp air gaps.
  // The reels read as candy-gel mannequins. Keep the shell silhouette while
  // giving the core a tighter highlight so limbs catch the fluorescent strips.
  const body = mat(color, { roughness: .045, metalness: .01, clearcoat: 1, clearcoatRoughness: .015, emissive: color, emissiveIntensity: .22 });
  // Put the pale AEROSET rim on the body itself so it reads as soft gel light.
  body.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\nfloat bodyFacing = abs(dot(normal, normalize(vViewPosition)));\ngl_FragColor.rgb *= mix(mix(vec3(.55), diffuseColor.rgb, .55), vec3(1.05), smoothstep(.12, .80, bodyFacing));\nfloat bodyRim = smoothstep(.50, 1.0, 1.0 - bodyFacing);\ngl_FragColor.rgb = mix(gl_FragColor.rgb, mix(diffuseColor.rgb, vec3(1.0), .50), bodyRim * .42);');
  };
  const shell = createAeroShellMaterial(color);
  const root = new THREE.Group();
  const torso = new THREE.Mesh(createPearGeometry(), body); torso.scale.set(1.0, 1.0, .84); root.add(torso);
  const torsoShell = new THREE.Mesh(createPearGeometry(), shell); torsoShell.scale.set(1.22, 1.09, 1.05); root.add(torsoShell);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.15, 36, 24), body); root.add(head);
  const headShellMaterial = createAeroShellMaterial(color);
  const headShell = new THREE.Mesh(new THREE.SphereGeometry(.180, 44, 30), headShellMaterial); root.add(headShell);
  const armL = createNoodleLimb(body, shell, RIG.armR0), armR = createNoodleLimb(body, shell, RIG.armR0);
  const legL = createNoodleLimb(body, shell, RIG.legR0), legR = createNoodleLimb(body, shell, RIG.legR0);
  for (const limb of [armL, armR, legL, legR]) { root.add(limb.core, limb.shell); limb.core.castShadow = true; limb.core.frustumCulled = false; limb.shell.frustumCulled = false; }
  const proxy = key => { const m = new THREE.Object3D(); m.name = `proxy-${key}`; m.visible = false; root.add(m); return m; };
  const receiveArc = new THREE.Mesh(new THREE.TorusGeometry(.42, .034, 7, 24, Math.PI * 1.16), new THREE.MeshBasicMaterial({ color: 0xbfffff, transparent: true, opacity: .72, depthWrite: false })); receiveArc.visible = false; root.add(receiveArc);
  const styleHalo = new THREE.Mesh(new THREE.TorusGeometry(.32, .018, 7, 24), new THREE.MeshBasicMaterial({ color: 0xffe66b, transparent: true, opacity: .8, depthWrite: false })); styleHalo.rotation.x = Math.PI / 2; styleHalo.position.y = 1.18; styleHalo.visible = false; root.add(styleHalo);
  const parts = {
    torso, torsoShell, head, headShell, armL, armR, legL, legR, receiveArc, styleHalo,
    pelvis: proxy('pelvis'), neck: proxy('neck'),
    upperL: proxy('upperL'), lowerL: proxy('lowerL'), upperR: proxy('upperR'), lowerR: proxy('lowerR'),
    thighL: proxy('thighL'), shinL: proxy('shinL'), thighR: proxy('thighR'), shinR: proxy('shinR'),
    handL: proxy('handL'), handR: proxy('handR'), footL: proxy('footL'), footR: proxy('footR')
  };
  const ring = torus(.46, .024, new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: name === 'you' ? .28 : .62 })); ring.rotation.x = -Math.PI / 2; ring.position.y = .03; scene.add(ring);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.08, .72), shadowMaterial.clone()); shadow.rotation.x = -Math.PI / 2; shadow.position.y = .018; scene.add(shadow);
  root.userData = {
    root, parts, ring, shadow, name, color, accent, fadeMaterials: [body, shell, headShellMaterial], seeThrough: 1,
    vx: 0, vz: 0, vy: 0, y: 0, x: 0, z: 0, prevVx: 0, prevVz: 0, prevVy: 0,
    facing: 0, energy: 100, action: 'idle', actionTimer: 0, actionDuration: .45,
    runPhase: 0,
    // Secondary active-ragdoll spring state for snappy inertia during normal movement.
    spring: {
      pitch: 0, roll: 0, twist: 0,
      headLagX: 0, headLagY: 0, headLagZ: 0,
      headVelX: 0, headVelY: 0, headVelZ: 0,
      landDip: 0
    },
    poseCache: null,
    poseTargetCache: null,
    launchT: 0, launchFrom: v(), launchTarget: v(), launchHit: false, launchCooldown: 0, assistCooldown: 0, assistCount: 0, wallRun: false, wallSide: 0, wallTimer: 0, wallCooldown: 0, trickName: '', trickChargeTimer: 0, trickCharge: 0, strikeSide: null, divePending: null, diveCooldown: 0, diveRecoverFast: false
  };
  root.traverse(o => { if (o.isMesh) { o.castShadow = o.material !== shell; o.receiveShadow = true; } });
  scene.add(root);
  return root.userData;
}

const player = createAvatar(0xffb400, 0xff7c12, 'you'); player.x = -2.1; player.z = -5.4;
// Keep the partner one lane ahead of the player, where the source game's
// over-shoulder shot can read the full receive -> set silhouette.
const mate = createAvatar(0xff8418, 0xfff27a, 'mate'); mate.x = -.25; mate.z = -3.85;
// AEROSET reads as a three-lane team sport in the reels. The wing players are
// supporting bodies rather than extra scripted contacts, which keeps the MVP
// readable while giving every court the intended 3v3 silhouette.
const mateWing = createAvatar(0xffcf3c, 0xfff7a0, 'mate wing'); mateWing.x = -6.9; mateWing.z = -7.8;
const cpu = createAvatar(0xff2c8c, 0xffe55e, 'cpu'); cpu.x = 3.2; cpu.z = 5.3;
const cpuMate = createAvatar(0x6250f5, 0xff6ff7, 'cpu mate'); cpuMate.x = -3.2; cpuMate.z = 5.8;
const cpuWing = createAvatar(0x22b9b9, 0x8efaff, 'cpu wing'); cpuWing.x = 6.9; cpuWing.z = 7.8;
const mateLabelCanvas = document.createElement('canvas'); mateLabelCanvas.width = 320; mateLabelCanvas.height = 64;
const mateLabelCtx = mateLabelCanvas.getContext('2d'); const mateLabelTexture = new THREE.CanvasTexture(mateLabelCanvas);
const mateLabel = new THREE.Sprite(new THREE.SpriteMaterial({ map: mateLabelTexture, transparent: true, depthWrite: false })); mateLabel.scale.set(.95, .21, 1); mateLabel.visible = false; scene.add(mateLabel); let mateLabelLife = 0;
function showMateLabel(text, color = '#bfffff') { mateLabelCtx.clearRect(0, 0, 320, 64); mateLabelCtx.fillStyle = 'rgba(3,35,100,.78)'; mateLabelCtx.fillRect(3, 3, 314, 58); mateLabelCtx.strokeStyle = color; mateLabelCtx.lineWidth = 3; mateLabelCtx.strokeRect(3, 3, 314, 58); mateLabelCtx.fillStyle = color; mateLabelCtx.font = '900 25px Arial'; mateLabelCtx.textAlign = 'center'; mateLabelCtx.fillText(text, 160, 40); mateLabelTexture.needsUpdate = true; mateLabelLife = .72; mateLabel.visible = true; }
for (const avatar of [player, mate, mateWing, cpu, cpuMate, cpuWing]) avatar.ragdoll = makeRagdollRig(avatar);

const ballGroup = new THREE.Group();
let ballImpact = 0;
// Big blue and yellow panels with white seams, readable at any distance.
const ballCanvas = document.createElement('canvas'); ballCanvas.width = 512; ballCanvas.height = 256;
{
  const g = ballCanvas.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 6; i++) {
    const x = i * 512 / 6; g.fillStyle = i % 2 ? '#ffd21f' : '#1f55e6';
    for (const shift of [-512, 0, 512]) { g.beginPath(); g.moveTo(x + shift + 5, 0); g.bezierCurveTo(x + shift + 55, 85, x + shift - 35, 170, x + shift + 5, 256); g.lineTo(x + shift + 62, 256); g.bezierCurveTo(x + shift + 22, 170, x + shift + 112, 85, x + shift + 62, 0); g.fill(); }
  }
}
const ballTexture = new THREE.CanvasTexture(ballCanvas); ballTexture.colorSpace = THREE.SRGBColorSpace; ballTexture.wrapS = THREE.RepeatWrapping;
const ball = new THREE.Mesh(new THREE.SphereGeometry(.215, 24, 16), mat(0xffffff, { roughness: .12, clearcoat: 1 })); ball.material.map = ballTexture; ballGroup.add(ball);
// Keep the ball readable against the cyan glass and sky. The dark reversed
// shell gives every flight a crisp silhouette while the two source-style bands
// still carry the bright arcade color.
const ballOutline = new THREE.Mesh(new THREE.SphereGeometry(.229, 20, 14), new THREE.MeshBasicMaterial({ color: 0x08235e, transparent: true, opacity: .88, side: THREE.BackSide, depthWrite: false })); ballGroup.add(ballOutline);
// Keep the volleyball crisp. The source clips use a clean glossy sphere with
// only a restrained pair of color seams, rather than a large ringed halo.
const ballGlow = new THREE.Mesh(new THREE.SphereGeometry(.265, 16, 10), new THREE.MeshBasicMaterial({ color: 0xdfffff, transparent: true, opacity: .12, side: THREE.DoubleSide, depthWrite: false })); ballGroup.add(ballGlow);
scene.add(ballGroup);
const ballRing = torus(.40, .022, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .62 })); ballRing.rotation.x = -Math.PI / 2; scene.add(ballRing);
// Navy backing keeps the landing ring readable on pale courts.
const ballRingBack = torus(.40, .032, new THREE.MeshBasicMaterial({ color: 0x06215d, transparent: true, opacity: .8, depthWrite: false })); ballRingBack.position.z = -.012; ballRing.add(ballRingBack);
const trailColors = [0xfff078, 0xff6fba, 0x8c7cff, 0x61e9ff, 0xc4ffff, 0xffffff];
const ballTrail = trailColors.map((color, i) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(.085 - i * .009, 8, 6), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .42 - i * .05, depthWrite: false }));
  scene.add(m);
  return m;
});
const ballHistory = Array.from({ length: 16 }, () => v());
let trailReady = false;
const trailRibbonGeometry = new THREE.BufferGeometry();
const trailRibbonPositions = new Float32Array(32 * 3);
const trailRibbonColors = new Float32Array(32 * 3);
trailRibbonGeometry.setAttribute('position', new THREE.BufferAttribute(trailRibbonPositions, 3));
trailRibbonGeometry.setAttribute('color', new THREE.BufferAttribute(trailRibbonColors, 3));
const trailRibbonIndices = [];
for (let i = 0; i < 15; i++) trailRibbonIndices.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
trailRibbonGeometry.setIndex(trailRibbonIndices);
const trailRibbon = new THREE.Mesh(trailRibbonGeometry, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .48, side: THREE.DoubleSide, depthWrite: false }));
trailRibbon.frustumCulled = false; scene.add(trailRibbon);
function updateBallTrail() {
  if (state?.hitstop > 0) return;
  if (!trailReady) { for (const h of ballHistory) h.copy(ballGroup.position); trailReady = true; }
  ballHistory.unshift(ballGroup.position.clone()); ballHistory.pop();
  ballTrail.forEach((m, i) => { const p = ballHistory[i]; m.position.copy(p); m.material.opacity = .48 - i * .055; m.scale.setScalar(1 - i * .08); });
  ballTrail.forEach(m => { m.visible = false; });
  const specialTrail = ballState.topspin > .8 || (state.setUpSpike && (state.lastTouch === 'you' || state.lastTouch === 'mateWing')) || state.slowMo > 0;
  trailRibbon.material.opacity = specialTrail ? .72 : .48;
  const cameraView = camera.position.clone();
  for (let i = 0; i < 16; i++) {
    const p = ballHistory[Math.min(i, ballHistory.length - 1)];
    const next = ballHistory[Math.min(i + 1, ballHistory.length - 1)];
    const tangent = p.clone().sub(next);
    if (tangent.lengthSq() < 1e-6) tangent.set(0, 0, 1); else tangent.normalize();
    const view = cameraView.clone().sub(p).normalize();
    const side = tangent.clone().cross(view);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0); else side.normalize();
    const w = .065 * Math.pow(Math.max(0, 1 - i / 16), 1.6), a = i * 2 * 3, b = a + 3;
    trailRibbonPositions[a] = p.x + side.x * w; trailRibbonPositions[a + 1] = p.y + side.y * w; trailRibbonPositions[a + 2] = p.z + side.z * w;
    trailRibbonPositions[b] = p.x - side.x * w; trailRibbonPositions[b + 1] = p.y - side.y * w; trailRibbonPositions[b + 2] = p.z - side.z * w;
    const c = specialTrail
      ? new THREE.Color().setHSL((.52 + i / 15 * .42) % 1, .86, .68)
      : new THREE.Color(0xffffff).lerp(new THREE.Color(0x42dfff), i / 15);
    c.multiplyScalar(.92 - i * .025);
    trailRibbonColors[a] = trailRibbonColors[b] = c.r; trailRibbonColors[a + 1] = trailRibbonColors[b + 1] = c.g; trailRibbonColors[a + 2] = trailRibbonColors[b + 2] = c.b;
  }
  trailRibbonGeometry.attributes.position.needsUpdate = true;
  trailRibbonGeometry.attributes.color.needsUpdate = true;
}

const state = { screen: 'menu', mode: 'cpu', map: 'atrium', scoreYou: 0, scoreCpu: 0, set: 1, rally: 0, roundRally: 0, grace: 0, pointTimer: 0, roundTime: 0, callout: 0, screenShake: 0, hitstop: 0, still: false, paused: false, slowMo: 0, slowFactor: .28, styleMeter: 0, message: 'ready on serve', messageTimer: 0, messageCooldown: 0, vQuiet: 0, cpuCooldown: .6, cpuSetUp: 0, setUpSpike: false, mateComboReady: 0, mateSetSpot: null, mateSetAssist: false, mateSetAssistRally: -1, mateWingAssistRally: -1, mateWingAssistDelay: 0, cpuWingAssistRally: -1, cpuWingAssistDelay: 0, touchCooldown: 0, lastTouch: 'cpu', playerTouched: false, userActed: false, serveTossed: false, localServeFrame: false, localCpuServeReady: false, serveOwner: 'you', cpuServe: false, cpuSaveAttemptRally: -1, cpuBlockAttemptRally: -1, bounces: 0, servePulse: 0, maxRally: 0, boosts: 0, trickSpikes: 0, wipeouts: 0, matchGrade: 'B', cpuDifficulty: 1.5 };
const MAPS = {
  atrium: { title: 'SUN DECK', detail: 'open sky · balanced flight', gravity: 17.5, wind: 0, jumpMult: 1, accelMult: 1, brakeMult: 1, wallTimer: .9, netUpdraft: 0, styleBonus: 0, floor: 0x075ac4, frame: 0x3f7fb6, glass: 0x28c6f1, bg: 0x0879ce, accent: 0xffe238 },
  pool: { title: 'BLISS MEADOW', detail: 'emerald waterlight · slow loft · ripple lanes', gravity: 15.8, wind: .16, jumpMult: 1, accelMult: .86, brakeMult: .78, wallTimer: .9, netUpdraft: 2.4, styleBonus: 2, floor: 0x0a9b9a, frame: 0x06438d, glass: 0x3be7f0, bg: 0x13b7d3, accent: 0x8efaff },
  beach: { title: 'TIDEGLASS COVE', detail: 'sandbar court · sea breeze · high bounce', gravity: 16.2, wind: .48, jumpMult: 1.04, accelMult: .96, brakeMult: .9, wallTimer: .72, netUpdraft: 1.4, styleBonus: 4, floor: 0xd8c47b, frame: 0x0b5da4, glass: 0x61e8ef, bg: 0x17b9df, accent: 0xfff06a },
  skyrail: { title: 'AURORA HEX', detail: 'midnight glass · wall-kick routes · crosswind', gravity: 14.8, wind: 1.25, jumpMult: 1.08, accelMult: 1, brakeMult: 1, wallTimer: 1.35, netUpdraft: 0, styleBonus: 5, floor: 0x1555c7, frame: 0x24359a, glass: 0x55c9ff, bg: 0x394fd1, accent: 0xfff06a },
  arcade: { title: 'SOLAR MATRIX', detail: 'amber grid · tight angles · style bonus', gravity: 18.4, wind: -.18, jumpMult: 1, accelMult: 1.08, brakeMult: 1.04, wallTimer: .9, netUpdraft: 0, styleBonus: 8, floor: 0x76b4df, frame: 0x171d72, glass: 0x3e9ce5, bg: 0x151f82, accent: 0xff70c2 }
};
const activeMap = () => MAPS[state.map] || MAPS.atrium;
const mapGravity = () => activeMap().gravity;
const ballState = { vx: 0, vy: 0, vz: 0, curveX: 0, topspin: 0, wind: 0, bounces: 0, netLock: 0, contactTarget: null, contactStart: null, contactElapsed: 0, contactTimer: 0, contactDuration: .075, beat: null, fx: null };
const aimState = {
  target: v(0, .27, 4.5),
  dir: v(0, 0, 1),
  floorHit: false,
  lastTouchType: null,
  lastTarget: v(0, .27, 4.5)
};

// Camera / look-ray aim resolution: zero randomness, deterministic from active camera ray.
function computeLookRay(outOrigin = v(), outDir = v()) {
  outOrigin.copy(camera.position);
  // The gameplay look state is authoritative. Deriving the ray from it avoids a
  // one-frame camera-matrix lag when pointer look changes between render ticks.
  const b = getLookBasis(look.yaw, look.pitch);
  outDir.set(b.forward3D.x, b.forward3D.y, b.forward3D.z).normalize();
  return { origin: outOrigin, dir: outDir };
}

// Share the driven-spike landing rule with the floor ring so the reticle and
// the ball always agree on the playable destination.
function spikeSpot(px, pz, dir) {
  const z = clamp(pz, 5, 6.8);
  return v(clamp(px + dir.x / dir.z * (z - pz), -9.4, 9.4), .27, z);
}

function updateAimReticle() {
  const { origin, dir } = computeLookRay(_tmpV, _tmpV2);
  aimState.dir.copy(dir);
  const flatLen = Math.hypot(dir.x, dir.z) || 1;
  const fx = dir.x / flatLen, fz = dir.z / flatLen;
  const pitch = Math.asin(clamp(dir.y, -.92, .92));
  // The contact point is slightly ahead of the mannequin. Author previews
  // from that same point so the marker sits on the ball's actual launch line.
  const fromX = player.x + fx * .48, fromZ = player.z + fz * .48;

  // Resolve one candidate floor point with the same ahead-of-player gate as
  // the shot solver. This prevents the preview from snapping to a point behind
  // the player when the camera crosses the downward pitch threshold.
  let floorHit = false;
  if (dir.y < -.03) {
    const t = (.27 - origin.y) / dir.y;
    if (t > .8 && t < 48) {
      const px = origin.x + dir.x * t;
      const pz = origin.z + dir.z * t;
      if ((px - fromX) * fx + (pz - fromZ) * fz > .6) {
        // Keep both forms. Set/receive previews use the court-clamped point,
        // while spikeSpot must receive the raw ray hit to preserve diagonal
        // back-line intersection exactly like the shot solver.
        _aimRawFloor.set(px, .27, pz);
        _aimFloor.set(clamp(px, -9.4, 9.4), .27, clamp(pz, -6.8, 6.8));
        floorHit = true;
      }
    }
  }

  // X previews the set solver. C keeps its longer spike reach unless the
  // downward-forward floor ray is actually valid, matching spikeSpot exactly.
  const ringTarget = _aimRingTarget;
  const setDist = clamp(6.4 - pitch * 4.8, 2.2, 10.5);
  const fallbackX = clamp(fromX + fx * setDist, -9.4, 9.4);
  const fallbackZ = clamp(fromZ + fz * setDist, -6.8, 6.8);
  if (floorHit) {
    const floorDist = Math.hypot(_aimRawFloor.x - fromX, _aimRawFloor.z - fromZ);
    // Blend over a wide band instead of switching at 11.5 m. The old hard
    // gate made the ring jump several metres as a shallow look crossed it.
    const floorBlend = smoothstep((15.5 - floorDist) / 6.0);
    ringTarget.set(
      lerp(fallbackX, _aimFloor.x, floorBlend),
      .27,
      lerp(fallbackZ, _aimFloor.z, floorBlend)
    );
  } else {
    ringTarget.set(
      fallbackX,
      .27,
      fallbackZ
    );
  }

  const dotTarget = _aimDotTarget;
  if (state.roundRally === 0 && state.serveOwner === 'you' && !state.playerTouched && player.y < .45 && !inputBuffer.c) {
    // The authored CPU-mode opening serve uses a fixed 5.9m depth and
    // seven-metre lateral look offset. Do not show it for LOCAL DUEL, an
    // opening spike, or a ball that has already been opened by a touch.

    // Keep the opening dot authored by the same rule as playerServe so the
    // preview stays honest without changing ball physics.
    dotTarget.set(clamp(player.x + fx * 7, -8.8, 8.8), .27, (player.z <= 0 ? 1 : -1) * 5.9);
  } else if (floorHit && dir.y < -.03 && dir.z > .3) {
    dotTarget.copy(spikeSpot(_aimRawFloor.x, _aimRawFloor.z, dir));
  } else {
    const spikeDist = clamp(12.2 + pitch * 6.0, 8.0, 15.5);
    dotTarget.set(
      clamp(fromX + fx * spikeDist, -9.4, 9.4),
      .27,
      clamp(fromZ + fz * spikeDist, -6.4, 6.4)
    );
  }

  aimState.target.copy(dotTarget);
  aimState.floorHit = floorHit;
  const showAim = state.screen === 'live';
  aimRingHalo.visible = showAim;
  aimRing.visible = showAim;
  aimDotHalo.visible = showAim;
  aimDot.visible = showAim;
  aimRingHalo.position.set(ringTarget.x, .046, ringTarget.z);
  aimRing.position.set(ringTarget.x, .048, ringTarget.z);
  aimDotHalo.position.set(dotTarget.x, .05, dotTarget.z);
  aimDot.position.set(dotTarget.x, .052, dotTarget.z);
}

function solveBallisticVelocity(fromPos, targetPos, baseTime, minNetClearY = 0, compensateWind = true, spin = 0) {
  const G = mapGravity() + spin * .85;
  // Keep the visual arc family consistent while letting each map's gravity
  // change the actual hang time instead of merely flattening the trajectory.
  let T = Math.max(.26, baseTime * Math.sqrt(BALL_GRAVITY / mapGravity()));
  const crossesNet = (fromPos.z < -.05 && targetPos.z > .05) || (fromPos.z > .05 && targetPos.z < -.05);
  if (crossesNet && minNetClearY > 0) {
    const f = clamp((0 - fromPos.z) / (targetPos.z - fromPos.z), .08, .92);
    const linearYAtNet = lerp(fromPos.y, targetPos.y, f);
    const neededLift = minNetClearY - linearYAtNet;
    if (neededLift > 0) {
      const tMin = Math.sqrt(neededLift / (.5 * G * f * (1 - f)));
      if (tMin > T) T = Math.min(tMin, 1.85);
    }
  }
  return {
    vx: (targetPos.x - fromPos.x) / T - (compensateWind ? .5 * (ballState.wind || 0) * T : 0),
    vy: (targetPos.y - fromPos.y + .5 * G * T * T) / T + .5 * G / 60,
    vz: (targetPos.z - fromPos.z) / T,
    flightTime: T
  };
}

// Fly the solved shot with the live ball's own forces (wind, look curve,
// topspin, updraft): drives land on their target, lofted balls stay in court.
function landOnTarget(shot, from, target, topspin, driven, driveCurve = clamp(aimState.dir.x * 3.2, -3.8, 3.8)) {
  for (let pass = 0; pass < (driven ? 6 : 3); pass++) {
    let { x, y, z } = from, { vx, vy, vz } = shot, t = 0;
    let curve = driven ? driveCurve : 0, spin = topspin, low = Infinity, lowT = 1;
    const step = 1 / 60;
    while (y > .27 && t < 2.5) {
      vx += (curve + (ballState.wind || 0)) * step; vy -= (spin + mapGravity()) * step;
      curve = approach(curve, 0, step * 2.25); spin = approach(spin, 0, step * 2.0);
      if (activeMap().netUpdraft && Math.abs(z) < 1.8 && y > 2.2) vy += activeMap().netUpdraft * step;
      x += vx * step; y += vy * step; z += vz * step; t += step;
      // Re-check the flown path after wind, curve, topspin and updraft are
      // applied. The visible ball shell needs clearance at the near and far
      // edge of the tape, especially on a steep look-down spike.
      if (driven && Math.abs(vz) > .5) for (const edge of [-.07, 0, .07]) {
        const back = (z - edge) / vz;
        if (back >= 0 && back < step && t > .05) {
          const spare = y - vy * back - 3.49 - .235 * Math.hypot(1, vy / vz);
          if (spare < low) { low = spare; lowT = t; }
        }
      }
    }
    if (t < .1) return;
    if (low < 0) shot.vy -= low / lowT;
    // Lofted touches keep their arc and are only pulled back inside the lines.
    const goalX = driven ? target.x : clamp(x, -9.4, 9.4);
    const goalZ = driven ? target.z : Math.min(z, 6.8);
    shot.vx += (goalX - x) / t; shot.vz += (goalZ - z) / t;
  }
}

function computePlayerShotFromLookRay(type, fromPos, pace = 1) {
  const { origin, dir } = computeLookRay(v(), v());
  const flatLen = Math.hypot(dir.x, dir.z);
  const basis = getLookBasis(look.yaw, look.pitch);
  const fx = flatLen > 1e-4 ? dir.x / flatLen : basis.flatForward.x;
  const fz = flatLen > 1e-4 ? dir.z / flatLen : basis.flatForward.z;
  const pitch = Math.asin(clamp(dir.y, -.92, .92));

  // Intersect camera look ray with court floor when aiming downward.
  let floorPoint = null;
  let rawFloorX = 0, rawFloorZ = 0;
  let hasRawFloor = false;
  if (dir.y < -.03) {
    const t = (.27 - origin.y) / dir.y;
    if (t > .8 && t < 48) {
      const px = origin.x + dir.x * t;
      const pz = origin.z + dir.z * t;
      // Ensure the hit lies ahead of the ball along horizontal look direction.
      if ((px - fromPos.x) * fx + (pz - fromPos.z) * fz > .6) {
        rawFloorX = px;
        rawFloorZ = pz;
        hasRawFloor = true;
        floorPoint = type === 'spike' && dir.z > .3 ? spikeSpot(px, pz, dir) : v(clamp(px, -9.4, 9.4), .27, clamp(pz, -6.8, 6.8));
      }
    }
  }

  let target;
  let flightTime;
  let minNetClearY = 0;

  if (type === 'spike') {
    if (floorPoint) {
      target = floorPoint.clone();
    } else {
      const dist = clamp(12.2 + pitch * 6.0, 8.0, 15.5);
      target = v(clamp(fromPos.x + fx * dist, -9.4, 9.4), .27, clamp(fromPos.z + fz * dist, -6.4, 6.4));
    }
    // A spot right behind the tape can only be reached with a lob. The shared
    // spikeSpot rule already carries the landing at least five metres deep.
    const horizDist = Math.hypot(target.x - fromPos.x, target.z - fromPos.z);
    // Steep downward spikes from high above the net drive hard straight along the look ray.
    const speed = fromPos.y > 3.1 ? 18.2 : 15.4;
    flightTime = clamp(horizDist / speed, .30, .92);
    // The visible ball shell is .265 m tall and the tape reaches 3.42 m.
    // Keep the centre above that full envelope so a hard spike cannot clip
    // the net when the solver samples the crossing between frames.
    minNetClearY = 3.74;
  } else if (type === 'setterDump') {
    // A setter dump is a fast, short touch over the tape. It keeps the user's
    // look ray as the target while forcing a low trajectory that the defender
    // has to read instead of waiting for a high set.
    if (floorPoint) target = v(floorPoint.x, .27, floorPoint.z);
    else {
      const dist = clamp(4.6 - pitch * 2.0, 3.2, 6.6);
      target = v(clamp(fromPos.x + fx * dist, -9.4, 9.4), .27, clamp(fromPos.z + fz * dist, -6.8, 6.8));
    }
    const horizDist = Math.hypot(target.x - fromPos.x, target.z - fromPos.z);
    flightTime = clamp(.42 + horizDist * .035, .42, .72);
    minNetClearY = 3.78;
  } else if (type === 'set') {
    const dist = clamp(6.4 - pitch * 4.8, 2.2, 10.5);
    const fallbackX = clamp(fromPos.x + fx * dist, -9.4, 9.4);
    const fallbackZ = clamp(fromPos.z + fz * dist, -6.8, 6.8);
    if (floorPoint) {
      // Keep the set target continuous as a downward floor ray approaches the
      // playable court. A hard 11.5 m switch made the ball teleport between the
      // generic set fallback and the floor intersection.
      const floorDist = hasRawFloor ? Math.hypot(rawFloorX - fromPos.x, rawFloorZ - fromPos.z) : Infinity;
      const floorBlend = smoothstep((15.5 - floorDist) / 6.0);
      target = v(lerp(fallbackX, floorPoint.x, floorBlend), 2.05, lerp(fallbackZ, floorPoint.z, floorBlend));
    } else {
      target = v(fallbackX, 2.05, fallbackZ);
    }
    const horizDist = Math.hypot(target.x - fromPos.x, target.z - fromPos.z);
    flightTime = clamp(.90 + pitch * .38 + horizDist * .038, .85, 1.42);
    minNetClearY = 3.90;
  } else {
    // Receive / dig: direct pass along look ray with readable loft.
    if (floorPoint && Math.hypot(floorPoint.x - fromPos.x, floorPoint.z - fromPos.z) < 14.5) {
      target = v(floorPoint.x, 1.45, floorPoint.z);
    } else {
      const dist = clamp(10.2 - pitch * 4.2, 4.8, 13.5);
      target = v(clamp(fromPos.x + fx * dist, -9.0, 9.0), 1.45, clamp(fromPos.z + fz * dist, -5.6, 5.6));
    }
    const horizDist = Math.hypot(target.x - fromPos.x, target.z - fromPos.z);
    flightTime = clamp(.76 + horizDist * .052, .80, 1.42);
    minNetClearY = 3.78;
  }

  // Never aim a lofted touch at the tape itself: a short dig
  // goes to the setter, anything else stays clearly on the side it was aimed.
  if (type !== 'spike' && Math.abs(target.z) < 1.1) target.z = state.mode !== 'local' && type === 'receive' && (state.lastTouch === 'cpu' || state.lastTouch === 'cpuMate' || state.lastTouch === 'cpuWing') ? -1.1 : target.z >= 0 ? 1.1 : -1.1;

  // A level or downward look is a setter call by default. The look
  // ray still controls lateral intent and an explicit look over the tape still
  // sends the ball across, but the cooperative rhythm no longer asks the
  // player to stare at the floor just to find their teammate.
  if (state.mode !== 'local' && type === 'receive' && (target.z < -.4 || pitch < .16) && (state.lastTouch === 'cpu' || state.lastTouch === 'cpuMate' || state.lastTouch === 'cpuWing') && mate && !avatarUnavailable(mate)) {
    const setterX = clamp(lerp(mate.x, player.x, .18) + fx * .45, -8.6, 8.6);
    target = v(setterX, 1.72, -1.65);
    flightTime = clamp(.92 + Math.hypot(target.x - fromPos.x, target.z - fromPos.z) * .035, .92, 1.22);
    minNetClearY = 0;
  }

  // Human shots keep the map wind. CPU and teammate assists pass the default
  // compensation flag so their support arcs remain readable and consistent.
  const compensateForWind = type === 'receive' && target.z < -.35;
  const solved = solveBallisticVelocity(fromPos, target, flightTime / pace, minNetClearY, compensateForWind, type === 'spike' ? 2.7 : type === 'setterDump' ? 1.6 : 0);
  const drive = type === 'spike' || type === 'setterDump';
  if (target.z > .4) landOnTarget(solved, fromPos, target, type === 'spike' ? 2.7 : drive ? 1.6 : 0, drive);
  aimState.lastTouchType = type;
  aimState.lastTarget.copy(target);
  return { ...solved, target };
}

const NAME_ONLY_CUES = new Set([
  'spike line', 'high set', 'perfect receive', 'cpu return · body contact', 'cpu mate return · zone covered',
  'cpu set · close the hitter', 'cpu dug the corner', 'cpu mate dug the corner', 'cpu finish · read the hitter',
  'cpu wing finish · find the next seam', 'teammate dig · stay in the play',
  // Rally state is already communicated by the ball, rings, and action
  // bursts. These repeated subtitles were the biggest source of visual noise.
  'rose spike · close the tape', 'rose set · read the approach',
  'rose dig · keep the rally alive',
  'wing finish · cover the return', 'teammate finish · cover the return'
]);
function setMessage(text) {
  // Action prompts should be event cues, not a constantly refreshed subtitle.
  // Repeated simulation branches can call setMessage every frame, so keep the
  // current cue's original expiry instead of pinning it on screen.
  if (state.screen === 'live' && NAME_ONLY_CUES.has(text)) return;
  const openingServe = state.screen === 'live' && state.roundRally === 0 && !state.userActed && text === 'enter · serve the opening arc';
  // The looping untouched feed can call the opening hint again while a
  // blocked boost cue is still dwelling. Let the explicit cue own the HUD
  // until its short readability window expires.
  if (openingServe && state.message === 'serve first · Enter' && state.messageTimer > 0) return;
  // resetRound is also called once while the menu is visible, so the opening
  // text can already match here. Re-arm it when PLAY transitions into live.
  if (state.screen === 'live' && !openingServe && (state.message === text || state.messageCooldown > 0)) return;
  state.message = text;
  const inRally = state.screen === 'live' && (state.roundRally > 0 || state.userActed || state.engaged);
  // The opening serve is the one instruction worth showing. It must be
  // visible immediately after PLAY so a new player is never guessing that
  // Enter launches the first authored arc.
  // Keep the single actionable opening hint present until the player serves.
  // All ordinary rally cues still use the short event-only dwell below.
  state.messageTimer = openingServe ? 999 : inRally ? .42 : 0;
  state.messageCooldown = inRally ? 1.45 : 0;
  ui.message.textContent = text;
  ui.message.classList.toggle('message-live', state.messageTimer > 0);
}
let aeroAudioContext = null;
function aeroTone(freq = 440, duration = .08, gain = .026, type = 'sine') {
  try {
    aeroAudioContext ||= new AudioContext();
    if (aeroAudioContext.state === 'suspended') aeroAudioContext.resume().catch(() => {});
    const now = aeroAudioContext.currentTime;
    const oscillator = aeroAudioContext.createOscillator();
    const envelope = aeroAudioContext.createGain();
    oscillator.type = type; oscillator.frequency.setValueAtTime(freq, now);
    envelope.gain.setValueAtTime(.0001, now);
    envelope.gain.exponentialRampToValueAtTime(gain, now + .008);
    envelope.gain.exponentialRampToValueAtTime(.0001, now + duration);
    oscillator.connect(envelope).connect(aeroAudioContext.destination);
    oscillator.start(now); oscillator.stop(now + duration + .02);
    // Detuned glass harmonics give contacts a glossy major-9th shimmer instead
    // of a single debug beep, while the low oscillator adds a soft sub-thump.
    const harmony = aeroAudioContext.createOscillator();
    const harmonyGain = aeroAudioContext.createGain();
    harmony.type = 'triangle'; harmony.frequency.setValueAtTime(freq * 1.5, now);
    harmonyGain.gain.setValueAtTime(.0001, now);
    harmonyGain.gain.exponentialRampToValueAtTime(gain * .34, now + .012);
    harmonyGain.gain.exponentialRampToValueAtTime(.0001, now + duration * 1.15);
    harmony.connect(harmonyGain).connect(aeroAudioContext.destination);
    harmony.start(now); harmony.stop(now + duration * 1.15 + .02);
    if (gain > .03) {
      const sub = aeroAudioContext.createOscillator();
      const subGain = aeroAudioContext.createGain();
      sub.type = 'sine'; sub.frequency.setValueAtTime(110, now); sub.frequency.exponentialRampToValueAtTime(55, now + duration);
      subGain.gain.setValueAtTime(.0001, now); subGain.gain.exponentialRampToValueAtTime(gain * .18, now + .006); subGain.gain.exponentialRampToValueAtTime(.0001, now + duration);
      sub.connect(subGain).connect(aeroAudioContext.destination); sub.start(now); sub.stop(now + duration + .02);
    }
  } catch (_) { /* AudioContext is optional on locked-down browsers. */ }
}
const replayBuffer = { events: [], max: 80 };
function recordReplayEvent(type, data = {}) {
  // Preserve the event kind when touch metadata also has a `type` field.
  // The shot kind remains available as `shotType` for replay consumers.
  replayBuffer.events.push({ t: performance.now(), ...data, type });
  if (replayBuffer.events.length > replayBuffer.max) replayBuffer.events.shift();
}
function computeMatchGrade() {
  const won = state.scoreYou >= 5, lost = state.scoreCpu >= 5;
  const margin = won ? state.scoreYou - state.scoreCpu : lost ? state.scoreCpu - state.scoreYou : 0;
  const baseScore = state.maxRally + state.boosts * 2 + state.trickSpikes * 3 + Math.round(state.styleMeter / 25) - state.wipeouts * 2;
  const score = baseScore;
  // Grade the side that actually closed the set. Local Duel can be won by
  // Rose, and a one-sided result should read as a decisive finish instead of
  // incorrectly inheriting Gold's losing grade.
  if (lost) {
    if (state.mode === 'local') return score >= 28 ? 'S' : 'A';
    return baseScore >= 19 ? 'B' : 'C'; // a ranked loss never grades above B
  }
  // A closed set should feel like a result, even when the player chose a
  // low-style route. Keep the earned-rally score above the result floor.
  if (won) return score >= 28 ? 'S' : 'A';
  return score >= 28 ? 'S' : score >= 19 ? 'A' : score >= 10 ? 'B' : 'C';
}
window.__aeroReplay = () => replayBuffer.events.map(event => ({ ...event }));
window.__aeroSetCpuDifficulty = level => { state.cpuDifficulty = clamp(Number(level) || 2, 1, 3); return state.cpuDifficulty; };
function flashFrame(duration = 220) { frame.classList.remove('celebrate'); void frame.offsetWidth; frame.classList.add('celebrate'); setTimeout(() => frame.classList.remove('celebrate'), duration); }
function triggerSlowMo(duration = .28, factor = .28) { state.slowMo = Math.max(state.slowMo, duration); state.slowFactor = factor; }
function showCallout(word, sub, color = '#fff') { ui.word.textContent = word; ui.sub.textContent = sub; ui.word.style.color = color; state.callout = 1.0; frame.classList.add('callout'); }
function updatePracticeHud() {
  if (!ui.practicePanel) return;
  ui.practiceSpeed.textContent = practice.speed.toFixed(1);
  ui.practiceAccel.textContent = practice.accel.toFixed(0);
  ui.practiceBrake.textContent = practice.brake.toFixed(0);
  const velocity = Math.hypot(player.vx, player.vz);
  ui.practiceReadout.textContent = `X ${player.x.toFixed(2)} · Z ${player.z.toFixed(2)} · SPD ${velocity.toFixed(2)} · HEADING ${THREE.MathUtils.radToDeg(-look.yaw).toFixed(0)}°`;
  practicePad.position.set(player.x, .05, player.z);
  practiceHeading.position.set(player.x, .06, player.z);
  practiceHeading.rotation.y = look.yaw;
}
function updateHud() {
  frame.classList.toggle('in-game', state.screen === 'live' || state.screen === 'practice');
  frame.classList.toggle('point-pause', state.screen === 'point');
  frame.classList.toggle('paused', state.paused && state.screen === 'live');
  ui.player.textContent = state.scoreYou;
  ui.enemy.textContent = state.scoreCpu;
  if (ui.rallyYou && ui.rallyCpu && ui.rallyPractice) {
    ui.rallyYou.textContent = state.scoreYou;
    ui.rallyCpu.textContent = state.scoreCpu;
    ui.rallyScore.hidden = practice.active || tutorialPlay.active;
    ui.rallyPractice.hidden = !(practice.active || tutorialPlay.active);
    ui.rallyPractice.textContent = practice.active ? 'PRACTICE' : 'TUTORIAL';
  } else ui.rally.textContent = practice.active ? 'PRACTICE' : tutorialPlay.active ? 'TUTORIAL' : `${state.scoreYou}  ·  ${state.scoreCpu}`;
  ui.message.textContent = state.message;
  state.matchGrade = computeMatchGrade();
  updateWorldScore();
  if (ui.grade) ui.grade.textContent = `GRADE ${state.matchGrade}`;
  if (ui.stats) ui.stats.textContent = `BEST ${state.maxRally} · BOOST ${state.boosts}`;
  if (ui.style) ui.style.textContent = `STYLE ${Math.round(state.styleMeter)}%`;
  ui.energy.style.width = `${player.energy}%`;
  ui.energyLabel.textContent = `${Math.round(player.energy)}%`;
  if (ui.styleBar) ui.styleBar.style.width = `${state.styleMeter}%`;
  if (ui.styleLabel) ui.styleLabel.textContent = `${Math.round(state.styleMeter)}`;
  if (ui.practiceCrosshair) ui.practiceCrosshair.hidden = !(state.screen === 'live' || state.screen === 'practice');
  if (tutorialPlay.active) updateTutorialPlayHud();
  updatePracticeHud();
}
function resetAvatarRagdoll(a) {
  if (a.ragdoll) {
    a.ragdoll.active = false;
    a.ragdoll.mode = 'none';
    a.ragdoll.timer = 0;
    a.ragdoll.elapsed = 0;
    a.ragdoll.recoverTimer = 0;
    a.ragdoll.recoverSnap = null;
    a.ragdoll.recoverToAir = false;
    a.ragdoll.recoverAction = null;
    for (const body of Object.values(a.ragdoll.bodies)) {
      body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
    }
  }
  a.action = 'idle';
  a.actionTimer = 0;
  a.trickName = '';
  a.wallRun = false;
  a.wallSide = 0;
  a.wallTimer = 0;
  a.wallCooldown = 0;
  a.divePending = null;
  a.diveCooldown = 0;
  a.diveRecoverFast = false;
  a.poseCache = null;
  a.poseTargetCache = null;
}
function resetPracticeState() {
  state.screen = 'practice'; state.paused = false; state.scoreYou = 0; state.scoreCpu = 0; state.rally = 0;
  look.yaw = 0; look.pitch = .04; look.dragging = false;
  if (document.pointerLockElement === canvas) document.exitPointerLock?.();
  player.x = 0; player.z = -5.4; player.y = 0; player.vx = player.vz = player.vy = 0; player.facing = 0; player.energy = 100;
  resetAvatarRagdoll(player); clearBufferedInput();
  setMessage('practice / free movement');
}
function setPracticeMode(active) {
  if (tutorialPlay.active) { if (!active) exitTutorialMode(); return; }
  practice.active = active;
  state.paused = false;
  practiceGroup.visible = active;
  ui.practicePanel.hidden = !active;
  ui.start.hidden = active;
  ui.end.hidden = true;
  frame.classList.remove('callout');
  [mate, mateWing, cpu, cpuMate, cpuWing].forEach(a => { a.root.visible = !active; a.ring.visible = !active; a.shadow.visible = !active; });
  trickHoops.forEach(hoop => { hoop.visible = active; });
  ballGroup.visible = !active; ballRing.visible = !active; ballTrail.forEach(m => { m.visible = !active; });
  frame.classList.toggle('tutorial-mode', false);
  if (ui.tutorialPlayHud) ui.tutorialPlayHud.hidden = true;
  if (ui.practiceTitle) ui.practiceTitle.textContent = 'PRACTICE DECK';
  if (ui.practiceExit) ui.practiceExit.textContent = 'EXIT PRACTICE';
  if (active) resetPracticeState(); else { state.screen = 'menu'; setMessage('ready on serve'); }
  updateHud();
}
function adjustPractice(field, delta) { practice[field] = clamp(practice[field] + delta, field === 'speed' ? 3 : 8, field === 'speed' ? 12 : 120); updatePracticeHud(); }

window.__aeroDebug = () => {
  const t = player.ragdoll?.bodies.torso.translation();
  const q = player.ragdoll?.bodies.torso.rotation();
  const h = player.ragdoll?.bodies.head.translation();
  return {
    screen: state.screen,
    map: state.map,
    scoreYou: state.scoreYou, scoreCpu: state.scoreCpu,
    grace: state.grace, roundRally: state.roundRally, userActed: state.userActed, playerTouched: state.playerTouched, lastTouch: state.lastTouch,
    cpu: { x: cpu.x, z: cpu.z, action: cpu.action, ragdoll: !!cpu.ragdoll?.active },
    cpuMate: { x: cpuMate.x, z: cpuMate.z, action: cpuMate.action, ragdoll: !!cpuMate.ragdoll?.active },
    mateWing: { x: mateWing.x, y: mateWing.y, z: mateWing.z, action: mateWing.action, ragdoll: !!mateWing.ragdoll?.active },
    cpuWing: { x: cpuWing.x, y: cpuWing.y, z: cpuWing.z, action: cpuWing.action, ragdoll: !!cpuWing.ragdoll?.active },
    player: {
      x: player.x, y: player.y, z: player.z, vx: player.vx, vz: player.vz, facing: player.facing,
      ragdoll: !!player.ragdoll?.active,
      ragdollMode: player.ragdoll?.mode ?? 'none',
      ragdollTimer: player.ragdoll?.timer ?? 0,
      ragdollJointCount: player.ragdoll?.joints?.length ?? 0,
      action: player.action ?? 'idle',
      actionTimer: player.actionTimer ?? 0,
      wallRun: !!player.wallRun,
      wallSide: player.wallSide ?? 0,
      wallTimer: player.wallTimer ?? 0,
      trickName: player.trickName ?? null,
      torsoY: t ? t.y : null,
      torsoQuat: q ? { x: q.x, y: q.y, z: q.z, w: q.w } : null,
      headY: h ? h.y : null
    },
    ball: { x: ballGroup.position.x, y: ballGroup.position.y, z: ballGroup.position.z, vx: ballState.vx, vy: ballState.vy, vz: ballState.vz, curveX: ballState.curveX, topspin: ballState.topspin, wind: ballState.wind },
    hitstop: state.hitstop,
    cpuPlay: { touches: cpuPlay.touches, next: cpuPlay.next === cpu ? 'cpu' : cpuPlay.next === cpuMate ? 'cpuMate' : cpuPlay.next === cpuWing ? 'cpuWing' : null, gap: cpuPlay.gap },
    wingAssist: { goldRally: state.mateWingAssistRally, cpuRally: state.cpuWingAssistRally, cpuSetup: state.cpuSetUp },
    tutorial: { active: tutorialPlay.active, step: tutorialPlay.step, successes: tutorialPlay.successes, awaitLanding: tutorialPlay.awaitLanding, moved: tutorialPlay.moved, jumped: tutorialPlay.jumped, dashed: tutorialPlay.dashed, diveUsed: tutorialPlay.diveUsed, completed: tutorialPlay.completed },
    styleMeter: state.styleMeter,
    aim: {
      x: aimState.target.x, y: aimState.target.y, z: aimState.target.z,
      dirX: aimState.dir.x, dirY: aimState.dir.y, dirZ: aimState.dir.z,
      lastTouchType: aimState.lastTouchType,
      lastTarget: { x: aimState.lastTarget.x, y: aimState.lastTarget.y, z: aimState.lastTarget.z }
    },
    look: { yaw: look.yaw, pitch: look.pitch },
    camera: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
    basis: getLookBasis(look.yaw, look.pitch),
    keys: Object.keys(keys), just: Object.keys(just),
    practice: { ...practice }
  };
};
// Deterministic smoke-test hook used by the local browser harness. It leaves
// the normal input path untouched and only exposes a ball launch for QA.
window.__aeroDebugLaunch = (from = 'you', type = 'spike') => {
  if (state.screen !== 'live') { state.screen = 'live'; resetRound(); }
  state.userActed = true; state.engaged = true; state.grace = 99;
  const source = from === 'cpu' ? cpu : from === 'cpuMate' ? cpuMate : from === 'cpuWing' ? cpuWing : player;
  const towardNet = from === 'cpu' || from === 'cpuMate' || from === 'cpuWing' ? -.35 : .35;
  ballGroup.position.set(source.x, type === 'spike' ? 3.0 : 1.55, source.z + towardNet);
  sendBall(from, type);
  return window.__aeroDebug();
};
// QA-only contact probe for the physical dive path. It is hidden from the HUD
// and lets the browser harness verify a real receive event at full extension.
window.__aeroDebugDive = () => {
  state.screen = 'live'; state.userActed = true; state.engaged = true; state.grace = 99;
  state.roundRally = 1; state.lastTouch = 'cpu'; state.touchCooldown = 0;
  resetAvatarRagdoll(player);
  player.x = -2.1; player.y = 0; player.z = -1.7; player.vx = player.vy = player.vz = 0; player.facing = 0;
  ballGroup.position.set(-2.0, 1.05, -1.05); ballState.vx = 0; ballState.vy = -1; ballState.vz = -3; ballState.curveX = 0; ballState.topspin = 0;
  keys.w = true; triggerDive(); delete keys.w;
  return window.__aeroDebug();
};

// Keys pressed immediately before a reset must not survive into the next
// practice rally. This includes the short jump buffer and the current-frame
// `just` edge used by Space.
function clearBufferedInput() {
  player.jumpBuffer = 0;
  delete just[' '];
  delete just.space;
  for (const key of Object.keys(inputBuffer)) delete inputBuffer[key];
}

function resetRound() {
  // Rally scoring hands the serve to the point winner in both solo and local
  // duel. The old mode gate meant Local Duel silently restarted every point
  // with Gold serving, so Rose could never own a fair serve sequence.
  const cpuServe = state.serveOwner === 'cpu';
  // Keep the player's actual court position across points. The court bounds
  // already keep them on the gold side, and preserving the lane avoids a
  // camera-visible baseline teleport when a point ends near the tape.
  player.x = clamp(player.x, -8.2, 8.2);
  const localCpuServe = cpuServe && state.mode === 'local';
  state.roundTime = 0; state.vQuiet = 0; state.messageTimer = 0; state.messageCooldown = 0; state.roundRally = localCpuServe ? 0 : (cpuServe ? 1 : 0); state.grace = 7.0; state.cpuCooldown = .8; state.touchCooldown = .4; state.lastTouch = 'cpu'; state.playerTouched = false; state.userActed = false; state.serveTossed = false; state.localServeFrame = false; state.localCpuServeReady = localCpuServe; state.cpuServe = cpuServe; state.engaged = false; state.cpuSaveAttemptRally = -1; state.cpuBlockAttemptRally = -1;
  cpuPlay.touches = 0; cpuPlay.next = null; cpuPlay.gap = Infinity; cpuPlay.blocker = null;
  player.swingLock = 0; player.airSwing = false; player.missedSpike = false; clearBufferedInput();
  trailReady = false;
  state.callout = 0; frame.classList.remove('callout');
  state.hitstop = 0; state.slowMo = 0; state.cpuSetUp = 0; state.setUpSpike = false; state.mateComboReady = 0; state.mateSetSpot = null; state.mateSetAssist = false; state.mateSetAssistRally = -1; state.mateWingAssistRally = -1; state.mateWingAssistDelay = 0; state.cpuWingAssistRally = -1; state.cpuWingAssistDelay = 0; frame.classList.remove('slowmo'); ballState.bounces = 0; ballState.netLock = 0; ballState.curveX = 0; ballState.topspin = 0; ballState.serve = null; ballState.contactTarget = null; ballState.contactStart = null; ballState.contactElapsed = 0; ballState.contactTimer = 0; ballState.contactDuration = .075; ballState.beat = null; ballState.fx = null; ballState.wind = activeMap().wind * (Math.random() < .5 ? -1 : 1);
  for (const avatar of [player, mate, mateWing, cpu, cpuMate, cpuWing]) {
    resetAvatarRagdoll(avatar);
    avatar.y = 0; avatar.vx = 0; avatar.vz = 0; avatar.vy = 0;
    avatar.action = 'idle'; avatar.actionTimer = 0; avatar.launchT = 0; if (avatar === mate) avatar.launchPeak = 4.6;
    avatar.launchHit = false; avatar.wallRun = false; avatar.wallSide = 0;
  }
  if (cpuServe && !localCpuServe) {
    cpu.x = clamp(cpu.x, -4.5, 4.5); cpu.y = 0; const serveZ = clamp(cpu.z, 6.2, 7.4); const launch = v(cpu.x + (Math.random() - .5) * .16, 2.08, serveZ - .24);
    const target = v(clamp(player.x + (Math.random() - .5) * 2.4, -8.6, 8.6), .32, -5.85);
    const solved = solveBallisticVelocity(launch, target, .98, NET_TOP_Y + .22, true, 1.25);
    ballGroup.position.copy(launch); ballState.vx = solved.vx; ballState.vy = solved.vy; ballState.vz = solved.vz; ballState.netLock = .02;
    cpu.action = 'serve'; cpu.actionDuration = .3; cpu.actionTimer = .3; cpu.facing = Math.atan2(target.x - cpu.x, target.z - cpu.z);
    showCallout('ROSE SERVE', 'read the drop · move under it', '#ff82c5'); setMessage('rose serve · move under it');
  } else if (localCpuServe) {
    const sin = Math.sin(cpu.facing), cos = Math.cos(cpu.facing);
    ballGroup.position.set(cpu.x - HOLD_X * cos - .32 * sin, 1.38, cpu.z + HOLD_X * sin - .32 * cos);
    ballState.vx = 0; ballState.vy = 0; ballState.vz = 0;
    setMessage('enter / J · rose serve');
  } else {
    // Before Enter the ball belongs to the player. Keeping it in the hand
    // envelope gives the opening a readable authored pose instead of a ball
    // that falls and respawns in a loop while the player is deciding.
    const sin = Math.sin(player.facing), cos = Math.cos(player.facing);
    ballGroup.position.set(player.x + HOLD_X * cos + .32 * sin, 1.38, player.z - HOLD_X * sin + .32 * cos);
    ballState.vx = 0; ballState.vy = 0; ballState.vz = 0;
    setMessage('enter · serve the opening arc');
  }
}

function resetGame() {
  if (practice.active) { resetPracticeState(); updateHud(); return; }
  state.scoreYou = 0; state.scoreCpu = 0; state.set = 1; state.rally = 0; state.roundRally = 0; state.maxRally = 0; state.boosts = 0; state.trickSpikes = 0; state.wipeouts = 0; state.styleMeter = 0; state.matchGrade = 'B'; state.serveOwner = 'you'; state.cpuServe = false; state.screen = 'live'; state.paused = false; state.pointTimer = 0; replayBuffer.events.length = 0;
  look.yaw = 0; look.pitch = .04; look.dragging = false;
  if (document.pointerLockElement === canvas) document.exitPointerLock?.();
  player.x = -2.1; player.z = -5.4; player.y = 0; player.vx = player.vz = player.vy = 0; player.facing = 0;
  mate.x = -.25; mate.z = -3.85; mate.y = 0; mate.launchT = 0; mate.launchPeak = 4.6; mate.launchHit = false; mate.launchCooldown = 0;
  mateWing.x = -6.9; mateWing.z = -7.8; mateWing.y = 0;
  cpu.x = 3.2; cpu.z = 5.3; cpu.y = 0;
  cpuMate.x = -3.2; cpuMate.z = 5.8;
  cpuWing.x = 6.9; cpuWing.z = 7.8; cpuWing.y = 0;
  for (const a of [player, mate, mateWing, cpu, cpuMate, cpuWing]) resetAvatarRagdoll(a);
  ballGroup.visible = true; ballRing.visible = true; ballTrail.forEach(m => { m.visible = true; });
  resetRound();
  ui.start.hidden = true; ui.end.hidden = true;
  updateHud();
}

function finishPoint(winner, reason) {
  if (state.screen !== 'live') return;
  if (winner === 'you') { state.scoreYou++; state.styleMeter = clamp(state.styleMeter + activeMap().styleBonus, 0, 100); }
  else { state.scoreCpu++; }
  // Rally scoring hands the next serve to the point winner. The first run
  // still belongs to the player, while later points follow the rally result.
  state.serveOwner = winner === 'you' ? 'you' : 'cpu';
  const winnerAvatar = winner === 'you' ? player : cpu;
  if (!avatarUnavailable(winnerAvatar) && !winnerAvatar.divePending) { if (winnerAvatar.y < .08) winnerAvatar.vy = 6.4; winnerAvatar.action = 'celebrate'; winnerAvatar.actionDuration = .62; winnerAvatar.actionTimer = .62; }
  state.screen = 'point'; state.pointTimer = 1.35; state.screenShake = .46; triggerSlowMo(.45, .30);
  setMessage(reason || (winner === 'you' ? 'clean finish' : 'ball down'));
  state.messageTimer = state.pointTimer;
  burst(ballGroup.position, winner === 'you' ? 0xffe238 : 0xff64b5, 46);
  burst(v(ballGroup.position.x, ballGroup.position.y + .25, ballGroup.position.z), winner === 'you' ? 0x8efaff : 0xff82c5, 28);
  showCallout(winner === 'you' ? 'POINT!' : 'RALLY LOST', winner === 'you' ? 'AERO FINISH · CLEAN LINE' : 'RESET · READ THE NEXT ARC', winner === 'you' ? '#fff36e' : '#ff9bd3'); flashFrame(320);
  state.matchGrade = computeMatchGrade();
  recordReplayEvent('point', { winner, reason, scoreYou: state.scoreYou, scoreCpu: state.scoreCpu, grade: state.matchGrade });
  aeroTone(winner === 'you' ? 740 : 260, .16, .045, winner === 'you' ? 'triangle' : 'sine');
  updateHud();
}

function sendBall(from, type = 'receive', opts = {}) {
  // CPU and teammate touches glide the ball into the visible hand envelope.
  // Solve the outgoing trajectory from that same contact point, rather than
  // from the pre-glide frame, or a high spike can be calculated as a moonball
  // and die into the tape.
  const launchFrom = ballState.contactTarget ? ballState.contactTarget.clone() : ballGroup.position.clone();
  // setUpSpike describes the current attack only. Every other touch clears it, so a
  // dug spike cannot make a CPU blocker jump at a teammate's next receive.
  if (from !== 'you') state.setUpSpike = type === 'spike' && (from === 'mate' || from === 'mateWing');
  if (from === 'you' || from === 'mate' || from === 'mateWing') {
    cpuPlay.touches = 0; cpuPlay.next = null; cpuPlay.gap = Infinity; cpuPlay.blocker = null;
  } else if (from === 'cpu' || from === 'cpuMate' || from === 'cpuWing') {
    // A roof block is a dead-ball stuff, so it starts a fresh possession on
    // the player's side instead of entering the receive -> set -> spike plan.
    if (type === 'block') {
      cpuPlay.touches = 0;
      cpuPlay.next = null;
      cpuPlay.blocker = null;
    } else {
      cpuPlay.touches += 1;
      // Every non-spike contact reserves the partner's next touch, including a
      // low receive. Clearing this on receive was the subtle reason the pair
      // sometimes abandoned a perfectly good dig in the back court.
      cpuPlay.next = state.mode === 'cpu' && type !== 'spike' && cpuPlay.touches < 3
        ? (cpuPlay.touches === 2 ? cpuWing : from === 'cpu' ? cpuMate : cpu)
        : null;
      if (type === 'spike') cpuPlay.blocker = null;
    }
  }
  if (from === 'you') {
    state.playerTouched = true; state.userActed = true;
    // Earned style tightens the flow slightly.  High and charged spikes get a
    // separate, readable pace boost so a committed aerial finish reaches the
    // target before a stationary block can simply wait under it.
    const aerialSpike = type === 'spike' && player.y > .65;
    const shotPace = opts.charged ? 1.55 : opts.parry ? 1.28 : aerialSpike ? 1.18 : 1;
    const shot = computePlayerShotFromLookRay(type, launchFrom, shotPace * styleFlowScale());
    ballState.vx = shot.vx;
    ballState.vy = shot.vy;
    ballState.vz = shot.vz;
    if (type !== 'spike' && shot.target.z < -.35 && state.lastTouch !== 'mate' && state.lastTouch !== 'mateWing') {
      state.mateComboReady = shot.flightTime + .8;
      state.mateSetSpot = { x: shot.target.x, z: shot.target.z };
      mate.assistCooldown = 0;
    }
    if (opts.charged) {
      state.trickSpikes++; state.styleMeter = clamp(state.styleMeter + 24, 0, 100);
      state.hitstop = .14; state.screenShake = Math.max(state.screenShake, .24); triggerSlowMo(.24, .30);
    }
    if (opts.parry) {
      state.hitstop = .18; state.styleMeter = clamp(state.styleMeter + 18, 0, 100); triggerSlowMo(.30, .22);
    } else if (type === 'spike' && !opts.charged) {
      // Freeze everyone while the ball glides in, then hold .05s and play .13s of slow motion from contact.
      if (ballState.contactTarget) { state.hitstop = ballState.contactTimer; state.slowFactor = .34; ballState.beat = [.05, .13]; }
      else { state.hitstop = .10; triggerSlowMo(.18, .34); }
    }
  } else if (from === 'mate' || from === 'mateWing') {
    // The teammate can save a bad ball with a high cooperative set, or finish a launch with a spike.
    const isAssistSet = type === 'set' || type === 'receive';
    const assistAvatar = from === 'mateWing' ? mateWing : mate;
    state.mateSetAssist = type === 'set';
    if (from === 'mateWing' && type === 'spike') { state.setUpSpike = true; state.mateWingAssistRally = -1; state.mateSetAssist = false; }
    const target = isAssistSet
      ? v(clamp(lerp(assistAvatar.x, player.x, .5), -8.2, 8.2), 2.55, -1.6)
      : v(clamp(ballGroup.position.x + (cpu.x >= 0 ? -3.2 : 3.2), -8.2, 8.2), .27, 5.6);
    const solved = solveBallisticVelocity(launchFrom, target, isAssistSet ? 1.05 : .72, isAssistSet ? 3.7 : 3.80);
    ballState.vx = solved.vx; ballState.vy = solved.vy; ballState.vz = solved.vz;
    assistAvatar.assistCount += isAssistSet ? 1 : 0;
  } else if (from === 'cpu' || from === 'cpuMate' || from === 'cpuWing') {
    const me = from === 'cpu' ? cpu : from === 'cpuMate' ? cpuMate : cpuWing;
    const partner = me === cpu ? cpuMate : cpu;
    let isCpuSpike = type === 'spike';
    if (state.mode === 'local') {
      const openCourtX = player.x >= 0 ? -6.4 : 6.4;
      const targetX = isCpuSpike ? clamp(openCourtX + (Math.random() - .5) * 1.6, -7.2, 7.2) : clamp(player.x * .65 + (Math.random() - .5) * 3.0, -7.2, 7.2);
      const targetZ = isCpuSpike ? -5.85 : clamp(player.z * .85 + (Math.random() - .5) * 1.4, -6.8, -3.2);
      const flight = isCpuSpike ? .94 : 1.15;
      const solved = solveBallisticVelocity(launchFrom, v(targetX, isCpuSpike ? .34 : 1.35, targetZ), flight, isCpuSpike ? 3.72 : 3.85);
      ballState.vx = solved.vx; ballState.vy = solved.vy; ballState.vz = solved.vz;
    } else if (type === 'block') {
      // A roof block leaves from the tape plane. Keeping the source close to
      // z=0 preserves clearance over the net instead of launching from the
      // blocker's backcourt position where the ball intersects the tape.
      // Deflect from a point already above the tape, then let gravity bring
      // the roof block down on the player's court. The short flight preserves
      // a real net crossing instead of a hidden teleport through the mesh.
      const target = v(clamp(player.x + (Math.random() - .5) * 1.0, -7.2, 7.2), .72, clamp(player.z + 1.35, -4.8, -1.6));
      const solved = solveBallisticVelocity(launchFrom, target, .42, NET_TOP_Y + .34);
      ballState.vx = solved.vx; ballState.vy = solved.vy; ballState.vz = solved.vz;
      state.cpuSetUp = 0;
    } else {
      // Touch one lifts to the partner's setting lane. Touch two lifts to the
      // original receiver's hitting lane. The third touch has a bounded shot
      // mix so the CPU reads as a team with choices instead of a fixed spike
      // machine.
      const touch = cpuPlay.touches;
      let cpuShotType = type;
      if (touch >= 3 && type === 'spike') {
        const roll = Math.random();
        cpuShotType = roll < .18 ? 'setterDump' : roll < .36 ? 'receive' : 'spike';
        type = cpuShotType;
        isCpuSpike = cpuShotType === 'spike';
      }
      const targetAvatar = touch === 2 ? cpuWing : partner;
      const lanes = [-6.4, 0, 6.4];
      const defenders = [player, mate, mateWing].filter(a => !avatarUnavailable(a));
      const openLane = lanes.reduce((best, lane) => {
        const bestGap = defenders.length ? Math.min(...defenders.map(a => Math.abs(a.x - best))) : 9;
        const laneGap = defenders.length ? Math.min(...defenders.map(a => Math.abs(a.x - lane))) : 9;
        return laneGap > bestGap ? lane : best;
      }, lanes[0]);
      // Casual keeps a readable lane closer to the player. Higher tiers still
      // attack the true open seam and only add a small placement jitter.
      const fairLane = lerp(openLane, player.x, clamp((2.4 - (Number(state.cpuDifficulty) || 1.5)) * .36, 0, .5));
      const attackX = clamp(fairLane + (Math.random() - .5) * 1.5, -7.2, 7.2);
      const target = touch >= 3
        ? cpuShotType === 'setterDump'
          ? v(attackX, .44, -1.55)
          : cpuShotType === 'receive'
            ? v(attackX, 1.18, -4.25)
            : v(attackX, .34, -5.85)
        : touch === 1
          ? v(clamp(partner.x, -7.2, 7.2), 2.72, clamp(partner.z - .55, 1.25, 6.2))
          : v(clamp(targetAvatar.x + (Math.random() - .5) * .55, -7.2, 7.2), 3.25, clamp(targetAvatar.z - .95, 1.25, 5.6));
      const cpuSpikeFlight = clamp(.60 - ((Number(state.cpuDifficulty) || 1.5) - 1.5) * .08, .48, .72);
      const flight = touch >= 3
        ? cpuShotType === 'spike' ? cpuSpikeFlight : cpuShotType === 'setterDump' ? .68 : .88
        : touch === 1 ? 1.0 : .82;
      const minNetClear = touch >= 3
        ? cpuShotType === 'spike' ? 3.74 : cpuShotType === 'setterDump' ? 3.78 : 3.95
        : 0;
      const solved = solveBallisticVelocity(launchFrom, target, flight, minNetClear, true, cpuShotType === 'spike' ? 2.7 : cpuShotType === 'setterDump' ? 1.2 : 0);
      ballState.vx = solved.vx; ballState.vy = solved.vy; ballState.vz = solved.vz;
      state.cpuSetUp = !isCpuSpike && touch === 2 ? solved.flightTime + .55 : 0;
      if (!isCpuSpike && touch === 2) { state.cpuWingAssistRally = state.roundRally + 1; state.cpuWingAssistDelay = .34; }
    }
  }
  // Aerodynamic steering persists briefly after contact. The player can bend
  // this during the hitstop window with mouse look, while topspin keeps spikes
  // dipping into the court instead of floating through the back line.
  ballState.curveX = from === 'you' ? (opts.curve ?? ((type === 'spike' || type === 'setterDump') ? clamp(aimState.dir.x * 3.2, -3.8, 3.8) : 0)) : 0;
  ballState.topspin = from === 'you' ? (opts.topspin ?? (type === 'spike' ? 2.7 : type === 'setterDump' ? 1.6 : 0)) : state.mode === 'cpu' && type === 'spike' && from !== 'mate' ? 2.7 : 0;
  ballState.bounces = 0;
  // A roof block is already at the tape and must be allowed to resolve the
  // real net crossing. The normal touch lockout remains for every other hit.
  ballState.netLock = type === 'block' ? .01 : .22;
  const priorTouch = state.lastTouch;
  state.lastTouch = from; state.rally++; state.roundRally++;
  if (tutorialPlay.active && from === 'you') {
    const expected = tutorialPlay.step === 2 ? type === 'receive'
      : tutorialPlay.step === 3 ? type === 'set'
        : tutorialPlay.step === 4 ? type === 'spike'
          : tutorialPlay.step === 5 ? type === 'receive' && tutorialPlay.diveUsed
            : false;
    if (expected) { tutorialPlay.awaitLanding = true; tutorialSetMessage('good contact · follow the arc'); }
  }
  if (from === 'mate' && type === 'set') { state.mateSetAssistRally = state.roundRally; state.mateWingAssistRally = state.roundRally; state.mateWingAssistDelay = .34; }
  if (from === 'you') state.mateWingAssistRally = -1;
  // Any planned partner touch gets a short reaction window. A ball sent over
  // the net keeps the normal defender lockout.
  // Player attacks need a short read window so the front defender can
  // contest the tape. Planned CPU partner touches keep their reaction delay.
  state.cpuCooldown = (from === 'you' || from === 'mate' || from === 'mateWing' || from === 'cpuWing') ? .08 : cpuPlay.next ? .38 : .45;
  state.touchCooldown = .22;
  const label = type === 'setterDump' ? 'DUMP' : type === 'spike' ? 'SPIKE' : type === 'set' ? 'SET' : 'RECEIVE';
  const sub = type === 'setterDump' ? 'soft hands · hard read' : type === 'spike' ? (opts.charged ? 'trick charge · break the block' : 'drive along your aim') : type === 'set' ? 'set it high' : 'every touch is a skill';
  const touchCue = type === 'spike' ? 'spike line' : type === 'setterDump' ? 'setter dump · over the tape' : type === 'set' ? 'high set' : from === 'you' ? 'perfect receive' : ''; if (touchCue) setMessage(touchCue);
  if (type === 'setterDump' || opts.charged) showCallout(label, sub, type === 'setterDump' ? '#8efaff' : '#ff98c8');
  const contactFx = () => {
    ballImpact = Math.max(ballImpact, type === 'spike' ? 1 : .45);
    starFlash(launchFrom, type === 'spike' || type === 'block' ? 2.10 : 1.7);
    const cpuFedAttack = from === 'you' && (priorTouch === 'cpu' || priorTouch === 'cpuMate');
    // Keep the mannequin's head clear during hitstop. AEROSET's contact
    // flash frames the ball instead of burying the silhouette in a particle
    // cloud, so lift the burst off the crown and use a tighter spike count.
    const burstOrigin = type === 'spike' ? launchFrom.clone().add(v(0, .16, 0)) : launchFrom;
    // Dive saves already carry a star flash and floor ring. Skip the cyan
    // sphere burst here so the source-like stretched mannequin stays readable
    // through the hitstop frame instead of being hidden by particles.
    const diveSaveFx = from === 'you' && !!player.divePending?.saved;
    if (!diveSaveFx) burst(burstOrigin, type === 'spike' ? 0xffef52 : 0x9cffff, type === 'spike' ? (cpuFedAttack ? 10 : 12) : 9);
    impactRing(launchFrom, from === 'mate' ? 0xfff078 : from !== 'you' ? 0xff82c5 : type === 'spike' ? 0xffef52 : 0x8efaff);
  };
  if (ballState.contactTarget) ballState.fx = contactFx; else contactFx();
  state.maxRally = Math.max(state.maxRally, state.roundRally);
  recordReplayEvent('touch', { from, type, shotType: type, rally: state.roundRally, x: ballGroup.position.x, y: ballGroup.position.y, z: ballGroup.position.z });
  aeroTone(type === 'spike' ? 620 : type === 'set' ? 480 : 340, type === 'spike' ? .13 : .07, type === 'spike' ? .042 : .022, type === 'spike' ? 'sawtooth' : 'sine');
  if (from === 'mate' || from === 'cpu' || from === 'cpuMate' || from === 'cpuWing') {
    // Every physical touch gets a tiny readable impact beat. Specials layer
    // their longer slow-mo on top, while ordinary receives stay responsive.
    state.hitstop = Math.max(state.hitstop, type === 'spike' || type === 'block' ? .07 : .035);
    if (type === 'spike' || type === 'block') triggerSlowMo(.12, .42);
    if (ballState.contactTarget) { ballState.beat = [state.hitstop, type === 'block' ? .22 : state.slowMo]; state.hitstop = state.slowMo = 0; }
  } else if (from === 'you' && type !== 'spike' && !opts.parry) {
    if (ballState.contactTarget) ballState.beat = [Math.max(state.hitstop, .05), state.slowMo];
    else state.hitstop = Math.max(state.hitstop, .028);
  }
  return type;
}

// Optional player opening serve. The reels start from a deliberate toss and
// this gives the player authorship of the first arc instead of waiting for an
// AI launch. Enter/R on the fresh serve uses the current look ray laterally.
function playerServe() {
  // A serve is a deliberate authored opening touch. Ignore it while the
  // mannequin is down or already in the serve beat so Enter cannot create an
  // invisible second contact during recovery.
  if (state.screen !== 'live' || state.roundRally > 0 || player.ragdoll?.active || player.ragdoll?.mode === 'recover' || player.divePending || player.action === 'serve' || ballState.serve) return false;
  // Enter serves from the player's current court lane. Keeping the avatar
  // where they are makes a late serve read as a physical action instead of a
  // camera-visible snap back to the baseline.
  state.userActed = true; state.engaged = true; state.grace = 99;
  const basis = getLookBasis(look.yaw, look.pitch);
  const side = player.z <= 0 ? 1 : -1;
  // The striking hand is above the head. Keep the launch on the same side of
  // the net as the player even if a serve is called close to the tape.
  const launchZ = side > 0
    ? Math.min(player.z + basis.flatForward.z * .32, -.32)
    : Math.max(player.z + basis.flatForward.z * .32, .32);
  // Ground serves keep the authored opening line. Airborne serves follow the
  // real hand height and current look target, so Enter feels like a contact
  // made by the player rather than a second invisible serve point.
  // A falling jump is already committed to the floor-facing serve pose. Treat
  // it as a grounded toss so the last quarter of a jump cannot create a
  // roof-piercing launch from a near-net contact.
  const airborneServe = player.y >= .45 && (player.vy > 0 || player.y + player.vy * .2 > 1.6);
  const launch = v(
    player.x + basis.flatForward.x * .32,
    2.04 + (airborneServe ? Math.max(0, player.y + player.vy * .16 - .37) : 0),
    launchZ
  );
  const target = airborneServe
    ? v(clamp(aimState.target.x, -8.8, 8.8), .32, side * clamp(side * aimState.target.z, 3, 6.4))
    : v(clamp(player.x + basis.flatForward.x * 7.0, -8.8, 8.8), .32, side * 5.9);
  const solved = solveBallisticVelocity(launch, target, .98, NET_TOP_Y + .22, true, 1.25);
  // The opening ball can already be in flight when the player claims the
  // serve. Glide it into the hand instead of teleporting it from the centre of
  // the court. This is visible for a few frames and keeps the serve physical.
  ballState.contactStart = ballGroup.position.clone();
  ballState.contactTarget = launch.clone();
  ballState.contactElapsed = 0;
  const toss = !airborneServe, beat = toss ? .46 : .20;
  ballState.contactTimer = beat;
  ballState.contactDuration = beat;
  // The toss leaves a hand that is still running, so keep its start relative to the player.
  ballState.serve = { target, fx: basis.flatForward.x, fz: basis.flatForward.z, side, toss, from: ballGroup.position.clone().sub(v(player.x, player.y, player.z)) };
  ballState.fx = null; ballState.beat = null; trailReady = false;
  ballState.vx = solved.vx; ballState.vy = solved.vy; ballState.vz = solved.vz;
  // A straight look should produce a straight serve. The previous right-axis
  // shortcut injected a full left curve at yaw 0 because basis.right.x is -1.
  ballState.curveX = clamp(basis.flatForward.x * 1.6, -2.2, 2.2); ballState.topspin = 1.4; ballState.netLock = .02;
  state.lastTouch = 'you'; state.playerTouched = true; state.rally++; state.roundRally = 1; state.touchCooldown = beat + .02; state.cpuCooldown = .08;
  if (tutorialPlay.active && tutorialPlay.step === 1) { tutorialPlay.awaitLanding = true; tutorialSetMessage('serve away · wait for the return drill'); }
  // Local Duel uses Enter for both the opening serve and Player 2's jump.
  // Mark this frame so the same physical key edge cannot also launch P2.
  state.localServeFrame = state.mode === 'local';
  player.action = 'serve'; player.actionDuration = player.actionTimer = toss ? .60 : .30; player.facing = look.yaw;
  showCallout('SERVE', 'aim the opening line', '#fff36a'); setMessage('serve away · read the return');
  // The serve ball glides into the hand for .20s. Fire the launch cue at the
  // actual contact beat so the flash does not finish before the hand reaches
  // the ball on slower frames.
  ballState.fx = () => { starFlash(ballGroup.position, 1.85); burst(ballGroup.position, 0xffef52, 12); aeroTone(520, .10, .03, 'triangle'); };
  recordReplayEvent('serve', { x: launch.x, y: launch.y, z: launch.z, targetX: target.x, targetZ: target.z });
  return true;
}

// Local Duel gives Rose a deliberate serve beat too. The ball waits in the
// second player's palm until Enter/J, so serve ownership is visible in the
// controls instead of firing as soon as the point pause ends.
function localCpuServe() {
  if (state.mode !== 'local' || state.screen !== 'live' || !state.localCpuServeReady || avatarUnavailable(cpu)) return false;
  const launch = ballGroup.position.clone();
  const target = v(clamp(player.x + (Math.random() - .5) * 2.2, -8.6, 8.6), .32, -5.85);
  const solved = solveBallisticVelocity(launch, target, .98, NET_TOP_Y + .22, true, 1.25);
  ballState.vx = solved.vx; ballState.vy = solved.vy; ballState.vz = solved.vz;
  ballState.curveX = 0; ballState.topspin = 1.2; ballState.netLock = .02; ballState.bounces = 0;
  state.localCpuServeReady = false; state.localServeFrame = true; state.userActed = true; state.engaged = true; state.grace = 99;
  state.lastTouch = 'cpu'; state.rally++; state.roundRally = 1; state.touchCooldown = .18; state.cpuCooldown = .08;
  cpu.action = 'serve'; cpu.actionDuration = cpu.actionTimer = .42; cpu.facing = Math.atan2(target.x - cpu.x, target.z - cpu.z);
  showCallout('ROSE SERVE', 'enter / J · send it back', '#ff82c5'); setMessage('rose serve away · read the return');
  starFlash(launch, 1.7); burst(launch, 0xff82c5, 10); aeroTone(420, .10, .03, 'triangle');
  recordReplayEvent('serve', { from: 'cpu', x: launch.x, y: launch.y, z: launch.z, targetX: target.x, targetZ: target.z });
  return true;
}

// True while the player is holding the ball before Enter.
const HOLD_X = -.36; // palm offset while holding the serve
function holdingServe() { return state.screen === 'live' && state.roundRally === 0 && !state.userActed && state.serveOwner === 'you' && !state.cpuServe && !ballState.serve; }
function tryTouch(type) {
  if (state.screen !== 'live' || state.touchCooldown > 0 || avatarUnavailable(player)) return;
  // The opening ball is a deliberate Enter serve. Do not let a buffered
  // receive or set accidentally skip the serve and start a free rally.
  if (state.roundRally === 0 && !state.cpuServe) { setMessage('serve first · Enter'); return; }
  // One player may not play the ball twice in a row.
  if (state.lastTouch === 'you' && state.roundRally > 0) { setMessage('one touch each · leave the next one'); return; }
  let shotType = type;
  // Commit the mannequin's facing at input time so a receive or set cannot
  // begin from the last strafe heading and swing across the back of the body.
  player.facing = look.yaw;
  const incomingSpeed = Math.hypot(ballState.vx, ballState.vy, ballState.vz);
  const ballToPlayer = Math.hypot(ballGroup.position.x - player.x, ballGroup.position.z - player.z);
  const nearNet = Math.abs(player.z) < 1.55 && Math.abs(ballGroup.position.z) < 1.25;
  const lowGroundedSpike = type === 'spike' && player.y < .65;
  const netBlock = (type === 'receive' || type === 'set') && player.y > .48 && nearNet && ballState.vz < -.2 && ballGroup.position.y > 2.35 && ballToPlayer < 2.85;
  if (lowGroundedSpike && !netBlock) { player.swingLock = Math.max(player.swingLock || 0, .18); player.missedSpike = true; setMessage('jump to spike · get under the ball'); return; }
  const idealContactY = player.y + 1.62;
  const contactTimingError = Math.abs(ballGroup.position.y - idealContactY);
  const perfectParry = type === 'receive' && ballState.vz < -1.2 && incomingSpeed > 9.5 && ballToPlayer < 1.25 && contactTimingError < .30 && ballGroup.position.y > 1.1 && ballGroup.position.y < 3.2;
  if (netBlock) {
    shotType = 'spike';
    player.action = 'block';
    player.actionDuration = .34;
    player.actionTimer = player.actionDuration;
    state.hitstop = .08; triggerSlowMo(.24, .24);
    state.styleMeter = clamp(state.styleMeter + 16, 0, 100);
  } else {
    player.action = type;
    player.actionDuration = type === 'spike' ? .40 : .42;
    player.actionTimer = player.actionDuration;
  }
  const basis = getLookBasis(look.yaw, 0);
  // Choose the shoulder from the incoming ball's local side, then keep the
  // contact point on that side of the look line. This is the readable
  // over-shoulder silhouette from the reels instead of a centered forehead hit.
  const localBallX = (ballGroup.position.x - player.x) * Math.cos(look.yaw)
    - (ballGroup.position.z - player.z) * Math.sin(look.yaw);
  // Preserve the side already chosen during the airborne wind-up. The source
  // silhouette commits to one shoulder before the swing, so rotating the view
  // between cocking and input must not swap the striking arm underneath it.
  const preCockedSide = player.cockSide;
  const spikeSide = shotType === 'spike' ? (preCockedSide ?? (localBallX >= 0 ? 1 : -1)) : (localBallX >= 0 ? 1 : -1);
  const shoulderOffset = shotType === 'spike' ? -spikeSide * .30 : 0;
  // Latch the same side that authored the contact target. This prevents a
  // previous airborne swing or cocked pose from handing the live solver the
  // opposite arm on the first contact frame.
  if (shotType === 'spike') {
    player.strikeSide = spikeSide;
    player.cockSide = spikeSide;
  }
  const hand = v(
    player.x + basis.flatForward.x * (shotType === 'spike' ? .34 : .35) + basis.right.x * shoulderOffset,
    player.y + (shotType === 'spike' ? 2.48 : shotType === 'set' ? 2.12 : 1.18),
    player.z + basis.flatForward.z * (shotType === 'spike' ? .34 : .35) + basis.right.z * shoulderOffset
  );
  const dist = ballGroup.position.distanceTo(hand);
  if (dist > (shotType === 'spike' ? 2.45 : 2.85)) {
    setMessage(shotType === 'spike' ? 'jump closer to spike' : 'move under the ball');
    return;
  }
  if (lowGroundedSpike && !netBlock) {
    player.action = 'idle';
    player.actionTimer = 0;
    setMessage('jump to spike · get under the ball');
    return;
  }
  // A grounded set close to the tape is a setter dump. It is deliberately
  // short and low so the CPU must step in and read the soft contact.
  if (!netBlock && shotType === 'set' && player.z > -2.45 && ballGroup.position.y < 2.8) shotType = 'setterDump';
  // Start the visible swing close to the actual contact frame. The game hit
  // resolves immediately, while the mannequin should already be in its
  // committed contact pose rather than beginning a stale wind-up.
  // The wind-up is shown in the air before the touch (see cocked in poseAvatar).
  // Starting the timer at 0 here would replay it after the hit instead.
  player.actionTimer = player.actionDuration * (shotType === 'spike' ? .92 : .44);
  const contactPoint = v(
    player.x + basis.flatForward.x * (shotType === 'spike' ? .34 : .48) + basis.right.x * shoulderOffset,
    // The source hit sits just above the forehead and forward over the
    // striking shoulder. Keeping it out in front makes the arm, ball, and
    // torso read as one contact line instead of an overhead marker.
    player.y + (shotType === 'spike' ? 2.48 : shotType === 'set' ? 2.18 : 1.35),
    player.z + basis.flatForward.z * (shotType === 'spike' ? .34 : .48) + basis.right.z * shoulderOffset
  );
  glideBallToContact(contactPoint);
  // Punchy active-ragdoll secondary spring recoil on hit without freezing player control.
  player.spring.headVelY += shotType === 'spike' ? -3.4 : 2.2;
  player.spring.pitch += shotType === 'spike' ? .42 : shotType === 'set' ? -.22 : .24;
  const trickSpike = shotType === 'spike' && (player.trickChargeTimer || 0) > 0;
  const assistedFinish = shotType === 'spike' && state.lastTouch === 'mate' && state.mateSetAssist && state.mateSetAssistRally === state.roundRally;
  if (trickSpike) { player.trickChargeTimer = 0; player.trickCharge = 0; }
  // Any airborne spike is a readable block opportunity. Earlier builds only
  // flagged trick and teammate finishes, which made a clean solo attack
  // invisible to the CPU's tape read and removed the defensive skill gap.
  state.setUpSpike = shotType === 'spike' && player.y > .52;
  sendBall('you', shotType, { charged: trickSpike, parry: perfectParry || netBlock, curve: netBlock ? clamp((ballGroup.position.x - player.x) * 3.4, -4, 4) : undefined });
  if (netBlock) {
    // A clean roof block stuffs the actual hitter. Keep the target bounded to
    // the front line so a distant backcourt defender never gets magnetized.
    const stuffed = [cpu, cpuMate, cpuWing]
      .filter(a => !avatarUnavailable(a) && a.z > .25 && a.z < 3.2)
      .sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z))[0];
    if (stuffed && Math.hypot(stuffed.x - player.x, stuffed.z - player.z) < 4.2) {
      stuffed.action = 'ragdoll';
      ragdollImpulse(stuffed, ballwardImpulse(stuffed, 5.6, 3.8), .84, { activeStrength: .12 });
      showCallout('STUFFED', 'roof hands win the point', '#fff36a');
      setMessage('stuffed hitter · cover the rebound');
      state.styleMeter = clamp(state.styleMeter + 8, 0, 100);
      aeroTone(190, .16, .045, 'sawtooth');
    }
  }
  if (assistedFinish) {
    state.styleMeter = clamp(state.styleMeter + 14, 0, 100);
    showCallout('MATE FINISH', 'receive → set → finish', '#fff36a');
    setMessage('co-op rhythm · finish the set');
    aeroTone(880, .11, .035, 'triangle');
  }
  if (perfectParry) { showCallout('PERFECT PARRY', 'frame the return at contact', '#8efaff'); state.hitstop = .18; triggerSlowMo(.36, .2); }
  else if (netBlock) showCallout('NET BLOCK', 'read the hitter · close the tape', '#fff36a');
}

// Local duel uses the rose avatar's own body and Enter key. It shares the
// physical contact check with the CPU path so a second player cannot teleport
// a return from across the court.
function tryLocalCpuTouch(type = 'receive') {
  if (state.screen !== 'live' || state.mode !== 'local' || state.touchCooldown > 0 || avatarUnavailable(cpu)) return;
  // Every rose hit in a duel is aimed over the net, so a second one in a row is a fault.
  if (state.lastTouch === 'cpu' && state.roundRally > 0) return;
  const handY = cpu.y + (type === 'spike' ? 1.82 : 1.22);
  const contact = Math.hypot(ballGroup.position.x - cpu.x, ballGroup.position.z - cpu.z, ballGroup.position.y - handY);
  if (contact > (type === 'spike' ? 2.55 : 2.95)) { setMessage('rose player · move under the ball'); return; }
  cpu.action = type; cpu.actionDuration = type === 'spike' ? .4 : .42; cpu.actionTimer = cpu.actionDuration;
  glideBallToContact(v(cpu.x, handY, cpu.z + (type === 'spike' ? -.42 : -.28)));
  sendBall('cpu', type);
}

function triggerTrick(kind = 'aero-flip') {
  if (avatarUnavailable(player) || (state.screen !== 'live' && state.screen !== 'practice')) return;
  if (player.y < .28) {
    setMessage('need airtime for an aero trick');
    return;
  }
  if (player.y < .48) {
    player.trickName = 'failed-trick';
    ragdollImpulse(player, { x: player.vx * .3, y: 2.8, z: player.vz * .3 }, .62, { spinZ: 4.8 });
    state.wipeouts++; state.styleMeter = Math.max(0, state.styleMeter - 12);
    recordReplayEvent('wipeout', { kind, x: player.x, z: player.z });
    showCallout('TRICK WIPEOUT', 'reset your launch timing', '#ff82c5'); flashFrame(180);
    aeroTone(150, .18, .03, 'sawtooth');
    return;
  }
  if ((player.trickCooldown || 0) > 0) return;
  player.trickCooldown = .32;
  player.action = 'trick';
  player.actionDuration = .72;
  player.actionTimer = .72;
  player.trickName = kind;
  // The next airborne spike stores the trick's momentum and converts it into
  // a stronger, slightly faster shot. The charge is intentionally brief so
  // players have to commit to the finish instead of banking it indefinitely.
  player.trickChargeTimer = .95;
  player.trickCharge = 1;
  if (tutorialPlay.active && tutorialPlay.step === 6) {
    tutorialPlay.successes++;
    if (tutorialPlay.successes >= 3) { tutorialPlay.completed = true; tutorialSetMessage('tutorial complete · free play unlocked'); showCallout('DECK COMPLETE', 'free play unlocked', '#fff36a'); }
    else tutorialSetMessage(`correct Aero Flip · ${tutorialPlay.successes} / 3 · repeat in the air`);
  }
  triggerSlowMo(.34, .25);
  player.spring.twist += 1.25;
  player.spring.pitch -= .55;
  player.vy += 2.2;
  showCallout('AERO FLIP', 'hold your line through the hoop', '#8efaff');
  burst(v(player.x, player.y + 1.0, player.z), 0xfff06a, 18); state.screenShake = .16; flashFrame(180);
}

// The save resolves while the mannequin is stretched across the floor. This
// keeps a dive physical and gives the player a readable contact window instead
// of converting every press straight into a ragdoll tumble.
function diveSave(a) {
  if (a !== player) return;
  const dive = a.divePending, ball = ballGroup.position;
  if (!dive || dive.saved || state.screen !== 'live' || state.touchCooldown > 0 || ball.z > .2) return;
  const along = clamp((ball.x - a.x) * dive.dx + (ball.z - a.z) * dive.dz, -.3, .45 + .6 * clamp((.30 - dive.timer) / .12, 0, 1));
  const lateral = Math.hypot(ball.x - a.x - dive.dx * along, ball.z - a.z - dive.dz * along);
  const vertical = Math.abs(ball.y - a.y - .8);
  if (Math.hypot(lateral, vertical) > .8) return;
  if (state.lastTouch === 'you' && state.roundRally > 0) { setMessage('one touch each · leave the next one'); return; }
  dive.saved = true;
  // Successful contact is a deliberate reward. The fast scramble is applied
  // only once the physical ragdoll reaches the floor and begins recovery.
  a.diveRecoverFast = true;
  ball.y = Math.max(ball.y, .85);
  sendBall('you', 'receive');
  showCallout('DIVE SAVE', 'full-extension recovery', '#9cffff');
}

function triggerDive() {
  if (holdingServe()) { explainBlockedBoost('serve first · Enter'); return; }
  // Do not let a dive interrupt the opening serve contact glide. The source
  // rhythm gives the toss and strike a readable authored beat first.
  if (player.ragdoll?.active || player.divePending || (player.ragdoll?.mode === 'recover') || (player.action === 'serve' && ballState.serve) || (player.diveCooldown || 0) > 0 || (state.screen !== 'live' && state.screen !== 'practice')) return;
  if (tutorialPlay.active && tutorialPlay.step === 5) tutorialPlay.diveUsed = true;
  const basis = getLookBasis(look.yaw, 0);
  const rawX = (keys.d ? 1 : 0) - (keys.a ? 1 : 0);
  const rawZ = (keys.w ? 1 : 0) - (keys.s ? 1 : 0);
  const rawLength = Math.hypot(rawX, rawZ);
  const moveSpeed = Math.hypot(player.vx, player.vz);
  const inputDx = rawLength > 0 ? (basis.right.x * rawX + basis.flatForward.x * rawZ) / rawLength : 0;
  const inputDz = rawLength > 0 ? (basis.right.z * rawX + basis.flatForward.z * rawZ) / rawLength : 0;
  const dx = rawLength > 0 ? inputDx : moveSpeed > .8 ? player.vx / moveSpeed : basis.flatForward.x;
  const dz = rawLength > 0 ? inputDz : moveSpeed > .8 ? player.vz / moveSpeed : basis.flatForward.z;
  // Hold a readable flat dive before releasing the
  // articulated rig. The source game sells the launch silhouette first, then
  // lets the limbs tumble on impact.
  player.divePending = { dx, dz, saved: false, timer: .30, impulse: { x: dx * 1.4, y: 0, z: dz * 1.4 }, opts: { spinX: dz * .5, spinY: 0, spinZ: -dx * .5 } };
  player.vx = dx * 8.6; player.vz = dz * 8.6; player.vy = Math.max(player.vy, 2.6); player.facing = Math.atan2(dx, dz);
  player.diveCooldown = .78;
  player.action = 'dive'; player.actionDuration = .30; player.actionTimer = .30;
  groundBurst(v(player.x, .1, player.z), 0x9cffff, 10); state.screenShake = .2; flashFrame(180);
}

// A blocked V press explains itself immediately, then stays quiet for one
// recharge window so mashing cannot drown out the actual gameplay cues.
function explainBlockedBoost(text) {
  if (state.vQuiet > 0) return;
  state.messageCooldown = 0;
  state.message = '';
  setMessage(text);
  // Pre-serve boosts are blocked on purpose, but the cue still needs a short
  // readable dwell before the persistent Enter hint returns. Without this,
  // setMessage() correctly updates the text while the HUD keeps it hidden.
  state.messageTimer = .9;
  ui.message.classList.add('message-live');
  if (state.messageTimer > 0) state.vQuiet = 2.8;
}

function launchMate() {
  if (state.screen !== 'live') return;
  // The serve toss is an authored contact beat. Do not let V hijack it into a
  // sky boost before the ball reaches the striking hand.
  if (ballState.serve || player.action === 'serve') { explainBlockedBoost('serve toss · wait for contact'); return; }
  if (mate.launchCooldown > 0 || mate.launchT > 0) { explainBlockedBoost('boost recharging'); return; }
  if (mate.ragdoll?.active || mate.ragdoll?.mode === 'recover' || player.divePending || player.ragdoll?.active || player.ragdoll?.mode === 'recover') {
    explainBlockedBoost("you're down · recover first");
    return;
  }
  // The high player boost belongs to an active rally. Before the opening
  // serve, V must remain a quiet blocked input so it cannot award style or
  // launch the player through the authored serve beat.
  const playerBoost = (state.roundRally > 0 || state.cpuServe)
    && Math.hypot(player.x - mate.x, player.z - mate.z) < 3.5
    && Math.hypot(ballGroup.position.x - player.x, ballGroup.position.z - player.z) < 3.25
    && ballGroup.position.y > 2.45 && player.y < .8;
  if (playerBoost) {
    player.vy = 16.2; player.action = 'launch'; player.actionDuration = .72; player.actionTimer = .72;
    player.spring.headVelY -= 4.8; player.spring.pitch -= .42;
    mate.action = 'launch'; mate.actionDuration = .58; mate.actionTimer = .58;
    mate.launchCooldown = 2.8;
    triggerSlowMo(.38, .30); showCallout('BOOSTED', 'mate launch · finish from above', '#fff36e'); showMateLabel('BOOST ME', '#fff36e');
    burst(v(player.x, .42, player.z), 0xfff078, 28); state.screenShake = .22; flashFrame(220);
    if (state.roundRally > 0 || state.cpuServe) state.userActed = true;
    state.boosts++; state.styleMeter = clamp(state.styleMeter + 12, 0, 100);
    recordReplayEvent('boost', { target: 'you', x: player.x, z: player.z }); aeroTone(650, .14, .034, 'triangle');
    return;
  }
  // A teammate who has just touched the ball is already in the co-op rhythm.
  // V should not re-launch that same body through its own set, which used to
  // create a spectacular-looking but unusable fly-by. The valid player boost
  // branch above remains available for the intended sky-boost finish.
  if (state.roundRally > 0 && (state.lastTouch === 'mate' || state.lastTouch === 'mateWing')) {
    setMessage('mate set · finish the next arc');
    return;
  }
  // Never let a teammate launch touch the looping opening feed before the
  // player has explicitly served it. This closes the jump+V and low-arc V
  // paths that bypass the grounded player-boost guard.
  if (state.roundRally === 0 && !state.cpuServe) {
    explainBlockedBoost('serve first · Enter');
    return;
  }
  if (state.roundRally > 0 && state.lastTouch !== 'you') { explainBlockedBoost('receive first · then boost'); return; }
  // Aim at the ball's predicted hand-contact point instead of the current
  // ball position. This keeps the boost physical and prevents a fly-by when
  // the rally is already moving across the court.
  const meetP = .42, meetT = meetP * .78;
  const meetX = ballGroup.position.x + ballState.vx * meetT, meetZ = ballGroup.position.z + ballState.vz * meetT;
  const meetY = ballGroup.position.y + ballState.vy * meetT - .5 * mapGravity() * meetT * meetT;
  const meetFlat = Math.hypot(meetX - mate.x, meetZ - mate.z);
  if (meetFlat > 4.0 || meetY < mate.y + 1.35 || meetY > mate.y + 5.15) {
    explainBlockedBoost('too far · lead the launch');
    return;
  }
  // Only commit the launch state after the predicted meet passes validation.
  // Setting launchT before the early return made a rejected V press continue
  // through the arc with the previous target.
  mate.launchT = .001;
  mate.launchFrom.set(mate.x, mate.y, mate.z);
  // Keep the root a short step behind the predicted ball so the raised hands
  // meet it in front of the head. The source silhouette reads as a forward
  // reach, not a ball passing through the mannequin's skull.
  // Keep the launch silhouette readable toward the net instead of twisting
  // fully sideways toward the predicted ball. Opus measured this ±0.6 rad
  // envelope as the cleanest compromise between contact rate and landings.
  mate.facing = clamp(Math.atan2(meetX - mate.x, meetZ - mate.z), -.6, .6);
  const forwardX = Math.sin(mate.facing), forwardZ = Math.cos(mate.facing);
  const handMeetX = meetX - forwardX * .26, handMeetZ = meetZ - forwardZ * .26;
  mate.launchTarget.set(clamp(mate.x + (handMeetX - mate.x) / meetP, -9, 9), 0, clamp(mate.z + (handMeetZ - mate.z) / meetP, -7, -.7));
  // The launch pose's raised hands sit about 2.30 m above the root at the
  // contact beat. Calibrate to that envelope for clean head clearance.
  mate.launchPeak = clamp((meetY - 2.30) / .81, .2, 4.6);
  mate.launchHit = false;
  mate.launchCooldown = 5;
  mate.action = 'launch';
  mate.actionTimer = 1.0;
  triggerSlowMo(.30, .35);
  showCallout('TWIN BOOST', 'launch your teammate sky-high', '#ffffff'); showMateLabel('BOOST ME', '#ffffff');
  setMessage('teammate launch · aim for the spike');
  burst(v(mate.x, .4, mate.z), 0xfff078, 24); state.screenShake = .18; flashFrame(200);
  if (state.roundRally > 0 || state.cpuServe) state.userActed = true;
  state.boosts++; state.styleMeter = clamp(state.styleMeter + 8, 0, 100);
  recordReplayEvent('boost', { x: mate.x, z: mate.z });
  aeroTone(520, .12, .03, 'triangle');
}

function updateMate(dt) {
  if (state.mode === 'local') return;
  if (avatarUnavailable(mate)) {
    mate.launchCooldown = Math.max(0, mate.launchCooldown - dt);
    return;
  }
  // Recovery is owned by the ragdoll blend in updateAvatar. Keep the partner
  // out of assist/launch steering until that blend has restored the root, so a
  // late set cannot move the visible mannequin away from its recovering limbs.
  if (mate.ragdoll?.mode === 'recover') {
    mate.launchCooldown = Math.max(0, mate.launchCooldown - dt);
    mate.assistCooldown = Math.max(0, mate.assistCooldown - dt);
    return;
  }
  mate.actionTimer = Math.max(0, mate.actionTimer - dt);
  if (mate.actionTimer <= 0 && (mate.action !== 'launch' || mate.launchT <= 0)) mate.action = 'idle';
  if (mate.launchT > 0) {
    mate.launchT += dt / .78;
    const p = clamp(mate.launchT, 0, 1);
    const prevX = mate.x, prevY = mate.y, prevZ = mate.z;
    mate.x = lerp(mate.launchFrom.x, mate.launchTarget.x, p);
    mate.z = lerp(mate.launchFrom.z, mate.launchTarget.z, p);
    mate.y = Math.sin(p * Math.PI * .72) * mate.launchPeak;
    mate.vx = (mate.x - prevX) / Math.max(dt, .001);
    mate.vy = (mate.y - prevY) / Math.max(dt, .001);
    mate.vz = (mate.z - prevZ) / Math.max(dt, .001);
    if (!mate.launchHit && p > .40) {
      const handY = mate.y + 2.22;
      const flat = Math.hypot(ballGroup.position.x - mate.x, ballGroup.position.z - mate.z);
      const vertical = Math.abs(ballGroup.position.y - handY);
      const contact = Math.hypot(flat, vertical);
      // V-boost is an authored launch, but the spike still has to meet the
      // raised hands. A chest-sized radius let an early V press fire the shot
      // up to a metre before the ball reached the mannequin.
      if (contact < 1.18 && flat < 1.02 && vertical < .62 && state.touchCooldown <= 0 && state.lastTouch !== 'mate' && state.lastTouch !== 'mateWing' && (state.roundRally > 0 || state.cpuServe)) {
        mate.launchHit = true; state.userActed = true;
        mate.action = 'spike'; mate.actionDuration = .34; mate.actionTimer = .34;
        sendBall('mate', 'spike');
        showCallout('TWIN SPIKE', 'contact made in flight', '#fff06a');
        burst(v(mate.x, mate.y + 1.2, mate.z), 0xfff078, 16);
        // Release teammate into a genuine Rapier jointed ragdoll tumble after actual contact.
        mate.launchT = 0;
        ragdollImpulse(mate, { x: (Math.random() - .5) * 3.2, y: 1.6, z: -2.6 }, 1.1, {
          spinX: -5.2,
          spinY: (Math.random() - .5) * 4.5,
          spinZ: (Math.random() - .5) * 4.5
        });
      }
    }
    if (!mate.launchHit && p >= 1) {
      // Release the missed launch at its real apex into Rapier instead of
      // snapping the teammate from the arc to the floor.
      const missVx = mate.vx, missVz = mate.vz;
      mate.launchT = 0;
      ragdollImpulse(mate, { x: missVx * .18, y: -2.4, z: missVz * .18 }, .86, { spinX: missVz * .12, spinZ: -missVx * .12 });
      setMessage('twin boost missed · lead the launch');
    }
  } else {
    mate.assistCooldown = Math.max(0, mate.assistCooldown - dt);
    const ballIncoming = state.screen === 'live' && (state.lastTouch === 'cpu' || state.lastTouch === 'cpuMate' || state.lastTouch === 'cpuWing') && ballGroup.position.z < -.25 && ballState.vz < -.15 && ballGroup.position.y < 5.6;
    const landing = estimateBallLanding(ballGroup.position, ballState);
    const mateDistance = Math.hypot(landing.x - mate.x, landing.z - mate.z);
    const playerDistance = Math.hypot(ballGroup.position.x - player.x, ballGroup.position.z - player.z);
    // The actual V press already delivers the one-shot BOOST ME label. Do not
    // re-add it every frame while the player simply happens to be nearby.
    // Repeating this floating label was the main source of HUD noise in long
    // rallies and made the special boost feel less special.
    const playerCalledSet = state.mateComboReady > 0 && state.lastTouch === 'you' && state.touchCooldown <= 0;
    // The teammate is cooperative after the player has made a readable play.
    // It must never steal the opening serve and turn an untouched fresh run
    // into an unavoidable CPU loss.
    // A close player owns the finish window after a set. Let the teammate
    // spike only when the player is genuinely out of position, which prevents
    // both bodies from committing to the same ball on the same frame.
    // The close player owns the third touch. A distant player gets a real wing-player finish.
    // A teammate can finish its own set when the player is genuinely out of
    // position. This creates a readable receive -> set -> finish rhythm while
    // keeping the nearby player as the default owner of the attack window.
    // A set cannot be finished by the same teammate that just touched it.
    // The wing player owns the distant third touch, preserving one-touch-per-
    // actor while the nearby player still gets the clear spike window.
    const mateSetFinish = false;
    const toBallX = landing.x - player.x, toBallZ = landing.z - player.z, toBall = Math.hypot(toBallX, toBallZ);
    const playerOwnsBall = ballIncoming && !avatarUnavailable(player) && !playerCalledSet && toBall < landing.time * 8 + 1.1
      && (toBall < 1.3 || (player.vx * toBallX + player.vz * toBallZ) / toBall > 2);
    const assisting = !playerOwnsBall && state.userActed && (ballIncoming || playerCalledSet || mateSetFinish) && mate.assistCooldown <= 0 && state.touchCooldown <= 0 && mateDistance < 8.5 && (playerDistance > 2.2 || playerCalledSet || mateSetFinish);
    const setterCall = playerCalledSet && state.lastTouch === 'you' && state.mateSetSpot;
    const meet = setterCall ? estimateBallLanding(ballGroup.position, ballState, Math.min(2.2, ballGroup.position.y - .05)) : null;
    // Idle support lives in the opposite half of the back lane.  This leaves
    // the player's current line open for a read or a jump instead of parking
    // the teammate on their shoulder between rallies.
    const idleLaneX = player.x >= 0 ? -3.8 : 3.8;
    const desiredX = setterCall ? clamp(meet.x, -8.6, 8.6) : assisting ? clamp(landing.x, -9.2, 9.2) : idleLaneX;
    const desiredZ = setterCall ? clamp(meet.z, -6.9, -1.2) : assisting ? clamp(landing.z, -7.4, -1.2) : -4.35;
    const moveRate = setterCall ? 9.0 : assisting ? 7.4 : 3.5;
    // Give the partner real acceleration and braking. The previous position
    // clamp made every target change a hard 0→speed→0 step, which read as
    // teleporting even though the contact solver itself was stable. Reuse the
    // avatar velocity state so the receive/set timing stays deterministic while
    // starts, stops, and reversals carry a small physical lead-in.
    const safeDt = Math.max(dt, .001);
    const dxToTarget = desiredX - mate.x;
    const dzToTarget = desiredZ - mate.z;
    const targetVx = clamp((dxToTarget / safeDt), -moveRate, moveRate);
    const targetVz = clamp((dzToTarget / safeDt), -moveRate, moveRate);
    const accel = setterCall ? 60 : assisting ? 36 : 24;
    const brake = setterCall ? 72 : assisting ? 44 : 32;
    // Cap the final approach by braking distance. This keeps a partner who is
    // already moving fast from arriving at full speed and then stopping on a
    // single overshoot-clamp frame.
    const brakeLimitedVx = Math.sign(targetVx) * Math.min(Math.abs(targetVx), Math.sqrt(Math.max(0, 2 * brake * Math.abs(dxToTarget))));
    const brakeLimitedVz = Math.sign(targetVz) * Math.min(Math.abs(targetVz), Math.sqrt(Math.max(0, 2 * brake * Math.abs(dzToTarget))));
    const currentSpeed = Math.hypot(mate.vx, mate.vz);
    const targetSpeed = Math.hypot(brakeLimitedVx, brakeLimitedVz);
    const reversing = (mate.vx * targetVx < 0) || (mate.vz * targetVz < 0);
    const rate = reversing || targetSpeed < currentSpeed ? brake : accel;
    const maxDeltaV = rate * safeDt;
    mate.vx += clamp(brakeLimitedVx - mate.vx, -maxDeltaV, maxDeltaV);
    mate.vz += clamp(brakeLimitedVz - mate.vz, -maxDeltaV, maxDeltaV);
    const nextX = mate.x + mate.vx * safeDt;
    const nextZ = mate.z + mate.vz * safeDt;
    if ((desiredX - mate.x) * (desiredX - nextX) <= 0) {
      mate.x = desiredX;
      // Keep a small residual so the pose and velocity settle together.
      // The next frame's braking target is zero and decays this naturally.
      mate.vx *= .35;
    } else mate.x = nextX;
    if ((desiredZ - mate.z) * (desiredZ - nextZ) <= 0) {
      mate.z = desiredZ;
      mate.vz *= .35;
    } else mate.z = nextZ;
    const underPass = setterCall && Math.hypot(ballGroup.position.x - mate.x, ballGroup.position.z - mate.z) < .75;
    if (assisting && !underPass && ballGroup.position.y > 2.25 && ballState.vy <= -3 && mate.y <= .03 && Math.hypot(ballGroup.position.x - mate.x, ballGroup.position.z - mate.z) < 2.25) {
      mate.vy = 10.8;
      mate.action = 'jump'; mate.actionDuration = .42; mate.actionTimer = .42;
    }
    mate.vy -= (mate.vy > 0 ? 26 : 32) * dt;
    mate.y += mate.vy * dt;
    if (mate.y < 0) { mate.y = 0; mate.vy = 0; }
    const mateContactY = ballGroup.position.y > (setterCall ? 2.45 : 3.15) ? mate.y + 1.86 : mate.y + 1.25;
    const contact = Math.hypot(ballGroup.position.x - mate.x, ballGroup.position.z - mate.z, ballGroup.position.y - mateContactY);
    // Begin the platform before the final contact frame. This short visual
    // preparation makes a receive read as an athletic play instead of an
    // avatar changing pose only after the ball has already moved.
    const mateSpikeWindow = mateSetFinish && ballGroup.position.y > 2.65 && state.roundRally > 1;
    if (assisting && (!setterCall || ballState.vy <= .5) && contact < 2.9 && ballGroup.position.y < 4.9) {
      if (mate.action !== 'receive' && mate.action !== 'set' && mate.action !== 'spike') {
        mate.action = mateSpikeWindow ? 'spike' : (ballGroup.position.y > (setterCall ? 2.45 : 2.9) ? 'set' : 'receive');
        mate.actionDuration = .38;
        mate.actionTimer = .38;
      } else if (setterCall) mate.actionTimer = Math.max(mate.actionTimer, .2);
    }
    if (assisting && contact < 2.9) {
      const aimDx = ballGroup.position.x - mate.x, aimDz = ballGroup.position.z - mate.z;
      if (aimDx * aimDx + aimDz * aimDz > .04) mate.facing = dampAngle(mate.facing, Math.atan2(aimDx, aimDz), 14, dt);
    }
    // Let the player's own pass finish its arc: take it on the way down, never while it is still rising.
    if (assisting && (!setterCall || ballState.vy <= 0) && contact < (mate.y > .3 ? 2.05 : underPass ? 1.1 : 1.7) && ballGroup.position.y < 4.9) {
      const assistType = mateSpikeWindow ? 'spike' : (ballGroup.position.y > (setterCall ? 2.45 : 2.9) ? 'set' : 'receive');
      mate.action = assistType;
      mate.actionDuration = .48;
      mate.actionTimer = mate.actionDuration;
      // Resolve the touch at the teammate's actual hand envelope so the set
      // reads as a body contact instead of a ball that changes direction a
      // metre away from the mannequin.
      // Commit the teammate's torso toward the actual contact before the
      // overhead pose is evaluated.  The old global face-all-avatars pass
      // happened to hide this missing set-facing commit, but made every
      // mannequin swivel toward one ball.  Keeping it local preserves the
      // source-like team silhouettes while making the set read as physical.
      if (assistType === 'spike') {
        const spikeDx = ballGroup.position.x - mate.x, spikeDz = ballGroup.position.z - mate.z;
        if (spikeDx * spikeDx + spikeDz * spikeDz > .04) mate.facing = Math.atan2(spikeDx, spikeDz);
        mate.contactFacing = mate.facing;
        // A teammate finish uses the actual hand envelope and sends the ball
        // across the tape. It is a bounded third-touch variation, so the
        // cooperative rhythm stays readable without becoming automatic.
        glideBallToContact(v(mate.x + Math.sin(mate.facing) * .46, mate.y + 1.86, mate.z + Math.cos(mate.facing) * .46), .048);
      } else if (assistType === 'set') {
        const setDx = ballGroup.position.x - mate.x, setDz = ballGroup.position.z - mate.z;
        if (setDx * setDx + setDz * setDz > .04) mate.facing = Math.atan2(setDx, setDz);
        mate.contactFacing = mate.facing;
        // Keep the set ball clearly above the head and just outside the hands.
        // The wider forward envelope avoids a head overlap while retaining the
        // teammate's committed facing through the short glide.
        glideBallToContact(v(mate.x + Math.sin(mate.facing) * .60, mate.y + 2.42, mate.z + Math.cos(mate.facing) * .60), .042);
      }
      else {
        const digX = ballGroup.position.x - mate.x, digZ = ballGroup.position.z - mate.z, digLen = Math.max(.001, Math.hypot(digX, digZ));
        mate.facing = Math.atan2(digX, digZ);
        glideBallToContact(v(mate.x + digX / digLen * .76, mate.y + .92, mate.z + digZ / digLen * .76), .062);
      }
      sendBall('mate', assistType);
      mate.actionTimer = mate.actionDuration * .46;
      // A set must leave a short recovery window so the same teammate can
      // physically finish its own arc. Digs still need the longer reset.
      mate.assistCooldown = assistType === 'set' ? 1.15 : 1.45;
      if (assistType === 'spike') {
        state.styleMeter = clamp(state.styleMeter + 10, 0, 100);
        showCallout('MATE SPIKE', 'receive → set → finish', '#fff36a');
        showMateLabel('MATE SPIKE', '#fff36e');
        setMessage('teammate finish · cover the return');
      } else {
        showMateLabel(assistType === 'set' ? 'SET' : 'DIG SAVE', assistType === 'set' ? '#fff36e' : '#8efaff');
        setMessage(assistType === 'set' ? 'teammate assist · jump in for the finish' : 'teammate dig · stay in the play');
      }
    }
    mate.launchCooldown = Math.max(0, mate.launchCooldown - dt);
  }
}

// Third-lane wing players cover space with a small physical-looking shuffle.
// They never claim a touch, but their movement makes the 3v3 court read as a
// living team instead of two decorative statues.
function updateWing(a, goldSide, dt) {
  if (state.mode === 'local') return;
  if (avatarUnavailable(a) || state.screen !== 'live') return;
  const cpuWingFinish = a === cpuWing && !goldSide && state.cpuWingAssistRally === state.roundRally && (state.lastTouch === 'cpu' || state.lastTouch === 'cpuMate') && state.cpuSetUp > 0;
  const wingFinish = (a === mateWing && goldSide && state.mateWingAssistRally === state.roundRally && state.lastTouch === 'mate' && state.userActed) || cpuWingFinish;
  if (wingFinish) {
    if (goldSide) state.mateWingAssistDelay = Math.max(0, state.mateWingAssistDelay - dt);
    else state.cpuWingAssistDelay = Math.max(0, state.cpuWingAssistDelay - dt);
    // The player-side wing can yield to a nearby player contest. The CPU
    // wing must not yield to its own setter or to a net challenge before the
    // ball crosses back, otherwise its third touch disappears mid-rally.
    const contestDistance = goldSide
      ? Math.hypot(ballGroup.position.x - player.x, ballGroup.position.z - player.z)
      : Infinity;
    const crossedBack = goldSide ? ballGroup.position.z > .25 : ballGroup.position.z < -.25;
    if ((goldSide && contestDistance <= 2.8) || crossedBack || ballGroup.position.y < .28) {
      if (goldSide) state.mateWingAssistRally = -1;
      else state.cpuWingAssistRally = -1;
    }
  }
  const landing = estimateBallLanding(ballGroup.position, ballState, wingFinish ? Math.min(3.2, ballGroup.position.y - .05) : .27);
  const threat = state.roundRally > 0 && (wingFinish || (goldSide ? state.userActed && ballState.vz < -.1 : ballState.vz > .1));
  const zHome = goldSide ? -7.8 : 7.8;
  const zTarget = threat ? clamp(landing.z + (goldSide ? -.35 : .35), goldSide ? -8.15 : wingFinish ? 1.6 : 6.1, goldSide ? -1.6 : 8.35) : zHome;
  const xTarget = wingFinish
    ? clamp(landing.x, -8.0, 8.0)
    : threat
      ? (goldSide ? clamp(landing.x * .42 - 3.8, -7.3, -3.8) : clamp(landing.x * .42 + 3.8, 3.8, 7.3))
      : (goldSide ? -6.9 : 6.9);
  a.prevVx = a.vx; a.prevVz = a.vz; a.prevVy = a.vy;
  const wingSpeed = wingFinish ? 9.2 : 3.4;
  const wingResponse = wingFinish ? 40 : 7.5;
  a.vx = approach(a.vx, clamp((xTarget - a.x) * (wingFinish ? 7 : 2.6), -wingSpeed, wingSpeed), dt * wingResponse);
  a.vz = approach(a.vz, clamp((zTarget - a.z) * (wingFinish ? 7 : 2.6), -wingSpeed, wingSpeed), dt * wingResponse);
  a.x = clamp(a.x + a.vx * dt, -8.0, 8.0);
  a.z = clamp(a.z + a.vz * dt, goldSide ? -8.25 : 1.35, goldSide ? -1.35 : 8.45);
  a.facing = dampAngle(a.facing, Math.atan2(ballGroup.position.x - a.x, ballGroup.position.z - a.z), 8, dt);
  if (a.y > .001 || Math.abs(a.vy) > .001) {
    a.vy -= (a.vy > 0 ? 26 : 32) * dt;
    a.y += a.vy * dt;
    if (a.y < 0) { a.y = 0; a.vy = 0; }
  }
  if (wingFinish && (goldSide ? state.mateWingAssistDelay : state.cpuWingAssistDelay) <= 0) {
    // Only the player-side wing should yield to a nearby player contest.
    // A CPU wing must keep its own contact window even when the opponent is
    // close to the tape on the other side of the net.
    const playerDistance = goldSide
      ? Math.hypot(ballGroup.position.x - player.x, ballGroup.position.z - player.z)
      : Infinity;
    const contactY = a.y + (a.y > .25 ? 2.08 : 1.5);
    const contact = Math.hypot(ballGroup.position.x - a.x, ballGroup.position.z - a.z, ballGroup.position.y - contactY);
    const flat = Math.hypot(ballGroup.position.x - a.x, ballGroup.position.z - a.z), by = ballGroup.position.y;
    if (playerDistance > 2.8 && by > 2.6 && by < 4.5 && ballState.vy < -1 && a.y <= .03 && flat < 2) {
      a.vy = 8.4; a.action = 'jump'; a.actionDuration = .42; a.actionTimer = .42;
    }
    if (playerDistance > 2.8 && state.touchCooldown <= 0 && ((a.y > .45 && flat < 1.35 && by - (a.y + 2.28) < .35) || (by < 2.6 && contact < (a.y > .3 ? 2.1 : 1.72)))) {
      a.action = 'spike'; a.actionDuration = .46; a.actionTimer = .46;
      const dx = ballGroup.position.x - a.x, dz = ballGroup.position.z - a.z;
      if (dx * dx + dz * dz > .04) a.facing = Math.atan2(dx, dz);
      glideBallToContact(v(a.x + Math.sin(a.facing) * .34, a.y + 2.28 + clamp(a.vy, 0, 10) * .04, a.z + Math.cos(a.facing) * .34), .048);
      sendBall(goldSide ? 'mateWing' : 'cpuWing', 'spike');
      showCallout(goldSide ? 'WING FINISH' : 'CPU WING', goldSide ? 'receive → set → third touch' : 'three-player rotation', goldSide ? '#fff36a' : '#ff82c5');
      if (goldSide) showMateLabel('WING FINISH', '#fff36e');
      setMessage(goldSide ? 'wing finish · cover the return' : 'cpu wing finish · find the next seam');
      // Keep the physical hand envelope visible for the full contact glide.
      // The old synchronous ragdoll impulse made poseAvatar bail out on the
      // very first frame, so the wing looked like it struck from a limp body.
      // Queue the follow-through on the same completion callback that fires
      // the impact FX. This gives the detached arm a readable hit before it
      // releases into the active ragdoll.
      const wingContactFx = ballState.fx;
      ballState.fx = () => {
        if (wingContactFx) wingContactFx();
        // The player-side wing sells a dramatic save. A CPU wing finish is a
        // successful volleyball touch and should recover into the next read,
        // with only a small failure chance handing off to ragdoll.
        if (goldSide || Math.random() < .26) {
          ragdollImpulse(a, { x: (Math.random() - .5) * 2.6, y: 1.35, z: goldSide ? -2.1 : 2.1 }, .88, { spinX: -4.2, spinZ: (Math.random() - .5) * 3.8 });
        } else {
          a.action = 'spike'; a.actionTimer = Math.min(a.actionTimer, .18); a.vy = Math.max(0, a.vy);
        }
      };
    }
  }
}

function updateAvatar(a, dt, input = false) {
  a.prevVx = a.vx; a.prevVz = a.vz; a.prevVy = a.vy;
  a.diveCooldown = Math.max(0, (a.diveCooldown || 0) - dt);
  a.wallKickLock = Math.max(0, (a.wallKickLock || 0) - dt);
  if (a.divePending && !a.ragdoll?.active) {
    a.divePending.timer -= dt;
    a.action = 'dive';
    a.actionTimer = Math.max(0, a.divePending.timer);
    if (a.divePending.timer <= 0) {
      const pending = a.divePending;
      a.divePending = null;
      ragdollImpulse(a, pending.impulse, .55, pending.opts);
    } else {
      // Travel continuously while the stretched pose is visible. Steering is
      // deliberately paused until recovery so the launch never snaps.
      a.vy -= 17.5 * dt;
      const diveBounds = a === cpu || a === cpuMate || a === cpuWing ? [0.75, 8.25] : [-8.25, -.75];
      a.x = clamp(a.x + a.vx * dt, -12.1, 12.1);
      a.z = clamp(a.z + a.vz * dt, diveBounds[0], diveBounds[1]);
      a.y = Math.max(0, a.y + a.vy * dt);
      diveSave(a);
      return;
    }
  }
  if (a.ragdoll?.active) {
    a.energy = clamp(a.energy + dt * 18, 0, 100);
    a.actionTimer = Math.max(0, a.actionTimer - dt);
    return;
  }
  // The stand-up blend owns the root until it completes.  Do not let input,
  // gravity, or a buffered jump move a recovering mannequin into a live touch
  // window before the ragdoll has visually settled.
  if (a.ragdoll?.mode === 'recover') {
    a.vx = 0; a.vz = 0; a.vy = 0;
    a.energy = clamp(a.energy + dt * 18, 0, 100);
    a.actionTimer = Math.max(0, a.actionTimer - dt);
    a.trickCooldown = Math.max(0, (a.trickCooldown || 0) - dt);
    return;
  }
  const recoveryBlend = a.ragdoll?.mode === 'recover'
    ? smoothstep(clamp(1 - a.ragdoll.recoverTimer / Math.max(.01, a.ragdoll.recoverDuration), 0, 1))
    : 1;
  const recoveryScale = lerp(.18, 1, recoveryBlend);
  let wishX = 0, wishZ = 0, inputLength = 0;
  const prevVx = a.vx, prevVz = a.vz;
  if (a.y <= .02) a.coyoteTimer = .09;
  else a.coyoteTimer = Math.max(0, (a.coyoteTimer || 0) - dt);
  if (input) {
    const ax = (keys.d ? 1 : 0) - (keys.a ? 1 : 0);
    const az = (keys.w ? 1 : 0) - (keys.s ? 1 : 0);
    inputLength = Math.hypot(ax, az);
    // playerServe() owns the opening engagement and gives it a long read
    // window. Movement under the arc never shortens that authored grace period.
    const n = inputLength > 0 ? 1 / inputLength : 0;
    const basis = getLookBasis(look.yaw, 0);
    wishX = (basis.right.x * ax + basis.flatForward.x * az) * n;
    wishZ = (basis.right.z * ax + basis.flatForward.z * az) * n;

    a.dashTimer = Math.max(0, (a.dashTimer || 0) - dt);
    a.dashCooldown = Math.max(0, (a.dashCooldown || 0) - dt);
    if (just.shift && a.dashCooldown <= 0 && a.energy >= 25) {
      a.energy -= 25;
      a.dashTimer = .18;
      a.dashCooldown = .38;
      const dx = inputLength > 0 ? wishX : basis.flatForward.x;
      const dz = inputLength > 0 ? wishZ : basis.flatForward.z;
      a.vx = dx * practice.speed * 2.05;
      a.vz = dz * practice.speed * 2.05;
      a.spring.pitch += .28;
      burst(v(a.x, .5 + a.y, a.z), 0xffffff, 8);
    }
    // Side-wall run. The cyan rails mark a forgiving parkour lane on either court wall.
    a.wallTimer = Math.max(0, (a.wallTimer || 0) - dt);
    a.wallCooldown = Math.max(0, (a.wallCooldown || 0) - dt);
    const wallMap = state.map === 'atrium' || state.map === 'skyrail';
    // Bring the parkour trigger into the playable glass apron. The old 11.25m
    // gate sat outside most rally lanes, making wall-runs a demo-only move.
    // Keep the attach step under half a metre so the glass-run entry reads as
    // a quick magnetic catch rather than a lateral teleport.
    const wallThreshold = 11.1;
    const outward = a.x > wallThreshold ? wishX > .05 : a.x < -wallThreshold ? wishX < -.05 : false;
    const nearWall = wallMap && Math.abs(a.x) > wallThreshold && a.y > .22 && a.y < 4.2 && (outward || a.wallRun);
    if (!a.wallRun && a.wallCooldown <= 0 && nearWall && inputLength > 0) {
      a.wallRun = true;
      a.wallSide = a.x >= 0 ? 1 : -1;
      a.wallTimer = activeMap().wallTimer;
      a.action = 'wallrun';
      a.actionDuration = a.wallTimer;
      a.actionTimer = a.wallTimer;
      showCallout('WALL RUN', 'kick off the glass rail', '#8efaff');
      burst(v(a.wallSide * 11.55, a.y, a.z), 0x65f5ff, 8);
      wallRipple(a.wallSide, a.y, a.z);
    }
    if (a.wallRun && (!nearWall || a.wallTimer <= 0)) {
      a.wallRun = false;
      a.wallSide = 0;
      a.wallCooldown = .35;
      if (a.action === 'wallrun') a.action = 'idle';
    }
    if (a.dashTimer <= 0 && a.wallKickLock <= 0) {
      const flowScale = a === player ? styleFlowScale() : 1;
      const targetVx = wishX * practice.speed * recoveryScale * flowScale;
      const targetVz = wishZ * practice.speed * recoveryScale * flowScale;
      const currentSpeed = Math.hypot(a.vx, a.vz);
      const alignment = currentSpeed > .05 ? (a.vx * wishX + a.vz * wishZ) / currentSpeed : 1;
      const mapAccel = practice.accel * activeMap().accelMult * flowScale;
      const mapBrake = practice.brake * activeMap().brakeMult;
      let response = inputLength > 0 ? mapAccel : mapBrake;
      if (inputLength > 0 && alignment < 0) response = mapBrake + mapAccel * .65;
      else if (inputLength > 0 && alignment < .7) response = lerp(mapAccel, mapBrake, (.7 - alignment) / .7);
      if (a.y > .02) response *= .78;
      const dvx = targetVx - a.vx, dvz = targetVz - a.vz, distance = Math.hypot(dvx, dvz), maxStep = response * dt;
      if (distance <= maxStep) { a.vx = targetVx; a.vz = targetVz; }
      else { const s = maxStep / distance; a.vx += dvx * s; a.vz += dvz * s; }
    }
    const jumpQueued = just[' '] || just.space || (a === player && (a.jumpBuffer || 0) > 0);
    if (jumpQueued) {
      if (a.wallRun) {
        // A wall jump kicks away from the glass and converts the run into a readable trick arc.
        a.wallRun = false; a.wallTimer = 0; a.wallCooldown = .35;
        a.vx = -a.wallSide * 8.6;
        a.vy = 13.2;
        a.wallKickLock = .18;
        a.action = 'wallkick'; a.actionDuration = .62; a.actionTimer = .62; a.trickName = 'wall-kick';
        a.trickChargeTimer = 1.0; a.trickCharge = 1;
        a.spring.twist += a.wallSide * .95;
        showCallout('WALL KICK', 'launch back into the rally', '#fff06a');
        burst(v(a.wallSide * 11.5, a.y, a.z), 0xfff06a, 14);
        wallRipple(a.wallSide, a.y, a.z);
        // Release the articulated rig for a split-second so the kick has real limb inertia.
        // Rapier blends the body back into the airborne wall-kick pose after the tumble.
        a.spring.pitch -= .65; a.spring.twist += a.wallSide * 1.8;
        a.wallSide = 0;
        a.jumpBuffer = 0;
        delete inputBuffer.space;
      } else if (a.y <= .02 || (a.coyoteTimer || 0) > 0) {
        // A tiny pre-load in the active-ragdoll spring makes the jump feel
        // planted before the ballistic launch rather than instantaneously
        // popping off the floor.
        a.spring.landDip = Math.max(a.spring.landDip, .12);
        a.vy = 12.2 * activeMap().jumpMult;
        // Keep an Enter-before-Space serve swing elevated until contact.
        if (!(a === player && ballState.serve)) { a.action = 'jump'; a.actionDuration = .45; a.actionTimer = .45; }
        a.spring.headVelY -= 2.4;
        a.coyoteTimer = 0; a.jumpBuffer = 0;
        delete inputBuffer.space;
        burst(v(a.x, .15, a.z), 0x9cffff, 7);
      }
    }
  } else {
    const response = a === player ? practice.brake * activeMap().brakeMult : 12;
    const speed = Math.hypot(a.vx, a.vz), maxStep = response * dt;
    if (speed <= maxStep) { a.vx = 0; a.vz = 0; } else { const s = (speed - maxStep) / speed; a.vx *= s; a.vz *= s; }
  }
  if (a !== mate || a.launchT <= 0) { a.x += .5 * (prevVx + a.vx) * dt; a.z += .5 * (prevVz + a.vz) * dt; }
  const gravity = a.wallRun ? 4.5 : (a.vy > 0 ? 26 : 32);
  if (a.wallRun) {
    a.x = a.wallSide * 11.58;
    a.vx = 0;
    a.vy = Math.max(a.vy, 3.8);
  }
  const prevVy = a.vy; a.vy -= gravity * dt; a.y += .5 * (prevVy + a.vy) * dt;
  if (a.y < 0) {
    if (a === player && a.action === 'trick' && prevVy < -7.0 && !a.ragdoll?.active) {
      ragdollImpulse(a, { x: a.vx * .22, y: 2.4, z: a.vz * .22 }, .58, { spinZ: (a.spring.twist || 0) * 2.4 });
      a.trickName = 'failed-landing';
      state.wipeouts++; state.styleMeter = Math.max(0, state.styleMeter - 12);
      recordReplayEvent('wipeout', { kind: 'failed-landing', x: a.x, z: a.z });
      showCallout('TRICK WIPEOUT', 'stick the landing next time', '#ff82c5');
    }
    if (prevVy < -3.5) {
      a.spring.landDip = clamp(-prevVy * .022, 0, .24);
      a.spring.headVelY -= clamp(-prevVy * .35, 0, 3.6);
    }
    a.y = 0; a.vy = 0;
  }
  const bounds = a === cpu || a === cpuMate || a === cpuWing ? [0.75, 8.25] : [-8.25, -.75];
  const previousX = a.x, previousZ = a.z;
  a.x = clamp(a.x, -12.1, 12.1); a.z = clamp(a.z, bounds[0], bounds[1]);
  if (a.x !== previousX) a.vx = 0;
  if (a.z !== previousZ) a.vz = 0;
  if (input) {
    // Movement direction drives the mannequin's hips and shoulders while the
    // camera remains free to aim the ball. This makes A/D strafes read as a
    // turn through space instead of a sideways slide.
    const contactAction = a === player && ['receive', 'set', 'spike', 'block'].includes(a.action);
    // Square up to the net while hanging under a teammate's set, so the one-arm
    // wind-up reads from behind instead of showing the run-up's side profile.
    // Holding and tossing the serve square up too: the ball, the palm and the serve line then
    // share one heading, so Enter never swings the body or drags the ball through the chest.
    const squareUp = a === player && (spikeWindUp(a) || holdingServe() || !!ballState.serve);
    const moveHeading = contactAction || squareUp ? look.yaw : (Math.hypot(a.vx, a.vz) > .18 ? Math.atan2(a.vx, a.vz) : look.yaw);
    a.facing = dampAngle(a.facing, moveHeading, contactAction || squareUp ? 28 : 18, dt);
  }
  else if (Math.hypot(a.vx, a.vz) > .15) a.facing = Math.atan2(a.vx, a.vz);
  a.energy = clamp(a.energy + dt * (18 + (a === player ? (styleFlowScale() - 1) * 20 : 0)), 0, 100);
  a.trickCooldown = Math.max(0, (a.trickCooldown || 0) - dt);
  a.actionTimer = Math.max(0, a.actionTimer - dt);
  if (a.actionTimer === 0 && a.action !== 'idle' && (a.action !== 'launch' || a.launchT <= 0)) a.action = 'idle';
  a.launchCooldown = Math.max(0, a.launchCooldown - dt);
}

function estimateBallLanding(position, velocity, floorY = .27) {
  // Use the same small-step forces as the live ball. This keeps the landing
  // ring honest when a map adds wind, topspin, curve or the Tideglass updraft.
  const g = mapGravity();
  let x = position.x, y = position.y, z = position.z;
  let vx = velocity.vx || 0, vy = velocity.vy || 0, vz = velocity.vz || 0;
  const wind = velocity.wind || 0, curve = velocity.curveX || 0, topspin = velocity.topspin || 0;
  const step = .025;
  let time = 0;
  for (let i = 0; i < 160 && y > floorY; i++) {
    const prevY = y, prevX = x, prevZ = z;
    vx += (wind + curve) * step;
    vy -= (g + topspin) * step;
    if (activeMap().netUpdraft && Math.abs(z) < 1.8 && y > 2.2) vy += activeMap().netUpdraft * step;
    x += vx * step; y += vy * step; z += vz * step; time += step;
    if (y <= floorY) {
      const f = clamp((prevY - floorY) / Math.max(.0001, prevY - y), 0, 1);
      return { x: lerp(prevX, x, f), z: lerp(prevZ, z, f), time: time - step + step * f };
    }
  }
  return { x, z, time };
}

// A small shared plan keeps the two gold-side players from both chasing the
// same landing point.  It is deliberately data-only so movement stays driven
// by avatar velocity and Rapier, never by position snaps.
const cpuPlay = { touches: 0, next: null, gap: Infinity, blocker: null };
function updateCpu(dt) {
  if (state.hitstop > 0) return;
  if (state.mode === 'local') {
    const ax = (keys.arrowleft ? 1 : 0) - (keys.arrowright ? 1 : 0);
    const az = (keys.arrowup ? 1 : 0) - (keys.arrowdown ? 1 : 0);
    cpu.vx = lerp(cpu.vx, ax * 6.2, dt * 10);
    cpu.vz = lerp(cpu.vz, az * 6.2, dt * 10);
    if (just.enter && !state.localServeFrame && state.roundRally > 0 && cpu.y < .03) cpu.vy = 10;
  } else {
    if (cpuIncoming() && (!cpuPlay.next || avatarUnavailable(cpuPlay.next))) {
      const landing = estimateBallLanding(ballGroup.position, ballState, 1.1);
      const cpuGap = avatarUnavailable(cpu) ? Infinity : Math.hypot(landing.x - cpu.x, landing.z - cpu.z);
      const mateGap = avatarUnavailable(cpuMate) ? Infinity : Math.hypot(landing.x - cpuMate.x, landing.z - cpuMate.z);
      cpuPlay.next = cpuGap <= mateGap ? cpu : cpuMate;
      cpuPlay.gap = Math.min(cpuGap, mateGap);
    }
    driveCpu(cpu, cpuMate, dt);
  }
}

function cpuIncoming() {
  if (!(state.roundRally > 0 && state.lastTouch !== 'cpu' && state.lastTouch !== 'cpuMate' && ballState.vz > .05)) return false;
  return estimateBallLanding(ballGroup.position, ballState).z > .2;
}

function driveCpu(a, partner, dt) {
  if (avatarUnavailable(a)) return;
  const tier = cpuTier();
  const ball = ballGroup.position;
  const touches = cpuPlay.touches;
  const side = a.x >= partner.x ? 1 : -1;
  let targetX, targetZ, blocker = false;
  const cpuBlockWindow = state.roundRally > 1 && (state.lastTouch === 'you' || state.lastTouch === 'mate' || state.lastTouch === 'mateWing');
  const preBlockRead = cpuBlockWindow && state.setUpSpike && ball.z < .25 && ball.y > 2.2;
  if (preBlockRead) {
    const line = clamp(ball.x + Math.tan(clamp(look.yaw, -1, 1)) * (1 - ball.z), -9, 9);
    // Commit the blocker for this attack. Recomputing the winner independently
    // for each avatar let roles swap as their velocities crossed, which left
    // both bodies at the tape and abandoned the back lane.
    if (!cpuPlay.blocker) cpuPlay.blocker = Math.abs(cpu.x - line) <= Math.abs(cpuMate.x - line) ? cpu : cpuMate;
    blocker = cpuPlay.blocker === a;
    targetX = blocker ? line : (line + (state.lastTouch === 'mate' ? Math.tan(clamp(look.yaw, -1, 1)) * (5.4 - ball.z) : 0)) * .5;
    targetZ = blocker ? 1.25 : 5.6;
  } else if (state.roundRally > 0 && cpuPlay.next === a) {
    const landing = estimateBallLanding(ball, ballState, touches === 0 ? 1.1 : touches === 1 ? 2.0 : 3.0);
    targetX = landing.x;
    targetZ = landing.z + (touches === 1 ? .15 : .38);
  } else if (state.roundRally > 0 && cpuPlay.next) {
    // The partner moves to the setting lane or covers the hitter's seam.
    const landing = estimateBallLanding(ball, ballState, touches === 0 ? 1.1 : touches === 1 ? 2.0 : 3.0);
    targetX = clamp(touches === 0 ? landing.x + (landing.x >= a.x ? -1.25 : 1.25) : a.x, -7.2, 7.2);
    targetZ = touches === 0 ? 1.7 : touches === 1 ? 4.15 : 3.35;
  } else {
    const read = state.lastTouch === 'mate' ? Math.tan(clamp(look.yaw, -1, 1)) * (5.4 - ball.z) : 0;
    targetX = clamp((ball.x + read) * .8, -4.8, 4.8) + side * 2.0;
    targetZ = 5.4;
    if (cpuBlockWindow && state.cpuDifficulty > 1 && ball.z < .25) {
      const line = clamp(ball.x + Math.tan(clamp(look.yaw, -1, 1)) * (1 - ball.z), -9, 9);
      // Keep the defensive role assignment stable for the whole read. If each
      // avatar recomputes this independently as velocities cross, the pair can
      // swap lanes mid-approach and look like a teleport instead of a rotation.
      if (!cpuPlay.blocker) cpuPlay.blocker = Math.abs(cpu.x - line) <= Math.abs(cpuMate.x - line) ? cpu : cpuMate;
      blocker = cpuPlay.blocker === a;
      targetX = blocker ? line : (line + read) * .5;
      targetZ = blocker ? 1.25 : 5.6;
    }
    if (preBlockRead && blocker && a.z < 2.5 && a.y < .03 && Math.abs(a.x - ball.x) < 1.45) {
      a.vy = tier.jump + 1.15;
      a.action = 'block'; a.actionDuration = .42; a.actionTimer = .42;
    }
  }
  const maxSpeed = tier.speed + 1.6;
  const gain = blocker ? 9 : 3.0 + tier.anticipation;
  const response = ((blocker ? 40 : touches === 0 && cpuPlay.next === a ? 24 : 15) + tier.anticipation * 12) * dt;
  a.vx = approach(a.vx, clamp((clamp(targetX, -9.6, 9.6) - a.x) * gain, -maxSpeed, maxSpeed), response);
  a.vz = approach(a.vz, clamp((clamp(targetZ, 1.2, 8.0) - a.z) * gain, -maxSpeed, maxSpeed), response);
  const flat = Math.hypot(ball.x - a.x, ball.z - a.z);
  const hit = ((cpuPlay.next === a && touches >= 2) || (state.cpuSetUp > 0 && a === cpu)) && ballState.vy < 0 && ball.y < 5 && ball.y > 2.7 && flat < 1.5;
  const rise = blocker && a.z < 2.2 && player.y > .9 && Math.hypot(ball.x - player.x, ball.y - player.y - 1.92, ball.z - player.z) < 2.3;
  const preBlock = preBlockRead && blocker && a.z < 2.5;
  // A regular rally should read as a grounded receive. The tape jump is an
  // attack response only after the setter has committed to a spike, otherwise
  // the CPU can launch early on a harmless exchange and look like it teleports.
  const block = rise || preBlock || (state.setUpSpike && cpuBlockWindow && cpuIncoming() && a.z < 2.4 && ball.y > 2.7 && flat < tier.reach + .35);
  if ((hit || block) && a.y < .03) {
    a.vy = tier.jump + (rise ? 1.3 : hit ? .9 : 0);
    a.action = block ? 'block' : 'jump';
    a.actionDuration = .42; a.actionTimer = .42;
  }
}

function cpuTier() {
  const tiers = [
    { name: 'rookie', speed: 5.0, anticipation: .30, reach: 1.70, jump: 8.0, save: .64 },
    { name: 'pro', speed: 6.0, anticipation: .58, reach: 1.85, jump: 9.0, save: .74 },
    { name: 'aero', speed: 7.0, anticipation: .82, reach: 2.05, jump: 10.0, save: .84 }
  ];
  // Keep the default in the playable middle. Fractional tiers make the CPU
  // readable and beatable without the binary jump from a passive rookie to a
  // perfect pro, while the hidden debug setter still supports 1-3.
  const difficulty = clamp(Number(state.cpuDifficulty) || 1.5, 1, 3);
  const base = Math.min(2, Math.floor(difficulty) - 1);
  const next = Math.min(2, base + 1);
  const mix = difficulty - Math.floor(difficulty);
  const a = tiers[base], b = tiers[next];
  return {
    name: mix < .5 ? a.name : b.name,
    speed: lerp(a.speed, b.speed, mix),
    anticipation: lerp(a.anticipation, b.anticipation, mix),
    reach: lerp(a.reach, b.reach, mix),
    jump: lerp(a.jump, b.jump, mix),
    save: lerp(a.save, b.save, mix)
  };
}
function updateCpuMate(dt) {
  if (state.mode !== 'local') driveCpu(cpuMate, cpu, dt);
}

function updateLocalDuelVisibility() {
  const showSupport = !practice.active && !tutorialPlay.active && state.mode !== 'local';
  for (const avatar of [mate, mateWing, cpuMate, cpuWing]) {
    avatar.root.visible = showSupport;
    avatar.ring.visible = showSupport;
    avatar.shadow.visible = showSupport;
  }
  if (!showSupport) mateLabel.visible = false;
}

function keepCpuLanes() {
  const dx = cpuMate.x - cpu.x, dz = cpuMate.z - cpu.z;
  const distance = Math.hypot(dx, dz);
  if (distance < 1.6) {
    const nx = distance > .001 ? dx / distance : 1;
    const nz = distance > .001 ? dz / distance : 0;
    // Separate with a short impulse instead of moving transforms directly. The
    // pair still respects its lanes, while their bodies remain continuous to the
    // camera and to Rapier-driven ragdolls.
    const push = clamp((1.6 - distance) * 4.2, 0, 5.5);
    cpu.vx -= nx * push; cpu.vz -= nz * push;
    cpuMate.vx += nx * push; cpuMate.vz += nz * push;
  }
  // The decorative third defender also has a live shuffle target. Keep it
  // from briefly merging with the hitter when both read the same landing zone.
  const wdx = cpuWing.x - cpu.x, wdz = cpuWing.z - cpu.z;
  const wingDistance = Math.hypot(wdx, wdz);
  if (wingDistance < 1.45) {
    const wnx = wingDistance > .001 ? wdx / wingDistance : 1;
    const wnz = wingDistance > .001 ? wdz / wingDistance : 0;
    const wingPush = clamp((1.45 - wingDistance) * 3.8, 0, 4.5);
    cpu.vx -= wnx * wingPush; cpu.vz -= wnz * wingPush;
    cpuWing.vx += wnx * wingPush; cpuWing.vz += wnz * wingPush;
  }
}

function faceAvatarToBall(a) {
  if (avatarUnavailable(a)) return;
  // Keep the player chest heading stable during the spike so the hitting elbow clears the head.
  // The serve toss is already squared to the aim line; last frame's contact point would skew it.
  if (a === player && (a.action === 'spike' || ballState.serve)) return;
  // A set commits the teammate's torso toward the launch lane. Do not let the
  // generic post-touch look-at pass swivel it back toward a moving ball during
  // the same contact glide. The hands and ball remain aligned to this heading.
  if (a === mate && a.action === 'set' && ballState.contactTarget && Number.isFinite(a.contactFacing)) {
    a.facing = a.contactFacing;
    return;
  }
  // During a touch the hands aim at the contact point, so the body has to as well.
  const at = ballState.contactTarget || ballGroup.position, dx = at.x - a.x, dz = at.z - a.z;
  if (dx * dx + dz * dz > .04) a.facing = Math.atan2(dx, dz);
}

function ballwardImpulse(a, strength = 3.2, lift = 2.4) {
  const dx = ballGroup.position.x - a.x, dz = ballGroup.position.z - a.z;
  const len = Math.max(.001, Math.hypot(dx, dz));
  return { x: dx / len * strength, y: lift, z: dz / len * strength };
}

// A recovering mannequin is still down for gameplay purposes.  Treating only
// `active` as unavailable let a just-landed ragdoll accept a touch or get
// selected by the CPU during its stand-up blend, which bypassed the recovery
// beat and made contact look like a teleport.
function avatarUnavailable(a) {
  return !!a?.ragdoll?.active || a?.ragdoll?.mode === 'recover';
}

// Style is a small flow reward once the player has earned it.  Keep the gain
// capped so meter cannot replace movement fundamentals or turn a late rally
// into an automatic save.
function styleFlowScale() {
  return state.styleMeter >= 60 ? 1.10 : 1;
}

function glideBallToContact(target, duration = .075) {
  ballState.serve = null;
  ballState.contactStart = ballGroup.position.clone();
  ballState.contactTarget = target.clone();
  ballState.contactElapsed = 0;
  ballState.contactTimer = duration;
  ballState.contactDuration = duration;
}

function updateBall(dt) {
  if (state.screen !== 'live') return;
  const glidingToContact = ballState.contactTimer > 0 && ballState.contactTarget;
  if (state.hitstop > 0 && !glidingToContact) return;
  state.roundTime += dt;
  state.grace = Math.max(0, state.grace - dt);
  state.touchCooldown = Math.max(0, state.touchCooldown - dt);
  ballState.netLock = Math.max(0, ballState.netLock - dt);
  // A teammate or CPU touch travels into the hand envelope over a few frames.
  // This preserves the readable contact without a one-frame ball teleport.
  if (ballState.contactTimer > 0 && ballState.contactTarget) {
    // Explicit progress keeps the hand-to-ball glide linear at every frame rate.
    // Repeated incremental lerps can slow down and then jump on the last frame.
    ballState.contactElapsed += dt;
    let contactProgress = clamp(ballState.contactElapsed / Math.max(.001, ballState.contactDuration), 0, 1);
    if (ballState.serve) {
      const q = ballState.serve;
      // A serve called right beside the tape needs a real runway. Walk the
      // player back during the visible toss instead of snapping the avatar or
      // feeding landOnTarget a near-zero net crossing time.
      if (q.toss && q.side * player.z > -1.8) {
        player.z -= q.side * 2.6 * dt;
        player.vz = Math.min(0, player.vz * q.side) * q.side;
      }
      const z = player.z + q.fz * .32;
      const rise = q.toss ? clamp((contactProgress - .39) / .61, 0, 1) : 1;
      ballState.contactTarget.set(player.x + q.fx * .32, 2.30 + player.y - .90 * (1 - rise) * (1 - rise), q.side > 0 ? Math.min(z, -.32) : Math.max(z, .32));
      if (q.toss) contactProgress = smoothstep(contactProgress / .39);
    }
    if (ballState.serve?.from && ballState.contactStart) ballState.contactStart.set(player.x, player.y, player.z).add(ballState.serve.from);
    ballGroup.position.lerpVectors(ballState.contactStart || ballGroup.position, ballState.contactTarget, contactProgress);
    ballState.contactTimer = Math.max(0, ballState.contactDuration - ballState.contactElapsed);
    ballGroup.rotation.x += dt * 4.4;
    ballGroup.rotation.z += dt * 3.5;
    if (ballState.contactTimer > 0) return;
    ballGroup.position.copy(ballState.contactTarget);
    if (ballState.serve) {
      const q = ballState.serve;
      const w = solveBallisticVelocity(ballGroup.position, q.target, .98, NET_TOP_Y + .50, true, 1.25);
      landOnTarget(w, ballGroup.position, q.target, ballState.topspin, true, ballState.curveX);
      ballState.vx = w.vx; ballState.vy = w.vy; ballState.vz = w.vz; ballState.serve = null;
    }
    ballState.contactTarget = null;
    ballState.contactStart = null;
    ballState.contactElapsed = 0;
    if (ballState.fx) { ballState.fx(); ballState.fx = null; }
    if (ballState.beat) { [state.hitstop, state.slowMo] = ballState.beat; ballState.beat = null; }
  }
  // Contact beats freeze the ball on the exact hand frame. Keep this guard
  // after the glide block so a contact can finish, then stop cleanly before
  // gravity or wind advances the ball by one wall-clock frame.
  if (state.hitstop > 0) return;
  if (state.localCpuServeReady && !ballState.serve) {
    const handY = cpu.y + 1.38 + Math.sin(performance.now() * .0028) * .018;
    const sin = Math.sin(cpu.facing), cos = Math.cos(cpu.facing);
    ballGroup.position.set(cpu.x - HOLD_X * cos - .32 * sin, handY, cpu.z + HOLD_X * sin - .32 * cos);
    ballState.vx = 0; ballState.vy = 0; ballState.vz = 0;
    ballState.bounces = 0; ballState.netLock = 0; trailReady = false;
    if (state.messageTimer <= 0) setMessage('enter / J · rose serve');
    ballGroup.rotation.x += dt * 4.4; ballGroup.rotation.z += dt * 3.5;
    return;
  }
  if (!state.userActed && !state.cpuServe && state.serveOwner === 'you' && !ballState.serve) {
    // Follow the player's hand until the authored toss starts. This removes
    // the old mid-air respawn loop and keeps the opening cue stable on every map.
    const handY = player.y + 1.38 + Math.sin(performance.now() * .0028) * .018;
    // Carry the ball on the palm, out to the side where the camera sees it. Follow the body's
    // own heading and never lag, so a run, turn or jump cannot leave the ball behind.
    const sin = Math.sin(player.facing), cos = Math.cos(player.facing);
    const hand = v(player.x + HOLD_X * cos + .32 * sin, handY, player.z - HOLD_X * sin + .32 * cos);
    ballGroup.position.copy(hand);
    ballState.vx = 0; ballState.vy = 0; ballState.vz = 0;
    ballState.bounces = 0; ballState.netLock = 0; trailReady = false;
    state.roundRally = 0; state.lastTouch = 'cpu'; state.playerTouched = false;
    state.mateComboReady = 0; state.mateSetSpot = null; state.cpuCooldown = .8; state.touchCooldown = 0;
    if (state.messageTimer <= 0) setMessage(tutorialPlay.active && tutorialPlay.step === 0 ? 'move · jump · dash to start' : 'enter · serve the opening arc');
    ballGroup.rotation.x += dt * 4.4; ballGroup.rotation.z += dt * 3.5;
    return;
  }
  // Curvature is a gentle lateral acceleration, while topspin bleeds vertical
  // velocity into a readable dive. Both decay so every touch remains finite.
  ballState.vx += ballState.curveX * dt;
  ballState.vx += ballState.wind * dt;
  ballState.vy -= ballState.topspin * dt;
  ballState.curveX = approach(ballState.curveX, 0, dt * 2.25);
  ballState.topspin = approach(ballState.topspin, 0, dt * 2.0);
  ballState.vy -= mapGravity() * dt;
  // Tideglass lifts the ball as it crosses the waterline. This is a small,
  // deterministic updraft so the map changes timing without teleporting or
  // invalidating the landing prediction.
  if (activeMap().netUpdraft && Math.abs(ballGroup.position.z) < 1.8 && ballGroup.position.y > 2.2) {
    ballState.vy += activeMap().netUpdraft * dt;
  }
  ballGroup.position.x += ballState.vx * dt;
  ballGroup.position.y += ballState.vy * dt;
  ballGroup.position.z += ballState.vz * dt;
  ballGroup.rotation.x += dt * 4.4;
  ballGroup.rotation.z += dt * 3.5;
  // Sun Deck is enclosed glass. The outdoor courts let a bad angle leave the
  // arena instead of bouncing off an invisible hall wall.
  if (state.map === 'atrium') {
    if (ballGroup.position.x < -16.8 || ballGroup.position.x > 16.8) { ballGroup.position.x = clamp(ballGroup.position.x, -16.8, 16.8); ballState.vx *= -.35; }
    if (ballGroup.position.z < -13.8 || ballGroup.position.z > 13.8) { ballGroup.position.z = clamp(ballGroup.position.z, -13.8, 13.8); ballState.vz *= -.35; }
  }
  if (ballState.netLock <= 0 && Math.abs(ballGroup.position.z) < .16 && ballGroup.position.y < NET_TOP_Y + .05 && Math.abs(ballState.vz) > .5) {
    ballGroup.position.z = ballGroup.position.z < 0 ? -.18 : .18;
    ballState.vz *= -.72;
    ballState.netLock = .3;
  }
  // CPU contact is resolved at the actual body, with no ball repositioning or net-line teleport.
  // The second defender shares the back court in a real zone, so CPU returns look
  // like physical teammates rather than a single character teleporting to the ball.
  // A committed spike can be challenged at the tape. This is deliberately one
  // bounded read per rally, so the CPU creates a block threat without turning
  // every attack into a magnet save.
  if (state.mode === 'cpu' && (state.lastTouch === 'you' || state.lastTouch === 'mate' || state.lastTouch === 'mateWing') && state.roundRally > 1 && state.cpuBlockAttemptRally !== state.roundRally && ballGroup.position.z > -.55 && ballGroup.position.z < .85 && ballGroup.position.y > 2.75 && ballState.vz > .5 && state.cpuCooldown <= 0) {
    const tier = cpuTier();
    const blockers = [cpu, cpuMate].filter(a => !avatarUnavailable(a));
    const blocker = blockers.sort((a, b) => Math.hypot(ballGroup.position.x - a.x, ballGroup.position.z - (a.z - .32)) - Math.hypot(ballGroup.position.x - b.x, ballGroup.position.z - (b.z - .32)))[0];
    // Resolve the hands at the actual tape plane, in front of the blocker.
    // The old root-relative point was almost a metre behind the net, so a
    // valid block immediately struck the tape on its way back.
    const facingX = blocker ? Math.sin(blocker.facing || 0) : 0;
    const facingZ = blocker ? Math.cos(blocker.facing || 0) : -1;
    const blockReach = .68;
    const blockContactZ = blocker ? clamp(blocker.z - .75, .36, .9) : Infinity;
    const blockContactY = blocker ? clamp(blocker.y + 2.2, NET_TOP_Y + .36, NET_TOP_Y + .75) : Infinity;
    const blockContact = blocker ? Math.hypot(ballGroup.position.x - (blocker.x + facingX * .55), ballGroup.position.z - blockContactZ, ballGroup.position.y - blockContactY) : Infinity;
    if (blocker && blocker.y > .55 && blockContact < 1.55) {
      state.cpuBlockAttemptRally = state.roundRally;
      const blockChance = clamp(tier.save * .34 + (1 - blockContact / 1.55) * .24, .16, .62);
      if (Math.random() < blockChance) {
        blocker.action = 'block'; blocker.actionDuration = .4; blocker.actionTimer = .4;
        glideBallToContact(v(blocker.x + clamp(ballGroup.position.x - blocker.x, -.3, .3), blockContactY, blockContactZ));
        sendBall(blocker === cpuMate ? 'cpuMate' : 'cpu', 'block');
        state.setUpSpike = false; state.cpuCooldown = .72;
        setMessage('roof block · change the angle');
        showCallout('ROOF BLOCK', 'read the hands · find the seam', '#ff82c5');
        triggerSlowMo(.22, .3);
      } else {
        setMessage('block missed · finish the open seam');
      }
    }
  }
  const cpuWingReady = state.cpuWingAssistRally === state.roundRally && state.cpuSetUp > 0;
  if (state.mode === 'cpu' && !cpuWingReady && state.cpuSetUp > 0 && ballGroup.position.z > .7 && state.cpuCooldown <= 0 && ballGroup.position.y < 5.4) {
    // A high set belongs to the opposite gold player. Resolve the finish
    // against that player's forward hand envelope so the pair visibly plays
    // receive -> set -> spike instead of the first defender self-setting.
    const hitter = cpuPlay.next && !avatarUnavailable(cpuPlay.next) ? cpuPlay.next : cpu;
    const facingX = Math.sin(hitter.facing || 0), facingZ = Math.cos(hitter.facing || 0);
    const contactY = hitter.y + (hitter.y > .5 ? 2.42 : ballGroup.position.y > 2.25 ? 1.95 : 1.28);
    const contactX = hitter.x + facingX * .42;
    const contactZ = hitter.z + facingZ * .42;
    const contact = Math.hypot(ballGroup.position.x - contactX, ballGroup.position.z - contactZ, ballGroup.position.y - contactY);
    const tier = cpuTier();
    // One arm length plus the ball. The hand has to be at the ball.
    const verticalGap = Math.abs(ballGroup.position.y - contactY);
    const rising = hitter.y > .03 && hitter.vy > 0 && contactY < NET_TOP_Y + .15;
    const reach = !rising && ballState.vy < 0 && verticalGap < 1.0 ? 1.30 : 0;
    // Let the ball enter the hitter's envelope before committing. This keeps
    // an edge-of-reach read from turning into a premature dive or a glide that
    // pulls the ball sideways before the hands are actually closest.
    const approachToHand = (contactX - ballGroup.position.x) * ballState.vx + (contactY - ballGroup.position.y) * ballState.vy + (contactZ - ballGroup.position.z) * ballState.vz;
    const atClosestApproach = approachToHand <= .35;
    const saveChance = clamp(tier.save + .25 + clamp(1 - contact / Math.max(reach, .01), 0, 1) * .22, .35, .96);
    if (contact < reach && atClosestApproach && Math.random() < saveChance) {
      hitter.action = 'spike'; hitter.actionDuration = .46; hitter.actionTimer = .46;
      glideBallToContact(v(contactX, contactY, contactZ));
      const cpuShot = sendBall(hitter === cpuWing ? 'cpuWing' : hitter === cpuMate ? 'cpuMate' : 'cpu', 'spike');
      hitter.action = cpuShot || 'spike';
      hitter.actionTimer = hitter.actionDuration * .52;
      state.cpuSetUp = 0; state.cpuCooldown = .82;
      setMessage(cpuShot === 'setterDump' ? 'rose dump · step into the seam' : cpuShot === 'receive' ? 'rose lob · reset the read' : 'rose spike · close the tape');
    } else if (contact < reach && atClosestApproach) {
      hitter.action = 'dive'; hitter.actionDuration = .42; hitter.actionTimer = .42;
      ragdollImpulse(hitter, ballwardImpulse(hitter, 3.4, 2.2), .58, { activeStrength: .08, direct: true });
      state.cpuSetUp = 0; state.cpuCooldown = .55;
      setMessage('cpu mistimed the finish · punish the gap');
    }
  }
  const cpuPartnerBall = (state.lastTouch === 'cpu' || state.lastTouch === 'cpuMate' || state.lastTouch === 'cpuWing') && !!cpuPlay.next;
  if (state.mode === 'cpu' && state.cpuSetUp <= 0 && ballGroup.position.z > .7 && (ballState.vz > 0 || cpuPartnerBall) && state.cpuCooldown <= 0 && ballGroup.position.y < 4.8) {
    const tier = cpuTier();
    const planned = cpuPlay.next && !avatarUnavailable(cpuPlay.next) ? cpuPlay.next : null;
    const defenders = planned ? [planned, planned === cpu ? cpuMate : cpu] : [cpu, cpuMate];
    let defender = null, bestContact = Infinity, bestHorizontal = Infinity, bestReach = 0;
    for (const candidate of defenders) {
      if (avatarUnavailable(candidate)) continue;
      // A blocker in the air at the tape blocks or misses; only a grounded defender digs.
      if (cpuPlay.touches === 0 && candidate.y > .25 && candidate.z < 2.4 && ballGroup.position.y > 2.75) continue;
      const facingX = Math.sin(candidate.facing || 0), facingZ = Math.cos(candidate.facing || 0);
      const handY = candidate.y + (cpuPlay.touches > 0 || ballGroup.position.y > 2.25 ? 1.95 : 1.28);
      const handX = candidate.x + facingX * .42, handZ = candidate.z + facingZ * .42;
      const horizontal = Math.hypot(ballGroup.position.x - handX, ballGroup.position.z - handZ);
      const vertical = Math.abs(ballGroup.position.y - handY);
      if (vertical > 1.05) continue;
      const reach = candidate.y > .25 ? 1.58 : 1.46;
      const contact = Math.hypot(horizontal, vertical);
      if (contact < bestContact) { bestContact = contact; bestHorizontal = horizontal; bestReach = reach; defender = candidate; }
      if (contact < reach) break;
    }
    // Let the defender form the platform on approach. The pose is purely
    // visual until the contact gate below succeeds, so a miss still has a
    // readable commitment and never becomes a magnet save.
    if (defender && bestContact < 2.25 && ballGroup.position.y < 4.8 && (defender.action === 'idle' || defender.action === 'jump' || defender.actionTimer <= .08)) {
      const prepAction = cpuPlay.touches === 0 ? 'receive' : 'set';
      defender.action = prepAction;
      defender.actionDuration = .4;
      defender.actionTimer = .4;
    }
    const readHeight = defender ? defender.y + (cpuPlay.touches > 0 || ballGroup.position.y > 2.25 ? 1.95 : 1.08) + .35 : 0;
    // Defenders commit only when the ball is descending through their playable hand window.
    // High floating sets stay readable overhead instead of causing an early dive.
    const naturalRead = cpuPlay.touches > 0 || ballGroup.position.y < 2.15 || (ballState.vy < 0 && ballGroup.position.y <= readHeight + .18);
    // Grounded digs commit only when the descending ball is in the low playable
    // window. A high set can still be contested by a jumper near the tape, but
    // a defender on the floor must never burn its one read on a 2.8m lob.
    const playableHeight = defender && defender.y > .25 ? NET_TOP_Y + .65 : 2.15;
    const inPlayableWindow = !!defender && ballGroup.position.y <= playableHeight;
    // Touch the ball where it passes closest instead of pulling it in from the edge of the reach.
    const closing = defender && (defender.x + Math.sin(defender.facing || 0) * .42 - ballGroup.position.x) * ballState.vx + (readHeight - .35 - ballGroup.position.y) * ballState.vy + (defender.z + Math.cos(defender.facing || 0) * .42 - ballGroup.position.z) * ballState.vz > 0;
    const canAttempt = state.cpuSaveAttemptRally !== state.roundRally && naturalRead && inPlayableWindow && (ballGroup.position.y <= readHeight + .18 || (ballGroup.position.y < 2.15 && ballState.vy < -.25)) && (bestContact < .45 || !closing);
    // Fast balls are harder to dig, so a set-up spike beats a floated receive.
    // A spike straight off the serve or a CPU return is read early, so it keeps the normal dig chance.
    const heat = state.setUpSpike ? clamp((Math.hypot(ballState.vx, ballState.vy, ballState.vz) - 12) / 8, 0, 1) * .30 : 0;
    const saveChance = defender ? clamp(tier.save - heat + (cpuPlay.touches > 0 ? .30 : 0) + clamp(1 - bestContact / Math.max(bestReach, .01), 0, 1) * .24, .12, .97) : 0;
    const hardAttack = state.setUpSpike && state.lastTouch === 'you' && Math.hypot(ballState.vx, ballState.vy, ballState.vz) > 14;
    if (defender && bestContact < bestReach && canAttempt && (state.cpuSaveAttemptRally = state.roundRally, Math.random() < saveChance)) {
      // The pair's rhythm is stateful. Touch count wins over ball height so a
      // high first dig still reads as RECEIVE before the setter callout.
      const action = cpuPlay.touches === 0 ? 'receive' : 'set';
      defender.action = action; defender.actionDuration = .4; defender.actionTimer = .4;
      // Touch one is a dig. Every planned partner touch after that is an
      // overhead set, even when the descending ball has already dropped below
      // 2.25m. The previous height-only branch dead-coded grounded sets into
      // a hip-level yank.
      const handY = defender.y + (cpuPlay.touches > 0 || ballGroup.position.y > 2.25 ? 1.95 : 1.08);
      // Place the visible hand envelope on the actual defender-to-ball line.
      // Using facing here pulled the ball sideways when a defender arrived from
      // a diagonal, which read as a small teleport instead of a physical dig.
      const toBallX = ballGroup.position.x - defender.x, toBallZ = ballGroup.position.z - defender.z;
      const toBallLen = Math.max(.001, Math.hypot(toBallX, toBallZ));
      glideBallToContact(v(defender.x + toBallX / toBallLen * .58, handY, defender.z + toBallZ / toBallLen * .58));
      sendBall(defender === cpuWing ? 'cpuWing' : defender === cpuMate ? 'cpuMate' : 'cpu', action);
      defender.actionTimer = defender.actionDuration * .48;
      if (action === 'set') setMessage('rose set · read the approach');
      aeroTone(action === 'set' ? 430 : 300, .06, .018, 'sine');
    } else if (defender && bestContact < bestReach && canAttempt) {
      state.cpuSaveAttemptRally = state.roundRally;
      // Lock a miss for the rest of this approach. Without this guard a high
      // ball re-rolls every frame and becomes a perfect return in practice.
      state.cpuCooldown = .42;
      if (bestHorizontal < 3.7 && ballGroup.position.y < 2.25) {
        defender.action = 'dive'; defender.actionTimer = .5;
        ragdollImpulse(defender, ballwardImpulse(defender, hardAttack ? 6.1 : 5.2, hardAttack ? 3.3 : 2.4), hardAttack ? .82 : .62, { activeStrength: hardAttack ? .14 : .1, direct: true });
        if (hardAttack) { showCallout('CRUSHED', 'the spike broke the read', '#ffef52'); aeroTone(180, .15, .04, 'sawtooth'); }
        setMessage(defender === cpuMate ? 'cpu mate mistimed the read' : 'cpu mistimed the read · punish the gap');
      } else {
        // A late read is a committed physical lunge. The defender travels
        // toward the miss for a short readable window, then hands off to the
        // articulated ragdoll instead of standing in a nonexistent "reach"
        // pose while the ball passes through.
        const toBallX = ballGroup.position.x - defender.x;
        const toBallZ = ballGroup.position.z - defender.z;
        const toBallLen = Math.max(.001, Math.hypot(toBallX, toBallZ));
        const dx = toBallX / toBallLen, dz = toBallZ / toBallLen;
        defender.divePending = { dx, dz, saved: false, timer: .24, impulse: { x: dx * 2.2, y: 1.5, z: dz * 2.2 }, opts: { spinX: dz * 1.4, spinY: 0, spinZ: -dx * 1.4 } };
        defender.vx = dx * 7.2; defender.vz = dz * 7.2; defender.vy = Math.max(defender.vy, 1.8);
        defender.action = 'dive'; defender.actionDuration = .24; defender.actionTimer = .24;
        setMessage(defender === cpuMate ? 'cpu mate lunged late' : 'cpu lunged late · punish the gap');
      }
    } else if (defender && bestHorizontal > 1.35 && bestHorizontal < 4.45 && ballGroup.position.y < 1.35 && canAttempt) {
      // A late lunge is a visible, physical contest. It gets one bounded
      // success window when the defender is close enough, otherwise the same
      // impulse hands off to the Rapier ragdoll instead of teleporting a save.
      state.cpuSaveAttemptRally = state.roundRally;
      const lungeReach = 1.42;
      const lungeSuccess = bestContact < lungeReach && Math.random() < clamp((tier.save - heat) * .58 + (lungeReach - bestContact) * .12, .08, .62);
      defender.action = 'dive'; defender.actionDuration = .42; defender.actionTimer = .42;
      defender.vx = clamp((ballGroup.position.x - defender.x) * 3.4, -8.5, 8.5);
      defender.vz = clamp((ballGroup.position.z - defender.z) * 3.4, -8.5, 8.5);
      if (lungeSuccess && bestContact < lungeReach) {
        const toBallX = ballGroup.position.x - defender.x, toBallZ = ballGroup.position.z - defender.z;
        const toBallLen = Math.max(.001, Math.hypot(toBallX, toBallZ));
        glideBallToContact(v(defender.x + toBallX / toBallLen * .42, defender.y + .78, defender.z + toBallZ / toBallLen * .42));
        sendBall(defender === cpuMate ? 'cpuMate' : 'cpu', 'receive');
        state.cpuCooldown = .82;
        setMessage('rose dig · keep the rally alive');
      } else {
        ragdollImpulse(defender, ballwardImpulse(defender, 5.4, 2.5), hardAttack ? .82 : .62, { activeStrength: hardAttack ? .14 : .1, direct: true });
        if (hardAttack) { showCallout('CRUSHED', 'the spike broke the read', '#ffef52'); aeroTone(180, .15, .04, 'sawtooth'); }
        state.cpuCooldown = .42;
        setMessage(defender === cpuMate ? 'cpu mate lunged late' : 'cpu lunged late · punish the gap');
      }
    }
  }
  if (ballGroup.position.y < .26) {
    if (tutorialPlay.active) {
      tutorialHandleLanding();
      return;
    }
    // The opening grace window is a real playable buffer. A teammate assist
    // can happen during it, but that first accidental drop cannot award a
    // point before the player has had time to read the serve and move.
    if (state.roundRally > 0 && (state.grace <= 0 || state.userActed)) {
      // Decide in/out on the first landing. A ball that already bounced on
      // the gold side is dead there, so a later bounce cannot reverse the call.
      if (ballState.bounces > 0) { finishPoint('cpu', 'ball down on gold side'); return; }
      const inCourt = Math.abs(ballGroup.position.x) <= 10.05 && Math.abs(ballGroup.position.z) <= 7.25;
      const lastWasPlayer = state.lastTouch === 'you' || state.lastTouch === 'mate' || state.lastTouch === 'mateWing';
      if (!inCourt) { finishPoint(lastWasPlayer ? 'cpu' : 'you', 'out of bounds · read the line'); return; }
      if (ballGroup.position.z > .2) { finishPoint('you', 'ball down on rose side'); return; }
    }
    // An untouched opening serve is a read window, never a scored rally.
    // Respawn it cleanly instead of letting the teammate or a second bounce
    // turn an idle launch into an unavoidable match loss.
    if (!state.userActed) {
      if (state.cpuServe) {
        // A CPU serve is a real point attempt. It cannot end before the ball
        // reaches the player's court, but an untouched landing is immediately
        // awarded to the serving side instead of silently respawning forever.
        if (ballGroup.position.z < .2) finishPoint('cpu', 'serve landed · move under it'); else finishPoint('you', 'serve fault');
        return;
      }
      // Never end a fresh run while the player is still reading the court.
      // Once they engage, an untouched serve costs the point when the clock ends.
      if (state.grace <= 0) {
        if (state.engaged) { finishPoint('cpu', 'serve missed · move under it'); return; }
        state.grace = 7.0;
      }
      const handY = 1.38 + Math.sin(performance.now() * .0028) * .018;
      ballGroup.position.lerp(v(player.x, handY, player.z + .32), clamp(dt * 18, 0, 1));
      ballState.vx = 0; ballState.vy = 0; ballState.vz = 0;
      state.roundRally = 0; state.lastTouch = 'cpu'; state.playerTouched = false; state.mateComboReady = 0; state.mateSetSpot = null;
      state.cpuCooldown = .8; state.touchCooldown = 0;
      setMessage('enter · serve the opening arc');
      return;
    }
    if (ballState.bounces < 1) {
      ballState.bounces++;
      ballGroup.position.y = .33;
      ballState.vy = 6.2;
      ballState.vz *= .78;
      setMessage('bounce · one more touch');
      burst(ballGroup.position, 0xffffff, 6);
    } else {
      finishPoint(ballGroup.position.z < 0 ? 'cpu' : 'you', ballGroup.position.z < 0 ? 'ball down on gold side' : 'pressure forces the error');
    }
  }
}

// Two-bone arm: reach for the hand target, bend toward the pose's elbow hint,
// and never stretch or shrink beyond RIG.armUpperLen + RIG.armLowerLen.
function solveArm(shoulder, elbowHint, handTarget, k = 1) {
  const U = RIG.armUpperLen * k, L = RIG.armLowerLen * k;
  const dir = handTarget.clone().sub(shoulder);
  const reach = clamp(dir.length(), .22, (U + L) * .995);
  if (dir.lengthSq() < 1e-8) dir.set(0, -1, 0); else dir.normalize();
  const along = (U * U - L * L + reach * reach) / (2 * reach);
  const lift = Math.sqrt(Math.max(0, U * U - along * along));
  const pole = elbowHint.clone().sub(shoulder);
  pole.addScaledVector(dir, -pole.dot(dir));
  if (pole.lengthSq() < 1e-6) pole.set(0, 0, -1).addScaledVector(dir, dir.z);
  pole.normalize();
  return [
    shoulder.clone().addScaledVector(dir, along).addScaledVector(pole, lift),
    shoulder.clone().addScaledVector(dir, reach)
  ];
}

// True while the player is in the air under a teammate's set and free to swing.
function spikeWindUp(a) {
  const up = ballGroup.position.y - a.y;
  const humanSet = state.lastTouch === 'mate' || (state.lastTouch === 'you' && ballState.vz < -.25);
  const cpuReturn = (state.lastTouch === 'cpu' || state.lastTouch === 'cpuMate' || state.lastTouch === 'cpuWing') && ballState.vz < -.25;
  return a.y > .05 && (humanSet || cpuReturn) && ['idle', 'jump', 'launch', 'run', 'ready'].includes(a.action)
    && up > 1.5 && up < 6 && Math.hypot(ballGroup.position.x - a.x, ballGroup.position.z - a.z) < 2.4;
}
function poseAvatar(a, t, dt = .016) {
  const root = a.root;
  const p = a.parts;
  const r = a.ragdoll;

  if (r?.active) {
    applyRagdollVisuals(a);
    a.ring.position.set(a.x, .035, a.z);
    a.shadow.position.set(a.x, .022, a.z);
    a.shadow.scale.set(1 + a.y * .1, 1 / (1 + a.y * .1), 1);
    return;
  }

  root.position.set(a.x, a.y, a.z);
  const yaw = a.facing ?? 0;
  root.rotation.x = 0;
  root.rotation.y = dampAngle(root.rotation.y, yaw, 16, dt);

  // Decompose velocity & acceleration into avatar's local forward/right axes for snappy AEROSET inertia.
  const cy = Math.cos(root.rotation.y), sy = Math.sin(root.rotation.y);
  const localFwd = a.vx * sy + a.vz * cy;
  const localRight = a.vx * (-cy) + a.vz * sy;
  const dVx = (a.vx - (a.prevVx ?? a.vx)) / Math.max(dt, .004);
  const dVz = (a.vz - (a.prevVz ?? a.vz)) / Math.max(dt, .004);
  const accelFwd = clamp(dVx * sy + dVz * cy, -24, 24);
  const accelRight = clamp(dVx * (-cy) + dVz * sy, -24, 24);

  const horizSpeed = Math.hypot(a.vx, a.vz);
  const speedNorm = clamp(horizSpeed / 8, 0, 1.35);
  const airborne = a.y > .06;
  const action = a.action;
  const isSet = action === 'set' || action === 'launch' || action === 'setterDump';
  const isSpike = action === 'spike';
  const isReceive = action === 'receive';
  const isServe = action === 'serve';
  const tossServe = isServe && a.actionDuration > .45;
  const isBlock = action === 'block';
  const isCelebrate = action === 'celebrate';
  const isDive = action === 'dive';
  const isTrick = action === 'trick' || action === 'wallkick' || action === 'wallrun';
  const rawActionProg = a.actionDuration > 0 ? clamp(1 - a.actionTimer / a.actionDuration, 0, 1) : 0;
  // Hitstop freezes simulation time by design, but the spike silhouette still
  // needs to finish its counterbalance on screen. Advance only the visual
  // phase to a small contact beat while the ball is gliding or the impact
  // freeze is active. The action timer itself remains untouched for gameplay.
  const activeTouch = ({ you: player, mate, mateWing, cpu, cpuMate, cpuWing })[state.lastTouch] === a;
  // Keep the spike pose phase monotonic. The ball glides into the hand over
  // contactDuration, so use that glide as the visible load-to-contact ramp.
  // Once hitstop/slow-mo begins, latch the contact floor so the arm cannot
  // jump backward into a cocked pose after the ball has already launched.
  if (!isSpike || rawActionProg < (a.lastSpikeProg ?? 0)) a.spikeFloor = 0;
  if (isSpike && activeTouch && (ballState.contactTarget || state.hitstop > 0 || state.slowMo > 0)) {
    const glideP = ballState.contactTarget
      ? clamp(ballState.contactElapsed / Math.max(.001, ballState.contactDuration || .075), 0, 1)
      : 1;
    a.spikeFloor = Math.max(a.spikeFloor || 0, .46 * glideP);
  }
  const contactBeat = isSpike ? (a.spikeFloor || 0) : 0;
  const actionProg = Math.max(rawActionProg, contactBeat);

  // Update spring-damper secondary physics (floating head lag, torso dynamic lean, landing squash).
  const sp = a.spring;
  sp.landDip = damp(sp.landDip, 0, 14, dt);
  const trickWave = isTrick ? Math.sin(Math.PI * smoothstep(actionProg)) : 0;
  const readyLean = !airborne && !isReceive && !isServe && !isSet && !isSpike && !isDive && !isTrick ? .08 : 0;
  // Wind-up: while the player hangs in the air under a teammate's set, hold the
  // hitting arm behind the head and point the other arm at the ball. Visual only.
  const cockDx = ballGroup.position.x - a.x, cockDz = ballGroup.position.z - a.z, cockUp = ballGroup.position.y - a.y;
  const attackableHighBall = ballGroup.position.y > 2.25 && cockUp > 1.35 && cockUp < 6.5
    && Math.hypot(cockDx, cockDz) < 2.65
    && (state.lastTouch === 'mate'
      || (state.lastTouch === 'you' && ballState.vz < -.25)
      || ((state.lastTouch === 'cpu' || state.lastTouch === 'cpuMate' || state.lastTouch === 'cpuWing') && ballState.vz < -.25));
  const cocked = a === player && airborne && !isSpike && !isReceive && !isSet && !isBlock && !isDive && !isTrick && !isCelebrate && attackableHighBall;
  if (cocked && a.cockSide == null) a.cockSide = cockDx * Math.cos(look.yaw) - cockDz * Math.sin(look.yaw) >= -.05 ? 1 : -1;
  if (!airborne) a.cockSide = null;
  // Give airborne spikes a short elastic spine arch at the apex. It widens the
  // source-like silhouette without changing the hit envelope or trajectory.
  const airSpikeArch = isSpike && airborne ? Math.sin(Math.PI * smoothstep(actionProg)) * .20 : 0;
  const targetPitch = clamp(localFwd * .034 + accelFwd * .005 + readyLean + (isReceive ? .32 : isServe ? lerp(.12, -.12, smoothstep(actionProg)) : isSet ? -.08 : isSpike ? lerp(-.28, .38, smoothstep(actionProg)) + airSpikeArch : cocked ? -.24 : isDive ? 1.36 : isTrick ? .42 * trickWave : 0), -.70, isDive ? 1.36 : .86);
  const targetRoll = clamp(-localRight * .032 - accelRight * .004 + (a.wallRun ? -a.wallSide * .48 : 0) + (isSpike ? (a.strikeSide ?? 1) * .26 : 0), -.62, .62);
  const spikeSide = a.strikeSide ?? a.cockSide ?? 1;
  // AEROSET loads the hitting shoulder back during the wind-up, then drives
  // it forward through contact. The old sign reversed that readable torso arc.
  // Start the drive just after the contact beat. Completing the torso arc by
  // roughly two-thirds of the swing keeps the shoulder from staying loaded
  // through impact while preserving the back-load during the airborne cock.
  const spikeTwistPhase = smoothstep(clamp((actionProg - .10) / .56, 0, 1));
  const targetTwist = isTrick ? (action === 'wallkick' ? lerp(-.9, .9, smoothstep(actionProg)) : trickWave * 1.2) : isSpike ? -spikeSide * lerp(-.55, .45, spikeTwistPhase) : cocked ? .50 * a.cockSide : clamp(localRight * .025, -.18, .18);
  sp.pitch = damp(sp.pitch, targetPitch, 14, dt);
  sp.roll = damp(sp.roll, targetRoll, 13, dt);
  sp.twist = damp(sp.twist, targetTwist, 16, dt);

  // Floating head 2nd-order spring lags behind acceleration and bounces on jumps/landings.
  const kHead = 95, dHead = 11.5;
  const targetHeadLagX = clamp(-accelRight * .0035 - localRight * .008, -.08, .08);
  const targetHeadLagZ = clamp(-accelFwd * .0042 - localFwd * .008, -.09, .09);
  const targetHeadLagY = clamp(-a.vy * .007, -.07, .07);
  sp.headVelX += ((targetHeadLagX - sp.headLagX) * kHead - sp.headVelX * dHead) * dt;
  sp.headVelY += ((targetHeadLagY - sp.headLagY) * kHead - sp.headVelY * dHead) * dt;
  sp.headVelZ += ((targetHeadLagZ - sp.headLagZ) * kHead - sp.headVelZ * dHead) * dt;
  sp.headLagX = clamp(sp.headLagX + sp.headVelX * dt, -.11, .11);
  sp.headLagY = clamp(sp.headLagY + sp.headVelY * dt, -.10, .10);
  sp.headLagZ = clamp(sp.headLagZ + sp.headVelZ * dt, -.11, .11);

  // Advance running stride cycle proportional to actual ground speed.
  if (!airborne && horizSpeed > .25) a.runPhase += dt * (7.2 + speedNorm * 8.5);
  else a.runPhase = damp(a.runPhase, Math.round(a.runPhase / (Math.PI * 2)) * Math.PI * 2, 7, dt);
  const stride = Math.sin(a.runPhase) * clamp(speedNorm, 0, 1);
  // Lift happens at the midpoint of each stride. Using cosine here keeps the
  // planted foot down while the opposite leg swings through, which removes the
  // skating look during strafes and acceleration changes.
  const strideLiftL = Math.max(0, Math.cos(a.runPhase)) * clamp(speedNorm, 0, 1);
  const strideLiftR = Math.max(0, Math.cos(a.runPhase + Math.PI)) * clamp(speedNorm, 0, 1);
  const runBounce = airborne ? 0 : Math.abs(Math.sin(a.runPhase)) * .055 * clamp(speedNorm, 0, 1);
  const idleBreath = Math.sin(t * 2.8) * .014;
  const crouch = (isReceive ? -.15 : 0) - sp.landDip + runBounce + idleBreath;

  const torsoPos = v(0, RIG.torsoY + crouch - (isDive ? .46 * clamp(sp.pitch / 1.36, 0, 1) : 0), 0);
  const torsoQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(sp.pitch, sp.twist, sp.roll, 'YXZ'));
  if (action === 'trick') torsoQ.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI * 2 * smoothstep(actionProg)));

  // Floating head perched above tilted torso with visible air gap + inertial lag.
  const headPos = v(0, .58, 0).applyQuaternion(torsoQ).add(torsoPos);
  headPos.x += sp.headLagX;
  headPos.y += sp.headLagY + (isSpike ? .04 : 0);
  headPos.z += sp.headLagZ;

  // Shoulder & hip anchors move with the tilted/twisted torso!
  const shoulderL = v(-RIG.shoulderLocal.x, RIG.shoulderLocal.y, 0).applyQuaternion(torsoQ).add(torsoPos);
  const shoulderR = v(RIG.shoulderLocal.x, RIG.shoulderLocal.y, 0).applyQuaternion(torsoQ).add(torsoPos);
  const pelvisPos = v(0, -.40, 0).applyQuaternion(torsoQ).add(torsoPos);
  const hipL = v(-RIG.hipLocal.x, -.04, 0).applyQuaternion(torsoQ).add(pelvisPos);
  const hipR = v(RIG.hipLocal.x, -.04, 0).applyQuaternion(torsoQ).add(pelvisPos);

  // Lock the striking side before the base pose is built so a left-side spike
  // mirrors the whole silhouette on its first frame too.
  if (!isSpike || rawActionProg < (a.lastSpikeProg ?? 0)) a.offSwing = 0;
  a.lastSpikeProg = isSpike ? rawActionProg : 0;
  if (isSpike && a.strikeSide == null) {
    const strikeWorld = ballState.contactTarget || ballGroup.position;
    const dx = strikeWorld.x - a.x, dz = strikeWorld.z - a.z;
    const localX = dx * Math.cos(yaw) - dz * Math.sin(yaw);
    a.strikeSide = a.cockSide && localX * a.cockSide > -.18 ? a.cockSide : (localX >= -.05 ? 1 : -1);
  }
  // Athletic AEROSET arm poses (close to torso at rest, forearm platform on receive, overhead cup on set, whip on spike).
  let elbowL, handL, elbowR, handR;
  if (isDive) {
    // Pre-release dive pose. Arms lead the save and the legs trail as one
    // readable capsule silhouette before Rapier takes over. The stretch opens
    // over the .30s launch so it reads as a moving dive instead of a frozen
    // plank pose.
    const diveStretch = smoothstep(actionProg);
    elbowL = shoulderL.clone().add(v(-.05 - .12 * diveStretch, .05 - .05 * diveStretch, .32 + .12 * diveStretch));
    elbowR = shoulderR.clone().add(v(.05 + .12 * diveStretch, .05 - .05 * diveStretch, .32 + .12 * diveStretch));
    handL = elbowL.clone().add(v(.03 - .14 * diveStretch, .04 - .03 * diveStretch, .32 + .24 * diveStretch));
    handR = elbowR.clone().add(v(-.03 + .14 * diveStretch, .04 - .03 * diveStretch, .32 + .24 * diveStretch));
  } else if (tossServe) {
    // Gather (0-.18 s), left hand lifts the ball (.18-.46 s), right hand strikes at .46 s.
    const beatT = actionProg * a.actionDuration;
    const lift = clamp((beatT - .18) / .28, 0, 1), swing = smoothstep((beatT - .31) / .13), thru = smoothstep((beatT - .47) / .13);
    handL = v(lerp(HOLD_X, -.03, smoothstep(clamp(beatT / .18, 0, 1))), lerp(Math.min(1.16 + .90 * (1 - (1 - lift) * (1 - lift)), 1.76), 1.28, thru), .30);
    elbowL = shoulderL.clone().lerp(handL, .5).add(v(-.12, -.08, -.02));
    const hitBall = v(0, 2.30, .32), hitHand = hitBall.clone().addScaledVector(hitBall.clone().sub(shoulderR).normalize(), -(.195 + RIG.armR1));
    handR = v(.26, 1.92, -.22).lerp(hitHand, swing).lerp(v(.02, 1.62, .56), thru);
    elbowR = shoulderR.clone().lerp(handR, .5).add(v(.05 + .18 * (1 - swing), .10, -.16 * (1 - swing)));
  } else if (isServe) {
    // Overhead toss/strike silhouette for the authored opening serve. This is
    // a short visual beat only, so the ball trajectory remains fully physical.
    const toss = smoothstep(actionProg);
    elbowL = shoulderL.clone().add(v(-.13, .20 + .10 * toss, .14));
    elbowR = shoulderR.clone().add(v(.13, .30 + .16 * toss, .10));
    handL = v(-.12, 1.92 + crouch + .08 * toss, .18);
    handR = v(.12, 2.12 + crouch + .22 * toss, .18);
  } else if (isReceive) {
    // Classic volleyball receive: both forearms brought together cleanly in front of chest/belly!
    const tiltY = a === player ? clamp(look.pitch * .45, -.16, .22) : 0;
    elbowL = shoulderL.clone().add(v(.07, -.21, .21));
    elbowR = shoulderR.clone().add(v(-.07, -.21, .21));
    handL = v(-.045, 1.18 + crouch + tiltY, .47);
    handR = v(.045, 1.18 + crouch + tiltY, .47);
  } else if (isBlock || isCelebrate) {
    // Two-handed tape block silhouette or a celebratory jump with arms raised. The long arms read above the head while
    // the legs pike inward, matching the source game's readable stick geometry.
    elbowL = shoulderL.clone().add(v(-.13, .34, .10));
    elbowR = shoulderR.clone().add(v(.13, .34, .10));
    handL = v(-.14, (isCelebrate ? 2.55 : 2.40) + crouch, .25);
    handR = v(.14, (isCelebrate ? 2.55 : 2.40) + crouch, .25);
  } else if (isSet) {
    // High overhead setting cup just above the forehead.
    elbowL = shoulderL.clone().add(v(-.14, .22, .14));
    elbowR = shoulderR.clone().add(v(.14, .22, .14));
    handL = v(-.11, 2.02 + crouch, .21);
    handR = v(.11, 2.02 + crouch, .21);
  } else if (isSpike) {
    // Three-beat spike. The shoulder loads behind the head, the elbow snaps
    // through the ball, then the hand keeps travelling so the contact reads as
    // a whip instead of a static push.
    const load = 1 - smoothstep(clamp(actionProg / .30, 0, 1));
    const snap = smoothstep(clamp((actionProg - .18) / .42, 0, 1));
    const follow = smoothstep(clamp((actionProg - .64) / .36, 0, 1));
    const strikeX = (a.strikeSide ?? 1) > 0 ? 1 : -1;
    const offX = -strikeX;
    const strikeShoulder = strikeX > 0 ? shoulderR : shoulderL;
    const offShoulder = strikeX > 0 ? shoulderL : shoulderR;
    const strikeElbow = strikeShoulder.clone().add(v(strikeX * .08, lerp(.42, .10, snap) + load * .10, lerp(-.24, .22, snap) + follow * .10 - load * .08));
    const strikeHand = strikeElbow.clone().add(v(-strikeX * .04, lerp(.44, -.18, snap) - follow * .20, lerp(-.20, .36, snap) + follow * .22));
    // Finish the whip across the body. The reels read a committed swing into
    // the opposite hip, so the hand keeps travelling after the contact beat.
    const finishBlend = smoothstep(clamp((actionProg - .62) / .38, 0, 1));
    const finishHand = pelvisPos.clone().add(v(-strikeX * .24, -.30, .34));
    const finishElbow = pelvisPos.clone().add(v(-strikeX * .34, -.04, .18));
    strikeElbow.lerp(finishElbow, finishBlend * .42);
    strikeHand.lerp(finishHand, finishBlend * .68);
    // Keep the non-striking arm down and back through hitstop so the spike reads as one committed swing.
    if (contactBeat) a.offSwing = 1;
    const offSnap = Math.max(snap, a.offSwing || 0);
    const offElbow = offShoulder.clone().add(v(offX * .14, lerp(.14, -.28, offSnap) + load * (1 - offSnap) * .06, lerp(.18, -.22, offSnap) - follow * .18));
    const offHand = offElbow.clone().add(v(offX * .10, lerp(.08, -.16, offSnap), lerp(.18, -.44, offSnap) - follow * .22));
    if (strikeX > 0) { elbowR = strikeElbow; handR = strikeHand; elbowL = offElbow; handL = offHand; }
    else { elbowL = strikeElbow; handL = strikeHand; elbowR = offElbow; handR = offHand; }
  } else if (isTrick) {
    // Trick silhouette keeps the long limbs readable while the torso rolls through the arc.
    const trick = Math.sin(Math.PI * smoothstep(actionProg));
    elbowL = shoulderL.clone().add(v(-.22 - trick * .14, .08 + trick * .26, .08));
    elbowR = shoulderR.clone().add(v(.22 + trick * .14, .08 + trick * .26, -.10));
    handL = elbowL.clone().add(v(-.20 - trick * .12, -.02 + trick * .22, .18));
    handR = elbowR.clone().add(v(.20 + trick * .12, -.02 + trick * .22, -.18));
  } else if (cocked) {
    const side = a.cockSide, hitS = side > 0 ? shoulderR : shoulderL, offS = side > 0 ? shoulderL : shoulderR;
    const hitE = hitS.clone().add(v(side * .28, .22, -.20)), hitH = hitE.clone().add(v(-side * .12, .30, -.16));
    const offE = offS.clone().add(v(-side * .02, .10, .30)), offH = offE.clone().add(v(side * .04, .18, .28));
    if (side > 0) { elbowR = hitE; handR = hitH; elbowL = offE; handL = offH; } else { elbowL = hitE; handL = hitH; elbowR = offE; handR = offH; }
  } else if (airborne) {
    // Dynamic mid-air balance: rising sweeps arms up, falling lifts arms gently outward.
    const rise = clamp(a.vy / 10, -1, 1);
    elbowL = shoulderL.clone().add(v(-.10, -.14 + rise * .14, -.04));
    elbowR = shoulderR.clone().add(v(.10, -.14 + rise * .14, -.04));
    handL = elbowL.clone().add(v(-.08, -.16 + rise * .22, .06 - rise * .08));
    handR = elbowR.clone().add(v(.08, -.16 + rise * .22, .06 - rise * .08));
  } else {
    // Sleek athletic hang & energetic bent-arm running pump.
    const pump = stride * .28;
    const bend = clamp(speedNorm, 0, 1) * .22;
    elbowL = shoulderL.clone().add(v(-.05, -.27 + Math.abs(pump) * .08, .03 - pump * .65));
    elbowR = shoulderR.clone().add(v(.05, -.27 + Math.abs(pump) * .08, .03 + pump * .65));
    handL = elbowL.clone().add(v(-.05, -.31 + bend, .04 - pump * .9 + bend * 1.4));
    handR = elbowR.clone().add(v(.05, -.31 + bend, .04 + pump * .9 + bend * 1.4));
  }

  if (a === player && !isDive && holdingServe()) {
    // Rest one palm under the held ball so the opening silhouette reads as a
    // physical serve preparation instead of a floating ball over idle arms.
    handL = v(HOLD_X, 1.16, .30);
    elbowL = shoulderL.clone().lerp(handL, .5).add(v(-.10, -.12, -.02));
  }

  // Contact poses are solved from the live ball instead of stopping at a
  // canned silhouette. The reels read because the hand, ball, and torso form
  // one clear line at the exact beat of the touch. Convert the world ball
  // position into this avatar's local frame, then let the normal two-bone
  // solver preserve the slender limb lengths and elbow shape.
  const contactLocal = (world) => {
    const dx = world.x - a.x, dz = world.z - a.z;
    return v(dx * Math.cos(yaw) - dz * Math.sin(yaw), world.y - a.y, dx * Math.sin(yaw) + dz * Math.cos(yaw));
  };
  // During the short glide the hand goes to the arrival point and meets the ball there.
  const liveContact = ballState.contactTarget || ballGroup.position;
  const contactDistance = Math.hypot(liveContact.x - a.x, liveContact.y - (a.y + 1.5), liveContact.z - a.z);
  const handFromBall = (target, anchor) => {
    const hand = target.clone();
    const away = hand.clone().sub(anchor);
    // The contact target is the ball centre. Normalize the separation before
    // offsetting so every frame keeps the ball outside the glossy hand shell,
    // even when the target is close to the shoulder during a fast spike.
    if (away.lengthSq() > .000001) hand.addScaledVector(away.normalize(), -(.195 + RIG.armR1));
    return hand;
  };
  const touching = a === { you: player, mate, mateWing, cpu, cpuMate, cpuWing }[state.lastTouch] && (ballState.contactTarget || state.hitstop > 0 || state.still) && (isSpike || isReceive || isSet || isBlock) && contactDistance < 3;
  // Choose the striking side once, then keep it through the entire swing so
  // a moving contact target never hands the animation from one arm to the other.
  if (isSpike && a.strikeSide == null) {
    const target = contactLocal(liveContact);
    a.strikeSide = target.x >= -.05 ? 1 : -1;
  } else if (!isSpike && a.actionTimer <= .02) {
    a.strikeSide = null;
  }
  // The gameplay hit resolves at the start of the short contact glide. Begin
  // solving the striking hand on that same beat, after only a tiny visible
  // load, so the ball never travels through a mannequin whose arm is still in
  // the canned wind-up pose.
  // Keep solving after the ball leaves: the hand then follows the ball's line
  // down into the follow-through instead of snapping back to the canned pose.
  if (isSpike && ((touching && actionProg > .035) || actionProg > .20) && contactDistance < 3.0) {
    const target = contactLocal(liveContact);
    // Strike with the arm on the ball's side so a cross-body spike never
    // drags the hand through the neck. The loose detached-limb silhouette stays readable.
    const strikeRight = (a.strikeSide ?? (target.x >= -.05 ? 1 : -1)) > 0;
    const strikeShoulder = strikeRight ? shoulderR : shoulderL;
    // Extend the striking arm through the contact instead of folding the elbow beside the head.
    const strikeElbow = strikeShoulder.clone().lerp(target, .70).add(v(strikeRight ? .04 : -.04, .02, -.025));
    const strikeHand = handFromBall(target, strikeShoulder).add(v(strikeRight ? -.035 : .035, .015, .035));
    // Blend into the live hand envelope over the contact glide. A direct
    // overwrite made the arm jump half a metre on the first frame of a hit.
    // Commit the live hand envelope before the hitstop beat. The old .26s
    // ramp left the arm mostly in its cocked pose at contact, which made the
    // spike read as a header beside the head instead of a full reach through
    // the ball.
    const solveBlend = touching
      ? smoothstep(clamp((actionProg - .012) / .10, 0, 1))
      : smoothstep(clamp((actionProg - .16) / .18, 0, 1));
    if (strikeRight) { elbowR.lerp(strikeElbow, solveBlend); handR.lerp(strikeHand, solveBlend); }
    else { elbowL.lerp(strikeElbow, solveBlend); handL.lerp(strikeHand, solveBlend); }
  } else if ((isReceive || isSet) && (touching || (actionProg > .16 && actionProg <= .52)) && contactDistance < 2.7) {
    const target = contactLocal(liveContact);
    if (isReceive) {
      // AEROSET's receive is a single joined platform. Solving both arms from
      // the shoulder midpoint removes the splayed-forearm look at contact.
      const midShoulder = shoulderL.clone().lerp(shoulderR, .5);
      const midElbow = midShoulder.clone().lerp(target, .46).add(v(0, -.04, .03));
      const platformHand = handFromBall(target, midShoulder).add(v(0, -.01, .02));
      elbowL = midElbow.clone().add(v(-.055, 0, 0));
      elbowR = midElbow.clone().add(v(.055, 0, 0));
      handL = platformHand.clone().add(v(-.018, 0, 0));
      handR = platformHand.clone().add(v(.018, 0, 0));
    } else {
      elbowL = shoulderL.clone().lerp(target, .44).add(v(-.07, .02, 0));
      elbowR = shoulderR.clone().lerp(target, .44).add(v(.07, .02, 0));
      handL = handFromBall(target, shoulderL).add(v(-.11, 0, .02));
      handR = handFromBall(target, shoulderR).add(v(.11, 0, .02));
    }
  } else if (isBlock && (touching || actionProg > .10) && contactDistance < 2.8) {
    const target = contactLocal(liveContact);
    elbowL = shoulderL.clone().lerp(target, .42).add(v(-.10, .04, 0));
    elbowR = shoulderR.clone().lerp(target, .42).add(v(.10, .04, 0));
    handL = handFromBall(target, shoulderL).add(v(-.12, .015, .02));
    handR = handFromBall(target, shoulderR).add(v(.12, .015, .02));
  }

  // Smooth the arm targets before solving the two-bone chains. Smoothing the
  // already-solved points shortens the limb through the torso during a fast
  // spike, which is exactly the soft pop the source animation avoids.
  const targetCache = a.poseTargetCache || (a.poseTargetCache = {});
  const targetBlend = targetCache.ready ? 1 - Math.exp(-dt * (touching || tossServe ? 90 : 30)) : 1;
  // The striking arm gathers over the first part of the toss, then tracks tightly for the hit.
  const gather = tossServe && targetCache.ready ? 1 - Math.exp(-dt * lerp(14, 90, smoothstep((actionProg * a.actionDuration - .14) / .14))) : targetBlend;
  const smoothTarget = (key, target, blend = targetBlend) => {
    if (!targetCache[key]) targetCache[key] = target.clone();
    else targetCache[key].lerp(target, blend);
    return targetCache[key].clone();
  };
  targetCache.ready = true;
  elbowL = smoothTarget('elbowL', elbowL); handL = smoothTarget('handL', handL);
  elbowR = smoothTarget('elbowR', elbowR, gather); handR = smoothTarget('handR', handR, gather);

  // Every pose above is only a target: keep both arms at one constant length.
  const armLen = (RIG.armUpperLen + RIG.armLowerLen) * .985;
  const stretch = (key, s, h) => a[key] = touching ? clamp(h.distanceTo(s) / armLen, .65, 2) : damp(a[key] ?? 1, 1, 14, dt);
  [elbowL, handL] = solveArm(shoulderL, elbowL, handL, stretch('armKL', shoulderL, handL));
  [elbowR, handR] = solveArm(shoulderR, elbowR, handR, stretch('armKR', shoulderR, handR));

  // Sleek long AEROSET legs with genuine knee bend when running, crouching, or jumping.
  let kneeL, footL, kneeR, footR;
  if (isDive) {
    const diveStretch = smoothstep(actionProg);
    kneeL = hipL.clone().add(v(-.04 - .04 * diveStretch, -.24, -.30));
    kneeR = hipR.clone().add(v(.04 + .04 * diveStretch, -.29, -.30));
    footL = kneeL.clone().add(v(-.03 - .04 * diveStretch, -.28, -.26));
    footR = kneeR.clone().add(v(.03 + .04 * diveStretch, -.31, -.26));
    const floorLocal = Math.max(.06, .08 - a.y);
    kneeL.y = Math.max(kneeL.y, floorLocal); kneeR.y = Math.max(kneeR.y, floorLocal);
    footL.y = Math.max(footL.y, floorLocal); footR.y = Math.max(footR.y, floorLocal);
  } else if (airborne) {
    const tuck = clamp(a.vy / 11, -.6, 1);
    const pike = isSpike ? .24 : isBlock ? .28 : isTrick ? .42 : 0;
    kneeL = hipL.clone().add(v(-.02, -.28 + Math.max(0, tuck) * .10, .16 + pike));
    kneeR = hipR.clone().add(v(.02, -.30 + Math.max(0, tuck) * .06, -.08 + pike));
    footL = kneeL.clone().add(v(-.01, -.32, -.22 - pike));
    footR = kneeR.clone().add(v(.01, -.33, -.14 - pike));
  } else {
    // Measured reel-parity runner. The forward swing carries the heel up and
    // back toward the knee while the planted foot stays nearly fixed, which
    // preserves the source game's long detached-limb silhouette without skating.
    const stepZ = stride * .46;
    const stepZL = stepZ;
    const stepZR = -stepZ;
    const bendCrouch = isReceive ? .14 : 0;
    footL = v(-.16, .06 + strideLiftL * .42, .02 + stepZL - strideLiftL * .38);
    footR = v(.16, .06 + strideLiftR * .42, .02 + stepZR - strideLiftR * .38);
    kneeL = hipL.clone().lerp(footL, .50).add(v(-.01, -.015 - strideLiftL * .08, .04 + bendCrouch + Math.max(0, stepZL) * .35 + strideLiftL * .28));
    kneeR = hipR.clone().lerp(footR, .50).add(v(.01, -.015 - strideLiftR * .08, .04 + bendCrouch + Math.max(0, stepZR) * .35 + strideLiftR * .28));
  }
  kneeL = smoothTarget('kneeL', kneeL); footL = smoothTarget('footL', footL);
  kneeR = smoothTarget('kneeR', kneeR); footR = smoothTarget('footR', footR);

  // Smooth stand-up blend from settled Rapier ragdoll pose!
  let finalTorso = torsoPos, finalTorsoQ = torsoQ, finalHead = headPos;
  let aL = [shoulderL, elbowL, handL], aR = [shoulderR, elbowR, handR];
  let lL = [hipL, kneeL, footL], lR = [hipR, kneeR, footR];

  if (r && r.mode === 'recover' && r.recoverSnap) {
    const u = smoothstep(1 - r.recoverTimer / Math.max(.01, r.recoverDuration));
    const snap = r.recoverSnap;
    finalTorso = snap.torso.clone().lerp(torsoPos, u);
    finalTorsoQ = snap.torsoQ.clone().slerp(torsoQ, u);
    finalHead = snap.head.clone().lerp(headPos, u);
    const blendLimb = (fromArr, toArr) => [
      fromArr[0].clone().lerp(toArr[0], u),
      fromArr[1].clone().lerp(toArr[1], u),
      fromArr[2].clone().lerp(toArr[2], u)
    ];
    aL = blendLimb(snap.armL, aL);
    aR = blendLimb(snap.armR, aR);
    lL = blendLimb(snap.legL, lL);
    lR = blendLimb(snap.legR, lR);
  }

  // Keep the source-style detached head readable while the physical snapshot
  // blends back to the upright pose. Rapier can leave the recovery snapshot
  // inside the torso for a few frames even when the active tumble was clear.
  const recoveryHeadDelta = finalHead.clone().sub(finalTorso);
  const recoveryHeadGap = recoveryHeadDelta.length();
  if (recoveryHeadGap < .54) {
    const fallback = recoveryHeadGap > .0001
      ? recoveryHeadDelta.normalize()
      : v(0, 1, 0).applyQuaternion(finalTorsoQ).normalize();
    finalHead.copy(finalTorso).addScaledVector(fallback, .54);
  }
  finalHead.y = Math.max(.165, finalHead.y);

  // Contacts have a short wind-up in the reels. Blend the solved target pose
  // over roughly 80ms so hands, torso and feet travel into the action instead
  // of snapping on the contact frame. This is visual smoothing only, so the
  // gameplay hit window remains deterministic.
  const cache = a.poseCache || (a.poseCache = {});
  const poseBlend = cache.torso ? 1 - Math.exp(-dt * 30) : 1;
  const smoothPoint = (key, target) => {
    if (!cache[key]) cache[key] = target.clone();
    else cache[key].lerp(target, poseBlend);
    return cache[key].clone();
  };
  finalTorso = smoothPoint('torso', finalTorso);
  finalTorsoQ = cache.torsoQ ? cache.torsoQ.slerp(finalTorsoQ, poseBlend).clone() : (cache.torsoQ = finalTorsoQ.clone());
  finalHead = smoothPoint('head', finalHead);
  // The pose cache smooths torso and head independently. Re-apply the same
  // clearance after that smoothing so recovery cannot briefly pull the head
  // back through the chest on the rendered frame.
  const renderedHeadDelta = finalHead.clone().sub(finalTorso);
  const renderedHeadGap = renderedHeadDelta.length();
  if (renderedHeadGap < .54) {
    const fallback = renderedHeadGap > .0001
      ? renderedHeadDelta.normalize()
      : v(0, 1, 0).applyQuaternion(finalTorsoQ).normalize();
    finalHead.copy(finalTorso).addScaledVector(fallback, .54);
  }
  finalHead.y = Math.max(.165, finalHead.y);
  const smoothPelvis = smoothPoint('pelvis', pelvisPos);

  p.torso.position.copy(finalTorso);
  p.torso.quaternion.copy(finalTorsoQ);
  p.torsoShell.position.copy(finalTorso);
  p.torsoShell.quaternion.copy(finalTorsoQ);
  p.head.position.copy(finalHead);
  p.headShell.position.copy(finalHead);

  // Contact poses are the frames players read most closely. Keep their
  // deformed noodle normals current every frame so the glossy limbs never
  // flash black while the simulation is frozen on impact.
  const contactNormals = isSpike || isReceive || isSet || isBlock || isDive || isTrick;
  updateNoodleLimb(p.armL, aL[0], aL[1], aL[2], RIG.armR0, RIG.armR1, contactNormals);
  updateNoodleLimb(p.armR, aR[0], aR[1], aR[2], RIG.armR0, RIG.armR1, contactNormals);
  updateNoodleLimb(p.legL, lL[0], lL[1], lL[2], RIG.legR0, RIG.legR1, contactNormals);
  updateNoodleLimb(p.legR, lR[0], lR[1], lR[2], RIG.legR0, RIG.legR1, contactNormals);

  // Keep proxy positions aligned with visual limb midpoints so Rapier handoff starts with zero pop!
  p.pelvis.position.copy(smoothPelvis);
  p.neck.position.copy(finalTorso).lerp(finalHead, .65);
  p.upperL.position.copy(aL[0]).lerp(aL[1], .55); p.lowerL.position.copy(aL[1]).lerp(aL[2], .6);
  p.upperR.position.copy(aR[0]).lerp(aR[1], .55); p.lowerR.position.copy(aR[1]).lerp(aR[2], .6);
  p.thighL.position.copy(lL[0]).lerp(lL[1], .55); p.shinL.position.copy(lL[1]).lerp(lL[2], .6);
  p.thighR.position.copy(lR[0]).lerp(lR[1], .55); p.shinR.position.copy(lR[1]).lerp(lR[2], .6);
  p.handL.position.copy(aL[2]); p.handR.position.copy(aR[2]);
  p.footL.position.copy(lL[2]); p.footR.position.copy(lR[2]);
  p.receiveArc.visible = isReceive;
  if (isReceive) { p.receiveArc.position.set(0, 1.18 + crouch, .44); p.receiveArc.rotation.set(Math.PI * .34 + clamp((a === player ? look.pitch : 0) * .18, -.08, .08), 0, 0); p.receiveArc.material.opacity = .48 + .18 * Math.sin(t * 12); }
  p.styleHalo.visible = a === player && (a.trickChargeTimer || 0) > 0;
  if (p.styleHalo.visible) { p.styleHalo.position.y = 1.18 + Math.sin(t * 10) * .05; p.styleHalo.scale.setScalar(1 + Math.sin(t * 13) * .12); p.styleHalo.material.opacity = .55 + .25 * Math.sin(t * 15); }

  root.rotation.z = damp(root.rotation.z, clamp(localRight * .014 + (a.wallRun ? -a.wallSide * .48 : 0), -.58, .58), 12, dt);
  a.ring.position.set(a.x, .035, a.z);
  a.ring.scale.setScalar(1 + (action === 'launch' ? .2 : 0) + Math.sin(t * 7) * .025);
  a.ring.material.opacity = a === player ? .42 : .32;
  a.shadow.position.set(a.x, .022, a.z);
  a.shadow.scale.set(1 + a.y * .1, 1 / (1 + a.y * .1), 1);
  syncRagdollPose(a);
}

let cameraDistance = 4.0, cameraPivotY = 1.48, cameraLift = 0;
// Sun Deck's side glass stands at 12.5 m. The open courts keep the full camera distance.
const cameraSideLimit = () => state.map === 'atrium' ? 12.3 : 17;
function clipCameraDistance(origin, dir, maxDistance) {
  const side = cameraSideLimit(), bounds = { x: [-side, side], y: [-9, 11.0], z: [-14.0, 14.0] };
  let distance = maxDistance;
  for (const axis of ['x', 'y', 'z']) {
    const d = dir[axis];
    if (Math.abs(d) < 1e-6) continue;
    const range = bounds[axis];
    const edge = d > 0 ? range[1] : range[0];
    const hit = (edge - origin[axis]) / d;
    if (hit >= 0 && hit < distance) distance = hit;
  }
  return Math.max(1.35, distance - .18);
}

// Teammates can stand on the line from the camera to the player. Let the camera see through them
// instead of losing the player. Their bodies are marked transparent up front, so fading never recompiles.
for (const a of [player, mate, mateWing]) a.fadeMaterials[0].transparent = true;
// The ball is drawn before every other see-through object, exactly where a solid ball would be.
ball.material.transparent = true; ball.renderOrder = -1;
let ballSee = 1;
function fadeBlockingTeammates(dt) {
  const dx = player.x - camera.position.x, dz = player.z - camera.position.z, gap = Math.hypot(dx, dz) || 1;
  // Backed against the side glass, the camera ends up right behind you: see through your own body too.
  const tight = Math.hypot(dx, player.y + 1.3 - camera.position.y, dz) < 1.6;
  player.seeThrough = damp(player.seeThrough, tight ? .05 : 1, tight ? 18 : 9, dt);
  for (const m of player.fadeMaterials) m.opacity = player.seeThrough;
  // While faded, neither the body nor the ball may hide the net or anything else behind it.
  player.fadeMaterials[0].depthWrite = player.seeThrough > .95;
  // The ball in your own hand goes with your body. A ball in play only softens right at the lens.
  const inHand = state.roundRally === 0 && !practice.active && Math.hypot(ballGroup.position.x - player.x, ballGroup.position.z - player.z) < 1.2;
  const atLens = camera.position.distanceTo(ballGroup.position) < 1.5;
  ballSee = damp(ballSee, tight && inHand ? 0 : tight && atLens ? .55 : 1, tight ? 18 : 9, dt);
  ball.material.opacity = ballSee; ball.material.depthWrite = ballSee > .95; ballOutline.material.opacity = .88 * ballSee ** 3; ballGlow.material.opacity = .12 * ballSee;
  for (const a of [mate, mateWing]) {
    const tx = a.x - camera.position.x, tz = a.z - camera.position.z;
    const along = (tx * dx + tz * dz) / gap, off = Math.abs(tx * dz - tz * dx) / gap;
    const nearCamera = Math.hypot(a.x - camera.position.x, a.z - camera.position.z) < 1.15;
    const blocking = nearCamera || (along > -.2 && along < gap - .35 && off < .55 && Math.abs(a.y - player.y) < 1.6);
    a.seeThrough = damp(a.seeThrough, blocking ? .22 : 1, blocking ? 18 : 9, dt);
    for (const m of a.fadeMaterials) m.opacity = a.seeThrough;
  }
}
// Facing your own back wall near the net puts the camera on the far side of it. See through it there.
let netSee = 1;
function fadeNet(dt) {
  const between = camera.position.z > -.1 && player.z < 0;
  netSee = damp(netSee, between ? .08 : 1, between ? 18 : 9, dt);
  netCurtain.material.opacity = .70 * netSee; netTape.material.opacity = netSee; netCable.material.opacity = .84 * netSee;
}
function fadeUprights(dt) {
  const cx = camera.position.x, cz = camera.position.z, dx = player.x - cx, dz = player.z - cz, gap = Math.hypot(dx, dz) || 1;
  for (const [m, full] of uprights) {
    const tx = m.position.x - cx, tz = m.position.z - cz, along = (tx * dx + tz * dz) / gap, off = Math.abs(tx * dz - tz * dx) / gap;
    const blocking = along > -.3 && along < gap && off < .6;
    m.material.opacity = damp(m.material.opacity, blocking ? .08 : full, blocking ? 18 : 9, dt);
  }
}
function updateCamera(dt) {
  const basis = getLookBasis(look.yaw, look.pitch);
  const ragTorsoY = player.ragdoll?.active ? player.ragdoll.bodies.torso.translation().y : null;
  // Local Duel needs a touch more shared-court headroom so the second avatar
  // stays readable without changing the tighter ranked-solo reel framing.
  const localDuelLift = state.mode === 'local' && state.screen === 'live' ? .12 : 0;
  const targetPivotY = ragTorsoY !== null ? Math.max(.82, ragTorsoY + .12 + localDuelLift) : 1.48 + player.y * .72 + localDuelLift;
  cameraPivotY = damp(cameraPivotY, targetPivotY, 14, dt);
  // Keep the over-shoulder offset responsive to the viewport. A fixed one-unit
  // shoulder offset pushes the player into the edge of portrait reels, while
  // this framing keeps the player, teammate and ball in the same readable lane.
  const shoulderOffset = Math.min(1.0, .28 * cameraDistance * Math.tan(camera.fov * Math.PI / 360) * camera.aspect);
  const pivot = v(player.x, cameraPivotY, player.z).add(v(basis.right.x * shoulderOffset, 0, basis.right.z * shoulderOffset));
  const back = v(-basis.forward3D.x, -basis.forward3D.y, -basis.forward3D.z);
  const cinematicPull = state.hitstop > 0 ? .58 : state.slowMo > 0 ? .34 : 0;
  // Give the opening tableau a little more breathing room so the teammate is
  // inside the over-shoulder frame before the first touch. Once the rally is
  // live, return to the closer reel-like camera distance.
  const desiredDistance = player.ragdoll?.active || player.action === 'dive' ? 3.6 : player.action === 'spike' ? 3.6 : (state.roundRally === 0 ? 4.35 : 4.0) + (state.mode === 'local' ? .22 : 0);
  // Step back along the look ray while a high ball hangs on the player's side.
  // Ramp the high-ball pull over the net approach instead of stepping when
  // the ball crosses a single z plane. This keeps the shoulder camera glued to
  // the player through spikes, lobs, and hitstop.
  const highBand = state.screen === 'live' && !practice.active ? clamp((2.5 - ballGroup.position.z) / 3.0, 0, 1) : 0;
  const highBall = highBand * clamp((ballGroup.position.y - 3.0) / 1.8, 0, 1);
  const portraitPull = camera.aspect < 1 ? lerp(1, 1.05, clamp((1 - camera.aspect) / .5, 0, 1)) : 1;
  const targetDistance = clipCameraDistance(pivot, back, desiredDistance * portraitPull - cinematicPull + highBall * 2.15);
  // Keep spike/high-ball framing cinematic without a one-frame distance pop.
  // Smooth toward the target, then apply wall clearance independently so the
  // camera never lags through the glass when the player backs into a boundary.
  const wallClipLimit = clipCameraDistance(pivot, back, 100);
  cameraDistance = Math.min(wallClipLimit, damp(cameraDistance, targetDistance, 14, dt));
  camera.position.copy(pivot).addScaledVector(back, cameraDistance);
  camera.position.x = clamp(camera.position.x, -cameraSideLimit(), cameraSideLimit());
  // Never let the over-shoulder camera pass through the floor when the player
  // looks sharply upward. Preserve the distance and raise the eye line instead.
  camera.position.y = Math.max(.95, camera.position.y);
  // Look along the aim ray from wherever the eye ended up, so the crosshair stays true.
  const lookTarget = camera.position.clone().addScaledVector(v(basis.forward3D.x, basis.forward3D.y, basis.forward3D.z), 16);
  camera.lookAt(lookTarget);
  // Tilt only the picture so a high set stays in frame. Aim reads look.pitch,
  // so the look ray and every shot target are unchanged.
  const liftBall = ballGroup.position;
  const ballElevation = Math.atan2(liftBall.y - camera.position.y, Math.max(.01, Math.hypot(liftBall.x - camera.position.x, liftBall.z - camera.position.z)));
  // Near the net the same tilt would push the landing ring and feet off the
  // bottom, so let the ball ride higher in the frame before losing them.
  const flatAim = basis.flatForward;
  const floorElevation = (x, z) => Math.atan2(.05 - camera.position.y, Math.max(.5, (x - camera.position.x) * flatAim.x + (z - camera.position.z) * flatAim.z));
  const landing = estimateBallLanding(liftBall, ballState);
  const lowest = Math.min(floorElevation(landing.x, landing.z), floorElevation(player.x, player.z)) + camera.fov * Math.PI / 360 - .05;
  const viewCentre = Math.max(ballElevation - .42, Math.min(ballElevation - .33, lowest));
  const wantLift = state.screen === 'live' && !practice.active && liftBall.z < 1 ? clamp(viewCentre - look.pitch, 0, .6) : 0;
  cameraLift = damp(cameraLift, wantLift, 10, dt);
  camera.rotateX(cameraLift);
  camera.updateMatrixWorld();
  updateAimReticle();
  fadeBlockingTeammates(dt);
  fadeNet(dt);
  fadeUprights(dt);
  if (state.screenShake > 0) { const s = state.screenShake; camera.position.x += (Math.random() - .5) * s; camera.position.y += (Math.random() - .5) * s * .55; camera.position.z += (Math.random() - .5) * s; }
  const baseFov = (practice.active ? 59 : 59 + clamp(ballGroup.position.y * .22, 0, 4) + highBall * .8 + (player.action === 'spike' ? 6 : 0));
  // Portrait reels need a wider vertical field to preserve the court width and
  // keep the incoming ball and supporting player in the same composition.
  const portraitFov = camera.aspect < 1 ? Math.max(baseFov, 64) : baseFov;
  const fov = portraitFov - (state.hitstop > 0 ? 5 : state.slowMo > 0 ? 2 : 0);
  camera.fov = damp(camera.fov, fov, 8, dt);
  camera.updateProjectionMatrix();
  // Keep the crosshair on the aim ray while the picture is tilted.
  if (ui.practiceCrosshair) ui.practiceCrosshair.style.top = `${(50 + 50 * Math.tan(cameraLift) / Math.tan(camera.fov * Math.PI / 360)).toFixed(2)}%`;
}

function update(dt, t) {
  limbNormalFrame = (limbNormalFrame + 1) & 1;
  updateLocalDuelVisibility();
  // P pauses a live rally without advancing ball, avatar, ragdoll, or point
  // timers. Rendering and the camera keep running so the pause badge stays
  // responsive and a released pointer lock never traps the player.
  if (state.paused && state.screen === 'live') {
    updateCamera(dt);
    updateHud();
    Object.keys(just).forEach(k => delete just[k]);
    return;
  }
  state.slowMo = Math.max(0, state.slowMo - dt);
  const simDt = state.hitstop > 0 ? 0 : (state.slowMo > 0 ? dt * state.slowFactor : dt);
  state.messageTimer = Math.max(0, state.messageTimer - dt);
  if (ui.message) ui.message.classList.toggle('message-live', (state.screen === 'live' || state.screen === 'point') && state.messageTimer > 0);
  state.screenShake = Math.max(0, state.screenShake - dt * 1.8);
  state.still = state.hitstop > 0; // this frame is drawn frozen even if the timer runs out in it
  state.hitstop = Math.max(0, state.hitstop - dt);
  state.messageCooldown = Math.max(0, state.messageCooldown - dt);
  // A touch-driven opening should dismiss the persistent serve hint immediately.
  // Enter already replaces it synchronously, while Z/X/C can open the rally in the same frame.
  if (state.roundRally > 0 && state.message === 'enter · serve the opening arc') state.messageTimer = 0;
  // Restore the single actionable opening hint after a blocked pre-serve cue.
  if (state.messageTimer <= 0 && state.message === 'serve first · Enter' && state.roundRally === 0 && !state.userActed && !state.cpuServe) {
    setMessage('enter · serve the opening arc');
  }
  state.vQuiet = Math.max(0, (state.vQuiet || 0) - dt);
  state.mateComboReady = Math.max(0, state.mateComboReady - simDt);
  state.cpuSetUp = Math.max(0, state.cpuSetUp - simDt);
  player.trickChargeTimer = Math.max(0, (player.trickChargeTimer || 0) - simDt);
  player.swingLock = Math.max(0, (player.swingLock || 0) - simDt);
  if (player.airSwing && player.y <= .02) { player.airSwing = false; player.swingLock = Math.min(player.swingLock, .12); }
  frame.classList.toggle('slowmo', state.slowMo > 0);
  if (player.trickChargeTimer <= 0) player.trickCharge = 0;
  for (const [key, action] of [['z', 'receive'], ['x', 'set'], ['c', 'spike']]) {
    if (!(key in inputBuffer)) continue;
    if (holdingServe()) { delete inputBuffer[key]; explainBlockedBoost('serve first · Enter'); continue; }
    if (player.swingLock > 0) {
      // A missed spike can still be rescued by a buffered receive. Keep that Z
      // until the lock expires, while other inputs remain committed.
      if (key === 'z' && player.missedSpike) continue;
      if (state.screen === 'live' && state.roundRally > 0 && ballGroup.position.y > .3 && state.message !== 'recovering · wait for the next touch') setMessage('recovering · wait for the next touch');
      delete inputBuffer[key]; continue;
    }
    player.missedSpike = false;
    // A spike is swung in the air: C pressed on the ground, or together with
    // Space, only explains itself.
    inputBuffer[key] -= dt;
    const before = state.rally;
    const couldTouch = state.screen === 'live' && state.hitstop <= 0 && state.touchCooldown <= 0 && !avatarUnavailable(player);
    if (state.screen === 'live' && state.hitstop <= 0) tryTouch(action);
    if (state.rally !== before) delete inputBuffer[key];
    else if (inputBuffer[key] <= 0) {
      delete inputBuffer[key];
      // A swing that meets nothing is a commitment: without this, holding a
      // rhythm on the keys beats reading the ball. Landing ends an air swing.
      if (couldTouch && state.mode === 'cpu' && !practice.active) {
        player.swingLock = player.y > .05 ? 1.1 : .7;
        player.airSwing = player.y > .05;
        player.missedSpike = key === 'c';
        setMessage(ballGroup.position.y < player.y + (key === 'c' ? 1.4 : .7) ? 'swung late · meet it higher' : 'swung early · wait for the ball');
      }
    }
  }
  if (state.mode === 'local' && state.screen === 'live' && state.localCpuServeReady && (just.enter || just.j)) {
    localCpuServe();
    delete just.enter; delete just.j;
  }
  if (state.mode === 'local' && state.screen === 'live' && state.roundRally > 0) {
    if (just.enter || just.j) tryLocalCpuTouch('receive');
    if (just.k) tryLocalCpuTouch('set');
    if (just.l) tryLocalCpuTouch('spike');
  }
  if (inputBuffer.space !== undefined) { inputBuffer.space -= dt; player.jumpBuffer = Math.max(0, inputBuffer.space); if (inputBuffer.space <= 0) { player.jumpBuffer = 0; delete inputBuffer.space; } }
  updateBallTrail();
  ballImpact = damp(ballImpact, 0, 18, dt);
  ballGroup.scale.set(1 + ballImpact * .42, 1 - ballImpact * .24, 1 + ballImpact * .42);
  aeroBubbles.forEach((b, i) => { b.position.y += b.userData.speed * dt; b.position.x += Math.sin(t * .45 + b.userData.phase) * .0015; if (b.position.y > 10.8) b.position.y = 1.0 + (i % 7) * 1.1; b.material.opacity = .16 + .08 * Math.sin(t * 1.2 + b.userData.phase); });
  if (mateLabelLife > 0) { mateLabelLife -= dt; mateLabel.position.set(mate.x, mate.y + 2.85, mate.z); mateLabel.material.opacity = clamp(mateLabelLife / .22, 0, 1); if (mateLabelLife <= 0) mateLabel.visible = false; }
  trickHoops.forEach((hoop, i) => {
    if (!hoop.visible) return;
    hoop.rotation.z += dt * (0.6 + i * .18);
    const d = Math.hypot(player.x - hoop.position.x, player.y + 1.0 - hoop.position.y, player.z - hoop.position.z);
    if (d < .92 && player.action === 'trick' && !hoop.userData.hit) {
      hoop.userData.hit = true; state.styleMeter = clamp(state.styleMeter + 12, 0, 100);
      showCallout('HOOP HIT', 'style charge', '#fff36a'); impactRing(hoop.position, 0xfff06a);
      recordReplayEvent('hoop', { index: i, x: hoop.position.x, y: hoop.position.y, z: hoop.position.z }); aeroTone(760 + i * 90, .12, .03, 'triangle');
    }
    if (d > 1.5) hoop.userData.hit = false;
    hoop.material.opacity = hoop.userData.hit ? .95 : .28 + Math.sin(t * 3 + i) * .10;
  });
  const boostArmed = state.screen === 'live'
    && (state.roundRally > 0 || state.cpuServe) && !ballState.serve
    && mate.launchCooldown <= 0 && mate.launchT <= 0
    && !avatarUnavailable(player) && !avatarUnavailable(mate)
    && Math.hypot(player.x - mate.x, player.z - mate.z) < 3.5
    && ballGroup.position.y > 2.45 && player.y < .8;
  aimRing.material.color.set(player.trickChargeTimer > 0 || boostArmed ? 0xffe66b : 0x8efaff);
  if (player.trickChargeTimer > 0) {
    player.ring.material.color.set(0xffe66b); player.ring.material.opacity = .95;
  } else if (boostArmed) {
    player.ring.material.color.set(0xfff078);
    player.ring.material.opacity = .62 + Math.sin(t * 14) * .22;
  } else player.ring.material.color.set(player.accent);
  if (state.screen === 'live' || state.screen === 'practice') {
    updateAvatar(player, simDt, true);
    if (tutorialPlay.active) {
      if (Math.hypot(player.x, player.z + 5.4) > 1.45 || Math.hypot(player.vx, player.vz) > 1.2) tutorialPlay.moved = true;
      if (player.y > .18 || player.action === 'jump') tutorialPlay.jumped = true;
      if (player.dashTimer > 0) tutorialPlay.dashed = true;
      if (player.wallRun) tutorialPlay.wallRun = true;
      if (tutorialPlay.step === 0 && tutorialPlay.moved && tutorialPlay.jumped && tutorialPlay.dashed) tutorialAdvanceDrill();
    }
    if (state.screen === 'live') {
      if (!tutorialPlay.active) {
        updateCpu(simDt);
        updateCpuMate(simDt);
        updateAvatar(cpu, simDt);
        updateAvatar(cpuMate, simDt);
        keepCpuLanes();
        updateMate(simDt);
        updateWing(mateWing, true, simDt);
        updateWing(cpuWing, false, simDt);
      }
      // Only the mannequin that just touched should snap its chest toward
      // the contact. Teammates keep their lane-facing posture, which avoids
      // the whole foreground team rotating together around a single ball.
      const touchAvatar = ({ you: player, mate, mateWing, cpu, cpuMate, cpuWing })[state.lastTouch];
      if (touchAvatar) faceAvatarToBall(touchAvatar);
      // The world is frozen during hitstop, but a contact glide still needs
      // real wall-clock time to carry the ball into the hand. Keep all other
      // ball physics on simDt so the freeze remains a true gameplay pause.
      updateBall(ballState.contactTimer > 0 && ballState.contactTarget ? dt : simDt);
    }
  } else if (state.screen === 'point') {
    state.pointTimer -= dt;
    const stageCpuServe = state.serveOwner === 'cpu';
    // Keep the staging walk as the only horizontal integrator for the server.
    // Without this reset, the previous rally velocity is integrated once by
    // updateAvatar and once again by the grounded staging step.
    const stagedVx = cpu.vx, stagedVz = cpu.vz;
    if (stageCpuServe) { cpu.vx = 0; cpu.vz = 0; }
    updateAvatar(player, simDt, false);
    updateAvatar(cpu, simDt, false);
    updateAvatar(cpuMate, simDt, false);
    updateAvatar(mateWing, simDt, false);
    updateAvatar(cpuWing, simDt, false);
    // Stage the next CPU server during the point pause. Wait for the winner's
    // celebration hop to land, then move with bounded ground velocity so the
    // retreat reads as a run rather than an airborne drift.
    const serveGapX = clamp(cpu.x, -4.5, 4.5) - cpu.x, serveGapZ = 7.4 - cpu.z, serveGap = Math.hypot(serveGapX, serveGapZ);
    // A knocked-down server gets up first, then runs back.
    const serverUp = !cpu.ragdoll?.active && cpu.ragdoll?.mode !== 'recover';
    if (stageCpuServe && serverUp && cpu.y <= .02) {
      // One speed cap for the whole move, and keep the last staged velocity so
      // the pose does not read every frame as a hard start.
      const pace = Math.min(7, serveGap * 6) / Math.max(serveGap, .001);
      cpu.prevVx = stagedVx; cpu.prevVz = stagedVz;
      cpu.vx = serveGapX * pace; cpu.vz = serveGapZ * pace;
      cpu.x = clamp(cpu.x + cpu.vx * simDt, -12.1, 12.1);
      cpu.z = clamp(cpu.z + cpu.vz * simDt, .75, 8.25);
      // Run facing the way it travels, then turn to the net for the serve.
      cpu.facing = serveGap > .6 ? Math.atan2(cpu.vx, cpu.vz) : dampAngle(cpu.facing, Math.PI, 14, simDt);
      cpu.action = Math.hypot(cpu.vx, cpu.vz) > .12 ? 'run' : 'idle';
      cpu.actionTimer = Math.max(cpu.actionTimer, .12);
    }
    updateMate(simDt);
    // Hold the serve until the server is on the line, for at most one more second.
    const serverReady = !stageCpuServe || state.scoreCpu >= 5 || (serverUp && serveGap < .1) || state.pointTimer < -1.5;
    const avatarsSettled = [player, mate, mateWing, cpu, cpuMate, cpuWing].every(a => !a.ragdoll?.active && a.ragdoll?.mode !== 'recover' && !a.divePending);
    if (state.pointTimer <= 0 && serverReady && avatarsSettled) {
      if (state.scoreYou >= 5 || state.scoreCpu >= 5) {
        if (document.pointerLockElement === canvas) document.exitPointerLock?.();
        state.screen = 'end';
        ui.end.hidden = false;
        ui.endTitle.textContent = state.mode === 'local'
          ? (state.scoreYou >= 5 ? 'Gold side wins.' : 'Rose side wins.')
          : (state.scoreYou >= 5 ? 'Gold side wins.' : 'Rose side wins.');
        state.matchGrade = computeMatchGrade();
        if (ui.endRank) ui.endRank.textContent = state.matchGrade;
        ui.endCopy.textContent = state.mode === 'local'
          ? `${state.scoreYou >= 5 ? 'Gold' : 'Rose'} side closed the set ${Math.max(state.scoreYou, state.scoreCpu)}–${Math.min(state.scoreYou, state.scoreCpu)}. Grade ${state.matchGrade} · best rally ${state.maxRally}.`
          : state.scoreYou >= 5
            ? `You closed the set ${state.scoreYou}–${state.scoreCpu}. Grade ${state.matchGrade} · best rally ${state.maxRally} · boosts ${state.boosts}.`
            : `CPU takes the set ${state.scoreCpu}–${state.scoreYou}. Grade ${state.matchGrade} · best rally ${state.maxRally}. Read the next serve.`;
      } else {
        state.set++;
        state.screen = 'live';
        resetRound();
      }
    }
  } else {
    updateMate(dt);
  }

  if (state.mode === 'cpu' && state.screen === 'live') { state.cpuCooldown = Math.max(0, state.cpuCooldown - simDt); }
  for (const p of particles) {
    p.userData.life -= p.userData.star ? dt : simDt;
    if (p.userData.star) { p.scale.setScalar(p.userData.star * (.55 + .45 * clamp(p.userData.life / .14, 0, 1))); p.material.opacity = clamp(p.userData.life / .07, 0, 1); continue; }
    if (p.userData.ring) { const scale = 1 + (1 - Math.max(0, p.userData.life) / .30) * 5.5; p.scale.setScalar(scale); }
    else { p.position.addScaledVector(p.userData.v, simDt); p.userData.v.y -= (p.userData.groundBurst ? 3.2 : 8) * simDt; if (p.userData.groundBurst) p.position.y = Math.max(.045, p.position.y); if (p.userData.burst) { const fade = clamp(p.userData.life / Math.max(.001, p.userData.maxLife), 0, 1); if (p.userData.groundBurst) p.scale.set((p.userData.radius * 1.8) * (.2 + .8 * fade), (p.userData.radius * .34) * (.2 + .8 * fade), (p.userData.radius * 1.8) * (.2 + .8 * fade)); else p.scale.setScalar(p.userData.radius * (.22 + .78 * fade)); } }
    if (!p.userData.sharedMaterial) p.material.opacity = clamp(p.userData.life / (p.userData.ring ? .30 : 1), 0, 1);
  }
  for (let i = particles.length - 1; i >= 0; i--) if (particles[i].userData.life <= 0) { const fx = particles[i]; scene.remove(fx); if (!fx.userData.sharedGeometry) fx.geometry?.dispose?.(); if (!fx.userData.sharedMaterial) fx.material?.dispose?.(); particles.splice(i, 1); }
  if (state.callout > 0) { state.callout -= dt; if (state.callout <= 0) frame.classList.remove('callout'); }

  // Split every drawn frame into equal Rapier steps of at most 1/90 s, so a falling
  // body moves evenly at any refresh rate and in slow motion.
  const frameDt = Math.min(simDt, .08), subSteps = Math.ceil(frameDt * 90 - .001);
  const subStep = frameDt / Math.max(1, subSteps), slideKeep = Math.pow(.965, subStep * 90);
  if (subSteps) physics.timestep = subStep;
  for (let step = 0; step < subSteps; step++) {
    // Floor friction makes a dive read as a short athletic slide instead of a
    // six-metre ice skid. Damping is applied to the live rigid bodies before
    // each Rapier step, so the motion remains physical and frame-rate stable.
    for (const avatar of [player, mate, mateWing, cpu, cpuMate, cpuWing]) {
      const rr = avatar.ragdoll;
      if (!rr?.active) continue;
      const torso = rr.bodies.torso.translation();
      const grounded = torso.y < .72;
      for (const body of Object.values(rr.bodies)) {
        body.setLinearDamping?.(grounded ? 1.35 : .42);
        body.setAngularDamping?.(grounded ? 2.8 : 1.8);
        if (grounded) {
          const vel = body.linvel();
          body.setLinvel({ x: vel.x * slideKeep, y: vel.y, z: vel.z * slideKeep }, true);
        }
      }
    }
    physics.step();
  }

  for (const a of [player, mate, mateWing, cpu, cpuMate, cpuWing]) {
    const r = a.ragdoll;
    if (!r) continue;
    if (r.active) {
      r.timer -= simDt;
      // Stop a slide at the edge of the walkable area; standing up used to
      // snap the body (and the camera) back inside from metres away.
      const at = r.bodies.torso.translation(), zEdge = a === cpu || a === cpuMate || a === cpuWing ? [.75, 8.25] : [-8.25, -.75];
      const stopX = at.x < -12.1 ? -1 : at.x > 12.1 ? 1 : 0, stopZ = at.z < zEdge[0] ? -1 : at.z > zEdge[1] ? 1 : 0;
      if (stopX || stopZ) for (const body of Object.values(r.bodies)) {
        const lv = body.linvel();
        body.setLinvel({ x: lv.x * stopX > 0 ? 0 : lv.x, y: lv.y, z: lv.z * stopZ > 0 ? 0 : lv.z }, true);
      }
      r.elapsed = (r.duration || .92) - r.timer;
      const torsoVel = r.bodies.torso.linvel();
      const speed = Math.hypot(torsoVel.x, torsoVel.y, torsoVel.z);
      // Let a settled dive stand up early, but keep a fast tumble in the air
      // long enough to read as a real physical fall.
      // Stand up from the floor, never from mid-air (with a cap so nobody is stuck).
      // Count the time spent on the floor: a fall that lands late in its timer still
      // gets to tumble and settle before the mannequin stands up.
      if (at.y < .45) r.floorTime += simDt;
      const down = r.recoverToAir || (at.y < .7 && r.floorTime > (a === player ? .2 : .4)) || r.timer < -1.1;
      if (down && (r.timer <= 0 || (r.elapsed > .45 && speed < 1.2))) {
        endRagdollToRecover(a);
      }
    } else if (r.mode === 'recover') {
      r.recoverTimer -= simDt;
      if (r.recoverTimer <= 0) {
        r.mode = 'none';
        r.recoverTimer = 0;
        r.recoverSnap = null;
      }
    }
  }

  // Visual pose time keeps a spike/block alive through hitstop and slow-mo.
  // Simulation remains frozen for gameplay, while the readable swing still
  // reaches its contact shape on screen.
  const poseDt = Math.max(dt, .016);
  poseAvatar(player, t, poseDt);
  poseAvatar(mate, t, poseDt);
  poseAvatar(mateWing, t, poseDt);
  poseAvatar(cpu, t, poseDt);
  poseAvatar(cpuMate, t, poseDt);
  poseAvatar(cpuWing, t, poseDt);
  const timing = estimateBallLanding(ballGroup.position, ballState);
  const incomingTiming = state.screen === 'live' && ballGroup.position.y > .32 && Math.abs(ballState.vz) > .4;
  ballRing.visible = ballGroup.visible && !holdingServe();
  ballRing.position.set(incomingTiming ? timing.x : ballGroup.position.x, .045, incomingTiming ? timing.z : ballGroup.position.z);
  ballRing.scale.setScalar(incomingTiming ? clamp(.12 + timing.time * .42, .14, 1.12) : 1 + Math.sin(t * 7) * .06);
  ballRing.material.opacity = incomingTiming ? .38 + .28 * Math.sin(t * 10) : .62;
  updateCamera(dt);
  updateHud();
  state.localServeFrame = false;
  Object.keys(just).forEach(k => delete just[k]);
}

// Soft floor reflections: the scene from below at low resolution, blurred in the floor shader.
const MIRROR = { atrium: .40, skyrail: .46, arcade: .22, pool: 0, beach: 0 };
const mirrorTarget = new THREE.WebGLRenderTarget(384, 240, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
let mirrorFrame = 0;
const mirrorCamera = new THREE.PerspectiveCamera(), mirrorPlane = new THREE.Plane(), mirrorClip = new THREE.Vector4(), mirrorQ = new THREE.Vector4();
const mirrorUniforms = { mirrorMap: { value: mirrorTarget.texture }, mirrorMatrix: { value: new THREE.Matrix4() }, mirrorAmount: { value: 0 } };
floorMat.onBeforeCompile = shader => {
  Object.assign(shader.uniforms, mirrorUniforms);
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 mirrorMatrix; varying vec4 vMirror; varying vec3 vMirrorWorld;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 mirrorWorld = modelMatrix * vec4(transformed, 1.0); vMirrorWorld = mirrorWorld.xyz; vMirror = mirrorMatrix * mirrorWorld;');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D mirrorMap; uniform float mirrorAmount; varying vec4 vMirror; varying vec3 vMirrorWorld;')
    .replace('#include <opaque_fragment>', `if (mirrorAmount > 0.0) {
      vec2 muv = vMirror.xy / vMirror.w; vec3 sum = vec3(0.0); float total = 0.0;
      // Nine taps keep the glass reflection soft while avoiding a 35-sample
      // fragment loop during active rallies.
      for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { float w = exp(-float(i * i + j * j) * .48); sum += min(textureLod(mirrorMap, muv + vec2(float(i) * .010, float(j) * .018), 2.5).rgb, vec3(1.4)) * w; total += w; }
      float facing = clamp(normalize(cameraPosition - vMirrorWorld).y, 0.0, 1.0);
      outgoingLight = mix(outgoingLight, sum / total, mirrorAmount * mix(1.0, .35, facing));
    }
    #include <opaque_fragment>`);
};
function renderMirror(view = camera) {
  mirrorUniforms.mirrorAmount.value = MIRROR[state.map] || 0; if (!mirrorUniforms.mirrorAmount.value) return;
  // Reflections are a presentation layer. Updating them every other frame
  // keeps the glass alive while leaving the full rally frame for input and
  // ragdoll simulation.
  mirrorFrame = (mirrorFrame + 1) % 2;
  if (mirrorFrame) return;
  const h = floor.position.y; view.updateMatrixWorld();
  // Flip the camera about the floor. Flipping its own x as well keeps triangle winding intact.
  mirrorCamera.matrixAutoUpdate = false; mirrorCamera.matrix.makeScale(1, -1, 1).setPosition(0, 2 * h, 0).multiply(view.matrixWorld).multiply(new THREE.Matrix4().makeScale(-1, 1, 1));
  mirrorCamera.updateMatrixWorld(true); mirrorCamera.projectionMatrix.copy(view.projectionMatrix);
  // Cut everything under the floor.
  mirrorPlane.set(new THREE.Vector3(0, 1, 0), -h - .01).applyMatrix4(mirrorCamera.matrixWorldInverse);
  mirrorClip.set(mirrorPlane.normal.x, mirrorPlane.normal.y, mirrorPlane.normal.z, mirrorPlane.constant);
  const e = mirrorCamera.projectionMatrix.elements;
  mirrorQ.set((Math.sign(mirrorClip.x) + e[8]) / e[0], (Math.sign(mirrorClip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
  mirrorClip.multiplyScalar(2 / mirrorClip.dot(mirrorQ)); e[2] = mirrorClip.x; e[6] = mirrorClip.y; e[10] = mirrorClip.z + 1; e[14] = mirrorClip.w;
  mirrorCamera.projectionMatrixInverse.copy(mirrorCamera.projectionMatrix).invert();
  mirrorUniforms.mirrorMatrix.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(mirrorCamera.projectionMatrix).multiply(mirrorCamera.matrixWorldInverse);
  floor.visible = netCurtain.visible = false; const auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
  renderer.setRenderTarget(mirrorTarget); renderer.clear(); renderer.render(scene, mirrorCamera); renderer.setRenderTarget(null);
  floor.visible = netCurtain.visible = true; renderer.shadowMap.autoUpdate = auto;
}
function loop(now) { const dt = Math.min(.034, (now - (loop.last || now)) / 1000 || .016); loop.last = now; update(dt, now / 1000); renderMirror(); renderer.render(scene, camera); requestAnimationFrame(loop); }
function resize() { const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight; renderer.setPixelRatio(renderPixelRatio()); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
window.addEventListener('resize', resize);

const keyboardKey = e => ({ KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', ShiftLeft: 'shift', ShiftRight: 'shift', Space: ' ', ArrowUp: 'arrowup', ArrowDown: 'arrowdown', ArrowLeft: 'arrowleft', ArrowRight: 'arrowright' }[e.code] || e.key.toLowerCase());
window.addEventListener('keydown', e => {
  const k = keyboardKey(e);
  if (tutorialState.open) {
    if (!e.repeat && k === 'escape') { e.preventDefault(); setTutorialOpen(false); return; }
    if (!e.repeat && (k === 'arrowright' || k === 'enter')) { e.preventDefault(); advanceTutorial(1); return; }
    if (!e.repeat && k === 'arrowleft') { e.preventDefault(); advanceTutorial(-1); return; }
    return;
  }
  keys[k] = true;
  if (!e.repeat) just[k] = true;
  if (tutorialPlay.active && !e.repeat) {
    if (['w', 'a', 's', 'd'].includes(k)) tutorialPlay.moved = true;
    if (k === ' ' || k === 'space') tutorialPlay.jumped = true;
    if (k === 'shift') tutorialPlay.dashed = true;
  }
  if ([' ', 'space', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
  if (k === 'escape' && document.pointerLockElement === canvas) document.exitPointerLock?.();
  if (k === 'p' && !e.repeat && tutorialPlay.active) { exitTutorialMode(); return; }
  if (k === 'p' && !e.repeat && state.screen === 'live' && !practice.active) {
    state.paused = !state.paused;
    if (state.paused) { clearBufferedInput(); state.screenShake = 0; }
    if (state.paused && document.pointerLockElement === canvas) document.exitPointerLock?.();
    updateHud();
    return;
  }
  if (k === 'p' && !e.repeat && (state.screen === 'menu' || practice.active)) { setPracticeMode(!practice.active); return; }
  if (state.paused) return;
  if (!e.repeat && k === 'enter' && state.screen === 'live' && state.roundRally === 0 && !state.localCpuServeReady) { playerServe(); return; }
  if (!e.repeat && k === 'r') { if (tutorialPlay.active) startTutorialMode(); else resetGame(); }
  if (!e.repeat && k === 't' && practice.active) {
    const basis = getLookBasis(look.yaw, 0);
    ragdollImpulse(player, {
      x: basis.flatForward.x * 5.2 + (Math.random() - .5) * 3.8,
      y: 6.4,
      z: basis.flatForward.z * 5.2 + (Math.random() - .5) * 3.8
    }, 1.15);
  }
  if (!e.repeat && k === 'f') triggerDive();
  if (!e.repeat && k === 'q') triggerTrick('aero-flip');
  if (!e.repeat && ['z', 'x', 'c'].includes(k)) inputBuffer[k] = .12;
  if (!e.repeat && k === ' ') inputBuffer.space = .12;
  if (!e.repeat && k === 'v') launchMate();
});
window.addEventListener('keyup', e => { keys[keyboardKey(e)] = false; });
window.addEventListener('blur', () => { Object.keys(keys).forEach(k => delete keys[k]); Object.keys(just).forEach(k => delete just[k]); look.dragging = false; });

function updateMouseLook(dx, dy) {
  const rawDx = Number(dx) || 0, rawDy = Number(dy) || 0;
  // Pointer-lock events can arrive in a single large packet during a quick
  // flick. Ignore only pathological packets, then keep the full readable
  // turn instead of dropping the whole event at an arbitrary 250px cutoff.
  if (Math.abs(rawDx) > 1600 || Math.abs(rawDy) > 1600) return;
  const turnDx = clamp(rawDx, -360, 360), turnDy = clamp(rawDy, -360, 360);
  look.yaw = wrapAngle(look.yaw - turnDx * look.sensitivity);
  look.pitch = clamp(look.pitch - turnDy * look.sensitivity * .85, -.55, .95);
  // During the tiny impact freeze, looking across the ball bends its flight
  // and looking down adds topspin. This makes curve shots an intentional aim
  // gesture rather than an arbitrary random modifier.
  if (state.hitstop > 0 && state.screen === 'live' && state.lastTouch === 'you') {
    ballState.curveX = clamp(ballState.curveX - dx * .11, -7.5, 7.5);
    ballState.topspin = clamp(ballState.topspin - dy * .055, -4.5, 5.5);
  }
}
function startDrag(e) { look.dragging = true; look.lastX = e.clientX; look.lastY = e.clientY; try { canvas.setPointerCapture?.(e.pointerId); } catch {} }
canvas.addEventListener('pointerdown', e => { if (e.button !== 0 || (state.screen !== 'live' && state.screen !== 'practice')) return; startDrag(e); if (!look.locked && canvas.requestPointerLock) { try { look.skipNextLockMove = true; const lockRequest = canvas.requestPointerLock(); lockRequest?.catch?.(() => {}); } catch {} } });
canvas.addEventListener('pointermove', e => { if (look.locked) { if (look.skipNextLockMove) { look.skipNextLockMove = false; return; } updateMouseLook(e.movementX ?? 0, e.movementY ?? 0); } else if (look.dragging) { const dx = e.clientX - look.lastX, dy = e.clientY - look.lastY; look.lastX = e.clientX; look.lastY = e.clientY; updateMouseLook(dx, dy); } });
document.addEventListener('pointerlockchange', () => { look.locked = document.pointerLockElement === canvas; look.dragging = false; look.skipNextLockMove = look.locked; });
window.addEventListener('pointerup', e => { if (e.button === 0 && !look.locked) { look.dragging = false; try { canvas.releasePointerCapture?.(e.pointerId); } catch {} } });
canvas.addEventListener('contextmenu', e => e.preventDefault());
document.querySelectorAll('.mode').forEach(b => b.addEventListener('click', () => { state.mode = b.dataset.mode; document.querySelectorAll('.mode').forEach(x => x.classList.toggle('active', x === b)); }));
document.querySelectorAll('.difficulty-choice').forEach(b => b.addEventListener('click', () => { state.cpuDifficulty = clamp(Number(b.dataset.difficulty) || 1.5, 1, 3); document.querySelectorAll('.difficulty-choice').forEach(x => x.classList.toggle('active', x === b)); }));
document.querySelectorAll('.map-choice').forEach(b => b.addEventListener('click', () => { applyMap(b.dataset.map); }));
document.getElementById('start-btn').addEventListener('click', resetGame);
document.getElementById('again-btn').addEventListener('click', resetGame);
document.getElementById('end-courts')?.addEventListener('click', () => {
  state.scoreYou = 0; state.scoreCpu = 0; state.set = 1; state.rally = 0; state.matchGrade = 'B';
  state.screen = 'menu'; resetRound(); ui.end.hidden = true; ui.start.hidden = false;
  frame.classList.remove('in-game'); updateHud();
});
document.getElementById('practice-btn')?.addEventListener('click', () => setPracticeMode(true));
document.getElementById('tutorial-btn')?.addEventListener('click', () => startTutorialMode());
document.getElementById('tutorial-close')?.addEventListener('click', () => setTutorialOpen(false));
document.getElementById('tutorial-prev')?.addEventListener('click', () => advanceTutorial(-1));
document.getElementById('tutorial-next')?.addEventListener('click', () => advanceTutorial(1));
document.getElementById('practice-exit')?.addEventListener('click', e => { e.currentTarget.blur(); if (tutorialPlay.active) exitTutorialMode(); else setPracticeMode(false); });
document.querySelectorAll('[data-practice-adjust]').forEach(button => button.addEventListener('click', () => { button.blur(); adjustPractice(button.dataset.practiceAdjust, Number(button.dataset.delta)); }));

applyMap(state.map);
// Build and compile every court while the start deck is still visible. The
// cache keeps map switches out of the active rally frame budget, while the
// final restore leaves the player's chosen opening court selected.
try {
  const bootMap = state.map;
  for (const mapId of Object.keys(MAPS)) {
    if (!mapSetCache.has(mapId)) { applyMap(mapId); renderer.compile?.(scene, camera); }
  }
  if (state.map !== bootMap) applyMap(bootMap);
} catch {}
resetRound();
poseAvatar(player, 0); poseAvatar(mate, 0); poseAvatar(cpu, 0); poseAvatar(cpuMate, 0);
updateCamera(.016);
updateHud();
resize();
// Compile the main material set while the start deck is still visible. This
// moves the first Sun Deck shader hitch out of the opening rally instead of
// charging it to the first contact frame.
try {
  // Contact bursts and rings are created lazily during the first rally. Put a
  // tiny hidden-at-distance representative of each shader in the scene for one
  // compile pass so the opening serve never pays their shader/link cost.
  const warmup = new THREE.Group();
  const warmColors = [0xffef52, 0x9cffff, 0xff82c5, 0xfff078];
  for (const color of warmColors) {
    const burstWarm = new THREE.Mesh(burstSpecialGeometry, cachedBurstMaterial(color, true));
    burstWarm.position.set(0, -80, 0); burstWarm.scale.setScalar(.001); warmup.add(burstWarm);
    const ringWarm = new THREE.Mesh(impactRingGeometry, cachedRingMaterial(color));
    ringWarm.position.set(0, -80, 0); ringWarm.scale.setScalar(.001); warmup.add(ringWarm);
  }
  scene.add(warmup);
  renderer.compile?.(scene, camera);
  scene.remove(warmup);
} catch {}
// Warm the glass reflection target while the start deck is visible. The
// reflection shader otherwise waits until the first active Sun Deck frame and
// creates a one-time hitch that players experience as a dropped serve beat.
try {
  if (MIRROR[state.map]) { mirrorFrame = 1; renderMirror(camera); }
} catch {}
loop(performance.now());
