// src/games/sokoban/SokobanGame.jsx
import { useMemo, useState } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { COLORS, SPACING } from '../../constants/theme';
import { useGameSize } from '../../hooks/use-game-size';
import { levels } from './levels';
import { checkWin, findPlayer, movePlayer } from './sokobanLogic';

// 符号映射
const CELL_SYMBOLS = {
  0: '⬜', // 空地
  1: '🧱', // 墙
  2: '⭐', // 目标
  3: '📦', // 箱子
  4: '😀', // 玩家
  5: '📦', // 箱子在目标上（配合绿色底区分）
  6: '😀', // 玩家在目标上（配合黄色底区分）
};

// 生成某一关的初始状态；找不到关卡时返回 valid=false，界面给出提示
function buildLevelState(levelId) {
  const level = levels.find(l => l.id === levelId);
  if (!level) {
    return { levelId, map: [], moves: 0, playerPos: null, gameWon: false, valid: false };
  }
  const map = level.map.map(row => [...row]);
  return { levelId, map, moves: 0, playerPos: findPlayer(map), gameWon: false, valid: true };
}

// Alert.alert 在 react-native-web 是空实现，Web 端用 window.alert 保证有通关反馈
function notifyWin(message) {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && typeof window.alert === 'function') {
      window.alert(`🎉 过关！\n${message}`);
    }
    return;
  }
  Alert.alert('🎉 过关！', message);
}

// 方向按钮放在模块顶层，避免在 render 内创建组件导致每次渲染都重建
const DIR_NAMES = { up: '上', down: '下', left: '左', right: '右' };

const DirectionButton = ({ dir, label, onMove }) => (
  <TouchableOpacity
    style={styles.dirBtn}
    onPress={() => onMove(dir)}
    accessibilityRole="button"
    accessibilityLabel={`向${DIR_NAMES[dir]}移动`}
  >
    <Text style={styles.dirText}>{label}</Text>
  </TouchableOpacity>
);

const SokobanGame = ({ levelId, onComplete }) => {
  const [state, setState] = useState(() => buildLevelState(levelId));
  const { width, height } = useGameSize();

  // 切关时在渲染期直接切换到新关卡，避免 useEffect 重置导致上一关棋盘闪一帧
  const current = useMemo(
    () => (state.levelId === levelId ? state : buildLevelState(levelId)),
    [state, levelId]
  );
  const { map, moves, playerPos, gameWon, valid } = current;

  const rows = map.length;
  const cols = useMemo(
    () => map.reduce((max, row) => Math.max(max, row.length), 0),
    [map]
  );
  // 同时受可用宽高约束：宽关卡（#155 有 30 列）在窄屏不再横向溢出，#154/#155 的 17 行在横屏也不溢出
  const availableWidth = width - SPACING.md * 2;
  const availableHeight = height - 320; // 预留顶部导航、方向键、步数与重开按钮
  const cellSize = Math.max(
    8,
    Math.min(
      40,
      Math.floor(
        Math.min(
          cols > 0 ? availableWidth / cols : 40,
          rows > 0 ? availableHeight / rows : 40
        )
      )
    )
  );

  const resetLevel = () => setState(buildLevelState(levelId));

  const handleMove = (dir) => {
    if (!playerPos || gameWon) return;
    const [r, c] = playerPos;
    const newMap = movePlayer(map, r, c, dir);
    if (!newMap) return;
    const newMoves = moves + 1;
    const won = checkWin(newMap);
    setState({
      levelId,
      map: newMap,
      moves: newMoves,
      playerPos: findPlayer(newMap),
      gameWon: won,
      valid: true,
    });
    if (won) {
      let stars = 3;
      if (newMoves > 20) stars = 2;
      if (newMoves > 50) stars = 1;
      notifyWin(`用了 ${newMoves} 步，获得 ${stars} 星`);
      onComplete && onComplete(stars);
    }
  };

  const renderCell = (row, col) => {
    const val = map[row][col];
    const onTarget = val === 2 || val === 5 || val === 6;
    return (
      <View
        key={`${row}-${col}`}
        style={[
          styles.cell,
          { width: cellSize, height: cellSize },
          onTarget && styles.cellTarget,
          val === 5 && styles.cellBoxOnTarget,
        ]}
      >
        <Text style={[styles.cellText, { fontSize: cellSize * 0.7, lineHeight: cellSize }]}>
          {CELL_SYMBOLS[val] || ' '}
        </Text>
      </View>
    );
  };

  if (!valid) {
    return (
      <View style={styles.container}>
        <Text style={styles.invalidText}>关卡 {levelId} 不存在</Text>
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={styles.container}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.board}>
          {map.map((row, r) => (
            <View key={r} style={styles.row}>
              {row.map((_, c) => renderCell(r, c))}
            </View>
          ))}
        </View>
        <View style={styles.controls}>
          <View style={styles.dirRow}>
            <DirectionButton dir="up" label="↑" onMove={handleMove} />
          </View>
          <View style={styles.dirRow}>
            <DirectionButton dir="left" label="←" onMove={handleMove} />
            <DirectionButton dir="down" label="↓" onMove={handleMove} />
            <DirectionButton dir="right" label="→" onMove={handleMove} />
          </View>
        </View>
        <Text style={styles.moves}>步数: {moves}</Text>
        <TouchableOpacity style={styles.restartBtn} onPress={resetLevel}>
          <Text style={styles.restartText}>重新开始</Text>
        </TouchableOpacity>
      </ScrollView>
    </GestureHandlerRootView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.background },
  scroll: { flex: 1, alignSelf: 'stretch' },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  board: { marginVertical: SPACING.sm },
  row: { flexDirection: 'row' },
  cell: {
    borderWidth: 0.5,
    borderColor: '#999',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFF',
  },
  cellTarget: { backgroundColor: '#FFF6D8' },
  cellBoxOnTarget: { backgroundColor: '#D7F5DD' },
  cellText: { fontSize: 20 },
  controls: { marginTop: SPACING.sm },
  dirRow: { flexDirection: 'row', justifyContent: 'center' },
  dirBtn: {
    width: 60,
    height: 60,
    margin: 4,
    backgroundColor: COLORS.primary,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dirText: { color: '#FFF', fontSize: 24, fontWeight: 'bold' },
  moves: { marginTop: SPACING.sm, fontSize: 18 },
  restartBtn: {
    marginTop: SPACING.sm,
    paddingHorizontal: 24,
    paddingVertical: 10,
    backgroundColor: '#666',
    borderRadius: 8,
  },
  restartText: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
  invalidText: { fontSize: 16, color: COLORS.textLight },
});

export default SokobanGame;
