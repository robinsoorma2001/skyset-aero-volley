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
const damp = (current, target, lambda, dt) => lerp(current, target, 1 - Math.exp(-lambda * dt));
const dampAngle = (current, target, lambda, dt) => lerpAngle(current, target, 1 - Math.exp(-lambda * dt));
const wrapAngle = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const keys = Object.create(null), just = Object.create(null);
const look = { yaw: 0, pitch: 0.06, sensitivity: .0024, dragging: false, locked: false, skipNextLockMove: false, lastX: 0, lastY: 0 };
const practice = { active: false, speed: 8, accel: 64, brake: 92 };
function getLookBasis(yaw = look.yaw, pitch = 0) {
  const sy = Math.sin(yaw), cy = Math.cos(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  return {
    flatForward: { x: sy, z: cy },
    // Three.js camera screen-right is forward × up. At yaw 0 that is -X.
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
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = .98; const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), .04).texture; scene.environmentIntensity = .9;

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
function placeLimbBetween(mesh, a, b, gap = .045) { const d = b.clone().sub(a); const len = d.length(); if (len < gap * 2 + .02) return; const dir = d.multiplyScalar(1 / len); const aa = a.clone().addScaledVector(dir, gap); const bb = b.clone().addScaledVector(dir, -gap); placeLimb(mesh, aa, bb); }
function torus(radius, tube, material, parent = scene) { const m = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 12, 48), material); parent.add(m); return m; }

const practiceGroup = new THREE.Group(); practiceGroup.visible = false; scene.add(practiceGroup);
const practiceGrid = new THREE.GridHelper(24, 24, 0x9cffff, 0x155a9c); practiceGrid.scale.z = .32; practiceGrid.position.set(0, .015, -4.5); practiceGroup.add(practiceGrid);
const practicePad = torus(.9, .035, new THREE.MeshBasicMaterial({ color: 0xffe52c, transparent: true, opacity: .9 }), practiceGroup); practicePad.rotation.x = -Math.PI / 2; practicePad.position.y = .05;
const practiceHeading = new THREE.Group(); practiceGroup.add(practiceHeading);
box([.07, .035, 3.6], [0, .06, 1.8], new THREE.MeshBasicMaterial({ color: 0x9cffff, transparent: true, opacity: .8 }), practiceHeading);
box([.34, .04, .62], [0, .06, 3.55], new THREE.MeshBasicMaterial({ color: 0xffe52c, transparent: true, opacity: .95 }), practiceHeading);

const physics = new RAPIER.World({ x: 0, y: -20, z: 0 }); const physicsFloor = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -.18, 0)); physics.createCollider(RAPIER.ColliderDesc.cuboid(18, .18, 16).setCollisionGroups(0x00020001), physicsFloor); const arenaShell = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed()); for (const [x, y, z, hx, hy, hz] of [[-17.3, 5.8, 0, .16, 6, 14.5], [17.3, 5.8, 0, .16, 6, 14.5], [0, 5.8, -14.3, 17.3, 6, .16], [0, 5.8, 14.3, 17.3, 6, .16], [0, 1.65, 0, 13.25, 1.65, .08]]) physics.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setCollisionGroups(0x00020001), arenaShell);
const ragdollKeys = ['torso','pelvis','head','upperL','lowerL','upperR','lowerR','thighL','shinL','thighR','shinR'];
function makeRagdollRig(a) { const bodies = {}; const makeBody = (key, x, y, z, shape) => { const body = physics.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setLinearDamping(.35).setAngularDamping(.55)); physics.createCollider(shape.setDensity(.7).setFriction(.3).setRestitution(.08).setCollisionGroups(0x00010002), body); bodies[key] = body; return body; }; const bx = a.x, by = a.y, bz = a.z; makeBody('torso', bx, by + 1.9, bz, RAPIER.ColliderDesc.capsule(.38, .23)); makeBody('pelvis', bx, by + 1.28, bz, RAPIER.ColliderDesc.ball(.27)); makeBody('head', bx, by + 2.76, bz, RAPIER.ColliderDesc.ball(.28)); for (const [key, dx, dy, dz] of [['upperL', -.55, 2.0, 0], ['lowerL', -.83, 1.55, 0], ['upperR', .55, 2.0, 0], ['lowerR', .83, 1.55, 0], ['thighL', -.35, .92, 0], ['shinL', -.43, .42, 0], ['thighR', .35, .92, 0], ['shinR', .43, .42, 0]]) makeBody(key, bx + dx, by + dy, bz + dz, RAPIER.ColliderDesc.ball(.15)); const joint = () => null; /* Visual noodles bridge independent dynamic proxies during loose states. */ joint('torso', 'pelvis', { x: 0, y: -.42, z: 0 }, { x: 0, y: .22, z: 0 }); joint('torso', 'head', { x: 0, y: .46, z: 0 }, { x: 0, y: -.22, z: 0 }); joint('torso', 'upperL', { x: -.2, y: .28, z: 0 }, { x: 0, y: .22, z: 0 }); joint('torso', 'upperR', { x: .2, y: .28, z: 0 }, { x: 0, y: .22, z: 0 }); joint('upperL', 'lowerL', { x: 0, y: -.2, z: 0 }, { x: 0, y: .2, z: 0 }); joint('upperR', 'lowerR', { x: 0, y: -.2, z: 0 }, { x: 0, y: .2, z: 0 }); joint('pelvis', 'thighL', { x: -.18, y: -.12, z: 0 }, { x: 0, y: .2, z: 0 }); joint('pelvis', 'thighR', { x: .18, y: -.12, z: 0 }, { x: 0, y: .2, z: 0 }); joint('thighL', 'shinL', { x: 0, y: -.22, z: 0 }, { x: 0, y: .22, z: 0 }); joint('thighR', 'shinR', { x: 0, y: -.22, z: 0 }, { x: 0, y: .22, z: 0 }); return { bodies, active: false, timer: 0 }; }
function bodyWorld(a, local) { return v(local.x, local.y, local.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), a.root.rotation.y).add(v(a.x, a.y, a.z)); }
function syncRagdollPose(a) { if (!a.ragdoll || a.ragdoll.active) return; const p = a.parts, b = a.ragdoll.bodies; for (const key of ragdollKeys) { const target = bodyWorld(a, p[key].position); b[key].setTranslation({ x: target.x, y: target.y, z: target.z }, true); b[key].setLinvel({ x: a.vx, y: a.vy, z: a.vz }, true); b[key].setAngvel({ x: 0, y: 0, z: 0 }, true); } }
function ragdollImpulse(a, impulse, duration = .72) {
  if (!a.ragdoll) return;
  const r = a.ragdoll; r.active = true; r.timer = duration; r.duration = duration; r.phase = 0; r.seed = Math.random() * Math.PI * 2; r.origin = v(a.x, a.y, a.z);
  r.impulse = v(clamp(impulse.x || 0, -2.4, 2.4), clamp(impulse.y || 0, -1.8, 1.8), clamp(impulse.z || 0, -2.4, 2.4));
  a.action = 'ragdoll'; a.actionTimer = duration;
  for (const body of Object.values(r.bodies)) { body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true); body.setLinvel({ x: 0, y: 0, z: 0 }, true); body.setAngvel({ x: 0, y: 0, z: 0 }, true); }
}

function applyRagdollVisuals(a) {
  const r = a.ragdoll; if (!r?.active) return;
  const root = a.root, p = a.parts; r.phase = clamp(1 - r.timer / Math.max(.01, r.duration || .72), 0, 1);
  const phase = r.phase, wave = phase * Math.PI * 2 + r.seed, arc = Math.sin(Math.PI * phase) * clamp(Math.abs(r.impulse.y) * .42 + .65, .7, 2.45);
  a.x = r.origin.x + r.impulse.x * phase * .34; a.z = r.origin.z + r.impulse.z * phase * .34; a.y = r.origin.y + arc;
  const torso = v(0, 1.9, 0), torsoTilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(wave * .7) * .42, Math.sin(wave * .31) * .3, Math.cos(wave) * .82));
  p.torso.position.copy(torso); p.torso.quaternion.copy(torsoTilt); p.torsoShell.position.copy(torso); p.torsoShell.quaternion.copy(torsoTilt);
  const head = torso.clone().add(v(Math.sin(wave * .8) * .2, .86 + Math.cos(wave) * .08, Math.cos(wave * .7) * .14)); p.head.position.copy(head); p.headShell.position.copy(head);
  const shoulderL = torso.clone().add(v(-.4, .3, 0)), shoulderR = torso.clone().add(v(.4, .3, 0)), hipL = torso.clone().add(v(-.28, -.62, 0)), hipR = torso.clone().add(v(.28, -.62, 0));
  const elbowL = shoulderL.clone().add(v(-.24 + Math.sin(wave) * .12, -.2 + Math.cos(wave * .7) * .18, .16)), elbowR = shoulderR.clone().add(v(.24 - Math.sin(wave * .8) * .1, -.16 - Math.cos(wave) * .18, -.16));
  const handL = elbowL.clone().add(v(-.26 + Math.cos(wave * .8) * .12, -.42 + Math.sin(wave) * .2, .2)), handR = elbowR.clone().add(v(.26 - Math.cos(wave * .6) * .12, -.4 - Math.sin(wave * .2) * .18, -.2));
  const kneeL = hipL.clone().add(v(-.2 + Math.sin(wave * .9) * .13, -.42, .18)), kneeR = hipR.clone().add(v(.2 - Math.sin(wave * .7) * .13, -.4, -.18));
  const footL = kneeL.clone().add(v(-.18 + Math.cos(wave) * .14, -.5 + Math.sin(wave) * .12, .14)), footR = kneeR.clone().add(v(.18 - Math.cos(wave * .8) * .14, -.5 - Math.sin(wave) * .12, -.14));
  updateNoodleLimb(p.armL, shoulderL, elbowL, handL, .085, .06); updateNoodleLimb(p.armR, shoulderR, elbowR, handR, .085, .06); updateNoodleLimb(p.legL, hipL, kneeL, footL, .11, .07); updateNoodleLimb(p.legR, hipR, kneeR, footR, .11, .07);
  p.pelvis.position.copy(torso).add(v(0, -.58, 0)); p.upperL.position.copy(elbowL); p.lowerL.position.copy(handL); p.upperR.position.copy(elbowR); p.lowerR.position.copy(handR); p.thighL.position.copy(kneeL); p.shinL.position.copy(footL); p.thighR.position.copy(kneeR); p.shinR.position.copy(footR); p.handL.position.copy(handL); p.handR.position.copy(handR); p.footL.position.copy(footL); p.footR.position.copy(footR); p.neck.position.copy(torso).lerp(head, .68);
  root.rotation.z = damp(root.rotation.z, Math.cos(wave) * .25, 8, .016); p.ragdollLast = { torso, head, handL, handR, footL, footR };
}


// Frutiger Aero training hall, with an open sky and saturated glass architecture.
const floor = new THREE.Mesh(new THREE.PlaneGeometry(36, 30), floorMat); floor.rotation.x = -Math.PI / 2; floor.position.y = -.03; floor.receiveShadow = true; scene.add(floor);
box([36, .08, .09], [0, .03, -14.5], whiteMat); box([36, .08, .09], [0, .03, 14.5], whiteMat); box([.09, .08, 29], [-17.5, .03, 0], whiteMat); box([.09, .08, 29], [17.5, .03, 0], whiteMat);
box([20, .045, .075], [0, .04, -7.2], whiteMat); box([20, .045, .075], [0, .04, 7.2], whiteMat); box([.075, .045, 14.4], [-10, .04, 0], whiteMat); box([.075, .045, 14.4], [10, .04, 0], whiteMat); box([20, .045, .05], [0, .04, 0], new THREE.MeshBasicMaterial({ color: 0x99ffff, transparent: true, opacity: .52 }));
// Blue glass walls and roof framing.
box([36, 12, .08], [0, 6, 14.5], glassMat); box([36, 12, .08], [0, 6, -14.5], glassMat); box([.08, 12, 29], [-17.5, 6, 0], glassMat); box([.08, 12, 29], [17.5, 6, 0], glassMat);
for (const x of [-16, -12, -8, -4, 0, 4, 8, 12, 16]) { box([.12, 12, .14], [x, 6, 14.35], frameMat); box([.12, 12, .14], [x, 6, -14.35], frameMat); }
for (const z of [-12, -8, -4, 0, 4, 8, 12]) { box([.14, 12, .12], [-17.35, 6, z], frameMat); box([.14, 12, .12], [17.35, 6, z], frameMat); }
box([36, .12, .12], [0, 11.7, 14.35], frameMat); box([36, .12, .12], [0, 11.7, -14.35], frameMat);
for (const x of [-10, -5, 0, 5, 10]) { box([.12, .08, 18], [x, 11.4, 0], frameMat); const strip = box([1.4, .07, 5.2], [x + 1.6, 11.28, 0], new THREE.MeshBasicMaterial({ color: 0xeaffff })); strip.rotation.z = Math.PI / 2; }
// Outside horizon, visible through the far glass.
const sky = new THREE.Mesh(new THREE.PlaneGeometry(34, 10), new THREE.MeshBasicMaterial({ color: 0x5be8ff })); sky.position.set(0, 5.7, 14.4); scene.add(sky);
const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .68 });
for (const [x, y, s] of [[-12, 6.3, 1.3], [-5, 4.8, .8], [4, 6.2, 1.4], [12, 5.2, .9]]) { const c = new THREE.Group(); c.position.set(x, y, 14.33); for (let i = 0; i < 4; i++) { const q = new THREE.Mesh(new THREE.SphereGeometry(s * (.6 + i * .12), 12, 8), cloudMat); q.position.set((i - 1.5) * s * .7, Math.sin(i) * .13, 0); c.add(q); } scene.add(c); }
const hill = new THREE.Mesh(new THREE.SphereGeometry(12, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x43b74a })); hill.scale.set(1, .14, .25); hill.position.set(0, 1.72, 14.28); scene.add(hill);
const scoreCanvas = document.createElement('canvas'); scoreCanvas.width = 640; scoreCanvas.height = 170; const scoreCtx = scoreCanvas.getContext('2d'); scoreCtx.fillStyle = '#052367'; scoreCtx.fillRect(0, 0, 640, 170); scoreCtx.strokeStyle = '#7cf7ff'; scoreCtx.lineWidth = 8; scoreCtx.strokeRect(6, 6, 628, 158); scoreCtx.fillStyle = '#bbffff'; scoreCtx.font = '900 82px ui-monospace, monospace'; scoreCtx.textAlign = 'center'; scoreCtx.fillText('00  00', 320, 112); const scoreTexture = new THREE.CanvasTexture(scoreCanvas); const scorePanel = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 1.28), new THREE.MeshBasicMaterial({ map: scoreTexture, transparent: true, side: THREE.DoubleSide })); scorePanel.position.set(0, 8.2, 14.32); scene.add(scorePanel);
// Hanging plants and vines sell the open-air reference without blocking play.
const vineMat = mat(0x1dbe66, { roughness: .32, clearcoat: .35 });
for (const [x, z, len] of [[-13, 13.5, 2.5], [-6, 13.8, 1.7], [0, 13.95, 3.15], [8, 13.7, 2.2], [14, 13.3, 1.3]]) { const g = new THREE.Group(); g.position.set(x, 11.2, z); const stem = new THREE.Mesh(new THREE.CylinderGeometry(.035, .05, len, 8), vineMat); stem.position.y = -len / 2; g.add(stem); for (let i = 0; i < 4; i++) { const leaf = new THREE.Mesh(new THREE.SphereGeometry(.13, 8, 6), vineMat); leaf.scale.set(.65, .22, 1); leaf.position.set(Math.sin(i * 2.1) * .22, -len * (.2 + i * .18), Math.cos(i) * .08); g.add(leaf); } scene.add(g); }
// Net, top tape, posts, and an open target ring on each side.
box([.12, 3.4, .12], [-13.25, 1.7, 0], whiteMat); box([.12, 3.4, .12], [13.25, 1.7, 0], whiteMat); box([26.5, .11, .12], [0, 3.42, 0], whiteMat); box([26.5, .07, .08], [0, .25, 0], cyanMat);
for (let x = -13; x <= 13; x += 1) line(v(x, .3, 0), v(x, 3.35, 0), new THREE.LineBasicMaterial({ color: 0xd9ffff, transparent: true, opacity: .43 }));
for (const y of [1, 2, 3]) line(v(-13.25, y, 0), v(13.25, y, 0), new THREE.LineBasicMaterial({ color: 0xd9ffff, transparent: true, opacity: .43 }));

const particles = [];
function burst(pos, color, count = 12) { for (let i = 0; i < count; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(.045 + Math.random() * .06, 7, 6), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 })); m.position.copy(pos); m.userData.life = .55 + Math.random() * .45; m.userData.v = v((Math.random() - .5) * 5, Math.random() * 4 + 1, (Math.random() - .5) * 4); scene.add(m); particles.push(m); } }

function createAeroShellMaterial() { return new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .035, metalness: 0, clearcoat: 1, clearcoatRoughness: .025, transparent: true, opacity: .2, depthWrite: false, envMapIntensity: 1.8, side: THREE.DoubleSide }); }
function createPearGeometry() { const profile = [new THREE.Vector2(0, -.4), new THREE.Vector2(.12, -.4), new THREE.Vector2(.21, -.32), new THREE.Vector2(.235, -.18), new THREE.Vector2(.22, .04), new THREE.Vector2(.18, .22), new THREE.Vector2(.13, .34), new THREE.Vector2(0, .4)]; const geometry = new THREE.LatheGeometry(profile, 20); geometry.computeVertexNormals(); return geometry; }
function createNoodleLimb(coreMaterial, shellMaterial, radius = .1) {
  const rings = 13, segments = 10, count = (rings + 1) * (segments + 1) * 3;
  const makeMesh = material => { const geometry = new THREE.BufferGeometry(); const positions = new Float32Array(count); const indices = []; for (let i = 0; i < rings; i++) for (let j = 0; j <= segments; j++) { const a = i * (segments + 1) + j, b = (i + 1) * (segments + 1) + j, c = (i + 1) * (segments + 1) + ((j + 1) % (segments + 1)), d = i * (segments + 1) + ((j + 1) % (segments + 1)); indices.push(a, b, d, b, c, d); } geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3)); geometry.setIndex(indices); geometry.computeVertexNormals(); const mesh = new THREE.Mesh(geometry, material); mesh.userData.positions = positions; mesh.userData.rings = rings; mesh.userData.segments = segments; return mesh; };
  return { core: makeMesh(coreMaterial), shell: makeMesh(shellMaterial), radius };
}
function updateNoodleLimb(limb, p0, p1, p2, r0, r1) {
  const updateMesh = (mesh, multiplier = 1) => { const { positions, rings, segments } = mesh.userData; const tangent = v(), normal = v(), binormal = v(), reference = v(0, 1, 0), point = v(); for (let i = 0; i <= rings; i++) { const u = i / rings, t = u < .12 ? 0.06 * (u / .12) : u > .88 ? .94 + .06 * ((u - .88) / .12) : .06 + ((u - .12) / .76) * .88, omt = 1 - t; point.set(omt * omt * p0.x + 2 * omt * t * p1.x + t * t * p2.x, omt * omt * p0.y + 2 * omt * t * p1.y + t * t * p2.y, omt * omt * p0.z + 2 * omt * t * p1.z + t * t * p2.z); tangent.set(2 * omt * (p1.x - p0.x) + 2 * t * (p2.x - p1.x), 2 * omt * (p1.y - p0.y) + 2 * t * (p2.y - p1.y), 2 * omt * (p1.z - p0.z) + 2 * t * (p2.z - p1.z)).normalize(); if (Math.abs(tangent.y) > .9) reference.set(1, 0, 0); else reference.set(0, 1, 0); normal.crossVectors(tangent, reference).normalize(); binormal.crossVectors(tangent, normal).normalize(); const cap = u < .12 ? Math.sin(Math.PI * u / .24) : u > .88 ? Math.sin(Math.PI * (1 - u) / .24) : 1; const radius = THREE.MathUtils.lerp(r0, r1, t) * cap * multiplier; for (let j = 0; j <= segments; j++) { const phi = j / segments * Math.PI * 2, c = Math.cos(phi), s = Math.sin(phi), index = (i * (segments + 1) + j) * 3; positions[index] = point.x + (normal.x * c + binormal.x * s) * radius; positions[index + 1] = point.y + (normal.y * c + binormal.y * s) * radius; positions[index + 2] = point.z + (normal.z * c + binormal.z * s) * radius; } } mesh.geometry.attributes.position.needsUpdate = true; mesh.geometry.computeVertexNormals(); };
  updateMesh(limb.core); updateMesh(limb.shell, 1.22);
}

function createAvatar(color, accent, name) {
  // AEROSET silhouette: one pear torso, one floating head, and four continuous noodle limbs.
  const body = mat(color, { roughness: .085, metalness: .03, clearcoat: 1, emissive: color, emissiveIntensity: .035 });
  const shell = createAeroShellMaterial();
  const accentMat = mat(accent, { roughness: .1, metalness: .08, clearcoat: 1, emissive: accent, emissiveIntensity: .025 });
  const root = new THREE.Group();
  const torso = new THREE.Mesh(createPearGeometry(), body); torso.scale.set(1.04, 1.12, .88); root.add(torso);
  const torsoShell = new THREE.Mesh(createPearGeometry(), shell); torsoShell.scale.set(1.1, 1.18, .98); root.add(torsoShell);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.31, 20, 14), body); root.add(head);
  const headShell = new THREE.Mesh(new THREE.SphereGeometry(.323, 20, 14), shell); root.add(headShell);
  const armL = createNoodleLimb(body, shell, .09), armR = createNoodleLimb(body, shell, .09);
  const legL = createNoodleLimb(body, shell, .108), legR = createNoodleLimb(body, shell, .108);
  for (const limb of [armL, armR, legL, legR]) { root.add(limb.core, limb.shell); limb.core.castShadow = limb.shell.castShadow = true; }
  // Hidden proxy meshes keep the existing Rapier rig in a stable local pose.
  const proxy = key => { const m = new THREE.Object3D(); m.name = `proxy-${key}`; m.visible = false; root.add(m); return m; };
  const parts = { torso, torsoShell, head, headShell, armL, armR, legL, legR, pelvis: proxy('pelvis'), neck: proxy('neck'), visor: proxy('visor'), upperL: proxy('upperL'), lowerL: proxy('lowerL'), upperR: proxy('upperR'), lowerR: proxy('lowerR'), thighL: proxy('thighL'), shinL: proxy('shinL'), thighR: proxy('thighR'), shinR: proxy('shinR'), handL: proxy('handL'), handR: proxy('handR'), footL: proxy('footL'), footR: proxy('footR') };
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
  ui.practiceReadout.textContent = `X ${player.x.toFixed(2)} · Z ${player.z.toFixed(2)} · SPD ${velocity.toFixed(2)} · HEADING ${THREE.MathUtils.radToDeg(-look.yaw).toFixed(0)}°`;
  practicePad.position.set(player.x, .05, player.z);
  practiceHeading.position.set(player.x, .06, player.z);
  practiceHeading.rotation.y = look.yaw;
}
function updateHud() { ui.player.textContent = state.scoreYou; ui.enemy.textContent = state.scoreCpu; ui.rally.textContent = practice.active ? 'practice / free move' : `rally ${state.rally} · set ${state.set}`; ui.message.textContent = state.message; ui.energy.style.width = `${player.energy}%`; ui.energyLabel.textContent = `${Math.round(player.energy)}%`; updatePracticeHud(); }
function resetPracticeState() { state.screen = 'practice'; state.scoreYou = 0; state.scoreCpu = 0; state.rally = 0; look.yaw = 0; look.pitch = .06; look.dragging = false; if (document.pointerLockElement === canvas) document.exitPointerLock?.(); player.x = 0; player.z = -5.4; player.y = 0; player.vx = player.vz = player.vy = 0; player.facing = 0; player.energy = 100; setMessage('practice / free movement'); }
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
window.__aeroDebug = () => ({ screen: state.screen, player: { x: player.x, y: player.y, z: player.z, vx: player.vx, vz: player.vz, facing: player.facing, ragdoll: !!player.ragdoll?.active, ragdollTimer: player.ragdoll?.timer ?? 0, torsoY: player.ragdoll?.bodies.torso.translation().y ?? null }, look: { yaw: look.yaw, pitch: look.pitch }, camera: { x: camera.position.x, y: camera.position.y, z: camera.position.z }, basis: getLookBasis(look.yaw, look.pitch), keys: Object.keys(keys), just: Object.keys(just), practice: { ...practice } });
function resetRound() { state.roundTime = 0; state.grace = 4.0; state.cpuCooldown = .8; state.touchCooldown = .4; state.lastTouch = 'cpu'; ballState.bounces = 0; ballState.netLock = 0; ballGroup.position.set(clamp(player.x * .2, -2.5, 2.5), 3.25, -1.15); ballState.vx = (Math.random() - .5) * 1.1; ballState.vy = -1.6; ballState.vz = -3.45; setMessage('serve incoming · move under it'); showCallout('READY', 'serve incoming', '#ffffff'); }
function resetGame() { if (practice.active) { resetPracticeState(); updateHud(); return; } state.scoreYou = 0; state.scoreCpu = 0; state.set = 1; state.rally = 0; state.screen = 'live'; state.pointTimer = 0; look.yaw = 0; look.pitch = .06; look.dragging = false; if (document.pointerLockElement === canvas) document.exitPointerLock?.(); player.x = -2.1; player.z = -5.4; player.y = 0; player.vx = player.vz = player.vy = 0; player.facing = 0; mate.x = 2.3; mate.z = -5.8; mate.y = 0; mate.launchT = 0; mate.launchHit = false; mate.launchCooldown = 0; cpu.x = 1.6; cpu.z = 5.3; cpu.y = 0; cpuMate.x = -2.5; cpuMate.z = 5.8; for (const a of [player, mate, cpu, cpuMate]) { if (a.ragdoll) { a.ragdoll.active = false; a.ragdoll.timer = 0; } } resetRound(); ui.start.hidden = true; ui.end.hidden = true; updateHud(); }
function finishPoint(winner, reason) { if (state.screen !== 'live') return; if (winner === 'you') { state.scoreYou++; showCallout('POINT', 'gold side keeps the rally', '#fff36e'); setMessage(reason || 'clean finish'); } else { state.scoreCpu++; showCallout('POINT', 'rose side takes the floor', '#ff93cb'); setMessage(reason || 'ball down'); } state.screen = 'point'; state.pointTimer = 1.35; burst(ballGroup.position, winner === 'you' ? 0xffe238 : 0xff64b5, 22); updateHud(); }
function sendBall(from, type = 'receive') { const towardCpu = from === 'you' || from === 'mate'; const targetX = towardCpu ? clamp((player.x * .2) + (Math.random() - .5) * 4, -7, 7) : clamp(player.x + (Math.random() - .5) * 2, -7, 7); const dx = targetX - ballGroup.position.x; const dz = (towardCpu ? 6.7 : -6.7); ballState.vx = dx * .55; ballState.vz = dz; ballState.vy = type === 'spike' ? 7.7 : type === 'set' ? 10.4 : 8.1; ballState.bounces = 0; ballState.netLock = .25; state.lastTouch = from; state.rally++; state.cpuCooldown = .45; state.touchCooldown = .24; setMessage(type === 'spike' ? 'spike line · drive it down' : type === 'set' ? 'high set · chase the finish' : 'perfect receive · keep it alive'); showCallout(type === 'spike' ? 'SPIKE' : type === 'set' ? 'SET' : 'RECEIVE', type === 'spike' ? 'jump through the hit' : type === 'set' ? 'set it high' : 'every touch is a skill', type === 'spike' ? '#ff98c8' : type === 'set' ? '#fff36e' : '#bfffff'); burst(ballGroup.position, type === 'spike' ? 0xffef52 : 0x9cffff, type === 'spike' ? 18 : 9); }
function tryTouch(type) { if (state.screen !== 'live' || state.touchCooldown > 0) return; player.action = type; player.actionTimer = .45; const hand = v(player.x, player.y + (type === 'spike' ? 2.6 : 2.2), player.z + .2); const dist = ballGroup.position.distanceTo(hand); const canSpike = type === 'spike' && player.y < .85 && ballGroup.position.y < 2.8; if (dist > (type === 'spike' ? 2.55 : 3.15)) { setMessage(type === 'spike' ? 'jump closer to spike' : 'move under the ball'); return; } if (canSpike) { setMessage('jump to spike · get under the ball'); return; } const lift = type === 'spike' ? 1.0 : 0; ballGroup.position.x += clamp((player.x - ballGroup.position.x) * .28, -0.35, .35); ballGroup.position.z = player.z + .55; ballGroup.position.y = Math.max(ballGroup.position.y, player.y + (type === 'spike' ? 2.25 : 1.75)); if (type === 'spike') ragdollImpulse(player, { x: player.vx * .15, y: 1.4, z: 2.2 }, .42); sendBall('you', type); }
function launchMate() { if (state.screen !== 'live' || mate.launchCooldown > 0 || mate.launchT > 0) return; mate.launchT = .001; mate.launchFrom.set(mate.x, mate.y, mate.z); mate.launchTarget.set(clamp(ballGroup.position.x, -8, 8), 0, -1.0); mate.launchHit = false; mate.launchCooldown = 2.6; mate.action = 'launch'; mate.actionTimer = 1.1; ragdollImpulse(mate, { x: mate.vx * .12, y: 7.5, z: -1.2 }, .8); showCallout('TWIN BOOST', 'launch your teammate sky-high', '#ffffff'); setMessage('teammate launch · aim for the spike'); }
function updateMate(dt) { if (mate.launchT > 0) { mate.launchT += dt / 1.15; const p = clamp(mate.launchT, 0, 1); mate.x = lerp(mate.launchFrom.x, mate.launchTarget.x, p); mate.z = lerp(mate.launchFrom.z, mate.launchTarget.z, p); mate.y = Math.sin(p * Math.PI) * 5.1; mate.vx = (mate.x - mate.launchFrom.x) / 1.15; mate.vz = (mate.z - mate.launchFrom.z) / 1.15; if (!mate.launchHit && p > .48) { mate.launchHit = true; ballGroup.position.set(mate.x, Math.max(ballGroup.position.y, mate.y + .25), mate.z + .18); sendBall('mate', 'spike'); } if (p >= 1) { mate.launchT = 0; mate.y = 0; mate.vx = mate.vz = 0; mate.action = 'idle'; } } else { mate.x = lerp(mate.x, player.x + 2.35, dt * 3.5); mate.z = lerp(mate.z, -5.55, dt * 3.5); mate.y = 0; mate.vx = (player.x + 2.35 - mate.x) * 3.5; mate.vz = (-5.55 - mate.z) * 3.5; mate.launchCooldown = Math.max(0, mate.launchCooldown - dt); } }
function updateAvatar(a, dt, input = false) {
  if (a.ragdoll?.active) { a.energy = clamp(a.energy + dt * 18, 0, 100); a.actionTimer = Math.max(0, a.actionTimer - dt); return; }
  let wishX = 0, wishZ = 0, inputLength = 0;
  const prevVx = a.vx, prevVz = a.vz;
  if (input) {
    const ax = (keys.d ? 1 : 0) - (keys.a ? 1 : 0);
    const az = (keys.w ? 1 : 0) - (keys.s ? 1 : 0);
    inputLength = Math.hypot(ax, az);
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
      burst(v(a.x, .7 + a.y, a.z), 0xffffff, 8);
    }
    if (a.dashTimer <= 0) {
      const targetVx = wishX * practice.speed;
      const targetVz = wishZ * practice.speed;
      const currentSpeed = Math.hypot(a.vx, a.vz);
      const alignment = currentSpeed > .05 ? (a.vx * wishX + a.vz * wishZ) / currentSpeed : 1;
      let response = inputLength > 0 ? practice.accel : practice.brake;
      if (inputLength > 0 && alignment < 0) response = practice.brake + practice.accel * .65;
      else if (inputLength > 0 && alignment < .7) response = lerp(practice.accel, practice.brake, (.7 - alignment) / .7);
      if (a.y > .02) response *= .78;
      const dvx = targetVx - a.vx, dvz = targetVz - a.vz, distance = Math.hypot(dvx, dvz), maxStep = response * dt;
      if (distance <= maxStep) { a.vx = targetVx; a.vz = targetVz; }
      else { const s = maxStep / distance; a.vx += dvx * s; a.vz += dvz * s; }
    }
    if ((just[' '] || just.space) && a.y <= .02) { a.vy = 12.2; a.action = 'jump'; a.actionTimer = .45; burst(v(a.x, .15, a.z), 0x9cffff, 7); }
  } else {
    const response = a === player ? practice.brake : 12;
    const speed = Math.hypot(a.vx, a.vz), maxStep = response * dt;
    if (speed <= maxStep) { a.vx = 0; a.vz = 0; } else { const s = (speed - maxStep) / speed; a.vx *= s; a.vz *= s; }
  }
  if (a !== mate || a.launchT <= 0) { a.x += .5 * (prevVx + a.vx) * dt; a.z += .5 * (prevVz + a.vz) * dt; }
  const gravity = a.vy > 0 ? 26 : 32;
  const prevVy = a.vy; a.vy -= gravity * dt; a.y += .5 * (prevVy + a.vy) * dt; if (a.y < 0) { a.y = 0; a.vy = 0; }
  const bounds = a === cpu || a === cpuMate ? [0.75, 8.25] : [-8.25, -.75];
  const previousX = a.x, previousZ = a.z;
  a.x = clamp(a.x, -12.1, 12.1); a.z = clamp(a.z, bounds[0], bounds[1]);
  if (a.x !== previousX) a.vx = 0;
  if (a.z !== previousZ) a.vz = 0;
  if (input) a.facing = look.yaw;
  else if (Math.hypot(a.vx, a.vz) > .15) a.facing = Math.atan2(a.vx, a.vz);
  a.energy = clamp(a.energy + dt * 18, 0, 100); a.actionTimer = Math.max(0, a.actionTimer - dt); if (a.actionTimer === 0 && a.action !== 'idle' && a.action !== 'launch') a.action = 'idle'; a.launchCooldown = Math.max(0, a.launchCooldown - dt);
}
function updateCpu(dt) { if (state.mode === 'local') { const ax = (keys.arrowright ? 1 : 0) - (keys.arrowleft ? 1 : 0); const az = (keys.arrowdown ? 1 : 0) - (keys.arrowup ? 1 : 0); cpu.vx = lerp(cpu.vx, ax * 6.2, dt * 10); cpu.vz = lerp(cpu.vz, az * 6.2, dt * 10); if (just.enter && cpu.y < .03) cpu.vy = 10; } else { const target = clamp(ballGroup.position.x + (ballGroup.position.z > 0 ? 0 : -1), -10.7, 10.7); cpu.vx = lerp(cpu.vx, (target - cpu.x) * 2.4, dt * 4); cpu.vz = lerp(cpu.vz, (5.0 - cpu.z) * 2.4, dt * 4); if (ballGroup.position.y > 3.3 && Math.abs(ballGroup.position.x - cpu.x) < 1.5 && cpu.y < .03) cpu.vy = 9.2; } }
function updateBall(dt) { if (state.screen !== 'live') return; state.roundTime += dt; state.grace = Math.max(0, state.grace - dt); state.touchCooldown = Math.max(0, state.touchCooldown - dt); ballState.netLock = Math.max(0, ballState.netLock - dt); ballState.vy -= 17.5 * dt; ballGroup.position.x += ballState.vx * dt; ballGroup.position.y += ballState.vy * dt; ballGroup.position.z += ballState.vz * dt; ballGroup.rotation.x += dt * 4.4; ballGroup.rotation.z += dt * 3.5; if (ballGroup.position.x < -13 || ballGroup.position.x > 13) { ballGroup.position.x = clamp(ballGroup.position.x, -13, 13); ballState.vx *= -.8; }
  if (ballGroup.position.z < -8.7 || ballGroup.position.z > 8.7) { ballGroup.position.z = clamp(ballGroup.position.z, -8.7, 8.7); ballState.vz *= -.82; }
  if (ballState.netLock <= 0 && Math.abs(ballGroup.position.z) < .15 && ballGroup.position.y < 3.45 && Math.abs(ballState.vz) > .5) { ballGroup.position.z = ballGroup.position.z < 0 ? -.18 : .18; ballState.vz *= -.72; ballState.netLock = .3; }
  // CPU has a generous readable return window, so solo play stays a rally instead of a coin flip.
  if (state.mode === 'cpu' && ballGroup.position.z > .7 && ballState.vz > 0 && state.cpuCooldown <= 0 && ballGroup.position.y < 6.1) { const d = Math.hypot(ballGroup.position.x - cpu.x, ballGroup.position.z - cpu.z); if (d < 7.1) { cpu.action = ballGroup.position.y > 3.4 ? 'set' : 'receive'; cpu.actionTimer = .4; ballGroup.position.set(clamp(ballGroup.position.x, -8, 8), Math.max(ballGroup.position.y, 1.55), 4.25); sendBall('cpu', ballGroup.position.y > 3.4 ? 'set' : 'receive'); setMessage('cpu return · read the drop'); } state.cpuCooldown = .7; }
  if (ballGroup.position.y < .26) { if (state.grace > 0) { ballState.bounces = 0; ballState.netLock = 0; ballGroup.position.set(clamp(player.x * .2, -2.5, 2.5), 3.25, -1.15); ballState.vx = (Math.random() - .5) * 1.1; ballState.vy = -1.6; ballState.vz = -3.45; state.cpuCooldown = .8; state.touchCooldown = 0; setMessage('serve incoming · move under it'); return; } if (ballState.bounces < 1) { ballState.bounces++; ballGroup.position.y = .33; ballState.vy = 6.2; ballState.vz *= .78; setMessage('bounce · one more touch'); burst(ballGroup.position, 0xffffff, 6); } else { finishPoint(ballGroup.position.z < 0 ? 'cpu' : 'you', ballGroup.position.z < 0 ? 'ball down on gold side' : 'pressure forces the error'); } } }
function poseAvatar(a, t, dt = .016) {
  const root = a.root; root.position.set(a.x, a.y, a.z); const p = a.parts;
  if (a.ragdoll?.active) { applyRagdollVisuals(a); a.ring.position.set(a.x, .035, a.z); a.shadow.position.set(a.x, .022, a.z); return; }
  const speed = clamp(Math.hypot(a.vx, a.vz) / 8, 0, 1), swing = Math.sin(t * (8 + speed * 8)) * (.18 + speed * .2);
  const airborne = a.y > .06, action = a.action, set = action === 'set' || action === 'launch', spike = action === 'spike', receive = action === 'receive';
  const crouch = receive ? -.14 : 0;
  p.torso.position.set(0, 1.9 + crouch, 0); p.torso.quaternion.identity(); p.torsoShell.position.copy(p.torso.position); p.torsoShell.quaternion.identity();
  p.head.position.set(0, 2.76 + (spike ? .12 : 0), 0); p.headShell.position.copy(p.head.position);
  p.pelvis.position.set(0, 1.28 + crouch, 0); p.neck.position.set(0, 2.42 + crouch, 0);
  const shoulderL = v(-.43, 2.22 + crouch, 0), shoulderR = v(.43, 2.22 + crouch, 0), hipL = v(-.31, 1.32 + crouch, 0), hipR = v(.31, 1.32 + crouch, 0);
  const handL = v(-(set ? .72 : spike ? .9 : .72), set ? 3.02 : spike ? 2.55 : receive ? 1.92 : 1.62 + swing, set ? .04 : spike ? .3 : .08), handR = v(set ? .72 : spike ? .92 : .72, set ? 3.02 : spike ? 2.95 : receive ? 1.92 : 1.62 - swing, set ? .04 : spike ? .32 : .08);
  const elbowL = shoulderL.clone().lerp(handL, .52).add(v(0, set ? .13 : receive ? -.12 : -.04, -.08)), elbowR = shoulderR.clone().lerp(handR, .52).add(v(0, set ? .13 : receive ? -.12 : -.04, -.08));
  const footL = v(-.42, airborne ? .18 : .08, airborne ? .18 : -.06 + swing), footR = v(.42, airborne ? .18 : .08, airborne ? -.18 : .06 - swing);
  const kneeL = hipL.clone().lerp(footL, .52).add(v(0, .04, .08)), kneeR = hipR.clone().lerp(footR, .52).add(v(0, .04, .08));
  updateNoodleLimb(p.armL, shoulderL, elbowL, handL, .085, .06); updateNoodleLimb(p.armR, shoulderR, elbowR, handR, .085, .06);
  updateNoodleLimb(p.legL, hipL, kneeL, footL, .11, .07); updateNoodleLimb(p.legR, hipR, kneeR, footR, .11, .07);
  p.upperL.position.copy(elbowL); p.lowerL.position.copy(handL); p.upperR.position.copy(elbowR); p.lowerR.position.copy(handR); p.thighL.position.copy(kneeL); p.shinL.position.copy(footL); p.thighR.position.copy(kneeR); p.shinR.position.copy(footR); p.handL.position.copy(handL); p.handR.position.copy(handR); p.footL.position.copy(footL); p.footR.position.copy(footR);
  const yaw = a.facing ?? 0; root.rotation.y = dampAngle(root.rotation.y, yaw, 16, dt); const localRightSpeed = a.vx * (-Math.cos(root.rotation.y)) + a.vz * Math.sin(root.rotation.y); root.rotation.z = damp(root.rotation.z, clamp(localRightSpeed * .022, -.14, .14), 12, dt);
  a.ring.position.set(a.x, .035, a.z); a.ring.scale.setScalar(1 + (action === 'launch' ? .2 : 0) + Math.sin(t * 7) * .025); a.ring.material.opacity = a === player ? .8 : .32; a.shadow.position.set(a.x, .022, a.z); a.shadow.scale.set(1 + a.y * .08, 1 / (1 + a.y * .08), 1); syncRagdollPose(a);
}

let cameraDistance = 4.6, cameraPivotY = 1.88;
function clipCameraDistance(origin, dir, maxDistance) {
  const bounds = { x: [-17.0, 17.0], y: [.48, 11.0], z: [-14.0, 14.0] };
  let distance = maxDistance;
  for (const axis of ['x', 'y', 'z']) {
    const d = dir[axis];
    if (Math.abs(d) < 1e-6) continue;
    const range = bounds[axis];
    const edge = d > 0 ? range[1] : range[0];
    const hit = (edge - origin[axis]) / d;
    if (hit >= 0 && hit < distance) distance = hit;
  }
  return Math.max(1.1, distance - .18);
}
function updateCamera(dt) {
  const basis = getLookBasis(look.yaw, look.pitch);
  const targetPivotY = player.ragdoll?.active ? player.y + 1.9 : 1.88 + player.y * .72;
  cameraPivotY = damp(cameraPivotY, targetPivotY, 14, dt);
  const pivot = v(player.x, cameraPivotY, player.z).add(v(basis.right.x * .52, 0, basis.right.z * .52));
  const back = v(-basis.forward3D.x, -basis.forward3D.y, -basis.forward3D.z);
  const targetDistance = clipCameraDistance(pivot, back, 4.6);
  cameraDistance = targetDistance < cameraDistance ? targetDistance : damp(cameraDistance, targetDistance, 10, dt);
  camera.position.copy(pivot).addScaledVector(back, cameraDistance);
  camera.lookAt(pivot.clone().addScaledVector(v(basis.forward3D.x, basis.forward3D.y, basis.forward3D.z), 16));
  const fov = practice.active ? 60 : 62 + clamp(ballGroup.position.y * .24, 0, 4) + (player.action === 'spike' ? 2.2 : 0);
  camera.fov = damp(camera.fov, fov, 8, dt);
  camera.updateProjectionMatrix();
}
let physicsAccumulator = 0;
function update(dt, t) { updateBallTrail(); if (state.screen === 'live' || state.screen === 'practice') { updateAvatar(player, dt, true); if (state.screen === 'live') { updateCpu(dt); updateAvatar(cpu, dt); updateAvatar(cpuMate, dt); updateMate(dt); updateBall(dt); } } else if (state.screen === 'point') { state.pointTimer -= dt; updateMate(dt); if (state.pointTimer <= 0) { if (state.scoreYou >= 5 || state.scoreCpu >= 5) { state.screen = 'end'; ui.end.hidden = false; ui.endTitle.textContent = state.scoreYou >= 5 ? 'Gold side wins.' : 'Rally reset.'; ui.endCopy.textContent = state.scoreYou >= 5 ? `You closed the set ${state.scoreYou}–${state.scoreCpu}. The final touch landed with ${state.rally} rally beats.` : `CPU takes the set ${state.scoreCpu}–${state.scoreYou}. Launch another run and read the first serve.`; } else { state.set++; state.screen = 'live'; resetRound(); } } } else { updateMate(dt); }
  if (state.mode === 'cpu' && state.screen === 'live') { state.cpuCooldown = Math.max(0, state.cpuCooldown - dt); } for (const p of particles) { p.userData.life -= dt; p.position.addScaledVector(p.userData.v, dt); p.userData.v.y -= 8 * dt; p.material.opacity = clamp(p.userData.life, 0, 1); } for (let i = particles.length - 1; i >= 0; i--) if (particles[i].userData.life <= 0) { scene.remove(particles[i]); particles.splice(i, 1); }
  if (state.callout > 0) { state.callout -= dt; if (state.callout <= 0) frame.classList.remove('callout'); } physicsAccumulator = Math.min(physicsAccumulator + dt, .1); while (physicsAccumulator >= 1 / 60) { physics.step(); physicsAccumulator -= 1 / 60; } for (const a of [player, mate, cpu, cpuMate]) { if (a.ragdoll?.active) { a.ragdoll.timer -= dt; if (a.ragdoll.timer <= 0) { a.ragdoll.active = false; a.ragdoll.timer = 0; const bounds = a === cpu || a === cpuMate ? [0.75, 8.25] : [-8.25, -.75]; a.x = clamp(a.x, -12.1, 12.1); a.z = clamp(a.z, bounds[0], bounds[1]); a.y = 0; a.vx = a.vy = a.vz = 0; a.action = 'idle'; a.actionTimer = 0; a.root.rotation.z = 0; for (const body of Object.values(a.ragdoll.bodies)) body.setBodyType(RAPIER.RigidBodyType.Dynamic, true); syncRagdollPose(a); } } } poseAvatar(player, t, dt); poseAvatar(mate, t, dt); poseAvatar(cpu, t, dt); poseAvatar(cpuMate, t, dt); ballRing.position.set(ballGroup.position.x, .045, ballGroup.position.z); ballRing.scale.setScalar(1 + Math.sin(t * 7) * .06); updateCamera(dt); updateHud(); Object.keys(just).forEach(k => delete just[k]); }
function loop(now) { const dt = Math.min(.034, (now - (loop.last || now)) / 1000 || .016); loop.last = now; update(dt, now / 1000); renderer.render(scene, camera); requestAnimationFrame(loop); }
function resize() { const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
window.addEventListener('resize', resize);
const keyboardKey = e => ({ KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', ShiftLeft: 'shift', ShiftRight: 'shift', Space: ' ', ArrowUp: 'arrowup', ArrowDown: 'arrowdown', ArrowLeft: 'arrowleft', ArrowRight: 'arrowright' }[e.code] || e.key.toLowerCase());
window.addEventListener('keydown', e => { const k = keyboardKey(e); keys[k] = true; if (!e.repeat) just[k] = true; if ([' ', 'space', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault(); if (k === 'escape' && document.pointerLockElement === canvas) document.exitPointerLock?.(); if (k === 'p' && !e.repeat && (state.screen === 'menu' || practice.active)) { setPracticeMode(!practice.active); return; } if (!e.repeat && k === 'r') resetGame(); if (!e.repeat && k === 't' && practice.active) ragdollImpulse(player, { x: (Math.random() - .5) * 2.5, y: 5.2, z: 1.8 }, .9); if (!e.repeat && k === 'z') tryTouch('receive'); if (!e.repeat && k === 'x') tryTouch('set'); if (!e.repeat && k === 'c') tryTouch('spike'); if (!e.repeat && k === 'v') launchMate(); });
window.addEventListener('keyup', e => { keys[keyboardKey(e)] = false; });
window.addEventListener('blur', () => { Object.keys(keys).forEach(k => delete keys[k]); Object.keys(just).forEach(k => delete just[k]); look.dragging = false; });
function updateMouseLook(dx, dy) { if (Math.abs(dx) > 250 || Math.abs(dy) > 250) return; look.yaw = wrapAngle(look.yaw - clamp(dx, -120, 120) * look.sensitivity); look.pitch = clamp(look.pitch - clamp(dy, -120, 120) * look.sensitivity * .85, -.55, .95); }
function startDrag(e) { look.dragging = true; look.lastX = e.clientX; look.lastY = e.clientY; try { canvas.setPointerCapture?.(e.pointerId); } catch {} }
canvas.addEventListener('pointerdown', e => { if (e.button !== 0 || (state.screen !== 'live' && state.screen !== 'practice')) return; startDrag(e); if (!look.locked && canvas.requestPointerLock) { try { look.skipNextLockMove = true; const lockRequest = canvas.requestPointerLock(); lockRequest?.catch?.(() => {}); } catch {} } });
canvas.addEventListener('pointermove', e => { if (look.locked) { if (look.skipNextLockMove) { look.skipNextLockMove = false; return; } updateMouseLook(e.movementX ?? 0, e.movementY ?? 0); } else if (look.dragging) { const dx = e.clientX - look.lastX, dy = e.clientY - look.lastY; look.lastX = e.clientX; look.lastY = e.clientY; updateMouseLook(dx, dy); } });
document.addEventListener('pointerlockchange', () => { look.locked = document.pointerLockElement === canvas; look.dragging = false; look.skipNextLockMove = look.locked; });
window.addEventListener('pointerup', e => { if (e.button === 0 && !look.locked) { look.dragging = false; try { canvas.releasePointerCapture?.(e.pointerId); } catch {} } });
canvas.addEventListener('contextmenu', e => e.preventDefault());
document.querySelectorAll('.mode').forEach(b => b.addEventListener('click', () => { state.mode = b.dataset.mode; document.querySelectorAll('.mode').forEach(x => x.classList.toggle('active', x === b)); }));
document.getElementById('start-btn').addEventListener('click', resetGame); document.getElementById('again-btn').addEventListener('click', resetGame);
document.getElementById('practice-btn')?.addEventListener('click', () => setPracticeMode(true));
document.getElementById('practice-exit')?.addEventListener('click', e => { e.currentTarget.blur(); setPracticeMode(false); });
document.querySelectorAll('[data-practice-adjust]').forEach(button => button.addEventListener('click', () => { button.blur(); adjustPractice(button.dataset.practiceAdjust, Number(button.dataset.delta)); }));
resetRound(); poseAvatar(player, 0); poseAvatar(mate, 0); poseAvatar(cpu, 0); poseAvatar(cpuMate, 0); updateHud(); resize(); loop(performance.now());
