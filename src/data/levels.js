// src/data/levels.js
// 选关式游戏的关卡表统一出口。
// 关卡列表页（src/app/game/[gameId].jsx）与关卡页（src/app/game/[gameId]/[levelId].jsx）
// 共用这一份映射，新增游戏只需在这里登记一次，避免两处维护产生漂移。
import { levels as arrowLevels } from '../games/arrow/levels';
import { levels as breakerLevels } from '../games/breaker/levels';
import { levels as crosswordLevels } from '../games/crossword/levels';
import { levels as idiomLevels } from '../games/idiom/levels';
import { levels as klotskiLevels } from '../games/klotski/levels';
import { levels as linkLevels } from '../games/link/levels';
import { levels as matchLevels } from '../games/match/levels';
import { levels as mazeLevels } from '../games/maze/levels';
import { levels as minesweeperLevels } from '../games/minesweeper/levels';
import { levels as numpuzzleLevels } from '../games/numpuzzle/levels';
import { levels as pixelLevels } from '../games/pixel/levels';
import { levels as puzzleLevels } from '../games/puzzle/levels';
import { levels as screwLevels } from '../games/screw/levels';
import { levels as sheepLevels } from '../games/sheep/levels';
import { levels as snakeLevels } from '../games/snake/levels';
import { levels as sokobanLevels } from '../games/sokoban/levels';
import { levels as sudokuLevels } from '../games/sudoku/levels';
import { levels as tetrisLevels } from '../games/tetris/levels';
import { levels as waterLevels } from '../games/water/levels';

export const gameLevels = {
  arrow: arrowLevels,
  sudoku: sudokuLevels,
  sokoban: sokobanLevels,
  link: linkLevels,
  sheep: sheepLevels,
  match: matchLevels,
  tetris: tetrisLevels,
  screw: screwLevels,
  idiom: idiomLevels,
  breaker: breakerLevels,
  klotski: klotskiLevels,
  puzzle: puzzleLevels,
  numpuzzle: numpuzzleLevels,
  snake: snakeLevels,
  minesweeper: minesweeperLevels,
  water: waterLevels,
  maze: mazeLevels,
  crossword: crosswordLevels,
  pixel: pixelLevels,
};

/**
 * 判断某个游戏是否存在指定关卡。
 * 关卡 id 由各游戏自身的 levels 表决定，路由不再假设「当前关 + 1」一定存在。
 */
export function hasLevel(gameId, levelId) {
  const levels = gameLevels[gameId];
  return Array.isArray(levels) && levels.some((level) => level.id === levelId);
}

export const GAME_LEVELS = {
  sudoku: { total: 10, name: '数独' },
  sokoban: { total: 10, name: '推箱子' },
  link: { total: 10, name: '连连看' },
  sheep: { total: 10, name: '羊了个羊' },
  tetris: { total: 10, name: '俄罗斯方块' },
  match: { total: 10, name: '消消乐' },
};
