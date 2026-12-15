// 校史館（舊總圖）二樓閱覽室：學長、文昌位、奇跡典籍，和翻開典籍後回到的「過去」。
//
// 過去不是另一個模型：同一個室內場景，把現代展品藏起來（buildings.js HISTORY.past.hide），換上程式
// 做的長桌、木椅、書架、出納台，再把通往前棟的拱門和玻璃門封起來（過去只有二樓）。碰撞照樣從
// 看得到的三角面算（interiors.js backgroundGrid 的 visibleOnly），進館後分批預算兩種書架狀態。
//
// 座標：HISTORY 裡都是校史館室內 GLB 的 Blender X 東、Y 北（bl() 換成場景的 x, z）；高度從二樓
// 地板 HISTORY.floor 起算。
import { buildStack, dressBook, bookMaterial, pagePrint } from './stack.js';
import { seniorModel, womanModel } from './characters.js';
import { mezzanine } from './mezzanine.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bl, backgroundGrid } from './interiors.js';
import { makePerson, animatePerson } from './player.js';

// ---------- people ----------
// the 學長, with a book in his right hand (in the past he holds it up, pretending to read)
export function makeSenior() {
  const p = seniorModel();
  const book = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.23, 0.035), new THREE.MeshStandardMaterial({ color: 0x7a2e24, roughness: 0.7 }));
  book.position.set(-0.02, -0.6, 0.06);
  book.rotation.set(0.25, 0, 0);
  p.userData.arms[1].add(book);
  p.userData.book = book;
  book.visible = false;
  return p;
}
// a student of his time: white blouse, dark skirt, hair to the shoulders
export function makeWoman() {
  const p = womanModel();
  const notebook = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.015, 0.27), new THREE.MeshStandardMaterial({ color: 0xece4cf }));
  notebook.visible = false;
  p.add(notebook);
  p.userData.notebook = notebook;
  return p;
}
// sitting at a table (chair seat about 0.45 m up), arms on the table
export function sit(p, on) {
  const { legs, arms, skirt } = p.userData;
  for (const l of legs) l.rotation.x = on ? -1.45 : 0;
  for (const k of p.userData.knees ?? []) k.rotation.x = on ? 1.45 : 0;
  for (const a of arms) a.rotation.x = on ? -1.05 : 0;
  if (skirt) { skirt.rotation.x = on ? -0.9 : 0; skirt.position.set(0, on ? 0.82 : 0.74, on ? 0.18 : 0); skirt.scale.set(1, on ? 0.9 : 1, 1); }
  p.userData.notebook.visible = on;
  p.userData.notebook.position.set(0, 0.78 + 0.38, 0.42);
}

// ---------- the past's furniture ----------
const W = (c, r = 0.7) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
function box(list, X0, X1, Y0, Y1, h0, h1, F, color = null) {
  const g = new THREE.BoxGeometry(Math.abs(X1 - X0), h1 - h0, Math.abs(Y1 - Y0));
  g.translate((X0 + X1) / 2, F + (h0 + h1) / 2, -(Y0 + Y1) / 2);
  if (color) {
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  }
  list.push(g);
}
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const BOOKS = [0x6e2a22, 0x2d4a3a, 0x24364f, 0x7b5a2a, 0x4a2b3e, 0x8b7a5a, 0x3b3b36, 0x9a4a2a, 0x5d6b4a, 0xb8a27a];

export function buildPastRoom(cfg) {
  const F = cfg.floor, P = cfg.past;
  const wood = [], light = [], top = [], green = [], glow = [], books = [], seal = [], brass = [];
  // long reading tables: a low board down the middle and two individual brass reading lamps, chairs both sides
  for (const [cx, y0, y1] of P.tables) {
    box(top, cx - 0.6, cx + 0.6, y0, y1, 0.72, 0.77, F);
    for (const sx of [-0.52, 0.52]) for (const sy of [y0 + 0.08, y1 - 0.08]) box(wood, cx + sx - 0.04, cx + sx + 0.04, sy - 0.04, sy + 0.04, 0, 0.72, F);
    box(wood, cx - 0.5, cx + 0.5, y0 + 0.1, y1 - 0.1, 0.6, 0.66, F);   // apron
    box(wood, cx - 0.02, cx + 0.02, y0 + 0.05, y1 - 0.05, 0.77, 1.22, F);   // the middle board
    for (const fraction of [.25,.75]) {
      const z = -(y0 + (y1-y0)*fraction);
      brass.push(new THREE.CylinderGeometry(.012,.012,.28,6).translate(cx,F+1.36,z));
      brass.push(new THREE.CylinderGeometry(.045,.055,.022,10).translate(cx,F+1.231,z));
      green.push(new THREE.CylinderGeometry(.05,.17,.13,10,1,true).translate(cx,F+1.485,z));
      green.push(new THREE.CylinderGeometry(.05,.05,.004,10).translate(cx,F+1.55,z));
      glow.push(new THREE.CylinderGeometry(.151,.157,.006,10).translate(cx,F+1.425,z));
    }
    for (const s of [-1, 1]) {
      for (let y = y0 + 0.42; y < y1 - 0.25; y += 0.8) {
        const x = cx + s * 0.86;
        box(light, x - 0.21, x + 0.21, y - 0.21, y + 0.21, 0.42, 0.47, F);   // seat
        const bx = x + s * 0.19;
        box(light, bx - 0.02, bx + 0.02, y - 0.2, y + 0.2, 0.47, 0.92, F);    // back
        for (const lx of [-0.17, 0.17]) for (const ly of [-0.17, 0.17]) box(wood, x + lx - 0.02, x + lx + 0.02, y + ly - 0.02, y + ly + 0.02, 0, 0.42, F);
      }
    }
  }
  // bookshelves: a dark body with books standing on each shelf, on the faces one can reach
  const r = rng(1931);
  for (const [X0, X1, Y0, Y1, H] of P.shelves) {
    const alongX = X1 - X0 > Y1 - Y0;
    const single = (alongX ? Y1 - Y0 : X1 - X0) < 0.7;   // against a wall: books on the room side only
    box(wood, X0, X1, Y0, Y1, 0, 0.08, F);
    box(wood, X0, X1, Y0, Y1, H - 0.05, H, F);
    const ends = alongX ? [[X0, X0 + 0.04], [X1 - 0.04, X1]] : [[Y0, Y0 + 0.04], [Y1 - 0.04, Y1]];
    for (const [a, b] of ends) alongX ? box(wood, a, b, Y0, Y1, 0, H, F) : box(wood, X0, X1, a, b, 0, H, F);
    const mid = alongX ? (Y0 + Y1) / 2 : (X0 + X1) / 2;
    if (single) alongX ? box(wood, X0, X1, Y0, Y0 + 0.04, 0, H, F) : box(wood, X0, X0 + 0.04, Y0, Y1, 0, H, F);
    else alongX ? box(wood, X0, X1, mid - 0.02, mid + 0.02, 0, H, F) : box(wood, mid - 0.02, mid + 0.02, Y0, Y1, 0, H, F);
    const faces = single ? [alongX ? Y1 : X1] : [alongX ? Y0 : X0, alongX ? Y1 : X1];
    const len0 = alongX ? X0 + 0.05 : Y0 + 0.05, len1 = alongX ? X1 - 0.05 : Y1 - 0.05;
    for (let h = 0.08; h + 0.3 < H; h += 0.34) {
      alongX ? box(wood, X0, X1, Y0, Y1, h - 0.02, h, F) : box(wood, X0, X1, Y0, Y1, h - 0.02, h, F);
      for (const f of faces) {
        const inward = f === (alongX ? Y0 : X0) ? 1 : -1;
        for (let t = len0; t < len1 - 0.04;) {
          const w = 0.03 + r() * 0.045, hh = 0.19 + r() * 0.1, d = 0.17 + r() * 0.05;
          if (r() < 0.06) { t += w; continue; }   // a gap where one is out
          const a = f + inward * 0.01, b = f + inward * (0.01 + d);
          const c = BOOKS[Math.floor(r() * BOOKS.length)];
          if (alongX) box(books, t, t + w, Math.min(a, b), Math.max(a, b), h, h + hh, F, c);
          else box(books, Math.min(a, b), Math.max(a, b), t, t + w, h, h + hh, F, c);
          dressBook(books.at(-1), alongX ? (inward > 0 ? 4 : 5) : (inward > 0 ? 1 : 0), books.length);
          t += w + 0.003;
        }
      }
    }
  }
  // the lending desk in the middle (where the round exhibit stands now), a card catalogue by it
  if (P.desk) {
    const [X0, X1, Y0, Y1] = P.desk;
    box(wood, X0, X1, Y0, Y1, 0, 1.0, F);
    box(top, X0 - 0.05, X1 + 0.05, Y0 - 0.05, Y1 + 0.05, 1.0, 1.05, F);
    box(light, X0 + 0.4, X0 + 1.4, Y1 + 0.8, Y1 + 1.3, 0, 1.3, F);   // catalogue
    for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) box(brass, X0 + 0.45 + i * 0.24, X0 + 0.6 + i * 0.24, Y1 + 1.3, Y1 + 1.31, 0.15 + j * 0.24, 0.2 + j * 0.24, F);
  }
  // the ways out to the front building, shut: wooden doors in the arches, the glass door locked separately
  for (const [X0, X1, Y0, Y1] of P.seals) {
    box(seal, X0, X1, Y0, Y1, 0, 2.6, F);
    box(brass, (X0 + X1) / 2 - 0.05, (X0 + X1) / 2 + 0.05, Y1, Y1 + 0.05, 1.0, 1.1, F);
  }

  const g = new THREE.Group();
  g.name = 'PastRoom';
  const add = (list, mat, name) => {
    if (!list.length) return;
    const m = new THREE.Mesh(mergeGeometries(list), mat);
    m.name = name;
    g.add(m);
  };
  add(wood, W(0x4a2f1d, 0.65), 'past_wood');
  add(light, W(0x7a5132, 0.6), 'past_chairs');
  add(top, W(0x5e3c22, 0.45), 'past_tops');
  add(green, new THREE.MeshStandardMaterial({color:0x31844a,emissive:0x39a250,emissiveIntensity:.48,side:THREE.DoubleSide}), 'past_lamps');
  add(glow, new THREE.MeshBasicMaterial({ color: 0xffe2a0, toneMapped: false }), 'past_lamp_glow');
  add(books, bookMaterial(), 'past_books');
  add(seal, W(0x3f2718, 0.55), 'PastSeal');
  add(brass, W(0xb08d4a, 0.35), 'past_brass');
  // warm light over the tables
  for (const [cx, y0, y1] of P.tables) {
    const L = new THREE.PointLight(0xffd59a, 1.6, 5, 1.8);
    const p = bl([cx, (y0 + y1) / 2]);
    L.position.set(p.x, F + 1.1, p.z);
    g.add(L);
  }
  return g;
}

// ---------- the 奇跡典籍: an open book that floats over the end of the shelf ----------
export function makeBook(cfg) {
  const p = bl(cfg.book.at), y = cfg.floor;
  const g = new THREE.Group();
  g.position.set(p.x, y, p.z);
  const holder = new THREE.Group();
  holder.position.y = 1.45;
  const page = new THREE.MeshStandardMaterial({ color: 0xfff2cf, emissive: 0xffc860, emissiveIntensity: 0.55, side: THREE.DoubleSide });
  const cover = new THREE.MeshStandardMaterial({ color: 0x6b2318, roughness: 0.5, emissive: 0x3a0d05, emissiveIntensity: 0.4 });
  for (const s of [-1, 1]) {
    const half = new THREE.Group();
    half.rotation.z = s * 0.32;
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.012, 0.27), cover);
    c.position.x = s * 0.1;
    const pg = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.025, 0.25), page);
    pg.position.set(s * 0.1, 0.018, 0);
    half.add(c, pg);
    pagePrint(half,s*.1,.031,0,.175,.24);
    const ribbon = new THREE.Mesh(new THREE.BoxGeometry(.013,.002,.285),cover);
    ribbon.position.set(s*.03,.033,.03); half.add(ribbon);
    holder.add(half);
  }
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 40), new THREE.MeshBasicMaterial({ color: 0xffc23d, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03;
  // sparks around it
  const n = 40, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, rr = 0.2 + Math.random() * 0.35; pos[i * 3] = Math.cos(a) * rr; pos[i * 3 + 1] = Math.random() * 0.9; pos[i * 3 + 2] = Math.sin(a) * rr; }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const sparks = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xffd36a, size: 0.05, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }));
  sparks.position.y = 0.9;
  const glowL = new THREE.PointLight(0xffc860, 2.5, 4, 1.6);
  glowL.position.y = 1.5;
  g.add(holder, ring, sparks, glowL);
  return {
    group: g, x: p.x, z: p.z, y,
    tick(dt, t) {
      holder.rotation.y += dt * 0.8;
      holder.position.y = 1.45 + Math.sin(t * 2) * 0.05;
      const a = sparks.geometry.attributes.position;
      for (let i = 0; i < n; i++) { let v = a.getY(i) + dt * 0.35; if (v > 0.9) v = 0; a.setY(i, v); }
      a.needsUpdate = true;
      ring.material.opacity = 0.55 + Math.sin(t * 3) * 0.2;
    },
  };
}

// ---------- the room in either time ----------
export class HistoryRoom {
  constructor(I, cfg) {
    this.I = I; this.cfg = cfg; this.era = 'now';
    const F = this.F = cfg.floor;
    // what the past hides: the present's exhibits
    this.modern = [];
    I.root.traverse(o => { if (o.isMesh && cfg.past.hide.test(o.name + ' ' + (o.parent?.name ?? ''))) this.modern.push(o); });
    this.past = buildPastRoom(cfg);
    this.stack = buildStack(F);
    this.past.add(this.stack.root);
    this.past.visible = false;
    I.root.add(this.past);
    this.gate = mezzanine(I);
    this.gridNow = I.grid; this.mapsNow = I.maps;
    this.gridPast = null; this.mapsPast = new Map();
    this.book = makeBook(cfg);
    I.scene.add(this.book.group);
    // the 學長 (both times) and her (the past only)
    this.senior = makeSenior();
    I.scene.add(this.senior);
    this.placeSenior(cfg.senior);
    this.woman = makeWoman();
    this.woman.visible = false;
    I.scene.add(this.woman);
    // the others reading in his time (only there)
    this.extras = new THREE.Group();
    this.extras.visible = false;
    const shirts = [0xf2efe6, 0xdfe3e8, 0xf0ead8];
    for (const [ti, side, k, kind] of cfg.past.extras ?? []) {
      const [cx, y0] = cfg.past.tables[ti];
      const q = kind === 'f' ? makeWoman() : makePerson({ shirt: shirts[k % 3], pants: 0x3a3a3a, hair: 0x15120f, shoes: 0x222222, bag: null, glasses: k % 2 === 1 });
      if (!q.userData.notebook) { const nb = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.015, 0.27), new THREE.MeshStandardMaterial({ color: 0xece4cf })); q.add(nb); q.userData.notebook = nb; }
      const at = bl([cx + side * 0.86, y0 + 0.42 + k * 0.8]);
      q.position.set(at.x, F - 0.38, at.z);
      q.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      sit(q, true);
      this.extras.add(q);
    }
    I.scene.add(this.extras);
    this.resetWoman();
    this.bg = I.scene.background.clone();
    this.t = 0;
  }
  placeSenior(at) {
    const p = bl(at);
    this.senior.position.set(p.x, this.F, p.z);
    this.seniorAt = { x: p.x, z: p.z };
  }
  resetWoman() {
    const s = bl(this.cfg.woman.seat);
    this.woman.position.set(s.x, this.F - 0.38, s.z);
    this.woman.rotation.y = -Math.PI / 2;   // facing west, to the table
    sit(this.woman, true);
    this.walk = null;
    this.womanState = 'seat';
  }
  // she gets up and goes to the other shelf
  leave() {
    if (this.womanState !== 'seat') return;
    sit(this.woman, false);
    this.woman.position.y = this.F;
    this.walk = { pts: this.cfg.woman.path.map(bl), k: 0, phase: 0, wait: 0.8 };
    this.womanState = 'walking';
  }
  get womanPos() { return this.woman.position; }
  resetStack() {
    this.hinted=false;
    this.stack.pose(0);
    this.gridPast = null;
    this.mapsPast.clear();
  }
  // Cache both footprints. Only the snapshot step changes visibility, never across a frame.
  prepareGrid(raised = false) {
    const key = raised ? 'upright' : 'fallen';
    if (this[key]) return this[key];
    const I = this.I;
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(1.88, raised ? 1.9 : .75, raised ? .41 : 2.32));
    proxy.position.set(-159.25, this.F + (raised ? .95 : .375), raised ? -191.59 : -192.53);
    const saved = [...this.modern, this.past, this.stack.root].map(o => [o,o.visible]);
    for (const o of this.modern) o.visible=false;
    this.past.visible=true;
    this.stack.root.visible=false;
    this.past.add(proxy);
    try {
      this[key] = backgroundGrid(I.root, { skip:I.def.skip, pass:I.def.pass ?? /door/i, head:I.def.head, visibleOnly:true })
        .then(grid => { this.gate.guard(grid); return grid; })
        .catch(err => { this[key]=null; throw err; });
      return this[key];
    } finally {
      this.past.remove(proxy);
      proxy.geometry.dispose(); proxy.material.dispose();
      for (const [o,v] of saved) o.visible=v;
    }
  }
  async updatePastGrid() {
    const raised=this.stack.progress===1;
    const grid=await this.prepareGrid(raised);
    if (raised !== (this.stack.progress===1) || this.gridPast===grid) return;
    this.mapsPast.clear();
    this.gridPast=grid;
    if (this.era==='past') this.I.grid=grid;
  }
  reachShelf() {
    const p=bl(this.cfg.woman.shelf);
    sit(this.woman,false);
    this.walk=null;
    this.womanState='shelf';
    this.woman.position.set(p.x,this.F,p.z+.095);
    this.woman.rotation.y=0;
    animatePerson(this.woman,0,0,0);
    this.woman.userData.arms[1].rotation.x=-1.16;
  }
  setEra(era) {
    if (era === this.era) return;
    const I = this.I, past = era === 'past';
    this.gate.reset(past);
    for (const m of this.modern) m.visible = !past;
    this.past.visible = past;
    this.woman.visible = past;
    this.extras.visible = past;
    this.senior.userData.book.visible = past;

    if (!past && this.stack.progress < 1) this.stack.pose(0);
    I.grid = past ? this.gridPast : this.gridNow;
    I.maps = past ? this.mapsPast : this.mapsNow;
    I.scene.background = past ? new THREE.Color(0xd9c7a4) : this.bg;
    if (past) this.resetWoman();
    this.era = era;
  }
  // a frame: the book turns, she walks, the 學長 watches her (past) or turns to the player (now)
  tick(dt, player, { lookAtPlayer = true } = {}) {
    this.gate.tick(dt);
    this.t += dt;
    if (this.book.group.visible) this.book.tick(dt, this.t);
    const s = this.senior;
    let want;
    if (this.era === 'past' && this.woman.visible) {
      want = Math.atan2(this.woman.position.x - s.position.x, this.woman.position.z - s.position.z);
      const a = s.userData.arms[1];
      a.rotation.x = -1.05; a.rotation.z = 0.25;
      s.userData.head.rotation.y = Math.sin(this.t * 0.5) * 0.06;
    } else {
      const dx = player.x - s.position.x, dz = player.z - s.position.z;
      want = lookAtPlayer && Math.hypot(dx, dz) < 9 ? Math.atan2(dx, dz) : s.rotation.y;
      s.userData.arms[1].rotation.z = 0.07;
      s.userData.head.rotation.y = Math.sin(this.t * 0.7) * 0.15;
    }
    let diff = want - s.rotation.y; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    s.rotation.y += diff * Math.min(1, dt * 3);
    if (this.era !== 'past') animatePerson(s, 0, 0, 0.02 + Math.sin(this.t * 1.6) * 0.015);
    // her walk to the shelf
    const w = this.walk;
    if (w) {
      if (w.wait > 0) { w.wait -= dt; return; }
      const p = this.woman.position, to = w.pts[w.k];
      const dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz), v = 1.05 * dt;
      if (d < v) {
        p.x = to.x; p.z = to.z; w.k++;
        if (w.k >= w.pts.length) {
          this.reachShelf();
          return;
        }
      } else { p.x += dx / d * v; p.z += dz / d * v; }
      let a = Math.atan2(dx, dz) - this.woman.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a));
      this.woman.rotation.y += a * Math.min(1, dt * 6);
      w.phase += dt * 7.5;
      animatePerson(this.woman, w.phase, 0.7, 0);
    }
  }
}
