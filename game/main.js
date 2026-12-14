import {achievements} from './achievements.js';
import {libraryMeeting} from './libraryMeeting.js';
import {soundtrack} from './score.js';
function syncMusic(){
  music.select(S.screen!=='play'||S.overlay==='meeting'?null:
    curRoom()?.era==='past'?'memory':S.place?'indoor':S.moon?'moon':S.rain?'rain':'campus');
}
let meeting;
function endMeeting(complete){
  S.overlay=null;
  syncMusic();
  $('hud').hidden=false;
  controls.clear();controls.enabled=true;canvas.focus();
  // Restore the saved orbit or eye position without simulating a movement frame.
  player.placeCamera(0);
  if(complete)awards.unlock('moon');
  controls.setMouseLook(player.firstPerson && !document.hidden);
}
import {developer} from './developer.js';
import {convoy} from './truck.js';
import {makeWeather} from './weather.js';
import {persona, dancerPortrait, danceLines} from './dancer.js';
import {returnPath,warmRoute} from './returnPath.js';
import {dreamEdge,inCampus} from './limits.js';
import { dancerModel } from './characters.js';
// The game: the home page's two entrances, loading, the walk from the gate to 傅鐘, the tutorial,
// the talk with the 學長, and the menus. world.js / player.js / guide.js do the heavy lifting.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { loadWorld, makeAtmosphere, loadGLB, localToCampus, AREA } from './world.js';
import { INTERIORS, Interior, bl, drawInteriorMap } from './interiors.js';
import { createControls } from './controls.js';
import { Player, animatePerson, WALK } from './player.js';
import { Guide, drawMap, findPath } from './guide.js';
import { GAME, SPAWN, TARGET, MAP_LABELS, TUTORIAL, CARDS, SCRIPT, NPC, AI_SYSTEM, STELE, QUEST, HINTS, PUZZLE, HIST, WX } from './story.js';
import { makePlainBuilding, makeBoard, captureShot, Jigsaw, startReveal } from './puzzle.js';
import { MODELS, MAX_TURNS, savedKey, savedModel, rememberedKey, saveKey, clearKey, checkKey, Chat } from './ai.js';
import { BUILDINGS, FRAMES, GRADE, OVERRIDES, RETINT, CENTER_LINES, PLACEHOLDERS, REVEAL, WENCHANG, HISTORY, WENXUE } from './buildings.js';
import { HistoryRoom, makeSenior } from './history.js';
import { WenxueStory, prepareWenxue, doorPicture, fragmentRoute } from './wenxue.js';
import { ShadowGame } from './shadow.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const DEBUG = params.has('debug');
const GLB_URL = params.get('glb') || 'assets/ntu.glb';
// the detailed buildings (buildings.js): ?practice=0 leaves them out; ?practice=route,gate loads only
// those; ?practice=+xx adds one still marked enabled: false (a building in progress) to the rest;
// ?mass=1 draws their white massing (PLACEHOLDERS in buildings.js) as exported
const PRACTICE = (params.get('practice') ?? '').replace(/ /g, '+');
const PICK = PRACTICE.replace(/^\+/, '').split(',').filter(Boolean);
const OVERLAYS = PRACTICE === '0' ? []
  : PRACTICE && !PRACTICE.startsWith('+') ? BUILDINGS.filter(b => PICK.includes(b.id))
    : BUILDINGS.filter(b => b.enabled !== false || PICK.includes(b.id));
const TOUCH = matchMedia('(pointer: coarse)').matches;
if (TOUCH) document.body.classList.add('touch');
document.documentElement.classList.remove('file');

const S = {
  screen: 'home',       // home | loading | play
  entry: null,          // script | ai
  overlay: null,        // null | talk | pause | map | help
  tutorial: -1,
  arrived: false,
  talked: false,
  quest: 'none',        // the 碑文 errand: none | given | read | done (done = he gave the photo corner)
  wenxue: 'locked',     // the 文學院: locked (a plain building, the frame in front) | built | entered
  wenchang: false,      // the second photo corner, from the 文昌位 in the 校史館
  dev:false, weatherKnown:false, moon:false, rain:false, forceR:null, forceT:null,
  prayerKnown: false, cardRead: false,
  hist: null,           // the 校史館 chapter (history.js): null | go (he waits upstairs) | book (open the 奇跡典籍)
                        // | past (in his time) | pastDone (heard his story) | back (now again: to the 文昌位) | done
  heard: new Set(),     // which of his three lines about the old library they have heard
  wx: null,             // the 文學院 chapter (wenxue.js): null | lead | mess | restored | book | past | paper | letter
                        // | wall | games | jig | stairs | cut (the ending, upstairs in his time) | thanks | clear
  wxPieces: new Set(),  // the two pieces of the door picture (from the two games: poster, garden)
  wxEgg: false,         // she came back for the letter (only if they stayed in his time a minute)
  hints: new Set(),     // the lines on the way already said this walk
  action: null,         // what E does here: talk | read | enter | exit | null
  place: null,          // null on campus; inside a building: its door (see doors below)
  mapLevel: null,       // inside, the floor the big map shows (null: the player's own)
  objective: '',
};

// ---------- settings ----------
// tex: the longest side a texture of the detailed buildings is decoded to (read once, at load)
const QUALITY = {
  high: { label: '高', pr: 2, shadow: 2048, shadows: true, tex: 1024 },
  medium: { label: '中', pr: 1.25, shadow: 1024, shadows: true, tex: 512 },
  low: { label: '低', pr: 1, shadow: 1024, shadows: false, tex: 256 },
};
const pref = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const setPref = (k, v) => { try { if(v===null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private window: fine */ } };
const music=soundtrack(pref,setPref,$('menuResume'));
const awards=achievements(pref,setPref,open=>{
  controls.clear();
  controls.enabled=!open && !S.overlay && (!fleet?.riding||fleet.driving);
  controls.setMouseLook(!open && !S.overlay && !fleet?.riding && player.firstPerson);
  if(!open){last=performance.now();canvas.focus();}
});
let quality = pref('trace1928.quality', TOUCH ? 'medium' : 'high');
if (!QUALITY[quality]) quality = 'high';

// ---------- home page ----------
$('gameTitle').textContent = GAME.title;
$('gameVersion').textContent = GAME.version;
const modelSel = $('keyModel');
for (const m of MODELS) modelSel.add(new Option(m.label, m.id));
modelSel.value = savedModel();
$('keyInput').value = savedKey();
$('keyRemember').checked = rememberedKey();

$('btnPlay').addEventListener('click', () => start('script'));
$('btnKey').addEventListener('click', () => {
  $('keyForm').hidden = false; $('btnKey').hidden = true;
  $('keyInput').focus();
});
$('keyCancel').addEventListener('click', () => {
  $('keyForm').hidden = true; $('btnKey').hidden = false; $('keyStatus').textContent = ''; $('keyAnyway').hidden = true;
});
$('keyShow').addEventListener('change', e => { $('keyInput').type = e.target.checked ? 'text' : 'password'; });
$('keyForm').addEventListener('submit', async e => {
  e.preventDefault();
  const key = $('keyInput').value.trim(), model = modelSel.value;
  const status = $('keyStatus');
  $('keyAnyway').hidden = true;
  if (!key) { status.textContent = '先貼上你的 API 金鑰。'; status.className = 'status bad'; return; }
  if (!/^sk-ant-/.test(key)) { status.textContent = '這看起來不像 Claude 的 API 金鑰（應該以 sk-ant- 開頭）。'; status.className = 'status bad'; return; }
  status.textContent = '檢查金鑰中…'; status.className = 'status';
  $('keyGo').disabled = true;
  try {
    const r = await checkKey(key, model);
    if (r.ok) {
      saveKey(key, model, $('keyRemember').checked);
      status.textContent = '金鑰可以用。'; status.className = 'status ok';
      start('ai');
    } else {
      status.textContent = r.message; status.className = 'status bad';
      if (r.network) $('keyAnyway').hidden = false;
    }
  } catch (err) {
    status.textContent = `載入 API 元件失敗：${err.message}`; status.className = 'status bad';
  } finally {
    $('keyGo').disabled = false;
  }
});
$('keyAnyway').addEventListener('click', () => {
  saveKey($('keyInput').value.trim(), modelSel.value, $('keyRemember').checked);
  start('ai');
});

// ---------- renderer, scene, world ----------
const canvas = $('scene');
let renderer, scene, camera, atmo, world, grid, player, guide, controls, npc, npcSpot, target;
let doors = [];                                  // the buildings one can go into (interiors.js)
let talkGoal, stele = null, steleSpot = null;   // the spot in front of the 學長; the 碑文 and where to read it
let bellAt = null;                               // the bell (the beacon moves on to the 文學院 later)
let reveal = null;                               // the 文學院 puzzle: plain building, frame, jigsaw (puzzle.js)
let run = null;                                  // this walk's record, for the pause menu
let clock = 0;                                   // seconds of play (stops while paused)
let chat = null, dancerChat=null, withDancer=false, edgeTick;
let loadFrac = 0;                                // the loading bar, 0..1
const loadedTex = Number(params.get('tex')) || QUALITY[quality].tex;   // texture size the detailed buildings were loaded at

const ready = boot().catch(err => {
  console.error(err);
  showLoadError(err);
  throw err;
});

async function boot() {
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    throw new Error('這台電腦或瀏覽器無法開啟 WebGL（3D 繪圖）。換 Chrome、Edge 或 Firefox 試試。');
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.localClippingEnabled = true;   // the 文學院 grows from the ground up (puzzle.js)
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(60, 1, 0.1, 6000);
  resize();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.45;
  atmo = makeAtmosphere(scene, renderer);

  setLoading(0, '下載 3D 校園…');
  world = await loadWorld(GLB_URL, {
    onProgress: (f, bytes) => setLoading(f * 0.8, `下載 3D 校園… ${(bytes / 1048576).toFixed(1)} MB`),
    onStatus: s => setLoading(/^讀取/.test(s) ? null : Math.max(loadFrac, 0.8) + 0.04, `${s}…`),
    overlays: OVERLAYS.length ? { root: 'practice/', list: OVERLAYS, frames: FRAMES, overrides: OVERRIDES, grade: GRADE, retint: RETINT, lines: CENTER_LINES, hold: REVEAL?.names, placeholders: params.get('mass') === '1' ? [] : PLACEHOLDERS } : null,
    textureCap: loadedTex,
  });
  scene.add(world.group);
  grid = world.grid;
  edgeTick=dreamEdge(scene,grid);
  const bell = world.places.fubell ?? { x: 289.92, z: 7.93 };
  bellAt = { x: bell.x, z: bell.z };
  target = { ...TARGET, x: bell.x, z: bell.z };

  controls = createControls(canvas, { stickEl: $('stick'), knobEl: $('stickKnob') });
  controls.onKey = onKey;
  // Esc while the mouse is locked: the browser takes the lock and may eat the key, so pause here
  controls.onLockLost = () => { if (!awards.open && S.screen === 'play' && !S.overlay) openOverlay('pause'); };
  player = new Player({ scene, camera, grid, controls });
  player.vehicleBlocks=(x,z)=>!S.place && S.wx==='clear' && fleet?.blocks(x,z);
  guide = new Guide({ scene, grid, target, ui: { label: $('beaconLabel'), edge: $('edgeArrow'), distance: $('objDist') } });

  // the 學長, on the boulevard side of the bell
  npc = makeSenior();
  npcSpot = grid.nearestFree(bell.x + TARGET.npcOffset.x, bell.z + TARGET.npcOffset.z, 0.35);
  npc.position.set(npcSpot.x, grid.groundAt(npcSpot.x, npcSpot.z), npcSpot.z);
  npc.rotation.y = Math.atan2(0, -1);   // facing north, toward the boulevard
  scene.add(npc);
  player.blockers.push({ x: npcSpot.x, z: npcSpot.z, r: 0.35 });
  target.goal = talkGoal = grid.nearestFree(npcSpot.x, npcSpot.z - TARGET.standOff, 0.35);
  // the bronze plaque by the bell, and a spot in front of it to read it from (the detailed 傅鐘
  // says which way its plaque faces; the campus model's stands with its face to the north)
  const st = world.places.stele;
  if (st) {
    stele = { x: st.x, z: st.z, y: st.box.max.y, face: st.face ?? null };
    steleSpot = st.read ? grid.nearestFree(st.read.x, st.read.z, 0.3, 3) : grid.nearestFree(st.x, st.z - 1.6, 0.3);
  }
  // the doors one can go in by (interiors.js): where they are on campus, and each interior, loaded when first needed
  doors = INTERIORS.map(def => {
    const fr = FRAMES[def.outside.frame];
    const at = ([X, Y]) => fr ? localToCampus(fr, X, Y) : bl([X, Y]);
    return {
      def, door: at(def.outside.door), stand: at(def.outside.stand),
      interior: new Interior(def, { loadModel: f => loadGLB(`practice/${f}`, loadedTex), environment: scene.environment }),
    };
  });
  // the 文學院's room 108 goes into its model before the walls are worked out (wenxue.js)
  const wxDoor = doors.find(d => d.def.id === WENXUE?.door);
  if (wxDoor) wxDoor.interior.prepare = root => prepareWenxue(root, WENXUE);
  // a re-export that broke the export rules: say so in words
  const bad = world.checks.filter(c => !c.ok);
  if (bad.length) { console.warn('[trace1928] 模型檢查', world.checks); showModelWarn(bad); }
  else if (DEBUG) console.info('[trace1928] 模型檢查通過', world.checks.map(c => c.text));

  // the 文學院 to be put back together: a plain building over its walls, the frame in front, and the
  // picture the puzzle is cut from, taken now from the scene
  if (REVEAL && world.held?.length) {
    const fr = FRAMES[REVEAL.frame], groundAt = (x, z) => grid.groundAt(x, z);
    const plain = makePlainBuilding(REVEAL, fr), board = makeBoard(REVEAL, fr, groundAt);
    scene.add(plain, board.group);
    atmo.follow(board.x, board.z);
    const image = captureShot(renderer, scene, REVEAL, fr, groundAt, { show: world.held, hide: [plain, board.group, guide.beacon, npc, player.avatar] });
    const spot = grid.nearestFree(board.x + board.face.x * 2.4, board.z + board.face.z * 2.4, 0.3, 3);
    reveal = { def: REVEAL, fr, plain, board, image, spot, jig: null, tick: null, door: doors.find(d => d.def.id === REVEAL.door) };
  }

  applyQuality(quality);
  setLoading(1, '準備好了');
  // compile shaders now so the first step into the scene does not stutter
  player.spawn(SPAWN.x, SPAWN.z, 0, 0);
  atmo.follow(player.x, player.z);
  renderer.compile(scene, camera);
  if (DEBUG) {
    console.info('[trace1928] world', world.stats, 'places', world.places);
    if (world.stats.buildings.length) console.info('[trace1928] 細模', world.stats.buildings.length, '個檔，藏起校園模型的', world.stats.hidden.length, '個物件：', world.stats.hidden.join('、'));
    $('debug').hidden = false;
  }
}

function showModelWarn(bad) {
  const box = $('modelWarn');
  box.querySelector('ul').innerHTML = bad.map(c => `<li>${escapeHtml(c.text)}</li>`).join('');
  box.hidden = false;
}
$('modelWarnClose').addEventListener('click', () => { $('modelWarn').hidden = true; });

function setLoading(f, text) {
  if (f != null) loadFrac = f;
  $('loadBar').style.transform = `scaleX(${Math.max(0.02, Math.min(1, loadFrac))})`;
  if (text) $('loadText').textContent = text;
}
function showLoadError(err) {
  const local = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
  $('loadText').textContent = '載入失敗';
  $('loadError').hidden = false;
  $('loadError').innerHTML = `<p>${escapeHtml(err.message || String(err))}</p>` +
    (local ? '<p>找不到 3D 檔時：確認 <code>blender_test\\ntu\\ntu.glb</code> 存在，或把它複製到這個資料夾的 <code>assets\\ntu.glb</code>，再重新執行 <code>start.bat</code>。</p>' : '');
}
const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function resize() {
  if (!renderer) return;
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, QUALITY[quality].pr));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w / h < 1 ? 72 : 60;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

function applyQuality(q) {
  quality = q; setPref('trace1928.quality', q);
  const Q = QUALITY[q];
  atmo.setShadows(Q.shadows, Q.shadow);
  resize();
  document.querySelectorAll('[data-quality]').forEach(b => b.classList.toggle('on', b.dataset.quality === q));
  $('qualityNote').hidden = !world?.stats.buildings.length || QUALITY[q].tex === loadedTex;
}

// ---------- starting and leaving ----------
async function start(entry) {
  music.start();
  S.entry = entry;
  $('home').hidden = true;
  $('loading').hidden = false;
  try { await ready; } catch { music.select(null);return; }
  $('loading').hidden = true;
  $('hud').hidden = false;
  canvas.hidden = false;
  S.screen = 'play';
  chat = null;
  if (entry === 'ai') {
    chat = new Chat({ apiKey: savedKey(), model: savedModel(), system: AI_SYSTEM });
    const m = MODELS.find(x => x.id === savedModel());
    $('modeBadge').textContent = `AI 模式 · ${m ? m.label.replace(/（.*/, '') : savedModel()}`;
  } else {
    $('modeBadge').textContent = '直接遊玩 · 劇本導覽';
  }
  $('menuClearKey').hidden = entry !== 'ai';
  resetRun();
  resize();
  canvas.focus();
}

let fleet, weather;
const canPray=()=>S.forceR ?? (S.prayerKnown || S.wx==='mess');
const canRain=()=>S.forceT ?? S.weatherKnown;
const taps=[];
let moonLock=0;
function setRain(on,moon=false){
  S.rain=on;
  S.moon=moon;
  if(on||moon) weather ??= makeWeather(scene,atmo);
  weather?.set(on,moon);
  meeting?.setVisible(moon);
  if(!moon)moonLock=0;
}
function toggleWeather(keyTap=false){
  if(!canRain())return;
  const now=performance.now();
  if(S.moon && now<moonLock)return;
  if(keyTap===true && !S.moon){
    while(taps.length && now-taps[0]>10000)taps.shift();
    taps.push(now);
  }else taps.length=0;
  if(taps.length===10){
    taps.length=0;
    setRain(false,true);
    moonLock=now+3000;
  }else setRain(S.moon?false:!S.rain);
  if(S.overlay==='pause')closeOverlay();
  const label=S.moon?'幻月遊戲':S.rain?'烏雲雨天':'晴天';
  toast(label+(S.place?'・回到室外就看得到':'')+(S.moon?'　3 秒後按 T 回到晴天':'　T 切換天氣'),3);
}
function prayerGoal(){
  const q=S.wx==='mess'?QUEST.wMess:QUEST.wPaper;
  setObjective(q.title,canPray()?q.sub:'回溯禱言目前已停用。');
}
const prepareMenu=developer($,S,checkpoint,()=>{
  grid.setDeveloper(S.dev);
  if(!S.dev)fleet?.restoreBoundary(inCampus);
  if(!S.dev && !S.place && !fleet?.riding && !inCampus(player.x,player.z)){
    const p=grid.nearestFree(player.x,player.z,player.radius,16);
    if(grid.free(p.x,p.z,player.radius))jumpCampus(p.x,p.z);
    else spawnAtGate();
  }
  if(!canRain()){taps.length=0;if(S.rain||S.moon)setRain(false);}
  if(!canPray()){clearDial();S.sheetProg=0;}
  if(S.wx==='mess'||S.wx==='paper'){
    prayerGoal();
  }
  return {r:canPray(),t:canRain()};
},toggleWeather,awards);

async function checkpoint(i,stage,poster,garden) {
  if(S.overlay!=='pause') return;
  if(!reveal && i>=3){toast('這個測試地圖沒有載入文學院拼圖。');return;}
  resetRun();
  if(reveal)setBuilt(false);
  S.tutorial=TUTORIAL.length; showTutorial();
  if(!i) return;
  S.arrived=true;
  jumpCampus(talkGoal.x,talkGoal.z,npcSpot.x,npcSpot.z);
  setQuest(i<3?'given':'done');
  if(i===2){openStele();closeOverlay();}
  if(i===1 && steleSpot) jumpCampus(steleSpot.x,steleSpot.z,stele.x,stele.z);
  if(i===3){
    const d=wenchangDoor();
    jumpCampus(d.stand.x,d.stand.z,d.door.x,d.door.z);
  }
  if(i<4) return;
  npc.visible=false;player.blockers=[];
  if(i<9){
    await goInside(wenchangDoor());
    if(!histRoom()) return;
    if(i===4) return;
    setHist('book');
    const b=bl(HISTORY.book.at);
    player.y=HISTORY.floor+.1;
    player.spawn(b.x+.6,b.z+1,b.x,b.z);
    if(i>=6) await openBook(true);
    if(i>=7) setHist('pastDone');
    if(i===8){
      await openBook();
      const wc=bl(WENCHANG.at);
      player.spawn(wc.x+.85,wc.z,wc.x,wc.z);
    }
    return;
  }
  S.hist='done'; S.wenchang=true;
  reveal.jig.give(keyFrom('wenchang').piece);
  if(i===9){
    boardWhenReady();
    jumpCampus(reveal.spot.x,reveal.spot.z,reveal.board.x,reveal.board.z);
    return;
  }
  for(let k=0;k<reveal.jig.n;k++) reveal.jig.placed.add(k);
  reveal.jig.done=true;
  buildWenxue(false);
  const d=reveal.door;
  jumpCampus(d.stand.x,d.stand.z,d.door.x,d.door.z);
  if(i===10) return;
  S.prayerKnown=i>=13;
  S.wxLetterRead=i>=17;
  if(poster) S.wxPieces.add('poster');
  if(garden) S.wxPieces.add('garden');
  if(stage==='clear'){
    S.wx='clear'; S.wenxue='entered';
    danceObjective();
    jumpCampus(291,-3,271,-8);
    toast('自由探索・大氣車隊正沿椰林大道駛來。',4);
    return;
  }
  await goInside(d);
  if(S.place!==d) return;
  if(i>=15 && i<=17){
    setWx('book'); await openWxBook(true);
    if(i>15 && S.wx==='past'){
      const r=curRoom();
      r.bell();
      for(const w of r.cls.walkers) w.p.visible=false;
      r.cls.walkers=[];r.cls.phase='empty';r.cls.said=new Set(['c0','c1','c2','c3']);
      setWx(stage);
    }
  } else setWx(stage);
  // Start within reach of the next interaction, on its actual floor.
  const r=curRoom(), b=bl(WENXUE.book.at), w=WENXUE.wall;
  function near(p,dx,dz,y=WENXUE.room.floor){
    player.y=y+.1;
    player.spawn(p.x+dx,p.z+dz,p.x,p.z);
  }
  switch(stage){
    case 'lead': case 'restored': case 'wall': case 'stairs':
      near(r.senior.position,stage==='restored'?-1.25:1.25,0,r.floorY);break;
    case 'mess': near(bl([21,187]),-2.1,1.55);break;
    case 'book': near(b,.6,.95);break;
    case 'paper': near(r.sheetAt,-.9,.1);break;
    case 'games':
      if(poster) near(bl(WENXUE.garden.at),1.4,0,WENXUE.garden.floor);
      else near(bl(WENXUE.poster.at),1,0,WENXUE.poster.floor);
      break;
    case 'jig': near(bl([w.x,(w.y0+w.y1)/2]),1.15,0,w.floor);break;
  }
  prepareMenu();
}

const driverFace=`
  <rect width="120" height="140" rx="14" fill="#d9e5e6"/>
  <circle cx="88" cy="27" r="15" fill="#f5cf79"/>
  <path d="M0 95L26 71 45 84 79 58 120 80V140H0" fill="#95afb3"/>
  <path d="M11 140Q14 99 52 96H68Q106 99 109 140" fill="#245788"/>
  <path d="M43 97L60 124 77 97" fill="#fff5da"/>
  <path d="M44 98L34 106 55 118M76 98L86 106 65 118" fill="#4081ac"/>
  <rect x="51" y="80" width="18" height="24" rx="7" fill="#c7875c"/>
  <ellipse cx="60" cy="64" rx="30" ry="10" fill="#d3966a"/>
  <ellipse cx="60" cy="62" rx="26" ry="32" fill="#ecb485"/>
  <path d="M32 64Q25 27 58 25T88 64L80 48Q57 53 40 46" fill="#382a26"/>
  <path d="M30 43Q30 15 58 15T88 41L71 47" fill="#215789"/>
  <path d="M30 43Q50 36 88 40L98 47Q76 51 30 43" fill="#173955"/>
  <path d="M47 32Q54 24 61 32T75 31" stroke="#f8f6d6" stroke-width="3" fill="none"/>
  <g fill="#382a26"><ellipse cx="50" cy="62" rx="3" ry="4"/><ellipse cx="70" cy="62" rx="3" ry="4"/></g>
  <path d="M48 75Q60 90 73 74Z" fill="#fff6db" stroke="#8f4e38" stroke-width="2"/>
  <rect x="76" y="120" width="16" height="8" rx="1" fill="#f8f6d6"/>`;


let driver=false;
function boardTruck(){
  const car=fleet?.nearby();
  if(!car || S.overlay || S.place || S.wx!=='clear') return;
  awards.driving(0,false);
  fleet.board(car);
  driver=true;
  document.querySelector('.talk-who svg').innerHTML=fleet.second
    ?driverFace.replace('#215789','#de7b23').replace('#173955','#8a4624').replace('#245788','#506459'):driverFace;
  $('toast').hidden=true;
  controls.clear();
  S.overlay='talk'; talkNode='driver';
  $('talkPrompt').hidden=$('touchTalk').hidden=true;
  $('talk').hidden=false;
  $('talk').classList.remove('ai');
  $('talkName').textContent=fleet.second?'二號車・阿颱':'一號車・阿風';
  $('talkEra').textContent='椰林大道';
  $('talkBadge').textContent='隨車對話';
  $('talkLog').replaceChildren();
  $('talkCards').hidden=true;
  $('talkLog').parentElement.style.gridColumn=innerWidth<=760&&innerHeight>520?'1':'2 / -1';
  talkInput(false);
  if(fleet.second)addLine('npc',fleet.driving?'副駕這邊風景也挺好的！你要繼續開，還是換我開回去找阿風？':'我是阿颱。前面一號車是阿風，我們倆湊一塊，剛好就是「颱風」！這趟要去宜蘭放探空氣球，看看邊界層。');
  else addLine('npc','坐穩囉！我們先繞一趟校園接同學，等一下要去宜蘭放探空氣球，看看今天的邊界層有多厚。');
  driverChoices();
}
function driverChoices(){
  showChoices({choices:[
    {label:'氣球能看見什麼？',ride:'balloon'},
    {label:'你遇過最難忘的颱風天呢？',ride:'storm'},
    fleet.second ? {label:fleet.driving?'阿颱，換你開回去找阿風吧！':'我也可以當車手嗎？',ride:'swap'}
      : {label:'你現在想看什麼天氣？',ride:'rain'}
  ]});
}
function driverReply(c){
  addLine('me',c.label);
  if(c.ride==='swap' && fleet.second){
    fleet.changeDriver();
    endTalk();
    return;
  }
  if(c.ride==='rain' && !fleet.second){
    S.weatherKnown=true;
    addLine('npc','我啊，突然很想看一場雨。試著按一下 T，讓烏雲飄過來吧！再按一次，天就晴了。');
    addLine('sys','已學會天氣控制。');
    showChoices({choices:[{label:'好啊，我試試看！',end:true}]});
    return;
  }
  addLine('npc',c.ride==='storm'
    ?'有一回颱風來，外頭雨下得連對面都看不見，系館門口也淹水了。我們窩在大氣系館裡，收音機一邊沙沙響、一邊報颱風位置。剛好泡麵泡好，掀開蓋子那一刻……哇，真爽！'
    :'氣球底下掛著探空儀，一路把溫度、濕度和風傳回來。白天太陽把地面曬熱，近地面的空氣就翻攪起來。我們想知道，宜蘭的海風進來以後，這一層會有什麼變化。');
  driverChoices();
}
function getOff(){
  if(!fleet.exit()){toast('這裡太窄了，過幾秒再試試。');return false;}
  controls.clear();
  setAction(null,null);
  $('talkPrompt').hidden=$('touchTalk').hidden=true;
  return true;
}


let runId=0;
function resetRun() {
  runId++;
  fleet?.reset();
  awards.driving(0,false);
  S.weatherKnown=false;taps.length=0;setRain(false);
  S.sheetProg=0;S.wxLetterRead=false;
  S.actionKey=undefined;S.action=null;
  if(chat && run) chat=new Chat({apiKey:chat.apiKey,model:chat.model,system:AI_SYSTEM});
  closeOverlay();
  stopTalk();
  leaveInterior();
  $('talkLog').innerHTML = ''; $('talkCards').innerHTML = '';
  S.arrived = false; S.talked = false; S.quest = 'none'; S.hints.clear(); hintAt = -Infinity; favorAsked = false;
  pointTo(bellAt, TARGET.name);
  resetPuzzle();
  player.blockers=[{x:npcSpot.x,z:npcSpot.z,r:.35}];
  setGoal(talkGoal, TARGET.arrive);
  spawnAtGate();
  run = { t0: clock, ran0: player.ranFor, walked0: player.walked, arrived: null };
  setObjective('走到傅鐘', '跟著金色箭頭，沿椰林大道往東走。');
  startTutorial();
}
// where the arrows lead: the 學長 first, then the 碑文, then back, then the 文學院
function setGoal(spot, arrive) {
  target.goal = spot; target.arrive = arrive;
  guide.reset();
}
// where the beacon stands and what its label says
function pointTo(at, name) {
  target.x = at.x; target.z = at.z; target.name = name;
  guide.beacon.position.set(at.x, grid.groundAt(at.x, at.z), at.z);
}

// ---------- the 文學院 puzzle ----------
function resetPuzzle() {
  dancerChat=null;
  S.hasPhoto=false; S.dance='new';
  if (dancer) dancer.visible=false;
  player.blockers=player.blockers.filter(p=>!p.dance);
  if (reveal) { reveal.tick=null; reveal.arrivedSaid=false; }
  S.wenchang = false;
  S.hist = null; S.heard.clear();
  S.prayerKnown = S.cardRead = S.prayHold = false;
  S.stackObjective = null;
  clearDial();
  S.wx = null; S.wxPieces.clear(); S.wxEgg = false; S.wxTip = false; S.wxSaid = false; S.wxLetterAt = null;
  doorJig = null;
  if (npc) npc.visible = true;
  for (const d of doors) {
    if (d.interior.wenchang) d.interior.wenchang.group.visible = false;
    if (d.room?.kind === 'wenxue') d.room.reset();
    else if (d.room) { d.room.setEra('now'); d.room.gate.reset(); d.room.resetStack(); d.room.placeSenior(HISTORY.senior); d.room.book.group.visible = false; d.room.senior.visible = true; }
  }
  setPast(false);
  if (!reveal) return;
  const id=runId;
  reveal.jig = new Jigsaw({
    image: reveal.image, cols: REVEAL.cols, rows: REVEAL.rows, preset: REVEAL.preset, keys: REVEAL.keys,
    els: { board: $('jigBoard'), tray: $('jigTray'), status: $('jigStatus') },
    onPlace: () => drawFrame(),
    onHint: t => toast(t, 2.6),
    onDone: () => {
      $('jigStatus').textContent = PUZZLE.done;
      $('jigBoard').classList.add('done');
      setTimeout(() => { if(id===runId){closeOverlay(); buildWenxue(true);} }, 1300);
    },
  });
  setBuilt(params.has('built'));
  drawFrame();
}
function keyFrom(from) { return REVEAL.keys.find(k => k.from === from); }
function boardWhenReady() {
  // both corners in hand: on to the frame
  if (S.wenxue !== 'locked' || reveal.jig.missing.length) return false;
  setObjective(QUEST.wenchang.title, QUEST.wenchang.sub);
  pointTo(reveal.board, REVEAL.name);
  setGoal(reveal.spot, 1.6);
  return true;
}
// the 文昌位 in the 校史館: a glow on the floor of its interior, the corner of the photo there
const wenchangDoor = () => doors.find(d => d.def.id === WENCHANG?.door);
function wenchangMarker(door) {
  const I = door.interior;
  if (I.wenchang) return I.wenchang;
  const p = bl(WENCHANG.at), y = WENCHANG.floor;
  const g = new THREE.Group();
  g.position.set(p.x, y, p.z);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.7, 40), new THREE.MeshBasicMaterial({ color: 0xffc23d, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03;
  const card = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.3), new THREE.MeshBasicMaterial({ color: 0xf3e4bf, side: THREE.DoubleSide, toneMapped: false }));
  card.position.y = 1.25;
  const glow = new THREE.PointLight(0xffc25a, 2.2, 4, 1.6);
  glow.position.y = 1.4;
  g.add(ring, card, glow);
  I.scene.add(g);
  I.wenchang = { group: g, ring, card, x: p.x, z: p.z, y };
  return I.wenchang;
}
function takeWenchang() {
  if (S.hist !== 'back' || S.wenchang) { toast(PUZZLE.wenchangHere, 3.5); return; }
  S.wenchang = true;
  S.hist = 'done';
  histRoom().book.group.visible = true;
  const k = keyFrom('wenchang');
  reveal?.jig.give(k.piece);
  if (S.place?.interior.wenchang) S.place.interior.wenchang.group.visible = false;
  toast(`${PUZZLE.wenchangFound}${PUZZLE.got(k.name)}`, 5);
  boardWhenReady();
}
// ---------- the 校史館's reading room upstairs: the 學長, the 奇跡典籍, his time (history.js) ----------
function roomOf(door) {
  if (WENXUE && door.def.id === WENXUE.door) {
    if (!door.room) door.room = new WenxueStory(door.interior, WENXUE);
    return door.room;
  }
  if (!HISTORY || door.def.id !== HISTORY.door) return null;
  if (!door.room) door.room = new HistoryRoom(door.interior, HISTORY);
  return door.room;
}
const histRoom = () => { const r = curRoom(); return r && r.kind !== 'wenxue' ? r : null; };
const curRoom = () => (S.place ? S.place.room ?? null : null);
function setHist(stage) {
  if (S.hist === stage) return;
  S.hist = stage;
  const room = histRoom() ?? doors.find(d => d.room && d.room.kind !== 'wenxue')?.room;
  if (room) room.book.group.visible = stage === 'book' || stage === 'pastDone';
  const q = { go: QUEST.hUp, book: QUEST.hBook, past: QUEST.hPast, pastDone: QUEST.hReturn, back: QUEST.hWenchang }[stage];
  if (q) setObjective(q.title, q.sub);
}
// the picture goes old while in his time
function setPast(on) { canvas.classList.toggle('past', on); }
async function openBook(checkpoint=false) {
  const room = histRoom();
  if (!room || !room.book.group.visible || S.overlay) return;
  const revisit = S.hist === 'done';
  const toPast = room.era === 'now';
  const ok = await travel(toPast ? HIST.toPast : HIST.toNow, async () => {
    if (toPast) await room.updatePastGrid();
    room.setEra(toPast ? 'past' : 'now');
    if (toPast && S.wx==='clear') room.reachShelf();
    player.grid = S.place.interior.grid;
    if (!toPast) room.placeSenior(HISTORY.seniorAfter);
    setPast(toPast);
    // they stand where they opened it, a step back from the shelf
    const b = bl(HISTORY.book.at), p = S.place.interior.grid.nearestFree(b.x + 0.6, b.z + 1.0, player.radius, 3, HISTORY.floor + 0.2);
    player.y = HISTORY.floor + 0.05;
    player.spawn(p.x, p.z, toPast ? room.womanPos.x : room.senior.position.x, toPast ? room.womanPos.z : room.senior.position.z);
  });
  if (!ok) return;
  if(toPast && !checkpoint)awards.unlock('book');
  if (revisit) {
    clearDial();
    if (toPast) {
      S.stackObjective = [$('objTitle').textContent, $('objSub').textContent];
      setObjective('舊總圖・自由探索', S.wx==='clear' && !S.cardRead ? '女學生正伸手取書。回程典籍仍在原處。' : canPray() && !S.hasPhoto ? '西南角的書架似乎壓著什麼東西。翻開典籍就能回到現在。' : '再翻一次奇跡典籍就能回到現在。');
      toast('典籍仍在原處，隨時可以回去。', 4);
    } else restoreObjective();
    return;
  }
  if (toPast) { setHist('past'); toast(HIST.arrivedPast, 5); }
  else {
    setHist('back');
    if (S.place.interior.wenchang) S.place.interior.wenchang.group.visible = true;
    toast(HIST.arrivedNow, 4.5);
  }
}
// ---------- the 文學院's chapter: 108, his class, the wall, the games, the corner upstairs (wenxue.js) ----------
const wxRoom = () => doors.find(d => d.def.id === WENXUE?.door)?.room ?? null;
const shadowGame = new ShadowGame(
  { canvas: $('shCanvas'), queue: $('shQueue'), status: $('shStatus'), title: $('shTitle'), rules: $('shRules') },
  { onWin: def => wonShadow(def.id) },
);
document.querySelectorAll('[data-sh]').forEach(b => b.addEventListener('click', () => {
  shadowGame.key({ left: 'arrowleft', right: 'arrowright', up: 'arrowup', down: 'arrowdown', wait: ' ', restart: 'backspace' }[b.dataset.sh]);
}));
$('shClose').addEventListener('click', () => closeOverlay());
$('letterClose').addEventListener('click', () => closeOverlay());
$('clearGo').addEventListener('click', () => closeOverlay());
// which line he starts on, by how far the chapter has got
function wxNode() {
  return { lead: 'w1', mess: 'wMess', restored: 'w2', book: 'wBook', wall: 'w5', games: 'wGames', jig: 'wGames', stairs: 's1', thanks: 't1', clear: 'wFree' }[S.wx] ?? 'wFree';
}
// the chapter moves on. again: re-apply a stage on coming back in (positions, the objective)
function setWx(stage, again = false) {
  const r = wxRoom();
  if (!r) return;
  if (S.wx === stage && !again) return;
  S.wx = stage;
  if (stage === 'restored' || stage === 'clear') S.prayerKnown = true;
  const q = QUEST;
  r.book.group.visible = stage === 'book' || stage === 'letter';
  for (const id of ['poster', 'garden']) r.marks[id].visible = (stage === 'games' || stage === 'jig') && !S.wxPieces.has(id);
  r.marks.wall.visible = stage === 'jig';
  if (stage === 'lead') { r.placeSenior('door'); setObjective(q.wLead.title, q.wLead.sub); }
  else if (stage === 'mess') { r.placeSenior('door'); prayerGoal(); }
  else if (stage === 'restored') {
    r.setTidy(true); r.placeSenior('room');
    const goal={...bl(WENXUE.senior.wall),y:WENXUE.wall.floor};
    warmRoute(r.I.grid,goal,r.blockers().filter(b=>b.r!==.35));
    setObjective(q.wTalk.title,q.wTalk.sub);
  }
  else if (stage === 'book') { r.setTidy(true); r.placeSenior('room'); setObjective(q.wBook.title, q.wBook.sub); }
  else if (stage === 'past') setObjective(q.wPast.title, q.wPast.sub);
  else if (stage === 'paper') prayerGoal();
  else if (stage === 'letter') { setObjective(q.wBack.title, q.wBack.sub); S.wxLetterAt = clock; }
  else if (stage === 'wall') { r.setTidy(true); r.placeSenior('wall'); setObjective(q.wWall.title, q.wWall.sub); }
  else if (stage === 'games') { r.setTidy(true); r.placeSenior('wall'); setObjective(q.wGames.title, `${q.wGames.sub}（${S.wxPieces.size}/2）`); }
  else if (stage === 'jig') { r.setTidy(true); r.placeSenior('wall'); setObjective(q.wJig.title, q.wJig.sub); }
  else if (stage === 'stairs') { r.setTidy(true); r.wall.visible = false; r.wallOpen = 1; r.placeSenior('landing'); S.wxSaid = false; setObjective(q.wStairs.title, q.wStairs.sub); }
  else if (stage === 'ending') startEnding();
  else if (stage === 'thanks') finishEnding();
  else if (stage === 'clear') { r.setTidy(true); r.wall.visible = false; r.wallOpen = 1; r.placeSenior('landing'); danceObjective(); if (!again) showClear(); }
}
// a frame inside the 文學院
function wxStep(dt, I, r) {
  r.tick(dt, player, {
    say: id => {
      if (WX.class[id]) toast(WX.class[id], id === 'empty' ? 6 : 4.5);
      if (id === 'empty' && S.wx === 'past') setWx('paper');
      if (id === 'eggRead') S.wxEgg = true;
    },
  });
  // the edges of the story: walk up to one and it closes, with a line (no button)
  const gatesOn = !S.dev && WENXUE.gateStages.includes(S.wx) && r.era === 'now';
  if (r.gateTick(dt, player, gatesOn) && !S.overlay) toast(WX.boundary, 4.5);
  player.blockers = r.blockers().concat(r.gateBlockers(gatesOn));
  // the gold arrows: this stage's way (in the games: to the next one not done)
  const left=['poster','garden'].filter(k=>!S.wxPieces.has(k));
  const distance=k=>playerDistance(bl(WENXUE.routes[k].at(-1)));
  const rk=S.wx==='games' ? left.sort((a,b)=>distance(a)-distance(b))[0] ?? 'jig' : S.wx;
  const route=r.era==='now' ? WENXUE.routes[rk] : S.wx==='letter' ? WENXUE.routes.letter : null;
  if(route && rk==='wall'){
    const upstairs=player.y>1.05;
    if(r.routeKey!==rk || r.returningDown!==upstairs){
      r.returningDown=upstairs;
      if(upstairs) setObjective('下樓找學長','學長在一樓北走廊等你。跟著金色箭頭下樓。');
      else setObjective(QUEST.wWall.title,'從 108 往東，繞過樓梯右側，穿過平台下方的通道，再沿走廊往北。');
    }
    if(r.routeKey!==rk || !r.routeOrigin || playerDistance(r.routeOrigin)>1.25 || Math.abs(r.routeOrigin.y-player.y)>.45){
      r.setRoute(returnPath(I.grid,player,r.senior.position,player.blockers) ?? route);
      r.routeOrigin={x:player.x,y:player.y,z:player.z};
    }
  } else if (route && ['poster','garden','jig'].includes(rk)) {
    if (r.routeKey!==rk || !r.routeOrigin || playerDistance(r.routeOrigin)>1.8) {
      r.setRoute(fragmentRoute(player,rk,WENXUE,I.grid));
      r.routeOrigin={x:player.x,z:player.z};
    }
  } else if (r.routeKey!==(route ? rk : null)) r.setRoute(route ?? null);
  r.routeKey=route ? rk : null;
  r.tickRoute(player,I.grid);
  const ex = bl(I.def.inside.exit), past = r.era === 'past';
  const atExit = !past && Math.abs(player.y - I.def.inside.floor) < 1.2 && (Math.hypot(player.x - ex.x, player.z - ex.z) < I.def.inside.near
    || (I.def.inside.outY != null && -player.z < I.def.inside.outY));
  const s = r.senior.position, sameFloor = y => Math.abs(player.y - y) < 1.2;
  const inRoom = r.isInRoom(player.x, player.z, player.y);
  // the prayer's first lesson, the first time they step into the mess
  if (canPray() && S.wx === 'mess' && inRoom && !S.wxTip) { S.wxTip = true; toast(WX.prayerTip, 6); }
  // a minute after the letter came back, still in his time: she comes back for it (no hint)
  if (S.wx === 'letter' && past && !r.egg && clock - (S.wxLetterAt ?? clock) > WENXUE.eggAfter) r.startEgg();
  // on the landing he stops: he has remembered
  const nearSenior = r.senior.visible && sameFloor(s.y) && Math.hypot(player.x - s.x, player.z - s.z) < (r.seniorWhere === 'landing' ? 2.0 : 2.3);
  if (S.wx === 'stairs' && !S.wxSaid && r.senior.visible && Math.abs(player.y - s.y) < 2.2 && Math.hypot(player.x - s.x, player.z - s.z) < WENXUE.landing.say) { S.wxSaid = true; toast(WX.landingSay, 5); }
  const b = r.book, nearBook = b.group.visible && sameFloor(b.y) && Math.hypot(player.x - b.x, player.z - b.z) < WENXUE.book.near;
  const nearSheet = canPray() && past && S.wx === 'paper' && r.sheet.visible && Math.hypot(player.x - r.sheetAt.x, player.z - r.sheetAt.z) < 1.6;
  const games = S.wx === 'games' || S.wx === 'jig';
  const P = WENXUE.poster, pp = bl(P.stand), G = WENXUE.garden, gp = bl(G.at), W = WENXUE.wall, wp = bl([W.x + 0.9, (W.y0 + W.y1) / 2]);
  const nearPoster = games && sameFloor(P.floor) && Math.hypot(player.x - pp.x, player.z - pp.z) < P.near;
  const nearGarden = games && sameFloor(G.floor) && Math.hypot(player.x - gp.x, player.z - gp.z) < G.near;
  const nearWall = r.wallOpen < 1 && ['wall', 'games', 'jig'].includes(S.wx) && sameFloor(W.floor) && player.x > W.x && Math.hypot(player.x - wp.x, player.z - wp.z) < W.near;
  // the prayer: held R turns time back; let go and it runs forward again (wenxue.js pray)
  const messPray = canPray() && S.wx === 'mess' && inRoom && !r.tidy;
  const holding = S.prayHold && !S.overlay;
  const F = WENXUE.room.floor;
  let prayAt = null, prog = 0;
  if (S.wx === 'mess') {
    r.pray(dt, holding && messPray, () => { S.prayHold = false; setWx('restored'); toast(WX.restored, 5); flashPrayer(); });
    if (canPray() && (messPray || r.prog > 0)) { const c = bl([(WENXUE.room.x0 + WENXUE.room.x1) / 2, (WENXUE.room.y0 + WENXUE.room.y1) / 2]); prayAt = { x: c.x, y: F + 2.0, z: c.z }; prog = r.prog; }
  }
  if (S.wx === 'paper') {
    S.sheetProg = Math.max(0, Math.min(1, (S.sheetProg ?? 0) + (holding && nearSheet ? dt / 1.6 : -dt / 1.0)));
    if (S.sheetProg >= 1) { S.sheetProg = 0; S.prayHold = false; flashPrayer(); openLetter(); }
    if (nearSheet || S.sheetProg > 0) { prayAt = { x: r.sheetAt.x, y: F + 1.5, z: r.sheetAt.z }; prog = S.sheetProg; }
  }
  const praying = holding && prayAt && (messPray || nearSheet);
  r.sparkTick(0, player, null);
  if (praying) r.sparkTick(dt, player, prayAt);
  canvas.classList.toggle('praying', !!praying);
  r.glow(!!praying && S.wx === 'mess');
  if (S.wx === 'paper') r.sheet.material.emissiveIntensity = Math.max(r.sheet.material.emissiveIntensity, praying ? 0.9 : 0);
  drawRewind(prayAt, prog, praying);
  const prayer = messPray || nearSheet;
  const busy = past && r.cls && (r.cls.phase === 'writing' || r.cls.phase === 'erasing') && Math.hypot(player.x - s.x, player.z - s.z) < 1.8;
  const action = S.overlay ? null : prayer ? 'prayer' : atExit ? 'exit' : nearBook ? 'wxbook' : busy ? 'busy'
    : (nearWall && S.wx === 'jig') ? 'wall'
      : (nearSenior && !past && S.wx && S.wx !== 'cut') ? 'talk' : nearPoster ? 'poster' : nearGarden ? 'garden' : nearWall ? 'wall' : null;
  setAction(action, null);
  $('talkPrompt').hidden = !action;
  $('touchTalk').hidden = !(action && TOUCH);
  const tag = $('npcTag');
  if (S.wx && !past && r.senior.visible && S.overlay !== 'talk' && Math.hypot(player.x - s.x, player.z - s.z) < 30 && sameFloor(s.y) && placeTag(tag, s.x, s.y + 2.15, s.z)) tag.classList.toggle('call', ['lead', 'restored', 'wall', 'stairs'].includes(S.wx));
  else tag.hidden = true;
  const poi = $('poiTag');
  if (S.overlay) poi.hidden = true;
  else if (b.group.visible && sameFloor(b.y) && placeTag(poi, b.x, b.y + 2.1, b.z)) poi.textContent = HIST.book;
  else if (S.wx === 'paper' && placeTag(poi, r.sheetAt.x, r.sheetAt.y + 1.3, r.sheetAt.z)) poi.textContent = '擦掉的紙';
  else if (games && !S.wxPieces.has('poster') && sameFloor(P.floor) && Math.hypot(player.x - pp.x, player.z - pp.z) < 20 && placeTag(poi, pp.x - 0.9, P.floor + 2.5, pp.z)) poi.textContent = '公佈欄';
  else if (games && !S.wxPieces.has('garden') && Math.hypot(player.x - gp.x, player.z - gp.z) < 25 && placeTag(poi, gp.x, G.floor + 1.6, gp.z)) poi.textContent = '杜鵑';
  else if (S.wx === 'jig' && Math.hypot(player.x - wp.x, player.z - wp.z) < 25 && placeTag(poi, wp.x - 0.9, W.floor + 3.0, wp.z)) poi.textContent = '牆';
  else poi.hidden = true;
}
// R: the prayer, where there is something to put back
// R pressed: held, the prayer runs (wxStep); with nothing here to turn back, say so
function wxPrayer() {
  const r = curRoom();
  if (!canPray() || !r || S.overlay || (r.kind !== 'wenxue' && r.era !== 'past')) return;
  S.prayHold = true;
  if (S.action !== 'prayer') { S.prayHold = false; toast(WX.notHere, 2); }
}
addEventListener('keyup', e => { if (e.key === 'r' || e.key === 'R') S.prayHold = false; });
addEventListener('blur', () => { S.prayHold = false; });
$('touchTalk').addEventListener('pointerdown', () => { if (canPray() && S.action === 'prayer') S.prayHold = true; });
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $('touchTalk').addEventListener(ev, () => { S.prayHold = false; });
function flashPrayer() { canvas.classList.add('prayer'); setTimeout(() => canvas.classList.remove('prayer'), 1600); }
// the dial over what is being turned back: a ring that fills as it is held, a hand running backwards
function drawRewind(at, prog, praying) {
  const cv = $('rewind');
  if (!at || S.overlay) { cv.hidden = true; return; }
  const p = new THREE.Vector3(at.x, at.y, at.z).project(camera);
  if (p.z >= 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1) { cv.hidden = true; return; }
  cv.hidden = false;
  const D = 150, pr = Math.min(2, devicePixelRatio || 1);
  if (cv.width !== D * pr) { cv.width = cv.height = D * pr; cv.style.width = cv.style.height = `${D}px`; }
  cv.style.transform = `translate(${(p.x + 1) / 2 * innerWidth - D / 2}px, ${(1 - p.y) / 2 * innerHeight - D / 2}px)`;
  const g = cv.getContext('2d'), c = D / 2, t = performance.now() / 1000;
  g.setTransform(pr, 0, 0, pr, 0, 0);
  g.clearRect(0, 0, D, D);
  const gold = '#f3cf7a', dim = 'rgba(243,207,122,.35)';
  if (!praying && prog <= 0) {
    // waiting: a small hourglass, breathing
    g.globalAlpha = 0.7 + Math.sin(t * 3) * 0.25;
    g.strokeStyle = gold; g.lineWidth = 2.5;
    g.beginPath(); g.arc(c, c, 18, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(c - 8, c - 10); g.lineTo(c + 8, c - 10); g.lineTo(c - 8, c + 10); g.lineTo(c + 8, c + 10); g.closePath(); g.stroke();
    g.globalAlpha = 1;
    return;
  }
  // the face
  const R = 52;
  g.fillStyle = 'rgba(40,30,15,.45)'; g.beginPath(); g.arc(c, c, R, 0, Math.PI * 2); g.fill();
  g.strokeStyle = dim; g.lineWidth = 6; g.beginPath(); g.arc(c, c, R + 8, 0, Math.PI * 2); g.stroke();
  // how far back: the outer ring filling anticlockwise from the top
  g.strokeStyle = gold; g.lineWidth = 6; g.shadowColor = 'rgba(255,200,90,.9)'; g.shadowBlur = 12;
  g.beginPath(); g.arc(c, c, R + 8, -Math.PI / 2, -Math.PI / 2 - prog * Math.PI * 2, true); g.stroke();
  g.shadowBlur = 0;
  g.strokeStyle = gold; g.lineWidth = 1.5; g.beginPath(); g.arc(c, c, R, 0, Math.PI * 2); g.stroke();
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2, r0 = i % 3 ? R - 6 : R - 11;
    g.beginPath(); g.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0); g.lineTo(c + Math.cos(a) * (R - 2), c + Math.sin(a) * (R - 2)); g.stroke();
  }
  // the hands, running backwards
  const ah = -Math.PI / 2 - prog * Math.PI * 6, am = -Math.PI / 2 - prog * Math.PI * 0.5;
  g.lineCap = 'round';
  g.lineWidth = 3; g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.cos(am) * R * 0.5, c + Math.sin(am) * R * 0.5); g.stroke();
  g.lineWidth = 2; g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.cos(ah) * R * 0.82, c + Math.sin(ah) * R * 0.82); g.stroke();
  g.fillStyle = gold; g.beginPath(); g.arc(c, c, 4, 0, Math.PI * 2); g.fill();
  // ◀◀ while it is held; ▶ while time runs forward again
  g.font = 'bold 13px sans-serif'; g.textAlign = 'center';
  g.fillStyle = 'rgba(30,22,10,.7)'; g.fillRect(c - 18, 2, 36, 16);
  g.fillStyle = gold; g.fillText(praying ? '◀◀' : '▶', c, 15);
}
// the 奇跡典籍 in 108: to his class, and back
async function openWxBook(checkpoint=false) {
  const r = curRoom();
  if (!r || r.kind !== 'wenxue') return;
  const toPast = r.era === 'now';
  if (!toPast && S.wx !== 'letter') return;
  const ok = await travel(toPast ? WX.toPast : WX.toNow, async () => {
    r.setEra(toPast ? 'past' : 'now');
    setPast(toPast);
    if (!toPast) r.placeSenior('wall');
    const bk = bl(WENXUE.book.at), p = S.place.interior.grid.nearestFree(bk.x + 0.5, bk.z + 1.1, player.radius, 3, WENXUE.room.floor + 0.2);
    player.y = WENXUE.room.floor + 0.05;
    const lk = bl([WENXUE.room.x1, WENXUE.room.board.y]);
    player.spawn(p.x, p.z, lk.x, lk.z);
  });
  if (!ok) return;
  if(toPast && !checkpoint)awards.unlock('book');
  if (toPast) setWx('past');
  else { setWx('wall'); toast(WX.backNow, 5); }
}
// the letter he rubbed out, coming back line by line
let letterTimers = [];
function openLetter() {
  const r = curRoom();
  openOverlay('letter');
  const L = WX.letter;
  $('letterTitle').textContent = L.title;
  $('letterClose').textContent = L.close;
  $('letterHint').textContent = '';
  const box = $('letterLines');
  box.innerHTML = L.lines.map(t => `<span><b>${escapeHtml(t[0])}</b>${escapeHtml(t.slice(1))}</span>`).join('');
  letterTimers.forEach(clearTimeout);
  const spans = [...box.children];
  letterTimers = spans.map((sp, i) => setTimeout(() => sp.classList.add('on'), 300 + i * 650));
  const t0 = 300 + spans.length * 650 + 900;
  letterTimers.push(setTimeout(() => { $('letterHint').textContent = L.hint; }, t0));
  spans.forEach((sp, i) => letterTimers.push(setTimeout(() => sp.querySelector('b').classList.add('lit'), t0 + 700 + i * 350)));
  letterTimers.push(setTimeout(() => { $('letterHint').textContent = `「${L.found}」`; }, t0 + 700 + spans.length * 350 + 400));
  if (r) r.sheet.material.emissiveIntensity = 0.1;
  S.wxLetterRead = true;
}
function letterClosed() {
  letterTimers.forEach(clearTimeout); letterTimers = [];
  if (curRoom()?.kind === 'wenxue' && S.wx === 'paper') { setWx('letter'); toast(WX.afterLetter, 6); }
}
// the two games, in the poster and by the azalea
function openShadow(id) {
  if (S.wxPieces.has(id)) { toast(WX.gameDone, 2.5); return; }
  const lv = WENXUE.levels[id], sh = WX.shadow;
  openOverlay('shadow');
  shadowGame.open({ ...lv, shadowName: sh.name, rules: [...sh.rules, `${sh.goal[id]}就過關`], win: sh.win[id] });
  toast(WX.gameIntro[id], 5);
}
function wonShadow(id) {
  if (S.wxPieces.has(id)) return;
  const session=runId;
  S.wxPieces.add(id);
  const r = wxRoom();
  if (r) r.marks[id].visible = false;
  setTimeout(() => {
    if(session!==runId)return;
    if (S.overlay === 'shadow') closeOverlay();
    toast(WX.gotPiece(S.wxPieces.size), 4);
    if (S.wxPieces.size >= 2) { setWx('jig'); setTimeout(() => session===runId && toast(WX.bothPieces, 5), 2500); }
    else setWx('games', true);
  }, 1700);
}
// the wall: a frame in the shape of a door, two pieces short
let doorJig = null;
const jigHead = { title: $('jigTitle').textContent, tips: document.querySelector('#puzzle header ul').innerHTML };
function setJigHead(title, tips) { $('jigTitle').textContent = title; document.querySelector('#puzzle header ul').innerHTML = tips; }
function wallAction() {
  if (S.wx === 'wall') { toast(WX.wallNeed, 4); return; }
  if (S.wx !== 'jig' && S.wxPieces.size < 2) { toast(WX.wallNeed, 4); return; }
  const J = WENXUE.doorJig;
  if (!doorJig || doorJig.done) {
    const keys = J.keys.map((piece, i) => ({ piece, label: i ? '杜鵑' : '海報', name: '門的碎片', hint: '' }));
    const session=runId;
    doorJig = new Jigsaw({
      image: doorPicture(renderer,curRoom(),player.avatar), cols: J.cols, rows: J.rows, preset: [...Array(J.cols * J.rows).keys()].filter(i => !J.keys.includes(i)), keys,
      els: { board: $('jigBoard'), tray: $('jigTray'), status: $('jigStatus') },
      onPlace: () => {}, onHint: t => toast(t, 2.6),
      onDone: () => {
        $('jigStatus').textContent = WX.doorJig.done;
        $('jigBoard').classList.add('done');
        setTimeout(() => { if(session!==runId)return; closeOverlay(); wxRoom()?.openWall(); toast(WX.wallOpen, 5); setWx('stairs'); }, 1300);
      },
    });
    for (const k of keys) doorJig.give(k.piece);
  }
  openOverlay('puzzle');
  setJigHead(WX.doorJig.title, WX.doorJig.tips.map(t => `<li>${t}</li>`).join(''));
  $('jigBoard').classList.remove('done');
  doorJig.open();
}
// the ending: he pulls them back into his time, upstairs, where he finally says it
async function startEnding() {
  const r = wxRoom();
  if (!r) return;
  S.wx = 'cut';
  const ok = await travel(WX.toConfess, async () => {
    await wait(600);
    r.setEra('past', { withClass: false });
    setPast(true);
    r.stageConfess();
    const c = WENXUE.confess, cam = bl(c.cam);
    player.y = c.floor + 0.05;
    const p = S.place.interior.grid.nearestFree(cam.x, cam.z, player.radius, 3, c.floor + 0.2);
    player.spawn(p.x, p.z, r.senior.position.x, r.senior.position.z);
    player.avatar.visible = false;
  });
  if (!ok) return;
  // a talk nobody walks out of: the camera down the corridor, the two of them in it
  S.overlay = 'talk';
  controls.clear();
  $('talkPrompt').hidden = true; $('touchTalk').hidden = true;
  $('tutorial').hidden = true;
  talkLook = true;
  player.shot = r.confessShot();
  $('talk').hidden = false;
  $('talk').classList.remove('ai');
  $('talkEra').textContent = HIST.era;
  $('talkBadge').textContent = '劇本對話';
  $('talkLog').innerHTML = ''; $('talkCards').innerHTML = '';
  $('talkForm').hidden = true;
  setObjective('二樓告白角', WX.era ?? '');
  showNode('c1');
  player.avatar.visible = false;
}
async function finishEnding() {
  const r = wxRoom();
  if (!r) return;
  S.wx = 'thanks';
  const ok = await travel(WX.toEnd, async () => {
    await wait(400);
    r.setEra('now');
    setPast(false);
    r.girl.visible = false;
    r.placeSenior('landing');
    player.avatar.visible = !player.firstPerson;
    const s = r.senior.position, y = WENXUE.landing.floor;
    const p = S.place.interior.grid.nearestFree(s.x + 1.2, s.z, player.radius, 3, y + 0.2);
    player.y = S.place.interior.grid.groundAt(p.x, p.z, y + 0.2);
    player.spawn(p.x, p.z, s.x, s.z);
  });
  if (ok) { setObjective('和學長說話', '學長在一樓半的平台上。'); openTalk(); }
}
function showClear() {
  awards.unlock('story');
  const C = WX.clear;
  $('clearTitle').textContent = C.title; $('clearSub').textContent = C.sub; $('clearText').textContent = C.text; $('clearGo').textContent = C.btn;
  openOverlay('clear');
}
function drawFrame() { reveal?.board.redraw(cv => reveal.jig.drawBoard(cv)); }
function setBuilt(on) {
  S.wenxue = on ? 'built' : 'locked';
  for (const m of world.held) m.visible = on;
  reveal.plain.visible = !on;
  reveal.board.group.visible = !on;
}
function openPuzzle() {
  openOverlay('puzzle');
  setJigHead(jigHead.title, jigHead.tips);
  $('jigBoard').classList.remove('done');
  reveal.jig.open();
  if (reveal.jig.missing.length) toast(S.quest !== 'done' ? PUZZLE.noPiece : PUZZLE.halfPiece, 4.5);
}
// the last piece is in: the plain building gives way to the real one
function buildWenxue(animate) {
  if (S.wenxue !== 'locked') return;
  setBuilt(true);
  reveal.board.group.visible = false;
  if (animate) {
    reveal.plain.visible = true;
    reveal.tick = startReveal({ scene, plain: reveal.plain, held: world.held, blocks: REVEAL.blocks, fr: reveal.fr });
  }
  toast(PUZZLE.revealed, 5);
  setObjective(QUEST.built.title, QUEST.built.sub);
  if (reveal.door) { pointTo(reveal.door.door, REVEAL.name); setGoal(grid.nearestFree(reveal.door.stand.x, reveal.door.stand.z, 0.3), 1.6); }
}

function spawnAtGate() {
  // face down the route: a point some metres along it
  const route = findPath(grid.coarse, grid.nearestFree(SPAWN.x, SPAWN.z), target.goal, 1.2);
  let look = { x: target.x, z: target.z };
  if (route && route.length > 1) {
    let s = 14;
    for (let k = 1; k < route.length; k++) {
      const a = route[k - 1], b = route[k], L = Math.hypot(b.x - a.x, b.z - a.z);
      if (s <= L) { look = { x: a.x + (b.x - a.x) * s / L, z: a.z + (b.z - a.z) * s / L }; break; }
      s -= L;
    }
  }
  player.spawn(SPAWN.x, SPAWN.z, look.x, look.z);
}

function goHome() {
  if(S.overlay==='meeting')meeting.stop();
  closeOverlay();
  stopTalk();
  leaveInterior();
  S.screen = 'home';
  syncMusic();
  $('hud').hidden = true;
  canvas.hidden = true;
  $('home').hidden = false;
  $('keyStatus').textContent = '';
  controls?.clear();
  controls?.setMouseLook(false);
}

// ---------- the objective, toasts, tutorial ----------
function setObjective(title, sub) {
  $('objTitle').textContent = title;
  $('objSub').textContent = sub || '';
  $('objDist').hidden = S.wenxue === 'entered';
}
let toastTimer = 0;
function toast(text, seconds = 3.5) {
  const t = $('toast');
  t.textContent = text; t.hidden = false;
  t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, seconds * 1000);
}

let tut = null;
function startTutorial() {
  S.tutorial = params.has('notutorial') ? TUTORIAL.length : 0;
  tut = null;
  showTutorial();
}
function showTutorial() {
  const box = $('tutorial');
  if (S.tutorial >= TUTORIAL.length) { box.hidden = true; return; }
  const step = TUTORIAL[S.tutorial];
  tut = { walked: player.walked, turned: player.turned, ran: player.ranFor, at: performance.now(), dist: guide.distance ?? Infinity, done: 0 };
  box.hidden = false;
  box.classList.remove('done');
  $('tutStep').textContent = `${S.tutorial + 1} / ${TUTORIAL.length}`;
  $('tutTitle').textContent = step.title;
  $('tutText').innerHTML = TOUCH ? step.touch : step.text;
}
function tutorialTick() {
  if (S.tutorial < 0 || S.tutorial >= TUTORIAL.length || !tut || tut.done) return;
  const step = TUTORIAL[S.tutorial];
  const now = performance.now();
  const ok = step.id === 'move' ? player.walked - tut.walked > 4
    : step.id === 'look' ? player.turned - tut.turned > 1.1
      : step.id === 'run' ? player.ranFor - tut.ran > 1.2
        : step.id === 'follow' ? (now - tut.at > 10000 || guide.distance < tut.dist - 30 || S.arrived) : false;
  if (!ok) return;
  tut.done = now;
  $('tutorial').classList.add('done');
  setTimeout(() => { S.tutorial++; showTutorial(); }, 750);
}
$('tutSkip').addEventListener('click', () => { S.tutorial = TUTORIAL.length; showTutorial(); canvas.focus(); });

// ---------- the 學長 ----------
let npcPhase = 0;
function npcTick(dt) {
  npcPhase += dt;
  const dx = player.x - npc.position.x, dz = player.z - npc.position.z, d = Math.hypot(dx, dz);
  // turns to look at the player when they come near, otherwise watches the boulevard
  const want = d < 16 ? Math.atan2(dx, dz) : Math.PI;
  let diff = want - npc.rotation.y; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  npc.rotation.y += diff * Math.min(1, dt * 3);
  animatePerson(npc, 0, 0, 0.02 + Math.sin(npcPhase * 1.6) * 0.015);
  npc.userData.head.rotation.y = Math.sin(npcPhase * 0.7) * 0.15;
  return d;
}

// ---------- the main loop ----------
let last = performance.now(), mapAt = 0, fps = 0, frames = 0, fpsAt = 0;
let viewShift = 0;
function step(dt) {
  syncMusic();
  const want = S.overlay === 'talk' ? Math.max(0, (innerHeight - $('talk').getBoundingClientRect().top) / 2) : 0;
  viewShift += (want - viewShift) * Math.min(1, dt * 5);
  if (want === 0 && viewShift < 0.5) { viewShift = 0; if (camera.view?.enabled) camera.clearViewOffset(); }
  else camera.setViewOffset(innerWidth, innerHeight, 0, viewShift, innerWidth, innerHeight);
  clock += dt;
  if(S.overlay==='meeting'){
    meeting.tick(dt,clock);weather?.tick(dt);
    return;
  }
  const free = !S.overlay && !fleet?.riding;
  controls.enabled = free || (!S.overlay && !!fleet?.driving);
  // going through a door keeps the mouse (the lock would need another click to come back)
  controls.setMouseLook(S.screen === 'play' && (free || S.overlay === 'travel') && player.firstPerson && !document.hidden);
  if (S.place) { stepInside(dt, free); return; }
  // near the 學長 nobody runs: letting go of Shift there always stops them where they meant to
  player.speedCap = npc.visible && Math.hypot(player.x - npc.position.x, player.z - npc.position.z) < 7 ? WALK : Infinity;
  if(!fleet?.riding) player.update(dt, free);
  weather?.tick(dt);
  if(S.wx==='clear'){
    fleet ??= convoy(scene,grid,player,camera);
    const fullSpeed=()=>fleet.driving && fleet.speed>=150/3.6;
    const atLimit=fullSpeed();
    fleet.tick(dt,!S.overlay);
    awards.driving(dt,atLimit && fullSpeed() && !S.overlay);

  }
  const npcDist = npcTick(dt);
  const danceDist = danceTick();
  if(S.moon && !meeting && Math.hypot(player.x-646,player.z+16)<90)
    meeting=libraryMeeting(scene,grid,player,camera,endMeeting);
  const nearMeeting=S.moon && meeting?.tick(dt,clock);
  if (edgeTick(player,dt,clock,S.dev) && !S.overlay) toast(WX.boundary,4.5);
  if(S.wx==='clear') silenceGuide();
  else guide.update(dt, player, camera);
  atmo.follow(player.x, player.z);
  tutorialTick();
  if(S.wx!=='clear') hintTick();
  if (reveal) {
    reveal.board.tick(dt, S.wenxue === 'locked');
    if (reveal.tick && !reveal.tick(dt)) reveal.tick = null;
  }

  if (S.wx!=='clear' && !S.arrived && (guide.arrived || (npc.visible && npcDist < TARGET.talk))) {
    S.arrived = true;
    guide.arrived = true;
    run.arrived = { secs: clock - run.t0, ran: player.ranFor - run.ran0, walked: player.walked - run.walked0 };
    if (S.tutorial < TUTORIAL.length) { S.tutorial = TUTORIAL.length; showTutorial(); }
    toast('抵達傅鐘！旁邊那位學長好像有話想說。', 4);
    setObjective('和傅鐘旁的學長說話', TOUCH ? '走近他，點「對話」。' : '走近他，按 E。');
  }
  // what E does here: read the 碑文 (once he has asked), or talk to him
  // near the 碑文, and on the side it faces (not behind the stone it is set in)
  const nearStele = stele && S.quest !== 'none' && Math.hypot(player.x - stele.x, player.z - stele.z) < 3
    && (!stele.face || (player.x - stele.x) * stele.face.x + (player.z - stele.z) * stele.face.z > 0.15);
  const nearNpc = npc.visible && npcDist < TARGET.talk;
  // a door one can go in by (its interior starts loading 40 m away, so going in is quick)
  let door = null;
  for (const d of doors) {
    if (reveal && d === reveal.door && S.wenxue === 'locked') continue;   // not until it is put back together
    const dist = Math.hypot(player.x - d.door.x, player.z - d.door.z);
    if (dist < 40 && !d.interior.promise && !d.failed) d.interior.load().catch(err => { d.failed = true; console.warn('[trace1928] 室內載入失敗', d.def.name, err); });
    if (dist < d.def.outside.near) door = d;
  }
  S.door = door;
  // in front of the 文學院's frame
  let nearBoard = false;
  if (reveal && S.wenxue === 'locked') {
    const b = reveal.board, dx = player.x - b.x, dz = player.z - b.z;
    nearBoard = Math.hypot(dx, dz) < 4.2 && dx * b.face.x + dz * b.face.z > 0.3;
    if (!reveal.arrivedSaid && Math.hypot(dx, dz) < 14) { reveal.arrivedSaid = true; toast(S.quest !== 'done' ? PUZZLE.noPiece : reveal.jig.missing.length ? PUZZLE.halfPiece : PUZZLE.arrive, 5); }
  }
  const action = S.overlay ? null : fleet?.riding ? 'exitCar' : S.wx==='clear' && fleet?.nearby() ? 'boardCar' : nearMeeting ? 'meeting' : danceDist<2.5 ? 'dance' : (S.quest === 'given' && nearStele) ? 'read' : nearNpc ? 'talk' : nearStele ? 'read' : nearBoard ? 'puzzle' : door ? 'enter' : null;
  setAction(action, door);
  if(action==='exitCar' && fleet.driving)$('kmh').textContent=Math.round(Math.abs(fleet.speed)*3.6);
  if(action==='boardCar'){
    const car=fleet.nearby();
    $('talkPrompt').innerHTML='<kbd>E</kbd> 搭乘大氣車隊・'+(car===fleet.cars[1]?'二號車 阿颱':'一號車 阿風');
  }
  $('talkPrompt').hidden = !action;
  $('touchTalk').hidden = !(action && TOUCH);
  // the name over his head; while the errand is on, a tag over the 碑文
  const tag = $('npcTag');
  if (S.overlay !== 'talk' && npc.visible && npcDist < 45 && placeTag(tag, npc.position.x, npc.position.y + 2.15, npc.position.z)) {
    tag.classList.toggle('call', (S.arrived && S.quest === 'none') || S.quest === 'read');
  } else tag.hidden = true;
  const poi = $('poiTag');
  if (danceDist<30 && !S.overlay && placeTag(poi,dancer.position.x,dancer.position.y+2.35,dancer.position.z)) poi.textContent='跳舞的校友';
  else if (stele && S.quest === 'given' && !S.overlay && placeTag(poi, stele.x, stele.y + 0.5, stele.z)) poi.textContent = '碑文';
  else if (reveal && S.quest === 'done' && S.wenxue === 'locked' && !S.wenchang && S.hist !== 'back' && wenchangDoor() && !S.overlay && placeTag(poi, wenchangDoor().door.x, grid.groundAt(wenchangDoor().door.x, wenchangDoor().door.z) + 4, wenchangDoor().door.z)) poi.textContent = '校史館・學長在二樓';
  else if (reveal && S.quest === 'done' && S.wenxue === 'locked' && !reveal.jig.missing.length && !S.overlay && placeTag(poi, reveal.board.x, reveal.board.y, reveal.board.z)) poi.textContent = '拼圖框';
  else poi.hidden = true;
}
function setAction(action, door) {
  const key = action === 'enter' ? `enter:${door.def.id}` : action;
  if (key === S.actionKey) return;
  S.action = action; S.actionKey = key;
  const name = door?.def.name ?? S.place?.def.name ?? '';
  $('talkPrompt').innerHTML = action==='boardCar' ? '<kbd>E</kbd> 搭乘大氣車隊'
    : action==='exitCar' && fleet.driving ? '<b id="kmh"></b> km/h　<kbd>WASD</kbd> 駕駛　<kbd>Shift</kbd> 加速　<kbd>空白</kbd> 急煞　<kbd>E</kbd> 下車'
    : action==='exitCar' ? '<kbd>E</kbd> 下車' + (canRain()?'　<kbd>T</kbd> 切換天氣':'')
    : action === 'meeting' ? '<kbd>E</kbd> 聽聽兩人的對話'
    : action === 'read' ? '<kbd>E</kbd> 看碑文'
    : action === 'puzzle' ? '<kbd>E</kbd> 查看拼圖框'
      : action === 'wenchang' ? `<kbd>E</kbd> ${WENCHANG.name}`
      : action === 'book' ? `<kbd>E</kbd> 翻開${HIST.book}`
      : action === 'woman' ? '<kbd>E</kbd> 看看她'
      : action === 'glass' ? '<kbd>E</kbd> 打開玻璃門・前往樓中樓'
      : action === 'stack' ? '<kbd>E</kbd> 查看倒下的書架'
      : action === 'dance' ? '<kbd>E</kbd> 和校友說話'
      : action === 'photo' ? '<kbd>E</kbd> 拾起老照片'
      : action === 'card' ? '<kbd>E</kbd> 讀借書卡'
      : action === 'prayer' && histRoom() ? (TOUCH ? '按住「禱言」扶起書架' : '按住 <kbd>R</kbd> 回溯禱言・扶起書架')
      : action === 'prayer' ? WX.prayerPrompt
      : action === 'wxbook' ? `<kbd>E</kbd> 翻開${HIST.book}`
      : action === 'poster' ? '<kbd>E</kbd> 看看公佈欄的海報'
      : action === 'garden' ? '<kbd>E</kbd> 看看那叢杜鵑'
      : action === 'wall' ? '<kbd>E</kbd> 看看這面牆'
      : action === 'busy' ? '<kbd>E</kbd> 看看學長'
    : action === 'enter' ? `<kbd>E</kbd> 進入${name}`
      : action === 'exit' ? `<kbd>E</kbd> 離開${name}，回到室外`
        : '<kbd>E</kbd> 和學長說話';
  $('touchTalk').textContent = { boardCar:'搭車',exitCar:'下車',read: '看碑文', enter: '進入', exit: '離開', puzzle: '拼圖', wenchang: '文昌位', book: '典籍', woman: '看看她', dance:'校友', photo:'拾取', glass: '開門', stack: '書架', card: '借書卡', prayer: '禱言', wxbook: '典籍', poster: '海報', garden: '杜鵑', wall: '牆', busy: '學長' }[action] ?? '對話';
}

let dancer;
const playerDistance = p => Math.hypot(player.x-p.x,player.z-p.z);
function getDancer() {
  if (!dancer) {
    const at=localToCampus(FRAMES.route,-12,149.8);
    const p=grid.nearestFree(at.x,at.z,.45);
    dancer=dancerModel();
    dancer.name='DancingAlumnus';
    dancer.position.set(p.x,grid.groundAt(p.x,p.z),p.z);
    scene.add(dancer);
  }
  dancer.visible=true;
  return dancer;
}
function danceTick() {
  if (S.wx!=='clear') return Infinity;
  const d=getDancer(), dist=playerDistance(d.position);
  if (dist<35) {
    const beat=clock*3.2;
    d.rotation.y=Math.atan2(player.x-d.position.x,player.z-d.position.z)+.15*Math.sin(beat);
    animatePerson(d,beat,.34,0);
    d.userData.arms.forEach((arm,i)=>{
      arm.rotation.x=-2.86;
      arm.rotation.z=(i?1:-1)*.55+.21*Math.sin(beat);
    });
    if(!player.blockers.some(p=>p.dance)) player.blockers.push({x:d.position.x,z:d.position.z,r:.32,dance:true});
  }
  return dist;
}
function keepsake(title,lines,hint,btn,image=false) {
  openOverlay('letter');
  $('letterTitle').textContent=title;
  const box=$('letterLines');
  box.replaceChildren();
  if (image) {
    const photo=new Image();
    photo.src=new URL('./dance.webp',import.meta.url).href;
    photo.alt='椰樹下牽手圍成一圈跳舞的人們';
    photo.style.cssText='width:100%;max-height:44vh;object-fit:contain';
    box.append(photo);
  }
  for(const t of lines) {
    const line=document.createElement('span');
    line.className='on'; line.textContent=t; box.append(line);
  }
  $('letterHint').textContent=hint;
  $('letterClose').textContent=btn;
}
function silenceGuide(){
  guide.arrived=true;
  guide.beacon.visible=false;
  guide.chevrons.count=0;
  for (const id of ['beaconLabel','edgeArrow','objDist']) $(id).hidden=true;
}
function danceObjective(){
  setObjective('自由探索','隨意走走，和遇見的人聊聊天。');
  silenceGuide();
}
function dancerChoices(){
  const choices=[];
  if(S.dance==='new') choices.push({label:'您在做什麼呀？',dance:'intro'});
  if(S.dance==='memory') choices.push({label:'那天有留下照片嗎？',dance:'ask'});
  if(S.dance==='offered') choices.push({label:'好啊，我幫您找。',dance:'accept'});
  if(S.dance==='asked' && !S.hasPhoto) choices.push({label:'還記得在哪一排嗎？',dance:'clue'});
  if(S.hasPhoto && S.dance!=='done') choices.push({label:'把舞會照片交給他',dance:'thanks'});
  choices.push({label:'可以教我跳嗎？',dance:'step'},{label:'再見',end:true});
  showChoices({choices});
}
function dancerReply(c){
  if (abort) return;
  addLine('me',c.label);
  let line=danceLines[c.dance];
  if(c.dance==='intro') {
    S.dance='memory';
  } else if(c.dance==='ask'){
    S.dance='offered';
  } else if(c.dance==='accept'){
    S.dance='asked';
    line=S.hasPhoto?'你手裡那張……可以讓我看看嗎？':danceLines.clue;
  } else if(c.dance==='thanks'){
    if(!S.hasPhoto || S.dance==='done')return;
    S.dance='done';
    awards.unlock('dance');
  }
  addLine('npc',line);
  dancerChat?.note(c.label,line);
  dancerChoices();
}
function talkDancer(){
  if(S.overlay || S.wx!=='clear')return;
  withDancer=true;
  S.overlay='talk';controls.clear();
  talkLook=false;talkNode='dancer';
  player.shot=talkShot({npc:dancer,goal:player,grid});
  $('talkPrompt').hidden=$('touchTalk').hidden=true;
  $('talk').hidden=false;
  const ai=S.entry==='ai';
  $('talk').classList.toggle('ai',ai);
  dancerPortrait(true);
  $('talkName').textContent='跳舞的校友';
  $('talkEra').textContent='椰林大道';
  $('talkBadge').textContent=ai?'AI 角色 · 由 Claude 即時生成，可能出錯':'劇本對話';
  $('talkLog').replaceChildren();$('talkCards').replaceChildren();
  if(S.hasPhoto && S.dance!=='done' && innerWidth>760 && innerHeight>520){
    const print=new Image();
    print.src=new URL('./dance.webp',import.meta.url).href;
    print.alt='椰林大道上的舞會';
    print.style.cssText='width:100%;height:100%;object-fit:contain';
    $('talkCards').append(print);
  } else {
    $('talkLog').parentElement.style.gridColumn='2 / -1';
    if(innerWidth<=760 && innerHeight>520) $('talkLog').parentElement.style.gridColumn='1';
    $('talkCards').hidden=true;
  }
  if(ai) dancerChat ??= new Chat({apiKey:savedKey(),model:savedModel(),system:''});
  addLine('npc',S.dance==='done'?danceLines.step:S.dance==='asked'?'又見面啦！有找到那張照片嗎？':S.dance==='memory'?danceLines.intro:S.dance==='offered'?danceLines.ask:'一、二、三……哎呀，又慢了一拍！');
  dancerChoices();
  talkInput(ai);
}
function restoreObjective() {
  if (S.stackObjective) {
    if (S.wx==='clear') danceObjective();
    else setObjective(...S.stackObjective);
  }
  S.stackObjective = null;
}
function clearDial() {
  S.prayHold = false;
  canvas.classList.remove('praying');
  drawRewind(null,0,false);
}
function readCard() {
  if (S.wx !== 'clear' || histRoom()?.womanState !== 'shelf' || S.overlay) return;
  S.cardRead = true;
  openOverlay('letter');
  const card = HIST.card;
  $('letterTitle').textContent = card.title;
  $('letterLines').innerHTML = card.lines.map((t,i)=>`<span class="on" style="color:${i%2 || i===4 ? '#284971':'#533827'}">${escapeHtml(t)}</span>`).join('');
  $('letterHint').textContent = card.hint;
  $('letterClose').textContent = '放回書架';
  letterTimers.push(setTimeout(()=>{ $('letterHint').textContent = card.last; },2000));
  setObjective('舊總圖・自由探索','借書卡可以重讀。翻開奇跡典籍就能回到現在。');
}
const stackHint='似乎壓著什麼東西。要是能讓書架回到倒下以前...';
function stackStep(room,dt,up) {
  if (room.era !== 'past') return null;
  const st=room.stack, a=st.at;
  const near=up && Math.hypot(player.x-a.x,player.z-a.z)<2.35;
  if (near && !room.hinted && st.progress===0 && !S.overlay && canPray()) {
    toast(stackHint,5); room.hinted=true;
  }
  const held=near && canPray() && S.prayHold && !S.overlay;
  if (!S.overlay && st.tick(dt,held,clock)) {
    clearDial(); flashPrayer();
    room.updatePastGrid().then(()=>{ if(histRoom()===room) player.grid=room.I.grid; });
    toast('最後一本書歸了位。地板上留著一張老照片。',4);
  }
  const ready=st.progress===1;
  canvas.classList.toggle('praying',held && !ready);
  drawRewind(!ready && near && canPray() ? a : null,st.progress,held);
  return near ? ready ? (S.hasPhoto ? null : 'photo') : canPray() ? 'prayer' : 'stack' : null;
}

// ---------- inside a building ----------
function stepInside(dt, free) {
  const I = S.place.interior;
  player.speedCap = 5.5;   // no running up the stairs three at a time
  player.update(dt, free);
  if (S.place.room?.kind === 'wenxue') { wxStep(dt, I, S.place.room); return; }
  const ex = bl(I.def.inside.exit);
  // at the door, or out past it (on the porch, the forecourt): E takes them out
  const atExit = Math.abs(player.y - I.def.inside.floor) < 1.2 && (Math.hypot(player.x - ex.x, player.z - ex.z) < I.def.inside.near
    || (I.def.inside.outY != null && -player.z < I.def.inside.outY));
  // the 文昌位 (the 校史館 only)
  const wc = S.place.def.id === WENCHANG?.door ? I.wenchang : null;
  let nearWc = false;
  if (wc) {
    wc.card.rotation.y += dt * 1.4;
    wc.card.position.y = 1.25 + Math.sin(clock * 2) * 0.06;
    nearWc = Math.hypot(player.x - wc.x, player.z - wc.z) < WENCHANG.near && Math.abs(player.y - wc.y) < 1.2;
  }
  // upstairs in the 校史館: the 學長, the 奇跡典籍, and (in his time) her
  const room = S.place.room;
  let stackAction = null, nearSenior = false, nearBook = false, nearWoman = false;
  if (room) {
    room.tick(dt, player, { lookAtPlayer: S.overlay !== 'talk' || room.era !== 'past' });
    const up = Math.abs(player.y - HISTORY.floor) < 1.2, s = room.senior.position, w = room.womanPos, b = room.book;
    stackAction = stackStep(room,dt,up);
    nearSenior = up && room.senior.visible && S.hist && Math.hypot(player.x - s.x, player.z - s.z) < 2.3;
    nearBook = up && b.group.visible && Math.hypot(player.x - b.x, player.z - b.z) < HISTORY.book.near;
    nearWoman = up && room.era === 'past' && Math.hypot(player.x - w.x, player.z - w.z) < 1.6;
    if (nearWoman && S.wx==='clear' && room.womanState==='shelf') stackAction='card';
    player.blockers = room.senior.visible ? [{ x: s.x, z: s.z, r: 0.35 }] : [];
    if (room.era === 'past') player.blockers.push({ x: w.x, z: w.z, r: 0.35 });
    // she is looked at the whole time he talks about her
    if (S.overlay === 'talk' && talkLook && player.shot) {
      player.shot.look.set(w.x, w.y + 1.0, w.z);
      player.shot.face.set(w.x, w.y + 1.2, w.z);
    }
  }
  if (wc && S.hist !== 'back') nearWc = false;
  const action = S.overlay ? null : (atExit && room?.era !== 'past') ? 'exit' : room?.gate?.near(player) ? 'glass' : stackAction || (nearBook ? 'book' : nearWc ? 'wenchang' : nearSenior ? 'talk' : nearWoman ? 'woman' : null);
  setAction(action, null);
  $('talkPrompt').hidden = !action;
  $('touchTalk').hidden = !(action && TOUCH);
  const tag = $('npcTag');
  if (room && room.senior.visible && S.hist && S.overlay !== 'talk' && placeTag(tag, room.senior.position.x, room.senior.position.y + 2.15, room.senior.position.z)) tag.classList.toggle('call', S.hist === 'go' || S.hist === 'past');
  else tag.hidden = true;
  const poi = $('poiTag');
  if (wc && S.hist === 'back' && !S.wenchang && !S.overlay && placeTag(poi, wc.x, wc.y + 1.8, wc.z)) poi.textContent = WENCHANG.name;
  else if (room?.era==='past' && !S.overlay && S.wx==='clear' && !nearBook &&
    playerDistance(room.womanPos)<6 && placeTag(poi,room.womanPos.x,HISTORY.floor+1.6,room.womanPos.z+.48)) poi.textContent='書頁間的卡片';
  else if (room?.era === 'past' && !S.hasPhoto && !S.overlay && !nearBook && Math.hypot(player.x-room.stack.at.x,player.z-room.stack.at.z)<8
    && placeTag(poi,room.stack.at.x,HISTORY.floor+1.48,room.stack.at.z)) poi.textContent = room.stack.progress===1 ? '老照片' : '倒下的書架';
  else if (room && room.book.group.visible && !S.overlay && placeTag(poi, room.book.x, room.book.y + 2.1, room.book.z)) poi.textContent = HIST.book;
  else poi.hidden = true;
}

// through a door: fade out, swap the world, fade in. Loading an interior the first time takes a moment.
const wait = ms => new Promise(r => setTimeout(r, ms));
async function travel(label, swap) {
  S.overlay = 'travel';
  controls.clear();
  $('talkPrompt').hidden = true; $('touchTalk').hidden = true;
  const fade = $('fade');
  fade.querySelector('b').textContent = label;
  fade.hidden = false;
  void fade.offsetWidth;
  fade.classList.add('on');
  await wait(320);
  let ok = true;
  try { await swap(); } catch (err) { ok = false; console.error(err); }
  S.overlay = null;
  S.actionKey = undefined;
  last = performance.now();
  fade.classList.remove('on');
  setTimeout(() => { if (!fade.classList.contains('on')) fade.hidden = true; }, 450);
  return ok;
}
// Prepare the other era while the player explores. No scene switches during warmup.
function warmPast(room) {
  if (room.warming) return;
  const classroom = room.kind === 'wenxue';
  const groups = classroom ? [room.classGroup,room.girl,room.sheet] : [room.past,room.extras,room.woman];
  room.warming = (async () => {
    if (!classroom) await room.updatePastGrid();
    const textures = new Set();
    for (const group of groups) {
      await wait(32);
      group.traverse(o => { if (o.material?.map) textures.add(o.material.map); });
      await renderer.compileAsync(group,camera,room.I.scene);
    }
    for (const tex of textures) {
      await wait(24);
      if (tex.image) renderer.initTexture(tex);
    }
    if (!classroom) await room.prepareGrid(true);
  })().catch(err => { room.warming=null; console.warn('典籍預載',err); });
}
async function goInside(door) {
  const ok = await travel(`${door.def.name}`, async () => {
    if (!door.interior.ready) $('fade').querySelector('b').textContent = `${door.def.name} · 載入室內…`;
    await door.interior.load();
    const room = roomOf(door);
    if (room) warmPast(room);
    if (WENCHANG && door.def.id === WENCHANG.door) wenchangMarker(door).group.visible = S.hist === 'back' && !S.wenchang;
    const hroom = room?.kind === 'wenxue' ? null : room;
    // he said he would go ahead: from now on he is up here, not at the bell
    if (hroom && S.quest === 'done' && !S.hist) { npc.visible = false; S.hist = 'go'; }
    if (hroom) hroom.book.group.visible = ['book','pastDone','done'].includes(S.hist);
    // once the 文學院's chapter has begun he is there, not upstairs in the 校史館
    if (hroom) hroom.senior.visible = !S.wx;
    const I = door.interior, sp = bl(I.def.inside.spawn), lk = bl(I.def.inside.look);
    S.place = door;
    scene.remove(player.avatar); I.scene.add(player.avatar);
    player.grid = I.grid;
    player.distCap = 3.2;
    player.radius = 0.2;
    player.blockers = [];
    player.y = I.def.inside.floor + 0.1;
    player.spawn(sp.x, sp.z, lk.x, lk.z);
    for (const id of ['beaconLabel', 'edgeArrow', 'objDist']) $(id).hidden = true;
    if (DEBUG) console.info('[trace1928] 室內', door.def.name, { tris: I.grid.tris, gridMs: I.gridMs, cells: I.grid.W * I.grid.H });
  });
  if (ok && reveal && door === reveal.door && S.wenxue === 'built') {
    S.wenxue = 'entered';
    setObjective(QUEST.end.title, QUEST.end.sub);
  }
  if (ok && door.room?.kind === 'wenxue') {
    npc.visible = false;
    if (!S.wx) { setWx('lead'); toast(WX.arrive, 5); }
    else { setWx(S.wx, true); toast(`${door.def.name}（室內）。走回門口按 E 回到室外。`, 4); }
  } else if (ok && door.room && S.hist === 'done') toast('二樓閱覽室裡的奇跡典籍仍能翻開。',5);
  else if (ok && door.room && S.hist === 'go') { setHist('go'); S.hist = 'go'; setObjective(QUEST.hUp.title, QUEST.hUp.sub); toast(HIST.call, 5); }
  else if (ok) toast(`${door.def.name}（室內）。走回門口按 E 回到室外。`, 4);
  else { door.failed = true; toast(`${door.def.name}的室內模型載入失敗（看主控台）。`, 4); }
}
function leaveInterior() {
  const d = S.place;
  if (!d) return;
  clearDial(); restoreObjective();
  S.place = null;
  d.interior.scene.remove(player.avatar); scene.add(player.avatar);
  player.grid = grid;
  player.distCap = Infinity;
  player.radius = 0.3;
  player.blockers = npc.visible ? [{ x: npcSpot.x, z: npcSpot.z, r: 0.35 }] : [];
  if (d.room?.era === 'past') {
    d.room.setEra('now'); setPast(false);
    if (S.hist === 'past' || S.hist === 'pastDone') S.hist = 'book';
    if (d.room.kind === 'wenxue' && ['past', 'paper', 'letter'].includes(S.wx)) S.wx = 'book';
  }
  $('objDist').hidden = S.wenxue === 'entered';
}
async function goOutside() {
  const d = S.place;
  await travel('椰林大道', async () => {
    leaveInterior();
    // out on the step, back to the door
    player.y = grid.groundAt(d.stand.x, d.stand.z);
    player.spawn(d.stand.x, d.stand.z, 2 * d.stand.x - d.door.x, 2 * d.stand.z - d.door.z);
    atmo.follow(player.x, player.z);
    guide.reset();
    if (S.wx==='clear') danceObjective();
  });
}

// put a floating label over a point of the scene; false when that point is off screen
function placeTag(el, x, y, z) {
  const p = new THREE.Vector3(x, y, z).project(camera);
  if (p.z >= 1 || Math.abs(p.x) >= 1 || Math.abs(p.y) >= 1) return false;
  el.hidden = false;
  el.style.transform = `translate(${(p.x + 1) / 2 * innerWidth}px, ${(1 - p.y) / 2 * innerHeight}px) translate(-50%, -100%)`;
  return true;
}

// ---------- on the way: a line or two about where they are ----------
let hintAt = -Infinity;
function hintTick() {
  if (S.arrived || S.overlay || !$('toast').hidden) return;
  if (clock - hintAt < 6) return;   // one at a time, never stacked
  for (const h of HINTS) {
    if (S.hints.has(h.id)) continue;
    let ok = false;
    if (h.road) {
      const gate = world.places.gate;   // on the boulevard proper, not the street outside the gate
      ok = player.road > 0.5 && (!gate || Math.hypot(player.x - gate.x, player.z - gate.z) >= (h.gate ?? 0));
    }
    else if (h.at) {
      const p = world.places[h.at];
      ok = !!p && Math.hypot(player.x - p.x, player.z - p.z) < h.near && (!h.east || (player.dir?.x ?? 0) > 0.3);
    } else if (h.bell) ok = Math.hypot(player.x - target.x, player.z - target.z) < h.bell;
    if (ok) { S.hints.add(h.id); hintAt = clock; toast(h.text, 5); break; }
  }
}
function render() {
  const now = performance.now();
  if (S.place) {
    renderer.render(S.place.interior.scene, camera);
    if (now - mapAt > 120 || S.overlay === 'map') {
      mapAt = now;
      drawInteriorMap($('minimap'), { interior: S.place.interior, player });
      if (S.overlay === 'map') drawBig();
    }
    if (DEBUG) $('debug').textContent = `x ${player.x.toFixed(1)} y ${player.y.toFixed(2)} z ${player.z.toFixed(1)} · draws ${renderer.info.render.calls}`;
    return;
  }
  if(S.wx!=='clear') guide.updateHud(camera, innerWidth, innerHeight);
  renderer.render(scene, camera);
  if (now - mapAt > 120 || S.overlay === 'map') {
    mapAt = now;
    const opts = { grid, path: guide.arrived ? null : guide.path && guide.nearestOnwards(player), player, target:S.wx==='clear'?null:target, places: world.places, labels: MAP_LABELS };
    drawMap($('minimap'), opts);
    if (S.overlay === 'map') drawBig();
  }
  if (DEBUG) {
    frames++;
    if (now - fpsAt > 500) { fps = Math.round(frames * 1000 / (now - fpsAt)); frames = 0; fpsAt = now; }
    const info = renderer.info.render;
    $('debug').textContent = `${fps} fps · x ${player.x.toFixed(1)} z ${player.z.toFixed(1)} · draws ${info.calls} · tris ${(info.triangles / 1000).toFixed(0)}k`;
  }
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
  last = now;
  if (awards.open || S.screen !== 'play' || S.overlay === 'pause' || S.overlay === 'help') return;
  step(dt);
  render();
}
requestAnimationFrame(frame);

// ---------- keys ----------
function onKey(k, e) {
  if(awards.open){
    if(k==='escape'||k==='j'){e.preventDefault();if(!e.repeat)awards.hide();}
    return;
  }
  if(S.screen==='play' && !S.overlay && k==='j' && !e.repeat){awards.show();return;}
  if(S.overlay==='meeting'){e.preventDefault();if(!e.repeat)meeting.key(k);return;}
  if (S.screen !== 'play') return;
  if (S.overlay === 'travel') { e.preventDefault(); return; }
  if(k==='t' && !e.repeat && canRain() && (!S.overlay || driver)){
    toggleWeather(true);return;
  }
  if (S.overlay === 'talk') {
    if (k === 'escape') { e.preventDefault(); endTalk(); }
    else talkKey(k, e);
    return;
  }
  if (S.overlay === 'stele' && (k === 'e' || k === 'enter' || k === ' ')) { e.preventDefault(); closeOverlay(); return; }
  if (S.overlay === 'puzzle' && k === 'e') { e.preventDefault(); closeOverlay(); return; }
  if (S.overlay === 'shadow' && k !== 'escape') { if (!e.repeat || k !== ' ') shadowGame.key(k) && e.preventDefault(); return; }
  if ((S.overlay === 'letter' || S.overlay === 'clear') && (k === 'e' || k === 'enter')) { e.preventDefault(); closeOverlay(); return; }
  if (k === 'escape') {
    e.preventDefault();
    // the same Esc that just took the mouse lock (and opened the pause) must not close it again
    if (S.overlay === 'pause' && performance.now() - controls.lostAt < 400) return;
    if (S.overlay) closeOverlay(); else openOverlay('pause');
    return;
  }
  if (e.repeat) return;
  if (k === 'p') { S.overlay === 'pause' ? closeOverlay() : (!S.overlay && openOverlay('pause')); }
  else if (k === 'm') { S.overlay === 'map' ? closeOverlay() : (!S.overlay && openOverlay('map')); }
  else if (k === 'h') { S.overlay === 'help' ? closeOverlay() : (!S.overlay && openOverlay('help')); }
  else if (k === 'v' && !S.overlay && !fleet?.riding) { player.setFirstPerson(!player.firstPerson); toast(player.firstPerson ? '第一人稱：滑鼠直接轉視角，按住 Ctrl 叫出游標（再按 V 切回）' : '第三人稱視角', 2.4); }
  else if ((k === 'e' || k === 'enter') && !S.overlay && S.action) act();
  else if (k === 'r' && !S.overlay && S.place?.room) wxPrayer();
  else if (k === ']' && DEBUG) { const p = grid.nearestFree(target.goal.x - 6, target.goal.z - 4); player.x = p.x; player.z = p.z; }
}

// ---------- overlays: pause, help, map ----------
function openOverlay(name) {
  if(S.overlay==='meeting')return;
  if (S.overlay === 'talk' || S.overlay === 'travel') return;
  if(name==='map' && fleet?.riding){
    toast('按 E 下車後即可使用地圖。',2.5);
    return;
  }
  if(name==='pause') {
    prepareMenu();
    $('menuView').disabled=$('menuTeleport').disabled=!!fleet?.riding;
  }
  closeOverlay();
  S.overlay = name;
  controls.enabled=false;
  controls.setMouseLook(false);
  clearDial();
  controls.clear();
  $({ pause: 'pause', help: 'help', map: 'mapView', stele: 'stele', puzzle: 'puzzle', shadow: 'shadow', letter: 'letter', clear: 'clear' }[name]).hidden = false;
  if (name === 'pause') $('runRecord').textContent = record();
  if (name === 'map') {
    $('mapTitle').nextElementSibling.textContent=S.dev?'點地圖傳送，按 M 或點外面關閉':'按 M 或點外面關閉';
    $('bigmap').style.cursor=S.dev?'crosshair':'default';
    $('mapTitle').textContent = S.place ? `${S.place.def.name}（室內）` : '椰林大道一帶';
    $('mapLegend').hidden = !!S.place; $('mapLegendIn').hidden = !S.place;
  }
  if (name === 'map') { S.mapLevel = null; mapJumps(); drawBig(); }
  if (name === 'pause') $('menuResume').focus();
}
function closeOverlay() {
  if (S.overlay === 'talk' || S.overlay === 'travel') return;
  for (const id of ['pause', 'help', 'mapView', 'stele', 'puzzle', 'shadow', 'letter', 'clear']) $(id).hidden = true;
  const was = S.overlay;
  S.overlay = null;
  if (was === 'shadow') shadowGame.close();
  if (was === 'letter') letterClosed();
  last = performance.now();
}
$('btnPause').addEventListener('click', () => openOverlay('pause'));
$('btnHelp').addEventListener('click', () => openOverlay('help'));
$('btnMap').addEventListener('click', () => openOverlay('map'));
$('minimap').addEventListener('click', () => openOverlay('map'));
$('mapView').addEventListener('click', e => { if (e.target === $('mapView')) closeOverlay(); });   // outside the panel
$('menuTeleport').addEventListener('click', () => openOverlay('map'));

// ---------- teleport: click the big map, or one of the quick jumps above it ----------
function drawBig() {
  if (S.place) drawInteriorMap($('bigmap'), { interior: S.place.interior, player, big: true, level: S.mapLevel });
  else drawMap($('bigmap'), { grid, path: guide.arrived ? null : guide.path && guide.nearestOnwards(player), player, target:S.wx==='clear'?null:target, places: world.places, labels: MAP_LABELS, big: true });
}
// on campus: stand at (x, z), facing (lookX, lookZ) if given
function jumpCampus(x, z, lookX, lookZ) {
  player.y = grid.groundAt(x, z);
  if (lookX == null) { const f = player.face; lookX = x + Math.sin(f); lookZ = z + Math.cos(f); }
  player.spawn(x, z, lookX, lookZ);
  atmo.follow(player.x, player.z);
  guide.reset();
  if(S.wx==='clear') silenceGuide();
}
function mapJumps() {
  const box = $('mapJump');
  box.innerHTML = '';
  const add = (label, fn, on = false) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = label;
    if (on) b.classList.add('on');
    b.addEventListener('click', e => { e.stopPropagation(); fn(); });
    box.append(b);
  };
  if(!S.dev){
    if(S.place && curRoom()?.era!=='past'){
      const I=S.place.interior,level=S.mapLevel??I.levelOf(player.y);
      for(const lv of I.def.levels)add('看'+lv.name,()=>{S.mapLevel=lv;mapJumps();drawBig();},lv===level);
    }
    return;
  }
  const sep = () => { const i = document.createElement('span'); i.className = 'sep'; box.append(i); };
  if (S.place) {
    const I = S.place.interior, cur = S.mapLevel ?? I.levelOf(player.y);
    if (curRoom()?.kind === 'wenxue') {
      const r = curRoom();
      if (r.era === 'past') return;   // shut in 108 (or the ending): no jumps
    }
    const jumpBook = () => {
      const b=bl(HISTORY.book.at), p=I.grid.nearestFree(b.x+.6,b.z+1,player.radius,3,HISTORY.floor+.2);
      player.y=HISTORY.floor+.1;
      player.spawn(p.x,p.z,b.x,b.z);closeOverlay();
    };
    // in his time there is only the reading room upstairs
    if (curRoom()?.era === 'past') {
      if (histRoom()?.book.group.visible) add('奇跡典籍',jumpBook);
      if ((canPray() || S.wx==='clear') && histRoom()) {
        const st=histRoom().stack;
        if (S.wx==='clear') add('女學生旁的書架',()=>{
          const a=histRoom().womanPos,p=I.grid.nearestFree(a.x+.88,a.z,player.radius,2,HISTORY.floor+.2);
          player.y=HISTORY.floor;player.spawn(p.x,p.z,a.x,a.z+.4);closeOverlay();
        });
        add(st.progress===1?'扶起的書架':'倒下的書架',()=>{
          const a=st.at, p=I.grid.nearestFree(a.x,a.z+1.95,player.radius,3,HISTORY.floor+.2);
          player.y=HISTORY.floor+.1;player.spawn(p.x,p.z,a.x,a.z);closeOverlay();
        });
      }
      return;
    }
    for (const lv of I.def.levels) add(`看${lv.name}`, () => { S.mapLevel = lv; mapJumps(); drawBig(); }, lv === cur);
    sep();
    add('室內門口', () => {
      const sp = bl(I.def.inside.spawn), lk = bl(I.def.inside.look);
      player.y = I.def.inside.floor + 0.1;
      player.spawn(sp.x, sp.z, lk.x, lk.z);
      closeOverlay();
    });
    if (curRoom()?.kind === 'wenxue') {
      const r = curRoom();
      add('108', () => { const p = bl([20.5, 185.6]); player.y = WENXUE.room.floor + 0.1; player.spawn(p.x, p.z, p.x + 1, p.z); closeOverlay(); });
      if (S.wx) add('學長', () => {
        const sp = r.senior.position, p = I.grid.nearestFree(sp.x, sp.z + 1.4, player.radius, 3, r.floorY + 0.2);
        player.y = I.grid.groundAt(p.x, p.z, r.floorY + 0.2);
        player.spawn(p.x, p.z, sp.x, sp.z);
        closeOverlay();
      });
    } else if (histRoom()?.senior.visible && S.hist) add('學長', () => {
      const sp = curRoom().senior.position, p = I.grid.nearestFree(sp.x, sp.z + 1.6, player.radius, 3, HISTORY.floor + 0.2);
      player.y = HISTORY.floor + 0.1;
      player.spawn(p.x, p.z, sp.x, sp.z);
      closeOverlay();
    });
    if (histRoom()?.book.group.visible) add('奇跡典籍',jumpBook);
    if (S.place.def.id === WENCHANG?.door && I.wenchang && S.hist === 'back') add(WENCHANG.name, () => {
      player.y = WENCHANG.floor + 0.1;
      player.spawn(I.wenchang.x, I.wenchang.z + 1.4, I.wenchang.x, I.wenchang.z);
      closeOverlay();
    });
    add('回到室外', () => { closeOverlay(); goOutside(); });
  } else {
    if(S.wx==='clear' && fleet) fleet.cars.forEach((car,i)=>add(i?'二號車・阿颱':'一號車・阿風',()=>{
      const p=car.localToWorld(new THREE.Vector3(-1.85,0,0));
      closeOverlay();jumpCampus(p.x,p.z,car.position.x,car.position.z);
    }));
    add('校門', () => { closeOverlay(); spawnAtGate(); });
    add(S.wx==='clear'?'傅鐘':'傅鐘（學長）', () => { closeOverlay(); jumpCampus(talkGoal.x, talkGoal.z, npc.position.x, npc.position.z); });
    for (const d of doors) {
      sep();
      if (reveal && d === reveal.door && S.wenxue === 'locked') {
        add(`${d.def.name}拼圖框`, () => { closeOverlay(); jumpCampus(reveal.spot.x, reveal.spot.z, reveal.board.x, reveal.board.z); });
        continue;
      }
      add(`${d.def.name}門口`, () => { closeOverlay(); jumpCampus(d.stand.x, d.stand.z, d.door.x, d.door.z); });
      add(`直接進${d.def.name}`, () => { closeOverlay(); jumpCampus(d.stand.x, d.stand.z, d.door.x, d.door.z); goInside(d); });
    }
  }
}
$('bigmap').addEventListener('click', e => {
  e.stopPropagation();
  if(!S.dev || S.overlay!=='map') return;
  const cv = $('bigmap'), r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
  if (S.place) {
    const at = cv.mapAt?.(px, py);
    if (!at) return;
    if (curRoom()?.kind === 'wenxue' && curRoom().era === 'past') { toast(WX.stuck, 2); return; }
    if (curRoom()?.era === 'past' && Math.abs(at.level.y - HISTORY.floor) > 1) { toast(HIST.lockedDoor, 2); return; }
    const g = S.place.interior.grid, ref = at.level.y + 0.3;
    const p = g.nearestFree(at.x, at.z, player.radius, 1.5, ref);
    const y = g.groundAt(p.x, p.z, ref);
    if (histRoom()?.gate.restricted(p.x,p.z,y)) {
      toast(histRoom().era==='past' ? HIST.lockedDoor : '先到二樓閱覽室中央打開玻璃門。', 2.5);return;
    }
    if (!g.free(p.x, p.z, player.radius, ref) || Math.abs(y - at.level.y) > 1.3) { toast('那裡站不了（牆裡、沒做內部的房間或樓層外），換個點試試。', 2.5); return; }
    player.y = y;
    player.spawn(p.x, p.z, p.x + Math.sin(player.face), p.z + Math.cos(player.face));
    closeOverlay();
    toast(`${S.place.def.name} · ${at.level.name}`, 1.8);
  } else {
    // the same fit as guide.js drawMap: the campus map is one pixel per metre
    const img = grid.mapImage, k = Math.min(cv.clientWidth / img.width, cv.clientHeight / img.height);
    const ox = (cv.clientWidth - img.width * k) / 2, oy = (cv.clientHeight - img.height * k) / 2;
    const x = AREA.x0 + (px - ox) / k, z = AREA.z0 + (py - oy) / k;

    const p = grid.nearestFree(x, z, 0.3, 4);
    if (!grid.free(p.x, p.z, 0.3)) { toast('那裡站不了（建築裡或範圍外），換個點試試。', 2.5); return; }
    closeOverlay();
    jumpCampus(p.x, p.z);
  }
});
$('helpClose').addEventListener('click', () => closeOverlay());
$('menuResume').addEventListener('click', () => closeOverlay());
$('menuHelp').addEventListener('click', () => openOverlay('help'));
$('menuRestart').addEventListener('click', () => { closeOverlay(); resetRun(); });
$('menuView').addEventListener('click', () => { player.setFirstPerson(!player.firstPerson); closeOverlay(); });
$('menuHome').addEventListener('click', () => goHome());
$('menuClearKey').addEventListener('click', () => { clearKey(); $('keyInput').value = ''; $('keyRemember').checked = false; toast('已清除這個瀏覽器存的金鑰。'); goHome(); });
document.querySelectorAll('[data-quality]').forEach(b => b.addEventListener('click', () => applyQuality(b.dataset.quality)));
$('touchTalk').addEventListener('click', () => act());
$('steleTitle').textContent = STELE.title;
$('steleText').innerHTML = STELE.lines.map(escapeHtml).join('<br>');
$('steleSign').textContent = STELE.sign;
$('steleClose').addEventListener('click', () => closeOverlay());
function act() {
  if(S.overlay)return;
  if(S.action==='meeting' && S.moon){
    S.overlay='meeting';
    player.speed=0;
    player.running=false;
    controls.clear();controls.enabled=false;controls.setMouseLook(false);
    $('hud').hidden=true;
    setAction(null,null);
    syncMusic();meeting.open();return;
  }
  if(S.action==='boardCar') return boardTruck();
  if(S.action==='exitCar') return getOff();
  if (S.action === 'read') openStele();
  else if (S.action === 'talk') openTalk();
  else if (S.action === 'enter' && S.door) goInside(S.door);
  else if (S.action === 'exit' && S.place) goOutside();
  else if (S.action === 'puzzle' && reveal) openPuzzle();
  else if (S.action === 'wenchang') takeWenchang();
  else if (S.action === 'book') openBook();
  else if (S.action === 'glass') {
    const gate=histRoom()?.gate;
    if (gate?.near(player)) gate.open=true;
  }
  else if (S.action === 'stack') toast(stackHint, 5);
  else if (S.action === 'photo') {
    S.hasPhoto=true;
    histRoom().stack.photo.visible=false;
    keepsake('椰林大道上的舞會', [], '照片背面寫著「下一拍，換你牽我的手。」', '收好照片',true);
  }
  else if (S.action === 'dance') talkDancer();
  else if (S.action === 'card') readCard();
  else if (S.action === 'woman') toast(curRoom()?.womanState === 'seat' ? HIST.womanSeat : HIST.womanBusy, 3.5);
  else if (S.action === 'prayer') { /* held, not pressed: see touchTalk's pointer events and R */ }
  else if (S.action === 'wxbook') openWxBook();
  else if (S.action === 'poster' || S.action === 'garden') openShadow(S.action);
  else if (S.action === 'wall') wallAction();
  else if (S.action === 'busy') toast(WX.seniorBusy, 3);
}
$('jigClose').addEventListener('click', () => closeOverlay());
// close up on the plaque; reading it is half the errand
function openStele() {
  openOverlay('stele');
  if (S.quest === 'given') {
    S.quest = 'read';
    setObjective(QUEST.read.title, QUEST.read.sub);
    setGoal(talkGoal, TARGET.arrive);
  }
}
// this walk, for the people watching a playtest: how long, how much running
function record() {
  const mmss = s => `${Math.floor(s / 60)} 分 ${String(Math.round(s % 60)).padStart(2, '0')} 秒`;
  if (!run) return '';
  if (!run.arrived) return `出發後 ${mmss(clock - run.t0)}，還沒走到傅鐘。`;
  const a = run.arrived;
  return `這一趟：校門到學長 ${mmss(a.secs)}，其中跑了 ${Math.round(a.ran)} 秒，走了 ${Math.round(a.walked)} m。`;
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && S.screen === 'play' && !S.overlay) openOverlay('pause');
});

// ---------- the talk ----------
let talkNode = null, typing = null, abort = null, favorAsked = false;
let talkLook = false;   // upstairs in his time: the camera is on her while he talks about her
// who the talk is with: the 學長 at the bell, or (upstairs in the 校史館) the one in the reading room
function talkWho() {
  const room = curRoom();
  if (room) {
    const s = room.senior.position, G = S.place.interior.grid, F = room.floorY ?? HISTORY.floor;
    // they stay where they are, unless that is too far or too close
    let dx = player.x - s.x, dz = player.z - s.z;
    const d = Math.hypot(dx, dz) || 1;
    const want = Math.min(1.9, Math.max(1.3, d));
    const goal = G.nearestFree(s.x + dx / d * want, s.z + dz / d * want, player.radius, 2, F + 0.2);
    return { npc: room.senior, goal, grid: G, y: F + 0.2, inside: true, room };
  }
  return { npc, goal: talkGoal, grid, y: undefined, inside: false };
}
// his three lines about the old library: one at random first, the others if they ask
const HFACTS = [{ id: 'h1929', label: '這棟樓是什麼時候蓋的？' }, { id: 'hAdd', label: '這棟樓後來有改過嗎？' }, { id: 'hMove', label: '這裡以前就是圖書館嗎？' }];
// where a talk picks up, by how far the errand has got
const OPENING = { none: 'start', given: 'remind', read: 'answer', done: 'menu' };
function openTalk() {
  if (S.overlay) return;
  S.overlay = 'talk';
  controls.clear();
  $('talkPrompt').hidden = true; $('touchTalk').hidden = true;
  // step into the spot in front of him and face him; the camera eases into a shot over the
  // player's shoulder (wherever they walked up from, he is then framed the same way)
  const who = talkWho(), g = who.goal, him = who.npc;
  if (Math.hypot(player.x - g.x, player.z - g.z) > 0.6) {
    player.x = g.x; player.z = g.z; player.y = who.grid.groundAt(g.x, g.z, who.y);
  }
  player.face = Math.atan2(him.position.x - player.x, him.position.z - player.z);
  player.avatar.position.set(player.x, player.y, player.z);
  player.avatar.rotation.y = player.face;
  animatePerson(player.avatar, 0, 0, 0);
  talkLook = false;
  player.shot = talkShot(who);
  $('tutorial').hidden = true;
  $('talk').hidden = false;
  $('talk').classList.toggle('ai', S.entry === 'ai' && !who.inside);
  $('talkName').textContent = NPC.name;
  $('talkEra').textContent = who.room?.era === 'past' ? HIST.era : NPC.era;
  $('talkChoices').innerHTML = '';
  if (who.inside) {
    // upstairs it is always the script: it moves the story (the book, his time, the 文昌位)
    $('talkBadge').textContent = '劇本對話 · 史實以史料卡為準';
    $('talkLog').innerHTML = ''; $('talkCards').innerHTML = '';
    $('talkForm').hidden = true;
    if (who.room.kind === 'wenxue') { showNode(wxNode()); return; }
    const past = who.room.era === 'past';
    if (past) showNode(S.hist === 'pastDone' ? 'pAgain' : 'p1');
    else if (S.hist === 'go') {
      addLine('npc', S.heard.size ? '還想聽？' : '你來啦！這裡我可熟了，以前天天泡在這。');
      const left = HFACTS.filter(f => !S.heard.has(f.id));
      showNode(left.length ? left[Math.floor(Math.random() * left.length)].id : 'hOffer');
    } else if (S.hist === 'book' || S.hist === 'pastDone') showNode('hBook');
    else showNode('hEnd');
    return;
  }
  if (S.entry === 'ai') {
    // the AI talk carries on where it left off; the errand's question is scripted, so the answer
    // can be checked
    $('talkBadge').textContent = 'AI 角色 · 由 Claude 即時生成，可能出錯；史實以史料卡為準';
    if (!$('talkLog').childElementCount) {
      for (const id of ['origin', 'count']) addCard(id, false);
      addLine('npc', NPC.opener);
    }
    if (chat?.full) addLine('sys', `這次對話已經 ${MAX_TURNS} 輪了，為了不讓你的金鑰一直計費，先停在這裡。`);
    if (S.quest === 'given' || S.quest === 'read') showNode(OPENING[S.quest]);
    else talkInput(true);
  } else {
    $('talkBadge').textContent = '劇本對話 · 史實以史料卡為準';
    $('talkLog').innerHTML = ''; $('talkCards').innerHTML = '';
    $('talkForm').hidden = true;
    showNode(OPENING[S.quest]);
  }
}
// the AI talk's text box: hidden while a scripted question waits for a choice
function talkInput(on) {
  $('talkForm').hidden = !on;
  if (on) setTimeout(() => { if (!$('talk').hidden) $('talkInput').focus(); }, 50);
}
// Behind the player's right shoulder, far enough that he fits in the space above the dialogue
// panel (step() slides the picture up into that space). Of a few nearby spots, the one with a
// clear line to him and the least palm, bush or wall in the near part of the view.
function talkShot(who = talkWho()) {
  const n = who.npc.position, g = who.goal, grid = who.grid, Y = who.y;
  const base = Math.atan2(g.x - n.x, g.z - n.z);   // from him toward the spot in front of him
  const sees = (x, z) => {
    const D = Math.hypot(n.x - x, n.z - z);
    for (let s = 0.5; s < D - 0.6; s += 0.4) {
      if (!grid.free(x + (n.x - x) * s / D, z + (n.z - z) * s / D, 0.05, Y)) return false;
    }
    return true;
  };
  const clutter = (x, z) => {
    let fx = n.x - x, fz = n.z - z;
    const D = Math.hypot(fx, fz); fx /= D; fz /= D;
    let c = 0;
    for (const t of [0.5, 0.9, 1.4, 2.0, 2.7]) {
      for (const f of [-0.9, -0.6, -0.3, 0, 0.3, 0.6, 0.9]) {
        if (!grid.free(x + fx * t - fz * f * t, z + fz * t + fx * f * t, 0.05, Y)) c += 1 / t;
      }
    }
    return c;
  };
  let best = null;
  for (const turn of [0, 0.3, -0.3, 0.6, -0.6]) {
    const ux = Math.sin(base + turn), uz = Math.cos(base + turn);
    for (const d of who.inside ? [3.0, 2.5] : [4.3, 3.7]) {
      for (const side of [0.8, -0.8, 0.4, -0.4]) {
        const x = n.x + ux * d + uz * side, z = n.z + uz * d - ux * side;
        if (!grid.free(x, z, 0.3, Y) || !sees(x, z)) continue;
        const score = clutter(x, z) + Math.abs(turn) * 2 + (side < 0 ? 0.3 : 0) + (d < 4 ? 0.2 : 0);
        if (!best || score < best.score) best = { x, z, score };
      }
    }
  }
  const at = best ?? { x: n.x + Math.sin(base) * 3, z: n.z + Math.cos(base) * 3 };
  const y = n.y;
  return {
    pos: new THREE.Vector3(at.x, Math.max(y, grid.groundAt(at.x, at.z, Y)) + 1.85, at.z),
    look: new THREE.Vector3(n.x, y + 0.95, n.z),
    face: new THREE.Vector3(n.x, y + 1.5, n.z),
  };
}
// over his shoulder, toward her (stepInside keeps the camera on her as she moves)
function lookAtHer() {
  const room = curRoom();
  if (!room || talkLook) return;
  talkLook = true;
  const s = room.senior.position, w = room.womanPos;
  const dx = w.x - s.x, dz = w.z - s.z, d = Math.hypot(dx, dz) || 1;
  player.avatar.visible = false;   // they would stand in the way of the shot
  player.shot = {
    pos: new THREE.Vector3(s.x - dx / d * 1.5 + dz / d * 0.8, s.y + 2.45, s.z - dz / d * 1.5 - dx / d * 0.8),
    look: new THREE.Vector3(w.x, w.y + 1.0, w.z),
    face: new THREE.Vector3(w.x, w.y + 1.2, w.z),
  };
}
function stopTalk() {
  if(driver){
    driver=false;
    dancerPortrait(false);
    $('talkLog').parentElement.style.gridColumn='';
    $('talkCards').hidden=false;
    $('talkName').textContent=NPC.name;
  }
  if(withDancer){
    withDancer=false; dancerPortrait(false);
    $('talkLog').parentElement.style.gridColumn='';
    $('talkCards').hidden=false;
    $('talkCards').replaceChildren();
  }
  $('talkSend').disabled=false;
  abort?.abort(); abort = null;
  if (player) player.avatar.visible = !player.firstPerson;
  if (player) { player.shot = null; player.talkCam = null; player.placeCamera(0); }
  if (S.tutorial >= 0 && S.tutorial < TUTORIAL.length) $('tutorial').hidden = false;
  clearInterval(typing?.timer); typing = null;
  $('talk').hidden = true;
  if (S.overlay === 'talk') S.overlay = null;
}
function endTalk() {
  if(driver){
    stopTalk();controls.clear();canvas.focus();
    controls.enabled=fleet.driving;
    toast(fleet.driving?'阿颱「可以啊，換你開！我坐副駕。」　W 前進，按住 Shift 從 100 加速到 150 km/h，放開就會減速。'
      :fleet.second && fleet.mode==='return'?'阿颱「換我來，咱們慢慢跟上阿風！」'
      :'按 E 下車。',5);
    return;
  }
  if(withDancer){stopTalk();canvas.focus();return;}
  // Esc in the ending: skip to the end of it
  if (S.wx === 'cut' && S.overlay === 'talk') { stopTalk(); talkLook = false; setWx('thanks'); return; }
  // leaving before he could ask his favour: he calls them back, once
  if (S.overlay === 'talk' && !S.place && S.quest === 'none' && !favorAsked && stele) {
    abort?.abort();
    showNode('favor');
    return;
  }
  stopTalk();
  talkLook = false;
  last = performance.now();
  canvas.focus();
  if (S.place) return;
  if (S.quest === 'none') {
    if (stele) setQuest('given');   // heard the favour, or walked off twice: the errand is on
    else { S.talked = true; setObjective(QUEST.done.title, QUEST.done.sub); }   // a model without the 碑文: straight on
  }
}
// the errand moves on: objective, arrows, cards, and (AI talk) what Claude is told happened
function setQuest(stage) {
  if (S.quest === stage) return;
  S.quest = stage;
  if (stage === 'given') {
    setObjective(QUEST.given.title, QUEST.given.sub);
    if (steleSpot) setGoal(steleSpot, 1.4);
  } else if (stage === 'done') {
    S.talked = true;
    chat?.note(QUEST.aiAnswer, SCRIPT.right.text + SCRIPT.piece.text + SCRIPT.half.text);
    if (!reveal) { guide.arrived = true; setObjective(QUEST.done.title, QUEST.done.sub); toast('任務完成！碑上寫的是「沉思」。', 4); return; }
    // his thank-you: the corner of the photo the 文學院's frame is missing
    const k = keyFrom('senior');
    reveal.jig.give(k.piece);
    toast(PUZZLE.got(k.name), 4.5);
    if (S.wenxue === 'locked' && !boardWhenReady()) {
      // the other corner is at the 文昌位 in the 校史館: to its door
      const d = wenchangDoor();
      setObjective(QUEST.piece.title, QUEST.piece.sub);
      if (d) { pointTo(d.door, '校史館'); setGoal(grid.nearestFree(d.stand.x, d.stand.z, 0.3), 1.6); }
    }
  }
}
$('talkClose').addEventListener('click', endTalk);
$('talkLog').addEventListener('click', () => typing?.finish());

function addLine(who, text) {
  const div = document.createElement('div');
  div.className = `line ${who}`;
  div.textContent = text;
  $('talkLog').append(div);
  $('talkLog').scrollTop = $('talkLog').scrollHeight;
  return div;
}
function addCard(id, highlight = true) {
  const c = CARDS[id];
  if (!c || $('talkCards').querySelector(`[data-card="${id}"]`)) {
    if (highlight) $('talkCards').querySelector(`[data-card="${id}"]`)?.classList.add('flash');
    return;
  }
  const el = document.createElement('article');
  el.className = 'card' + (highlight ? ' flash' : '');
  el.dataset.card = id;
  el.innerHTML = `<h4>史料卡 · ${escapeHtml(c.title)}</h4><p>${escapeHtml(c.text)}</p><small>出處：${escapeHtml(c.source)}</small>`;
  $('talkCards').append(el);
}

// scripted: one node at a time, typed out, then its choices
function showNode(id) {
  const node = SCRIPT[id];
  talkNode = id;
  if (HFACTS.some(f => f.id === id)) S.heard.add(id);
  // in his time: the camera turns to her; one line has her get up and go
  if (node.look === 'woman' && curRoom()?.era === 'past') lookAtHer();
  if (node.woman === 'leave') curRoom()?.leave();
  if (id === 'favor') { favorAsked = true; chat?.note(QUEST.aiFavor, node.text); }
  $('talkName').textContent = node.who ?? NPC.name;
  if (S.entry === 'ai') talkInput(false);
  $('talkChoices').innerHTML = '';
  const div = addLine('npc', '');
  clearInterval(typing?.timer);
  let i = 0;
  const log = $('talkLog');
  const finish = () => {
    clearInterval(typing?.timer); typing = null;
    div.textContent = node.text;
    log.scrollTop = log.scrollHeight;
    if (node.card) addCard(node.card);
    if (node.quest) setQuest(node.quest);
    if (typeof node.hist === 'string') setHist(node.hist);
    showChoices(node);
  };
  typing = { finish, timer: setInterval(() => { i += 2; div.textContent = node.text.slice(0, i); log.scrollTop = log.scrollHeight; if (i >= node.text.length) finish(); }, 28) };
}
function showChoices(node) {
  const box = $('talkChoices');
  box.innerHTML = '';
  // in the AI talk, a scripted exchange hands back to the text box once the errand is settled
  if (S.entry === 'ai' && (talkNode === 'half' || talkNode === 'remind')) { talkInput(true); return; }
  const list = node.end ? [{ label: '結束對話', end: true }]
    : node.hist === true ? [...HFACTS.filter(f => !S.heard.has(f.id)).map(f => ({ label: f.label, next: f.id })), { label: '嗯。然後呢？', next: 'hOffer' }]
      : node.choices.filter(c => !c.when || c.when === S.quest);
  list.forEach((c, n) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = `<kbd>${n + 1}</kbd> ${escapeHtml(c.label)}`;
    b.addEventListener('click', () => choose(c));
    box.append(b);
  });
}
function choose(c) {
  if(driver && c.ride){ driverReply(c);return; }
  if(withDancer && c.dance){dancerReply(c);return;}
  if (c.quest) setQuest(c.quest);
  if (c.hist) setHist(c.hist);
  if (c.wx) {
    // the 文學院: the talk closes first, then the story moves (some moves start a scene of their own)
    if (c.end) { stopTalk(); talkLook = false; last = performance.now(); canvas.focus(); }
    setWx(c.wx);
    if (c.end) return;
  }
  if (c.end) { endTalk(); return; }
  addLine('me', c.label);
  // her answer upstairs: what she says depends on whether she found the letter
  if (c.next === 'c3' && S.wxEgg) { showNode('c3e'); return; }
  // the way out asks the favour first, and points to the next stop once it is done
  showNode(c.next === 'onward' ? (S.quest === 'done' || !stele ? 'next' : S.quest === 'none' ? 'favor' : 'remind') : c.next);
}
function talkKey(k, e) {
  if (typing && (k === ' ' || k === 'enter' || k === 'e' || /^[1-9]$/.test(k))) { e.preventDefault(); typing.finish(); return; }
  if (/^[1-9]$/.test(k)) {
    const b = $('talkChoices').querySelectorAll('button')[Number(k) - 1];
    if (b) { e.preventDefault(); b.click(); }
  }
}

// AI: the player types, the 學長 answers as it streams in
$('talkForm').addEventListener('submit', async e => {
  e.preventDefault();
  const input = $('talkInput');
  const text = input.value.trim();
  const active=withDancer?dancerChat:chat;
  if (!text || !active || abort) return;
  if (active.full) { addLine('sys', `這次對話已經 ${MAX_TURNS} 輪了，先停在這裡。`); return; }
  input.value = '';
  const mine = addLine('me', text);
  const div = addLine('npc pending', '');
  div.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>';
  const request=abort = new AbortController();
  $('talkSend').disabled = true;
  let got = '';
  try {
    if(active===dancerChat){
      const state={new:'尚未委託',memory:'已談起往日舞會',offered:'已提起照片，等玩家答覆',asked:'玩家已答應幫忙',done:'已收到照片並道謝'}[S.dance];
      active.system=(await persona)+'\n進度為「'+state+'」。'+(S.hasPhoto && S.dance!=='done'?'玩家已拾得照片，尚未交給你。':'');
      if(request.signal.aborted)return;
    }
    const r = await active.send(text, {
      signal: request.signal,
      onText: d => { got += d; div.classList.remove('pending'); div.textContent = got; $('talkLog').scrollTop = $('talkLog').scrollHeight; },
    });
    // walked off before he answered: Claude never got that line, so the log forgets it too
    if (r.stop === 'aborted') { mine.remove(); div.remove(); return; }
    div.classList.remove('pending');
    if (r.stop === 'refusal') {
      div.textContent = got || '（對方想了想，沒有回答。換個話題吧。）';
    } else {
      div.textContent = r.text || got;
      if (r.stop === 'max_tokens') div.textContent += '……';
    }
    // he points at the cards: light them up
    if (/旁邊那張|史料卡/.test(div.textContent)) $('talkCards').querySelectorAll('.card').forEach(c => { c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash'); });
  } catch (err) {
    div.remove();
    if(!request.signal.aborted) addLine('sys', err.message);
  } finally {
    if(abort!==request)return;
    abort = null;
    $('talkSend').disabled = false;
    if (!$('talk').hidden) input.focus();
  }
});
$('talkInput').addEventListener('keydown', e => {
  if (e.key === 'Escape') { e.preventDefault(); endTalk(); }
});

// ---------- debug hooks (?debug) ----------
if (DEBUG) {
  window.__game = {
    get fleet(){return fleet;},checkpoint, S, ready, start, goHome, openTalk, endTalk,
    get player() { return player; }, get guide() { return guide; }, get world() { return world; }, get chat() { return chat; },
    get camera() { return camera; }, get renderer() { return renderer; }, get scene() { return scene; },
    get spots() { return { npc: npcSpot, talk: talkGoal, stele, steleSpot }; }, get run() { return run; }, record, act,
    teleport(x, z, y) { if (y != null) player.y = y; const p = player.grid.nearestFree(x, z, 0.3, 30, player.y); player.x = p.x; player.z = p.z; player.y = player.grid.groundAt(p.x, p.z, player.y); },
    get doors() { return doors; }, goInside, goOutside,
    get reveal() { return reveal; }, openPuzzle, buildWenxue, setQuest, takeWenchang,
    get room() { return curRoom(); }, setHist, openBook, get talkLook() { return talkLook; },
    get wx() { return wxRoom(); }, setWx, wxPrayer, openWxBook, openShadow, wonShadow, wallAction, shadowGame, get doorJig() { return doorJig; }, showNode, choose,
    // advance n frames of 1/30 s without waiting for the screen (a background tab draws nothing)
    step(n = 1, dt = 1 / 30, draw = true) { for (let i = 0; i < n; i++) step(dt); if (draw) render(); },
    keys: k => controls.keys,
  };
}
