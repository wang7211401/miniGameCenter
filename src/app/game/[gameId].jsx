import { useLocalSearchParams, useRouter } from 'expo-router';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import LevelCard from '../../components/LevelCard';
import { COLORS, SPACING } from '../../constants/theme';
import { gameLevels } from '../../data/levels';
import useUserStore from '../../store/userSlice';

export default function LevelListScreen() {
  const { gameId } = useLocalSearchParams();
  const router = useRouter();
  const levels = gameLevels[gameId] || [];

  // 订阅当前游戏的进度，返回选关页时星级/解锁状态才会刷新
  const gameProgress = useUserStore((state) => state.progress[gameId]);

  const handleLevelPress = (level) => {
    router.push(`/game/${gameId}/${level.id}`);
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{gameId.toUpperCase()} 关卡</Text>
      {levels.length === 0 ? (
        <Text style={styles.empty}>该游戏暂无关卡数据</Text>
      ) : (
        <FlatList
          data={levels}
          keyExtractor={(item) => item.id.toString()}
          renderItem={({ item }) => {
            const stars = gameProgress?.stars?.[item.id] || 0;
            const unlocked = gameProgress ? item.id <= gameProgress.currentLevel : item.id === 1;
            return (
              <LevelCard
                level={item.id}
                stars={stars}
                unlocked={unlocked}
                onPress={() => handleLevelPress(item)}
              />
            );
          }}
          contentContainerStyle={styles.list}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  title: { fontSize: 24, fontWeight: 'bold', padding: SPACING.md, textAlign: 'center' },
  list: { padding: SPACING.md },
  empty: { textAlign: 'center', marginTop: 40, fontSize: 16, color: COLORS.textLight },
});