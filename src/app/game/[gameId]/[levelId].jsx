// src/app/game/[gameId]/[levelId].jsx
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { hasLevel } from '../../../data/levels';
import ArrowGame from '../../../games/arrow/ArrowGame';
import BreakerGame from '../../../games/breaker/BreakerGame'; // 新增
import CrosswordGame from '../../../games/crossword/CrosswordGame';
import IdiomGame from '../../../games/idiom/IdiomGame';
import KlotskiGame from '../../../games/klotski/KlotskiGame';
import LinkGame from '../../../games/link/LinkGame'; // 新增
import MatchGame from '../../../games/match/MatchGame';
import MazeGame from '../../../games/maze/MazeGame';
import MinesweeperGame from '../../../games/minesweeper/MinesweeperGame';
import NumpuzzleGame from '../../../games/numpuzzle/NumpuzzleGame';
import PixelGame from '../../../games/pixel/PixelGame';
import puzzleGame from '../../../games/puzzle/PuzzleGame';
import ScrewGame from '../../../games/screw/ScrewGame';
import SheepGame from '../../../games/sheep/SheepGame'; // 新增
import SnakeGame from '../../../games/snake/SnakeGame';
import SokobanGame from '../../../games/sokoban/SokobanGame';
import SudokuGame from '../../../games/sudoku/SudokuGame';
import TetrisGame from '../../../games/tetris/TetrisGame';
import WaterGame from '../../../games/water/WaterGame';
import useUserStore from '../../../store/userSlice';

export default function GameScreen() {
  const { gameId, levelId } = useLocalSearchParams();
  const router = useRouter();
  const setProgress = useUserStore(state => state.setProgress);

  // action 默认 'next'：选关式游戏通关后自动进入下一关，
  // 没有下一关（最后一关 / 该游戏关卡表里没有当前关）时回到选关页。
  // 游戏层显式传 'list'（如 breaker / numpuzzle 的「返回选关」）仍回选关页。
  const handleComplete = (stars, action = 'next') => {
    const currentLevel = Number.parseInt(levelId, 10);
    // 非法 levelId 不写入进度，避免污染存档
    if (!Number.isInteger(currentLevel)) {
      router.replace(`/game/${gameId}`);
      return;
    }
    setProgress(gameId, currentLevel, stars);

    const nextLevel = currentLevel + 1;
    if (action === 'next' && hasLevel(gameId, nextLevel)) {
      router.replace(`/game/${gameId}/${nextLevel}`);
      return;
    }

    router.replace(`/game/${gameId}`);
  };

  let GameComponent;
  switch (gameId) {
    case 'sudoku':
      GameComponent = SudokuGame;
      break;
    case 'sokoban':
      GameComponent = SokobanGame;
      break;
    case 'link':
      GameComponent = LinkGame;
      break;
    case 'sheep':
      GameComponent = SheepGame;
      break;
    case 'tetris':
      GameComponent = TetrisGame;
      break;
    case 'match':
      GameComponent = MatchGame;
      break;
    case 'screw':
      GameComponent = ScrewGame;
      break;
    case 'idiom':
      GameComponent = IdiomGame;
      break;
    case 'breaker':
      GameComponent = BreakerGame;
      break;
    case 'klotski':
      GameComponent = KlotskiGame;
      break;
    case 'puzzle':
      GameComponent = puzzleGame;
      break;
    case 'numpuzzle':
      GameComponent = NumpuzzleGame;
      break;
    case 'snake':
      GameComponent = SnakeGame;
      break;
    case 'minesweeper':
      GameComponent = MinesweeperGame;
      break;
    case 'water':
      GameComponent = WaterGame;
      break;
    case 'maze':
      GameComponent = MazeGame;
      break;
    case 'crossword':
      GameComponent = CrosswordGame;
      break;
    case 'pixel':
      GameComponent = PixelGame;
      break;
    case 'arrow':
      GameComponent = ArrowGame;
      break;
    default:
      return (
        <View style={styles.container}>
          <Text>游戏 {gameId} 尚未实现</Text>
        </View>
      );
  }

  return <GameComponent levelId={Number.parseInt(levelId, 10) || 1} onComplete={handleComplete} />;
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center' },
});
