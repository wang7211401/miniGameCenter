// src/games/arrow/levels.js
// 箭了又箭 100 关配置：细长弯曲箭头铺满棋盘，难度按 1-100 递增。
// 箭头数量：
//   1-10   关：10 -> 20 支
//   11-20  关：20 -> 40 支
//   21-30  关：40 -> 60 支
//   31-50  关：60 -> 80 支
//   51-80  关：80 -> 100 支
//   81-100 关：100 -> 120 支
// 每支箭头沿哈密顿路径占多个格子（平均约 12-25 格），铺满整个棋盘。

export const LEVEL_COUNT = 100;

// 段内从 start 线性递增到 end（i 从 1 到 count）
const interp = (i, count, start, end) =>
  Math.round(start + ((i - 1) * (end - start)) / Math.max(1, count - 1));

function bandParams(id) {
  if (id <= 10) {
    return { cols: 14, rows: 18, arrowCount: interp(id, 10, 10, 20), wallCount: 0 };
  }
  if (id <= 20) {
    return { cols: 20, rows: 25, arrowCount: interp(id - 10, 10, 20, 40), wallCount: 0 };
  }
  if (id <= 30) {
    return { cols: 24, rows: 30, arrowCount: interp(id - 20, 10, 40, 60), wallCount: 0 };
  }
  if (id <= 50) {
    return { cols: 28, rows: 35, arrowCount: interp(id - 30, 20, 60, 80), wallCount: 0 };
  }
  if (id <= 80) {
    return { cols: 32, rows: 40, arrowCount: interp(id - 50, 30, 80, 100), wallCount: 0 };
  }
  return { cols: 36, rows: 44, arrowCount: interp(id - 80, 20, 100, 120), wallCount: 0 };
}

export const levels = Array.from({ length: LEVEL_COUNT }, (_, idx) => {
  const id = idx + 1;
  return {
    id,
    name: `第 ${id} 关`,
    ...bandParams(id),
  };
});

export function getLevelConfig(id) {
  return levels.find(l => l.id === id) || levels[0];
}
