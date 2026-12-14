// 「猶豫的影子」的規則（沒有畫面，只有規則；畫面在 shadow.js）。node 也能直接 import 來驗證關卡。
//
// 一格一步的 2D 關卡。玩家每走一步，世界走一拍。走了 delay 步之後，「當年的猶豫」（學長當年的影子）
// 從起點出現，照玩家走過的步子一步一步重走一遍（晚 delay 拍）。碰到它就失敗，走到檯燈就過關。
//
// 關卡用文字格子畫（由上而下一行一行），每個字一格：
//   .  空的                  #  書架／牆（實心，可以站在上面）
//   =  木板（同 #，畫成木板）  H  書梯（站在裡面不會掉，可以上下）
//   S  起點（你和影子都從這裡出發）                 L  綠色檯燈（走到這裡過關）
//   A B  一對教室門：走進一扇，從另一扇出來
//   p  借書章（踏板）：有人（你或影子）站在上面時，
//      g 的木板會出現（平常是空的），G 的柵門會打開（平常擋路）
// 動作：left right up down wait。走不過去的方向不算一步。
export function parseLevel(def) {
  const rows = def.map.map(r => r.replace(/\s+$/, ''));
  const H = rows.length, W = Math.max(...rows.map(r => r.length));
  const at = (x, y) => (y < 0 || y >= H || x < 0 || x >= W) ? '#' : (rows[y][x] ?? '.');
  let start = null, lamp = null;
  const doors = {};
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = at(x, y);
    if (c === 'S') start = { x, y };
    if (c === 'L') lamp = { x, y };
    if (c === 'A' || c === 'B') doors[c] = { x, y };
  }
  if (!start || !lamp) throw new Error(`關卡 ${def.id} 少了 S 或 L`);
  return { ...def, rows, W, H, at, start, lamp, doors, delay: def.delay ?? 3 };
}

// is the cell solid, given whether a plate is pressed
export function solid(L, x, y, pressed) {
  const c = L.at(x, y);
  if (c === '#' || c === '=') return true;
  if (c === 'g') return pressed;
  if (c === 'G') return !pressed;
  return false;
}
const ladder = (L, x, y) => L.at(x, y) === 'H';
const supported = (L, x, y, pressed) => ladder(L, x, y) || solid(L, x, y + 1, pressed) || ladder(L, x, y + 1);

// one walker, one move; null when the move is not possible
export function move(L, p, m, pressed) {
  let { x, y } = p;
  if (m === 'wait') return { x, y };
  if (m === 'left' || m === 'right') {
    const nx = x + (m === 'left' ? -1 : 1);
    if (solid(L, nx, y, pressed)) return null;
    x = nx;
  } else if (m === 'up') {
    if (!ladder(L, x, y) || solid(L, x, y - 1, pressed)) return null;
    y -= 1;
  } else if (m === 'down') {
    if (!(ladder(L, x, y) || ladder(L, x, y + 1)) || solid(L, x, y + 1, pressed)) return null;
    y += 1;
  } else return null;
  // fall
  let guard = 0;
  while (!supported(L, x, y, pressed) && y < L.H - 1 && guard++ < 40) y += 1;
  // through a door
  const c = L.at(x, y);
  if ((c === 'A' || c === 'B') && L.doors.A && L.doors.B) {
    const o = L.doors[c === 'A' ? 'B' : 'A'];
    x = o.x; y = o.y;
  }
  return { x, y };
}
const onPlate = (L, p) => p && L.at(p.x, p.y) === 'p';

// The state of a run: the player, the shadow (null before it appears), the moves so far.
export function initial(L) {
  return { p: { ...L.start }, s: null, moves: [], t: 0, over: null };
}
// a move for the player; returns the new state (or null if the player cannot make it)
export function step(L, st, m) {
  if (st.over) return null;
  const pressed = onPlate(L, st.p) || onPlate(L, st.s);
  const np = move(L, st.p, m, pressed);
  if (!np) return null;
  const moves = [...st.moves, m], t = st.t + 1;
  let ns = st.s;
  if (t === L.delay) ns = { ...L.start };                  // it appears where you started
  else if (t > L.delay) {
    const sm = moves[t - 1 - L.delay];
    // the shadow tries the same move; where it cannot (a gate shut now), it stays
    ns = move(L, st.s, sm, pressed) ?? st.s;
  }
  let over = null;
  if (ns && ((np.x === ns.x && np.y === ns.y) || (st.s && np.x === st.s.x && np.y === st.s.y && ns.x === st.p.x && ns.y === st.p.y))) over = 'caught';
  else if (np.x === L.lamp.x && np.y === L.lamp.y) over = 'lit';
  return { p: np, s: ns, moves, t, over };
}

// breadth-first search for the shortest win (for checking levels; the game does not use it)
export function solve(L, max = 40) {
  const MOVES = ['left', 'right', 'up', 'down', 'wait'];
  // what decides the future: both positions and the moves the shadow has yet to replay
  // (a shadow that never comes within max moves: positions alone)
  const key = st => `${st.p.x},${st.p.y}|${st.s ? st.s.x + ',' + st.s.y : '-'}|${L.delay >= max ? '' : st.moves.slice(-L.delay).join('')}`;
  let frontier = [initial(L)];
  const seen = new Set([key(frontier[0])]);
  for (let d = 0; d < max && frontier.length; d++) {
    const next = [];
    for (const st of frontier) for (const m of MOVES) {
      const n = step(L, st, m);
      if (!n || n.over === 'caught') continue;
      if (n.over === 'lit') return n.moves;
      const k = key(n);
      if (seen.has(k)) continue;
      seen.add(k); next.push(n);
    }
    frontier = next;
  }
  return null;
}
