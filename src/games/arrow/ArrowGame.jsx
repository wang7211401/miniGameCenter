// src/games/arrow/ArrowGame.jsx
import { useNavigation } from 'expo-router';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { useGameSize } from '../../hooks/use-game-size';
import useUserStore from '../../store/userSlice';
import { getLevelConfig } from './levels';
import {
  computeStars,
  createGameState,
  DIRS,
  findHint,
  generateLevel,
  isArrowFree,
  MAX_LIVES,
  pressArrow,
  undoLast,
} from './arrowLogic';

const TOP_BG = '#A9B5E8';
const NAVY = '#1E2135';
const MIN_ZOOM = 0.8;
const MAX_ZOOM = 2.6;

// 箭头头部三角路径
function headTrianglePath(h, dir, cell) {
  const hw = cell * 0.31;
  const hl = cell * 0.46;
  const hb = cell * 0.1;
  if (dir === 'right') {
    return `M ${h.x + hl} ${h.y} L ${h.x - hb} ${h.y - hw} L ${h.x - hb} ${h.y + hw} Z`;
  }
  if (dir === 'left') {
    return `M ${h.x - hl} ${h.y} L ${h.x + hb} ${h.y - hw} L ${h.x + hb} ${h.y + hw} Z`;
  }
  if (dir === 'up') {
    return `M ${h.x} ${h.y - hl} L ${h.x - hw} ${h.y + hb} L ${h.x + hw} ${h.y + hb} Z`;
  }
  return `M ${h.x} ${h.y + hl} L ${h.x - hw} ${h.y - hb} L ${h.x + hw} ${h.y - hb} Z`;
}

// 把一支弯曲箭头转成 SVG 路径（线条 + 头部三角），坐标单位为棋盘基础像素
function buildArrowSvg(arrow, cell, cols) {
  const pts = arrow.cells.map(idx => ({
    x: ((idx % cols) + 0.5) * cell,
    y: (Math.floor(idx / cols) + 0.5) * cell,
  }));
  let line = '';
  if (pts.length >= 2) {
    line = `M ${pts[0].x} ${pts[0].y} ` + pts.slice(1).map(p => `L ${p.x} ${p.y}`).join(' ');
  }
  const h = pts[pts.length - 1];
  return { line, head: headTrianglePath(h, arrow.dir, cell) };
}

// 构造箭头滑出轨道：原折线 + 沿头部方向延伸出棋盘的射线
function buildSlideTrack(arrow, cell, rows, cols) {
  const pts = arrow.cells.map(idx => ({
    x: ((idx % cols) + 0.5) * cell,
    y: (Math.floor(idx / cols) + 0.5) * cell,
  }));
  const segs = pts.length - 1;
  const head = pts[pts.length - 1];
  const hr = Math.floor(arrow.head / cols);
  const hc = arrow.head % cols;
  const d = DIRS[arrow.dir];
  let exitCells;
  if (arrow.dir === 'right') exitCells = cols - hc;
  else if (arrow.dir === 'left') exitCells = hc + 1;
  else if (arrow.dir === 'up') exitCells = hr + 1;
  else exitCells = rows - hr;

  const extra = 2 * segs + exitCells + 2;
  const all = pts.slice();
  for (let m = 1; m <= extra; m++) {
    all.push({ x: head.x + d.dc * m * cell, y: head.y + d.dr * m * cell });
  }
  const cum = [0];
  for (let i = 1; i < all.length; i++) {
    const dx = all[i].x - all[i - 1].x;
    const dy = all[i].y - all[i - 1].y;
    cum.push(cum[i - 1] + Math.hypot(dx, dy));
  }
  const lenPx = segs * cell; // 箭头自身长度
  const slidePx = (segs + exitCells) * cell; // 尾端完全滑出棋盘所需距离
  return { pts: all, cum, lenPx, slidePx, exitCells, segs };
}

function pointOnTrack(pts, cum, dist) {
  if (dist <= 0) return pts[0];
  const total = cum[cum.length - 1];
  if (dist >= total) return pts[pts.length - 1];
  let lo = 0;
  let hi = cum.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= dist) lo = mid;
    else hi = mid;
  }
  const segLen = cum[lo + 1] - cum[lo] || 1;
  const t = (dist - cum[lo]) / segLen;
  return {
    x: pts[lo].x + (pts[lo + 1].x - pts[lo].x) * t,
    y: pts[lo].y + (pts[lo + 1].y - pts[lo].y) * t,
  };
}

// 取轨道上 [s, s + 箭头长度] 这一段，作为当前帧的箭头形状
function buildSlidePath(track, s) {
  const { pts, cum, lenPx } = track;
  const start = s;
  const end = s + lenPx;
  const p0 = pointOnTrack(pts, cum, start);
  const p1 = pointOnTrack(pts, cum, end);
  let d = `M ${p0.x} ${p0.y}`;
  for (let i = 1; i < cum.length - 1; i++) {
    if (cum[i] > start + 0.001 && cum[i] < end - 0.001) {
      d += ` L ${pts[i].x} ${pts[i].y}`;
    }
  }
  d += ` L ${p1.x} ${p1.y}`;
  return { line: d, head: p1 };
}

// 滑出动画组件：箭头沿自身折线逐段滑动，再沿头部方向滑出棋盘
const SlidingArrow = ({ arrow, baseCell, rows, cols, boardW, boardH, baseW, baseH, lineW, onEnd }) => {
  const track = useMemo(
    () => buildSlideTrack(arrow, baseCell, rows, cols),
    [arrow, baseCell, rows, cols]
  );
  const [progress, setProgress] = useState(0);
  const onEndRef = useRef(onEnd);
  onEndRef.current = onEnd;

  useEffect(() => {
    let raf = null;
    let startTime = null;
    const duration = Math.max(350, Math.min(900, 200 + track.exitCells * 22 + track.segs * 14));
    const tick = now => {
      if (startTime == null) startTime = now;
      const p = Math.min(1, (now - startTime) / duration);
      setProgress(p);
      if (p < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        // 多等一帧，让箭头完全滑出后的画面先渲染再卸载
        raf = requestAnimationFrame(() => {
          if (onEndRef.current) onEndRef.current();
        });
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      if (raf) cancelAnimationFrame(raf);
    };
  }, [track]);

  const { line, head } = buildSlidePath(track, progress * track.slidePx);
  const headD = headTrianglePath(head, arrow.dir, baseCell);

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 30, elevation: 30 }]}>
      <Svg width={boardW} height={boardH} viewBox={`0 0 ${baseW} ${baseH}`}>
        <Path
          d={line}
          fill="none"
          stroke={NAVY}
          strokeWidth={lineW}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path d={headD} fill={NAVY} stroke={NAVY} strokeWidth={lineW * 0.2} strokeLinejoin="round" />
      </Svg>
    </View>
  );
};

// 弹回动画组件：碰撞时整支箭头沿方向抖动后回到原位
const BouncingArrow = ({ arrow, zoom, boardW, boardH, baseW, baseH, svg, lineW, onEnd }) => {
  const anim = useRef(new Animated.Value(0)).current;
  const onEndRef = useRef(onEnd);
  onEndRef.current = onEnd;

  useEffect(() => {
    const seq = Animated.sequence([
      Animated.timing(anim, { toValue: 1, duration: 80, useNativeDriver: true }),
      Animated.timing(anim, { toValue: -0.6, duration: 110, useNativeDriver: true }),
      Animated.timing(anim, { toValue: 0, duration: 80, useNativeDriver: true }),
    ]);
    seq.start(({ finished }) => {
      if (finished && onEndRef.current) onEndRef.current();
    });
    return () => seq.stop();
  }, [anim]);

  const d = DIRS[arrow.dir];
  const amp = 8 * zoom;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {
          zIndex: 25,
          elevation: 25,
          transform: [
            { translateX: Animated.multiply(anim, d.dc * amp) },
            { translateY: Animated.multiply(anim, d.dr * amp) },
          ],
        },
      ]}
    >
      <Svg width={boardW} height={boardH} viewBox={`0 0 ${baseW} ${baseH}`}>
        {svg.line ? (
          <Path
            d={svg.line}
            fill="none"
            stroke={NAVY}
            strokeWidth={lineW}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}
        <Path d={svg.head} fill={NAVY} stroke={NAVY} strokeWidth={lineW * 0.2} strokeLinejoin="round" />
      </Svg>
    </Animated.View>
  );
};

// ---------- 图标 ----------
const GearIcon = () => (
  <Svg width={26} height={26} viewBox="0 0 32 32">
    {[0, 45, 90, 135, 180, 225, 270, 315].map(deg => (
      <Rect
        key={deg}
        x={14}
        y={1}
        width={4}
        height={6}
        rx={1}
        fill="#FFFFFF"
        transform={`rotate(${deg} 16 16)`}
      />
    ))}
    <Circle cx={16} cy={16} r={10} fill="#FFFFFF" />
    <Circle cx={16} cy={16} r={4.2} fill="#3FA4EF" />
  </Svg>
);

const EyeIcon = () => (
  <Svg width={28} height={22} viewBox="0 0 32 24">
    <Path
      d="M2 12 C6 5 11 3 16 3 C21 3 26 5 30 12 C26 19 21 21 16 21 C11 21 6 19 2 12 Z"
      stroke="#FFFFFF"
      strokeWidth={2.6}
      fill="none"
      strokeLinejoin="round"
    />
    <Circle cx={16} cy={12} r={5.5} fill="#FFFFFF" />
    <Circle cx={16} cy={12} r={2.6} fill="#3FA4EF" />
  </Svg>
);

const RefreshIcon = () => (
  <Svg width={22} height={22} viewBox="0 0 24 24">
    <Path
      d="M19 8 A8 8 0 1 0 20 14"
      stroke="#FFFFFF"
      strokeWidth={2.6}
      fill="none"
      strokeLinecap="round"
    />
    <Path
      d="M19 3 L19 8 L14 8"
      stroke="#FFFFFF"
      strokeWidth={2.6}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

const CloseIcon = () => (
  <Svg width={20} height={20} viewBox="0 0 22 22">
    <Circle cx={11} cy={11} r={9} stroke="#FFFFFF" strokeWidth={2} fill="none" />
    <Line x1={7.5} y1={7.5} x2={14.5} y2={14.5} stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" />
    <Line x1={14.5} y1={7.5} x2={7.5} y2={14.5} stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" />
  </Svg>
);

const HeartIcon = ({ filled }) => (
  <Svg width={22} height={20} viewBox="0 0 24 22">
    <Path
      d="M12 20.5 C12 20.5 1.5 14.5 1.5 7.5 C1.5 4 4 1.5 7 1.5 C9 1.5 11 2.8 12 4.6 C13 2.8 15 1.5 17 1.5 C20 1.5 22.5 4 22.5 7.5 C22.5 14.5 12 20.5 12 20.5 Z"
      fill={filled ? '#FF5A6E' : '#D8D8E5'}
    />
  </Svg>
);

const BulbIcon = () => (
  <Svg width={30} height={34} viewBox="0 0 32 36">
    <Path
      d="M16 3 C9.8 3 5.5 7.4 5.5 13 C5.5 16.8 7.6 19.6 10.4 21.4 L10.4 24.5 L21.6 24.5 L21.6 21.4 C24.4 19.6 26.5 16.8 26.5 13 C26.5 7.4 22.2 3 16 3 Z"
      fill="#FFFFFF"
    />
    <Rect x={11.5} y={26} width={9} height={2.6} rx={1.3} fill="#FFFFFF" />
    <Rect x={12.5} y={30} width={7} height={2.6} rx={1.3} fill="#FFFFFF" />
    <Path
      d="M12 8 C10.6 9.6 10 11.4 10 13"
      stroke="#B3D9F7"
      strokeWidth={1.8}
      fill="none"
      strokeLinecap="round"
    />
  </Svg>
);

const ZoomIcon = ({ plus }) => (
  <Svg width={26} height={26} viewBox="0 0 28 28">
    <Circle cx={12} cy={12} r={8.5} stroke="#3E4C7A" strokeWidth={2.4} fill="none" />
    <Line x1={18.5} y1={18.5} x2={24.5} y2={24.5} stroke="#3E4C7A" strokeWidth={2.6} strokeLinecap="round" />
    <Line x1={8} y1={12} x2={16} y2={12} stroke="#3E4C7A" strokeWidth={2.4} strokeLinecap="round" />
    {plus && <Line x1={12} y1={8} x2={12} y2={16} stroke="#3E4C7A" strokeWidth={2.4} strokeLinecap="round" />}
  </Svg>
);

const VideoBadge = () => (
  <Svg width={22} height={18} viewBox="0 0 24 20">
    <Rect x={1} y={3} width={16} height={14} rx={3} fill="#FFFFFF" />
    <Path d="M17 8.5 L22.5 5.5 L22.5 14.5 L17 11.5 Z" fill="#FFFFFF" />
    <Path d="M7 7 L12 10 L7 13 Z" fill="#2E3558" />
  </Svg>
);

const ArrowGame = ({ levelId, onComplete }) => {
  const { width, height } = useGameSize();
  const insets = useSafeAreaInsets();
  const level = getLevelConfig(levelId || 1);
  const navigation = useNavigation();

  // 同一关布局固定（重开不换图）
  const board = useMemo(() => generateLevel(level, level.id * 1000003 + 17), [level]);
  const totalArrows = board.arrows.length;

  // 棋盘基础格子尺寸：不取整，让迷宫尽可能铺满内容区域（可通过底部滑条放大）
  const baseCell = Math.max(
    6,
    Math.min(
      60,
      Math.min(
        (width - 12) / board.cols,
        (height - (insets.top + insets.bottom + 170)) / board.rows
      )
    )
  );
  const baseW = baseCell * board.cols;
  const baseH = baseCell * board.rows;

  // 每支箭头的 SVG 路径（随格子尺寸变化）
  const arrowSvg = useMemo(() => {
    const map = new Map();
    for (const a of board.arrows) {
      map.set(a.id, buildArrowSvg(a, baseCell, board.cols));
    }
    return map;
  }, [board, baseCell]);

  const [game, setGame] = useState(() => createGameState(board));
  const gameRef = useRef(game);
  gameRef.current = game;

  const [zoom, setZoom] = useState(1);
  const [showFree, setShowFree] = useState(false);
  const [guideOn, setGuideOn] = useState(false);
  const [hintId, setHintId] = useState(null);
  const [hitCell, setHitCell] = useState(null);
  const [flyers, setFlyers] = useState([]);
  const [bouncing, setBouncing] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [trackW, setTrackW] = useState(0);

  const reportedRef = useRef(false);
  const flyerKeyRef = useRef(0);
  const hintTimerRef = useRef(null);
  const hitTimerRef = useRef(null);
  const trackWRef = useRef(0);

  // 隐藏系统导航栏，还原参考图的全屏布局
  useEffect(() => {
    navigation.setOptions({ headerShown: false });
  }, [navigation]);

  const resetRound = useCallback(() => {
    const fresh = createGameState(board);
    gameRef.current = fresh;
    setGame(fresh);
    setFlyers([]);
    setBouncing(null);
    setHintId(null);
    setHitCell(null);
    reportedRef.current = false;
    flyerKeyRef.current = 0;
  }, [board]);

  useEffect(() => {
    resetRound();
    setZoom(1);
    return () => {
      if (hintTimerRef.current) clearTimeout(hintTimerRef.current);
      if (hitTimerRef.current) clearTimeout(hitTimerRef.current);
    };
  }, [resetRound]);

  // ---------- 胜利结算 ----------
  useEffect(() => {
    if (game.status !== 'won' || reportedRef.current) return;
    if (gameRef.current !== game) return; // 切关首帧的旧状态，忽略
    reportedRef.current = true;
    const stars = computeStars(game.mistakes);
    useUserStore.getState().recordBestMoves('arrow', level.id, game.moves + game.mistakes);
    Alert.alert(
      '🎉 过关！',
      `第 ${level.id} 关 · 共 ${totalArrows} 支箭头 · 失误 ${game.mistakes} 次 · 获得 ${stars} 星`,
      [
        { text: '下一关', onPress: () => onComplete && onComplete(stars) },
        { text: '选关', style: 'cancel', onPress: () => onComplete && onComplete(stars, 'list') },
      ]
    );
  }, [game, level.id, totalArrows, onComplete]);

  // ---------- 失败提示 ----------
  useEffect(() => {
    if (game.status !== 'lost') return;
    if (gameRef.current !== game) return;
    Alert.alert('💔 挑战失败', '3 次机会已用完，是否重新挑战？', [
      { text: '重试', onPress: resetRound },
      { text: '返回选关', style: 'cancel', onPress: () => navigation.goBack() },
    ]);
  }, [game, resetRound, navigation]);

  // ---------- 点击箭头 ----------
  const handleArrowPress = useCallback((id) => {
    const prev = gameRef.current;
    if (prev.status !== 'playing') return;
    const arrow = prev.arrows.find(a => a.id === id);
    if (!arrow) return;

    const { state: next, result, blocker } = pressArrow(board, prev, id);
    if (result === 'ignored') return;
    gameRef.current = next;
    setGame(next);
    setHintId(null);

    if (result === 'released') {
      const key = ++flyerKeyRef.current;
      setFlyers(f => [...f, { key, arrow }]);
    } else if (result === 'blocked') {
      const key = ++flyerKeyRef.current;
      setBouncing({ key, arrow });
      if (blocker) {
        setHitCell({ r: blocker.r, c: blocker.c });
        if (hitTimerRef.current) clearTimeout(hitTimerRef.current);
        hitTimerRef.current = setTimeout(() => setHitCell(null), 400);
      }
    }
  }, [board]);

  // 棋盘点击：按格子定位所属箭头（整支弯曲箭头任意位置可点）
  const handleBoardPress = useCallback((evt) => {
    if (gameRef.current.status !== 'playing') return;
    const cellPx = baseCell * zoom;
    const x = evt.nativeEvent.locationX;
    const y = evt.nativeEvent.locationY;
    if (x == null || y == null) return;
    const c = Math.floor(x / cellPx);
    const r = Math.floor(y / cellPx);
    if (r < 0 || r >= board.rows || c < 0 || c >= board.cols) return;
    const id = gameRef.current.owner[r * board.cols + c];
    if (id > 0) handleArrowPress(id);
  }, [board, baseCell, zoom, handleArrowPress]);

  // ---------- 撤销 ----------
  const handleUndo = useCallback(() => {
    const prev = gameRef.current;
    const next = undoLast(board, prev);
    if (next === prev) return;
    const last = prev.history[prev.history.length - 1];
    gameRef.current = next;
    setGame(next);
    setHintId(null);
    if (last) setFlyers(f => f.filter(x => x.arrow.id !== last.id));
  }, [board]);

  // ---------- 提示 ----------
  const handleHint = useCallback(() => {
    const prev = gameRef.current;
    if (prev.status !== 'playing') return;
    const id = findHint(board, prev);
    if (id == null) return;
    setHintId(id);
    if (hintTimerRef.current) clearTimeout(hintTimerRef.current);
    hintTimerRef.current = setTimeout(() => setHintId(null), 2600);
  }, [board]);

  // ---------- 暂停 / 继续 ----------
  const togglePause = useCallback(() => {
    const prev = gameRef.current;
    if (prev.status !== 'playing' && prev.status !== 'paused') return;
    const next = { ...prev, status: prev.status === 'playing' ? 'paused' : 'playing' };
    gameRef.current = next;
    setGame(next);
  }, []);

  // ---------- 缩放滑条 ----------
  const setZoomFromRatio = useCallback((ratio) => {
    const r = Math.max(0, Math.min(1, ratio));
    setZoom(MIN_ZOOM + r * (MAX_ZOOM - MIN_ZOOM));
  }, []);
  const zoomBy = useCallback((delta) => {
    setZoom(z => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, +(z + delta).toFixed(2))));
  }, []);

  const sliderPan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        const w = trackWRef.current || 1;
        setZoomFromRatio(evt.nativeEvent.locationX / w);
      },
      onPanResponderMove: (evt) => {
        const w = trackWRef.current || 1;
        setZoomFromRatio(evt.nativeEvent.locationX / w);
      },
    })
  ).current;

  // ---------- 派生数据 ----------
  const freeIds = useMemo(() => {
    if (!showFree || game.status !== 'playing') return null;
    const set = new Set();
    for (const a of game.arrows) {
      if (isArrowFree(a, game.owner, board)) set.add(a.id);
    }
    return set;
  }, [showFree, game.arrows, game.owner, game.status, board]);

  const cellPx = baseCell * zoom;
  const boardW = baseW * zoom;
  const boardH = baseH * zoom;
  const zoomRatio = (zoom - MIN_ZOOM) / (MAX_ZOOM - MIN_ZOOM);
  const thumbLeft = Math.max(0, Math.min(Math.max(0, trackW - 22), zoomRatio * trackW - 11));
  const playing = game.status === 'playing';
  const lineW = Math.max(1.6, baseCell * 0.24);

  // 辅助线：所有箭头线段下方的淡色点线（按初始棋盘绘制，箭头移出后仍保留）
  const guideStroke = lineW * 1.9;
  const guidePaths = guideOn
    ? board.arrows.map(a => {
        const svg = arrowSvg.get(a.id);
        if (!svg || !svg.line) return null;
        return (
          <Path
            key={`guide-${a.id}`}
            d={svg.line}
            fill="none"
            stroke="#C9D4F2"
            strokeWidth={guideStroke}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={[0.1, guideStroke * 2.2]}
          />
        );
      })
    : null;

  const renderArrowPaths = (arrow, strokeW, color, highlight) => {
    const svg = arrowSvg.get(arrow.id);
    if (!svg) return null;
    if (highlight) {
      return (
        <Fragment key={`hl-${arrow.id}`}>
          {svg.line ? (
            <Path
              d={svg.line}
              fill="none"
              stroke={color}
              strokeWidth={strokeW * 2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={highlight.opacity}
            />
          ) : null}
          <Path
            d={svg.head}
            fill={color}
            stroke={color}
            strokeWidth={strokeW * 1.3}
            strokeLinejoin="round"
            opacity={highlight.opacity}
          />
        </Fragment>
      );
    }
    return (
      <Fragment key={`a-${arrow.id}`}>
        {svg.line ? (
          <Path
            d={svg.line}
            fill="none"
            stroke={color}
            strokeWidth={strokeW}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}
        <Path d={svg.head} fill={color} stroke={color} strokeWidth={strokeW * 0.2} strokeLinejoin="round" />
      </Fragment>
    );
  };

  return (
    <View style={styles.root}>
      {/* 顶部栏 */}
      <View style={[styles.topBar, { paddingTop: insets.top + 10 }]}>
        <View style={styles.topRow}>
          <View style={styles.topLeft}>
            <TouchableOpacity
              style={styles.blueCircle}
              activeOpacity={0.8}
              onPress={() => setMenuOpen(true)}
            >
              <GearIcon />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.blueCircle, showFree && styles.blueCircleActive]}
              activeOpacity={0.8}
              onPress={() => setShowFree(v => !v)}
            >
              <EyeIcon />
            </TouchableOpacity>
          </View>
          <View style={styles.topRight}>
            <TouchableOpacity style={styles.refreshCircle} activeOpacity={0.8} onPress={resetRound}>
              <RefreshIcon />
            </TouchableOpacity>
            <View style={styles.capsule}>
              <TouchableOpacity style={styles.capsuleBtn} onPress={() => setMenuOpen(true)}>
                <Text style={styles.capsuleDots}>•••</Text>
              </TouchableOpacity>
              <View style={styles.capsuleDivider} />
              <TouchableOpacity style={styles.capsuleBtn} onPress={() => navigation.goBack()}>
                <CloseIcon />
              </TouchableOpacity>
            </View>
          </View>
        </View>
        <View style={[styles.centerBlock, { top: insets.top + 4 }]} pointerEvents="none">
          <Text style={styles.levelText}>关卡: {level.id}</Text>
          <View style={styles.heartsRow}>
            {[0, 1, 2].map(i => (
              <HeartIcon key={i} filled={i < game.lives} />
            ))}
          </View>
        </View>
      </View>

      {/* 棋盘区 */}
      <View style={styles.boardArea}>
        <ScrollView
          style={styles.vScroll}
          contentContainerStyle={styles.vContent}
          showsVerticalScrollIndicator={false}
          bounces={false}
          nestedScrollEnabled
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            bounces={false}
            nestedScrollEnabled
            contentContainerStyle={styles.hContent}
          >
            <Pressable
              onPress={handleBoardPress}
              style={[styles.board, { width: boardW, height: boardH }]}
            >
              <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                <Svg width={boardW} height={boardH} viewBox={`0 0 ${baseW} ${baseH}`}>
                  <Rect x={0} y={0} width={baseW} height={baseH} fill="#FFFFFF" />
                  {guidePaths}

                  {/* 高亮：提示 / 透视当前可释放箭头 */}
                  {game.arrows.map(a => {
                    const isHint = hintId === a.id;
                    const isFree = freeIds && freeIds.has(a.id);
                    if (!isHint && !isFree) return null;
                    return renderArrowPaths(
                      a,
                      lineW,
                      isHint ? '#FFB300' : '#FFD54F',
                      { opacity: isHint ? 0.85 : 0.55 }
                    );
                  })}

                  {/* 弯曲箭头 */}
                  {game.arrows.map(a => {
                    if (bouncing && bouncing.arrow.id === a.id) return null;
                    return renderArrowPaths(a, lineW, NAVY, null);
                  })}
                </Svg>

                {/* 碰撞高亮 */}
                {hitCell && (
                  <View
                    style={{
                      position: 'absolute',
                      left: hitCell.c * cellPx,
                      top: hitCell.r * cellPx,
                      width: cellPx,
                      height: cellPx,
                      borderWidth: 2,
                      borderColor: '#FF4D5E',
                      borderRadius: baseCell * 0.2 * zoom,
                      backgroundColor: 'rgba(255,77,94,0.22)',
                      zIndex: 15,
                    }}
                  />
                )}

                {/* 弹回动画层 */}
                {bouncing && (() => {
                  const svg = arrowSvg.get(bouncing.arrow.id);
                  if (!svg) return null;
                  return (
                    <BouncingArrow
                      key={bouncing.key}
                      arrow={bouncing.arrow}
                      zoom={zoom}
                      boardW={boardW}
                      boardH={boardH}
                      baseW={baseW}
                      baseH={baseH}
                      svg={svg}
                      lineW={lineW}
                      onEnd={() => setBouncing(b => (b && b.key === bouncing.key ? null : b))}
                    />
                  );
                })()}

                {/* 滑出动画层 */}
                {flyers.map(f => (
                  <SlidingArrow
                    key={f.key}
                    arrow={f.arrow}
                    baseCell={baseCell}
                    rows={board.rows}
                    cols={board.cols}
                    boardW={boardW}
                    boardH={boardH}
                    baseW={baseW}
                    baseH={baseH}
                    lineW={lineW}
                    onEnd={() => setFlyers(list => list.filter(x => x.key !== f.key))}
                  />
                ))}
              </View>
            </Pressable>
          </ScrollView>
        </ScrollView>
      </View>

      {/* 底部栏 */}
      <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 8 }]}>
        <View style={styles.bottomSide}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={handleHint}
            disabled={!playing}
            style={styles.bottomBtnWrap}
          >
            <View style={[styles.bigBlueCircle, !playing && styles.disabled]}>
              <BulbIcon />
              <View style={styles.videoBadge}>
                <VideoBadge />
              </View>
            </View>
            <Text style={styles.bottomLabel}>提示</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.sliderPill}>
          <TouchableOpacity activeOpacity={0.7} onPress={() => zoomBy(-0.2)} style={styles.zoomBtn}>
            <ZoomIcon plus={false} />
          </TouchableOpacity>
          <View
            style={styles.track}
            onLayout={(e) => {
              const w = e.nativeEvent.layout.width;
              trackWRef.current = w;
              setTrackW(w);
            }}
            {...sliderPan.panHandlers}
          >
            <View
              pointerEvents="none"
              style={[styles.trackFill, { width: trackW ? Math.max(0, zoomRatio * trackW) : 0 }]}
            />
            <View pointerEvents="none" style={[styles.thumb, { left: thumbLeft }]} />
          </View>
          <TouchableOpacity activeOpacity={0.7} onPress={() => zoomBy(0.2)} style={styles.zoomBtn}>
            <ZoomIcon plus />
          </TouchableOpacity>
        </View>

        <View style={styles.bottomSide}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => setGuideOn(v => !v)}
            style={styles.bottomBtnWrap}
          >
            <View style={[styles.bigBlueCircle, guideOn && styles.bigBlueCircleActive]}>
              <Text style={styles.hashText}>#</Text>
              <View style={styles.videoBadge}>
                <VideoBadge />
              </View>
            </View>
            <Text style={styles.bottomLabel}>辅助线</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* 暂停遮罩 */}
      {game.status === 'paused' && (
        <View style={styles.pauseOverlay}>
          <Text style={styles.pauseTitle}>⏸ 已暂停</Text>
          <TouchableOpacity style={styles.pausePrimary} onPress={togglePause}>
            <Text style={styles.pausePrimaryText}>继续游戏</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.pauseSecondary} onPress={resetRound}>
            <Text style={styles.pauseSecondaryText}>重新开始</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* 菜单 */}
      <Modal
        transparent
        visible={menuOpen}
        animationType="fade"
        onRequestClose={() => setMenuOpen(false)}
      >
        <View style={styles.modalRoot}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setMenuOpen(false)} />
          <Pressable style={styles.menuCard} onPress={() => {}}>
            <Text style={styles.menuTitle}>菜单</Text>
            <TouchableOpacity
              style={styles.menuBtn}
              onPress={() => {
                setMenuOpen(false);
                togglePause();
              }}
            >
              <Text style={styles.menuBtnText}>
                {game.status === 'paused' ? '▶ 继续游戏' : '⏸ 暂停游戏'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.menuBtn,
                (game.moves === 0 || !playing) && styles.menuBtnDisabled,
              ]}
              disabled={game.moves === 0 || !playing}
              onPress={() => {
                setMenuOpen(false);
                handleUndo();
              }}
            >
              <Text style={styles.menuBtnText}>↩ 撤销一步</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.menuBtn}
              onPress={() => {
                setMenuOpen(false);
                resetRound();
              }}
            >
              <Text style={styles.menuBtnText}>🔄 重新开始</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.menuBtn}
              onPress={() => {
                setMenuOpen(false);
                navigation.goBack();
              }}
            >
              <Text style={styles.menuBtnText}>🗂 返回选关</Text>
            </TouchableOpacity>
          </Pressable>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
  topBar: {
    backgroundColor: TOP_BG,
    paddingHorizontal: 14,
    paddingBottom: 14,
  },
  topRow: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  blueCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#3FA4EF',
    borderWidth: 2,
    borderColor: '#8ED1FF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2A4C8A',
    shadowOpacity: 0.35,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
  blueCircleActive: { borderColor: '#FFE082', backgroundColor: '#2E8FE0' },
  refreshCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#7F8AB8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  capsule: {
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(92,104,148,0.78)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  capsuleBtn: {
    paddingHorizontal: 10,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  capsuleDots: { color: '#FFFFFF', fontSize: 16, fontWeight: '900', letterSpacing: 1 },
  capsuleDivider: { width: 1, height: 18, backgroundColor: 'rgba(255,255,255,0.55)' },
  centerBlock: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  levelText: {
    color: '#FFFFFF',
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: 1,
    textShadowColor: '#6B7BB8',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 3,
  },
  heartsRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  boardArea: { flex: 1, backgroundColor: '#FFFFFF' },
  vScroll: { flex: 1 },
  vContent: { flexGrow: 1, justifyContent: 'center' },
  hContent: { flexGrow: 1, justifyContent: 'center', alignItems: 'center' },
  board: { position: 'relative', backgroundColor: '#FFFFFF', overflow: 'hidden' },
  bottomBar: {
    backgroundColor: TOP_BG,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  bottomSide: { width: 70, alignItems: 'center' },
  bottomBtnWrap: { alignItems: 'center' },
  bigBlueCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#4A9FE8',
    borderWidth: 2,
    borderColor: '#9AD5FF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2A4C8A',
    shadowOpacity: 0.35,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
  bigBlueCircleActive: { backgroundColor: '#2E8FE0', borderColor: '#FFE082' },
  disabled: { opacity: 0.5 },
  bottomLabel: {
    marginTop: -8,
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
    textShadowColor: '#4A5B94',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  videoBadge: { position: 'absolute', top: -4, right: -8 },
  hashText: { color: '#FFFFFF', fontSize: 26, fontWeight: '900', marginTop: -2 },
  sliderPill: {
    flex: 1,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    marginHorizontal: 8,
    shadowColor: '#5A6AA8',
    shadowOpacity: 0.18,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  zoomBtn: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  track: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#BFC3CC',
    justifyContent: 'center',
    marginHorizontal: 4,
  },
  trackFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#7FA8E8',
  },
  thumb: {
    position: 'absolute',
    top: -7,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#3F9BF0',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  modalRoot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(20,24,40,0.55)',
  },
  menuCard: { width: 260, borderRadius: 18, backgroundColor: '#FFFFFF', padding: 18 },
  menuTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#2D3558',
    textAlign: 'center',
    marginBottom: 12,
  },
  menuBtn: {
    backgroundColor: '#4A9FE8',
    borderRadius: 14,
    paddingVertical: 11,
    alignItems: 'center',
    marginBottom: 10,
  },
  menuBtnDisabled: { opacity: 0.45 },
  menuBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  pauseOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(24,30,58,0.62)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 40,
  },
  pauseTitle: { color: '#FFFFFF', fontSize: 24, fontWeight: '900', marginBottom: 18 },
  pausePrimary: {
    backgroundColor: '#4A9FE8',
    paddingHorizontal: 34,
    paddingVertical: 12,
    borderRadius: 24,
  },
  pausePrimaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '900' },
  pauseSecondary: {
    marginTop: 12,
    backgroundColor: '#7F8AB8',
    paddingHorizontal: 28,
    paddingVertical: 10,
    borderRadius: 22,
  },
  pauseSecondaryText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});

export default ArrowGame;
