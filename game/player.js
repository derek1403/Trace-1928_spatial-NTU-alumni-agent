// The student the player walks, the third-person camera behind them, and how both move.
import * as THREE from 'three';
import { studentModel } from './characters.js';
import { SURF } from './world.js';

export const WALK = 3.6, RUN = 7.8;   // m/s, off the road: a little brisker than life
// On a road the walk is 1.5x and the run 3x the walk (not 3x the run, which would be hard to
// steer). Stepping on or off a road eases the change over half a second.
const ROAD_WALK = WALK * 1.5, ROAD_RUN = WALK * 3, ROAD_EASE = 0.5;
const RADIUS = 0.3;            // the walker's footprint
const EYE = 1.6;

// ---------- a person out of primitives ----------
// Faces +z. Limbs hang from pivots at the hip and shoulder so a walk is just two swings.
export function makePerson({ shirt = 0xf2f2ee, pants = 0x2f3d5c, skin = 0xe9c4a2, hair = 0x1e1b19, shoes = 0x333333, bag = 0x9c3b2f, glasses = false } = {}) {
  const g = new THREE.Group();
  const mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75 });
  const cap = (r, len, m) => new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), m);
  const M = { shirt: mat(shirt), pants: mat(pants), skin: mat(skin), hair: mat(hair), shoes: mat(shoes), bag: mat(bag) };

  const legs = [], arms = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(0.095 * s, 0.86, 0);
    const leg = cap(0.075, 0.62, M.pants); leg.position.y = -0.39; hip.add(leg);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.24), M.shoes); shoe.position.set(0, -0.82, 0.045); hip.add(shoe);
    g.add(hip); legs.push(hip);
    const sh = new THREE.Group(); sh.position.set(0.235 * s, 1.41, 0);
    const arm = cap(0.052, 0.46, M.shirt); arm.position.y = -0.27; sh.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), M.skin); hand.position.y = -0.55; sh.add(hand);
    sh.rotation.z = 0.07 * s;
    g.add(sh); arms.push(sh);
  }
  const torso = cap(0.17, 0.36, M.shirt); torso.position.y = 1.17; torso.scale.set(1.12, 1, 0.72); g.add(torso);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.1, 10), M.skin); neck.position.y = 1.5; g.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 18, 14), M.skin); head.position.y = 1.62; head.scale.set(0.95, 1.08, 1); g.add(head);
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.124, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), M.hair);
  hairCap.position.set(0, 1.645, -0.012); hairCap.rotation.x = -0.25; g.add(hairCap);
  if (glasses) {
    const gm = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.4 });
    for (const s of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.006, 6, 16), gm);
      ring.position.set(0.042 * s, 1.63, 0.105); g.add(ring);
    }
  }
  if (bag !== null) {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.38, 0.14), M.bag);
    pack.position.set(0, 1.2, -0.19); g.add(pack);
  }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.userData = { legs, arms, torso, head };
  return g;
}

export function animatePerson(p, phase, amount, lean = 0) {
  const { legs, arms, torso } = p.userData;
  const sw = Math.sin(phase) * 0.62 * amount;
  legs[0].rotation.x = sw; legs[1].rotation.x = -sw;
  arms[0].rotation.x = -sw * 0.8; arms[1].rotation.x = sw * 0.8;
  torso.rotation.x = lean;
  if (p.userData.head.parent === torso) {
    // Stabilise the gaze while following the forward lean at the neck.
    p.userData.head.rotation.x = -.55 * lean;
    for (const arm of arms) arm.rotation.x -= lean;
  }
  if (p.userData.knees) {
    p.userData.knees[0].rotation.x = Math.max(0,-Math.cos(phase))*.62*amount;
    p.userData.knees[1].rotation.x = Math.max(0,Math.cos(phase))*.62*amount;
  }
}

// ---------- the player ----------
export class Player {
  constructor({ scene, camera, grid, controls }) {
    Object.assign(this, { scene, camera, grid, controls });
    this.avatar = studentModel();
    scene.add(this.avatar);
    this.x = 0; this.z = 0; this.y = 0;
    this.face = 0;               // which way the avatar faces (radians, 0 = +z)
    this.yaw = 0; this.pitch = 0.3; this.dist = 6.5;
    this.camDist = this.dist;    // after pulling in for walls
    this.firstPerson = false;
    this.speed = 0;              // current speed, eased
    this.phase = 0;
    this.walked = 0;             // metres walked this session (the tutorial reads it)
    this.ranFor = 0;             // seconds spent running
    this.turned = 0;             // radians of view turned
    this.running = false;
    this.blockers = [];          // moving things to walk round, e.g. the 學長: { x, z, r }
    this.shot = null;            // during a talk: { pos, look, face } for the camera, chosen by main.js
    this.road = 0;               // 0 off the road .. 1 on it, eased
    this.speedCap = Infinity;    // main.js slows the walker near the 學長 so they stop where they mean to
    this.talkCam = null;
    this.distCap = Infinity;     // indoors the camera arm is kept short
    this.radius = RADIUS;        // indoors a little slimmer: the stairs there are narrow
  }

  free(x, z) {
    if(this.vehicleBlocks?.(x,z))return false;
    if (!this.grid.free(x, z, this.radius, this.grid.interior ? Math.max(this.y, this.grid.groundAt(this.x, this.z, this.y)) : this.y)) return false;
    for (const b of this.blockers) if ((x - b.x) ** 2 + (z - b.z) ** 2 < (b.r + this.radius) ** 2) return false;
    return true;
  }

  spawn(x, z, lookX, lookZ) {
    const p = this.grid.nearestFree(x, z, this.radius, 30, this.y);
    this.x = p.x; this.z = p.z;
    this.y = this.grid.groundAt(p.x, p.z, this.y);
    const dx = lookX - p.x, dz = lookZ - p.z;
    this.face = Math.atan2(dx, dz);
    this.yaw = Math.atan2(-dx, -dz);
    this.pitch = 0.3; this.dist = this.camDist = 6.5;
    this.speed = 0;
    this.avatar.position.set(this.x, this.y, this.z);
    this.avatar.rotation.y = this.face;
    this.placeCamera(1);
  }

  setFirstPerson(on) {
    this.firstPerson = on;
    this.avatar.visible = !on;
    if (on) this.pitch = Math.min(this.pitch, 0.2);
  }

  // one frame; `free` is false while a dialogue or menu holds the player still
  update(dt, free = true) {
    const c = this.controls;
    // the view
    const sens = 0.0042;
    this.yaw -= c.look.dx * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch + c.look.dy * sens * 0.8, this.firstPerson ? -1.2 : -0.2, this.firstPerson ? 1.2 : 1.25);
    this.turned += Math.abs(c.look.dx * sens);
    c.look.dx = c.look.dy = 0;
    if (c.zoom) {
      this.dist = THREE.MathUtils.clamp(this.dist * Math.exp(c.zoom * 0.0011), 2.2, 18);
      c.zoom = 0;
    }

    // which way the player wants to go, relative to the camera
    let ix = 0, iz = 0;
    if (free) {
      const k = c.keys;
      if (k.has('w') || k.has('arrowup')) iz += 1;
      if (k.has('s') || k.has('arrowdown')) iz -= 1;
      if (k.has('d') || k.has('arrowright')) ix += 1;
      if (k.has('a') || k.has('arrowleft')) ix -= 1;
      if (c.stick.on && c.stick.mag > 0.15) { ix = c.stick.x; iz = c.stick.y; }
    }
    const want = Math.min(1, Math.hypot(ix, iz));
    const run = free && want > 0 && (c.keys.has('shift') || (c.stick.on && c.stick.mag > 0.9));
    const onRoad = this.grid.surfAt(this.x, this.z) === SURF.road ? 1 : 0;
    this.road += THREE.MathUtils.clamp(onRoad - this.road, -dt / ROAD_EASE, dt / ROAD_EASE);
    const walkV = WALK + (ROAD_WALK - WALK) * this.road, runV = RUN + (ROAD_RUN - RUN) * this.road;
    const target = want > 0 ? Math.min(this.speedCap, (run ? runV : walkV) * (c.stick.on ? Math.max(0.35, want) : 1)) : 0;
    this.speed += (target - this.speed) * Math.min(1, dt * (target > this.speed ? 7 : 10));
    this.running = run && this.speed > walkV * 1.1;
    if (this.running) this.ranFor += dt;

    if (want > 0) {
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);   // away from the camera
      const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);    // screen right
      let dx = rx * ix + fx * iz, dz = rz * ix + fz * iz;
      const n = Math.hypot(dx, dz); dx /= n; dz /= n;
      this.dir = { x: dx, z: dz };
      const goal = Math.atan2(dx, dz);
      let diff = goal - this.face; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      this.face += diff * Math.min(1, dt * 12);
    }
    if (this.speed > 0.01 && this.dir) {
      const before = { x: this.x, z: this.z };
      this.moveBy(this.dir.x * this.speed * dt, this.dir.z * this.speed * dt);
      this.walked += Math.hypot(this.x - before.x, this.z - before.z);
    }

    // feet on the ground: kerbs and steps lift the walker a little
    const gy = this.grid.groundAt(this.x, this.z, this.y);
    this.y += (gy - this.y) * Math.min(1, dt * 12);

    // the body
    const moving = Math.min(1, this.speed / WALK);
    this.phase += dt * (2.2 + this.speed * 1.5) * (moving > 0.05 ? 1 : 0);
    const lean = THREE.MathUtils.damp(this.avatar.userData.torso.rotation.x,
      this.running ? 0.18 : 0.04 * moving, 16, dt);
    animatePerson(this.avatar, this.phase, moving, lean);
    const bob = Math.abs(Math.sin(this.phase)) * 0.035 * moving;
    this.avatar.position.set(this.x, this.y + bob, this.z);
    this.avatar.rotation.y = this.face;

    this.placeCamera(dt);
  }

  // Move in short steps so nothing thin is skipped. Blocked head-on, try the same step turned
  // a little either way: that slides the walker along a wall at any angle, not just the axes.
  moveBy(dx, dz) {
    const len = Math.hypot(dx, dz);
    // A zero-duration frame has no direction to normalize.
    if (!Number.isFinite(len) || len === 0) return;
    if (!this.grid.free(this.x, this.z, this.radius, this.y)) {
      const p = this.grid.nearestFree(this.x, this.z, this.radius, 6, this.y);
      this.x = p.x; this.z = p.z;
    }
    const steps = Math.max(1, Math.ceil(len / 0.08));
    const ux = dx / len, uz = dz / len, step = len / steps;
    for (let s = 0; s < steps; s++) {
      let moved = false;
      for (const a of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1]) {
        const ca = Math.cos(a), sa = Math.sin(a);
        const vx = ux * ca - uz * sa, vz = ux * sa + uz * ca;
        const k = step * Math.cos(a);
        const nx = this.x + vx * k, nz = this.z + vz * k;
        if (this.free(nx, nz)) { this.x = nx; this.z = nz; moved = true; break; }
      }
      if (!moved) break;
    }
  }

  // The camera hangs behind and above the player on an arm. Buildings between the two pull the
  // arm in (trees do not, or it would twitch past every palm).
  placeCamera(dt) {
    const cam = this.camera;
    if (this.shot) {
      // a talk: ease into the shot main.js chose (in first person: look them in the face)
      const pos = this.firstPerson ? new THREE.Vector3(this.x, this.y + EYE, this.z) : this.shot.pos;
      const look = this.firstPerson ? this.shot.face : this.shot.look;
      if (!this.talkCam) {
        const ahead = new THREE.Vector3();
        cam.getWorldDirection(ahead);
        this.talkCam = { pos: cam.position.clone(), look: cam.position.clone().addScaledVector(ahead, 6) };
      }
      const k = Math.min(1, dt * 4);
      this.talkCam.pos.lerp(pos, k);
      this.talkCam.look.lerp(look, k);
      cam.position.copy(this.talkCam.pos);
      cam.lookAt(this.talkCam.look);
      return;
    }
    this.talkCam = null;
    if (this.firstPerson) {
      this.avatar.visible = false;
      const eye = new THREE.Vector3(this.x, this.y + EYE, this.z);
      cam.position.copy(eye);
      const look = new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), -Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
      cam.lookAt(eye.add(look));
      return;
    }
    const tx = this.x, ty = this.y + 1.45, tz = this.z;
    const ox = Math.sin(this.yaw) * Math.cos(this.pitch), oy = Math.sin(this.pitch), oz = Math.cos(this.yaw) * Math.cos(this.pitch);
    let d = Math.min(this.dist, this.distCap);
    for (let s = 0.8; s <= this.dist; s += 0.35) {
      if (this.grid.wallAt(tx + ox * s, tz + oz * s, this.y)) { d = Math.max(this.grid.interior ? 0.5 : 1.2, s - 0.6); break; }
    }
    // pull in at once, let out slowly
    this.camDist = d < this.camDist ? d : this.camDist + (d - this.camDist) * Math.min(1, dt * 2.5);
    const cd = this.camDist;
    let cy = ty + oy * cd;
    const floor = this.grid.groundAt(tx + ox * cd, tz + oz * cd, this.y) + 0.35;
    if (cy < floor) cy = floor;
    // indoors: stay under the ceiling
    if (this.grid.ceilAt) cy = Math.max(this.y + 1.2, Math.min(cy, this.grid.ceilAt(tx + ox * cd, tz + oz * cd, this.y) - 0.25));
    cam.position.set(tx + ox * cd, cy, tz + oz * cd);
    // indoors the arm can be pulled right in: then the avatar would fill the screen
    this.avatar.visible = !(this.grid.interior && cd < 1.1);
    cam.lookAt(tx, ty + 0.15, tz);
  }
}
