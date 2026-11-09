import { useSyncExternalStore } from 'react';
import { useWindowDimensions } from 'react-native';

/**
 * 静态导出 / SSR 阶段没有浏览器窗口，Dimensions 返回 0，
 * 直接用它会算出 0 或负数的棋盘尺寸，并造成 hydration 前后首帧不一致。
 *
 * 这里统一兜底：服务端和客户端首帧都返回固定尺寸，挂载完成后再切换为真实窗口尺寸；
 * 原生端没有 SSR，首帧直接拿到真实尺寸，表现与改动前一致。
 */
export const FALLBACK_GAME_WIDTH = 375;
export const FALLBACK_GAME_HEIGHT = 667;

const subscribe = () => () => {};

function useHasHydrated() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );
}

export function useGameSize() {
  const hasHydrated = useHasHydrated();
  const { width, height } = useWindowDimensions();

  if (!hasHydrated || width <= 0 || height <= 0) {
    return { width: FALLBACK_GAME_WIDTH, height: FALLBACK_GAME_HEIGHT };
  }

  return { width, height };
}

/**
 * 用于依赖顶层尺寸常量、无法安全改为运行时取值的场景：
 * 客户端就绪前不渲染游戏本体，避免 SSR 输出 0 / 负坐标布局。
 */
export function useClientReady() {
  return useHasHydrated();
}
