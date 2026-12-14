import {clipCampus} from './limits.js';
import {campusSign} from './signs.js';
// The campus: loads the Blender export (ntu.glb), batches it so the GPU draws a few hundred
// meshes instead of ~2,500, and reads a walk grid straight out of the geometry. Nothing here is
// hand-placed, so re-running ntu_scene.py and reloading the page is enough to see a change.
//
// On top of it go the detailed buildings from blender_test/video2building/practice (the list is
// buildings.js): each GLB is set down where its own local frame sits on the campus, the campus
// model's old version of what it covers is hidden, and the walk grid follows their floors,
// steps and walls. They were not built on level ground (the boulevard falls 0.86 m toward the
// gate), so the level campus model is bent to meet them (see makeTerrain).
//
// Axes are the GLB's: x east, y up, z south (glTF +z is Blender -y), metres, origin near the
// main gate (25.0172N, 121.5339E), the same frame as ntu_scene.py.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Where a player may walk: the detailed campus ground of ntu_scene.py (its RECT, in glTF axes).
// The simplified city around it is scenery only.
export const AREA = { x0: -45, x1: 770, z0: -140, z1: 110 };
const CELL = 0.25;            // walk-grid cell size in metres
const BAND = [0.35, 1.8];     // geometry crossing this height band (above the ground) stops a walker
const CAM_BAND = [2.5, 12];   // geometry crossing this band stops the camera (buildings only)
const CHUNK = 120;            // merged meshes are cut into tiles this wide so the camera can cull them
const INSTANCE_MIN = 4;       // a mesh reused this often becomes one InstancedMesh
const STEP = 0.35;            // the highest step a walker takes; a bigger drop is an edge
const GROUND_CAP = 1.2;       // an upward face of a detailed building up to this high is a floor
const UP = 0.7;               // a face whose normal points this much up is a floor, not a wall
const COARSE_SOLID = 3;       // a route-finding metre is closed when this many of its 16 cells are solid
const ROUTE_CLEAR = 0.5;      // the route's straight stretches keep this far (m) from anything solid
const FIELD_CELL = 4;         // the campus model is bent to the detailed buildings' ground on a lattice this fine (m)
const FIELD_TOL = 0.5;        // a floor of theirs this far (m) off the boulevard's grade is a platform or a pit, not the ground

// grid bits
export const SOLID = 1, WALL = 2, PLANT = 4, WATER = 8, ROOF = 16;
// surface kinds, for the map
export const SURF = { bare: 0, road: 1, paving: 2, lawn: 3, water: 4 };

const FLAT = /^(Ground|CityGround|Roads|RoadLines|Walkways|Lawns|Curbs|Water)/;
// long low things drawn as one object for the whole campus: where a detailed building stands
// they are cut away (in the shader and in the walk grid), not hidden whole
const THIN = /^(Walls|Fences|Hedges)/;
const NO_COLLIDE = /^(Text|CityGround|Ground$|NOCOL_)|碑文|木牌字|拉繩/;
// Hand-made collision, kept apart from the detailed look (see README「Blender 匯出規則」):
// an object named COL_<name> is never drawn, only walked into, and every visible object whose
// name starts with <name> stops blocking the walker. COL_舊總圖 stands in for 舊總圖, 舊總圖_窗框…
const COLLIDER = /^COL_/;
const colliderFor = name => name.replace(COLLIDER, '').replace(/[._]?\d+$/, '');
const IS_PLANT = /^(Palm|Tree|Shrub|Juniper|Cycas)|龍柏/;
const IS_SMALL = /^(StreetLamp|RoadSign)/;
const NOT_CAMERA = /^(傅鐘|Fences|Hedges|Walls)/;
const surfaceOf = name =>
  /^Roads|^RoadLines/.test(name) ? SURF.road
    : /^Lawns/.test(name) ? SURF.lawn
      : /^Walkways|^Curbs/.test(name) ? SURF.paving
        : /^Water/.test(name) ? SURF.water : -1;
// the detailed buildings name their parts freely; plants and what the ground is made of are
// read off object and material names
const O_PLANT = /tree|plant|veg|shrub|hedge|palm|juniper|ivy|bush|grass|flower|canopy|frond|leaf|leaves|bark|trunk|cards/i;
const surfaceOfMaterial = name =>
  /water|pool_water|pond/i.test(name) ? SURF.water
    : /asphalt|road(?!side)/i.test(name) ? SURF.road
      : /lawn|grass|turf|soil|litter|bed/i.test(name) ? SURF.lawn : SURF.paving;

const tick = () => new Promise(r => setTimeout(r, 0));

// ---------- loading ----------
// opts.overlays: { root: 'practice/', list: [{ id, name, frame, dz, files, anchors }], frames, overrides, grade }
// opts.textureCap: textures are decoded no larger than this (the GPU memory is the limit: the
// detailed buildings bring ~470 megapixels of photos at full size)
export async function loadWorld(url, { onProgress, onStatus, overlays = null, textureCap = 1024 } = {}) {
  const jobs = [{ url, base: true }];
  for (const b of overlays?.list ?? []) for (const f of b.files) jobs.push({ url: overlays.root + f, file: f, building: b });
  // download progress across every file: bytes so far over bytes expected (a file not started
  // yet is guessed at the average size of the ones that are)
  const seen = jobs.map(() => ({ loaded: 0, total: 0 }));
  const report = () => {
    const known = seen.filter(s => s.total), avg = known.length ? known.reduce((a, s) => a + s.total, 0) / known.length : 1;
    const total = seen.reduce((a, s) => a + (s.total || avg), 0), loaded = seen.reduce((a, s) => a + s.loaded, 0);
    onProgress?.(Math.min(1, loaded / total), loaded);
  };
  let parsed = 0;
  const results = new Array(jobs.length);
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const n = next++, job = jobs[n];
      try {
        results[n] = { ...job, gltf: await loadGLB(job.url, textureCap, (l, t) => { seen[n].loaded = l; seen[n].total = t || seen[n].total; report(); }) };
      } catch (error) {
        if (job.base) throw error;
        results[n] = { ...job, error };
      }
      seen[n].loaded = seen[n].total = seen[n].total || seen[n].loaded || 1;
      parsed++;
      if (jobs.length > 1) onStatus?.(`讀取模型 ${parsed}/${jobs.length}`);
      report();
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, jobs.length) }, worker));
  onStatus?.('整理場景：合併網格');
  await tick();

  const gltf = results[0].gltf;
  const root = gltf.scene;
  // Move the gate approach sign as a unit onto the planted median before collision and terrain processing.
  root.traverse(o => {
    if (o.name.startsWith('RoadSign') && Math.hypot(o.position.x-16.33,o.position.z-12.98)<.15) {
      o.position.set(5.7,.13,18.5);
    }
  });
  root.updateMatrixWorld(true);
  // Names are read off the top-level objects (parts parented to a building count as that
  // building). A whole campus parented to one empty, to move or scale it, is looked through.
  const hasMesh = o => { let found = false; o.traverse(c => { found ||= c.isMesh; }); return found; };
  let base = root;
  for (;;) {
    const kids = base.children.filter(hasMesh);
    if (kids.length === 1 && !kids[0].isMesh && kids[0].children.length > 1) base = kids[0]; else break;
  }
  let meshes = [];
  const colliders = [];
  root.traverse(o => {
    if (!o.isMesh) return;
    // the GLB's node name sits on the top-level object; multi-material meshes nest one level down
    let top = o; while (top.parent && top.parent !== base && top.parent !== root) top = top.parent;
    const name = top.name || o.name;
    (COLLIDER.test(name) || COLLIDER.test(o.name) ? colliders : meshes).push({ mesh: o, name, top, collider: true });
  });
  for (const m of meshes) delete m.collider;

  // named places, read from the campus model before anything of it is hidden
  const places = {};
  const boxes = {};
  for (const { mesh, name } of meshes) {
    const key = name.startsWith('傅鐘平台') ? 'fubell'
      : name.startsWith('傅鐘碑文銅牌') ? 'stele'
      : name.startsWith('台大正門警衛亭') ? 'gate'
        : name.startsWith('舊總圖') ? 'oldlib'
          : name.startsWith('總圖') ? 'mainlib'
            : name.startsWith('文學院') ? 'wenxue' : null;
    if (!key) continue;
    mesh.geometry.computeBoundingBox();
    const b = mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
    boxes[key] = boxes[key] ? boxes[key].union(b) : b;
  }
  for (const [k, b] of Object.entries(boxes)) {
    const c = b.getCenter(new THREE.Vector3());
    places[k] = { x: c.x, z: c.z, top: b.max.y, box: b };
  }

  const stats = { source: meshes.length, draws: 0, instanced: 0, merged: 0, triangles: 0, buildings: [], hidden: [], failed: [] };
  // the boulevard's ground as exported, before anything is bent: the checks are about the file
  const groundCheck = boulevardGround(meshes);

  // ---------- the detailed buildings ----------
  let site = null, terrain = null, clip = null, overlayRecs = [];
  const overlayAnchors = {};
  const done = results.slice(1).filter(r => r.gltf);
  for (const r of results.slice(1)) if (r.error) stats.failed.push({ file: r.file, id: r.building.id, why: r.error.message || String(r.error) });
  if (done.length) {
    onStatus?.('放上細模');
    await tick();
    const recs = overlayRecs;
    const skipped = new Set(), placeholderTris = [];
    var heldMats = new Map();
    for (const r of done) {
      const fr = overlays.frames[r.building.frame], dz = r.building.dz ?? 0;
      const scene = r.gltf.scene;
      scene.rotation.set(0, THREE.MathUtils.degToRad(fr.deg), 0);
      scene.position.set(fr.x, dz, -fr.y);
      scene.updateMatrixWorld(true);
      let tris = 0;
      scene.traverse(o => {
        if (!o.isMesh) return;
        let top = o; while (top.parent && top.parent !== scene) top = top.parent;
        const name = top.name || o.name;
        // PLACEHOLDERS (buildings.js): their white massing, left out, so the campus model's
        // own (textured) building stands there instead
        const matBase = (o.material?.name || '').replace(/\.\d+$/, '');
        if (overlays.placeholders?.some(p => name.startsWith(p) || matBase === p)) { skipped.add(`${name} (${o.material?.name})`); placeholderTris.push(worldTriangles(o)); return; }
        // COL_ works here as in the campus model: walked into, never drawn
        if (COLLIDER.test(name) || COLLIDER.test(o.name)) {
          colliders.push({ mesh: o, name: COLLIDER.test(name) ? name : o.name, collider: true, overlay: r.building.id, file: r.file });
          return;
        }
        const mat = o.material;
        if (r.building.id === 'fu' && name === 'Asphalt') mat.color.setScalar(.74);
        const plant = O_PLANT.test(name) || O_PLANT.test(mat.name || '') || mat.alphaTest > 0;
        const rec = { mesh: o, name, overlay: r.building.id, file: r.file, plant, kind: surfaceOfMaterial(mat.name || ''), matName: mat.name || '' };
        // REVEAL (buildings.js): a building the game shows only later; it walks and collides as
        // usual, but is drawn on its own (own meshes, own copies of its materials) so it can be
        // hidden and brought back
        if (overlays.hold?.test(name)) rec.hold = true;
        rec.tri = worldTriangles(o);
        tris += rec.tri.tris;
        recs.push(rec);
        // what the walk grid needs is read off the material's own name above; for drawing, one
        // material per look (the exports repeat the same one under many names), recoloured first
        // where RETINT in buildings.js says so
        o.material = sameMaterial(retint(mat, overlays.retint));
        if (rec.hold) {
          if (!heldMats.has(o.material)) heldMats.set(o.material, o.material.clone());
          o.material = heldMats.get(o.material);
        }
      });
      stats.buildings.push({ id: r.building.id, file: r.file, triangles: tris });
      // the points the game needs from this building, in campus coordinates
      for (const [k, a] of Object.entries(r.building.anchors ?? {})) {
        const at = Array.isArray(a) ? a : a.at;
        const p = localToCampus(fr, at[0], at[1]);
        const anchor = { x: p.x, z: p.z };
        if (a.face) { const t = THREE.MathUtils.degToRad(fr.deg), fx = a.face[0], fy = a.face[1]; anchor.face = { x: fx * Math.cos(t) - fy * Math.sin(t), z: -(fx * Math.sin(t) + fy * Math.cos(t)) }; }
        anchor.y = (a.z ?? [0.8, 1.3]).map(v => v + dz);
        overlayAnchors[k] = anchor;
      }
    }
    stats.materials = materialPool.size;
    stats.retinted = [...retinted.keys()];
    stats.placeholders = [...skipped].sort();
    orientDirections(recs); openLibraryEntrance(recs,meshes);
    materialPool.clear();
    retinted.clear();
    onStatus?.('找出被細模蓋住的舊建築');
    await tick();
    // the ground they stand on, and the campus model bent to it (see makeTerrain)
    const t0 = performance.now();
    terrain = overlays.grade ? makeTerrain(overlays.grade, overlays.frames, recs) : null;
    site = buildSiteMasks(recs, terrain);
    clip = placeholderTris.length ? buildClipMask(recs, placeholderTris, terrain, site) : null;
    // the campus model's own version of what the detailed buildings now show: hidden (or, where it
    // stood under their white massing, kept but cut back to what the detailed parts leave free)
    const { hide, clipped } = hiddenByOverlays(meshes, site, overlays.overrides ?? {}, clip);
    stats.hidden = [...hide].sort();
    stats.clipped = [...clipped].sort();
    meshes = meshes.filter(m => !hide.has(m.name));
    for (const m of meshes) if (clipped.has(m.name)) m.clipped = true;
    if (terrain) {
      onStatus?.('把校園地面接到細模的高度');
      await tick();
      bendCampus([...meshes, ...colliders.filter(c => !c.overlay)], terrain, recs.some(r => r.matName === "m3s_asphalt"));
      stats.terrain = { ...terrain.stats, ms: Math.round(performance.now() - t0) };
    }
    joinLibraryRoad(meshes, recs);
    meshes.push(...recs);
  }

  const group = new THREE.Group();
  group.name = 'campus';

  const signs=new Set();
  for (const rec of meshes) if (rec.overlay && !signs.has(rec.mesh.material)) {
    signs.add(rec.mesh.material);
    campusSign(rec.mesh.material);
  }
  if(site && terrain)backSite(group,terrain,meshes);
  // ---------- batching ----------
  // the campus model's ground and long walls get a copy of their material that leaves a hole
  // wherever a detailed building brings its own floor (see siteMaterial)
  const siteCopies = new Map();
  const materialFor = (m, cls) => {
    const material = m.mesh.material;
    if (!site || !cls) return material;
    const key = material.uuid + '|' + cls;
    if (!siteCopies.has(key)) siteCopies.set(key, cls === 3 ? clipMaterial(material, clip) : siteMaterial(material, cls === 1 ? 'r' : 'g', site));
    return siteCopies.get(key);
  };
  const classOf = m => (m.overlay ? 0 : FLAT.test(m.name) ? 1 : THIN.test(m.name) ? 2 : m.clipped ? 3 : 0);
  const byGeometry = new Map();
  for (const m of meshes) {
    const k = m.mesh.geometry.uuid + '|' + m.mesh.material.uuid;
    if (!byGeometry.has(k)) byGeometry.set(k, []);
    byGeometry.get(k).push(m);
  }
  const loose = [];
  for (const list of byGeometry.values()) {
    if (list.length < INSTANCE_MIN || classOf(list[0]) || list[0].hold) { loose.push(...list); continue; }
    const { geometry, material } = list[0].mesh;
    const inst = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach((m, i) => inst.setMatrixAt(i, m.mesh.matrixWorld));
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.castShadow = true; inst.receiveShadow = true;
    inst.name = list[0].name.replace(/[\d_.]+$/, '');
    group.add(inst);
    stats.instanced++;
  }
  const pieces = new Map();
  const box = new THREE.Box3(), centre = new THREE.Vector3();
  for (const m of loose) {
    const { mesh, name } = m;
    const g = mesh.geometry.clone();
    g.applyMatrix4(mesh.matrixWorld);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    g.morphAttributes = {};
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
    box.setFromBufferAttribute(g.attributes.position).getCenter(centre);
    const cls = classOf(m), flat = FLAT.test(name);
    // merged in 120 m tiles, so the camera (and the sun's shadow box) can leave out what it does
    // not see; a detailed building's file is never merged with another's
    const where = `${m.hold ? 'hold|' : ''}${m.overlay ? m.file + '|' : ''}${Math.floor(centre.x / CHUNK)},${Math.floor(centre.z / CHUNK)}`;
    const key = `${mesh.material.uuid}|${cls}|${flat ? 1 : 0}|${where}`;
    if (!pieces.has(key)) pieces.set(key, { material: materialFor(m, cls), flat, hold: !!m.hold, list: [] });
    pieces.get(key).list.push(g);
    // The 25 cm site mask can cut past the edge of the entrance road.
    // Lap a recessed copy underneath both pavements without changing collision.
    if (m.overlay === 'fu' && name === 'Asphalt') {
      // Lift only the outer edge to meet the base road. Keep the plaza curb level.
      const v = g.attributes.position;
      for (let i=0; i<v.count; i++) {
        if (v.getZ(i)<32.1 || v.getX(i)<-1.9) v.setY(i,v.getY(i)+.052);
      }
      const apron = g.clone().translate(-centre.x,0,-centre.z);
      apron.scale(1.08,1,1.08).translate(centre.x,-.012,centre.z);
      pieces.get(key).list.push(apron);
    }
  }
  const held = [];
  for (const { material, flat, hold, list } of pieces.values()) {
    const merged = list.length === 1 ? list[0] : mergeGeometries(list, false);
    if (!merged) continue;
    merged.computeBoundingSphere();
    const m = new THREE.Mesh(merged, material);
    m.castShadow = !flat; m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    if (hold) held.push(m);
    group.add(m);
    stats.merged++;
  }
  group.traverse(o => {
    if (!o.isMesh) return;
    stats.draws++;
    const tris = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
    stats.triangles += tris * (o.isInstancedMesh ? o.count : 1);
  });

  // road markings of the game's own along their roads (CENTER_LINES in buildings.js)
  if (overlays?.lines?.length && overlayRecs.length) {
    const lines = centerLines(overlayRecs, overlays.lines, overlays.frames);
    if (lines) { group.add(lines.group); stats.draws += lines.group.children.length; }
    stats.centerLines = lines?.stats ?? [];
  }

  onStatus?.('計算碰撞與小地圖');
  await tick();
  const replaced = [...new Set(colliders.map(c => colliderFor(c.name)).filter(Boolean))];
  const grid = buildGrid(meshes, colliders, replaced, site, terrain);
  grid.groundCheck = groundCheck;
  stats.colliders = colliders.length;
  for (const m of meshes) delete m.tri;
  await tick();

  // the checks are about the campus export; then the detailed 傅鐘 (if any) takes over the
  // bell and the 碑文 the game walks the player to
  const checks = checkModel(places, grid);
  for (const f of stats.failed) checks.push({ ok: false, text: `細模載入失敗：${f.file}（${f.why}）。這棟先用校園模型的舊版本。` });
  if (overlayAnchors.bell) places.fubell = { ...places.fubell, x: overlayAnchors.bell.x, z: overlayAnchors.bell.z };
  if (overlayAnchors.stele) {
    const a = overlayAnchors.stele, y0 = a.y[0], y1 = a.y[1];
    places.stele = {
      x: a.x, z: a.z, face: a.face,
      box: new THREE.Box3(new THREE.Vector3(a.x - 0.2, y0, a.z - 0.2), new THREE.Vector3(a.x + 0.2, y1, a.z + 0.2)),
      // where to stand to read it: in front of it, on the side it faces
      read: a.face ? { x: a.x + a.face.x * 0.9, z: a.z + a.face.z * 0.9 } : null,
    };
  }
  // the loader's own scenes are never drawn, so their copies are simply left for the garbage collector
  return { group, grid, places, stats, checks, site, terrain, held };
}

// The boulevard's ground in the campus export (x 20..270, z −12..22): the median height of its
// ground faces, for checkModel. Read before anything is hidden or bent.
function boulevardGround(meshes) {
  const x0 = 20, x1 = 270, z0 = -12, z1 = 22, W = Math.round((x1 - x0) / CELL), H = Math.round((z1 - z0) / CELL);
  const top = new Float32Array(W * H).fill(-Infinity);
  const R = makeRaster(x0, z0, CELL, W, H);
  for (const m of meshes) {
    const kind = surfaceOf(m.name);
    if (kind < 0 || kind === SURF.water) continue;
    const { w, index, tris } = worldTriangles(m.mesh);
    for (let t = 0; t < tris; t++) {
      const a = (index ? index[t * 3] : t * 3) * 3, b = (index ? index[t * 3 + 1] : t * 3 + 1) * 3, c = (index ? index[t * 3 + 2] : t * 3 + 2) * 3;
      const ay = w[a + 1], by = w[b + 1], cy = w[c + 1];
      if (Math.max(ay, by, cy) >= BAND[0] || Math.min(ay, by, cy) <= -1) continue;
      if (Math.max(w[a], w[b], w[c]) < x0 || Math.min(w[a], w[b], w[c]) > x1 || Math.max(w[a + 2], w[b + 2], w[c + 2]) < z0 || Math.min(w[a + 2], w[b + 2], w[c + 2]) > z1) continue;
      R.fill(w[a], w[a + 2], w[b], w[b + 2], w[c], w[c + 2], (k, w0, w1, w2, A) => {
        const y = (w1 * ay + w2 * by + w0 * cy) / A;
        if (y > top[k]) top[k] = y;
      });
    }
  }
  const sample = [];
  for (let z = z0; z <= z1; z += 2) for (let x = x0; x <= x1; x += 5) {
    const k = R.cellZ(z) * W + R.cellX(x);
    if (k >= 0 && k < W * H && top[k] > -Infinity) sample.push(top[k]);
  }
  sample.sort((a, b) => a - b);
  return sample.length > 20 ? sample[sample.length >> 1] : null;
}

// One material per look: the exports bring the same material many times over (each GLB its own
// copy, Blender's .001 duplicates), and only one copy can be merged into one draw. Two count as the
// same when every setting matches, textures by identity (texturePlugin already shares each picture).
const materialPool = new Map();
const MAT_SKIP = new Set(['uuid', 'name', 'id', 'userData', 'version', '_listeners']);
function sameMaterial(material) {
  if (Array.isArray(material)) return material;
  const parts = [];
  for (const k of Object.keys(material).sort()) {
    if (MAT_SKIP.has(k)) continue;
    const v = material[k];
    if (v === null || v === undefined || typeof v === 'boolean' || typeof v === 'number' || typeof v === 'string') parts.push(`${k}=${v}`);
    else if (typeof v === 'function') continue;
    else if (v.isTexture) parts.push(`${k}=T${v.uuid}`);
    else if (v.isColor) parts.push(`${k}=${v.getHexString()}`);
    else if (typeof v.toArray === 'function') parts.push(`${k}=${v.toArray().join(',')}`);
    else { try { parts.push(`${k}=${JSON.stringify(v)}`); } catch { return material; } }
  }
  const key = parts.join(';');
  if (!materialPool.has(key)) materialPool.set(key, material);
  return materialPool.get(key);
}

// RETINT (buildings.js): a material of theirs drawn in another colour in the game only. The colour
// multiplies the texture, in linear RGB like glTF's baseColorFactor; a Blender copy (name.001) counts
// as its original. One recoloured copy per material.
const retinted = new Map();
function retint(material, rules) {
  if (!rules?.length || Array.isArray(material)) return material;
  const base = (material.name || '').replace(/\.\d+$/, '');
  const rule = rules.find(r => r.names.includes(base));
  if (!rule) return material;
  if (!retinted.has(material.name)) retinted.set(material.name, new Map());
  const copies = retinted.get(material.name);
  if (!copies.has(material)) {
    const m = material.clone();
    m.color.multiply(new THREE.Color().setRGB(...rule.color, THREE.LinearSRGBColorSpace));
    copies.set(material, m);
  }
  return copies.get(material);
}

// CENTER_LINES (buildings.js): a double line down the middle of a road of theirs, in the game only.
// The road (every triangle of the named material) is sliced across every half metre along its
// frame's X axis. Where the slice is one strip between minWidth and maxWidth wide, its middle, and
// the road's height there, is a point of the line; a wider slice (a junction, a side road joining)
// or none (paving instead of asphalt) breaks it.
const LINE_STEP = 0.5, LINE_RISE = 0.012;
function centerLines(recs, rules, frames) {
  const group = new THREE.Group(), stats = [];
  group.name = 'CenterLines';
  for (const rule of rules) {
    const pos = [];
    const fr = frames[rule.frame];
    if (!fr) continue;
    const t = THREE.MathUtils.degToRad(fr.deg), c = Math.cos(t), s = Math.sin(t);
    // the road's triangles as (along, across, height) in the frame
    const tris = [];
    let xMin = Infinity, xMax = -Infinity;
    for (const r of recs) {
      if (r.matName.replace(/\.\d+$/, '') !== rule.material) continue;
      const { w, index, tris: n } = r.tri;
      for (let k = 0; k < n; k++) {
        const p = new Float64Array(9);
        for (let v = 0; v < 3; v++) {
          const i = (index ? index[k * 3 + v] : k * 3 + v) * 3;
          const X = w[i] - fr.x, Y = -w[i + 2] - fr.y;
          p[v * 3] = X * c + Y * s; p[v * 3 + 1] = -X * s + Y * c; p[v * 3 + 2] = w[i + 1];
        }
        tris.push(p);
        xMin = Math.min(xMin, p[0], p[3], p[6]); xMax = Math.max(xMax, p[0], p[3], p[6]);
      }
    }
    if (!tris.length) continue;
    // one slice: the strips (merged pieces) across the road at x, each with its pieces for heights
    const slice = x => {
      const segs = [];
      for (const p of tris) {
        const ends = [];
        for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
          const xa = p[a * 3], xb = p[b * 3];
          if ((xa - x) * (xb - x) > 0 || xa === xb) continue;
          const u = (x - xa) / (xb - xa);
          ends.push([p[a * 3 + 1] + u * (p[b * 3 + 1] - p[a * 3 + 1]), p[a * 3 + 2] + u * (p[b * 3 + 2] - p[a * 3 + 2])]);
        }
        if (ends.length < 2) continue;
        ends.sort((e, f) => e[0] - f[0]);
        if (ends[ends.length - 1][0] - ends[0][0] > 1e-6) segs.push([ends[0], ends[ends.length - 1]]);
      }
      segs.sort((e, f) => e[0][0] - f[0][0]);
      const strips = [];
      for (const g of segs) {
        const last = strips[strips.length - 1];
        if (last && g[0][0] <= last.y1 + 0.05) { last.y1 = Math.max(last.y1, g[1][0]); last.segs.push(g); }
        else strips.push({ y0: g[0][0], y1: g[1][0], segs: [g] });
      }
      return strips;
    };
    const heightAt = (strip, y) => {
      let h = -Infinity;
      for (const [[ya, za], [yb, zb]] of strip.segs) if (y >= ya - 1e-6 && y <= yb + 1e-6) h = Math.max(h, za + (y - ya) / ((yb - ya) || 1) * (zb - za));
      return h;
    };
    // the middle of the road, run by run
    const runs = [];
    let run = null;
    for (let x = Math.ceil(xMin / LINE_STEP) * LINE_STEP; x <= xMax; x += LINE_STEP) {
      const ok = slice(x).filter(st => st.y1 - st.y0 >= rule.minWidth && st.y1 - st.y0 <= rule.maxWidth);
      const prev = run && run[run.length - 1];
      const st = ok.sort((a, b) => Math.abs((a.y0 + a.y1) / 2 - (prev ? prev.y : 0)) - Math.abs((b.y0 + b.y1) / 2 - (prev ? prev.y : 0)))[0];
      const y = st && (st.y0 + st.y1) / 2;
      if (!st || (prev && Math.abs(y - prev.y) > 1)) { if (run) runs.push(run); run = null; }
      if (!st) continue;
      const h = heightAt(st, y);
      if (!Number.isFinite(h)) { if (run) runs.push(run); run = null; continue; }
      (run ??= []).push({ x, y, h });
    }
    if (run) runs.push(run);
    // two lines per run, each `width` wide with `gap` between them; the middle smoothed over ±1 m
    const half = rule.width / 2, off = rule.gap / 2 + half;
    let metres = 0, pieces = 0;
    const world = (x, y, h) => [fr.x + x * c - y * s, h + LINE_RISE, -(fr.y + x * s + y * c)];
    for (const r of runs) {
      if (r.length < 6) continue;
      const ys = r.map((_, i) => { let a = 0, n = 0; for (let j = Math.max(0, i - 2); j <= Math.min(r.length - 1, i + 2); j++) { a += r[j].y; n++; } return a / n; });
      for (let i = 0; i + 1 < r.length; i++) {
        const p = r[i], q = r[i + 1];
        for (const side of [-off, off]) {
          const a0 = world(p.x, ys[i] + side - half, p.h), a1 = world(p.x, ys[i] + side + half, p.h);
          const b0 = world(q.x, ys[i + 1] + side - half, q.h), b1 = world(q.x, ys[i + 1] + side + half, q.h);
          pos.push(...a0, ...b0, ...b1, ...a0, ...b1, ...a1);
        }
      }
      metres += r[r.length - 1].x - r[0].x;
      pieces++;
    }
    stats.push({ material: rule.material, pieces, metres: Math.round(metres) });
    if (!pos.length) continue;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    geometry.computeBoundingSphere();
    // the quads face up or down depending on which way round they were made: drawn from both sides
    const material = new THREE.MeshStandardMaterial({ color: rule.color ?? '#dcaa1e', roughness: 0.8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
    material.name = 'CenterLines';
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'CenterLines_' + rule.material;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
  }
  return group.children.length ? { group, stats } : null;
}

// ---------- the ground under the detailed buildings ----------
// The detailed buildings were not all built on level ground: the boulevard falls 0.86 m from 傅鐘
// toward the gate (GRADE in buildings.js), the 文學院 has slopes of its own, the library's plazas
// are raised. The campus model is level, so where it shows between them it is bent to meet them:
// a height for every point of the walk area that, near a detailed building, is the lowest ground
// of that building there, and in between runs on smoothly (a stretched membrane: every free point
// is the average of its neighbours) to the boulevard's grade at the edge of the walk area. Outside
// the walk area, the grade alone.
//
// The height is kept on a lattice of FIELD_CELL squares, each cut in two along the same diagonal,
// and is a flat plane over each half: anything cut along those lines lies flat on one half and is
// lifted exactly, so layers that lie on each other (a lawn on the ground) stay on each other.
function makeTerrain(grade, frames, recs) {
  const fr = frames[grade.frame], t = THREE.MathUtils.degToRad(fr.deg), cs = Math.cos(t), sn = Math.sin(t);
  const P = grade.points;
  // the boulevard's own X (its local frame) at a campus point, and the grade there
  const along = (x, z) => (x - fr.x) * cs + (-z - fr.y) * sn;
  const profile = X => {
    if (X <= P[0][0]) return P[0][1];
    for (let i = 1; i < P.length; i++) if (X <= P[i][0]) return P[i - 1][1] + (P[i][1] - P[i - 1][1]) * (X - P[i - 1][0]) / (P[i][0] - P[i - 1][0]);
    return P[P.length - 1][1];
  };
  const slope = (x, z) => profile(along(x, z));

  const C = FIELD_CELL, X0 = Math.floor(AREA.x0 / C) * C, Z0 = Math.floor(AREA.z0 / C) * C;
  const NX = Math.ceil((AREA.x1 - X0) / C), NZ = Math.ceil((AREA.z1 - Z0) / C), RW = NX + 1;
  const X1 = X0 + NX * C, Z1 = Z0 + NZ * C;
  const f = new Float32Array(RW * (NZ + 1)), pin = new Float32Array(RW * (NZ + 1)).fill(Infinity);
  // the lowest ground of the detailed buildings, sampled every metre; each sample counts for the
  // lattice point nearest to it
  const SW = X1 - X0, SH = Z1 - Z0;
  const R = makeRaster(X0, Z0, 1, SW, SH);
  for (const rec of recs) {
    if (rec.plant || rec.kind === SURF.water) continue;
    const { w, index, tris } = rec.tri;
    for (let q = 0; q < tris; q++) {
      const a = (index ? index[q * 3] : q * 3) * 3, b = (index ? index[q * 3 + 1] : q * 3 + 1) * 3, c = (index ? index[q * 3 + 2] : q * 3 + 2) * 3;
      const ax = w[a], ay = w[a + 1], az = w[a + 2], bx = w[b], by = w[b + 1], bz = w[b + 2], cx = w[c], cy = w[c + 1], cz = w[c + 2];
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
      const ny = uz * vx - ux * vz, len = Math.hypot(uy * vz - uz * vy, ny, ux * vy - uy * vx) || 1;
      if (Math.abs(ny) / len <= UP) continue;
      R.fill(ax, az, bx, bz, cx, cz, (k, w0, w1, w2, A) => {
        const y = (w1 * ay + w2 * by + w0 * cy) / A;
        const px = X0 + (k % SW) + 0.5, pz = Z0 + ((k / SW) | 0) + 0.5;
        if (Math.abs(y - slope(px, pz)) > (rec.kind===SURF.road ? 1.25 : FIELD_TOL)) return;
        const n = Math.round((pz - Z0) / C) * RW + Math.round((px - X0) / C);
        if (y < pin[n]) pin[n] = y;
      });
    }
  }
  // the edge of the lattice keeps to the grade where no building reaches it; the rest is relaxed
  let pinned = 0;
  const free = [];
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
    const n = j * RW + i;
    if (pin[n] < Infinity) { f[n] = pin[n]; pinned++; continue; }
    f[n] = slope(X0 + i * C, Z0 + j * C);
    if (i > 0 && j > 0 && i < NX && j < NZ) free.push(n);
  }
  const loose = Int32Array.from(free);
  let it = 0;
  for (; it < 5000; it++) {
    let worst = 0;
    for (let q = 0; q < loose.length; q++) {
      const n = loose[q];
      const d = 1.9 * ((f[n - 1] + f[n + 1] + f[n - RW] + f[n + RW]) * 0.25 - f[n]);
      f[n] += d;
      if (d > worst) worst = d; else if (-d > worst) worst = -d;
    }
    if (worst < 2e-4) break;
  }
  let lo = Infinity, hi = -Infinity;
  for (let n = 0; n < f.length; n++) { if (f[n] < lo) lo = f[n]; if (f[n] > hi) hi = f[n]; }

  // the height at any point: the plane over its half-square inside the lattice, the grade outside
  const at = (x, z) => {
    const u = (x - X0) / C, v = (z - Z0) / C;
    if (!(u >= 0 && v >= 0 && u <= NX && v <= NZ)) return slope(x, z);
    const i = Math.min(NX - 1, Math.floor(u)), j = Math.min(NZ - 1, Math.floor(v));
    const fu = u - i, fv = v - j, n = j * RW + i;
    const f00 = f[n], f10 = f[n + 1], f01 = f[n + RW], f11 = f[n + RW + 1];
    return fu >= fv ? f00 + fu * (f10 - f00) + fv * (f11 - f10) : f00 + fv * (f01 - f00) + fu * (f11 - f01);
  };
  // the lines along which `at` bends: inside the lattice its rows, columns and diagonals; outside,
  // the corners of the grade (lines across the boulevard)
  const inside = { x0: X0, x1: X1, z0: Z0, z1: Z1 };
  const latticeCuts = [
    { a: 1, b: 0, c0: X0, step: C },        // x = X0 + kC
    { a: 0, b: 1, c0: Z0, step: C },        // z = Z0 + kC
    { a: 1, b: -1, c0: X0 - Z0, step: C },  // x − z = X0 − Z0 + kC (the diagonals)
  ];
  const gradeCuts = { a: cs, b: -sn, at: P.map(p => p[0] + fr.x * cs + fr.y * sn) };   // along(x, z) = P[i][0]
  return {
    at, slope, inside, latticeCuts, gradeCuts,
    stats: { pinned, free: loose.length, iterations: it, range: [Math.round(lo * 100) / 100, Math.round(hi * 100) / 100] },
  };
}

// Bend the campus model onto the terrain: its ground layers, walls, fences and hedges are cut along
// the terrain's bends and each corner lifted to the height there; everything else (buildings,
// trees, lamps) is moved up or down whole, to the lowest ground under it, so nothing floats.
function bendCampus(list, terrain, libraryLane) {
  const bend = new Map(), lift = new Map();
  for (const m of list) {
    if (!m.collider && (FLAT.test(m.name) || THIN.test(m.name))) bend.set(m.mesh, m.name);
    else {
      const key = m.top ?? m.mesh;
      if (!lift.has(key)) lift.set(key, []);
      lift.get(key).push(m.mesh);
    }
  }
  const b = new THREE.Box3(), part = new THREE.Box3();
  for (const meshes of lift.values()) {
    b.makeEmpty();
    for (const mesh of meshes) {
      mesh.geometry.computeBoundingBox();
      b.union(part.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld));
    }
    if (b.isEmpty()) continue;
    const cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2;
    const dy = Math.min(terrain.at(cx, cz), terrain.at(b.min.x, b.min.z), terrain.at(b.max.x, b.min.z), terrain.at(b.min.x, b.max.z), terrain.at(b.max.x, b.max.z));
    for (const mesh of meshes) mesh.matrixWorld.elements[13] += dy;
  }
  // CityGround lies under Ground everywhere inside the walk area (and gets the same holes), so
  // only its part outside is kept
  for (const [mesh, name] of bend) {
    // Remove the old diagonal curb across the reconstructed junction.
    const cut = libraryLane && name === 'Curbs' ? {x0:87.9,x1:97.2,z0:-31.5,z1:-20.1} : null;
    mesh.geometry = bendGeometry(mesh.geometry, mesh.matrixWorld, terrain, /^CityGround/.test(name) ? AREA : cut);
    mesh.matrixWorld.identity();
  }
}

// A copy of `geometry` in world space, cut along the terrain's bends and lifted onto it.
// `drop`: a rectangle (x0, x1, z0, z1) whose inside is left out.
function bendGeometry(geometry, matrixWorld, terrain, drop = null) {
  const g = geometry.clone().applyMatrix4(matrixWorld);
  const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv, idx = g.index;
  const out = { p: [], n: [], u: [] };
  const vert = i => [pos.getX(i), pos.getY(i), pos.getZ(i), nor ? nor.getX(i) : 0, nor ? nor.getY(i) : 1, nor ? nor.getZ(i) : 0, uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0];
  const { inside: box, latticeCuts, gradeCuts } = terrain;
  const emit = (poly, height) => {
    for (let k = 1; k + 1 < poly.length; k++) for (const v of [poly[0], poly[k], poly[k + 1]]) {
      out.p.push(v[0], v[1] + height(v[0], v[2]), v[2]);
      out.n.push(v[3], v[4], v[5]);
      out.u.push(v[6], v[7]);
    }
  };
  const tris = idx ? idx.count / 3 : pos.count / 3;
  for (let t = 0; t < tris; t++) {
    let poly = [vert(idx ? idx.getX(t * 3) : t * 3), vert(idx ? idx.getX(t * 3 + 1) : t * 3 + 1), vert(idx ? idx.getX(t * 3 + 2) : t * 3 + 2)];
    const outside = [];
    // split off what lies outside the lattice (four cuts), keep the middle
    for (const [a, b, c, keepAbove] of [[1, 0, box.x0, true], [1, 0, box.x1, false], [0, 1, box.z0, true], [0, 1, box.z1, false]]) {
      if (poly.length < 3) break;
      const [below, above] = cutPolygon(poly, a, b, c);
      if (keepAbove) { if (below.length >= 3) outside.push(below); poly = above; } else { if (above.length >= 3) outside.push(above); poly = below; }
    }
    if (drop) {
      // the part inside `drop` goes (the same four cuts, discarding the middle)
      const keep = [];
      let mid = poly;
      for (const [a, b, c, keepAbove] of [[1, 0, drop.x0, true], [1, 0, drop.x1, false], [0, 1, drop.z0, true], [0, 1, drop.z1, false]]) {
        if (mid.length < 3) break;
        const [below, above] = cutPolygon(mid, a, b, c);
        if (keepAbove) { if (below.length >= 3) keep.push(below); mid = above; } else { if (above.length >= 3) keep.push(above); mid = below; }
      }
      for (const p of keep) for (const piece of cutLattice(p, latticeCuts)) emit(piece, terrain.at);
    } else if (poly.length >= 3) for (const piece of cutLattice(poly, latticeCuts)) emit(piece, terrain.at);
    for (const p of outside) for (const piece of cutAt(p, gradeCuts.a, gradeCuts.b, gradeCuts.at)) emit(piece, terrain.slope);
  }
  const res = new THREE.BufferGeometry();
  res.setAttribute('position', new THREE.Float32BufferAttribute(out.p, 3));
  res.setAttribute('normal', new THREE.Float32BufferAttribute(out.n, 3));
  res.setAttribute('uv', new THREE.Float32BufferAttribute(out.u, 2));
  return res;
}

// Split a convex polygon (vertices [x, y, z, ...attributes]) by the line a·x + b·z = c: [below, above].
// A corner within a hair of the line counts as on it (an earlier cut left it there), so no slivers.
function cutPolygon(poly, a, b, c) {
  const below = [], above = [];
  const side = p => { const d = a * p[0] + b * p[2] - c; return Math.abs(d) < 1e-6 ? 0 : d; };
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    const dp = side(p), dq = side(q);
    if (dp <= 0) below.push(p);
    if (dp >= 0) above.push(p);
    if ((dp < 0 && dq > 0) || (dp > 0 && dq < 0)) {
      const s = dp / (dp - dq), r = p.map((v, k) => v + (q[k] - v) * s);
      below.push(r); above.push(r);
    }
  }
  return [below, above];
}

// Cut a polygon along every line a·x + b·z = c0 + k·step it crosses.
function cutEvery(poly, a, b, c0, step) {
  let lo = Infinity, hi = -Infinity;
  for (const p of poly) { const l = a * p[0] + b * p[2]; if (l < lo) lo = l; if (l > hi) hi = l; }
  const out = [];
  let rest = poly;
  for (let k = Math.floor((lo - c0) / step) + 1; c0 + k * step < hi; k++) {
    const [below, above] = cutPolygon(rest, a, b, c0 + k * step);
    if (below.length >= 3) out.push(below);
    rest = above;
    if (rest.length < 3) return out;
  }
  out.push(rest);
  return out;
}

// Cut a polygon along the lines a·x + b·z = c for each c in `values` (sorted).
function cutAt(poly, a, b, values) {
  let lo = Infinity, hi = -Infinity;
  for (const p of poly) { const l = a * p[0] + b * p[2]; if (l < lo) lo = l; if (l > hi) hi = l; }
  const out = [];
  let rest = poly;
  for (const c of values) {
    if (c <= lo || c >= hi) continue;
    const [below, above] = cutPolygon(rest, a, b, c);
    if (below.length >= 3) out.push(below);
    rest = above;
    if (rest.length < 3) return out;
  }
  out.push(rest);
  return out;
}

function cutLattice(poly, cuts) {
  let pieces = [poly];
  for (const { a, b, c0, step } of cuts) {
    const next = [];
    for (const p of pieces) for (const q of cutEvery(p, a, b, c0, step)) next.push(q);
    pieces = next;
  }
  return pieces;
}

// a GLB with this page's texture handling (see texturePlugin)
import {models,media,shared,compressed} from './media.js';
export function loadGLB(url, cap, onProgress) {
  const loader = new GLTFLoader();
  loader.register(parser => texturePlugin(parser, cap));
  if(Object.hasOwn(models,url)){
    const file=media(models[url]);
    return compressed(file,onProgress).then(b=>loader.parseAsync(b,new URL('.',file).href));
  }
  return new Promise((resolve, reject) =>
    loader.load(url, resolve, e => onProgress?.(e.loaded, e.total), e => reject(e?.target?.status ? new Error(`HTTP ${e.target.status}`) : e instanceof Error ? e : new Error(String(e)))));
}

export function localToCampus(fr, X, Y) {
  const t = THREE.MathUtils.degToRad(fr.deg);
  return { x: fr.x + X * Math.cos(t) - Y * Math.sin(t), z: -(fr.y + X * Math.sin(t) + Y * Math.cos(t)) };
}

// The sign maker's horizontal basis pointed left. Reflect the complete fixture
// (including its projecting arrow tab and orange post) about the panel centre.
function orientDirections(recs){
  for(const face of recs){
    if(!/^c14s_sign[AB](?:\.\d+)?$/.test(face.matName))continue;
    const {w}=face.tri,uv=face.mesh.geometry.attributes.uv;
    let i=0,j=0;
    for(let k=1;k<uv.count;k++){
      if(uv.getX(k)<uv.getX(i))i=k;
      if(uv.getX(k)>uv.getX(j))j=k;
    }
    const right=new THREE.Vector3(w[j*3]-w[i*3],0,w[j*3+2]-w[i*3+2]).normalize();
    const q=new THREE.Vector3();
    let lo=Infinity,hi=-Infinity;
    for(let k=0;k<w.length;k+=3){
      const t=q.fromArray(w,k).dot(right);
      lo=Math.min(lo,t);hi=Math.max(hi,t);
    }
    for(const r of recs){
      if(!/^c14s_sign/.test(r.matName))continue;
      const m=r.mesh,inv=m.matrixWorld.clone().invert(),g=m.geometry=m.geometry.clone();
      const p=g.attributes.position;
      for(let k=0;k<p.count;k++){
        q.fromBufferAttribute(p,k).applyMatrix4(m.matrixWorld);
        if(Math.hypot(q.x-w[0],q.z-w[2])>1.35)continue;
        q.addScaledVector(right,lo+hi-2*q.dot(right)).applyMatrix4(inv);
        p.setXYZ(k,q.x,q.y,q.z);
      }
      g.computeVertexNormals();g.computeBoundingSphere();g.computeBoundingBox();
      r.tri=worldTriangles(m);
    }
  }
}

// At joins the mask can extend beyond the last triangle or cut away a base
// surface above its neighbour. Back the cut with a continuous recessed ground.
function backSite(group,terrain,meshes){
  const floor=meshes.find(r=>r.name==='Ground') ?? meshes.find(r=>r.name==='Walkways');
  if(!floor)return;
  const g=new THREE.PlaneGeometry(820,252,205,63).rotateX(-Math.PI/2).translate(362,0,-15);
  const {position:p,uv}=g.attributes;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i);
    p.setY(i,terrain.at(x,z)-1.2);
    uv.setXY(i,x/4,-z/4);
  }
  const base=new THREE.Mesh(g,floor.mesh.material);
  base.name='CampusSubgrade';group.add(base);
}


// The avenue export has continuous one-metre strips across the west library
// entrance. Cut on their existing seams, before both masking and collision.
function openLibraryEntrance(recs,meshes){
  const road=meshes.find(r=>r.name==='Roads');
  const lane=recs.find(r=>r.matName==='m3s_asphalt');
  if(!lane||!road)return;
  let cut=false;
  for(const r of recs){
    if(r.name!=='Avenue_Ground'||!['av_lawn','av_walk','av_kerb'].includes(r.matName))continue;
    const {w,index,tris}=r.tri,keep=[];
    for(let t=0;t<tris*3;t+=3){
      const a=index?index[t]:t,b=index?index[t+1]:t+1,c=index?index[t+2]:t+2;
      const x=(w[3*a]+w[3*b]+w[3*c])/3,z=(w[3*a+2]+w[3*b+2]+w[3*c+2])/3;
      if(x>81.19 && x<86.19 && z>-20 && z<-12){
        cut=true;
      }else keep.push(a,b,c);
    }
    if(keep.length===tris*3)continue;
    const g=r.mesh.geometry.clone();
    g.setIndex(keep);
    r.mesh.geometry=g;
    r.tri=worldTriangles(r.mesh);
  }
  if(!cut)return;
  // Match the slightly rotated avenue and flare into the wider service road.

  const rows=[[82.25,-20,88.25,-20,-.767],[81.1,-19.4,88.18,-19.4,-.77],
    [81.1,-15.7,86.24,-15.78,-.78],[81.19,-12.815,86.2,-12.895,-.855]];
  const pos=[],uv=[],idx=[];
  for(const [l,z,r,v,y] of rows){
    const n=pos.length/3;
    pos.push(l,y,z,r,y,v);uv.push(l/6,-z/6,r/6,-v/6);
    if(n)idx.push(n-2,n,n-1,n-1,n,n+1);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(idx);g.computeVertexNormals();
  const mesh=new THREE.Mesh(g,road.mesh.material);
  recs.push({mesh,name:'LibraryEntrance',overlay:lane.overlay,file:lane.file,
    matName:mesh.material.name,kind:SURF.road,tri:worldTriangles(mesh)});
}

// Join the base campus crossroads to the Old Library service lane.
function joinLibraryRoad(meshes, recs) {
  const lane = recs.find(r => r.matName === 'm3s_asphalt');
  const road = meshes.find(r => r.name === 'Roads');
  if (!lane || !road) return;
  // Same dark asphalt along the continuation of this lane.
  lane.mesh.material = road.mesh.material;
  // Round off the projecting tip of the lawn and its coping together.
  for (const r of recs) {
    if (r.name !== lane.name || !['m3s_lawn','m3s_kerb'].includes(r.matName)) continue;
    const geom = r.mesh.geometry = r.mesh.geometry.clone();
    const pos = geom.attributes.position, inv = r.mesh.matrixWorld.clone().invert();
    const v = new THREE.Vector3();
    for (let i=0; i<pos.count; i++) {
      v.fromBufferAttribute(pos,i).applyMatrix4(r.mesh.matrixWorld);
      if (v.x<88 || v.x>89.2 || v.z < -30.1 || v.z > -29.2) continue;
      v.z += 6.16;
      v.applyMatrix4(inv);
      pos.setXYZ(i,v.x,v.y,v.z);
    }
    geom.computeBoundingBox(); geom.computeBoundingSphere();
    r.tri = worldTriangles(r.mesh);
  }
  const edge = [
    [82.4,-39],[86.1,-39],[86.3,-36.5],[87.5,-35.4],
    [92.65,-33.7],[92.65,-30.6],[94.3,-28.56],[102,-28.68],
    [102,-23.99],[93,-23.83],[89,-23.79],[88.25,-23.22],
    [88.25,-20],[82.25,-20],[81.8,-29.4],[80.6,-30.3],
    [77,-30.3],[77,-34.4],[80.8,-34.4],[82.4,-35.7]
  ];
  const positions=[],uv=[],indices=[];
  const top = edge.map(([x,z]) => new THREE.Vector2(x,z));
  const level = x => x >= 102 ? -.86 : -.767;
  for (const [x,z] of edge) {
    positions.push(x,level(x),z);
    uv.push(x/6,-z/6);
  }
  for (const [a,b,c] of THREE.ShapeUtils.triangulateShape(top,[])) indices.push(a,c,b);
  // Close the short exposed sides at the seams between the three ground heights.
  for (let i=0; i<edge.length; i++) {
    const [x,z]=edge[i], [u,v]=edge[(i+1)%edge.length];
    const k=positions.length/3, len=Math.hypot(u-x,v-z)/6;
    positions.push(x,level(x),z,u,level(u),v,x,-1.04,z,u,-1.04,v);
    uv.push(0,0,len,0,0,.054,len,.054);
    indices.push(k,k+1,k+2,k+2,k+1,k+3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(indices); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g,road.mesh.material);
  recs.push({ mesh, name:'LibraryJunction', overlay:lane.overlay, file:lane.file,
    matName:mesh.material.name, kind:SURF.road, tri:worldTriangles(mesh) });
}

function worldTriangles(mesh) {
  const geom = mesh.geometry, pos = geom.attributes.position, idx = geom.index;
  const e = mesh.matrixWorld.elements, n = pos.count, w = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    w[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
    w[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
    w[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
  }
  const index = idx ? (idx.array.length === idx.count ? idx.array : Array.from({ length: idx.count }, (_, i) => idx.getX(i))) : null;
  return { w, index, tris: idx ? idx.count / 3 : n / 3 };
}

// ---------- textures ----------
// The same photo is often baked into several GLBs (12 copies of 'concrete', 11 of 'lawn'…): one
// texture is made per distinct picture and shared. Each is decoded straight to at most `cap`
// pixels on its long side, and the decoded copy is let go once it is on the GPU.
const textureCache = new Map();
const FILTERS = { 9728: THREE.NearestFilter, 9729: THREE.LinearFilter, 9984: THREE.NearestMipmapNearestFilter, 9985: THREE.LinearMipmapNearestFilter, 9986: THREE.NearestMipmapLinearFilter, 9987: THREE.LinearMipmapLinearFilter };
const WRAPS = { 33071: THREE.ClampToEdgeWrapping, 33648: THREE.MirroredRepeatWrapping, 10497: THREE.RepeatWrapping };

function texturePlugin(parser, cap) {
  return {
    name: 'trace1928_textures',
    loadTexture(index) {
      const json = parser.json, def = json.textures[index], src = json.images?.[def.source];
      const external=src?.uri?.startsWith('../textures/');
      if (!src || (!external && src.bufferView === undefined) || def.extensions || typeof createImageBitmap === 'undefined') return null;   // the loader's own way
      const source=external ? shared(new URL(src.uri,parser.options.path).href)
                              : parser.getDependency('bufferView', src.bufferView);
      return source.then(buf => {
        const bytes = new Uint8Array(buf);
        const sampler = (json.samplers || [])[def.sampler] || {};
        const key = `${hashBytes(bytes)}|${bytes.length}|${sampler.magFilter}|${sampler.minFilter}|${sampler.wrapS}|${sampler.wrapT}|${cap}`;
        if (!textureCache.has(key)) textureCache.set(key, decodeTexture(bytes, src.mimeType, cap, sampler, def.name || src.name || ''));
        return textureCache.get(key);
      });
    },
  };
}

function hashBytes(bytes) {
  const words = new Uint32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength >> 2);
  let a = 0x811c9dc5, b = 0x01000193 ^ bytes.length;
  for (let i = 0; i < words.length; i++) { const w = words[i]; a = Math.imul(a ^ w, 16777619); b = Math.imul(b + w, 2246822519) ^ (b >>> 13); }
  for (let i = words.length << 2; i < bytes.length; i++) a = Math.imul(a ^ bytes[i], 16777619);
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

// width and height from a PNG or JPEG header, before decoding
function imageSize(b) {
  if (b[0] === 0x89 && b[1] === 0x50) return { w: (b[16] << 24 | b[17] << 16 | b[18] << 8 | b[19]) >>> 0, h: (b[20] << 24 | b[21] << 16 | b[22] << 8 | b[23]) >>> 0 };
  if (b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i + 9 < b.length;) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: b[i + 7] << 8 | b[i + 8], h: b[i + 5] << 8 | b[i + 6] };
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
      i += 2 + (b[i + 2] << 8 | b[i + 3]);
    }
  }
  return null;
}

async function decodeTexture(bytes, mimeType, cap, sampler, name) {
  const blob = new Blob([bytes], { type: mimeType || 'image/png' });
  const size = imageSize(bytes);
  const s = size && size.w && size.h ? Math.min(1, cap / Math.max(size.w, size.h)) : 1;
  const opts = { premultiplyAlpha: 'none' };
  if (s < 1) Object.assign(opts, { resizeWidth: Math.max(1, Math.round(size.w * s)), resizeHeight: Math.max(1, Math.round(size.h * s)), resizeQuality: 'high' });
  let image;
  try { image = await createImageBitmap(blob, opts); } catch { image = await createImageBitmap(blob, { premultiplyAlpha: 'none' }); }
  if (Math.max(image.width, image.height) > cap * 1.01) {   // a browser that ignored the resize: do it here
    const k = cap / Math.max(image.width, image.height), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(image.width * k)); c.height = Math.max(1, Math.round(image.height * k));
    c.getContext('2d').drawImage(image, 0, 0, c.width, c.height);
    image.close?.();
    image = await createImageBitmap(c, { premultiplyAlpha: 'none' });
  }
  const tex = new THREE.Texture(image);
  tex.flipY = false;
  tex.name = name;
  tex.magFilter = FILTERS[sampler.magFilter] ?? THREE.LinearFilter;
  tex.minFilter = FILTERS[sampler.minFilter] ?? THREE.LinearMipmapLinearFilter;
  tex.wrapS = WRAPS[sampler.wrapS] ?? THREE.RepeatWrapping;
  tex.wrapT = WRAPS[sampler.wrapT] ?? THREE.RepeatWrapping;
  tex.generateMipmaps = tex.minFilter !== THREE.NearestFilter && tex.minFilter !== THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.userData.mimeType = mimeType;
  // on the GPU now: the decoded copy in memory is no longer needed (a few hundred MB in all)
  tex.onUpdate = t => {
    const img = t.image;
    if (img && typeof img.close === 'function') { t.image = { width: img.width, height: img.height }; img.close(); }
    t.onUpdate = null;
  };
  tex.needsUpdate = true;
  return tex;
}

// ---------- where the detailed buildings stand ----------
// A rasteriser for a grid of square cells: visit the cells whose centres fall inside a triangle
// (projected to the ground), or the cells along a segment.
function makeRaster(x0, z0, cell, W, H) {
  const cellX = x => Math.floor((x - x0) / cell), cellZ = z => Math.floor((z - z0) / cell);
  function fill(ax, az, bx, bz, cx, cz, visit) {
    const area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
    if (Math.abs(area) < 1e-6) return;
    const i0 = Math.max(0, cellX(Math.min(ax, bx, cx))), i1 = Math.min(W - 1, cellX(Math.max(ax, bx, cx)));
    const j0 = Math.max(0, cellZ(Math.min(az, bz, cz))), j1 = Math.min(H - 1, cellZ(Math.max(az, bz, cz)));
    const s = area > 0 ? 1 : -1;
    for (let j = j0; j <= j1; j++) {
      const pz = z0 + (j + 0.5) * cell;
      for (let i = i0; i <= i1; i++) {
        const px = x0 + (i + 0.5) * cell;
        const w0 = s * ((bx - ax) * (pz - az) - (bz - az) * (px - ax));
        const w1 = s * ((cx - bx) * (pz - bz) - (cz - bz) * (px - bx));
        const w2 = s * ((ax - cx) * (pz - cz) - (az - cz) * (px - cx));
        if (w0 >= 0 && w1 >= 0 && w2 >= 0) visit(j * W + i, w0, w1, w2, area * s);
      }
    }
  }
  function segment(ax, az, bx, bz, visit) {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (cell * 0.45)));
    let last = -1;
    for (let k = 0; k <= n; k++) {
      const i = cellX(ax + (bx - ax) * k / n), j = cellZ(az + (bz - az) * k / n);
      if (i < 0 || j < 0 || i >= W || j >= H) continue;
      const c = j * W + i;
      if (c !== last) visit(c);
      last = c;
    }
  }
  return { cellX, cellZ, fill, segment, W, H, x0, z0, cell };
}

// Three masks over the ground the detailed buildings cover, one bit per 25 cm cell:
//   floor: their own floors and ground (the campus model's ground gives way there)
//   low:   that, and anything of theirs below head height (the campus model's walls, fences and
//          hedges give way there)
//   any:   anything of theirs at any height (decides which old buildings and trees go)
// Heights are measured from the boulevard's grade there (terrain.slope), not from y = 0.
function buildSiteMasks(recs, terrain) {
  const ground = terrain ? terrain.slope : () => 0;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const { tri: { w } } of recs) for (let i = 0; i < w.length; i += 3) {
    if (w[i] < x0) x0 = w[i]; if (w[i] > x1) x1 = w[i];
    if (w[i + 2] < z0) z0 = w[i + 2]; if (w[i + 2] > z1) z1 = w[i + 2];
  }
  x0 = Math.floor(x0) - 2; z0 = Math.floor(z0) - 2;
  const C = CELL, W = Math.ceil((x1 + 2 - x0) / C), H = Math.ceil((z1 + 2 - z0) / C);
  const floor = new Uint8Array(W * H), low = new Uint8Array(W * H), any = new Uint8Array(W * H);
  const R = makeRaster(x0, z0, C, W, H);
  for (const { tri: { w, index, tris } } of recs) {
    for (let t = 0; t < tris; t++) {
      const a = (index ? index[t * 3] : t * 3) * 3, b = (index ? index[t * 3 + 1] : t * 3 + 1) * 3, c = (index ? index[t * 3 + 2] : t * 3 + 2) * 3;
      const ax = w[a], ay = w[a + 1], az = w[a + 2], bx = w[b], by = w[b + 1], bz = w[b + 2], cx = w[c], cy = w[c + 1], cz = w[c + 2];
      const g = ground((ax + bx + cx) / 3, (az + bz + cz) / 3);
      const lo = Math.min(ay, by, cy) - g, hi = Math.max(ay, by, cy) - g;
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz) || 1;
      const isLow = hi >= -0.5 && lo <= BAND[1];
      const mark = k => { any[k] = 1; if (isLow) low[k] = 1; };
      R.segment(ax, az, bx, bz, mark); R.segment(bx, bz, cx, cz, mark); R.segment(cx, cz, ax, az, mark);
      R.fill(ax, az, bx, bz, cx, cz, mark);
      if (Math.abs(ny) / len > UP && lo <= GROUND_CAP) {
        R.fill(ax, az, bx, bz, cx, cz, (k, w0, w1, w2, A) => { if ((w1 * ay + w2 * by + w0 * cy) / A - g <= GROUND_CAP) floor[k] = 1; });
      }
    }
  }
  // the campus model's walls and hedges are cut a cell wider, so no sliver of them shows
  const lowWide = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i;
    if (!(low[k] || floor[k])) continue;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ii = i + di, jj = j + dj;
      if (ii >= 0 && jj >= 0 && ii < W && jj < H) lowWide[jj * W + ii] = 1;
    }
  }
  const data = new Uint8Array(W * H * 2);
  for (let k = 0; k < W * H; k++) { data[k * 2] = floor[k] ? 255 : 0; data[k * 2 + 1] = lowWide[k] ? 255 : 0; }
  const texture = new THREE.DataTexture(data, W, H, THREE.RGFormat, THREE.UnsignedByteType);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  const at = arr => (x, z) => {
    const i = Math.floor((x - x0) / C), j = Math.floor((z - z0) / C);
    return i >= 0 && j >= 0 && i < W && j < H && arr[j * W + i] === 1;
  };
  return {
    x0, z0, cell: C, W, H, floor, low: lowWide, any, texture, raster: R,
    box: new THREE.Vector4(x0, z0, 1 / (W * C), 1 / (H * C)),
    inFloor: at(floor), inLow: at(lowWide), inAny: at(any),
  };
}

// Which of the campus model's objects a detailed building replaces: a building or anything else
// standing (by footprint) at least half inside what the detailed buildings cover; a plant whose
// trunk is inside it. The ground and the long walls are never hidden whole (see siteMaterial).
function hiddenByOverlays(meshes, site, { keep = [], hide = [] } = {}, clip = null) {
  const groups = new Map();
  for (const m of meshes) {
    if (m.overlay) continue;
    if (!groups.has(m.name)) groups.set(m.name, []);
    groups.get(m.name).push(m);
  }
  const out = new Set(), clipped = new Set();
  const R = site.raster;
  const b = new THREE.Box3(), c = new THREE.Vector3();
  for (const [name, list] of groups) {
    if (keep.some(p => name.startsWith(p))) continue;
    if (hide.some(p => name.startsWith(p))) { out.add(name); continue; }
    if (FLAT.test(name) || THIN.test(name) || COLLIDER.test(name)) continue;
    if (IS_PLANT.test(name)) {
      b.makeEmpty();
      for (const { mesh } of list) { mesh.geometry.computeBoundingBox(); b.union(mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld)); }
      b.getCenter(c);
      if (site.inAny(c.x, c.z) || clip?.inMass(c.x, c.z)) out.add(name);
      continue;
    }
    let visits = 0, hits = 0, massHits = 0;
    const count = k => { visits++; if (site.any[k]) hits++; if (clip?.mass[k]) massHits++; };
    for (const { mesh } of list) {
      const { w, index, tris } = worldTriangles(mesh);
      for (let t = 0; t < tris; t++) {
        const a = (index ? index[t * 3] : t * 3) * 3, bb = (index ? index[t * 3 + 1] : t * 3 + 1) * 3, cc = (index ? index[t * 3 + 2] : t * 3 + 2) * 3;
        R.segment(w[a], w[a + 2], w[bb], w[bb + 2], count); R.segment(w[bb], w[bb + 2], w[cc], w[cc + 2], count); R.segment(w[cc], w[cc + 2], w[a], w[a + 2], count);
        R.fill(w[a], w[a + 2], w[bb], w[bb + 2], w[cc], w[cc + 2], count);
      }
    }
    // under their white massing: stays, cut back to what their finished parts leave free
    if (clip && visits && massHits / visits >= CLIP_SHARE) clipped.add(name);
    else if (visits && hits / visits >= 0.5) out.add(name);
  }
  return { hide: out, clipped };
}

// PLACEHOLDERS (buildings.js) leave their white massing out. Where it stood, the campus model's own
// building comes back (hiddenByOverlays), cut away (siteMaterial with this mask) wherever a finished
// part of theirs stands: the footprint of their geometry higher than TALL above the ground, a cell
// wider. Same grid as the site masks.
const TALL = 2.5, CLIP_SHARE = 0.15, CLIP_REACH = 4;
function buildClipMask(recs, placeholderTris, terrain, site) {
  const ground = terrain ? terrain.slope : () => 0;
  const { W, H, raster: R } = site;
  const mass = new Uint8Array(W * H), top = new Float32Array(W * H).fill(-Infinity);
  const each = ({ w, index, tris }, visit) => {
    for (let t = 0; t < tris; t++) {
      const a = (index ? index[t * 3] : t * 3) * 3, b = (index ? index[t * 3 + 1] : t * 3 + 1) * 3, c = (index ? index[t * 3 + 2] : t * 3 + 2) * 3;
      const mark = visit(w, a, b, c);
      if (!mark) continue;
      R.segment(w[a], w[a + 2], w[b], w[b + 2], mark); R.segment(w[b], w[b + 2], w[c], w[c + 2], mark); R.segment(w[c], w[c + 2], w[a], w[a + 2], mark);
      R.fill(w[a], w[a + 2], w[b], w[b + 2], w[c], w[c + 2], mark);
    }
  };
  const inMass = k => { mass[k] = 1; };
  for (const tri of placeholderTris) each(tri, () => inMass);
  // a finished part of theirs: anything (not a plant) reaching higher than TALL above the ground;
  // each cell keeps the highest such point over it
  for (const r of recs) if (!r.plant) each(r.tri, (w, a, b, c) => {
    const hi = Math.max(w[a + 1], w[b + 1], w[c + 1]);
    if (hi - ground((w[a] + w[b] + w[c]) / 3, (w[a + 2] + w[b + 2] + w[c + 2]) / 3) <= TALL) return null;
    return k => { if (hi > top[k]) top[k] = hi; };
  });
  // where: a cell wider, so a wall of theirs in the same plane as one of the campus model's takes it
  // with it. How high: the highest point of theirs within CLIP_REACH metres (a porch in front of a
  // gable takes the old building away up to the gable, not just up to the porch roof), kept per metre
  // block. Stored in quarter metres from −2 m; 0 is nothing of theirs there.
  const S = Math.round(1 / site.cell), CW = Math.ceil(W / S), CH = Math.ceil(H / S), block = new Float32Array(CW * CH).fill(-Infinity);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const h = top[j * W + i], b = Math.floor(j / S) * CW + Math.floor(i / S);
    if (h > block[b]) block[b] = h;
  }
  const data = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    let near = false;
    for (let dj = -1; dj <= 1 && !near; dj++) for (let di = -1; di <= 1; di++) {
      const ii = i + di, jj = j + dj;
      if (ii >= 0 && jj >= 0 && ii < W && jj < H && top[jj * W + ii] !== -Infinity) { near = true; break; }
    }
    if (!near) continue;
    const bi = Math.floor(i / S), bj = Math.floor(j / S);
    let h = -Infinity;
    for (let dj = -CLIP_REACH; dj <= CLIP_REACH; dj++) for (let di = -CLIP_REACH; di <= CLIP_REACH; di++) {
      const ii = bi + di, jj = bj + dj;
      if (ii >= 0 && jj >= 0 && ii < CW && jj < CH && block[jj * CW + ii] > h) h = block[jj * CW + ii];
    }
    data[j * W + i] = Math.max(1, Math.min(255, Math.ceil((h + 2) * 4)));
  }
  const texture = new THREE.DataTexture(data, W, H, THREE.RedFormat, THREE.UnsignedByteType);
  texture.magFilter = texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return {
    mass, texture, box: site.box,
    inMass: (x, z) => {
      const i = Math.floor((x - site.x0) / site.cell), j = Math.floor((z - site.z0) / site.cell);
      return i >= 0 && j >= 0 && i < W && j < H && mass[j * W + i] === 1;
    },
  };
}

// The campus model's ground (channel r) and its long walls, fences and hedges (channel g) with a
// hole cut wherever the mask says a detailed building has taken over.
function siteMaterial(material, channel, site) {
  const m = material.clone();
  m.onBeforeCompile = shader => {
    shader.uniforms.siteMask = { value: site.texture };
    shader.uniforms.siteBox = { value: site.box };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSiteXZ;')
      .replace('#include <project_vertex>', `#include <project_vertex>
	{ vec4 sp = vec4( transformed, 1.0 );
	#ifdef USE_INSTANCING
		sp = instanceMatrix * sp;
	#endif
	vSiteXZ = ( modelMatrix * sp ).xz; }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D siteMask;\nuniform vec4 siteBox;\nvarying vec2 vSiteXZ;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
	{ vec2 suv = ( vSiteXZ - siteBox.xy ) * siteBox.zw;
	if ( suv.x > 0.0 && suv.y > 0.0 && suv.x < 1.0 && suv.y < 1.0 && texture2D( siteMask, suv ).${channel} > 0.5 ) discard; }`);
  };
  m.customProgramCacheKey = () => 'siteMask-' + channel;
  return m;
}

// A campus-model building that stood under their white massing (buildClipMask): not drawn where,
// and up to the height that, a finished part of theirs stands (with 30 cm to spare), so it fills in
// only what is still white in their model.
function clipMaterial(material, clip) {
  const m = material.clone();
  m.onBeforeCompile = shader => {
    shader.uniforms.clipMask = { value: clip.texture };
    shader.uniforms.clipBox = { value: clip.box };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vClipPos;')
      .replace('#include <project_vertex>', `#include <project_vertex>
	{ vec4 cp = vec4( transformed, 1.0 );
	#ifdef USE_INSTANCING
		cp = instanceMatrix * cp;
	#endif
	vClipPos = ( modelMatrix * cp ).xyz; }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D clipMask;\nuniform vec4 clipBox;\nvarying vec3 vClipPos;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
	{ vec2 cuv = ( vClipPos.xz - clipBox.xy ) * clipBox.zw;
	if ( cuv.x > 0.0 && cuv.y > 0.0 && cuv.x < 1.0 && cuv.y < 1.0 ) {
		float v = texture2D( clipMask, cuv ).r * 255.0;
		if ( v > 0.5 && vClipPos.y <= v * 0.25 - 2.0 + 0.3 ) discard;
	} }`);
  };
  m.customProgramCacheKey = () => 'clipMask';
  return m;
}

// ---------- does the export follow the rules? ----------
// The game's coordinates (where you start, where the 學長 stands, the walkable area) assume the
// export keeps 1 unit = 1 m, leaves the campus where ntu_scene.py puts it and the ground at y = 0.
// These checks catch a re-export that broke one of those, in words, before anyone wonders why
// the player is spawning inside a wall. Reference values are from the 2026-10-26 export.
function checkModel(places, grid) {
  const out = [];
  const say = (ok, text) => out.push({ ok, text });
  const { gate, fubell } = places;
  if (!gate) say(false, '找不到「台大正門警衛亭」：小地圖少了校門的標籤。');
  if (!fubell) say(false, '找不到「傅鐘平台」：傅鐘和學長的位置改用預設座標，可能和新模型對不上。');
  if (!places.stele) say(false, '找不到「傅鐘碑文銅牌」：學長的小任務（看碑文）會跳過。');
  if (gate && fubell) {
    const d = Math.hypot(fubell.x - gate.x, fubell.z - gate.z);
    const k = d / 297, times = x => (x >= 10 ? Math.round(x) : x.toFixed(1));
    if (k < 0.8 || k > 1.25) say(false, `傅鐘離校門 ${d.toFixed(d < 10 ? 1 : 0)} m，原本是 297 m（${k < 1 ? '小' : '大'}了約 ${times(k < 1 ? 1 / k : k)} 倍）：比例可能不是 1 單位 = 1 公尺，或傅鐘、校門其中一個被移動了。`);
    else say(true, `比例：傅鐘離校門 ${d.toFixed(0)} m。`);
  }
  if (gate) {
    const d = Math.hypot(gate.x - (-5.8), gate.z - 30.7);
    if (d > 15) say(false, `校門離原本的位置 ${d.toFixed(0)} m：校園可能被整體移動了，出生點會不對。`);
    else say(true, '位置：校門在原本的位置。');
  }
  const g = grid.groundCheck;
  if (g == null) say(false, '椰林大道一帶找不到貼著 y = 0 的地面（Roads、Walkways、Lawns…）：地面可能被抬高或壓低了，或改了名字。');
  else if (Math.abs(g) > 0.3) say(false, `椰林大道的地面在 y = ${g.toFixed(2)} m（應該在 0）：人物會浮空或陷進地裡。`);
  else say(true, `地面：椰林大道在 y = ${g.toFixed(2)} m。`);
  if (fubell && Math.abs(fubell.box.min.y) > 0.3) say(false, `傅鐘平台的底部在 y = ${fubell.box.min.y.toFixed(2)} m（應該貼著地面 0）。`);
  return out;
}

// ---------- the walk grid ----------
// Every triangle that crosses knee-to-head height (BAND) marks the cells under it: walls show
// up as their outline, tree trunks as small discs, arches leave their openings free. Flat
// surfaces under the band give the ground height and what the map draws (road, lawn, paving).
//
// The detailed buildings bring their own floors, steps and platforms: any upward face of theirs
// up to GROUND_CAP high is ground, the band is measured from that ground, and a drop of more
// than a step between two cells is an edge nobody walks off (or up).
//
// The ground is not level (see makeTerrain): "high" means above the ground there. The campus
// model's things are measured from the height it was bent to (terrain.at), the detailed
// buildings' from the boulevard's grade (terrain.slope).
function buildGrid(meshes, colliders = [], replaced = [], site = null, terrain = null) {
  const W = Math.round((AREA.x1 - AREA.x0) / CELL), H = Math.round((AREA.z1 - AREA.z0) / CELL);
  const bits = new Uint8Array(W * H);
  const height = new Int16Array(W * H);   // centimetres above y = 0
  const surf = new Uint8Array(W * H);
  const hAt = new Float32Array(W * H).fill(-Infinity);  // the campus model's ground (never below what it was bent to)
  const oAt = new Float32Array(W * H).fill(-1e9);     // the detailed buildings' floors
  const bent = terrain ? terrain.at : () => 0, grade = terrain ? terrain.slope : () => 0;
  const oKind = new Uint8Array(W * H), roadUnder = new Uint8Array(W * H);
  const R = makeRaster(AREA.x0, AREA.z0, CELL, W, H);
  const { cellX, cellZ } = R;
  // the site masks share this grid's cell size; only the origin differs
  const di = site ? Math.round((AREA.x0 - site.x0) / CELL) : 0, dj = site ? Math.round((AREA.z0 - site.z0) / CELL) : 0;
  const siteBit = arr => site ? k => {
    const i = (k % W) + di, j = ((k / W) | 0) + dj;
    return i >= 0 && j >= 0 && i < site.W && j < site.H && arr[j * site.W + i] === 1;
  } : () => false;
  const underFloor = siteBit(site?.floor), underLow = siteBit(site?.low);

  const standsIn = name => replaced.some(p => name.startsWith(p));
  const all = [...meshes, ...colliders];
  const tri = m => (m.tri ??= worldTriangles(m.mesh));
  const outside = ({ w }) => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < w.length; i += 3) { if (w[i] < x0) x0 = w[i]; if (w[i] > x1) x1 = w[i]; if (w[i + 2] < z0) z0 = w[i + 2]; if (w[i + 2] > z1) z1 = w[i + 2]; }
    return x1 < AREA.x0 || x0 > AREA.x1 || z1 < AREA.z0 || z0 > AREA.z1;
  };
  // fn gets the triangle's corners and the ground height under its centre (see above)
  const each = (m, fn) => {
    const { w, index, tris } = tri(m);
    const ground = m.overlay ? grade : bent;
    for (let t = 0; t < tris; t++) {
      const a = (index ? index[t * 3] : t * 3) * 3, b = (index ? index[t * 3 + 1] : t * 3 + 1) * 3, c = (index ? index[t * 3 + 2] : t * 3 + 2) * 3;
      const ax = w[a], az = w[a + 2], bx = w[b], bz = w[b + 2], cx = w[c], cz = w[c + 2];
      fn(ax, w[a + 1], az, bx, w[b + 1], bz, cx, w[c + 1], cz, ground((ax + bx + cx) / 3, (az + bz + cz) / 3));
    }
  };
  const live = all.filter(m => !outside(tri(m)));

  // 1. the ground
  for (const m of live) {
    if (m.collider) continue;
    if (m.overlay) {
      const water = m.kind === SURF.water;
      each(m, (ax, ay, az, bx, by, bz, cx, cy, cz, g) => {
        const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
        const ny = uz * vx - ux * vz, len = Math.hypot(uy * vz - uz * vy, ny, ux * vy - uy * vx) || 1;
        if (Math.abs(ny) / len <= UP || Math.min(ay, by, cy) - g > GROUND_CAP) return;
        R.fill(ax, az, bx, bz, cx, cz, (k, w0, w1, w2, A) => {
          const y = (w1 * ay + w2 * by + w0 * cy) / A;
          if (y - g > GROUND_CAP) return;
          if (water) { bits[k] |= WATER | SOLID; surf[k] = SURF.water; return; }
          if (y > oAt[k]) { oAt[k] = y; oKind[k] = m.kind; }
        });
      });
      continue;
    }
    const kind = surfaceOf(m.name);
    if (kind < 0) continue;
    each(m, (ax, ay, az, bx, by, bz, cx, cy, cz, g) => {
      if (kind === SURF.water) {
        R.fill(ax, az, bx, bz, cx, cz, k => { if (!underFloor(k)) { bits[k] |= WATER | SOLID; surf[k] = SURF.water; } });
        return;
      }
      if (Math.max(ay, by, cy) - g >= BAND[0]) return;
      R.fill(ax, az, bx, bz, cx, cz, (k, w0, w1, w2, A) => {
        if (underFloor(k)) { if (kind === SURF.road) roadUnder[k] = 1; return; }
        const y = (w1 * ay + w2 * by + w0 * cy) / A;
        if (y > hAt[k] && y - g > -1) { hAt[k] = y; surf[k] = kind; }   // a face sunk a metre or more is not ground
      });
    });
  }
  for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) {
    if (oAt[k] > -1e8) {
      height[k] = Math.round(oAt[k] * 100);
      if (surf[k] !== SURF.water) surf[k] = roadUnder[k] ? SURF.road : oKind[k];
    } else height[k] = Math.round(Math.max(bent(AREA.x0 + (i + 0.5) * CELL, AREA.z0 + (j + 0.5) * CELL), hAt[k]) * 100);
  }
  // 2. edges: a cell more than a step above a neighbour is not walked on (platform rims, planters,
  // benches, the lip of a sunken court)
  const stepCm = STEP * 100;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, h = height[k];
    if ((i > 0 && h - height[k - 1] > stepCm) || (i < W - 1 && h - height[k + 1] > stepCm)
      || (j > 0 && h - height[k - W] > stepCm) || (j < H - 1 && h - height[k + W] > stepCm)) bits[k] |= SOLID;
  }

  // 3. what stands on it
  for (const m of live) {
    const { name, collider } = m;
    if (m.overlay) {
      // NOCOL_ (and the like) and anything a COL_ object stands in for: drawn and seen by the camera, not walked into
      const blocks = collider || !(NO_COLLIDE.test(name) || standsIn(name));
      const bit = SOLID | (m.plant ? PLANT : 0), camera = !m.plant && !collider;
      each(m, (ax, ay, az, bx, by, bz, cx, cy, cz, g) => {
        const lo = Math.min(ay, by, cy), hi = Math.max(ay, by, cy);
        const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const up = ny / (Math.hypot(nx, ny, nz) || 1);
        if (!collider && Math.abs(up) > UP && lo - g <= GROUND_CAP) return;   // a floor (either winding): the ground, done above
        if (!blocks) {
          // nothing to mark for the walker
        } else if (Math.abs(up) < 0.3) {
          // a wall: its outline, against the band over each cell's own ground
          const mark = k => { const g = height[k] / 100; if (hi >= g + BAND[0] && lo <= g + BAND[1]) bits[k] |= bit; };
          R.segment(ax, az, bx, bz, mark); R.segment(bx, bz, cx, cz, mark); R.segment(cx, cz, ax, az, mark);
        } else {
          // a slope, a ceiling, a seat: its height over each cell
          R.fill(ax, az, bx, bz, cx, cz, (k, w0, w1, w2, A) => {
            const y = (w1 * ay + w2 * by + w0 * cy) / A, g = height[k] / 100;
            if (y >= g + BAND[0] && y <= g + BAND[1]) bits[k] |= bit;
          });
        }
        if (camera && hi - g >= CAM_BAND[0] && lo - g <= CAM_BAND[1]) {
          const wall = k => { bits[k] |= WALL; };
          R.segment(ax, az, bx, bz, wall); R.segment(bx, bz, cx, cz, wall); R.segment(cx, cz, ax, az, wall);
        }
        if (camera && lo - g > 2.5 && Math.abs(up) > 0.4) R.fill(ax, az, bx, bz, cx, cz, k => { bits[k] |= ROOF; });
      });
      continue;
    }
    if (!collider && NO_COLLIDE.test(name)) continue;
    const kind = collider ? -1 : surfaceOf(name);
    if (kind >= 0) continue;   // ground, done above
    const blocks = collider || !standsIn(name);   // a COL_ object replaces its building's own blocking
    const plant = IS_PLANT.test(name), small = IS_SMALL.test(name);
    const thin = !collider && THIN.test(name);
    const camera = !collider && !plant && !small && !NOT_CAMERA.test(name) && !FLAT.test(name);
    const bit = SOLID | (plant ? PLANT : 0);
    const mark = thin ? k => { if (!underLow(k)) bits[k] |= bit; } : k => { bits[k] |= bit; };
    const wall = thin ? k => { if (!underLow(k)) bits[k] |= WALL; } : k => { bits[k] |= WALL; };
    each(m, (ax, ay, az, bx, by, bz, cx, cy, cz, g) => {
      const lo = Math.min(ay, by, cy) - g, hi = Math.max(ay, by, cy) - g;
      if (blocks && hi >= BAND[0] && lo <= BAND[1]) {
        R.segment(ax, az, bx, bz, mark); R.segment(bx, bz, cx, cz, mark); R.segment(cx, cz, ax, az, mark);
        R.fill(ax, az, bx, bz, cx, cz, mark);
      }
      if (camera && hi >= CAM_BAND[0] && lo <= CAM_BAND[1]) {
        R.segment(ax, az, bx, bz, wall); R.segment(bx, bz, cx, cz, wall); R.segment(cx, cz, ax, az, wall);
      }
      // roofs and other high flat faces: filled footprints for the map
      if (camera && lo > 2.5) {
        const ny = Math.abs((bz - az) * (cx - ax) - (bx - ax) * (cz - az));
        const len = Math.hypot((by - ay) * (cz - az) - (bz - az) * (cy - ay), (bz - az) * (cx - ax) - (bx - ax) * (cz - az), (bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
        if (len > 0 && ny / len > 0.4) R.fill(ax, az, bx, bz, cx, cz, k => { bits[k] |= ROOF; });
      }
    });
  }

  const grid = { W, H, CELL, AREA, bits, height, surf };
  grid.surfAt = (x, z) => {
    const i = cellX(x), j = cellZ(z);
    if (i < 0 || j < 0 || i >= W || j >= H) return SURF.bare;
    return surf[j * W + i];
  };

  // is a walker of radius r free to stand at (x, z)?
  grid.free = (x, z, r = 0.3) => {
    if (x < AREA.x0 + r || x > AREA.x1 - r || z < AREA.z0 + r || z > AREA.z1 - r) return false;
    const i0 = cellX(x - r), i1 = cellX(x + r), j0 = cellZ(z - r), j1 = cellZ(z + r);
    for (let j = j0; j <= j1; j++) {
      const cz0 = AREA.z0 + j * CELL, nz = Math.max(cz0, Math.min(z, cz0 + CELL));
      for (let i = i0; i <= i1; i++) {
        if (!(bits[j * W + i] & grid.blockMask)) continue;
        const cx0 = AREA.x0 + i * CELL, nx = Math.max(cx0, Math.min(x, cx0 + CELL));
        if ((nx - x) ** 2 + (nz - z) ** 2 < r * r) return false;
      }
    }
    return true;
  };
  grid.wallAt = (x, z) => {
    const i = cellX(x), j = cellZ(z);
    if (i < 0 || j < 0 || i >= W || j >= H) return false;
    return (bits[j * W + i] & WALL) !== 0;
  };
  grid.groundAt = (x, z) => {
    const i = cellX(x), j = cellZ(z);
    if (i < 0 || j < 0 || i >= W || j >= H) return bent(x, z);
    return height[j * W + i] / 100;
  };
  // the nearest free spot to (x, z), searching outward in rings
  grid.nearestFree = (x, z, r = 0.3, max = 30) => {
    if (grid.free(x, z, r)) return { x, z };
    for (let d = CELL; d <= max; d += CELL) {
      const n = Math.max(8, Math.ceil(2 * Math.PI * d / CELL));
      for (let k = 0; k < n; k++) {
        const a = 2 * Math.PI * k / n, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
        if (grid.free(px, pz, r)) return { x: px, z: pz };
      }
    }
    return { x, z };
  };

  grid.mapImage = drawMap(grid);
  // Keep building and water collisions independent of the optional story perimeter.
  const perimeter=32;
  clipCampus(grid,perimeter);
  grid.blockMask=SOLID|perimeter;
  grid.setDeveloper=on=>{grid.blockMask=on?SOLID:SOLID|perimeter;};
  // a 1 m grid for route finding. A metre is clean (no solid cell), partly blocked (one or two:
  // the edge of a trunk, a post, the side of a narrow stair; the route may pass through it but
  // goes round when that is not much longer) or closed (COARSE_SOLID cells or more).
  const CW = Math.floor(W * CELL), CH = Math.floor(H * CELL), S = Math.round(1 / CELL);
  const coarse = new Uint8Array(CW * CH), road = new Uint8Array(CW * CH);
  for (let j = 0; j < CH; j++) for (let i = 0; i < CW; i++) {
    let solid = 0, onRoad = 0;
    for (let b = 0; b < S; b++) for (let a = 0; a < S; a++) {
      const k = (j * S + b) * W + i * S + a;
      if (bits[k] & (SOLID|perimeter)) solid++;
      if (surf[k] === SURF.road) onRoad++;
    }
    coarse[j * CW + i] = solid >= COARSE_SOLID ? 2 : solid ? 1 : 0;
    road[j * CW + i] = onRoad * 2 >= S * S ? 1 : 0;   // mostly road: the route finder prefers it
  }
  // the corners between metres: a diagonal step cuts across one, so the four cells round it must be free
  const solidCell = (i, j) => i < 0 || j < 0 || i >= W || j >= H || (bits[j * W + i] & (SOLID|perimeter));
  const corner = new Uint8Array((CW + 1) * (CH + 1));
  for (let j = 0; j <= CH; j++) for (let i = 0; i <= CW; i++) {
    const a = i * S, b = j * S;
    corner[j * (CW + 1) + i] = solidCell(a - 1, b - 1) || solidCell(a, b - 1) || solidCell(a - 1, b) || solidCell(a, b) ? 0 : 1;
  }
  // solid cells grown by ROUTE_CLEAR all round: the route's straight shortcuts must not touch these,
  // so they keep half a metre off a trunk or a wall corner that the 1 m grid is too coarse to see
  const grow = Math.round(ROUTE_CLEAR / CELL);
  const near = new Uint8Array(W * H), across = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0, k = j * W; i < W; i++, k++) {
    if (!(bits[k] & (SOLID|perimeter))) continue;
    for (let a = Math.max(0, i - grow); a <= Math.min(W - 1, i + grow); a++) across[j * W + a] = 1;
  }
  for (let j = 0; j < H; j++) for (let i = 0, k = j * W; i < W; i++, k++) {
    if (!across[k]) continue;
    for (let b = Math.max(0, j - grow); b <= Math.min(H - 1, j + grow); b++) near[b * W + i] = 1;
  }
  const clear = (x, z) => {
    const i = cellX(x), j = cellZ(z);
    return i >= 0 && j >= 0 && i < W && j < H && !near[j * W + i];
  };
  grid.coarse = { W: CW, H: CH, cells: coarse, road, corner, clear };
  return grid;
}

// ---------- the map ----------
// one pixel per metre, drawn from the grid, so the map always matches the model
function drawMap(grid) {
  const { W, H, CELL, bits, surf } = grid;
  const S = Math.round(1 / CELL), MW = Math.floor(W / S), MH = Math.floor(H / S);
  const canvas = document.createElement('canvas');
  canvas.width = MW; canvas.height = MH;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(MW, MH);
  const C = {
    bare: [233, 226, 208], road: [118, 122, 128], paving: [214, 201, 176], lawn: [168, 201, 138],
    water: [120, 170, 205], building: [140, 146, 156], plant: [86, 128, 70],
  };
  for (let j = 0; j < MH; j++) for (let i = 0; i < MW; i++) {
    let roof = 0, wall = 0, plant = 0, water = 0;
    for (let b = 0; b < S; b++) for (let a = 0; a < S; a++) {
      const k = (j * S + b) * W + i * S + a, v = bits[k];
      if (v & ROOF) roof++;
      if ((v & SOLID) && !(v & PLANT) && !(v & WATER)) wall++;
      if (v & PLANT) plant++;
      if (v & WATER) water++;
    }
    const centre = (j * S + (S >> 1)) * W + i * S + (S >> 1);
    let c = [C.bare, C.road, C.paving, C.lawn, C.water][surf[centre]] || C.bare;
    if (water) c = C.water;
    else if (roof || wall) c = C.building;
    else if (plant) c = C.plant;
    const o = (j * MW + i) * 4;
    img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

// ---------- sky, sun and fog ----------
export function makeAtmosphere(scene, renderer) {
  const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(52), THREE.MathUtils.degToRad(205));
  scene.background = new THREE.Color(0xbfd3ea);
  scene.fog = new THREE.Fog(0xcad8e8, 260, 1500);

  // a sky dome: a vertical gradient, brighter toward the sun
  const skyGeo = new THREE.SphereGeometry(4000, 32, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x5d8fcf) }, horizon: { value: new THREE.Color(0xd6e3f0) }, sun: { value: sunDir } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 sun; varying vec3 vDir;
      void main(){ float h = clamp(vDir.y, 0.0, 1.0); vec3 c = mix(horizon, top, pow(h, 0.55));
      float s = max(dot(normalize(vDir), normalize(sun)), 0.0); c += vec3(1.0, 0.93, 0.8) * (pow(s, 64.0) * 0.8 + pow(s, 6.0) * 0.12);
      gl_FragColor = vec4(c, 1.0); }`,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  scene.add(sky);

  const hemi = new THREE.HemisphereLight(0xdfeaff, 0x8a7d66, 1.15);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 1; sc.far = 400;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);

  // the shadow box follows the player, so the whole 800 m campus needs no giant shadow map
  const follow = (x, z) => {
    sun.target.position.set(x, 0, z);
    sun.position.set(x + sunDir.x * 200, sunDir.y * 200, z + sunDir.z * 200);
    sun.target.updateMatrixWorld();
  };
  const setShadows = (on, size = 2048) => {
    renderer.shadowMap.enabled = on;
    sun.castShadow = on;
    if (sun.shadow.map && sun.shadow.mapSize.x !== size) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    sun.shadow.mapSize.set(size, size);
    scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  };
  return { sun, hemi, sky, follow, setShadows, sunDir };
}




