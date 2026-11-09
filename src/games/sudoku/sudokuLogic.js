// src/games/sudoku/sudokuLogic.js

// 生成完整数独解
function generateSudoku() {
  const board = Array.from({ length: 9 }, () => Array(9).fill(0));
  solveSudoku(board);
  return board;
}

function solveSudoku(board) {
  const empty = findEmpty(board);
  if (!empty) return true;
  const [row, col] = empty;
  const nums = shuffle([1,2,3,4,5,6,7,8,9]);
  for (let num of nums) {
    if (isValid(board, row, col, num)) {
      board[row][col] = num;
      if (solveSudoku(board)) return true;
      board[row][col] = 0;
    }
  }
  return false;
}

function findEmpty(board) {
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (board[r][c] === 0) return [r, c];
    }
  }
  return null;
}

function isValid(board, row, col, num) {
  for (let i = 0; i < 9; i++) {
    if (board[row][i] === num) return false;
    if (board[i][col] === num) return false;
    const boxRow = 3 * Math.floor(row / 3) + Math.floor(i / 3);
    const boxCol = 3 * Math.floor(col / 3) + (i % 3);
    if (board[boxRow][boxCol] === num) return false;
  }
  return true;
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// 生成关卡（含初始盘面和答案）
export function generatePuzzle(difficulty = 'medium') {
  const solution = generateSudoku();
  const puzzle = solution.map(row => [...row]);
  let blanks;
  switch (difficulty) {
    case 'easy': blanks = 30; break;
    case 'medium': blanks = 45; break;
    case 'hard': blanks = 55; break;
    case 'expert': blanks = 60; break;
    default: blanks = 45;
  }
  const positions = [];
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      positions.push([r, c]);
    }
  }
  shuffle(positions);
  for (let i = 0; i < blanks; i++) {
    const [r, c] = positions[i];
    puzzle[r][c] = 0;
  }
  return { puzzle, solution };
}

// 检查玩家填写的盘面是否与答案一致
export function checkSolution(playerBoard, solution) {
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (playerBoard[r][c] !== solution[r][c]) return false;
    }
  }
  return true;
}

// 盘面是否已填满且符合数独规则。
// 生成器不保证题目唯一解，因此不能要求"与生成答案完全一致"，
// 否则玩家填出另一种合法解时永远无法通关。
export function isBoardSolved(board) {
  if (!Array.isArray(board) || board.length !== 9) return false;
  for (let r = 0; r < 9; r++) {
    if (!Array.isArray(board[r]) || board[r].length !== 9) return false;
  }
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const value = board[r][c];
      if (value < 1 || value > 9) return false;
      for (let i = 0; i < 9; i++) {
        if (i !== c && board[r][i] === value) return false;
        if (i !== r && board[i][c] === value) return false;
      }
      const boxRow = 3 * Math.floor(r / 3);
      const boxCol = 3 * Math.floor(c / 3);
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) {
          if ((boxRow + i !== r || boxCol + j !== c) && board[boxRow + i][boxCol + j] === value) {
            return false;
          }
        }
      }
    }
  }
  return true;
}

// 返回当前盘面上所有冲突格子的集合（"row,col"），用于实时红字提示
export function findConflicts(board) {
  const conflicts = new Set();
  if (!Array.isArray(board) || board.length !== 9) return conflicts;
  const mark = (cells) => cells.forEach(([r, c]) => conflicts.add(`${r},${c}`));
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const value = board[r][c];
      if (value < 1 || value > 9) continue;
      const rowDup = [];
      const colDup = [];
      const boxDup = [];
      for (let i = 0; i < 9; i++) {
        if (i !== c && board[r][i] === value) rowDup.push([r, i]);
        if (i !== r && board[i][c] === value) colDup.push([i, c]);
      }
      const boxRow = 3 * Math.floor(r / 3);
      const boxCol = 3 * Math.floor(c / 3);
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) {
          const rr = boxRow + i;
          const cc = boxCol + j;
          if ((rr !== r || cc !== c) && board[rr][cc] === value) boxDup.push([rr, cc]);
        }
      }
      if (rowDup.length) mark([[r, c], ...rowDup]);
      if (colDup.length) mark([[r, c], ...colDup]);
      if (boxDup.length) mark([[r, c], ...boxDup]);
    }
  }
  return conflicts;
}

// 实时校验行/列/宫（可选）
export function isValidPlacement(board, row, col, num) {
  // 检查该位置是否与已有数字冲突
  for (let i = 0; i < 9; i++) {
    if (i !== col && board[row][i] === num) return false;
    if (i !== row && board[i][col] === num) return false;
    const boxRow = 3 * Math.floor(row / 3) + Math.floor(i / 3);
    const boxCol = 3 * Math.floor(col / 3) + (i % 3);
    if ((boxRow !== row || boxCol !== col) && board[boxRow][boxCol] === num) return false;
  }
  return true;
}