// 「猶豫的影子」的畫面：一張 2D 小地圖畫在 canvas 上（規則在 shadow-core.js）。
//
// 文學院主線裡有兩關：公佈欄上學長當年的海報、中庭花園。每關過了給一塊「門」的拼圖。
// 只借「走 N 步後，過去的自己照你的步子走一遍，碰到就失敗」這個機制；畫面、名稱、關卡都是自己的：
// 追上來的是學長「當年的猶豫」（一個舊照片色的影子），終點是綠色檯燈（海報）或一叢杜鵑（花園）。
//
// 操作：← → 走、↑ ↓ 爬書梯、空白鍵原地等一步、Backspace 或「重來」重來、Esc 離開。
import { parseLevel, initial, step, solid } from './shadow-core.js';

const ARROW = { left: '←', right: '→', up: '↑', down: '↓', wait: '·' };
const KEYS = {
  arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down', ' ': 'wait',
};
// each level's look: paper and ink for the poster, leaves and earth for the garden
const THEMES = {
  poster: { bg: '#efe3c6', grain: 'rgba(120,90,40,.07)', wall: '#6d4a2c', wallTop: '#8a6239', books: true, ink: '#3b2a1c', ladder: '#9a6b3a' },
  garden: { bg: '#dfe9d3', grain: 'rgba(60,90,40,.07)', wall: '#7b6a55', wallTop: '#5f8a4a', books: false, ink: '#2f3a26', ladder: '#8a6a44' },
};

export class ShadowGame {
  // els: { canvas, queue, status, title, rules }; onWin(level) once per level
  constructor(els, { onWin, onFail, onClose } = {}) {
    Object.assign(this, { els, onWin, onFail, onClose });
    this.L = null; this.st = null; this.anim = 0;
    this.raf = 0;
  }
  open(def) {
    this.def = def;
    this.L = parseLevel(def);
    this.theme = THEMES[def.theme] ?? THEMES.poster;
    this.els.title.textContent = def.title;
    this.els.rules.innerHTML = def.rules.map(r => `<li>${r}</li>`).join('');
    this.restart();
    this.draw();
  }
  restart() {
    this.st = initial(this.L);
    this.prev = null;
    this.flash = 0;
    this.status(`走 ${this.L.delay} 步之後，${this.def.shadowName}會從起點出現，照你走過的路追上來。`);
    this.draw();
  }
  status(t, cls = '') { this.els.status.textContent = t; this.els.status.className = `sh-status ${cls}`; }
  key(k) {
    if (k === 'backspace') { this.restart(); return true; }
    const m = KEYS[k];
    if (!m || !this.st) return false;
    if (this.st.over) { if (m === 'wait') this.restart(); return true; }
    const n = step(this.L, this.st, m);
    if (!n) { this.bump = performance.now(); this.draw(); return true; }
    this.prev = this.st; this.st = n; this.movedAt = performance.now();
    if (n.over === 'caught') {
      this.status(`被${this.def.shadowName}追上了。按空白鍵或「重來」再試一次。`, 'bad');
      this.onFail?.(this.def);
    } else if (n.over === 'lit') {
      this.status(this.def.win, 'good');
      this.onWin?.(this.def);
    } else if (n.t < this.L.delay) this.status(`再 ${this.L.delay - n.t} 步，${this.def.shadowName}就會出現。`);
    else if (n.t === this.L.delay) this.status(`${this.def.shadowName}出現了：它會照你的腳步走，晚你 ${this.L.delay} 步。`, 'warn');
    else this.status(`第 ${n.t} 步。看下面的箭頭，那是它接下來要走的。`);
    this.animate();
    return true;
  }
  // a short ease between the last cell and this one
  animate() {
    cancelAnimationFrame(this.raf);
    const tick = () => { this.draw(); if (performance.now() - this.movedAt < 180) this.raf = requestAnimationFrame(tick); };
    tick();
  }
  close() { cancelAnimationFrame(this.raf); }

  // the moves the shadow will still replay (the next few), for the strip under the board
  upcoming(n = 8) {
    const st = this.st, L = this.L, out = [];
    for (let k = 0; k < n; k++) {
      const i = st.t - L.delay + k;        // index into moves of the shadow's next replay
      if (i < 0) out.push(null);           // it has not come yet
      else if (i < st.moves.length) out.push(st.moves[i]);
    }
    return out;
  }
  draw() {
    const { canvas, queue } = this.els, L = this.L, st = this.st, T = this.theme;
    if (!L) return;
    const pr = Math.min(2, window.devicePixelRatio || 1);
    const C = Math.floor(Math.min(56, (Math.min(innerWidth - 60, 860)) / L.W, (innerHeight - 300) / L.H));
    const W = C * L.W, H = C * L.H;
    if (canvas.width !== W * pr) { canvas.width = W * pr; canvas.height = H * pr; canvas.style.width = `${W}px`; canvas.style.height = `${H}px`; }
    const g = canvas.getContext('2d');
    g.setTransform(pr, 0, 0, pr, 0, 0);
    g.fillStyle = T.bg; g.fillRect(0, 0, W, H);
    g.strokeStyle = T.grain; g.lineWidth = 1;
    for (let x = -H; x < W; x += 7) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + H, H); g.stroke(); }
    const pressed = st && ((st.p && L.at(st.p.x, st.p.y) === 'p') || (st.s && L.at(st.s.x, st.s.y) === 'p'));
    for (let y = 0; y < L.H; y++) for (let x = 0; x < L.W; x++) {
      const c = L.at(x, y), X = x * C, Y = y * C;
      if (c === '#') this.shelf(g, X, Y, C, x, y);
      else if (c === '=') { g.fillStyle = T.wallTop; g.fillRect(X, Y + C * 0.1, C, C * 0.3); }
      else if (c === 'H') this.ladder(g, X, Y, C);
      else if (c === 'g') this.plank(g, X, Y, C, pressed);
      else if (c === 'G') this.gate(g, X, Y, C, !pressed);
      else if (c === 'p') this.stamp(g, X, Y, C, pressed);
      else if (c === 'A' || c === 'B') this.door(g, X, Y, C, c);
      else if (c === 'S') { g.strokeStyle = 'rgba(60,40,20,.35)'; g.setLineDash([4, 3]); g.strokeRect(X + 4, Y + 4, C - 8, C - 8); g.setLineDash([]); }
      if (c === 'L') this.goal(g, X, Y, C);
    }
    if (!st) return;
    // the shadow under the player (it is the past)
    const k = Math.min(1, (performance.now() - (this.movedAt ?? 0)) / 160);
    const lerp = (a, b) => (a && b ? { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k } : b);
    if (st.s) this.person(g, lerp(this.prev?.s, st.s), C, true);
    else {
      // where it will come from: a faint outline at the start, with the count
      const s = L.start;
      g.globalAlpha = 0.35; this.person(g, s, C, true); g.globalAlpha = 1;
      g.fillStyle = '#5b3d22'; g.font = `bold ${Math.round(C * 0.32)}px sans-serif`; g.textAlign = 'center';
      g.fillText(String(L.delay - st.t), s.x * C + C / 2, s.y * C + C * 0.3);
    }
    const shake = this.bump && performance.now() - this.bump < 150 ? Math.sin(performance.now() / 12) * 2 : 0;
    const p = lerp(this.prev?.p, st.p);
    this.person(g, { x: p.x + shake / C, y: p.y }, C, false);
    if (st.over === 'caught') { g.fillStyle = 'rgba(90,40,20,.28)'; g.fillRect(0, 0, W, H); }
    if (st.over === 'lit') { g.fillStyle = 'rgba(255,230,150,.25)'; g.fillRect(0, 0, W, H); }
    // the strip: the shadow's next steps
    const up = this.upcoming();
    queue.innerHTML = `<span class="sh-q-label">${this.def.shadowName}接下來：</span>` + up.map((m, i) => `<span class="sh-q ${m ? '' : 'wait'} ${i === 0 ? 'next' : ''}">${m ? ARROW[m] : '?'}</span>`).join('');
  }
  // ---- the pieces of the picture ----
  shelf(g, X, Y, C, x, y) {
    const T = this.theme, L = this.L;
    g.fillStyle = T.wall; g.fillRect(X, Y, C, C);
    const top = L.at(x, y - 1) !== '#';
    if (top) { g.fillStyle = T.wallTop; g.fillRect(X, Y, C, C * 0.14); }
    if (T.books && y > 0 && y < L.H - 1 && x > 0 && x < L.W - 1) {
      // book spines
      let s = (x * 73 + y * 31) % 97;
      for (let bx = X + 3; bx < X + C - 4;) {
        s = (s * 37 + 11) % 97;
        const w = 3 + (s % 5), h = C * (0.45 + (s % 7) / 20);
        g.fillStyle = ['#7a2e24', '#2d4a3a', '#24364f', '#8b6a2a', '#4a2b3e'][s % 5];
        g.fillRect(bx, Y + C - 4 - h, w, h);
        bx += w + 1;
      }
    } else if (!T.books && top) {
      // a hedge's top
      g.fillStyle = 'rgba(90,140,70,.9)';
      for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(X + C * (0.15 + i * 0.24), Y + C * 0.08, C * 0.16, 0, Math.PI * 2); g.fill(); }
    }
    g.strokeStyle = 'rgba(0,0,0,.15)'; g.strokeRect(X + 0.5, Y + 0.5, C - 1, C - 1);
  }
  ladder(g, X, Y, C) {
    g.strokeStyle = this.theme.ladder; g.lineWidth = Math.max(2, C * 0.07);
    g.beginPath(); g.moveTo(X + C * 0.25, Y); g.lineTo(X + C * 0.25, Y + C); g.moveTo(X + C * 0.75, Y); g.lineTo(X + C * 0.75, Y + C);
    for (let k = 0.15; k < 1; k += 0.28) { g.moveTo(X + C * 0.25, Y + C * k); g.lineTo(X + C * 0.75, Y + C * k); }
    g.stroke(); g.lineWidth = 1;
  }
  plank(g, X, Y, C, on) {
    g.strokeStyle = '#8a6239'; g.setLineDash(on ? [] : [4, 4]); g.lineWidth = 2;
    g.globalAlpha = on ? 1 : 0.5;
    g.fillStyle = on ? '#b78a55' : 'transparent'; if (on) g.fillRect(X, Y + C * 0.7, C, C * 0.3);
    g.strokeRect(X + 1, Y + C * 0.7, C - 2, C * 0.3 - 1);
    g.setLineDash([]); g.globalAlpha = 1; g.lineWidth = 1;
  }
  gate(g, X, Y, C, shut) {
    g.strokeStyle = '#5b3a1e'; g.lineWidth = Math.max(2, C * 0.08);
    g.globalAlpha = shut ? 1 : 0.25;
    g.beginPath();
    for (let k = 0.2; k < 1; k += 0.3) { g.moveTo(X + C * k, Y + 2); g.lineTo(X + C * k, Y + C); }
    g.moveTo(X, Y + C * 0.2); g.lineTo(X + C, Y + C * 0.2);
    g.stroke(); g.globalAlpha = 1; g.lineWidth = 1;
  }
  stamp(g, X, Y, C, on) {
    g.fillStyle = on ? '#b8322a' : '#7b4a3a';
    g.beginPath(); g.ellipse(X + C / 2, Y + C - C * 0.12, C * 0.36, C * 0.1, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = on ? '#e9c46a' : '#c8b28a';
    g.font = `bold ${Math.round(C * 0.22)}px serif`; g.textAlign = 'center';
    g.fillText('借', X + C / 2, Y + C - C * 0.25);
  }
  door(g, X, Y, C, c) {
    g.fillStyle = '#c9a36a'; g.fillRect(X + C * 0.18, Y + C * 0.05, C * 0.64, C * 0.95);
    g.fillStyle = '#3b2a1c'; g.font = `bold ${Math.round(C * 0.3)}px sans-serif`; g.textAlign = 'center';
    g.fillText(c, X + C / 2, Y + C * 0.6);
  }
  goal(g, X, Y, C) {
    const t = performance.now() / 600, lit = this.st?.over === 'lit';
    const glow = g.createRadialGradient(X + C / 2, Y + C * 0.45, 2, X + C / 2, Y + C * 0.45, C * (0.7 + Math.sin(t) * 0.05));
    glow.addColorStop(0, lit ? 'rgba(255,225,140,.95)' : 'rgba(255,225,140,.45)'); glow.addColorStop(1, 'rgba(255,225,140,0)');
    g.fillStyle = glow; g.fillRect(X - C / 2, Y - C / 2, C * 2, C * 2);
    if (this.def.goal === 'flower') {
      // a 杜鵑 bush
      g.fillStyle = '#3f6b35'; g.beginPath(); g.ellipse(X + C / 2, Y + C * 0.75, C * 0.42, C * 0.25, 0, 0, Math.PI * 2); g.fill();
      for (const [dx, dy] of [[-0.2, 0.6], [0.15, 0.55], [0, 0.72], [0.25, 0.75], [-0.28, 0.8]]) {
        g.fillStyle = '#e45b8f'; g.beginPath(); g.arc(X + C * (0.5 + dx), Y + C * dy, C * 0.09, 0, Math.PI * 2); g.fill();
      }
    } else {
      // a green-shaded reading lamp
      g.fillStyle = '#6b4a2a'; g.fillRect(X + C * 0.3, Y + C * 0.88, C * 0.4, C * 0.08);
      g.fillStyle = '#b08d4a'; g.fillRect(X + C * 0.47, Y + C * 0.5, C * 0.06, C * 0.4);
      g.fillStyle = '#2f6b45'; g.beginPath(); g.moveTo(X + C * 0.18, Y + C * 0.55); g.lineTo(X + C * 0.82, Y + C * 0.55); g.lineTo(X + C * 0.68, Y + C * 0.3); g.lineTo(X + C * 0.32, Y + C * 0.3); g.closePath(); g.fill();
      if (lit) { g.fillStyle = '#ffe6a0'; g.fillRect(X + C * 0.22, Y + C * 0.55, C * 0.56, C * 0.04); }
    }
  }
  person(g, p, C, shadow) {
    const X = p.x * C + C / 2, Y = p.y * C;
    g.save();
    g.fillStyle = shadow ? 'rgba(96,66,38,.78)' : '#2b4d7a';
    if (shadow) { g.shadowColor = 'rgba(120,80,40,.6)'; g.shadowBlur = 8; }
    g.beginPath(); g.arc(X, Y + C * 0.24, C * 0.13, 0, Math.PI * 2); g.fill();          // head
    g.beginPath(); g.moveTo(X - C * 0.17, Y + C * 0.92); g.lineTo(X - C * 0.12, Y + C * 0.4); g.lineTo(X + C * 0.12, Y + C * 0.4); g.lineTo(X + C * 0.17, Y + C * 0.92); g.closePath(); g.fill();
    if (!shadow) { g.fillStyle = '#f3efe4'; g.fillRect(X - C * 0.1, Y + C * 0.42, C * 0.2, C * 0.18); }
    g.restore();
  }
}

// is a level solvable as drawn (for ?debug: the solver lives in shadow-core.js)
export { solid };
