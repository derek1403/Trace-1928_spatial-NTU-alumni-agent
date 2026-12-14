import {findPath} from './guide.js';
import {finishNorthEast} from './stair.js';
import {captureShot} from './puzzle.js';
// 文學院一樓 108 與主線後半：學長帶路、亂掉的教室、回溯禱言（R）、過去的慢讀課與擦掉的藏頭情書、
// 北走廊的牆（X）、公佈欄與中庭的「猶豫的影子」、一樓半的學長、二樓告白角。
//
// 108 在模型裡只有門，門後是一整條暗色空盒子：這裡（prepareWenxue）在載入時把 108 的門扇挖掉換成一扇
// 開著的門，加上兩面隔間牆、地板、天花板、窗、黑板牆，讓它變成一間教室；隔間牆會進碰撞。課桌椅、
// 燈、黑板、散落的紙是另外的物件，在「亂」和「整齊」兩組位置之間補間（回溯禱言），用圓形擋人。
//
// 過去（翻開奇跡典籍）一樣是同一個室內場景：畫面加舊照片色（main.js #scene.past），教室裡坐滿學生。
// 設定（座標、關卡）在 buildings.js 的 WENXUE。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bl } from './interiors.js';
import { makePerson, animatePerson } from './player.js';
import { makeSenior, makeWoman, sit, makeBook } from './history.js';

const ease = k => (k < 0 ? 0 : k > 1 ? 1 : k * k * (3 - 2 * k));
const mat = (c, r = 0.75, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...extra });
// a box in Blender coords: X0..X1, Y0..Y1, heights h0..h1 (absolute)
function boxGeo(X0, X1, Y0, Y1, h0, h1) {
  const g = new THREE.BoxGeometry(Math.abs(X1 - X0), h1 - h0, Math.abs(Y1 - Y0));
  g.translate((X0 + X1) / 2, (h0 + h1) / 2, -(Y0 + Y1) / 2);
  return g;
}
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// ---------- canvas pictures ----------
function chalkboard(text, w = 1024, h = 360) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#2f4a3a'; g.fillRect(0, 0, w, h);
  // old chalk dust
  const r = rng(108);
  g.fillStyle = 'rgba(230,235,225,.06)';
  for (let i = 0; i < 60; i++) { g.beginPath(); g.ellipse(r() * w, r() * h, 40 + r() * 120, 10 + r() * 30, r() * 3, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = 'rgba(245,245,235,.92)';
  g.font = `bold ${Math.round(h * 0.55)}px "Noto Serif TC", "Noto Serif CJK TC", "PMingLiU", serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, h * 0.52);
  // a short line under it, chalk-rough
  g.strokeStyle = 'rgba(245,245,235,.6)'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(w * 0.33, h * 0.86); g.lineTo(w * 0.67, h * 0.84); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
// the bulletin board: cork with notices, one poster for the 詩社 reading night
function corkboard(w = 1024, h = 512) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#b58a5a'; g.fillRect(0, 0, w, h);
  const r = rng(51);
  for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(${90 + r() * 60},${60 + r() * 40},${30 + r() * 20},.25)`; g.fillRect(r() * w, r() * h, 2, 2); }
  const notes = [[40, 40, 180, 230, '#f4efe2'], [250, 70, 160, 120, '#e8e2c8'], [250, 220, 170, 220, '#f1e9d6'], [700, 50, 140, 180, '#efe6cc'], [860, 80, 130, 160, '#f5f1e6'], [720, 270, 250, 190, '#ece3cb']];
  for (const [x, y, nw, nh, col] of notes) {
    g.save(); g.translate(x + nw / 2, y + nh / 2); g.rotate((r() - 0.5) * 0.08);
    g.fillStyle = col; g.fillRect(-nw / 2, -nh / 2, nw, nh);
    g.fillStyle = 'rgba(60,50,40,.45)';
    for (let k = 0; k < 7; k++) g.fillRect(-nw / 2 + 14, -nh / 2 + 24 + k * 22, nw - 28 - r() * 40, 5);
    g.fillStyle = '#b8322a'; g.beginPath(); g.arc(0, -nh / 2 + 8, 6, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  // the poster
  g.save(); g.translate(560, 260); g.rotate(-0.02);
  g.fillStyle = '#f6edd6'; g.fillRect(-120, -210, 240, 420);
  g.strokeStyle = '#2f5a3c'; g.lineWidth = 6; g.strokeRect(-110, -200, 220, 400);
  g.fillStyle = '#2f3a2a'; g.textAlign = 'center';
  g.font = 'bold 44px "Noto Serif TC", "Noto Serif CJK TC", serif'; g.fillText('詩社', 0, -130);
  g.font = 'bold 34px "Noto Serif TC", "Noto Serif CJK TC", serif'; g.fillText('朗讀會', 0, -80);
  g.font = '20px "Noto Serif TC", "Noto Serif CJK TC", serif';
  g.fillText('週六午後 · 文學院', 0, -30);
  g.fillText('歡迎旁聽', 0, 0);
  // a small green lamp drawn at the bottom
  g.fillStyle = '#2f6b45'; g.beginPath(); g.moveTo(-40, 120); g.lineTo(40, 120); g.lineTo(25, 90); g.lineTo(-25, 90); g.closePath(); g.fill();
  g.fillStyle = '#b08d4a'; g.fillRect(-3, 120, 6, 50); g.fillRect(-30, 168, 60, 8);
  g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// the X wall: plaster with the faint outline of a door
function wallTexture(w = 512, h = 1024) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#e6dfcf'; g.fillRect(0, 0, w, h);
  const r = rng(11);
  for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(120,100,70,${r() * 0.08})`; g.fillRect(r() * w, r() * h, 3, 3); }
  g.fillStyle = '#8fa58a'; g.fillRect(0, h * 0.74, w, h * 0.26);   // the dado
  g.strokeStyle = 'rgba(160,120,60,.55)'; g.lineWidth = 6; g.setLineDash([18, 12]);
  g.strokeRect(w * 0.2, h * 0.28, w * 0.6, h * 0.72);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// The puzzle shows the very corridor beyond the wall, including the next route.
export function doorPicture(renderer,room,avatar) {
  const W=room.cfg.wall, y=(W.y0+W.y1)/2;
  const hidden=[avatar,room.wall,room.senior,...Object.values(room.marks)];
  const old=hidden.map(o=>o.visible), route=room.route;
  try {
    room.setRoute(room.cfg.routes.stairs);
    room.tickRoute({x:W.x+1.25,z:-y,y:W.floor},room.I.grid);
    return captureShot(renderer,room.I.scene,
      {shot:{eye:[W.x+1.25,y,1.6],look:[W.x-17,y,1.45],fov:56}},
      {x:0,y:0,deg:0},()=>W.floor,{hide:hidden,W:900,H:600});
  } finally {
    hidden.forEach((o,i)=>o.visible=old[i]);
    room.route=route;
    room.arrows.visible=!!route;
    room.arrows.count=0;
  }
}

// Search the actual first-floor collision map. Pathfinding uses cell units.
const navMaps=new WeakMap();
export function fragmentRoute(p,key,cfg,grid) {
  const scale=.4, x0=-8, z0=-226, W=142, H=116;
  let nav=navMaps.get(grid);
  if (!nav) {
    const cells=new Uint8Array(W*H);
    const clear=(i,j,r=.22)=>{
      const x=x0+i*scale,z=z0+j*scale;
      return grid.free(x,z,r,.38) && grid.groundAt(x,z,.38)<.81;
    };
    for(let j=0;j<H;j++) for(let i=0;i<W;i++)
      cells[j*W+i]=clear(i+.5,j+.5,.36)?0:clear(i+.5,j+.5)?1:2;
    nav={W,H,cells,clear,origin:{x0:0,z0:0}};
    navMaps.set(grid,nav);
  }
  const start={x:(p.x-x0)/scale,z:(p.z-z0)/scale};
  const [X,Y]=cfg.routes[key].at(-1);
  const path=findPath(nav,start,{x:(X-x0)/scale,z:(-Y-z0)/scale},1.3);
  if (path) return path.map(q=>{
    const x=x0+q.x*scale,z=z0+q.z*scale;
    return [x,-z,grid.groundAt(x,z,.38)];
  });
  // Off the search map, join the nearest corridor.
  const east=[46.3,209.46,.57], north=[46.3,223.9,.57], steps=[43.6,209.46,-.07];
  const out=[[p.x,-p.z,p.y]], yard=p.y<.4 && -p.z>194 && -p.z<222.4;
  if (yard && key!=='garden') out.push(steps,east);
  else if(-p.z>222 && key!=='jig') out.push(north);
  if (!yard && key==='garden') out.push(east,steps);
  if (key==='jig' && -p.z<222) out.push(north);
  return [...out,cfg.routes[key].at(-1)];
}

// ---------- the room, put into the model before its walls are worked out ----------
export function prepareWenxue(root, cfg) {
  const R = cfg.room, F = R.floor;
  root.updateMatrixWorld(true);
  finishNorthEast(root);
  // take the closed leaf (and its frosted lites) out of the doorway that stands open
  const [d0, d1] = R.doors[0];
  const v = new THREE.Vector3();
  root.traverse(o => {
    if (!o.isMesh || !/door_cream|frame|frosted|glass/i.test(`${o.name} ${o.material?.name ?? ''}`)) return;
    const g = o.geometry, pos = g.attributes.position;
    if (!pos) return;
    const idx = g.index ? Array.from(g.index.array) : [...Array(pos.count).keys()];
    const keep = [];
    let cut = 0;
    for (let t = 0; t + 2 < idx.length; t += 3) {
      let cx = 0, cy = 0, cz = 0;
      for (let k = 0; k < 3; k++) { v.fromBufferAttribute(pos, idx[t + k]).applyMatrix4(o.matrixWorld); cx += v.x / 3; cy += v.y / 3; cz += v.z / 3; }
      const Y = -cz;
      if (cx > d0 - 0.03 && cx < d1 + 0.03 && Y > R.y0 - 0.65 && Y < R.y0 + 0.05 && cy > F - 0.05 && cy < 3.86) { cut++; continue; }
      keep.push(idx[t], idx[t + 1], idx[t + 2]);
    }
    if (cut) { g.setIndex(keep); g.index.needsUpdate = true; }
  });
  const g = new THREE.Group();
  g.name = 'Room108';
  const wall = mat(0xe9e1cf, 0.9), dado = mat(0x8fa58a, 0.8), floor = mat(0xb3ada0, 0.7), ceil = mat(0xf3f0e8, 0.95);
  const add = (geo, m, name) => { const x = new THREE.Mesh(geo, m); x.name = name; g.add(x); return x; };
  // the partitions east and west (these block)
  for (const [a, b] of [[R.x0 - 0.15, R.x0], [R.x1, R.x1 + 0.15]]) {
    add(boxGeo(a, b, R.y0, R.y1, F, R.ceil), wall, 'room108_partition');
    add(boxGeo(a === R.x0 - 0.15 ? R.x0 : R.x1 - 0.01, a === R.x0 - 0.15 ? R.x0 + 0.01 : R.x1, R.y0, R.y1, F, F + 1.2), dado, 'room108_dado');
  }
  add(boxGeo(R.x0, R.x1, R.y0, R.y1, F - 0.02, F + 0.004), floor, 'room108_floor');
  add(boxGeo(R.x0, R.x1, R.y0, R.y1, R.ceil - 0.06, R.ceil - 0.04), ceil, 'room108_ceiling');
  // north wall (to the courtyard) with three windows; south wall (to the corridor) with the doorways
  add(boxGeo(R.x0, R.x1, R.y1 - 0.04, R.y1 - 0.02, F, R.ceil), wall, 'room108_northwall');
  add(boxGeo(R.x0, R.x1, R.y1 - 0.05, R.y1 - 0.04, F, F + 1.2), dado, 'room108_dado');
  const glass = new THREE.MeshBasicMaterial({ color: 0xe8f1f4, toneMapped: false }), frame = mat(0x6a5a46, 0.6);
  const wins = [];
  for (const cx of [R.x0 + 1.6, (R.x0 + R.x1) / 2, R.x1 - 1.6]) {
    wins.push(boxGeo(cx - 1.0, cx + 1.0, R.y1 - 0.07, R.y1 - 0.05, F + 1.3, F + 3.3));
    add(boxGeo(cx - 1.06, cx + 1.06, R.y1 - 0.09, R.y1 - 0.05, F + 1.24, F + 1.3), frame, 'room108_frame');
    add(boxGeo(cx - 1.06, cx + 1.06, R.y1 - 0.09, R.y1 - 0.05, F + 3.3, F + 3.36), frame, 'room108_frame');
    for (const fx of [-1.03, 0, 1.03]) add(boxGeo(cx + fx - 0.03, cx + fx + 0.03, R.y1 - 0.09, R.y1 - 0.05, F + 1.3, F + 3.3), frame, 'room108_frame');
    add(boxGeo(cx - 1.0, cx + 1.0, R.y1 - 0.09, R.y1 - 0.05, F + 2.28, F + 2.32), frame, 'room108_frame');
  }
  add(mergeGeometries(wins), glass, 'room108_window');
  const south = [], sd = [];
  let x = R.x0;
  for (const [a, b] of [...R.doors, [R.x1, R.x1]]) {
    if (b > x) { south.push(boxGeo(x, a, R.y0 + 0.02, R.y0 + 0.04, F, R.ceil)); sd.push(boxGeo(x, a, R.y0 + 0.04, R.y0 + 0.05, F, F + 1.2)); }
    if (a < R.x1) south.push(boxGeo(a, b, R.y0 + 0.02, R.y0 + 0.04, 3.9, R.ceil));
    x = b;
  }
  add(mergeGeometries(south), wall, 'room108_southwall');
  add(mergeGeometries(sd), dado, 'room108_dado');
  // the open leaf: hinged on the west jamb, swung into the room (a door: it does not block)
  const leaf = new THREE.Group();
  leaf.name = 'room108_door_open';
  const lw = d1 - d0 - 0.04;
  const slab = new THREE.Mesh(new THREE.BoxGeometry(0.05, 3.28, lw), mat(0xe8dcc0, 0.6));
  slab.name = 'room108_door_leaf';
  slab.position.set(0, 3.28 / 2, -lw / 2);
  const lite = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.6, lw * 0.7), mat(0xdfe8ea, 0.2, { transparent: true, opacity: 0.75 }));
  lite.name = 'room108_door_lite';
  lite.position.set(0, 2.3, -lw / 2);
  leaf.add(slab, lite);
  const h = bl([d0 + 0.04, R.y0 + 0.06]);
  leaf.position.set(h.x, F, h.z);
  leaf.rotation.y = -0.12;   // not quite flat to the wall
  g.add(leaf);
  // the east wall's blackboard rail (the board itself moves: see WenxueStory)
  add(boxGeo(R.x1 - 0.12, R.x1 - 0.01, R.board.y - R.board.w / 2 - 0.2, R.board.y + R.board.w / 2 + 0.2, F + 0.86, F + 0.9), frame, 'room108_rail');
  root.add(g);
  return g;
}

// ---------- furniture ----------
const SHARED = {};
function shared() {
  if (SHARED.desk) return SHARED;
  const wood = mat(0x8a6038, 0.6), dark = mat(0x5a3d24, 0.65), metal = mat(0x3d3f42, 0.5);
  // desk: long side along the world Y (local −z), top at 0.74
  const top = new THREE.BoxGeometry(0.5, 0.04, 1.2); top.translate(0, 0.74, 0);
  const shelf = new THREE.BoxGeometry(0.44, 0.02, 1.1); shelf.translate(0, 0.6, 0);
  const legs = [];
  for (const sx of [-0.21, 0.21]) for (const sz of [-0.55, 0.55]) { const l = new THREE.BoxGeometry(0.04, 0.72, 0.04); l.translate(sx, 0.36, sz); legs.push(l); }
  SHARED.desk = [[mergeGeometries([top]), wood], [mergeGeometries([shelf, ...legs]), metal]];
  // chair: seat 0.44, back on the west (local −x)
  const seat = new THREE.BoxGeometry(0.4, 0.03, 0.4); seat.translate(0, 0.44, 0);
  const back = new THREE.BoxGeometry(0.03, 0.4, 0.38); back.translate(-0.19, 0.68, 0);
  const cl = [];
  for (const sx of [-0.17, 0.17]) for (const sz of [-0.17, 0.17]) { const l = new THREE.BoxGeometry(0.03, 0.44, 0.03); l.translate(sx, 0.22, sz); cl.push(l); }
  SHARED.chair = [[mergeGeometries([seat, back]), dark], [mergeGeometries(cl), metal]];
  // lectern
  const lt = new THREE.BoxGeometry(0.6, 0.85, 1.2); lt.translate(0, 0.425, 0);
  SHARED.lectern = [[lt, dark]];
  // a fluorescent fitting
  const body = new THREE.BoxGeometry(0.22, 0.07, 1.3);
  const tube = new THREE.BoxGeometry(0.08, 0.03, 1.2); tube.translate(0, -0.045, 0);
  SHARED.lamp = [[body, mat(0xe8e6e0, 0.5)], [tube, new THREE.MeshBasicMaterial({ color: 0xfffbe8, toneMapped: false })]];
  SHARED.paper = new THREE.PlaneGeometry(0.21, 0.29); SHARED.paper.rotateX(-Math.PI / 2);
  SHARED.paperMat = new THREE.MeshStandardMaterial({ color: 0xf4f1e8, roughness: 0.9, side: THREE.DoubleSide });
  return SHARED;
}
function build(parts, name) {
  const g = new THREE.Group(); g.name = name;
  for (const [geo, m] of parts) g.add(new THREE.Mesh(geo, m));
  return g;
}
// a person who has a notebook (history.js sit() shows it on the table)
function withNotebook(p) {
  if (!p.userData.notebook) {
    const nb = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.015, 0.27), new THREE.MeshStandardMaterial({ color: 0xece4cf }));
    nb.visible = false; p.add(nb); p.userData.notebook = nb;
  }
  return p;
}
// a small curve of a smile (hers, in the egg)
function addSmile(p) {
  const s = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.007, 6, 12, Math.PI), new THREE.MeshBasicMaterial({ color: 0x8a3a34 }));
  s.rotation.z = Math.PI;
  s.position.set(0, -.044, .116);
  s.scale.set(.78,.57,.78);
  s.visible = false;
  p.userData.head.add(s);
  p.userData.smile = s;
}

// ---------- the story's half in the 文學院 ----------
export class WenxueStory {
  constructor(I, cfg) {
    this.kind = 'wenxue';
    this.I = I; this.cfg = cfg; this.era = 'now';
    this.stage = null;          // see main.js setWx
    this.t = 0;
    const R = cfg.room, F = this.F = R.floor;
    const S = shared(), rnd = rng(1081);
    this.items = [];
    const room = new THREE.Group(); room.name = 'Room108Things';
    I.scene.add(room);
    this.roomGroup = room;
    // an item: where it lies now (mess) and where it belongs (tidy), both {x, y, z, rx, ry, rz}
    const item = (obj, tidy, mess, block = 0) => {
      room.add(obj);
      const it = { obj, tidy, mess, block, delay: this.items.length * 0.035 };
      this.items.push(it);
      return it;
    };
    const at = (X, Y) => bl([X, Y]);
    this.desks = [];
    R.cols.forEach((cx, ci) => R.rows.forEach((ry, ri) => {
      const d = at(cx, ry), c = at(cx - 0.5, ry);
      const tidyD = { x: d.x, y: F, z: d.z, rx: 0, ry: 0, rz: 0 };
      const fall = rnd();
      const messD = fall < 0.6
        ? { x: d.x + (rnd() - 0.5) * 1.0, y: F + 0.25, z: d.z + (rnd() - 0.5) * 0.9, rx: 0, ry: (rnd() - 0.5) * 1.2, rz: (rnd() < 0.5 ? 1 : -1) * Math.PI / 2 }
        : { x: d.x + (rnd() - 0.5) * 0.7, y: F, z: d.z + (rnd() - 0.5) * 0.7, rx: 0, ry: (rnd() - 0.5) * 1.6, rz: 0 };
      const desk = item(build(S.desk, 'desk'), tidyD, messD, 1);
      this.desks.push({ ci, ri, it: desk });
      const tidyC = { x: c.x, y: F, z: c.z, rx: 0, ry: 0, rz: 0 };
      const messC = rnd() < 0.65
        ? { x: c.x + (rnd() - 0.5) * 1.2, y: F + 0.2, z: c.z + (rnd() - 0.5) * 1.2, rx: (rnd() < 0.5 ? 1 : -1) * Math.PI / 2, ry: rnd() * 6, rz: 0 }
        : { x: c.x + (rnd() - 0.5) * 0.8, y: F, z: c.z + (rnd() - 0.5) * 0.8, rx: 0, ry: rnd() * 6, rz: 0 };
      item(build(S.chair, 'chair'), tidyC, messC, 2);
    }));
    const L = at(...R.lectern);
    item(build(S.lectern, 'lectern'), { x: L.x, y: F, z: L.z, rx: 0, ry: 0, rz: 0 }, { x: L.x - 0.6, y: F + 0.3, z: L.z + 0.4, rx: 0, ry: 0.5, rz: -Math.PI / 2 }, 3);
    // the blackboard: on the east wall; fallen, face down, propped on its edge
    const bw = R.board.w, board = new THREE.Group();
    board.name = 'blackboard';
    this.boardTex = chalkboard(R.board.text);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(bw, 1.25), new THREE.MeshStandardMaterial({ map: this.boardTex, roughness: 0.95 }));
    face.rotation.y = -Math.PI / 2;
    const bframe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.35, bw + 0.1), mat(0x6a4a2c, 0.6));
    bframe.position.x = 0.03;
    board.add(bframe, face);
    const B = at(R.x1 - 0.07, R.board.y);
    item(board, { x: B.x, y: F + 1.65, z: B.z, rx: 0, ry: 0, rz: 0 }, { x: B.x - 0.9, y: F + 0.38, z: B.z + 0.3, rx: 0.15, ry: 0, rz: 1.25 }, 0);
    // ceiling lights: hanging; fallen onto the floor
    for (const [lx, ly] of [[19.0, 187.2], [19.0, 190.2], [22.6, 187.2], [22.6, 190.2]]) {
      const p = at(lx, ly);
      item(build(S.lamp, 'lamp'), { x: p.x, y: R.ceil - 0.55, z: p.z, rx: 0, ry: 0, rz: 0 },
        { x: p.x + (rnd() - 0.5) * 1.4, y: F + 0.05, z: p.z + (rnd() - 0.5) * 1.4, rx: 0.12, ry: rnd() * 3, rz: 0.15 }, 0);
    }
    // the papers: all over the floor; a stack on the lectern
    for (let i = 0; i < 16; i++) {
      const pm = new THREE.Mesh(S.paper, S.paperMat);
      const x = R.x0 + 0.5 + rnd() * (R.x1 - R.x0 - 1), Y = R.y0 + 0.6 + rnd() * (R.y1 - R.y0 - 1.2), p = at(x, Y);
      item(pm, { x: L.x + (rnd() - 0.5) * 0.04, y: F + 0.855 + i * 0.003, z: L.z + (rnd() - 0.5) * 0.04, rx: 0, ry: 0, rz: 0 },
        { x: p.x, y: F + 0.01 + i * 0.001, z: p.z, rx: 0, ry: rnd() * 6, rz: 0 }, 0);
    }
    // the room's furniture glows gold while the prayer turns it back (the papers, the board, the lamps too)
    this.glowMats = new Set();
    for (const it of this.items) it.obj.traverse(o => { if (o.isMesh && o.material?.isMeshStandardMaterial) this.glowMats.add(o.material); });
    for (const m of this.glowMats) { m.userData.emissive0 = m.emissive.clone(); m.userData.ei0 = m.emissiveIntensity; }
    this.prog = 0;            // the prayer's progress (see pray)
    this.tidy = false;
    this.setTidy(false);

    // the 學長 (now and in his time), her, the class
    this.senior = withNotebook(makeSenior());
    I.scene.add(this.senior);
    this.girl = withNotebook(makeWoman());
    addSmile(this.girl);
    this.girl.visible = false;
    I.scene.add(this.girl);
    this.classGroup = new THREE.Group(); this.classGroup.visible = false;
    I.scene.add(this.classGroup);
    this.students = [];
    const shirts = [0xf2efe6, 0xdfe3e8, 0xf0ead8, 0xe6e9ef];
    cfg.extras.forEach(([ci, ri], k) => {
      const q = withNotebook(k % 3 === 1 ? makeWoman() : makePerson({ shirt: shirts[k % 4], pants: 0x3a3a3a, hair: 0x15120f, shoes: 0x222222, bag: null, glasses: k % 2 === 0 }));
      this.classGroup.add(q);
      this.students.push({ p: q, ci, ri });
    });
    this.teacher = withNotebook(makePerson({ shirt: 0xd8d2c0, pants: 0x4a4436, hair: 0x9a958c, shoes: 0x2a2018, bag: null, glasses: true }));
    this.classGroup.add(this.teacher);
    // the sheet on his desk (blank once he has rubbed it out); glows once they have gone
    const [sc, sr] = cfg.seat.senior;
    const sd = at(R.cols[sc], R.rows[sr]);
    this.sheet = new THREE.Mesh(S.paper, new THREE.MeshStandardMaterial({ color: 0xfaf6ea, roughness: 0.9, side: THREE.DoubleSide, emissive: 0xffc860, emissiveIntensity: 0 }));
    this.sheet.position.set(sd.x, F + 0.765, sd.z);
    this.sheet.rotation.y = 0.2;
    this.sheet.visible = false;
    I.scene.add(this.sheet);
    this.sheetAt = { x: sd.x, z: sd.z, y: F };
    // the 奇跡典籍 (in the back corner)
    this.book = makeBook({ book: { at: cfg.book.at }, floor: F });
    this.book.group.visible = false;
    I.scene.add(this.book.group);

    // further along: the X wall, the bulletin board, the garden's azalea
    const W = cfg.wall;
    this.wallMat = new THREE.MeshStandardMaterial({ map: wallTexture(), roughness: 0.95, transparent: true, opacity: 1 });
    this.wall = new THREE.Mesh(boxGeo(W.x - 0.1, W.x + 0.1, W.y0, W.y1, W.floor, W.floor + 3.9), [mat(0xe6dfcf, 0.95), mat(0xe6dfcf, 0.95), mat(0xe6dfcf), mat(0xe6dfcf), this.wallMat, this.wallMat]);
    // the texture on the faces east and west: BoxGeometry's groups go +x, −x, +y, −y, +z, −z; put it on ±x
    this.wall.material = [this.wallMat, this.wallMat, mat(0xe6dfcf), mat(0xe6dfcf), mat(0xe6dfcf, 0.95), mat(0xe6dfcf, 0.95)];
    this.wall.name = 'xwall';
    I.scene.add(this.wall);
    this.wallOpen = 0;       // 0 shut .. 1 gone
    this.wallFade = -1;
    const P = cfg.poster, pp = bl(P.at);
    this.poster = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.2), new THREE.MeshStandardMaterial({ map: corkboard(), roughness: 0.9 }));
    this.poster.rotation.y = Math.PI / 2;   // facing east, into the corridor
    this.poster.position.set(pp.x + 0.03, P.floor + 1.55, pp.z);
    const pframe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.3, 2.5), mat(0x6a4a2c, 0.6));
    pframe.position.set(pp.x, P.floor + 1.55, pp.z);
    I.scene.add(this.poster, pframe);
    const G = cfg.garden, gp = bl(G.at);
    this.bush = new THREE.Group();
    this.bush.position.set(gp.x, G.floor, gp.z);
    const leaves = mat(0x3f6b35, 0.85), petals = new THREE.MeshStandardMaterial({ color: 0xe45b8f, roughness: 0.6, emissive: 0x5a1030, emissiveIntensity: 0.25 });
    const gr = rng(77);
    for (let i = 0; i < 9; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.32 + gr() * 0.18, 10, 8), leaves); s.position.set((gr() - 0.5) * 1.1, 0.35 + gr() * 0.25, (gr() - 0.5) * 0.8); this.bush.add(s); }
    for (let i = 0; i < 40; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), petals); const a = gr() * 6.28, r = 0.3 + gr() * 0.35; f.position.set(Math.cos(a) * r * 1.3, 0.45 + gr() * 0.45, Math.sin(a) * r); this.bush.add(f); }
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.4), mat(0x9a9488, 0.9)); bench.position.set(0, 0.45, 1.0);
    const bl1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.45, 0.35), mat(0x8a847a)); bl1.position.set(-0.55, 0.22, 1.0);
    const bl2 = bl1.clone(); bl2.position.x = 0.55;
    this.bush.add(bench, bl1, bl2);
    I.scene.add(this.bush);
    // glowing rings where something can be done (poster, garden, wall)
    this.marks = {};
    for (const [id, X, Y, fl] of [['poster', ...P.stand, P.floor], ['garden', G.at[0], G.at[1] - 1.6, G.floor], ['wall', W.x + 1.0, (W.y0 + W.y1) / 2, W.floor]]) {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.58, 40), new THREE.MeshBasicMaterial({ color: 0xffc23d, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
      m.rotation.x = -Math.PI / 2;
      const p = bl([X, Y]);
      m.position.set(p.x, fl + 0.03, p.z);
      m.visible = false;
      I.scene.add(m);
      this.marks[id] = m;
    }
    // the ending: her, on the first floor's landing … no: upstairs, at the corner (only in his time)
    this.placeSenior('door');
  }

  // ---- where he stands ----
  placeSenior(where) {
    const s = this.senior, c = this.cfg;
    const at = { door: c.senior.door, room: c.senior.room, wall: c.senior.wall, landing: c.senior.landing, confess: c.confess.senior }[where];
    const fl = { door: this.F, room: this.F, wall: c.wall.floor, landing: c.landing.floor, confess: c.confess.floor }[where];
    const p = bl(at);
    sit(s, false);
    s.userData.book.visible = false;
    s.position.set(p.x, fl, p.z);
    s.visible = true;
    this.seniorWhere = where;
    this.seniorFloor = fl;
    s.rotation.y = where === 'door' ? Math.PI : where === 'room' ? -Math.PI / 2 : where === 'wall' ? Math.PI / 2 : 0;
  }
  get floorY() { return this.seniorFloor; }

  // ---- the room's two states ----
  apply(it, k) {
    const a = it.mess, b = it.tidy, o = it.obj;
    const lift = Math.sin(Math.PI * k) * (it.block ? 0.5 : 0.8);
    o.position.set(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k + lift, a.z + (b.z - a.z) * k);
    o.rotation.set(a.rx + (b.rx - a.rx) * k, a.ry + (b.ry - a.ry) * k, a.rz + (b.rz - a.rz) * k);
  }
  setTidy(on) {
    for (const it of this.items) this.apply(it, on ? 1 : 0);
    this.tidy = on;
    this.prog = on ? 1 : 0;
  }
  // the prayer runs the room's time backwards while it is held: prog 0 (the mess) .. 1 (as it was).
  // Let go half way and time runs forward again: everything slides back into the mess.
  // Held to the end, it stays: done() once.
  get span() { return this.items[this.items.length - 1].delay + 1.2; }
  setProg(k) {
    this.prog = Math.max(0, Math.min(1, k));
    const T = this.span * this.prog;
    for (const it of this.items) this.apply(it, ease((T - it.delay) / 1.2));
  }
  pray(dt, holding, done) {
    if (this.tidy) return;
    const T = this.span;
    const was = this.prog;
    this.setProg(this.prog + (holding ? dt / (T * 0.75) : -dt / (T * 0.5)));
    if (this.prog >= 1) { this.tidy = true; done?.(); }
    return this.prog !== was;
  }
  get inRoom() { return this._inRoom; }
  isInRoom(x, z, y) {
    const R = this.cfg.room;
    return x > R.x0 && x < R.x1 && -z > R.y0 && -z < R.y1 && Math.abs(y - R.floor) < 1.2;
  }
  // what stands in the way (furniture, people, the X wall, the doors while one is stuck in the past)
  blockers() {
    const out = [];
    // while the prayer is moving them, the furniture does not shove anyone about
    const moving = this.prog > 0 && this.prog < 1;
    for (const it of this.items) {
      if (!it.block || moving) continue;
      const o = it.obj.position;
      if (it.block === 1) { const c = Math.cos(it.obj.rotation.y), s = Math.sin(it.obj.rotation.y); for (const t of [-0.32, 0.32]) out.push({ x: o.x + s * t, z: o.z + c * t, r: 0.32 }); }
      else if (it.block === 3) { for (const t of [-0.35, 0.35]) out.push({ x: o.x, z: o.z + t, r: 0.4 }); }
      else out.push({ x: o.x, z: o.z, r: 0.22 });
    }
    const s = this.senior.position;
    if (this.senior.visible) out.push({ x: s.x, z: s.z, r: 0.35 });
    if (this.girl.visible) out.push({ x: this.girl.position.x, z: this.girl.position.z, r: 0.3 });
    if (this.era === 'past') {
      for (const st of this.students) if (st.p.visible) out.push({ x: st.p.position.x, z: st.p.position.z, r: 0.28 });
      // shut in: both doorways
      const R = this.cfg.room;
      for (const [a, b] of R.doors) for (let x = a; x <= b + 0.01; x += 0.3) { const p = bl([x, R.y0 + 0.15]); out.push({ x: p.x, z: p.z, r: 0.28 }); }
    }
    if (this.wallOpen < 1) {
      const W = this.cfg.wall;
      for (let y = W.y0; y <= W.y1 + 0.01; y += 0.3) { const p = bl([W.x, y]); out.push({ x: p.x, z: p.z, r: 0.3 }); }
    }
    return out;
  }

  // ---- his time ----
  // withClass false: his time without the class (the ending, upstairs)
  setEra(era, { withClass = true } = {}) {
    if (era === this.era) return;
    const past = era === 'past';
    this.era = era;
    this.classGroup.visible = past && withClass;
    this.I.scene.background = past ? new THREE.Color(0xd9c7a4) : new THREE.Color(this.I.def.sky ?? 0xdfe2e6);
    if (past && withClass) this.startClass();
    else if (past) { this.cls = null; this.egg = null; this.sheet.visible = false; }
    else {
      this.sheet.visible = false;
      this.girl.visible = false;
      this.cls = null; this.egg = null;
    }
  }
  seatPos(ci, ri) { const R = this.cfg.room; return bl([R.cols[ci] - 0.5, R.rows[ri]]); }
  seatPerson(p, ci, ri) {
    const s = this.seatPos(ci, ri);
    p.position.set(s.x, this.F - 0.38, s.z);
    p.rotation.y = Math.PI / 2;    // facing east, to the board
    sit(p, true);
    p.visible = true;
  }
  // the class: everyone seated, the teacher at the board; then the bell and they go
  startClass() {
    this.setTidy(true);
    for (const st of this.students) this.seatPerson(st.p, st.ci, st.ri);
    this.seatPerson(this.senior, ...this.cfg.seat.senior);
    this.seatPerson(this.girl, ...this.cfg.seat.girl);
    this.girl.userData.smile.visible = false;
    const R = this.cfg.room, t = bl([R.x1 - 1.0, R.board.y - 1.3]);
    this.teacher.position.set(t.x, this.F, t.z);
    this.teacher.rotation.y = -Math.PI / 2;
    this.teacher.visible = true;
    this.sheet.visible = true;
    this.sheet.material.emissiveIntensity = 0;
    this.cls = { t: 0, phase: 'writing', walkers: [], said: new Set() };
    this.egg = null;
  }
  // a walker: from where they are along the points, then gone
  walkOut(p, pts, delay) {
    sit(p, false);
    p.userData.notebook.visible = false;
    p.position.y = this.F;
    this.cls.walkers.push({ p, pts: pts.map(bl), k: 0, wait: delay, phase: Math.random() * 6 });
  }
  leaveRoute(ci, ri) {
    const R = this.cfg.room, ax = R.cols[ci] - 0.95, dx = (R.doors[0][0] + R.doors[0][1]) / 2;
    return [[ax, R.rows[ri]], [ax, R.y0 + 0.7], [dx, R.y0 + 0.7], [dx, R.y0 - 1.0]];
  }
  bell() {
    const R = this.cfg.room;
    this.cls.phase = 'leaving';
    this.students.forEach((st, k) => this.walkOut(st.p, this.leaveRoute(st.ci, st.ri), 0.6 + k * 0.55));
    this.walkOut(this.girl, this.leaveRoute(...this.cfg.seat.girl), 1.2);
    const d2 = (R.doors[1][0] + R.doors[1][1]) / 2;
    this.walkOut(this.teacher, [[d2, R.y0 + 0.8], [d2, R.y0 - 1.0]], 0.3);
    this.walkOut(this.senior, this.leaveRoute(...this.cfg.seat.senior), 6.0);
  }
  stepWalkers(dt) {
    let left = 0;
    for (const w of this.cls.walkers) {
      if (!w.p.visible) continue;
      left++;
      if (w.wait > 0) { w.wait -= dt; continue; }
      const p = w.p.position, to = w.pts[w.k];
      const dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz), v = 1.15 * dt;
      if (d < v) {
        p.x = to.x; p.z = to.z; w.k++;
        if (w.k >= w.pts.length) { w.p.visible = false; if (w.done) w.done(); continue; }
      } else { p.x += dx / d * v; p.z += dz / d * v; }
      let a = Math.atan2(dx, dz) - w.p.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a));
      w.p.rotation.y += a * Math.min(1, dt * 8);
      w.phase += dt * 7.5;
      animatePerson(w.p, w.phase, 0.7, 0);
    }
    return left;
  }

  // ---- the egg: she comes back for the sheet ----
  startEgg() {
    if (this.egg || this.era !== 'past') return;
    const R = this.cfg.room, g = this.girl, dx = (R.doors[0][0] + R.doors[0][1]) / 2;
    const [sc, sr] = this.cfg.seat.senior, ax = R.cols[sc] - 0.95, ry = R.rows[sr];
    const st = bl([dx, R.y0 - 1.0]);
    g.position.set(st.x, this.F, st.z);
    g.visible = true;
    g.userData.smile.visible = false;
    sit(g, false); g.userData.notebook.visible = false;
    this.egg = { phase: 'in', t: 0 };
    this.cls.walkers = [{ p: g, pts: [[dx, R.y0 - 1.0], [dx, R.y0 + 0.7], [ax, R.y0 + 0.7], [ax, ry - 0.45]].map(bl), k: 1, wait: 0, phase: 0, done: null }];
    // she must not vanish at the end of the walk: watch for the last point by hand
    this.cls.walkers[0].keep = true;
  }

  // ---- a frame ----
  tick(dt, player, hooks = {}) {
    this.t += dt;
    if (this.book.group.visible) this.book.tick(dt, this.t);
    this.sparkTick(dt, player, hooks.praying);
    for (const m of Object.values(this.marks)) if (m.visible) m.material.opacity = 0.55 + Math.sin(this.t * 3) * 0.25;
    // the wall going
    if (this.wallFade >= 0) {
      this.wallFade += dt;
      const k = Math.min(1, this.wallFade / 1.6);
      this.wallMat.opacity = 1 - k;
      for (const m of this.wall.material) { m.transparent = true; m.opacity = 1 - k; }
      if (k >= 1) { this.wall.visible = false; this.wallOpen = 1; this.wallFade = -1; }
    }
    const s = this.senior;
    // in his time: the class
    if (this.era === 'past' && this.cls) {
      const c = this.cls;
      c.t += dt;
      const arm = s.userData.arms[0];
      if (c.phase === 'writing' || c.phase === 'erasing') {
        // writing: small strokes; erasing: wide sweeps
        const big = c.phase === 'erasing';
        arm.rotation.x = -1.05 + Math.sin(this.t * (big ? 9 : 5)) * (big ? 0.08 : 0.03);
        arm.rotation.z = -0.15 + Math.sin(this.t * (big ? 9 : 3)) * (big ? 0.25 : 0.05);
        // he looks up at her now and then
        s.userData.head.rotation.y = c.phase === 'writing' && Math.sin(this.t * 0.9) > 0.8 ? 0.55 : 0;
        const tt = this.teacher.userData.arms[0];
        tt.rotation.x = -1.4 + Math.sin(this.t * 2) * 0.1;
        this.teacher.rotation.y = Math.sin(this.t * 0.3) > 0.6 ? Math.PI / 2 : -Math.PI / 2;
      }
      for (const [at, id] of [[1, 'c0'], [4, 'c1'], [hooks.eraseAt ?? 13, 'c2'], [hooks.bellAt ?? 21, 'c3']]) {
        if (c.t >= at && !c.said.has(id)) {
          c.said.add(id);
          if (id === 'c2') c.phase = 'erasing';
          if (id === 'c3') this.bell();
          hooks.say?.(id);
        }
      }
      if (c.phase === 'leaving') {
        const left = this.stepWalkers(dt);
        if (!left) { c.phase = 'empty'; hooks.say?.('empty'); }
      }
      if (c.phase === 'empty' || c.phase === 'letter') this.sheet.material.emissiveIntensity = 0.35 + Math.sin(this.t * 3) * 0.25;
      // the egg
      const e = this.egg;
      if (e) {
        const w = c.walkers[0], g = this.girl;
        if (e.phase === 'in') {
          // walk in, by hand so she stays at the end
          const to = w.pts[w.k], p = g.position, dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz), v = 1.0 * dt;
          if (d < v) { p.x = to.x; p.z = to.z; w.k++; if (w.k >= w.pts.length) { e.phase = 'read'; e.t = 0; g.rotation.y = Math.PI / 2; animatePerson(g, 0, 0, 0); } }
          else { p.x += dx / d * v; p.z += dz / d * v; g.rotation.y = Math.atan2(dx, dz); w.phase += dt * 7; animatePerson(g, w.phase, 0.7, 0); }
        } else if (e.phase === 'read') {
          e.t += dt;
          // she picks the sheet up and reads it
          if (e.t > 1.2 && this.sheet.visible) { this.sheet.visible = false; hooks.say?.('eggRead'); }
          const a = g.userData.arms;
          a[0].rotation.x = a[1].rotation.x = e.t > 1.2 ? -1.2 : -0.6;
          a[0].rotation.z = 0.25; a[1].rotation.z = -0.25;
          g.userData.head.rotation.x = 0.25;
          if (e.t > 4.0) { g.userData.smile.visible = true; g.userData.head.rotation.x = 0.05; }
          if (e.t > 5.5) {
            // she turns to the room, the sheet held to her, smiling, and goes
            const dx = player.x - g.position.x, dz = player.z - g.position.z;
            g.rotation.y = Math.atan2(dx, dz) * 0.4 + g.rotation.y * 0.6;
          }
          if (e.t > 8.5) {
            e.phase = 'out';
            for (const x of a) { x.rotation.x = -0.9; x.rotation.z = 0; }
            w.pts = w.pts.slice().reverse(); w.k = 1;
            hooks.say?.('eggDone');
          }
        } else if (e.phase === 'out') {
          const to = w.pts[w.k], p = g.position, dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz), v = 1.0 * dt;
          if (d < v) { p.x = to.x; p.z = to.z; w.k++; if (w.k >= w.pts.length) { g.visible = false; e.phase = 'gone'; } }
          else { p.x += dx / d * v; p.z += dz / d * v; g.rotation.y = Math.atan2(dx, dz); w.phase += dt * 7; animatePerson(g, w.phase, 0.7, 0); }
        }
      }
      return;
    }
    // now: he turns to the player when they are near
    if (this.seniorWhere === 'confess') return;
    const dx = player.x - s.position.x, dz = player.z - s.position.z;
    if (Math.hypot(dx, dz) < 8 && Math.abs(player.y - s.position.y) < 2) {
      let diff = Math.atan2(dx, dz) - s.rotation.y; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      s.rotation.y += diff * Math.min(1, dt * 3);
    }
    animatePerson(s, 0, 0, 0.02 + Math.sin(this.t * 1.6) * 0.015);
    s.userData.head.rotation.y = Math.sin(this.t * 0.7) * 0.15;
  }

  // the ending, upstairs at the corner: the two of them, in his time
  stageConfess() {
    const c = this.cfg.confess;
    this.placeSenior('confess');
    const g = this.girl, p = bl(c.girl);
    sit(g, false); g.userData.notebook.visible = false;
    g.position.set(p.x, c.floor, p.z);
    g.visible = true;
    g.userData.smile.visible = false;
    for (const a of g.userData.arms) { a.rotation.x = 0; a.rotation.z = 0; }
    g.userData.head.rotation.set(0, 0, 0);
    animatePerson(g, 0, 0, 0);
    animatePerson(this.senior, 0, 0, 0);
    const s = this.senior.position;
    g.rotation.y = Math.atan2(s.x - p.x, s.z - p.z);
    this.senior.rotation.y = Math.atan2(p.x - s.x, p.z - s.z);
  }
  // the shot for the ending: down the corridor at the two of them
  confessShot() {
    const c = this.cfg.confess, cam = bl(c.cam), a = bl(c.girl), b = bl(c.senior);
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
    return {
      pos: new THREE.Vector3(cam.x, c.floor + 1.75, cam.z),
      look: new THREE.Vector3(mx, c.floor + 1.2, mz),
      face: new THREE.Vector3(mx, c.floor + 1.45, mz),
    };
  }
  // back to how it was before they came in (the pause menu's restart)
  reset() {
    this.setEra('now');
    this.setTidy(false);
    this.placeSenior('door');
    this.book.group.visible = false;
    this.sheet.visible = false;
    this.girl.visible = false;
    this.wall.visible = true; this.wallOpen = 0; this.wallFade = -1;
    for (const m of this.wall.material) m.opacity = 1;
    for (const m of Object.values(this.marks)) m.visible = false;
  }
  glow(on) {
    const k = on ? 0.35 + Math.sin(this.t * 6) * 0.12 : 0;
    if (!on && !this.glowing) return;
    this.glowing = on;
    for (const m of this.glowMats) {
      if (on) { m.emissive.setHex(0xffb347); m.emissiveIntensity = k; }
      else { m.emissive.copy(m.userData.emissive0); m.emissiveIntensity = m.userData.ei0; }
    }
  }
  // gold motes drifting from the player to what is being turned back
  sparkTick(dt, player, target) {
    if (!this.sparks) {
      const n = 90, pos = new Float32Array(n * 3);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const c = document.createElement('canvas'); c.width = c.height = 32;
      const x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
      gr.addColorStop(0, 'rgba(255,240,190,1)'); gr.addColorStop(0.35, 'rgba(255,196,80,.8)'); gr.addColorStop(1, 'rgba(255,170,40,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
      this.sparks = new THREE.Points(g, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), color: 0xffc860, size: 0.09, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }));
      this.sparks.frustumCulled = false;
      this.sparkT = new Float32Array(n).map(() => Math.random());
      this.sparkO = new Float32Array(n * 3).map(() => (Math.random() - 0.5));
      this.I.scene.add(this.sparks);
    }
    const S = this.sparks;
    S.visible = !!target;
    if (!target) return;
    const a = S.geometry.attributes.position, n = this.sparkT.length;
    for (let i = 0; i < n; i++) {
      let t = this.sparkT[i] + dt * 0.7; if (t > 1) t -= 1; this.sparkT[i] = t;
      const o = i * 3, sw = Math.sin(t * Math.PI) * 0.9;
      a.setXYZ(i, player.x + (target.x - player.x) * t + this.sparkO[o] * sw,
        player.y + 1.2 + (target.y - player.y - 1.2) * t + Math.sin(t * Math.PI) * 0.6 + this.sparkO[o + 1] * sw,
        player.z + (target.z - player.z) * t + this.sparkO[o + 2] * sw);
    }
    a.needsUpdate = true;
  }
  // ---- the gold arrows on the floor: a route (Blender [X, Y, floor] points), shown ahead of the player ----
  setRoute(pts) {
    if (!this.arrows) {
      const shape = new THREE.Shape();
      shape.moveTo(0, 0.32); shape.lineTo(0.3, -0.05); shape.lineTo(0.17, -0.05); shape.lineTo(0, 0.14); shape.lineTo(-0.17, -0.05); shape.lineTo(-0.3, -0.05); shape.closePath();
      const g = new THREE.ShapeGeometry(shape); g.rotateX(-Math.PI / 2);   // pointing along −z, flat on the floor
      this.arrows = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xffc23d, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }), 48);
      this.arrows.frustumCulled = false;
      this.arrows.count = 0;
      this.I.scene.add(this.arrows);
      this.arrowM = new THREE.Matrix4(); this.arrowQ = new THREE.Quaternion(); this.arrowS = new THREE.Vector3(1, 1, 1);
    }
    this.route = pts ? pts.map(([X, Y, f]) => { const p = bl([X, Y]); return { x: p.x, z: p.z, f }; }) : null;
    this.arrows.visible = !!this.route;
  }
  tickRoute(player, grid) {
    if (!this.route || !this.arrows) return;
    const R = this.route;
    // the nearest point on the route (by segment), then arrows every 1.5 m onward, up to 24 m
    let best = { d: Infinity, k: 0, t: 0 };
    for (let k = 0; k + 1 < R.length; k++) {
      const a = R[k], b = R[k + 1], dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((player.x - a.x) * dx + (player.z - a.z) * dz) / L2));
      const px = a.x + dx * t, pz = a.z + dz * t, fy = a.f + (b.f - a.f) * t;
      const d = Math.hypot(player.x - px, player.z - pz) + Math.abs(player.y - fy) * 2;
      if (d < best.d) best = { d, k, t };
    }
    const spacing=this.routeKey==='wall' && player.y> .82 ? .85 : 1.5;
    const flow = (this.t * 1.2) % spacing;
    let n = 0, k = best.k, t = best.t, carry = 1.2 + flow, left = 24;
    let yRef = null;
    while (k + 1 < R.length && n < 48 && left > 0) {
      const a = R[k], b = R[k + 1], L = Math.hypot(b.x - a.x, b.z - a.z) || 0.001;
      let s = t * L + carry;
      while (s < L && n < 48 && left > 0) {
        const u = s / L, x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u, f = a.f + (b.f - a.f) * u;
        const y = grid.groundAt(x, z, f);
        yRef = Math.abs(y - f) < .32 ? y : f;
        this.arrowQ.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-(b.x - a.x), -(b.z - a.z)));
        this.arrowM.compose(new THREE.Vector3(x, yRef + 0.04, z), this.arrowQ, this.arrowS);
        this.arrows.setMatrixAt(n++, this.arrowM);
        s += spacing; left -= spacing;
      }
      carry = s - L; k++; t = 0;
    }
    this.arrows.count = n;
    this.arrows.instanceMatrix.needsUpdate = true;
  }
  // ---- the edges of the story: barriers that show themselves when one comes near ----
  makeGates() {
    this.gates = (this.cfg.gates ?? []).map(g => {
      const [X0, Y0, X1, Y1] = g.seg, a = bl([X0, Y0]), b = bl([X1, Y1]);
      const L = Math.hypot(b.x - a.x, b.z - a.z);
      const c = document.createElement('canvas'); c.width = 4; c.height = 64;
      const x = c.getContext('2d'), gr = x.createLinearGradient(0, 64, 0, 0);
      gr.addColorStop(0, '#ffdf00fc'); gr.addColorStop(.48, '#ffdf00aa'); gr.addColorStop(1, '#ffdf0000');
      x.fillStyle = gr; x.fillRect(0, 0, 4, 64);
      const gateTexture = new THREE.CanvasTexture(c); gateTexture.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(L, 2.6), new THREE.MeshBasicMaterial({ map: gateTexture, fog: false, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      m.position.set((a.x + b.x) / 2, g.floor + 1.3, (a.z + b.z) / 2);
      m.rotation.y = Math.atan2(-(b.z - a.z), b.x - a.x);
      this.I.scene.add(m);
      const pts = [];
      for (let s = 0; s <= L + 0.01; s += 0.3) pts.push({ x: a.x + (b.x - a.x) * s / L, z: a.z + (b.z - a.z) * s / L, r: 0.3 });
      return { ...g, a, b, mesh: m, pts, said: -1e9 };
    });
  }
  // the gates' share of the blockers, and whether the player has just walked up to one (say the line)
  gateTick(dt, player, on) {
    if (!this.gates) this.makeGates();
    let near = null;
    for (const g of this.gates) {
      const dx = g.b.x - g.a.x, dz = g.b.z - g.a.z, L2 = dx * dx + dz * dz;
      const t = Math.max(0, Math.min(1, ((player.x - g.a.x) * dx + (player.z - g.a.z) * dz) / L2));
      const d = Math.hypot(player.x - g.a.x - dx * t, player.z - g.a.z - dz * t);
      const close = on && d < 1.6 && Math.abs(player.y - g.floor) < 1.5;
      const want = close ? 0.9 : 0;
      g.mesh.material.opacity += (want - g.mesh.material.opacity) * Math.min(1, dt * 4);
      g.mesh.visible = g.mesh.material.opacity > 0.01;
      if (close && this.t - g.said > 8) { g.said = this.t; near = g; }
    }
    return near;
  }
  gateBlockers(on) { return on && this.gates ? this.gates.flatMap(g => g.pts) : []; }
  openWall() { if (this.wallOpen < 1 && this.wallFade < 0) this.wallFade = 0; }
}
