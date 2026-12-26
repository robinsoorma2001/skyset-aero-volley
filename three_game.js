import * as THREE from 'three';
import RAPIER from 'https://cdn.jsdelivr.net/npm/@dimforge/rapier3d-compat@0.21.0/dist/rapier.mjs';
import { RoomEnvironment } from 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/environments/RoomEnvironment.js';
await RAPIER.init();

const canvas = document.getElementById('game');
const frame = document.getElementById('game-frame');
const ui = {
  player: document.getElementById('player-score'), enemy: document.getElementById('enemy-score'), rally: document.getElementById('rally'), message: document.getElementById('message'),
  energy: document.getElementById('energy-bar'), energyLabel: document.getElementById('energy-label'), start: document.getElementById('start-overlay'), end: document.getElementById('end-overlay'), endTitle: document.getElementById('end-title'), endCopy: document.getElementById('end-copy'),
  callout: document.getElementById('action-callout'), word: document.getElementById('action-word'), sub: document.getElementById('action-sub'),
  practicePanel: document.getElementById('practice-panel'), practiceCrosshair: document.getElementById('practice-crosshair'), practiceSpeed: document.getElementById('practice-speed'), practiceAccel: document.getElementById('practice-accel'), practiceBrake: document.getElementById('practice-brake'), practiceReadout: document.getElementById('practice-readout')
};
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const lerp = (a, b, t) => a + (b - a) * t;
const approach = (current, target, maxDelta) => current + clamp(target - current, -maxDelta, maxDelta);
const lerpAngle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const keys = Object.create(null), just = Object.create(null);
const look = { yaw: 0, pitch: 0, dragging: false };
const practice = { active: false, speed: 7.2, accel: 36, brake: 58 };
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0879ce);
scene.fog = new THREE.Fog(0x0a6fc2, 28, 75);
const camera = new THREE.PerspectiveCamera(58, 16 / 9, .1, 120);
camera.up.set(0, 1, 0);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = .98; const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), .04).texture; scene.environmentIntensity = .34;

scene.add(new THREE.HemisphereLight(0xd8fbff, 0x0a1d6e, 2.4));
const sun = new THREE.DirectionalLight(0xffffff, 3.5); sun.position.set(-10, 18, -8); sun.castShadow = true; scene.add(sun);
const cyanLight = new THREE.PointLight(0x26dbff, 23, 32, 2); cyanLight.position.set(-8, 6, -1); scene.add(cyanLight);
const pinkLight = new THREE.PointLight(0xff4fa7, 17, 28, 2); pinkLight.position.set(10, 5, 6); scene.add(pinkLight);
const goldLight = new THREE.PointLight(0xffbb31, 12, 22, 2); goldLight.position.set(-5, 4, -6); scene.add(goldLight);

function mat(color, opts = {}) { return new THREE.MeshPhysicalMaterial({ color, roughness: opts.roughness ?? .16, metalness: opts.metalness ?? .05, clearcoat: opts.clearcoat ?? .92, clearcoatRoughness: opts.clearcoatRoughness ?? .06, emissive: opts.emissive ?? 0, emissiveIntensity: opts.emissiveIntensity ?? 0, transparent: opts.transparent ?? false, opacity: opts.opacity ?? 1, side: opts.side ?? THREE.FrontSide }); }
const floorMat = mat(0x0876d7, { roughness: .08, metalness: .18, clearcoat: 1 });
const frameMat = mat(0x052e87, { roughness: .18, metalness: .45, clearcoat: .86 });
const glassMat = mat(0x28c6f1, { roughness: .05, transparent: true, opacity: .16, side: THREE.DoubleSide });
const whiteMat = mat(0xe9ffff, { roughness: .16, clearcoat: 1 });
const cyanMat = new THREE.MeshBasicMaterial({ color: 0x9cffff, transparent: true, opacity: .84 });
const glowMat = new THREE.MeshBasicMaterial({ color: 0xa8ffff, transparent: true, opacity: .18, side: THREE.DoubleSide });
const darkBlueMat = new THREE.MeshBasicMaterial({ color: 0x062366, transparent: true, opacity: .86 });

function box(size, pos, material, parent = scene) { const m = new THREE.Mesh(new THREE.BoxGeometry(...size), material); m.position.set(...pos); parent.add(m); return m; }
function line(a, b, material, parent = scene) { const g = new THREE.BufferGeometry().setFromPoints([a.clone ? a : v(...a), b.clone ? b : v(...b)]); const m = new THREE.Line(g, material); parent.add(m); return m; }
function capsule(radius, length, material, radial = 12) { const g = new THREE.Group(); const c = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, radial), material); g.add(c); for (const y of [-length / 2, length / 2]) { const s = new THREE.Mesh(new THREE.SphereGeometry(radius, radial, 10), material); s.position.y = y; g.add(s); } g.userData.totalHeight = length + radius * 2; return g; }
function placeLimb(mesh, a, b) { const d = b.clone().sub(a); mesh.position.copy(a).add(b).multiplyScalar(.5); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); mesh.scale.set(1, b.distanceTo(a) / mesh.userData.totalHeight, 1); }
function torus(radius, tube, material, parent = scene) { const m = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 12, 48), material); parent.add(m); return m; }

const practiceGroup = new THREE.Group(); practiceGroup.visible = false; scene.add(practiceGroup);
const practiceGrid = new THREE.GridHelper(24, 24, 0x9cffff, 0x155a9c); practiceGrid.position.y = .015; practiceGroup.add(practiceGrid);
const practicePad = torus(.9, .035, new THREE.MeshBasicMaterial({ color: 0xffe52c, transparent: true, opacity: .9 }), practiceGroup); practicePad.position.y = .05;
const practiceHeading = new THREE.Group(); practiceGroup.add(practiceHeading);
box([.07, .035, 3.6], [0, .06, 1.8], new THREE.MeshBasicMaterial({ color: 0x9cffff, transparent: true, opacity: .8 }), practiceHeading);
box([.34, .04, .62], [0, .06, 3.55], new THREE.MeshBasicMaterial({ color: 0xffe52c, transparent: true, opacity: .95 }), practiceHeading);

const physics = new RAPIER.World({ x: 0, y: -20, z: 0 }); const physicsFloor = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -.18, 0)); physics.createCollider(RAPIER.ColliderDesc.cuboid(16, .18, 12).setCollisionGroups(0x00020001), physicsFloor);
function makeRagdollRig(a) { const bodies = {}; const makeBody = (key, x, y, z, shape) => { const body = physics.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setLinearDamping(3.5).setAngularDamping(6)); physics.createCollider(shape.setDensity(.7).setFriction(.3).setCollisionGroups(0x00010002), body); bodies[key] = body; return body; }; const bx = a.x, by = a.y, bz = a.z; makeBody('torso', bx, by + 1.9, bz, RAPIER.ColliderDesc.capsule(.38, .23)); makeBody('pelvis', bx, by + 1.28, bz, RAPIER.ColliderDesc.ball(.27)); makeBody('head', bx, by + 2.76, bz, RAPIER.ColliderDesc.ball(.28)); for (const [key, dx, dy, dz] of [['upperL', -.55, 2.0, 0], ['lowerL', -.83, 1.55, 0], ['upperR', .55, 2.0, 0], ['lowerR', .83, 1.55, 0], ['thighL', -.35, .92, 0], ['shinL', -.43, .42, 0], ['thighR', .35, .92, 0], ['shinR', .43, .42, 0]]) makeBody(key, bx + dx, by + dy, bz + dz, RAPIER.ColliderDesc.ball(.15)); const joint = (aKey, bKey, aa, ab) => { const j = physics.createImpulseJoint(RAPIER.JointData.spherical(aa, ab), bodies[aKey], bodies[bKey], true); j.setContactsEnabled(false); return j; }; joint('torso', 'pelvis', { x: 0, y: -.42, z: 0 }, { x: 0, y: .22, z: 0 }); joint('torso', 'head', { x: 0, y: .46, z: 0 }, { x: 0, y: -.22, z: 0 }); joint('torso', 'upperL', { x: -.2, y: .28, z: 0 }, { x: 0, y: .22, z: 0 }); joint('torso', 'upperR', { x: .2, y: .28, z: 0 }, { x: 0, y: .22, z: 0 }); joint('upperL', 'lowerL', { x: 0, y: -.2, z: 0 }, { x: 0, y: .2, z: 0 }); joint('upperR', 'lowerR', { x: 0, y: -.2, z: 0 }, { x: 0, y: .2, z: 0 }); joint('pelvis', 'thighL', { x: -.18, y: -.12, z: 0 }, { x: 0, y: .2, z: 0 }); joint('pelvis', 'thighR', { x: .18, y: -.12, z: 0 }, { x: 0, y: .2, z: 0 }); joint('thighL', 'shinL', { x: 0, y: -.22, z: 0 }, { x: 0, y: .22, z: 0 }); joint('thighR', 'shinR', { x: 0, y: -.22, z: 0 }, { x: 0, y: .22, z: 0 }); return { bodies, active: false, timer: 0 }; }
function bodyWorld(a, local) { return v(a.x + local.x, a.y + local.y, a.z + local.z); }
function syncRagdollPose(a) { if (!a.ragdoll || a.ragdoll.active) return; const p = a.parts, b = a.ragdoll.bodies; for (const key of ['torso','pelvis','head','upperL','lowerL','upperR','lowerR','thighL','shinL','thighR','shinR']) { const target = bodyWorld(a, p[key].position); b[key].setTranslation({ x: target.x, y: target.y, z: target.z }, true); b[key].setLinvel({ x: a.vx, y: a.vy, z: a.vz }, true); b[key].setAngvel({ x: 0, y: 0, z: 0 }, true); } }
function ragdollImpulse(a, impulse, duration = .48) { if (!a.ragdoll) return; const r = a.ragdoll; r.active = true; r.timer = duration; const torso = r.bodies.torso; torso.applyImpulse({ x: impulse.x || 0, y: impulse.y || 0, z: impulse.z || 0 }, true); for (const [key, body] of Object.entries(r.bodies)) if (key !== 'torso') body.applyImpulse({ x: (Math.random() - .5) * .45, y: (Math.random() - .15) * .32, z: (Math.random() - .5) * .45 }, true); }
function applyRagdollVisuals(a) { const r = a.ragdoll; if (!r?.active) return; const root = a.root, p = a.parts, base = v(a.x, a.y, a.z); const copyBody = (key) => { const body = r.bodies[key], t = body.translation(), q = body.rotation(); p[key].position.set(t.x - base.x, t.y - base.y, t.z - base.z); p[key].quaternion.set(q.x, q.y, q.z, q.w); }; for (const key of ['torso','pelvis','head','upperL','lowerL','upperR','lowerR','thighL','shinL','thighR','shinR']) copyBody(key); const lh = p.lowerL.position.clone().add(v(-.05, -.28, 0)), rh = p.lowerR.position.clone().add(v(.05, -.28, 0)); p.handL.position.copy(lh); p.handR.position.copy(rh); p.footL.position.copy(p.shinL.position).add(v(-.04, -.32, .02)); p.footR.position.copy(p.shinR.position).add(v(.04, -.32, .02)); root.rotation.z *= .96; }

// Frutiger Aero training hall, with an open sky and saturated glass architecture.
const floor = new THREE.Mesh(new THREE.PlaneGeometry(32, 24), floorMat); floor.rotation.x = -Math.PI / 2; floor.position.y = -.03; floor.receiveShadow = true; scene.add(floor);
box([32, .08, .09], [0, .03, -9], whiteMat); box([32, .08, .09], [0, .03, 9], whiteMat); box([.09, .08, 18], [-14, .03, 0], whiteMat); box([.09, .08, 18], [14, .03, 0], whiteMat);
box([20, .045, .075], [0, .04, -7.2], whiteMat); box([20, .045, .075], [0, .04, 7.2], whiteMat); box([.075, .045, 14.4], [-10, .04, 0], whiteMat); box([.075, .045, 14.4], [10, .04, 0], whiteMat); box([20, .045, .05], [0, .04, 0], new THREE.MeshBasicMaterial({ color: 0x99ffff, transparent: true, opacity: .52 }));
// Blue glass walls and roof framing.
box([28, 12, .08], [0, 6, 9.15], glassMat); box([28, 12, .08], [0, 6, -9.15], glassMat); box([.08, 12, 18], [-14.15, 6, 0], glassMat); box([.08, 12, 18], [14.15, 6, 0], glassMat);
for (const x of [-12, -8, -4, 0, 4, 8, 12]) { box([.12, 12, .14], [x, 6, 9], frameMat); box([.12, 12, .14], [x, 6, -9], frameMat); }
for (const z of [-6, -3, 0, 3, 6]) { box([.14, 12, .12], [-14, 6, z], frameMat); box([.14, 12, .12], [14, 6, z], frameMat); }
box([28, .12, .12], [0, 11.7, 9], frameMat); box([28, .12, .12], [0, 11.7, -9], frameMat);
for (const x of [-10, -5, 0, 5, 10]) { box([.12, .08, 18], [x, 11.4, 0], frameMat); const strip = box([1.4, .07, 5.2], [x + 1.6, 11.28, 0], new THREE.MeshBasicMaterial({ color: 0xeaffff })); strip.rotation.z = Math.PI / 2; }
// Outside horizon, visible through the far glass.
const sky = new THREE.Mesh(new THREE.PlaneGeometry(27, 10), new THREE.MeshBasicMaterial({ color: 0x5be8ff })); sky.position.set(0, 5.7, 9.05); scene.add(sky);
const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .68 });
for (const [x, y, s] of [[-9, 6.3, 1.3], [-4, 4.8, .8], [4, 6.2, 1.4], [9, 5.2, .9]]) { const c = new THREE.Group(); c.position.set(x, y, 8.98); for (let i = 0; i < 4; i++) { const q = new THREE.Mesh(new THREE.SphereGeometry(s * (.6 + i * .12), 12, 8), cloudMat); q.position.set((i - 1.5) * s * .7, Math.sin(i) * .13, 0); c.add(q); } scene.add(c); }
const hill = new THREE.Mesh(new THREE.SphereGeometry(12, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x43b74a })); hill.scale.set(1, .14, .25); hill.position.set(0, 1.72, 8.95); scene.add(hill);
const scoreCanvas = document.createElement('canvas'); scoreCanvas.width = 640; scoreCanvas.height = 170; const scoreCtx = scoreCanvas.getContext('2d'); scoreCtx.fillStyle = '#052367'; scoreCtx.fillRect(0, 0, 640, 170); scoreCtx.strokeStyle = '#7cf7ff'; scoreCtx.lineWidth = 8; scoreCtx.strokeRect(6, 6, 628, 158); scoreCtx.fillStyle = '#bbffff'; scoreCtx.font = '900 82px ui-monospace, monospace'; scoreCtx.textAlign = 'center'; scoreCtx.fillText('00  00', 320, 112); const scoreTexture = new THREE.CanvasTexture(scoreCanvas); const scorePanel = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 1.28), new THREE.MeshBasicMaterial({ map: scoreTexture, transparent: true, side: THREE.DoubleSide })); scorePanel.position.set(0, 8.2, 8.98); scene.add(scorePanel);
// Hanging plants and vines sell the open-air reference without blocking play.
const vineMat = mat(0x1dbe66, { roughness: .32, clearcoat: .35 });
for (const [x, z, len] of [[-10, 7.8, 2.5], [-5, 8.1, 1.7], [0, 8.25, 3.15], [7, 8, 2.2], [11, 7.6, 1.3]]) { const g = new THREE.Group(); g.position.set(x, 11.2, z); const stem = new THREE.Mesh(new THREE.CylinderGeometry(.035, .05, len, 8), vineMat); stem.position.y = -len / 2; g.add(stem); for (let i = 0; i < 4; i++) { const leaf = new THREE.Mesh(new THREE.SphereGeometry(.13, 8, 6), vineMat); leaf.scale.set(.65, .22, 1); leaf.position.set(Math.sin(i * 2.1) * .22, -len * (.2 + i * .18), Math.cos(i) * .08); g.add(leaf); } scene.add(g); }
// Net, top tape, posts, and an open target ring on each side.
box([.12, 3.4, .12], [-13.25, 1.7, 0], whiteMat); box([.12, 3.4, .12], [13.25, 1.7, 0], whiteMat); box([26.5, .11, .12], [0, 3.42, 0], whiteMat); box([26.5, .07, .08], [0, .25, 0], cyanMat);
for (let x = -13; x <= 13; x += 1) line(v(x, .3, 0), v(x, 3.35, 0), new THREE.LineBasicMaterial({ color: 0xd9ffff, transparent: true, opacity: .43 }));
for (const y of [1, 2, 3]) line(v(-13.25, y, 0), v(13.25, y, 0), new THREE.LineBasicMaterial({ color: 0xd9ffff, transparent: true, opacity: .43 }));

const particles = [];
function burst(pos, color, count = 12) { for (let i = 0; i < count; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(.045 + Math.random() * .06, 7, 6), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 })); m.position.copy(pos); m.userData.life = .55 + Math.random() * .45; m.userData.v = v((Math.random() - .5) * 5, Math.random() * 4 + 1, (Math.random() - .5) * 4); scene.add(m); particles.push(m); } }

function createAvatar(color, accent, name) {
  const body = mat(color, { roughness: .12, metalness: .08, clearcoat: 1, emissive: color, emissiveIntensity: .15 });
  const accentMat = mat(accent, { roughness: .1, metalness: .12, clearcoat: 1, emissive: accent, emissiveIntensity: .12 });
  const root = new THREE.Group();
  const torso = capsule(.245, .84, body); root.add(torso); const pelvis = new THREE.Mesh(new THREE.SphereGeometry(.29, 14, 10), body); pelvis.scale.set(.96, .7, .76); root.add(pelvis);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.31, 16, 12), body); root.add(head); const visor = new THREE.Mesh(new THREE.SphereGeometry(.21, 16, 10, 0, Math.PI * 2, .1, 1.2), accentMat); visor.scale.set(1.1, .48, .34); visor.position.z = .27; root.add(visor);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.12, .14, .2, 10), accentMat); root.add(neck);
  const parts = { torso, pelvis, head, visor, neck, upperL: capsule(.125, .76, body), lowerL: capsule(.11, .82, body), upperR: capsule(.125, .76, body), lowerR: capsule(.11, .82, body), thighL: capsule(.15, .78, body), shinL: capsule(.125, .84, body), thighR: capsule(.15, .78, body), shinR: capsule(.125, .84, body) };
  for (const key of ['upperL','lowerL','upperR','lowerR','thighL','shinL','thighR','shinR']) root.add(parts[key]);
  for (const p of [[-.34, 0, 0], [.34, 0, 0]]) { const hand = new THREE.Mesh(new THREE.SphereGeometry(.14, 12, 9), accentMat); hand.userData.side = p[0] < 0 ? 'L' : 'R'; root.add(hand); parts['hand' + hand.userData.side] = hand; }
  for (const p of [[-.42, 0, 0], [.42, 0, 0]]) { const foot = new THREE.Mesh(new THREE.SphereGeometry(.16, 12, 9), accentMat); foot.scale.set(1.2, .55, 1.65); foot.userData.side = p[0] < 0 ? 'L' : 'R'; root.add(foot); parts['foot' + foot.userData.side] = foot; }
  const ring = torus(.74, .028, new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: .78 })); ring.rotation.x = -Math.PI / 2; ring.position.y = .03; scene.add(ring);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(.65, 32), new THREE.MeshBasicMaterial({ color: 0x06296d, transparent: true, opacity: .18, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = .018; scene.add(shadow);
  root.userData = { root, parts, ring, shadow, name, color, accent, vx: 0, vz: 0, vy: 0, y: 0, x: 0, z: 0, facing: 0, energy: 100, action: 'idle', actionTimer: 0, launchT: 0, launchFrom: v(), launchTarget: v(), launchHit: false, launchCooldown: 0 };
  root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); scene.add(root); return root.userData;
}
const player = createAvatar(0xffd11c, 0xff7c12, 'you'); player.x = -2.1; player.z = -5.4;
const mate = createAvatar(0xffa52b, 0xfff27a, 'mate'); mate.x = 2.3; mate.z = -5.8;
const cpu = createAvatar(0xff3b9b, 0xffe55e, 'cpu'); cpu.x = 1.6; cpu.z = 5.3;
const cpuMate = createAvatar(0xff6d5cf2, 0xff6ff7, 'cpu mate'); cpuMate.x = -2.5; cpuMate.z = 5.8;
for (const avatar of [player, mate, cpu, cpuMate]) avatar.ragdoll = makeRagdollRig(avatar);

const ballGroup = new THREE.Group(); const ball = new THREE.Mesh(new THREE.SphereGeometry(.27, 20, 14), mat(0xfff8e7, { roughness: .08, clearcoat: 1 })); ballGroup.add(ball); const bandA = torus(.23, .022, new THREE.MeshBasicMaterial({ color: 0x3e82ff }), ballGroup); bandA.rotation.y = .65; const bandB = torus(.23, .018, new THREE.MeshBasicMaterial({ color: 0xffcc1f }), ballGroup); bandB.rotation.x = 1.15; const ballGlow = new THREE.Mesh(new THREE.SphereGeometry(.43, 16, 10), glowMat); ballGroup.add(ballGlow); scene.add(ballGroup);
const ballRing = torus(.48, .026, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .62 })); ballRing.rotation.x = -Math.PI / 2; scene.add(ballRing);
const trailColors = [0xfff078, 0xff6fba, 0x8c7cff, 0x61e9ff, 0xc4ffff, 0xffffff]; const ballTrail = trailColors.map((color, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(.09 - i * .009, 8, 6), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .42 - i * .05, depthWrite: false })); scene.add(m); return m; }); const ballHistory = Array.from({ length: trailColors.length }, () => v()); let trailReady = false;
function updateBallTrail() { if (!trailReady) { for (const h of ballHistory) h.copy(ballGroup.position); trailReady = true; } ballHistory.unshift(ballGroup.position.clone()); ballHistory.pop(); ballTrail.forEach((m, i) => { const p = ballHistory[i]; m.position.copy(p); m.material.opacity = .48 - i * .055; m.scale.setScalar(1 - i * .08); }); }
const state = { screen: 'menu', mode: 'cpu', scoreYou: 0, scoreCpu: 0, set: 1, rally: 0, grace: 0, pointTimer: 0, roundTime: 0, callout: 0, message: 'ready on serve', cpuCooldown: .6, touchCooldown: 0, lastTouch: 'cpu', bounces: 0, servePulse: 0 };
const ballState = { vx: 0, vy: 0, vz: 0, bounces: 0, netLock: 0 };

function setMessage(text) { state.message = text; ui.message.textContent = text; }
function showCallout(word, sub, color = '#fff') { ui.word.textContent = word; ui.sub.textContent = sub; ui.word.style.color = color; state.callout = 1.0; frame.classList.add('callout'); }
function updatePracticeHud() {
  if (!ui.practicePanel) return;
  ui.practiceSpeed.textContent = practice.speed.toFixed(1);
  ui.practiceAccel.textContent = practice.accel.toFixed(0);
  ui.practiceBrake.textContent = practice.brake.toFixed(0);
  const velocity = Math.hypot(player.vx, player.vz);
  ui.practiceReadout.textContent = `X ${player.x.toFixed(2)} · Z ${player.z.toFixed(2)} · SPD ${velocity.toFixed(2)} · LOOK ${THREE.MathUtils.radToDeg(look.yaw).toFixed(0)}°`;
  practicePad.position.set(player.x, .05, player.z);
  practiceHeading.position.set(player.x, .06, player.z);
  practiceHeading.rotation.y = look.yaw;
}
function updateHud() { ui.player.textContent = state.scoreYou; ui.enemy.textContent = state.scoreCpu; ui.rally.textContent = practice.active ? 'practice / free move' : `rally ${state.rally} · set ${state.set}`; ui.message.textContent = state.message; ui.energy.style.width = `${player.energy}%`; ui.energyLabel.textContent = `${Math.round(player.energy)}%`; updatePracticeHud(); }
function resetPracticeState() { state.screen = 'practice'; state.scoreYou = 0; state.scoreCpu = 0; state.rally = 0; look.yaw = 0; look.pitch = 0; look.dragging = false; if (document.pointerLockElement === canvas) document.exitPointerLock?.(); player.x = 0; player.z = -5.4; player.y = 0; player.vx = player.vz = player.vy = 0; player.facing = 0; player.energy = 100; setMessage('practice / free movement'); }
function setPracticeMode(active) {
  practice.active = active;
  practiceGroup.visible = active;
  ui.practicePanel.hidden = !active;
  ui.practiceCrosshair.hidden = !active;
  ui.start.hidden = active;
  ui.end.hidden = true;
  frame.classList.remove('callout');
  [mate, cpu, cpuMate].forEach(a => { a.root.visible = !active; a.ring.visible = !active; a.shadow.visible = !active; });
  ballGroup.visible = !active; ballRing.visible = !active; ballTrail.forEach(m => { m.visible = !active; });
  if (active) resetPracticeState(); else { state.screen = 'menu'; setMessage('ready on serve'); }
  updateHud();
}
function adjustPractice(field, delta) { practice[field] = clamp(practice[field] + delta, field === 'speed' ? 3 : 8, field === 'speed' ? 12 : 90); updatePracticeHud(); }
function resetRound() { state.roundTime = 0; state.grace = 4.0; state.cpuCooldown = .8; state.touchCooldown = .4; state.lastTouch = 'cpu'; ballState.bounces = 0; ballState.netLock = 0; ballGroup.position.set(clamp(player.x * .2, -2.5, 2.5), 3.25, -1.15); ballState.vx = (Math.random() - .5) * 1.1; ballState.vy = -1.6; ballState.vz = -3.45; setMessage('serve incoming · move under it'); showCallout('READY', 'serve incoming', '#ffffff'); }
function resetGame() { if (practice.active) { resetPracticeState(); updateHud(); return; } state.scoreYou = 0; state.scoreCpu = 0; state.set = 1; state.rally = 0; state.screen = 'live'; state.pointTimer = 0; look.yaw = 0; look.pitch = 0; look.dragging = false; if (document.pointerLockElement === canvas) document.exitPointerLock?.(); player.x = -2.1; player.z = -5.4; player.y = 0; player.vx = player.vz = player.vy = 0; player.facing = 0; mate.x = 2.3; mate.z = -5.8; mate.y = 0; mate.launchT = 0; mate.launchHit = false; mate.launchCooldown = 0; cpu.x = 1.6; cpu.z = 5.3; cpu.y = 0; cpuMate.x = -2.5; cpuMate.z = 5.8; for (const a of [player, mate, cpu, cpuMate]) { if (a.ragdoll) { a.ragdoll.active = false; a.ragdoll.timer = 0; } } resetRound(); ui.start.hidden = true; ui.end.hidden = true; updateHud(); }
function finishPoint(winner, reason) { if (state.screen !== 'live') return; if (winner === 'you') { state.scoreYou++; showCallout('POINT', 'gold side keeps the rally', '#fff36e'); setMessage(reason || 'clean finish'); } else { state.scoreCpu++; showCallout('POINT', 'rose side takes the floor', '#ff93cb'); setMessage(reason || 'ball down'); } state.screen = 'point'; state.pointTimer = 1.35; burst(ballGroup.position, winner === 'you' ? 0xffe238 : 0xff64b5, 22); updateHud(); }
function sendBall(from, type = 'receive') { const towardCpu = from === 'you' || from === 'mate'; const targetX = towardCpu ? clamp((player.x * .2) + (Math.random() - .5) * 4, -7, 7) : clamp(player.x + (Math.random() - .5) * 2, -7, 7); const dx = targetX - ballGroup.position.x; const dz = (towardCpu ? 6.7 : -6.7); ballState.vx = dx * .55; ballState.vz = dz; ballState.vy = type === 'spike' ? 7.7 : type === 'set' ? 10.4 : 8.1; ballState.bounces = 0; ballState.netLock = .25; state.lastTouch = from; state.rally++; state.cpuCooldown = .45; state.touchCooldown = .24; setMessage(type === 'spike' ? 'spike line · drive it down' : type === 'set' ? 'high set · chase the finish' : 'perfect receive · keep it alive'); showCallout(type === 'spike' ? 'SPIKE' : type === 'set' ? 'SET' : 'RECEIVE', type === 'spike' ? 'jump through the hit' : type === 'set' ? 'set it high' : 'every touch is a skill', type === 'spike' ? '#ff98c8' : type === 'set' ? '#fff36e' : '#bfffff'); burst(ballGroup.position, type === 'spike' ? 0xffef52 : 0x9cffff, type === 'spike' ? 18 : 9); }
function tryTouch(type) { if (state.screen !== 'live' || state.touchCooldown > 0) return; player.action = type; player.actionTimer = .45; const hand = v(player.x, player.y + (type === 'spike' ? 2.6 : 2.2), player.z + .2); const dist = ballGroup.position.distanceTo(hand); const canSpike = type === 'spike' && player.y < .85 && ballGroup.position.y < 2.8; if (dist > (type === 'spike' ? 2.55 : 3.15)) { setMessage(type === 'spike' ? 'jump closer to spike' : 'move under the ball'); return; } if (canSpike) { setMessage('jump to spike · get under the ball'); return; } const lift = type === 'spike' ? 1.0 : 0; ballGroup.position.x += clamp((player.x - ballGroup.position.x) * .28, -0.35, .35); ballGroup.position.z = player.z + .55; ballGroup.position.y = Math.max(ballGroup.position.y, player.y + (type === 'spike' ? 2.25 : 1.75)); if (type === 'spike') ragdollImpulse(player, { x: player.vx * .15, y: 1.4, z: 2.2 }, .42); sendBall('you', type); }
function launchMate() { if (state.screen !== 'live' || mate.launchCooldown > 0 || mate.launchT > 0) return; mate.launchT = .001; mate.launchFrom.set(mate.x, mate.y, mate.z); mate.launchTarget.set(clamp(ballGroup.position.x, -8, 8), 0, -1.0); mate.launchHit = false; mate.launchCooldown = 2.6; mate.action = 'launch'; mate.actionTimer = 1.1; ragdollImpulse(mate, { x: mate.vx * .12, y: 7.5, z: -1.2 }, .8); showCallout('TWIN BOOST', 'launch your teammate sky-high', '#ffffff'); setMessage('teammate launch · aim for the spike'); }
function updateMate(dt) { if (mate.launchT > 0) { mate.launchT += dt / 1.15; const p = clamp(mate.launchT, 0, 1); mate.x = lerp(mate.launchFrom.x, mate.launchTarget.x, p); mate.z = lerp(mate.launchFrom.z, mate.launchTarget.z, p); mate.y = Math.sin(p * Math.PI) * 5.1; mate.vx = (mate.x - mate.launchFrom.x) / 1.15; mate.vz = (mate.z - mate.launchFrom.z) / 1.15; if (!mate.launchHit && p > .48) { mate.launchHit = true; ballGroup.position.set(mate.x, Math.max(ballGroup.position.y, mate.y + .25), mate.z + .18); sendBall('mate', 'spike'); } if (p >= 1) { mate.launchT = 0; mate.y = 0; mate.vx = mate.vz = 0; mate.action = 'idle'; } } else { mate.x = lerp(mate.x, player.x + 2.35, dt * 3.5); mate.z = lerp(mate.z, -5.55, dt * 3.5); mate.y = 0; mate.vx = (player.x + 2.35 - mate.x) * 3.5; mate.vz = (-5.55 - mate.z) * 3.5; mate.launchCooldown = Math.max(0, mate.launchCooldown - dt); } }
function updateAvatar(a, dt, input = false) {
  let ax = 0, az = 0;
  if (input) {
    // The court has a stable orientation. Keep movement in that coordinate
    // space so the follow camera cannot feed a changing direction back into
    // the controls.
    ax = (keys.d ? 1 : 0) - (keys.a ? 1 : 0);
    az = (keys.w ? 1 : 0) - (keys.s ? 1 : 0);
    const inputLength = Math.hypot(ax, az);
    if (inputLength > 1) { ax /= inputLength; az /= inputLength; }
    // Use the explicit mouse yaw as the movement basis. This keeps W forward
    // and D on screen-right without letting the smoothed camera or ball aim
    // change the controls underneath the player.
    const forwardX = Math.sin(look.yaw), forwardZ = Math.cos(look.yaw);
    const rightX = Math.cos(look.yaw), rightZ = -Math.sin(look.yaw);
    const moveX = rightX * ax + forwardX * az;
    const moveZ = rightZ * ax + forwardZ * az;
    const dash = just.shift && inputLength > 0 && a.energy > 22;
    const speed = dash ? practice.speed * 1.8 : practice.speed;
    const response = inputLength > 0 ? practice.accel : (a === player ? practice.brake : 12);
    a.vx = approach(a.vx, moveX * speed, response * dt);
    a.vz = approach(a.vz, moveZ * speed, response * dt);
    if (dash) { a.energy -= 22; burst(v(a.x, .7 + a.y, a.z), 0xffffff, 8); }
    if ((just[' '] || just.space) && a.y <= .02) { a.vy = 13.1; ragdollImpulse(a, { x: a.vx * .08, y: 1.8, z: a.vz * .08 }, .34); a.action = 'jump'; a.actionTimer = .55; burst(v(a.x, .15, a.z), 0x9cffff, 7); }
  } else {
    const brake = a === player ? practice.brake : 12;
    a.vx = approach(a.vx, 0, brake * dt);
    a.vz = approach(a.vz, 0, brake * dt);
  }
  if (a !== mate || a.launchT <= 0) { a.x += a.vx * dt; a.z += a.vz * dt; }
  a.vy -= 20 * dt; a.y += a.vy * dt; if (a.y < 0) { a.y = 0; a.vy = 0; }
  const bounds = a === cpu || a === cpuMate ? [0.75, 8.25] : [-8.25, -.75];
  const previousX = a.x, previousZ = a.z;
  a.x = clamp(a.x, -12.1, 12.1); a.z = clamp(a.z, bounds[0], bounds[1]);
  if (a.x !== previousX) a.vx = 0;
  if (a.z !== previousZ) a.vz = 0;
  if (input && Math.hypot(a.vx, a.vz) > .15) a.facing = Math.atan2(a.vx, a.vz);
  a.energy = clamp(a.energy + dt * 18, 0, 100); a.actionTimer = Math.max(0, a.actionTimer - dt); if (a.actionTimer === 0 && a.action !== 'idle' && a.action !== 'launch') a.action = 'idle'; a.launchCooldown = Math.max(0, a.launchCooldown - dt); }
function updateCpu(dt) { if (state.mode === 'local') { const ax = (keys.arrowright ? 1 : 0) - (keys.arrowleft ? 1 : 0); const az = (keys.arrowdown ? 1 : 0) - (keys.arrowup ? 1 : 0); cpu.vx = lerp(cpu.vx, ax * 6.2, dt * 10); cpu.vz = lerp(cpu.vz, az * 6.2, dt * 10); if (just.enter && cpu.y < .03) cpu.vy = 10; } else { const target = clamp(ballGroup.position.x + (ballGroup.position.z > 0 ? 0 : -1), -10.7, 10.7); cpu.vx = lerp(cpu.vx, (target - cpu.x) * 2.4, dt * 4); cpu.vz = lerp(cpu.vz, (5.0 - cpu.z) * 2.4, dt * 4); if (ballGroup.position.y > 3.3 && Math.abs(ballGroup.position.x - cpu.x) < 1.5 && cpu.y < .03) cpu.vy = 9.2; } }
function updateBall(dt) { if (state.screen !== 'live') return; state.roundTime += dt; state.grace = Math.max(0, state.grace - dt); state.touchCooldown = Math.max(0, state.touchCooldown - dt); ballState.netLock = Math.max(0, ballState.netLock - dt); ballState.vy -= 17.5 * dt; ballGroup.position.x += ballState.vx * dt; ballGroup.position.y += ballState.vy * dt; ballGroup.position.z += ballState.vz * dt; ballGroup.rotation.x += dt * 4.4; ballGroup.rotation.z += dt * 3.5; if (ballGroup.position.x < -13 || ballGroup.position.x > 13) { ballGroup.position.x = clamp(ballGroup.position.x, -13, 13); ballState.vx *= -.8; }
  if (ballGroup.position.z < -8.7 || ballGroup.position.z > 8.7) { ballGroup.position.z = clamp(ballGroup.position.z, -8.7, 8.7); ballState.vz *= -.82; }
  if (ballState.netLock <= 0 && Math.abs(ballGroup.position.z) < .15 && ballGroup.position.y < 3.45 && Math.abs(ballState.vz) > .5) { ballGroup.position.z = ballGroup.position.z < 0 ? -.18 : .18; ballState.vz *= -.72; ballState.netLock = .3; }
  // CPU has a generous readable return window, so solo play stays a rally instead of a coin flip.
  if (state.mode === 'cpu' && ballGroup.position.z > .7 && ballState.vz > 0 && state.cpuCooldown <= 0 && ballGroup.position.y < 6.1) { const d = Math.hypot(ballGroup.position.x - cpu.x, ballGroup.position.z - cpu.z); if (d < 7.1) { cpu.action = ballGroup.position.y > 3.4 ? 'set' : 'receive'; cpu.actionTimer = .4; ballGroup.position.set(clamp(ballGroup.position.x, -8, 8), Math.max(ballGroup.position.y, 1.55), 4.25); sendBall('cpu', ballGroup.position.y > 3.4 ? 'set' : 'receive'); setMessage('cpu return · read the drop'); } state.cpuCooldown = .7; }
  if (ballGroup.position.y < .26) { if (state.grace > 0) { ballState.bounces = 0; ballState.netLock = 0; ballGroup.position.set(clamp(player.x * .2, -2.5, 2.5), 3.25, -1.15); ballState.vx = (Math.random() - .5) * 1.1; ballState.vy = -1.6; ballState.vz = -3.45; state.cpuCooldown = .8; state.touchCooldown = 0; setMessage('serve incoming · move under it'); return; } if (ballState.bounces < 1) { ballState.bounces++; ballGroup.position.y = .33; ballState.vy = 6.2; ballState.vz *= .78; setMessage('bounce · one more touch'); burst(ballGroup.position, 0xffffff, 6); } else { finishPoint(ballGroup.position.z < 0 ? 'cpu' : 'you', ballGroup.position.z < 0 ? 'ball down on gold side' : 'pressure forces the error'); } } }
function poseAvatar(a, t) { const root = a.root; root.position.set(a.x, a.y, a.z); const p = a.parts; const speed = clamp(Math.hypot(a.vx, a.vz) / 7, 0, 1); const swing = Math.sin(t * (8 + speed * 8)) * (.18 + speed * .2); const airborne = a.y > .06; const action = a.action; const set = action === 'set' || action === 'launch'; const spike = action === 'spike'; const receive = action === 'receive'; const crouch = receive ? -.14 : 0;
  p.torso.position.set(0, 1.9 + crouch, 0); p.torso.rotation.set(0, 0, 0); p.pelvis.position.set(0, 1.28 + crouch, 0); p.head.position.set(0, 2.76 + (spike ? .12 : 0), 0); p.visor.position.set(0, 2.76 + (spike ? .12 : 0), .27); p.neck.position.set(0, 2.42 + crouch, 0);
  const shoulderL = v(-.38, 2.22 + crouch, 0), shoulderR = v(.38, 2.22 + crouch, 0), hipL = v(-.24, 1.3 + crouch, 0), hipR = v(.24, 1.3 + crouch, 0);
  const handL = v(-(set ? .68 : spike ? .84 : .66), set ? 3.02 : spike ? 2.55 : receive ? 1.92 : 1.62 + swing, set ? .04 : spike ? .3 : .08), handR = v(set ? .68 : spike ? .86 : .66, set ? 3.02 : spike ? 2.95 : receive ? 1.92 : 1.62 - swing, set ? .04 : spike ? .32 : .08);
  const elbowL = shoulderL.clone().lerp(handL, .52).add(v(0, set ? .13 : receive ? -.12 : -.04, -.08)), elbowR = shoulderR.clone().lerp(handR, .52).add(v(0, set ? .13 : receive ? -.12 : -.04, -.08));
  const footL = v(-.38, airborne ? .18 : .08, airborne ? .18 : -.06 + swing), footR = v(.38, airborne ? .18 : .08, airborne ? -.18 : .06 - swing); const kneeL = hipL.clone().lerp(footL, .52).add(v(0, .04, .08)), kneeR = hipR.clone().lerp(footR, .52).add(v(0, .04, .08));
  placeLimb(p.upperL, shoulderL, elbowL); placeLimb(p.lowerL, elbowL, handL); placeLimb(p.upperR, shoulderR, elbowR); placeLimb(p.lowerR, elbowR, handR); placeLimb(p.thighL, hipL, kneeL); placeLimb(p.shinL, kneeL, footL); placeLimb(p.thighR, hipR, kneeR); placeLimb(p.shinR, kneeR, footR); p.handL.position.copy(handL); p.handR.position.copy(handR); p.footL.position.copy(footL); p.footR.position.copy(footR);
  const yaw = a.facing ?? 0; root.rotation.y = lerpAngle(root.rotation.y, yaw, .14); root.rotation.z = THREE.MathUtils.lerp(root.rotation.z, clamp(a.vx * .025, -.18, .18), .12); a.ring.position.set(a.x, .035, a.z); a.ring.scale.setScalar(1 + (action === 'launch' ? .2 : 0) + Math.sin(t * 7) * .025); a.ring.material.opacity = a === player ? .8 : .32; a.shadow.position.set(a.x, .022, a.z); a.shadow.scale.set(1 + a.y * .08, 1 / (1 + a.y * .08), 1); syncRagdollPose(a); applyRagdollVisuals(a); }
function updateCamera(dt) {
  // The camera stays attached to the player, while mouse look changes its
  // orbit independently from the court-space movement controls.
  const cp = Math.cos(look.pitch), sp = Math.sin(look.pitch);
  const forwardX = Math.sin(look.yaw) * cp;
  const forwardY = sp;
  const forwardZ = Math.cos(look.yaw) * cp;
  const rightX = Math.cos(look.yaw), rightZ = -Math.sin(look.yaw);
  const focus = v(player.x + forwardX * 4.2 + rightX * .14, 2.02 + forwardY * 2.2 + clamp(ballGroup.position.y * .06, 0, .32), player.z + forwardZ * 4.2 + rightZ * .14);
  const desired = v(player.x + rightX * .65 - forwardX * 4.6, 2.38, player.z + rightZ * .65 - forwardZ * 4.6);
  camera.position.copy(desired);
  camera.lookAt(focus);
  const fov = 62 + clamp(ballGroup.position.y * .24, 0, 4) + (player.action === 'spike' ? 2.2 : 0);
  camera.fov = lerp(camera.fov, fov, dt * 4.5);
  camera.updateProjectionMatrix();
}
function update(dt, t) { updateBallTrail(); if (state.screen === 'live' || state.screen === 'practice') { updateAvatar(player, dt, true); if (state.screen === 'live') { updateCpu(dt); updateAvatar(cpu, dt); updateAvatar(cpuMate, dt); updateMate(dt); updateBall(dt); } } else if (state.screen === 'point') { state.pointTimer -= dt; updateMate(dt); if (state.pointTimer <= 0) { if (state.scoreYou >= 5 || state.scoreCpu >= 5) { state.screen = 'end'; ui.end.hidden = false; ui.endTitle.textContent = state.scoreYou >= 5 ? 'Gold side wins.' : 'Rally reset.'; ui.endCopy.textContent = state.scoreYou >= 5 ? `You closed the set ${state.scoreYou}–${state.scoreCpu}. The final touch landed with ${state.rally} rally beats.` : `CPU takes the set ${state.scoreCpu}–${state.scoreYou}. Launch another run and read the first serve.`; } else { state.set++; state.screen = 'live'; resetRound(); } } } else { updateMate(dt); }
  if (state.mode === 'cpu' && state.screen === 'live') { state.cpuCooldown = Math.max(0, state.cpuCooldown - dt); } for (const p of particles) { p.userData.life -= dt; p.position.addScaledVector(p.userData.v, dt); p.userData.v.y -= 8 * dt; p.material.opacity = clamp(p.userData.life, 0, 1); } for (let i = particles.length - 1; i >= 0; i--) if (particles[i].userData.life <= 0) { scene.remove(particles[i]); particles.splice(i, 1); }
  if (state.callout > 0) { state.callout -= dt; if (state.callout <= 0) frame.classList.remove('callout'); } physics.step(); for (const a of [player, mate, cpu, cpuMate]) { if (a.ragdoll?.active) { a.ragdoll.timer -= dt; if (a.ragdoll.timer <= 0) a.ragdoll.active = false; } } poseAvatar(player, t); poseAvatar(mate, t); poseAvatar(cpu, t); poseAvatar(cpuMate, t); ballRing.position.set(ballGroup.position.x, .045, ballGroup.position.z); ballRing.scale.setScalar(1 + Math.sin(t * 7) * .06); updateCamera(dt); updateHud(); Object.keys(just).forEach(k => delete just[k]); }
function loop(now) { const dt = Math.min(.034, (now - (loop.last || now)) / 1000 || .016); loop.last = now; update(dt, now / 1000); renderer.render(scene, camera); requestAnimationFrame(loop); }
function resize() { const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
window.addEventListener('resize', resize);
const keyboardKey = e => ({ KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', ShiftLeft: 'shift', ShiftRight: 'shift', Space: ' ', ArrowUp: 'arrowup', ArrowDown: 'arrowdown', ArrowLeft: 'arrowleft', ArrowRight: 'arrowright' }[e.code] || e.key.toLowerCase());
window.addEventListener('keydown', e => { const k = keyboardKey(e); keys[k] = true; if (!just[k]) just[k] = true; if ([' ', 'space', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault(); if (k === 'escape' && document.pointerLockElement === canvas) document.exitPointerLock?.(); if (k === 'p' && (state.screen === 'menu' || practice.active)) { setPracticeMode(!practice.active); return; } if (k === 'r') resetGame(); if (k === 'z') tryTouch('receive'); if (k === 'x') tryTouch('set'); if (k === 'c') tryTouch('spike'); if (k === 'v') launchMate(); });
window.addEventListener('keyup', e => { keys[keyboardKey(e)] = false; });
window.addEventListener('blur', () => { Object.keys(keys).forEach(k => delete keys[k]); Object.keys(just).forEach(k => delete just[k]); look.dragging = false; });
function updateMouseLook(dx, dy) { look.yaw = clamp(look.yaw + dx * .0024, -2.5, 2.5); look.pitch = clamp(look.pitch - dy * .0018, -.5, .4); }
const pointer = { x: 0, y: 0, valid: false };
canvas.addEventListener('pointerdown', e => { if (e.button !== 0) return; look.dragging = true; pointer.x = e.clientX; pointer.y = e.clientY; pointer.valid = true; try { canvas.setPointerCapture?.(e.pointerId); } catch {} try { const lockRequest = canvas.requestPointerLock?.(); lockRequest?.catch?.(() => {}); } catch {} });
canvas.addEventListener('pointermove', e => { if (document.pointerLockElement !== canvas && !look.dragging) return; const dx = e.movementX || (pointer.valid ? e.clientX - pointer.x : 0); const dy = e.movementY || (pointer.valid ? e.clientY - pointer.y : 0); pointer.x = e.clientX; pointer.y = e.clientY; pointer.valid = true; updateMouseLook(dx, dy); });
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement !== canvas) look.dragging = false; });
window.addEventListener('pointerup', e => { if (e.button === 0) { look.dragging = false; try { canvas.releasePointerCapture?.(e.pointerId); } catch {} } });
document.querySelectorAll('.mode').forEach(b => b.addEventListener('click', () => { state.mode = b.dataset.mode; document.querySelectorAll('.mode').forEach(x => x.classList.toggle('active', x === b)); }));
document.getElementById('start-btn').addEventListener('click', resetGame); document.getElementById('again-btn').addEventListener('click', resetGame);
document.getElementById('practice-btn')?.addEventListener('click', () => setPracticeMode(true));
document.getElementById('practice-exit')?.addEventListener('click', () => setPracticeMode(false));
document.querySelectorAll('[data-practice-adjust]').forEach(button => button.addEventListener('click', () => adjustPractice(button.dataset.practiceAdjust, Number(button.dataset.delta))));
resetRound(); poseAvatar(player, 0); poseAvatar(mate, 0); poseAvatar(cpu, 0); poseAvatar(cpuMate, 0); updateHud(); resize(); loop(performance.now());
