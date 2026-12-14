// Getting the player to the bell: a route found on the walk grid, gold arrows on the ground
// along it, a pillar of light over the bell, a distance read-out, an arrow at the screen edge
// when the bell is out of view, and the map.
import * as THREE from 'three';
import { AREA } from './world.js';

const GOLD = new THREE.Color(0xffc23d);

// ---------- route finding: A* on the 1 m grid ----------
const ROAD_COST = 0.6;   // a metre of road counts as 0.6 m: the player moves faster there
const SPAN = 40;         // the route smoother looks this many metres ahead at most
const PARTLY_COST = 2;   // a partly blocked metre (beside a trunk, say) counts as 2 m more: go round it when that is not far

const BUFFERS = new WeakMap();

export function findPath(coarse, from, goal, goalRadius) {
  const { W, H, cells, road, corner, clear, origin=AREA } = coarse;
  const idx = (i, j) => j * W + i;
  const toCell = p => [Math.floor(p.x - origin.x0), Math.floor(p.z - origin.z0)];
  // 0 clean, 1 partly blocked, 2 closed (see buildGrid)
  const open = (i, j) => i >= 0 && j >= 0 && i < W && j < H && cells[idx(i, j)] < 2;
  let [si, sj] = toCell(from);
  if (!open(si, sj)) {
    // stood in a closed metre (beside a trunk, say): start from the nearest open one
    let best = null;
    for (let r = 1; r < 6 && !best; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (open(si + di, sj + dj) && (!best || di * di + dj * dj < best[2])) best = [si + di, sj + dj, di * di + dj * dj];
    }
    if (!best) return null;
    [si, sj] = best;
  }
  const gi = goal.x - origin.x0, gj = goal.z - origin.z0;
  const N = W * H;
  // the work arrays are kept between searches (the guide searches about once a second)
  let buf = BUFFERS.get(coarse);
  if (!buf) BUFFERS.set(coarse, buf = { g: new Float32Array(N), came: new Int32Array(N), closed: new Uint8Array(N) });
  const { g, came, closed } = buf;
  g.fill(Infinity); came.fill(-1); closed.fill(0);
  // the estimate of what is left must never be more than it could cost, or A* stops looking for
  // the road: so it assumes the rest of the way is all road
  const cheapest = road ? ROAD_COST : 1;
  const h = (i, j) => { const d = Math.hypot(i + 0.5 - gi, j + 0.5 - gj) - goalRadius; return d > 0 ? d * cheapest : 0; };
  // a binary heap of (f, cell) in two plain arrays
  const hf = [], hk = [];
  const push = (f, k) => {
    let n = hf.length; hf.push(f); hk.push(k);
    while (n > 0) {
      const p = (n - 1) >> 1;
      if (hf[p] <= f) break;
      hf[n] = hf[p]; hk[n] = hk[p]; n = p;
    }
    hf[n] = f; hk[n] = k;
  };
  const pop = () => {
    const top = hk[0], lf = hf.pop(), lk = hk.pop(), L = hf.length;
    if (L) {
      let n = 0;
      for (;;) {
        const l = 2 * n + 1, r = l + 1;
        let m = -1, mf = lf;
        if (l < L && hf[l] < mf) { m = l; mf = hf[l]; }
        if (r < L && hf[r] < mf) { m = r; mf = hf[r]; }
        if (m < 0) break;
        hf[n] = hf[m]; hk[n] = hk[m]; n = m;
      }
      hf[n] = lf; hk[n] = lk;
    }
    return top;
  };
  const start = idx(si, sj);
  g[start] = 0; push(h(si, sj), start);
  let end = -1, guard = 0;
  while (hf.length && guard++ < 400000) {
    const k = pop();
    if (closed[k]) continue;
    closed[k] = 1;
    const i = k % W, j = (k / W) | 0;
    if (Math.hypot(i + 0.5 - gi, j + 0.5 - gj) <= goalRadius) { end = k; break; }
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ni = i + di, nj = j + dj;
      if (!open(ni, nj)) continue;
      // no cutting corners: both metres beside a diagonal step open, and the corner it crosses free
      if (di && dj && (!open(i + di, j) || !open(i, j + dj) || (corner && !corner[(j + (dj > 0 ? 1 : 0)) * (W + 1) + i + (di > 0 ? 1 : 0)]))) continue;
      const nk = idx(ni, nj);
      if (closed[nk]) continue;
      const ng = g[k] + (di && dj ? Math.SQRT2 : 1) * (road && road[nk] ? ROAD_COST : 1) + (cells[nk] === 1 ? PARTLY_COST : 0);
      if (ng < g[nk]) { g[nk] = ng; came[nk] = k; push(ng + h(ni, nj), nk); }
    }
  }
  if (end < 0) return null;
  const cellsPath = [];
  for (let k = end; k >= 0; k = came[k]) cellsPath.push(k);
  cellsPath.reverse();
  const pts = cellsPath.map(k => ({ x: origin.x0 + (k % W) + 0.5, z: origin.z0 + ((k / W) | 0) + 0.5 }));
  pts[0] = { x: from.x, z: from.z };
  // smooth the road and off-road stretches separately, or the shortcuts would cut off the road
  const onRoad = cellsPath.map(k => (road ? road[k] : 0));
  const out = [];
  let s = 0;
  for (let k = 1; k < pts.length; k++) {
    if (k === pts.length - 1 || onRoad[k] !== onRoad[s]) {
      const part = smooth(pts.slice(s, k + 1), open, clear, origin);
      out.push(...(out.length ? part.slice(1) : part));
      s = k;
    }
  }
  return out.length ? out : pts;
}

// keep only the corners: skip every point that a straight line can see past. With the fine grid's
// `clear` the line is checked every 20 cm and keeps a cell away from anything solid; without it,
// metre by metre.
function smooth(pts, open, clear, origin) {
  const step = clear ? 0.2 : 0.4;
  const sees = (a, b) => {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / step);
    for (let k = 1; k < n; k++) {
      const x = a.x + (b.x - a.x) * k / n, z = a.z + (b.z - a.z) * k / n;
      if (clear ? !clear(x, z) : !open(Math.floor(x - origin.x0), Math.floor(z - origin.z0))) return false;
    }
    return true;
  };
  const out = [pts[0]];
  let i = 0;
  while (i < pts.length - 1) {
    // look at most SPAN points ahead: a long straight stretch just keeps a few extra corners on
    // it, and the search stays a millisecond or two however long the route is
    let j = Math.min(pts.length - 1, i + SPAN);
    while (j > i + 1 && !sees(pts[i], pts[j])) j--;
    out.push(pts[j]); i = j;
  }
  return out;
}

// a point and heading a given distance along a polyline
function along(path, s) {
  for (let k = 1; k < path.length; k++) {
    const a = path[k - 1], b = path[k], len = Math.hypot(b.x - a.x, b.z - a.z);
    if (s <= len || k === path.length - 1) {
      const t = len ? Math.min(1, s / len) : 0;
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, dx: (b.x - a.x) / (len || 1), dz: (b.z - a.z) / (len || 1), end: s > len && k === path.length - 1 };
    }
    s -= len;
  }
  return null;
}
const pathLength = path => path.reduce((L, p, k) => k ? L + Math.hypot(p.x - path[k - 1].x, p.z - path[k - 1].z) : 0, 0);

// ---------- the guide ----------
export class Guide {
  constructor({ scene, grid, target, ui }) {
    Object.assign(this, { scene, grid, target, ui });
    this.path = null;
    this.lastFrom = null;
    this.nextSearch = 0;
    this.searchedAt = -Infinity;
    this.arrived = false;
    this.time = 0;

    // gold chevrons on the ground
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.55); shape.lineTo(0.62, -0.05); shape.lineTo(0.62, -0.42); shape.lineTo(0, 0.18);
    shape.lineTo(-0.62, -0.42); shape.lineTo(-0.62, -0.05); shape.closePath();
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    this.MAX = 46;
    this.chevrons = new THREE.InstancedMesh(geo, mat, this.MAX);
    this.chevrons.frustumCulled = false;
    this.chevrons.renderOrder = 2;
    for (let i = 0; i < this.MAX; i++) this.chevrons.setColorAt(i, GOLD);
    this.chevrons.count = 0;
    scene.add(this.chevrons);

    // the pillar of light, the ring and the floating diamond over the bell
    const beacon = new THREE.Group();
    const pillarMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      uniforms: { t: { value: 0 }, fade: { value: 1 }, col: { value: new THREE.Color(0xffc75a) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float t; uniform float fade; uniform vec3 col; varying vec2 vUv;
        void main(){ float a = pow(1.0 - vUv.y, 1.6) * (0.42 + 0.12 * sin(t * 2.4 - vUv.y * 14.0));
        float edge = 0.55 + 0.45 * sin(vUv.x * 6.2831 * 3.0 + t * 0.7);
        gl_FragColor = vec4(col * (0.8 + 0.4 * edge), a * fade); }`,
    });
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 90, 24, 1, true), pillarMat);
    pillar.position.y = 45;
    const ring = new THREE.Mesh(new THREE.RingGeometry(4.2, 4.6, 64), new THREE.MeshBasicMaterial({ color: 0xffc23d, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.08;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.9, 0), new THREE.MeshStandardMaterial({ color: 0xffcf5a, emissive: 0xffa800, emissiveIntensity: 0.9, roughness: 0.3, metalness: 0.2 }));
    gem.scale.y = 1.5;
    beacon.add(pillar, ring, gem);
    beacon.position.set(target.x, grid.groundAt(target.x, target.z), target.z);
    scene.add(beacon);
    Object.assign(this, { beacon, pillar, pillarMat, ring, gem });
  }

  reset() { this.path = null; this.lastFrom = null; this.nextSearch = 0; this.searchedAt = -Infinity; this.arrived = false; this.beacon.visible = true; }

  update(dt, player, camera) {
    this.time += dt;
    const t = this.time;
    // the beacon marks the bell; the route ends at `goal`, the spot in front of the 學長
    const goal = this.target.goal ?? this.target;
    const dist = Math.hypot(player.x - goal.x, player.z - goal.z);
    this.distance = dist;
    if (!this.arrived && dist <= this.target.arrive) this.arrived = true;
    const toBell = Math.hypot(player.x - this.target.x, player.z - this.target.z);

    // the beacon breathes, and fades as the player gets close
    this.pillarMat.uniforms.t.value = t;
    this.pillarMat.uniforms.fade.value = THREE.MathUtils.clamp((toBell - 6) / 40, 0.12, 1);
    this.gem.position.y = 11.5 + Math.sin(t * 1.8) * 0.5;
    this.gem.rotation.y = t * 1.2;
    const s = 1 + 0.06 * Math.sin(t * 3);
    this.ring.scale.set(s, s, s);
    this.ring.visible = !this.arrived;

    // the route: searched again as soon as the player strays from it, and every few seconds
    // while they follow it (a search can take a few milliseconds, so not every second for nothing)
    if (!this.arrived && t >= this.nextSearch) {
      const moved = !this.lastFrom || Math.hypot(player.x - this.lastFrom.x, player.z - this.lastFrom.z) > 3;
      const strayed = !this.path || this.offRoute(player) > 2 || t - this.searchedAt > 4;
      if (!this.path || (moved && strayed)) {
        const p = findPath(this.grid.coarse, { x: player.x, z: player.z }, goal, Math.max(1, this.target.arrive - 1));
        if (p) { this.path = p; this.lastFrom = { x: player.x, z: player.z }; }
        this.searchedAt = t;
      }
      this.nextSearch = t + 0.9;
    }

    // chevrons: every 3 m along the route, from just ahead of the player, a wave of light running forward
    let n = 0;
    if (this.path && !this.arrived) {
      const route = [{ x: player.x, z: player.z }, ...this.nearestOnwards(player)];
      const L = pathLength(route);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1), col = new THREE.Color();
      for (let s0 = 2.5; s0 < Math.min(L - 1.5, 140) && n < this.MAX; s0 += 3) {
        const a = along(route, s0);
        if (!a) break;
        pos.set(a.x, this.grid.groundAt(a.x, a.z) + 0.07, a.z);
        q.setFromAxisAngle(up, Math.atan2(a.dx, a.dz));
        const fadeIn = Math.min(1, (s0 - 1.5) / 4), fadeOut = Math.min(1, (140 - s0) / 30);
        sc.setScalar(0.85 + 0.15 * fadeIn);
        m.compose(pos, q, sc);
        this.chevrons.setMatrixAt(n, m);
        const wave = 0.35 + 0.65 * Math.max(0, Math.sin(t * 4.2 - s0 * 0.33));
        col.copy(GOLD).multiplyScalar(wave * fadeIn * fadeOut);
        this.chevrons.setColorAt(n, col);
        n++;
      }
    }
    this.chevrons.count = n;
    this.chevrons.instanceMatrix.needsUpdate = true;
    if (this.chevrons.instanceColor) this.chevrons.instanceColor.needsUpdate = true;
  }

  // how far the player is from the route
  offRoute(player) {
    const p = this.path;
    let bestD = Infinity;
    for (let k = 1; k < p.length; k++) {
      const a = p[k - 1], b = p[k];
      const vx = b.x - a.x, vz = b.z - a.z, L2 = vx * vx + vz * vz || 1;
      const u = Math.max(0, Math.min(1, ((player.x - a.x) * vx + (player.z - a.z) * vz) / L2));
      bestD = Math.min(bestD, Math.hypot(a.x + vx * u - player.x, a.z + vz * u - player.z));
    }
    return bestD;
  }

  // the route from the corner nearest the player onward (so arrows never point back behind them)
  nearestOnwards(player) {
    const p = this.path;
    let best = 1, bestD = Infinity;
    for (let k = 1; k < p.length; k++) {
      const a = p[k - 1], b = p[k];
      const vx = b.x - a.x, vz = b.z - a.z, L2 = vx * vx + vz * vz || 1;
      const u = Math.max(0, Math.min(1, ((player.x - a.x) * vx + (player.z - a.z) * vz) / L2));
      const d = Math.hypot(a.x + vx * u - player.x, a.z + vz * u - player.z);
      if (d < bestD) { bestD = d; best = k; }
    }
    return p.slice(best);
  }

  // the distance chip, the label over the bell and the arrow at the screen edge
  updateHud(camera, W, H) {
    const { label, edge, distance } = this.ui;
    const d = Math.round(this.distance);
    distance.textContent = this.arrived ? '到了' : `${d} m`;
    if (this.arrived || this.distance < 12) { label.hidden = true; edge.hidden = true; return; }
    const world = new THREE.Vector3(this.target.x, 13.5, this.target.z);
    const ndc = world.clone().project(camera);
    const inView = ndc.z < 1 && Math.abs(ndc.x) < 0.9 && Math.abs(ndc.y) < 0.86;
    if (inView) {
      label.hidden = false; edge.hidden = true;
      label.style.transform = `translate(${(ndc.x + 1) / 2 * W}px, ${(1 - ndc.y) / 2 * H}px) translate(-50%, -100%)`;
      label.querySelector('b').textContent = `${this.target.name} · ${d} m`;
    } else {
      label.hidden = true; edge.hidden = false;
      const v = world.applyMatrix4(camera.matrixWorldInverse);
      const ang = Math.atan2(v.y, v.x);
      const mx = W / 2 - 54, my = H / 2 - 64;
      const k = Math.min(mx / Math.abs(Math.cos(ang) || 1e-6), my / Math.abs(Math.sin(ang) || 1e-6));
      const x = W / 2 + Math.cos(ang) * k, y = H / 2 - Math.sin(ang) * k;
      edge.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      edge.querySelector('.tip').style.transform = `rotate(${-ang}rad)`;
      edge.querySelector('b').textContent = `${d} m`;
    }
  }
}

// ---------- the map ----------
// Drawn into any canvas: the campus image, the route, the bell, the named buildings and the player.
export function drawMap(canvas, { grid, path, player, target, places, labels, big = false }) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cw = canvas.clientWidth, ch = canvas.clientHeight;
  if (!cw || !ch) return;
  if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  const img = grid.mapImage;
  // fit the whole walkable area, keeping its shape
  const k = Math.min(cw / img.width, ch / img.height);
  const ox = (cw - img.width * k) / 2, oy = (ch - img.height * k) / 2;
  const X = x => ox + (x - AREA.x0) * k, Y = z => oy + (z - AREA.z0) * k;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(img, ox, oy, img.width * k, img.height * k);

  if (path && path.length > 1) {
    ctx.strokeStyle = '#ffb81c'; ctx.lineWidth = big ? 4 : 2.5; ctx.lineJoin = 'round'; ctx.setLineDash(big ? [10, 7] : [6, 4]);
    ctx.beginPath(); ctx.moveTo(X(player.x), Y(player.z));
    for (const p of path.slice(1)) ctx.lineTo(X(p.x), Y(p.z));
    ctx.stroke(); ctx.setLineDash([]);
  }
  if (big && labels) {
    ctx.font = '600 14px "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const { key, text } of labels) {
      const p = places[key]; if (!p) continue;
      const x = X(p.x), y = Y(p.z) - (key === 'fubell' ? 18 : 0);
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.strokeText(text, x, y);
      ctx.fillStyle = '#1f2328'; ctx.fillText(text, x, y);
    }
  }
  // the bell
  if (target) {
  const bx = X(target.x), by = Y(target.z), r = big ? 9 : 5.5;
  ctx.fillStyle = '#ffb81c'; ctx.strokeStyle = '#5a3b00'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  // the player: an arrow pointing where they face
  const px = X(player.x), py = Y(player.z), s = big ? 11 : 7;
  ctx.save(); ctx.translate(px, py); ctx.rotate(-player.face + Math.PI);
  ctx.fillStyle = '#d6332a'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.72, s * 0.75); ctx.lineTo(0, s * 0.35); ctx.lineTo(-s * 0.72, s * 0.75); ctx.closePath();
  ctx.stroke(); ctx.fill(); ctx.restore();
}
