// src/games/arrow/arrowLogic.js
// 箭了又箭核心逻辑：细长弯曲箭头铺满棋盘的生成（哈密顿路径 + 分段）、路径判定、对局操作、提示、评星。

export const MAX_LIVES = 3;

export const DIRS = {
  up: { dr: -1, dc: 0 },
  down: { dr: 1, dc: 0 },
  left: { dr: 0, dc: -1 },
  right: { dr: 0, dc: 1 },
};

const DIR_NAMES = ['up', 'down', 'left', 'right'];
const DR = [-1, 1, 0, 0];
const DC = [0, 0, -1, 1];

// mulberry32 确定性 PRNG
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- 哈密顿路径（backbite 随机化） ----------
function makeSnakePath(rows, cols) {
  const p = [];
  for (let r = 0; r < rows; r++) {
    if (r % 2 === 0) {
      for (let c = 0; c < cols; c++) p.push(r * cols + c);
    } else {
      for (let c = cols - 1; c >= 0; c--) p.push(r * cols + c);
    }
  }
  return p;
}

function neighborIndices(idx, rows, cols) {
  const r = Math.floor(idx / cols);
  const c = idx % cols;
  const out = [];
  if (r > 0) out.push(idx - cols);
  if (r < rows - 1) out.push(idx + cols);
  if (c > 0) out.push(idx - 1);
  if (c < cols - 1) out.push(idx + 1);
  return out;
}

function backbiteStep(path, pos, rows, cols, rng) {
  const M = path.length;
  if (rng() < 0.5) {
    // 末端 backbite：把末端接到某个邻居，翻转尾部
    const end = path[M - 1];
    const cands = neighborIndices(end, rows, cols).filter(n => pos[n] !== M - 2);
    if (!cands.length) return;
    const u = cands[Math.floor(rng() * cands.length)];
    const k = pos[u];
    let i = k + 1;
    let j = M - 1;
    while (i < j) {
      const tmp = path[i];
      path[i] = path[j];
      path[j] = tmp;
      i++;
      j--;
    }
    for (let q = k + 1; q < M; q++) pos[path[q]] = q;
  } else {
    // 首端 backbite
    const start = path[0];
    const cands = neighborIndices(start, rows, cols).filter(n => pos[n] !== 1);
    if (!cands.length) return;
    const u = cands[Math.floor(rng() * cands.length)];
    const k = pos[u];
    let i = 0;
    let j = k - 1;
    while (i < j) {
      const tmp = path[i];
      path[i] = path[j];
      path[j] = tmp;
      i++;
      j--;
    }
    for (let q = 0; q < k; q++) pos[path[q]] = q;
  }
}

function randomHamiltonPath(rows, cols, rng, moves) {
  const path = makeSnakePath(rows, cols);
  const M = path.length;
  const pos = new Int32Array(M);
  for (let i = 0; i < M; i++) pos[path[i]] = i;
  for (let t = 0; t < moves; t++) backbiteStep(path, pos, rows, cols, rng);
  return { path, pos };
}

function isBorder(cell, rows, cols) {
  const r = Math.floor(cell / cols);
  const c = cell % cols;
  return r === 0 || r === rows - 1 || c === 0 || c === cols - 1;
}

// 对路径上每个位置 e，找出哪些方向作为箭头头部方向时，射线经过的格子全部在 e 之后（已释放）
function computeValidDirs(path, pos, rows, cols) {
  const M = path.length;
  const valid = new Array(M);
  for (let e = 0; e < M; e++) {
    const cell = path[e];
    const r = Math.floor(cell / cols);
    const c = cell % cols;
    const dirs = [];
    for (let d = 0; d < 4; d++) {
      let nr = r + DR[d];
      let nc = c + DC[d];
      let ok = true;
      while (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
        if (pos[nr * cols + nc] <= e) {
          ok = false;
          break;
        }
        nr += DR[d];
        nc += DC[d];
      }
      if (ok) dirs.push(d);
    }
    valid[e] = dirs;
  }
  return valid;
}

/**
 * 生成一关：用随机哈密顿路径把整个棋盘铺满，再切成 arrowCount 段，
 * 每段就是一支细长弯曲的箭头；段的头部方向选为射线只经过后续段的方向。
 * 按段逆序释放时，头部射线一定畅通 => 关卡必然可解。
 */
function buildLevelAttempt(rows, cols, arrowCount, rng) {
  const M = rows * cols;
  const moves = Math.round(M * 1.2);
  let { path, pos } = randomHamiltonPath(rows, cols, rng, moves);

  // 第一个释放的箭头（路径末端段）的头部必须在边界，才能直接出局
  let guard = 0;
  while (!isBorder(path[M - 1], rows, cols) && !isBorder(path[0], rows, cols) && guard++ < 3000) {
    backbiteStep(path, pos, rows, cols, rng);
  }
  if (!isBorder(path[M - 1], rows, cols)) {
    if (isBorder(path[0], rows, cols)) {
      path = path.slice().reverse();
      pos = new Int32Array(M);
      for (let i = 0; i < M; i++) pos[path[i]] = i;
    } else {
      return null;
    }
  }

  const valid = computeValidDirs(path, pos, rows, cols);
  if (!valid[M - 1].length) return null;

  const avg = M / arrowCount;
  const minLen = Math.max(2, Math.floor(avg * 0.45));
  const maxLen = Math.max(minLen + 1, Math.ceil(avg * 3));

  // DP：can[k][i] = 前 i+1 个格子能切成 k 段，且第 k 段以 i 为段尾（i 必须是合法头部）
  const can = Array.from({ length: arrowCount + 1 }, () => new Uint8Array(M));
  for (let i = 0; i < M; i++) {
    const len = i + 1;
    if (len >= minLen && len <= maxLen && valid[i].length) can[1][i] = 1;
  }
  for (let k = 2; k <= arrowCount; k++) {
    for (let i = 0; i < M; i++) {
      if (!valid[i].length) continue;
      const jLo = Math.max(0, i - maxLen);
      const jHi = i - minLen;
      for (let j = jLo; j <= jHi; j++) {
        if (can[k - 1][j]) {
          can[k][i] = 1;
          break;
        }
      }
    }
  }
  if (!can[arrowCount][M - 1]) return null;

  // 回溯切分点（在可行前驱中随机挑选，让每段长度有变化）
  const ends = new Array(arrowCount);
  let cur = M - 1;
  for (let k = arrowCount; k >= 1; k--) {
    ends[k - 1] = cur;
    if (k === 1) break;
    const jLo = Math.max(0, cur - maxLen);
    const jHi = cur - minLen;
    const preds = [];
    for (let j = jLo; j <= jHi; j++) {
      if (can[k - 1][j]) preds.push(j);
    }
    if (!preds.length) return null;
    const targetPrev = cur - Math.round(avg);
    preds.sort((a, b) => Math.abs(a - targetPrev) - Math.abs(b - targetPrev));
    const pickRange = Math.max(1, Math.min(preds.length, 5));
    cur = preds[Math.floor(rng() * pickRange)];
  }

  const arrows = [];
  let start = 0;
  for (let i = 0; i < arrowCount; i++) {
    const end = ends[i];
    let dirIdx = valid[end][0];
    if (end > start) {
      // 优先沿路径最后一步的方向，箭头造型更自然
      const prevCell = path[end - 1];
      const cell = path[end];
      const dr = Math.floor(cell / cols) - Math.floor(prevCell / cols);
      const dc = (cell % cols) - (prevCell % cols);
      const lastDir = DR.findIndex((x, k) => x === dr && DC[k] === dc);
      if (lastDir >= 0 && valid[end].includes(lastDir)) dirIdx = lastDir;
    }
    arrows.push({
      id: i + 1,
      cells: path.slice(start, end + 1),
      head: path[end],
      dir: DIR_NAMES[dirIdx],
    });
    start = end + 1;
  }

  const owner = new Int32Array(M).fill(-1);
  for (const a of arrows) {
    for (const cell of a.cells) owner[cell] = a.id;
  }

  // 释放顺序 = 分段逆序
  const solution = arrows.slice().reverse().map(a => a.id);
  return { rows, cols, walls: [], arrows, solution, owner };
}

// 用求解器重放验证：按释放顺序逐一检查头部射线是否畅通
function verifyBoard(board) {
  const { rows, cols, owner: baseOwner, arrows, solution } = board;
  const owner = Int32Array.from(baseOwner);
  const byId = new Map(arrows.map(a => [a.id, a]));
  for (const id of solution) {
    const a = byId.get(id);
    if (!a) return false;
    const r = Math.floor(a.head / cols);
    const c = a.head % cols;
    const d = DIRS[a.dir];
    let nr = r + d.dr;
    let nc = c + d.dc;
    while (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
      if (owner[nr * cols + nc] !== -1) return false;
      nr += d.dr;
      nc += d.dc;
    }
    for (const cell of a.cells) owner[cell] = -1;
  }
  return true;
}

export function generateLevel(level, seed) {
  const { rows, cols, arrowCount } = level;
  for (let attempt = 0; attempt < 40; attempt++) {
    const rng = mulberry32((seed + attempt * 7919) >>> 0);
    const board = buildLevelAttempt(rows, cols, arrowCount, rng);
    if (!board) continue;
    if (!verifyBoard(board)) continue;
    return board;
  }
  throw new Error(`箭了又箭第 ${level.id} 关生成失败`);
}

// ---------- 对局状态 ----------
export function createGameState(board) {
  return {
    arrows: board.arrows.map(a => ({ ...a, cells: a.cells.slice() })),
    owner: Int32Array.from(board.owner),
    lives: MAX_LIVES,
    mistakes: 0,
    moves: 0,
    history: [],
    status: 'playing', // playing / paused / won / lost
  };
}

// 箭头当前是否可释放：从头部沿方向到边缘的射线没有被任何箭头占用
export function isArrowFree(arrow, owner, board) {
  const r = Math.floor(arrow.head / board.cols);
  const c = arrow.head % board.cols;
  const d = DIRS[arrow.dir];
  let nr = r + d.dr;
  let nc = c + d.dc;
  while (nr >= 0 && nr < board.rows && nc >= 0 && nc < board.cols) {
    if (owner[nr * board.cols + nc] !== -1) return false;
    nr += d.dr;
    nc += d.dc;
  }
  return true;
}

// 找到头部射线上的第一个阻挡物（用于碰撞反馈），无阻挡返回 null
export function findBlocker(arrow, owner, board) {
  const r = Math.floor(arrow.head / board.cols);
  const c = arrow.head % board.cols;
  const d = DIRS[arrow.dir];
  let nr = r + d.dr;
  let nc = c + d.dc;
  while (nr >= 0 && nr < board.rows && nc >= 0 && nc < board.cols) {
    const idx = nr * board.cols + nc;
    if (owner[idx] !== -1) return { r: nr, c: nc, id: owner[idx] };
    nr += d.dr;
    nc += d.dc;
  }
  return null;
}

/**
 * 点击箭头：
 * - 路径畅通 => 整支箭头滑出棋盘（移除所有占用格），moves+1；全部释放则 won
 * - 路径受阻 => 反弹，mistakes+1、lives-1；lives 归零则 lost
 */
export function pressArrow(board, state, id) {
  if (state.status !== 'playing') return { state, result: 'ignored' };
  const arrow = state.arrows.find(a => a.id === id);
  if (!arrow) return { state, result: 'ignored' };

  if (isArrowFree(arrow, state.owner, board)) {
    const owner = Int32Array.from(state.owner);
    for (const cell of arrow.cells) owner[cell] = -1;
    const arrows = state.arrows.filter(a => a.id !== id);
    const next = {
      ...state,
      arrows,
      owner,
      moves: state.moves + 1,
      history: [...state.history, arrow],
      status: arrows.length === 0 ? 'won' : 'playing',
    };
    return { state: next, result: 'released' };
  }

  const lives = state.lives - 1;
  const blocker = findBlocker(arrow, state.owner, board);
  const next = {
    ...state,
    lives,
    mistakes: state.mistakes + 1,
    status: lives <= 0 ? 'lost' : 'playing',
  };
  return { state: next, result: 'blocked', blocker };
}

// 撤销最近一次成功释放
export function undoLast(board, state) {
  if (state.status !== 'playing' || state.history.length === 0) return state;
  const last = state.history[state.history.length - 1];
  const owner = Int32Array.from(state.owner);
  for (const cell of last.cells) owner[cell] = last.id;
  return {
    ...state,
    arrows: [...state.arrows, last],
    owner,
    moves: state.moves - 1,
    history: state.history.slice(0, -1),
  };
}

// 智能提示：按解法顺序取第一个仍在场的箭头，必然畅通
export function findHint(board, state) {
  const alive = new Set(state.arrows.map(a => a.id));
  for (const id of board.solution) {
    if (alive.has(id)) return id;
  }
  return null;
}

// 星级：0 次失误 3 星，1 次 2 星，2 次 1 星
export function computeStars(mistakes) {
  return Math.max(1, 3 - mistakes);
}
