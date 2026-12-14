// 室內地圖：在建築門口按 E，載入那棟的室內模型、把玩家傳送到室內門口；在室內門口按 E 回到室外原來的門口。
//
// 室內模型是 blender_test\video2building\practice 裡獨立做的 GLB（影片 18 校史館、影片 19 文學院），
// 不和校園／椰林大道放在同一個場景：進門時才下載（走近門口 40 m 內就先在背景下載），換成它自己的
// 場景、燈光和碰撞。碰撞直接從 GLB 的三角面算（見下面 buildInteriorGrid），所以換新模型不用另外做牆。
//
// 加一棟新的室內：在 INTERIORS 加一筆。
//   files    室內 GLB（practice/ 底下的路徑，和 buildings.js 一樣）；之後有更好的模型，換這裡就好。
//   outside  室外門口，用 buildings.js 的 FRAMES 某組局部座標（Blender 的 X 東、Y 北，公尺）：
//            door 是門的位置（玩家離它 near 公尺內就出現「E 進入」）；stand 是出來時站的位置，
//            玩家面向 door 的反方向（背對門）。
//   inside   室內 GLB 自己的座標（同樣是 Blender 的 X 東、Y 北）：spawn 是進門後站的位置，面向 look；
//            exit 是室內門口（離它 near 公尺內出現「E 離開」）；outY：Y 小於它（門外的門廊、前庭）也算門口；
//            floor 是 spawn 那裡地板的大約高度。
//   levels   小地圖分層畫（玩家在哪層就畫哪層）：y 是那層地板高度。
//   skip     不擋人也不畫進小地圖的物件（物件或材質名稱，正規表示式）：窗外背景板、吊燈之類。
//   pass     門扇：模型裡的門都是關著的，名稱或材質符合這個的物件不擋人（預設 /door/i），所以走得過門洞；
//            房間只做了門、門後是牆的，照樣進不去。
//   head     腳上多高以內的東西才擋人（預設 1.3 m）。模型的樓梯從樓板底下穿過、淨高不夠時調低。
//   doorways 另外要打通的門洞（Blender X0, X1, Y0, Y1）：門扇不叫 door 的（例如門下半截是牆身的一部分）。
// 座標是看 REPORT.md 的尺寸表和 GLB 本身量的：文學院 build_lit_south.py（門廊 PORCH、立面中軸 XAX、
// 塔間牆 YTW），校史館 m3_spec.py（XC、門廊後牆 YL）。
export const INTERIORS = [
  {
    id: 'wenxue',
    name: '文學院',
    files: ['ntu_19/out/ntu19_all.glb'],
    outside: { frame: 'route', door: [0.45, 177.0], stand: [0.45, 175.2], near: 2.6 },
    inside: { spawn: [0.45, 180.2], look: [0.45, 190], exit: [0.45, 178.6], near: 1.8, outY: 177.9, floor: 0.15 },
    levels: [{ name: '一樓', y: 0.6 }, { name: '二樓', y: 5.0 }],
    skip: /backdrop|daylite|chand|lamp|canopy|frond|shrub|L19_outer/i,   // 中庭樹冠、蕨類、灌木卡片不擋人（樹幹照擋）；建物外圍地面只當窗外景，不進碰撞與小地圖
    sky: 0xdfe6ee,
  },
  {
    id: 'history',
    name: '校史館',
    files: ['ntu_18/out/ntu18_all.glb'],
    outside: { frame: 'route', door: [-146.7, 166.9], stand: [-146.7, 164.6], near: 2.6 },
    inside: { spawn: [-146.7, 169.4], look: [-146.7, 176], exit: [-146.7, 168.0], near: 1.8, outY: 167.8, floor: 0.65 },
    levels: [{ name: '一樓', y: 0.65 }, { name: '1.5 樓（樓中樓）', y: 2.89, lights: false }, { name: '二樓（校史館）', y: 5.12 }],
    doorways: [[-148.4, -145.1, 167.4, 168.4],    // 正門雙扇門（下半截木板在 front_shell 裡）
               [-147.2, -146.3, 188.25, 188.65]], // 大廳南牆中央玻璃屏的玻璃門 → 樓中樓樓梯
    head: 1.0,   // 玻璃屏後往樓中樓的樓梯從二樓前段樓板下穿過，淨高只有約 1 m（推定尺寸）
    skip: /backdrop|daylite|chand|lampshade|door_lites/i,
    sky: 0xe8e1d4,
  },
];

// ---------------------------------------------------------------------------------------------
import * as THREE from 'three';

const CELL = 0.2;        // walk grid, metres
const SLICE = 0.2;       // height slices of what blocks, metres
const WORDS = 4;         // 4 × 32 slices = 25.6 m of height
const MAXF = 12;         // floor heights kept per cell
const STEP = 0.42;       // the highest step a walker takes
const HEAD = 1.3;        // above this (from the feet) nothing blocks: the models' stairs run under slabs
                         // with less than a head's room, so only what is below the chest stops a walker
const DROP = 1.6;        // a cell whose floor is more than this below the feet is an edge, not a way down
const SAMPLE = 0.09;     // triangles are sampled this finely
const UP = 0.7;

// The interior's own walk grid. Unlike the campus (one ground height per cell), a building has
// floors above floors, so each cell keeps a short list of floor heights and a bit per 20 cm of
// height for anything else there (walls, rails, furniture, the underside of a stair). Every query
// takes the walker's feet height y: the ground is the highest floor within a step of it, and what
// blocks is whatever lies between a step and a head above it.
export function buildInteriorGrid(root, options) {
  return gridSteps(root, options).next().value;
}

// Snapshot visible meshes before yielding. Hidden furniture can then be restored immediately.
export async function backgroundGrid(root, options) {
  const it = gridSteps(root, {...options, sliced:true});
  for (;;) {
    const part = it.next();
    if (part.done) return part.value;
    await new Promise(resolve => setTimeout(resolve, 16));
  }
}
function* gridSteps(root, { sliced = false, skip = null, pass = /door/i, doorways = [], head = HEAD, visibleOnly = false } = {}) {
  root.updateMatrixWorld(true);
  // visibleOnly: what is hidden (the present's exhibits, while in the past: history.js) does not block
  const shown = o => { for (let p = o; p && p !== root.parent; p = p.parent) if (!p.visible) return false; return true; };
  const box = new THREE.Box3();
  const meshes = [];
  root.traverse(o => {
    if (o.userData.decorative || !o.isMesh || !o.geometry?.attributes.position) return;
    if (visibleOnly && !shown(o)) return;
    const m = o.material;
    const label = `${o.name} ${o.parent?.name ?? ''} ${Array.isArray(m) ? m.map(x => x.name).join(' ') : m?.name ?? ''}`;
    if (skip && skip.test(label)) return;
    if (pass && pass.test(label)) return;   // door leaves: the model's doors are drawn shut, the walker goes through
    if (m && !Array.isArray(m) && m.transparent && m.opacity < 0.05) return;
    meshes.push(sliced ? {geometry:o.geometry, matrixWorld:o.matrixWorld.clone()} : o);
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));
  });
  const x0 = Math.floor(box.min.x) - 1, z0 = Math.floor(box.min.z) - 1, y0 = Math.floor(box.min.y) - 1;
  const W = Math.ceil((box.max.x + 1 - x0) / CELL), H = Math.ceil((box.max.z + 1 - z0) / CELL);
  const NS = WORDS * 32;
  const bits = new Uint32Array(W * H * WORDS);
  const floors = new Float32Array(W * H * MAXF).fill(NaN);
  const nf = new Uint8Array(W * H);
  const cellX = x => Math.floor((x - x0) / CELL), cellZ = z => Math.floor((z - z0) / CELL);
  const sliceOf = y => Math.max(0, Math.min(NS - 1, Math.floor((y - y0) / SLICE)));

  const addFloor = (c, y) => {
    const o = c * MAXF, n = nf[c];
    for (let k = 0; k < n; k++) if (Math.abs(floors[o + k] - y) < 0.05) { if (y > floors[o + k]) floors[o + k] = y; return; }
    if (n < MAXF) { floors[o + n] = y; nf[c] = n + 1; return; }
    // full: the highest one goes (ceilings and roofs; the floors one walks on are low)
    let hi = 0;
    for (let k = 1; k < n; k++) if (floors[o + k] > floors[o + hi]) hi = k;
    if (y < floors[o + hi]) floors[o + hi] = y;
  };
  const addSolid = (c, y) => { const s = sliceOf(y); bits[c * WORDS + (s >> 5)] |= 1 << (s & 31); };

  const a = new THREE.Vector3(), b = new THREE.Vector3(), cc = new THREE.Vector3();
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), nrm = new THREE.Vector3();
  let tris = 0, deadline = 0;
  const pause = () => sliced && performance.now() >= deadline;
  for (const mesh of meshes) {
    const pos = mesh.geometry.attributes.position, idx = mesh.geometry.index;
    const n = idx ? idx.count : pos.count;
    const mw = mesh.matrixWorld;
    for (let t = 0; t + 2 < n; t += 3) {
      if (sliced && !(t % 96) && pause()) { yield; deadline = performance.now()+3; }
      const ia = idx ? idx.getX(t) : t, ib = idx ? idx.getX(t + 1) : t + 1, ic = idx ? idx.getX(t + 2) : t + 2;
      a.fromBufferAttribute(pos, ia).applyMatrix4(mw);
      b.fromBufferAttribute(pos, ib).applyMatrix4(mw);
      cc.fromBufferAttribute(pos, ic).applyMatrix4(mw);
      e1.subVectors(b, a); e2.subVectors(cc, a); nrm.crossVectors(e1, e2);
      const len = nrm.length();
      if (len < 1e-8) continue;
      tris++;
      const ny = nrm.y / len;
      const floor = ny > UP;   // floors face up (both sides of a thin slab are modelled, so its top is up)
      const L = Math.max(e1.length(), e2.length(), b.distanceTo(cc));
      const k = Math.max(1, Math.ceil(L / SAMPLE));
      let last = -1;
      for (let i = 0; i <= k; i++) for (let j = 0; j <= k - i; j++) {
        if (sliced && k > 100 && j === 0 && pause()) { yield; deadline = performance.now()+3; }
        const u = i / k, v = j / k;
        const px = a.x + e1.x * u + e2.x * v, py = a.y + e1.y * u + e2.y * v, pz = a.z + e1.z * u + e2.z * v;
        const ci = cellX(px), cj = cellZ(pz);
        if (ci < 0 || cj < 0 || ci >= W || cj >= H) continue;
        const c = cj * W + ci;
        if (floor) { if (c !== last) addFloor(c, py); last = c; }
        else addSolid(c, py);
      }
    }
  }

  const hasFloorNear = (c, f) => { for (let k = 0; k < nf[c]; k++) { const v = floors[c * MAXF + k]; if (v > f - 1.5 && v < f + 0.3) return true; } return false; };
  const solidBits = (c, lo, hi) => { for (let s = sliceOf(lo); s <= sliceOf(hi); s++) if (bits[c * WORDS + (s >> 5)] & (1 << (s & 31))) return true; return false; };
  // doorways (INTERIORS[].doorways): the model's doors are closed; inside these boxes only the floor
  // counts, so the walker passes through the door leaves
  for (const [X0, X1, Y0, Y1] of doorways) {
    const i0 = Math.max(0, cellX(Math.min(X0, X1))), i1 = Math.min(W - 1, cellX(Math.max(X0, X1)));
    const j0 = Math.max(0, cellZ(-Math.max(Y0, Y1))), j1 = Math.min(H - 1, cellZ(-Math.min(Y0, Y1)));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const c = j * W + i;
      // the lowest floor there is the threshold; everything above it up to 2.4 m goes
      let f = Infinity;
      for (let k = 0; k < nf[c]; k++) f = Math.min(f, floors[c * MAXF + k]);
      if (!Number.isFinite(f)) continue;
      for (let s = sliceOf(f + 0.05); s <= sliceOf(f + 2.4); s++) bits[c * WORDS + (s >> 5)] &= ~(1 << (s & 31));
      const keep = [];
      for (let k = 0; k < nf[c]; k++) { const v = floors[c * MAXF + k]; if (!(v > f + 0.05 && v < f + 2.4)) keep.push(v); }
      nf[c] = keep.length; keep.forEach((v, k) => { floors[c * MAXF + k] = v; });
    }
  }
  // door sills: a doorway through a thick wall often has no floor of its own (the rooms' floors stop
  // at the wall faces). A cell takes a neighbour's floor that it lacks (unless something stands on it there), three cells (75 cm) deep;
  // the walls themselves still block where there is a wall.
  for (let pass = 0; pass < 3; pass++) {

    const add = [];
    for (let c = 0; c < W * H; c++) {
      if (sliced && !(c % 512) && pause()) { yield; deadline = performance.now()+3; }
      const i = c % W, j = (c - i) / W;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a2 = i + di, b2 = j + dj;
        if (a2 < 0 || b2 < 0 || a2 >= W || b2 >= H) continue;
        const n2 = b2 * W + a2;
        for (let k = 0; k < nf[n2]; k++) {
          const f = floors[n2 * MAXF + k];
          if (hasFloorNear(c, f) || solidBits(c, f + 0.1, f + 1.2)) continue;   // has its own, or it is a wall
          add.push(c, f);
        }
      }
    }
    for (let k = 0; k < add.length; k += 2) addFloor(add[k], add[k + 1]);
  }

  const g = { x0, z0, y0, W, H, CELL, bits, floors, nf, cellX, cellZ, tris, box, interior: true };
  // the highest floor in a cell at most a step above y; NaN if none
  const floorIn = (c, y) => {
    let best = NaN;
    const o = c * MAXF, n = nf[c];
    for (let k = 0; k < n; k++) { const f = floors[o + k]; if (f <= y + STEP && !(f <= best)) best = f; }
    return best;
  };
  // anything solid in a cell between heights lo and hi (floors that stick up into it count too)
  const solidIn = (c, lo, hi) => {
    // only slices wholly between lo and hi: one reaching below lo could hold the next stair riser
    const s0 = Math.max(0, Math.ceil((lo - y0) / SLICE)), s1 = Math.min(NS, Math.floor((hi - y0) / SLICE)) - 1;
    for (let s = s0; s <= s1; s++) if (bits[c * WORDS + (s >> 5)] & (1 << (s & 31))) return true;
    // tops (tables, counters, cases) block up to waist height; a higher top is a handrail or the
    // top of a tall case, whose sides already block
    const o = c * MAXF, n = nf[c], top = Math.min(hi, lo + 0.75);
    for (let k = 0; k < n; k++) { const f = floors[o + k]; if (f > lo && f < top) return true; }
    return false;
  };
  const cellAt = (x, z) => {
    const i = cellX(x), j = cellZ(z);
    return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i;
  };
  g.refY = 0;   // the walker's feet, for callers that do not pass y
  g.groundAt = (x, z, y = g.refY) => {
    const c = cellAt(x, z);
    if (c < 0) return y;
    const f = floorIn(c, y);
    return Number.isNaN(f) ? y : f;
  };
  // can a walker of radius r stand at (x, z) with feet near y?
  g.free = (x, z, r = 0.3, y = g.refY) => {
    const c = cellAt(x, z);
    if (c < 0) return false;
    const f = floorIn(c, y);
    if (Number.isNaN(f) || f < y - DROP) return false;     // no floor here: outside the model, or a drop
    const lo = f + 0.5, hi = f + head;
    const i0 = cellX(x - r), i1 = cellX(x + r), j0 = cellZ(z - r), j1 = cellZ(z + r);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (i < 0 || j < 0 || i >= W || j >= H) return false;
      const nx = Math.max(x0 + i * CELL, Math.min(x, x0 + (i + 1) * CELL)), nz = Math.max(z0 + j * CELL, Math.min(z, z0 + (j + 1) * CELL));
      if ((nx - x) ** 2 + (nz - z) ** 2 >= r * r) continue;
      if (solidIn(j * W + i, lo, hi)) return false;
    }
    return true;
  };
  // the camera's arm stops at walls (from waist to above the head)
  g.wallAt = (x, z, y = g.refY) => {
    const c = cellAt(x, z);
    return c < 0 || solidIn(c, y + 0.6, y + 2.4);
  };
  // the lowest thing above the head: the camera stays under it
  g.ceilAt = (x, z, y = g.refY) => {
    const c = cellAt(x, z);
    if (c < 0) return y + 2.4;
    for (let s = sliceOf(y + 1.9); s < NS; s++) if (bits[c * WORDS + (s >> 5)] & (1 << (s & 31))) return y0 + s * SLICE;
    const o = c * MAXF;
    let low = Infinity;
    for (let k = 0; k < nf[c]; k++) { const f = floors[o + k]; if (f > y + 1.9 && f < low) low = f; }
    return low;
  };
  g.surfAt = () => 0;
  g.nearestFree = (x, z, r = 0.3, max = 6, y = g.refY) => {
    if (g.free(x, z, r, y)) return { x, z };
    for (let d = CELL; d <= max; d += CELL) {
      const n = Math.max(8, Math.ceil(2 * Math.PI * d / CELL));
      for (let k = 0; k < n; k++) {
        const t = 2 * Math.PI * k / n, px = x + Math.cos(t) * d, pz = z + Math.sin(t) * d;
        if (g.free(px, pz, r, y)) return { x: px, z: pz };
      }
    }
    return { x, z };
  };
  // the map of one floor: walkable there light, walls dark, the rest clear
  g.mapImage = level => {
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(W, H);
    for (let c = 0; c < W * H; c++) {
      let walk = false;
      const o = c * MAXF;
      for (let k = 0; k < nf[c]; k++) { const f = floors[o + k]; if (f > level - 1.3 && f < level + 1.3) { walk = true; break; } }
      const wall = solidIn(c, level + 0.5, level + 1.7);
      const p = c * 4;
      const col = wall ? [96, 84, 70, 255] : walk ? [236, 226, 206, 255] : [0, 0, 0, 0];
      img.data[p] = col[0]; img.data[p + 1] = col[1]; img.data[p + 2] = col[2]; img.data[p + 3] = col[3];
    }
    ctx.putImageData(img, 0, 0);
    return cv;
  };
  return g;
}

// Blender (X east, Y north) → the game's (x, z)
export const bl = ([X, Y]) => ({ x: X, z: -Y });

// One interior: its scene, lights and grid. load() is idempotent and shared.
export class Interior {
  constructor(def, { loadModel, environment }) {
    this.def = def;
    this.loadModel = loadModel;
    this.environment = environment;
    this.promise = null;
    this.ready = false;
    this.maps = new Map();
  }
  load() {
    if (this.promise) return this.promise;
    this.promise = (async () => {
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(this.def.sky ?? 0xdfe2e6);
      scene.environment = this.environment;
      scene.environmentIntensity = 0.55;
      scene.add(new THREE.HemisphereLight(0xfff6e8, 0x6d6252, 1.9));
      scene.add(new THREE.AmbientLight(0xffffff, 0.35));
      const key = new THREE.DirectionalLight(0xfff0dc, 0.9);
      key.position.set(30, 60, 40);
      scene.add(key);
      const root = new THREE.Group();
      for (const f of this.def.files) {
        const gltf = await this.loadModel(f);
        root.add(gltf.scene);
      }
      root.traverse(o => {
        if (!o.isMesh) return;
        o.castShadow = false; o.receiveShadow = false;
        // thin parts (glass, banners) modelled single-sided disappear from behind
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of ms) if (m && m.side === THREE.FrontSide && /glass|banner|frost|board|panel|callig/i.test(o.name + m.name)) m.side = THREE.DoubleSide;
      });
      scene.add(root);
      // the game's own additions to the model (e.g. the 文學院's room 108: wenxue.js), before the walls are worked out
      this.prepare?.(root, scene);
      const t0 = performance.now();
      this.grid = buildInteriorGrid(root, { skip: this.def.skip, pass: this.def.pass ?? /door/i, doorways: this.def.doorways ?? [], head: this.def.head ?? HEAD });
      this.gridMs = Math.round(performance.now() - t0);
      // small lights along the rooms (one per 12 m of floor plan), so it is not flat
      const b = this.grid.box;
      for (const lv of this.def.levels) {
        if (lv.lights === false) continue;   // 小夾層只畫小地圖，不另加整排點光
        for (let x = b.min.x + 6; x < b.max.x; x += 14) for (let z = b.min.z + 6; z < b.max.z; z += 14) {
          const L = new THREE.PointLight(0xffe2b8, 6, 13, 1.6);
          L.position.set(x, lv.y + 3.2, z);
          scene.add(L);
        }
      }
      this.scene = scene;
      this.root = root;
      this.ready = true;
      return this;
    })();
    this.promise.catch(() => { this.promise = null; });
    return this.promise;
  }
  levelOf(y) {
    let best = this.def.levels[0], bd = Infinity;
    for (const lv of this.def.levels) { const d = Math.abs(y + 0.5 - lv.y); if (d < bd) { bd = d; best = lv; } }
    return best;
  }
  mapFor(level) {
    if (!this.maps.has(level.y)) this.maps.set(level.y, this.grid.mapImage(level.y));
    return this.maps.get(level.y);
  }
}

// the small map and the big one, inside: the floor the player is on, the way out, the player
export function drawInteriorMap(canvas, { interior, player, big = false, level: shown = null }) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cw = canvas.clientWidth, ch = canvas.clientHeight;
  if (!cw || !ch) return;
  if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  ctx.fillStyle = '#3b3630'; ctx.fillRect(0, 0, cw, ch);
  const g = interior.grid, level = shown ?? interior.levelOf(player.y), img = interior.mapFor(level);
  // the small map follows the player at a fixed scale; the big one fits the whole floor
  let k, ox, oy;
  if (big) {
    k = Math.min(cw / img.width, ch / img.height) * 0.94;
    ox = (cw - img.width * k) / 2; oy = (ch - img.height * k) / 2;
  } else {
    k = 1.6;   // px per cell = 6.4 px per metre
    ox = cw / 2 - (player.x - g.x0) / g.CELL * k; oy = ch / 2 - (player.z - g.z0) / g.CELL * k;
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, ox, oy, img.width * k, img.height * k);
  // the big map is clicked to teleport: screen point → (x, z) on this floor
  canvas.mapAt = (px, py) => ({ x: g.x0 + (px - ox) / k * g.CELL, z: g.z0 + (py - oy) / k * g.CELL, level });
  const X = x => ox + (x - g.x0) / g.CELL * k, Y = z => oy + (z - g.z0) / g.CELL * k;
  // the way out
  const ex = bl(interior.def.inside.exit);
  if (Math.abs(level.y - interior.def.inside.floor) < 2) {
    ctx.fillStyle = '#2f9e6a'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(X(ex.x), Y(ex.z), big ? 8 : 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.font = `600 ${big ? 15 : 11}px "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif`;
  ctx.textAlign = 'left';
  const label = `${interior.def.name} · ${level.name}`, tw = ctx.measureText(label).width;
  ctx.fillStyle = 'rgba(30,26,22,.78)'; ctx.fillRect(4, 3, tw + 10, big ? 26 : 17);
  ctx.fillStyle = '#fff';
  ctx.fillText(label, 9, big ? 22 : 15);
  const px = X(player.x), py = Y(player.z), s = big ? 11 : 7;
  ctx.save(); ctx.translate(px, py); ctx.rotate(-player.face + Math.PI);
  if (interior.levelOf(player.y) !== level) ctx.globalAlpha = 0.35;   // on another floor
  ctx.fillStyle = '#d6332a'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.72, s * 0.75); ctx.lineTo(0, s * 0.35); ctx.lineTo(-s * 0.72, s * 0.75); ctx.closePath();
  ctx.stroke(); ctx.fill(); ctx.restore();
}
