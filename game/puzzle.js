// 文學院的「拼回來」：拼完之前畫成一棟普通的樓，門口有一個發光的拼圖框；在框前按 E 打開拼圖，
// 把碎片拖到對的位置（點一下碎片轉 90°）。學長給的那一塊（大門那一角）不在框裡，要先拿到。
// 拼完，普通的樓淡出、細模從地面往上一層一層長出來。設定在 buildings.js 的 REVEAL。
//
// 這裡只借「築夢拼圖」那種玩法（框裡缺幾塊、拖碎片、點一下轉向、拼完東西出現在場景裡），
// 圖、劇情、名稱都是自己的：拼圖的圖是遊戲載入時從 3D 場景裡對著文學院拍的。
import * as THREE from 'three';
import { localToCampus } from './world.js';

// ---------- the plain building that stands there first ----------

// beige render, two bays by two floors of dark windows (a 6 m × 7.2 m tile)
function wallTexture() {
  const S = 256, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#d8ccb6'; g.fillRect(0, 0, S, S);
  // a little grain so the walls are not flat paint
  const img = g.getImageData(0, 0, S, S), d = img.data;
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * 18; d[i] += n; d[i + 1] += n; d[i + 2] += n * 0.9; }
  g.putImageData(img, 0, 0);
  const px = S / 6, py = S / 7.2;
  for (let f = 0; f < 2; f++) {
    for (let b = 0; b < 2; b++) {
      const x = (b * 3 + 0.65) * px, w = 1.7 * px;
      const y = S - (f * 3.6 + 2.65) * py, h = 1.65 * py;   // canvas y runs down, the wall's v up
      g.fillStyle = '#efe8da'; g.fillRect(x - 3, y - 3, w + 6, h + 6);
      g.fillStyle = '#26303b'; g.fillRect(x, y, w, h);
      g.fillStyle = 'rgba(160,185,210,.18)'; g.fillRect(x + 2, y + 2, w * 0.45, h - 4);
      g.fillStyle = '#efe8da'; g.fillRect(x + w / 2 - 1.5, y, 3, h);
      // floor line
    }
    g.fillStyle = 'rgba(120,105,85,.25)'; g.fillRect(0, S - (f * 3.6) * py - 2, S, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// one box [X0, X1, Y0, Y1, H] in the frame's local coordinates (glTF: x = X, y up, z = −Y),
// four walls with the window tile (u: metres along / 6, v: height / 7.2) and a flat roof
function boxGeometry([x0, x1, y0, y1, h], base = -1) {
  const wall = { p: [], n: [], uv: [] }, roof = { p: [], n: [], uv: [] };
  const quad = (o, a, b, c, d, n, w) => {
    for (const [v, uv] of [[a, [0, a[1]]], [b, [w, b[1]]], [c, [w, c[1]]], [a, [0, a[1]]], [c, [w, c[1]]], [d, [0, d[1]]]]) {
      o.p.push(...v); o.n.push(...n);
      o.uv.push(uv[0] / 6, uv[1] / 7.2);
    }
  };
  const W = x1 - x0, D = y1 - y0;
  quad(wall, [x0, base, -y0], [x1, base, -y0], [x1, h, -y0], [x0, h, -y0], [0, 0, 1], W);   // south
  quad(wall, [x1, base, -y1], [x0, base, -y1], [x0, h, -y1], [x1, h, -y1], [0, 0, -1], W);  // north
  quad(wall, [x1, base, -y0], [x1, base, -y1], [x1, h, -y1], [x1, h, -y0], [1, 0, 0], D);   // east
  quad(wall, [x0, base, -y1], [x0, base, -y0], [x0, h, -y0], [x0, h, -y1], [-1, 0, 0], D);  // west
  quad(roof, [x0, h, -y0], [x1, h, -y0], [x1, h, -y1], [x0, h, -y1], [0, 1, 0], W);
  const geo = o => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2));
    return g;
  };
  return { wall: geo(wall), roof: geo(roof) };
}

export function makePlainBuilding(def, fr) {
  const group = new THREE.Group();
  group.name = `plain:${def.id}`;
  group.rotation.y = THREE.MathUtils.degToRad(fr.deg);
  group.position.set(fr.x, 0, -fr.y);
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTexture(), roughness: 0.92, metalness: 0 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x8d8a84, roughness: 0.95 });
  const slabMat = new THREE.MeshStandardMaterial({ color: 0xcfc6b4, roughness: 0.9 });
  const mats = [wallMat, roofMat, slabMat];
  for (const b of def.blocks) {
    const { wall, roof } = boxGeometry(b);
    group.add(new THREE.Mesh(wall, wallMat), new THREE.Mesh(roof, roofMat));
  }
  if (def.canopy) {
    // a flat concrete canopy over the entrance on two posts: the doorway stays open
    const [x0, x1, y0, y1, h] = def.canopy;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.35, y1 - y0), slabMat);
    slab.position.set((x0 + x1) / 2, h + 0.17, -(y0 + y1) / 2);
    group.add(slab);
    for (const x of [x0 + 0.25, x1 - 0.25]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.35, h, 0.35), slabMat);
      post.position.set(x, h / 2, -(y0 + 0.25));
      group.add(post);
    }
  }
  group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  group.userData.mats = mats;
  return group;
}

// ---------- the photograph the puzzle is cut from ----------
// Taken from the game's own scene at load: the detailed building, from the forecourt.
export function captureShot(renderer, scene, def, fr, groundAt, { show = [], hide = [], W = 1000, H = 600 } = {}) {
  const { eye, look, fov } = def.shot;
  const e = localToCampus(fr, eye[0], eye[1]), l = localToCampus(fr, look[0], look[1]);
  const cam = new THREE.PerspectiveCamera(fov, W / H, 0.5, 2000);
  cam.position.set(e.x, groundAt(e.x, e.z) + eye[2], e.z);
  cam.lookAt(l.x, look[2], l.z);
  const was = [...show, ...hide].map(o => o.visible);
  show.forEach(o => { o.visible = true; });
  hide.forEach(o => { o.visible = false; });
  const size = renderer.getSize(new THREE.Vector2()), pr = renderer.getPixelRatio();
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.render(scene, cam);
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  out.getContext('2d').drawImage(renderer.domElement, 0, 0, W, H);
  renderer.setPixelRatio(pr);
  renderer.setSize(size.x, size.y, false);
  [...show, ...hide].forEach((o, i) => { o.visible = was[i]; });
  return out;
}

// ---------- jigsaw pieces ----------
// The outline of one tab along an edge: t along the edge (0..1), n out of it (in units of the
// shorter side of a piece). A neck, a round head, a neck back.
const TAB = [[0, 0], [0.36, 0], [0.4, 0.02], [0.39, 0.1], [0.35, 0.18], [0.37, 0.26], [0.45, 0.3], [0.55, 0.3], [0.63, 0.26], [0.65, 0.18], [0.61, 0.1], [0.6, 0.02], [0.64, 0], [1, 0]];

// edge from (ax, ay) to (bx, by), its tab out (sign 1), in (−1) or none (0); out = (dy, −dx) for a
// clockwise walk round the piece on a canvas (y down)
function edge(ctx, ax, ay, bx, by, sign, unit) {
  if (!sign) { ctx.lineTo(bx, by); return; }
  const L = Math.hypot(bx - ax, by - ay), dx = (bx - ax) / L, dy = (by - ay) / L, ox = dy, oy = -dx;
  const k = unit / L;   // the tab keeps its size on long and short edges alike
  const pts = TAB.map(([t, n]) => {
    const tt = t === 0 || t === 1 ? t : 0.5 + (t - 0.5) * k * 1.0;
    return [ax + dx * L * tt + ox * n * unit * sign, ay + dy * L * tt + oy * n * unit * sign];
  });
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i], [nx, ny] = pts[i + 1];
    ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
  }
  ctx.lineTo(bx, by);
}

function piecePath(ctx, x, y, w, h, s, unit) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  edge(ctx, x, y, x + w, y, s.top, unit);
  edge(ctx, x + w, y, x + w, y + h, s.right, unit);
  edge(ctx, x + w, y + h, x, y + h, s.bottom, unit);
  edge(ctx, x, y + h, x, y, s.left, unit);
  ctx.closePath();
}

// ---------- the puzzle on screen ----------
// root: the overlay's elements (board, tray, status line). onPlace(n) after each piece, onDone() once.
export class Jigsaw {
  // keys: pieces not in the frame at the start, given later ([{ piece, label }]); give(piece) hands one over
  constructor({ image, cols, rows, preset = [], keys = [], els, onPlace, onDone, onHint }) {
    Object.assign(this, { image, cols, rows, keys, els, onPlace, onDone, onHint });
    this.n = cols * rows;
    this.placed = new Set(preset);
    this.have = new Set();
    this.done = false;
    // which way each inner edge's tab points: h[r][c] under piece (c, r), v[r][c] right of it
    let seed = 1928;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    this.h = Array.from({ length: rows - 1 }, () => Array.from({ length: cols }, () => (rnd() < 0.5 ? 1 : -1)));
    this.v = Array.from({ length: rows }, () => Array.from({ length: cols - 1 }, () => (rnd() < 0.5 ? 1 : -1)));
    // the starting turn of each loose piece (never upright, so turning them is part of it)
    this.turn = Array.from({ length: this.n }, () => 1 + Math.floor(rnd() * 3));
  }
  sides(i) {
    const c = i % this.cols, r = Math.floor(i / this.cols);
    return {
      top: r === 0 ? 0 : -this.h[r - 1][c],
      bottom: r === this.rows - 1 ? 0 : this.h[r][c],
      left: c === 0 ? 0 : -this.v[r][c - 1],
      right: c === this.cols - 1 ? 0 : this.v[r][c],
    };
  }
  get remaining() { return this.n - this.placed.size; }
  give(piece) { this.have.add(piece); }
  isKey(i) { return this.keys.some(k => k.piece === i); }
  // the keys still out of reach (not given, not placed)
  get missing() { return this.keys.filter(k => !this.have.has(k.piece) && !this.placed.has(k.piece)); }
  // the board's picture now: placed pieces over brown card, the empty places outlined
  drawBoard(canvas, { blank = '#b98d57', line = 'rgba(70,45,15,.55)' } = {}) {
    const W = canvas.width, H = canvas.height, w = W / this.cols, h = H / this.rows, unit = Math.min(w, h);
    const g = canvas.getContext('2d');
    g.fillStyle = blank; g.fillRect(0, 0, W, H);
    // card texture: faint diagonal fibres
    g.strokeStyle = 'rgba(255,240,210,.08)'; g.lineWidth = 2;
    for (let x = -H; x < W; x += 9) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + H, H); g.stroke(); }
    for (let i = 0; i < this.n; i++) {
      const c = i % this.cols, r = Math.floor(i / this.cols);
      g.save();
      piecePath(g, c * w, r * h, w, h, this.sides(i), unit);
      if (this.placed.has(i)) {
        g.clip();
        g.drawImage(this.image, 0, 0, W, H);
        g.restore();
        g.save();
        piecePath(g, c * w, r * h, w, h, this.sides(i), unit);
        g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 1.2; g.stroke();
      } else {
        g.strokeStyle = line; g.lineWidth = 1.5; g.setLineDash([5, 4]); g.stroke();
      }
      g.restore();
    }
  }
  // one piece drawn on its own canvas, with room round it for the tabs
  pieceCanvas(i, w, h) {
    const unit = Math.min(w, h), m = Math.ceil(unit * 0.34), pr = Math.min(2, window.devicePixelRatio || 1);
    const c = i % this.cols, r = Math.floor(i / this.cols);
    const cv = document.createElement('canvas');
    cv.width = Math.round((w + 2 * m) * pr); cv.height = Math.round((h + 2 * m) * pr);
    cv.style.width = `${w + 2 * m}px`; cv.style.height = `${h + 2 * m}px`;
    const g = cv.getContext('2d');
    g.scale(pr, pr);
    g.save();
    piecePath(g, m, m, w, h, this.sides(i), unit);
    g.clip();
    g.drawImage(this.image, m - c * w, m - r * h, w * this.cols, h * this.rows);
    g.restore();
    piecePath(g, m, m, w, h, this.sides(i), unit);
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1.6; g.stroke();
    return { cv, m };
  }

  // ---- the overlay ----
  open() {
    const { board, tray } = this.els;
    this.done = this.remaining === 0;
    // the board's size: as big as fits beside the tray
    const maxW = Math.min(820, innerWidth - 300), maxH = innerHeight - 190;
    const ar = this.image.width / this.image.height;
    let BW = maxW, BH = BW / ar;
    if (BH > maxH) { BH = maxH; BW = BH * ar; }
    BW = Math.max(300, Math.round(BW)); BH = Math.round(BW / ar);
    this.BW = BW; this.BH = BH;
    board.style.width = `${BW}px`; board.style.height = `${BH}px`;
    board.innerHTML = '';
    const back = document.createElement('canvas');
    const pr = Math.min(2, window.devicePixelRatio || 1);
    back.width = Math.round(BW * pr); back.height = Math.round(BH * pr);
    back.style.width = `${BW}px`; back.style.height = `${BH}px`;
    back.className = 'jig-back';
    board.append(back);
    this.back = back;
    this.drawBoard(back);
    this.fillTray();
  }
  fillTray() {
    const { tray } = this.els;
    tray.innerHTML = '';
    const w = this.BW / this.cols, h = this.BH / this.rows;
    const loose = [...Array(this.n).keys()].filter(i => !this.placed.has(i) && (!this.isKey(i) || this.have.has(i)));
    // the pieces they were given go first in the tray, so they are easy to find
    loose.sort((a, b) => this.isKey(b) - this.isKey(a));
    const scale = Math.min(1, 118 / (Math.max(w, h) * 1.68));
    for (const i of loose) {
      const slot = document.createElement('div');
      const key = this.keys.find(k => k.piece === i);
      slot.className = 'jig-slot' + (key ? ' key' : '');
      const { cv, m } = this.pieceCanvas(i, w, h);
      cv.className = 'jig-piece';
      cv.style.width = `${(w + 2 * m) * scale}px`; cv.style.height = `${(h + 2 * m) * scale}px`;
      cv.style.transform = `rotate(${this.turn[i] * 90}deg)`;
      slot.style.width = `${(w + 2 * m) * scale + 8}px`;
      slot.style.height = `${(h + 2 * m) * scale + 8}px`;
      slot.append(cv);
      if (key) { const tag = document.createElement('small'); tag.textContent = key.label; slot.append(tag); }
      this.dragSetup(slot, cv, i, w, h, m, scale);
      tray.append(slot);
    }
    const miss = this.missing, where = miss.map(k => k.hint).join('；');
    this.els.status.textContent = this.done ? '拼好了！'
      : !loose.length ? `還少 ${miss.length} 塊：${where}`
        : `還有 ${this.remaining} 塊。拖到框裡對的位置，點一下碎片可以轉 90°。` + (miss.length ? `（還有 ${miss.length} 塊不在這裡：${where}）` : '');
  }
  dragSetup(slot, cv, i, w, h, m, scale) {
    cv.addEventListener('pointerdown', e => {
      if (this.done) return;
      e.preventDefault();
      const start = { x: e.clientX, y: e.clientY };
      let ghost = null;
      const move = ev => {
        if (!ghost && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 6) return;
        if (!ghost) {
          ghost = cv.cloneNode(false);
          ghost.getContext('2d').drawImage(cv, 0, 0);
          ghost.className = 'jig-ghost';
          ghost.style.width = `${w + 2 * m}px`; ghost.style.height = `${h + 2 * m}px`;
          ghost.style.transform = `rotate(${this.turn[i] * 90}deg)`;
          document.body.append(ghost);
          cv.style.visibility = 'hidden';
        }
        ghost.style.left = `${ev.clientX - (w / 2 + m)}px`;
        ghost.style.top = `${ev.clientY - (h / 2 + m)}px`;
      };
      const up = ev => {
        removeEventListener('pointermove', move);
        removeEventListener('pointerup', up);
        removeEventListener('pointercancel', up);
        if (!ghost) {   // a click: turn it
          this.turn[i] = (this.turn[i] + 1) % 4;
          cv.style.transform = `rotate(${this.turn[i] * 90}deg)`;
          return;
        }
        ghost.remove();
        cv.style.visibility = '';
        this.drop(i, ev.clientX, ev.clientY);
      };
      addEventListener('pointermove', move);
      addEventListener('pointerup', up);
      addEventListener('pointercancel', up);
    });
  }
  // where the piece's centre was let go: close enough to its own place, and upright, and it stays
  drop(i, x, y) {
    const r = this.back.getBoundingClientRect();
    const w = this.BW / this.cols, h = this.BH / this.rows;
    const c = i % this.cols, row = Math.floor(i / this.cols);
    const cx = r.left + (c + 0.5) * w, cy = r.top + (row + 0.5) * h;
    const near = Math.hypot(x - cx, y - cy) < Math.min(w, h) * 0.42;
    if (!near) {
      const inside = x > r.left && x < r.right && y > r.top && y < r.bottom;
      if (inside) this.onHint?.('位置不對，再找找看。');
      return;
    }
    if (this.turn[i] % 4 !== 0) { this.onHint?.('位置對了，方向不對：點一下碎片轉一轉再放。'); return; }
    this.place(i);
  }
  place(i) {
    this.placed.add(i);
    this.drawBoard(this.back);
    this.back.classList.remove('flash'); void this.back.offsetWidth; this.back.classList.add('flash');
    if (this.remaining === 0) this.done = true;
    this.fillTray();
    this.onPlace?.(i);
    if (this.done) this.onDone?.();
  }
}

// ---------- the frame in front of the building ----------
export function makeBoard(def, fr, groundAt) {
  const [W, H] = def.board.size, lift = def.board.lift;
  const at = localToCampus(fr, def.board.at[0], def.board.at[1]);
  const y0 = groundAt(at.x, at.z);
  const group = new THREE.Group();
  group.name = `board:${def.id}`;
  group.position.set(at.x, y0, at.z);
  // the frame's face: def.board.face in local (X, Y), turned into the campus
  const t = THREE.MathUtils.degToRad(fr.deg), [fx, fy] = def.board.face;
  const dx = fx * Math.cos(t) - fy * Math.sin(t), dz = -(fx * Math.sin(t) + fy * Math.cos(t));
  group.rotation.y = Math.atan2(dx, dz);
  const float = new THREE.Group();
  group.add(float);
  const canvas = document.createElement('canvas');
  canvas.width = 640; canvas.height = Math.round(640 * H / W);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  face.position.set(0, lift + H / 2, 0.03);
  const back = new THREE.Mesh(new THREE.BoxGeometry(W + 0.36, H + 0.36, 0.08), new THREE.MeshStandardMaterial({ color: 0x23324a, roughness: 0.5, metalness: 0.3 }));
  back.position.set(0, lift + H / 2, -0.03);
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xffd36a, emissive: 0xffb020, emissiveIntensity: 0.9, roughness: 0.35, metalness: 0.4 });
  const bar = (w, h, x, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), goldMat); m.position.set(x, lift + y, 0.04); return m; };
  const fw = 0.09;
  float.add(face, back,
    bar(W + 0.36, fw, 0, H + 0.14), bar(W + 0.36, fw, 0, -0.14),
    bar(fw, H + 0.36, -W / 2 - 0.14, H / 2), bar(fw, H + 0.36, W / 2 + 0.14, H / 2));
  // a soft glow behind it, and a ring on the ground under it
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(W + 2.2, H + 2.2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { t: { value: 0 }, k: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float t; uniform float k; varying vec2 vUv;
      void main(){ vec2 d = abs(vUv - 0.5) * 2.0; float e = max(d.x, d.y);
      float a = smoothstep(1.0, 0.72, e) * smoothstep(0.55, 0.8, e) * (0.55 + 0.25 * sin(t * 2.2)) * k;
      gl_FragColor = vec4(vec3(1.0, 0.78, 0.35) * a, a); }`,
  }));
  glow.position.set(0, lift + H / 2, -0.08);
  float.add(glow);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.75, 48), new THREE.MeshBasicMaterial({ color: 0xffc23d, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06;
  group.add(ring);
  group.traverse(o => { if (o.isMesh && o !== glow && o !== ring) o.castShadow = true; });
  let time = 0;
  return {
    group, canvas, x: at.x, z: at.z, y: y0 + lift + H + 0.4,
    // where the frame faces (to stand in front of it)
    face: { x: dx, z: dz },
    redraw(fn) { fn(canvas); tex.needsUpdate = true; },
    tick(dt, active = true) {
      time += dt;
      float.position.y = Math.sin(time * 1.3) * 0.06;
      glow.material.uniforms.t.value = time;
      glow.material.uniforms.k.value = active ? 1 : 0.35;
      ring.visible = active;
      const s = 1 + 0.05 * Math.sin(time * 3); ring.scale.set(s, s, s);
    },
  };
}

// ---------- the reveal ----------
// The plain building fades and sinks; the real one grows from the ground up (a clipping plane
// rising through it); gold sparks drift up off the walls. tick(dt) returns false when it is over.
export function startReveal({ scene, plain, held, blocks, fr, height = 18 }) {
  const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), -1.5);
  const mats = new Set();
  for (const m of held) {
    m.visible = true;
    for (const mat of [m.material].flat()) { mats.add(mat); mat.clippingPlanes = [plane]; mat.clipShadows = true; mat.needsUpdate = true; }
  }
  // sparks along the walls of the plain blocks
  const N = 420, pos = new Float32Array(N * 3), vel = new Float32Array(N);
  for (let k = 0; k < N; k++) {
    const b = blocks[k % blocks.length];
    const side = Math.random() < 0.5;
    const X = side ? b[0] + Math.random() * (b[1] - b[0]) : (Math.random() < 0.5 ? b[0] : b[1]);
    const Y = side ? (Math.random() < 0.5 ? b[2] : b[3]) : b[2] + Math.random() * (b[3] - b[2]);
    const p = localToCampus(fr, X, Y);
    pos.set([p.x, Math.random() * 3, p.z], k * 3);
    vel[k] = 1.5 + Math.random() * 3;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const sparks = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffd36a, size: 0.35, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  sparks.frustumCulled = false;
  scene.add(sparks);
  for (const m of plain.userData.mats) { m.transparent = true; m.needsUpdate = true; }
  let t = 0;
  const y0 = plain.position.y;
  return function tick(dt) {
    t += dt;
    // plain: fade out over 1.6 s, sinking a little
    const f = Math.min(1, t / 1.6);
    for (const m of plain.userData.mats) m.opacity = 1 - f;
    plain.position.y = y0 - f * f * 2;
    plain.visible = f < 1;
    // real: from the ground up over 2.8 s, starting at 0.3 s
    const g = THREE.MathUtils.clamp((t - 0.3) / 2.8, 0, 1);
    plane.constant = -1.5 + (height + 1.5) * (1 - (1 - g) * (1 - g));
    // sparks rise and fade
    const a = geo.attributes.position;
    for (let k = 0; k < N; k++) a.array[k * 3 + 1] += vel[k] * dt;
    a.needsUpdate = true;
    sparks.material.opacity = Math.max(0, 1 - t / 3.6);
    if (t < 3.7) return true;
    for (const mat of mats) { mat.clippingPlanes = null; mat.needsUpdate = true; }
    scene.remove(sparks); geo.dispose(); sparks.material.dispose();
    plain.position.y = y0;
    for (const m of plain.userData.mats) { m.opacity = 1; m.transparent = false; m.needsUpdate = true; }
    return false;
  };
}
