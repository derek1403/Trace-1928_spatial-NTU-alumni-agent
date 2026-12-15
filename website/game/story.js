import {content} from './content.js';
export const GAME = {
  title: '尋跡 1928 · 椰林大道',
  version: '原型 v0.4.2',
};

// Where the player starts: on the approach road just outside the main gate, facing campus.
// Coordinates are metres in the GLB frame (x east, z south). The game nudges the point to the
// nearest free spot if a re-export ever puts something on it.
export const SPAWN = { x: -18, z: 44 };

export const TARGET = {
  id: 'fubell',
  name: '傅鐘',
  npcOffset: { x: 1.9, z: -5.4 },  // where the 學長 stands, from the bell's centre (north side, facing the boulevard)
  standOff: 2.6,      // the route ends this far in front of him, so the bell is behind him in the shot
  arrive: 2.2,        // metres from that spot that count as "arrived"
  talk: 4.6,          // how close to the 學長 the player must be to talk
};

export const MAP_LABELS = [
  { key: 'gate', text: '校門' },
  { key: 'fubell', text: '傅鐘' },
  { key: 'wenxue', text: '文學院' },
  { key: 'oldlib', text: '舊總圖（校史館）' },
  { key: 'mainlib', text: '總圖' },
];

// ---------- tutorial ----------
// Each step finishes on its own when the player does the thing; `touch` is the wording on phones.
export const TUTORIAL = [
  { id: 'move', title: '走走看', text: '按 <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd>（或方向鍵）移動。',
    touch: '用左下角的搖桿移動。' },
  { id: 'look', title: '轉頭看看', text: '按住滑鼠拖曳，轉動視角。滾輪可以拉近拉遠。',
    touch: '在螢幕右半邊拖曳，轉動視角。' },
  { id: 'run', title: '跑起來', text: '走路時按住 <kbd>Shift</kbd> 就會跑。走在馬路上更快。',
    touch: '把搖桿推到底就會跑。走在馬路上更快。' },
  { id: 'follow', title: '往傅鐘走', text: '跟著地上的金色箭頭和遠方的光柱走。按 <kbd>M</kbd> 看大地圖。',
    touch: '跟著地上的金色箭頭和遠方的光柱走。點右上角的地圖可以放大。' },
];


export const CARDS={...content.bell,...content.library};
export const SCRIPT={...content.bellTalk,...content.libTalk,...content.litTalk};
export const NPC={...content.profile,opener:SCRIPT.start.text};
const facts=Object.values(content.bell).filter(c=>c.forAI!==false).map(c=>'- '+c.text+'（'+c.source+'）').join('\n');
export const AI_SYSTEM=[
  content.senior.replace('{{opener}}',()=>NPC.opener),content.rules,
  '## 傅鐘史料（仍須遵守角色年代與證據限制）',facts
].join('\n\n');
export const QUEST=content.tasks;
export const {STELE,HINTS,HIST,PRAYER}=content.campus;
const {PUZZLE:p,WX:w}=content.campus;
export const PUZZLE={...p,got:name=>p.got.replace('{name}',()=>name)};
export const WX={...w,gotPiece:n=>w.gotPiece.replace('{n}',()=>String(n))};
