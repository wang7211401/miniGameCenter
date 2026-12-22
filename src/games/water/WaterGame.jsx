// src/games/water/WaterGame.jsx
// 颜色倒水：参考截图重做的咖啡杯/隐藏层/视频空瓶/道具界面
import { useNavigation } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { useGameSize } from '../../hooks/use-game-size';
import useUserStore from '../../store/userSlice';
import { getLevelConfig } from './levels';
import {
  canPour,
  generateLevel,
  hint,
  isWon,
  PALETTE,
  pour,
  shuffleTubes,
} from './waterLogic';

const BG = '#3D3D60';
const SHELF_BG = '#47476B';
const HIDDEN_FILL = '#3B3B3B';
const CUP_BODY = '#EFE9DF';
const CUP_SLEEVE = '#C9A57E';
const CUP_TEAL = '#2FA8C9';
const CUP_ORANGE = '#F58220';
const BAGS = ['#F58220', '#2FA8C9', null, null];

const fmtTime = (seconds) => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

// ---------- 图标 ----------
const GearIcon = () => (
  <Svg width={25} height={25} viewBox="0 0 32 32">
    {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
      <Rect
        key={deg}
        x={13.2}
        y={2}
        width={5.6}
        height={7.4}
        rx={1.6}
        fill="#2F5BC4"
        transform={`rotate(${deg} 16 16)`}
      />
    ))}
    <Circle cx={16} cy={16} r={10} fill="#2F5BC4" />
    <Circle cx={16} cy={16} r={4.6} fill="#8FB4F5" />
  </Svg>
);

const CoinIcon = () => (
  <Svg width={36} height={36} viewBox="0 0 40 40">
    <Circle cx={20} cy={20} r={18} fill="#D99A1B" />
    <Circle cx={20} cy={19} r={15.4} fill="#F6C93A" />
    <Circle cx={20} cy={19} r={11.2} fill="#F9DA5C" />
    <Circle cx={20} cy={19} r={6.4} fill="#F2C33A" />
  </Svg>
);

const HeartIcon = ({ count }) => (
  <Svg width={36} height={34} viewBox="0 0 40 38">
    <Path
      d="M20 35 C20 35 3 25 3 13 C3 7 7.5 3 12.5 3 C15.8 3 18.6 4.9 20 7.6 C21.4 4.9 24.2 3 27.5 3 C32.5 3 37 7 37 13 C37 25 20 35 20 35 Z"
      fill="#E8402F"
      stroke="#B02A1E"
      strokeWidth={2.2}
    />
    <Path
      d="M9 9 C8 10.6 7.6 12 7.6 13.4"
      stroke="#FF8B7E"
      strokeWidth={2.4}
      strokeLinecap="round"
      fill="none"
    />
    <SvgText x={20} y={23} fontSize={16} fontWeight="bold" fill="#FFFFFF" textAnchor="middle">
      {count}
    </SvgText>
  </Svg>
);

const ClockIcon = () => (
  <Svg width={16} height={16} viewBox="0 0 24 24">
    <Circle cx={12} cy={13} r={8.6} fill="#FFFFFF" />
    <Path d="M12 8 L12 13 L15.5 15" stroke="#2D2D4E" strokeWidth={2.2} strokeLinecap="round" fill="none" />
    <Rect x={9} y={1.6} width={6} height={3} rx={1.2} fill="#FFFFFF" />
  </Svg>
);

const VideoBadge = ({ size = 24, cutout = '#4E5A84' }) => (
  <Svg width={size} height={size * 0.84} viewBox="0 0 24 20">
    <Rect x={1} y={3} width={16} height={14} rx={3.5} fill="#FFFFFF" />
    <Path d="M17 8.5 L22.5 5.5 L22.5 14.5 L17 11.5 Z" fill="#FFFFFF" />
    <Path d="M7 7 L12.2 10 L7 13 Z" fill={cutout} />
  </Svg>
);

const StarIcon = ({ filled }) => (
  <Svg width={34} height={34} viewBox="0 0 36 36">
    <Path
      d="M18 2 L22.6 12.2 L33.8 13.6 L25.4 21.2 L27.7 32.2 L18 26.6 L8.3 32.2 L10.6 21.2 L2.2 13.6 L13.4 12.2 Z"
      fill={filled ? '#F6CB3C' : '#55557A'}
      stroke={filled ? '#B8860B' : '#44446A'}
      strokeWidth={2}
      strokeLinejoin="round"
    />
  </Svg>
);

const ShuffleIcon = () => (
  <Svg width={48} height={42} viewBox="0 0 64 56">
    <G strokeLinecap="round" strokeLinejoin="round" fill="none">
      <Path d="M10 40 C22 40 26 30 34 22 C40 16 46 14 52 14" stroke="#8A6414" strokeWidth={12} />
      <Path d="M10 40 C22 40 26 30 34 22 C40 16 46 14 52 14" stroke="#F6CB3C" strokeWidth={8} />
      <Path d="M44 6 L56 14 L46 24" stroke="#8A6414" strokeWidth={12} />
      <Path d="M44 6 L56 14 L46 24" stroke="#F6CB3C" strokeWidth={8} />
      <Path d="M10 16 C22 16 26 26 34 34 C40 40 46 42 52 42" stroke="#8A6414" strokeWidth={12} />
      <Path d="M10 16 C22 16 26 26 34 34 C40 40 46 42 52 42" stroke="#F6CB3C" strokeWidth={8} />
      <Path d="M44 50 L56 42 L46 32" stroke="#8A6414" strokeWidth={12} />
      <Path d="M44 50 L56 42 L46 32" stroke="#F6CB3C" strokeWidth={8} />
    </G>
  </Svg>
);

const UndoIcon = () => (
  <Svg width={42} height={42} viewBox="0 0 56 56">
    <Path
      d="M42 18 A16 16 0 1 0 42 38"
      stroke="#8A6414"
      strokeWidth={11}
      fill="none"
      strokeLinecap="round"
    />
    <Path
      d="M42 18 A16 16 0 1 0 42 38"
      stroke="#F6CB3C"
      strokeWidth={7}
      fill="none"
      strokeLinecap="round"
    />
    <Path d="M38 10 L50 18 L38 26 Z" fill="#8A6414" stroke="#8A6414" strokeWidth={4} strokeLinejoin="round" />
    <Path d="M38 10 L50 18 L38 26 Z" fill="#F6CB3C" stroke="#F6CB3C" strokeWidth={2} strokeLinejoin="round" />
  </Svg>
);

const HintBottleIcon = () => (
  <Svg width={38} height={42} viewBox="0 0 48 56">
    <Rect x={20} y={5} width={8} height={6} rx={2} fill="#8A6414" />
    <Path
      d="M20 11 L28 11 L28 16 C33 19 35 23 35 28 L35 46 C35 50 32 52 28 52 L20 52 C16 52 13 50 13 46 L13 28 C13 23 15 19 20 16 Z"
      fill="#E8C56A"
      stroke="#8A6414"
      strokeWidth={3}
    />
    <Path
      d="M18 22 C16 25 16 30 16 34 L16 44"
      stroke="#F7E4A8"
      strokeWidth={3}
      strokeLinecap="round"
      fill="none"
    />
    <Path d="M8 14 L9.5 18 L13.5 19.5 L9.5 21 L8 25 L6.5 21 L2.5 19.5 L6.5 18 Z" fill="#F4E3B0" />
    <Path d="M40 24 L41 27 L44 28 L41 29 L40 32 L39 29 L36 28 L39 27 Z" fill="#F4E3B0" />
    <Path d="M38 40 L39 42.5 L41.5 43.5 L39 44.5 L38 47 L37 44.5 L34.5 43.5 L37 42.5 Z" fill="#F4E3B0" />
  </Svg>
);

// ---------- 货架纸袋 ----------
const BagSvg = ({ color }) => {
  const dark = !color;
  const front = dark ? '#3B3B40' : '#EFE9E1';
  const side = dark ? '#2A2A2E' : color;
  const handle = dark ? '#3B3B40' : color;
  return (
    <Svg width="100%" height="100%" viewBox="0 0 140 210">
      <Path
        d="M44 72 C44 26 74 20 76 70"
        stroke={handle}
        strokeWidth={9}
        fill="none"
        strokeLinecap="round"
      />
      <Path
        d="M60 70 C60 34 88 28 92 68"
        stroke={handle}
        strokeWidth={8}
        fill="none"
        strokeLinecap="round"
        opacity={0.85}
      />
      <Path d="M98 66 L122 78 L114 196 L98 202 Z" fill={side} />
      <Path d="M22 66 L98 66 L98 202 L30 202 Q22 202 22 192 Z" fill={front} />
      <Path d="M22 66 L98 66" stroke="rgba(0,0,0,0.12)" strokeWidth={2} />
      <Path d="M98 66 L98 202" stroke="rgba(0,0,0,0.12)" strokeWidth={2} />
      {dark ? (
        <>
          <Rect x={42} y={112} width={34} height={26} rx={6} fill="#FFFFFF" />
          <Path d="M76 120 L88 113 L88 137 L76 130 Z" fill="#FFFFFF" />
          <Path d="M52 118 L62 125 L52 132 Z" fill="#3B3B40" />
        </>
      ) : (
        <>
          <Rect x={50} y={92} width={14} height={12} rx={2} fill={color} />
          <Path
            d="M50 104 L64 104 L70 116 L70 168 Q70 176 62 176 L52 176 Q44 176 44 168 L44 116 Z"
            fill={color}
          />
          <Rect x={49} y={152} width={16} height={4} rx={2} fill={front} opacity={0.85} />
        </>
      )}
    </Svg>
  );
};

// ---------- 玻璃瓶 ----------
const BottleSvg = ({ tube, capacity, hidden, revealed, uid, glowColor, ghost }) => {
  const segH = 220 / capacity;
  const bottomY = 250;
  const topColor = tube.length ? PALETTE[tube[tube.length - 1] - 1] : null;
  const rimInner = ghost ? '#2E2E40' : topColor || '#2E2E40';
  const bodyPath = 'M12 26 L12 220 Q12 254 50 254 Q88 254 88 220 L88 26 Z';
  const clipPath = 'M16 30 L16 218 Q16 250 50 250 Q84 250 84 218 L84 30 Z';
  const hide = hidden > 0 && !revealed;
  const liquidTop = bottomY - tube.length * segH;

  return (
    <Svg width="100%" height="100%" viewBox="0 0 100 260">
      <Defs>
        <ClipPath id={`bottle-clip-${uid}`}>
          <Path d={clipPath} />
        </ClipPath>
        <LinearGradient id={`bottle-shade-${uid}`} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#000000" stopOpacity="0.20" />
          <Stop offset="0.24" stopColor="#FFFFFF" stopOpacity="0.14" />
          <Stop offset="0.58" stopColor="#FFFFFF" stopOpacity="0" />
          <Stop offset="1" stopColor="#000000" stopOpacity="0.20" />
        </LinearGradient>
      </Defs>

      {/* 桌面阴影 */}
      <Ellipse cx={60} cy={252} rx={36} ry={7} fill="rgba(0,0,0,0.28)" />

      {/* 选中 / 提示光晕 */}
      {glowColor ? (
        <Path d={bodyPath} fill="none" stroke={glowColor} strokeWidth={9} opacity={0.85} strokeLinejoin="round" />
      ) : null}

      {/* 玻璃瓶身 */}
      <Path d={bodyPath} fill="rgba(255,255,255,0.06)" stroke="#FFFFFF" strokeWidth={4} strokeLinejoin="round" />

      <G clipPath={`url(#bottle-clip-${uid})`}>
        {tube.map((c, i) => {
          const y = bottomY - (i + 1) * segH;
          const isHidden = hide && i < hidden;
          return (
            <Rect
              key={i}
              x={16}
              y={y}
              width={68}
              height={segH + 0.6}
              fill={isHidden ? HIDDEN_FILL : PALETTE[c - 1]}
            />
          );
        })}

        {tube.length > 0 ? (
          <Rect x={16} y={liquidTop} width={68} height={bottomY - liquidTop} fill={`url(#bottle-shade-${uid})`} />
        ) : (
          <Ellipse cx={50} cy={238} rx={30} ry={7} fill="rgba(0,0,0,0.28)" />
        )}

        {/* 左侧玻璃高光 */}
        <Rect x={21} y={38} width={6} height={198} rx={3} fill="rgba(255,255,255,0.20)" />

        {/* 隐藏层问号 */}
        {hide
          ? tube.map((_, i) => {
              if (i >= hidden) return null;
              const y = bottomY - (i + 1) * segH;
              return (
                <SvgText
                  key={`q-${i}`}
                  x={50}
                  y={y + segH * 0.68}
                  fontSize={segH * 0.52}
                  fontWeight="bold"
                  fill="#FFFFFF"
                  textAnchor="middle"
                >
                  ?
                </SvgText>
              );
            })
          : null}

        {/* 视频空瓶图标 */}
        {ghost ? (
          <G>
            <Rect x={26} y={128} width={34} height={26} rx={7} fill="#FFFFFF" />
            <Path d="M60 137 L72 130 L72 152 L60 145 Z" fill="#FFFFFF" />
            <Path d="M38 135 L48 141 L38 147 Z" fill="#3E3E5E" />
          </G>
        ) : null}
      </G>

      {/* 瓶口白圈 */}
      <Ellipse cx={50} cy={16} rx={36} ry={13} fill="#F5F5F9" stroke="#D5D5E2" strokeWidth={2} />
      <Ellipse cx={50} cy={16} rx={25} ry={8} fill={rimInner} />
      <Path d="M22 12 C28 7 40 5 50 5" stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" fill="none" opacity={0.9} />
    </Svg>
  );
};

// ---------- 咖啡杯（带数字倒计时） ----------
const CupSvg = ({ number, variant, uid }) => {
  const labelBg = variant === 'teal' ? CUP_TEAL : variant === 'orange' ? CUP_ORANGE : '#FFFFFF';
  const labelFg = variant === 'white' ? '#3D3D4E' : '#FFFFFF';
  return (
    <Svg width="100%" height="100%" viewBox="0 0 100 260">
      <Defs>
        <LinearGradient id={`cup-shade-${uid}`} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#000000" stopOpacity="0.18" />
          <Stop offset="0.25" stopColor="#FFFFFF" stopOpacity="0.16" />
          <Stop offset="0.6" stopColor="#FFFFFF" stopOpacity="0" />
          <Stop offset="1" stopColor="#000000" stopOpacity="0.20" />
        </LinearGradient>
        <ClipPath id={`cup-clip-${uid}`}>
          <Path d="M14 82 L86 82 L77 234 Q76 244 66 244 L34 244 Q24 244 23 234 Z" />
        </ClipPath>
      </Defs>

      <Ellipse cx={58} cy={248} rx={34} ry={7} fill="rgba(0,0,0,0.28)" />

      {/* 杯身 */}
      <Path d="M14 82 L86 82 L77 234 Q76 244 66 244 L34 244 Q24 244 23 234 Z" fill={CUP_BODY} />
      <G clipPath={`url(#cup-clip-${uid})`}>
        <Rect x={10} y={80} width={80} height={168} fill={`url(#cup-shade-${uid})`} />
        {/* 杯套 */}
        <Path d="M17 128 L83 128 L78 204 L22 204 Z" fill={CUP_SLEEVE} />
        <Path d="M17 128 L83 128" stroke="#B08D66" strokeWidth={3} />
        <Path d="M22 204 L78 204" stroke="#B08D66" strokeWidth={3} />
        {/* 数字标签 */}
        <Rect x={32} y={145} width={38} height={44} rx={8} fill="rgba(0,0,0,0.12)" />
        <Rect x={31} y={141} width={38} height={44} rx={8} fill={labelBg} />
        <SvgText x={50} y={173} fontSize={30} fontWeight="bold" fill={labelFg} textAnchor="middle">
          {number}
        </SvgText>
      </G>
      <Path
        d="M14 82 L86 82 L77 234 Q76 244 66 244 L34 244 Q24 244 23 234 Z"
        fill="none"
        stroke="rgba(255,255,255,0.7)"
        strokeWidth={2}
      />

      {/* 黑色杯盖 */}
      <Path d="M8 58 Q8 36 50 36 Q92 36 92 58 L92 80 Q92 90 82 90 L18 90 Q8 90 8 80 Z" fill="#2B2B31" />
      <Ellipse cx={50} cy={42} rx={40} ry={12} fill="#3D3D46" />
      <Ellipse cx={50} cy={40} rx={29} ry={8} fill="#1E1E23" />
      <Path d="M13 64 Q50 77 87 64" stroke="#1B1B20" strokeWidth={4} fill="none" strokeLinecap="round" />
      <Path d="M17 74 Q50 86 83 74" stroke="#4A4A54" strokeWidth={2.5} fill="none" strokeLinecap="round" />
      <Path d="M19 50 C21 42 33 38 44 37" stroke="#5A5A66" strokeWidth={3} fill="none" strokeLinecap="round" />
    </Svg>
  );
};

const WaterGame = ({ levelId, onComplete }) => {
  const { width, height } = useGameSize();
  const insets = useSafeAreaInsets();
  const level = getLevelConfig(levelId || 1);
  const navigation = useNavigation();
  const coins = useUserStore((s) => s.coins ?? 4440);
  const addCoins = useUserStore((s) => s.addCoins);

  // 同一关布局固定（重开不换布局）
  const [seed] = useState(() => level.id * 1000003 + 7);
  const generated = useMemo(() => generateLevel(level, seed), [level, seed]);

  const [tubes, setTubes] = useState(() => generated.tubes.map((t) => [...t]));
  const [locked, setLocked] = useState(() => new Set(generated.lockedSet));
  const [cupMoves, setCupMoves] = useState(() => ({ ...generated.cupMoves }));
  const [selected, setSelected] = useState(null);
  const [moves, setMoves] = useState(0);
  const [status, setStatus] = useState('playing'); // playing/won/lost
  const [seconds, setSeconds] = useState(0);
  const [shuffles, setShuffles] = useState(1);
  const [hintMove, setHintMove] = useState(null);
  const [toast, setToast] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [ad, setAd] = useState(null); // { title, action, count }
  const [soundOn, setSoundOn] = useState(true);
  const [vibrateOn, setVibrateOn] = useState(true);

  const historyRef = useRef([]);
  const revealedRef = useRef(new Set());
  const reportedRef = useRef(false);
  const toastTimerRef = useRef(null);
  const hintTimerRef = useRef(null);
  const bounceRef = useRef([]);

  const optimal = generated.optimal;
  const stepLimit = generated.stepLimit; // 最少步数 + slack（0=不限）
  const n = tubes.length;

  useEffect(() => {
    navigation.setOptions({ headerShown: false });
  }, [navigation]);

  const showToast = useCallback((msg) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 1800);
  }, []);

  const resetRound = useCallback(() => {
    setTubes(generated.tubes.map((t) => [...t]));
    setLocked(new Set(generated.lockedSet));
    setCupMoves({ ...generated.cupMoves });
    setSelected(null);
    setMoves(0);
    setSeconds(0);
    setStatus('playing');
    setShuffles(1);
    setHintMove(null);
    historyRef.current = [];
    revealedRef.current = new Set();
    reportedRef.current = false;
    bounceRef.current.forEach((bv) => bv && bv.setValue(0));
  }, [generated]);

  // 切关 / 首次挂载时重置
  useEffect(() => {
    resetRound();
    setMenuOpen(false);
    setSettingsOpen(false);
    setAd(null);
    bounceRef.current = Array.from({ length: generated.tubes.length }, () => new Animated.Value(0));
  }, [resetRound, generated]);

  useEffect(
    () => () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (hintTimerRef.current) clearTimeout(hintTimerRef.current);
    },
    []
  );

  // ---------- 计时 ----------
  useEffect(() => {
    if (status !== 'playing' || menuOpen || settingsOpen || ad) return undefined;
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [status, menuOpen, settingsOpen, ad]);

  // ---------- 广告播放模拟 ----------
  useEffect(() => {
    if (!ad) return undefined;
    if (ad.count > 0) {
      const t = setTimeout(() => setAd((a) => (a ? { ...a, count: a.count - 1 } : a)), 700);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => {
      const action = ad.action;
      setAd(null);
      if (action) action();
    }, 450);
    return () => clearTimeout(t);
  }, [ad]);

  const watchAd = useCallback((title, action) => {
    setAd({ title, action, count: 3 });
  }, []);

  // ---------- 胜利 / 失败判定 ----------
  useEffect(() => {
    if (status !== 'playing') return;
    if (isWon(tubes, level.capacity)) {
      setStatus('won');
    } else if (stepLimit > 0 && moves >= stepLimit) {
      setStatus('lost');
    }
  }, [tubes, moves, status, level, stepLimit]);

  const winStars = moves <= optimal ? 3 : moves <= Math.ceil(optimal * 1.5) ? 2 : 1;

  useEffect(() => {
    if (status !== 'won' || reportedRef.current) return;
    reportedRef.current = true;
    useUserStore.getState().recordBestMoves('water', level.id, moves);
    if (addCoins) addCoins(50);
  }, [status, moves, level, addCoins]);

  // ---------- 倒水后咖啡杯倒计时 ----------
  const tickCups = (curLocked, curCupMoves) => {
    const nextLocked = new Set(curLocked);
    const nextCupMoves = { ...curCupMoves };
    for (const idx of curLocked) {
      if (generated.adSet.has(idx)) continue;
      if (nextCupMoves[idx] === undefined) continue;
      nextCupMoves[idx] -= 1;
      if (nextCupMoves[idx] <= 0) {
        delete nextCupMoves[idx];
        nextLocked.delete(idx);
      }
    }
    return { locked: nextLocked, cupMoves: nextCupMoves };
  };

  // ---------- 交互 ----------
  const onTubePress = (idx) => {
    if (status !== 'playing' || ad) return;

    if (locked.has(idx)) {
      if (generated.adSet.has(idx)) {
        watchAd('观看视频解锁空瓶', () => {
          setLocked((prev) => {
            const next = new Set(prev);
            next.delete(idx);
            return next;
          });
          showToast('已解锁一个空瓶');
        });
      } else {
        showToast(`咖啡杯将在 ${cupMoves[idx] ?? 0} 步后解锁`);
      }
      return;
    }

    if (selected === null) {
      if (!tubes[idx].length) {
        showToast('空瓶不能倒出');
        return;
      }
      setSelected(idx);
      return;
    }
    if (selected === idx) {
      setSelected(null);
      return;
    }

    if (canPour(tubes, selected, idx, level.capacity, locked)) {
      const from = selected;
      historyRef.current.push({
        tubes: tubes.map((t) => [...t]),
        moves,
        locked: new Set(locked),
        cupMoves: { ...cupMoves },
      });
      const next = pour(tubes, from, idx, level.capacity);
      setTubes(next);
      setMoves((m) => m + 1);
      const tick = tickCups(locked, cupMoves);
      if (tick.locked.size < locked.size) showToast('咖啡杯已解锁！');
      setLocked(tick.locked);
      setCupMoves(tick.cupMoves);
      setSelected(null);
      setHintMove(null);

      const bv = bounceRef.current[idx];
      if (bv) {
        bv.setValue(0);
        Animated.sequence([
          Animated.timing(bv, { toValue: 1, duration: 110, useNativeDriver: true }),
          Animated.timing(bv, { toValue: 0, duration: 170, useNativeDriver: true }),
        ]).start();
      }
    } else if (tubes[idx].length) {
      setSelected(idx);
    } else {
      setSelected(null);
    }
  };

  const doUndo = useCallback(() => {
    const last = historyRef.current.pop();
    if (!last) {
      showToast('没有可撤销的步骤');
      return;
    }
    setTubes(last.tubes);
    setMoves(last.moves);
    setLocked(last.locked);
    setCupMoves(last.cupMoves);
    setSelected(null);
    setHintMove(null);
    if (status === 'lost') setStatus('playing');
  }, [status, showToast]);

  const handleUndoPress = () => {
    if (status !== 'playing') return;
    if (!historyRef.current.length) {
      showToast('没有可撤销的步骤');
      return;
    }
    watchAd('观看视频撤销一步', doUndo);
  };

  const doShuffle = useCallback(() => {
    const next = shuffleTubes(tubes, level.capacity, locked);
    if (!next) {
      showToast('当前局面无法重排');
      return;
    }
    historyRef.current.push({
      tubes: tubes.map((t) => [...t]),
      moves,
      locked: new Set(locked),
      cupMoves: { ...cupMoves },
    });
    setTubes(next);
    setSelected(null);
    setHintMove(null);
    setShuffles((s) => Math.max(0, s - 1));
    showToast('已重新排列');
  }, [tubes, level.capacity, locked, cupMoves, moves, showToast]);

  const handleShufflePress = () => {
    if (status !== 'playing') return;
    if (shuffles > 0) {
      doShuffle();
    } else {
      watchAd('观看视频重新排列', () => {
        setShuffles(1);
        doShuffle();
      });
    }
  };

  const doHint = useCallback(() => {
    const mv = hint(tubes, level.capacity, locked);
    if (!mv) {
      showToast('当前没有可用的提示');
      return;
    }
    setHintMove({ from: mv[0], to: mv[1] });
    if (hintTimerRef.current) clearTimeout(hintTimerRef.current);
    hintTimerRef.current = setTimeout(() => setHintMove(null), 3500);
    showToast('提示：把高亮瓶子里的水倒入目标瓶');
  }, [tubes, level.capacity, locked, showToast]);

  const handleHintPress = () => {
    if (status !== 'playing') return;
    watchAd('观看视频获取提示', doHint);
  };

  const handleAddCoins = () => {
    watchAd('观看视频领取金币', () => {
      if (addCoins) addCoins(100);
      showToast('+100 金币');
    });
  };

  const handleBagPress = (i) => {
    if (i < 2) {
      showToast('完成关卡可获得订单奖励');
    } else {
      watchAd('观看视频领取货架奖励', () => showToast('奖励已领取'));
    }
  };

  // ---------- 隐藏层是否已揭开 ----------
  const hiddenFor = (idx) => (generated.hiddenTubes.has(idx) ? level.hiddenLayers : 0);
  const isRevealed = (idx) => {
    const hidden = hiddenFor(idx);
    if (!hidden) return true;
    if (tubes[idx].length <= hidden) revealedRef.current.add(idx);
    return revealedRef.current.has(idx);
  };

  // ---------- 布局计算 ----------
  const bagW = Math.floor(Math.min(84, (width - 36) / 4));
  const bagH = Math.floor(bagW * 1.45);
  const shelfH = bagH + 16;
  const bottomH = 68;
  const hudH = 44;
  const boardAvailH = Math.max(200, height - insets.top - insets.bottom - hudH - shelfH - bottomH - 8);
  const boardW = width - 10;

  let cols = 2;
  while (cols < 7 && 4 * Math.ceil(cols / 2) + 3 * Math.floor(cols / 2) < n) cols++;

  const maxBottleH = boardAvailH / 3.16;
  const widthBottleW = Math.min(54, (boardW / cols) * 0.74);
  const widthBottleH = widthBottleW * 2.55;
  const bottleH = Math.max(64, Math.floor(Math.min(maxBottleH, widthBottleH, 150)));
  const bottleW = Math.max(26, Math.round(bottleH / 2.55));
  const rowPitch = Math.max(bottleH * 0.72, (boardAvailH - bottleH) / 3);

  // 展示顺序（同关固定，打散咖啡杯/视频空瓶/普通瓶）
  const displayOrder = useMemo(() => {
    const arr = Array.from({ length: n }, (_, i) => i);
    let s = (level.id * 2654435761) >>> 0;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }, [n, level.id]);

  // 交错排列：偶数列 4 槽、奇数列 3 槽且下移半行
  const slotCaps = [];
  for (let c = 0; c < cols; c++) slotCaps.push(c % 2 === 1 ? 3 : 4);
  const colCounts = slotCaps.map(() => 0);
  let remaining = n;
  let guard = 0;
  while (remaining > 0 && guard < 100) {
    guard++;
    let placed = false;
    for (let c = 0; c < cols && remaining > 0; c++) {
      if (colCounts[c] < slotCaps[c]) {
        colCounts[c]++;
        remaining--;
        placed = true;
      }
    }
    if (!placed) break;
  }
  const positions = new Array(n);
  const pitch =
    cols === 1 ? 0 : Math.min((boardW - bottleW) / (cols - 1), bottleW * 1.55);
  const gridW = cols === 1 ? bottleW : (cols - 1) * pitch + bottleW;
  const startX = (boardW - gridW) / 2 + bottleW / 2;
  let ptr = 0;
  let maxY = 0;
  for (let c = 0; c < cols; c++) {
    const x = startX + c * pitch;
    const yOff = c % 2 === 1 ? rowPitch * 0.5 : 0;
    if (colCounts[c] > 0) {
      maxY = Math.max(maxY, yOff + (colCounts[c] - 1) * rowPitch);
    }
    for (let r = 0; r < colCounts[c]; r++) {
      const tubeIdx = displayOrder[ptr++];
      positions[tubeIdx] = { x, y: yOff + r * rowPitch };
    }
  }
  const gridH = maxY + bottleH;

  const cupVariant = (idx) => {
    const v = idx % 4;
    if (v === 1) return 'teal';
    if (v === 3) return 'orange';
    return 'white';
  };

  // ---------- 渲染 ----------
  return (
    <View style={styles.container}>
      {/* 顶部栏 */}
      <View style={[styles.hudRow, { paddingTop: insets.top + 4 }]}>
        <TouchableOpacity style={styles.gearBtn} activeOpacity={0.85} onPress={() => setSettingsOpen(true)}>
          <GearIcon />
        </TouchableOpacity>

        <View style={styles.pill}>
          <View style={styles.coinWrap}>
            <CoinIcon />
            <TouchableOpacity style={styles.coinPlus} activeOpacity={0.8} onPress={handleAddCoins}>
              <Text style={styles.coinPlusText}>+</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.pillText}>{coins}</Text>
        </View>

        <TouchableOpacity style={styles.pill} activeOpacity={0.85} onPress={() => showToast('体力已满')}>
          <HeartIcon count={5} />
          <Text style={styles.heartFull}>满</Text>
          <Text style={styles.infinity}>∞</Text>
        </TouchableOpacity>

        <View style={styles.menuPill}>
          <TouchableOpacity style={styles.menuBtn} activeOpacity={0.8} onPress={() => setMenuOpen(true)}>
            <Text style={styles.menuDots}>•••</Text>
          </TouchableOpacity>
          <View style={styles.menuDivider} />
          <TouchableOpacity style={styles.menuBtn} activeOpacity={0.8} onPress={() => navigation.goBack()}>
            <Text style={styles.menuClose}>✕</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* 货架 + 关卡信息 */}
      <View style={{ height: shelfH, marginTop: 4 }}>
        <View style={styles.shelfBg} />
        <View style={styles.bagsRow}>
          {BAGS.map((b, i) => (
            <TouchableOpacity
              key={i}
              activeOpacity={0.85}
              style={{ width: bagW, height: bagH }}
              onPress={() => handleBagPress(i)}
            >
              <BagSvg color={b} />
            </TouchableOpacity>
          ))}
        </View>
        <View style={styles.shelfLip} />
        <View style={styles.levelInfo} pointerEvents="none">
          <Text style={styles.levelTitle}>关卡 {level.id}</Text>
          <View style={styles.timerPill}>
            <ClockIcon />
            <Text style={styles.timerText}>{fmtTime(seconds)}</Text>
          </View>
        </View>
      </View>

      {/* 棋盘 */}
      <View style={styles.boardArea}>
        <Svg
          style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }]}
          width="100%"
          height="100%"
          viewBox="0 0 390 500"
          preserveAspectRatio="none"
        >
          <Path d="M0 82 C120 62 260 102 390 78" stroke="rgba(255,255,255,0.035)" strokeWidth={4} fill="none" />
          <Path d="M0 200 C140 180 250 220 390 198" stroke="rgba(255,255,255,0.03)" strokeWidth={5} fill="none" />
          <Path d="M0 330 C130 310 270 350 390 326" stroke="rgba(255,255,255,0.03)" strokeWidth={4} fill="none" />
          <Path d="M0 440 C150 420 240 460 390 438" stroke="rgba(255,255,255,0.025)" strokeWidth={5} fill="none" />
        </Svg>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setSelected(null)} />
        <View style={{ width: boardW, height: gridH, position: 'relative' }}>
          {tubes.map((tube, idx) => {
            const pos = positions[idx];
            if (!pos) return null;
            const isLocked = locked.has(idx);
            const isAd = generated.adSet.has(idx);
            const isCup = isLocked && !isAd;
            const isSelected = selected === idx;
            const hidden = hiddenFor(idx);
            const revealed = isRevealed(idx);
            let glowColor = null;
            if (hintMove) {
              if (hintMove.from === idx) glowColor = '#FFD84D';
              else if (hintMove.to === idx) glowColor = '#7CFF8A';
            } else if (isSelected) {
              glowColor = '#FFE66B';
            }
            const bv = bounceRef.current[idx];
            const bounceY = bv ? bv.interpolate({ inputRange: [0, 1], outputRange: [0, -8] }) : 0;

            return (
              <View
                key={idx}
                style={[
                  styles.tubeSlot,
                  {
                    left: pos.x - bottleW / 2,
                    top: pos.y,
                    width: bottleW,
                    height: bottleH,
                    zIndex: isSelected ? 6 : 1,
                  },
                ]}
              >
                <TouchableOpacity
                  activeOpacity={0.9}
                  onPress={() => onTubePress(idx)}
                  disabled={status !== 'playing'}
                  style={styles.tubeTouch}
                >
                  <View style={{ transform: [{ translateY: isSelected ? -9 : 0 }] }}>
                    <Animated.View
                      style={{ width: bottleW, height: bottleH, transform: [{ translateY: bounceY }] }}
                    >
                      {isCup ? (
                        <CupSvg
                          number={cupMoves[idx] ?? 0}
                          variant={cupVariant(idx)}
                          uid={idx}
                        />
                      ) : (
                        <BottleSvg
                          tube={tube}
                          capacity={level.capacity}
                          hidden={hidden}
                          revealed={revealed}
                          uid={idx}
                          glowColor={glowColor}
                          ghost={isAd}
                        />
                      )}
                    </Animated.View>
                  </View>
                </TouchableOpacity>
              </View>
            );
          })}
        </View>
      </View>

      {/* 底部道具栏 */}
      <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 6 }]}>
        <TouchableOpacity
          activeOpacity={0.88}
          style={[styles.toolBtn, styles.toolBtnActive, status !== 'playing' && styles.disabled]}
          onPress={handleShufflePress}
          disabled={status !== 'playing'}
        >
          <ShuffleIcon />
          {shuffles > 0 ? (
            <View style={styles.countBadge}>
              <Text style={styles.countBadgeText}>{shuffles}</Text>
            </View>
          ) : (
            <View style={styles.videoBadge}>
              <VideoBadge size={24} cutout="#8FA4E8" />
            </View>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.88}
          style={[styles.toolBtn, status !== 'playing' && styles.disabled]}
          onPress={handleUndoPress}
          disabled={status !== 'playing'}
        >
          <UndoIcon />
          <View style={styles.videoBadge}>
            <VideoBadge size={24} cutout="#4E5A84" />
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.88}
          style={[styles.toolBtn, status !== 'playing' && styles.disabled]}
          onPress={handleHintPress}
          disabled={status !== 'playing'}
        >
          <HintBottleIcon />
          <View style={styles.videoBadge}>
            <VideoBadge size={24} cutout="#4E5A84" />
          </View>
        </TouchableOpacity>
      </View>

      {/* 轻提示 */}
      {toast ? (
        <View pointerEvents="none" style={[styles.toastWrap, { top: insets.top + 92 }]}>
          <View style={styles.toast}>
            <Text style={styles.toastText}>{toast}</Text>
          </View>
        </View>
      ) : null}

      {/* 菜单 */}
      <Modal transparent visible={menuOpen} animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <View style={styles.modalMask}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>菜单</Text>
            <Text style={styles.modalSub}>
              步数 {moves}
              {stepLimit > 0 ? ` / 限 ${stepLimit}` : ''} · 最少 {optimal} 步
            </Text>
            <TouchableOpacity style={styles.modalBtn} onPress={() => setMenuOpen(false)}>
              <Text style={styles.modalBtnText}>继续游戏</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.modalBtn}
              onPress={() => {
                setMenuOpen(false);
                resetRound();
              }}
            >
              <Text style={styles.modalBtnText}>重新开始</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modalBtn, styles.modalBtnGhost]}
              onPress={() => {
                setMenuOpen(false);
                navigation.goBack();
              }}
            >
              <Text style={styles.modalBtnGhostText}>返回选关</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* 设置 */}
      <Modal
        transparent
        visible={settingsOpen}
        animationType="fade"
        onRequestClose={() => setSettingsOpen(false)}
      >
        <View style={styles.modalMask}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>设置</Text>
            <View style={styles.settingRow}>
              <Text style={styles.settingLabel}>音效</Text>
              <TouchableOpacity
                style={[styles.toggle, soundOn && styles.toggleOn]}
                onPress={() => setSoundOn((v) => !v)}
              >
                <View style={[styles.toggleKnob, soundOn && styles.toggleKnobOn]} />
              </TouchableOpacity>
            </View>
            <View style={styles.settingRow}>
              <Text style={styles.settingLabel}>震动</Text>
              <TouchableOpacity
                style={[styles.toggle, vibrateOn && styles.toggleOn]}
                onPress={() => setVibrateOn((v) => !v)}
              >
                <View style={[styles.toggleKnob, vibrateOn && styles.toggleKnobOn]} />
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              style={styles.modalBtn}
              onPress={() => {
                setSettingsOpen(false);
                resetRound();
              }}
            >
              <Text style={styles.modalBtnText}>重新开始</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modalBtn, styles.modalBtnGhost]}
              onPress={() => setSettingsOpen(false)}
            >
              <Text style={styles.modalBtnGhostText}>关闭</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* 视频广告模拟 */}
      <Modal transparent visible={!!ad} animationType="fade" onRequestClose={() => setAd(null)}>
        <View style={styles.adMask}>
          <View style={styles.adPanel}>
            <View style={styles.adVideo}>
              <View style={styles.adPlay}>
                <Text style={styles.adPlayText}>▶</Text>
              </View>
              <Text style={styles.adTitle}>{ad ? ad.title : ''}</Text>
              <Text style={styles.adCount}>
                {ad && ad.count > 0 ? `广告播放中 ${ad.count}s` : '奖励已发放'}
              </Text>
              <View style={styles.adBar}>
                <View
                  style={[
                    styles.adBarFill,
                    { width: ad ? `${Math.round(((3 - ad.count) / 3) * 100)}%` : '100%' },
                  ]}
                />
              </View>
            </View>
            <TouchableOpacity
              style={[styles.modalBtn, styles.modalBtnGhost, { marginTop: 14 }]}
              onPress={() => setAd(null)}
            >
              <Text style={styles.modalBtnGhostText}>关闭（无奖励）</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* 胜利 */}
      <Modal transparent visible={status === 'won'} animationType="fade" onRequestClose={() => {}}>
        <View style={styles.modalMask}>
          <View style={styles.modalCard}>
            <Text style={styles.winTitle}>过关！</Text>
            <View style={styles.starsRow}>
              {[1, 2, 3].map((i) => (
                <StarIcon key={i} filled={i <= winStars} />
              ))}
            </View>
            <Text style={styles.modalSub}>
              步数 {moves} · 用时 {fmtTime(seconds)}
            </Text>
            <Text style={styles.modalSub}>
              最少 {optimal} 步{stepLimit > 0 ? ` · 限制 ${stepLimit} 步` : ''}
            </Text>
            <TouchableOpacity
              style={styles.modalBtn}
              onPress={() => onComplete && onComplete(winStars)}
            >
              <Text style={styles.modalBtnText}>{level.id >= 100 ? '完成' : '下一关'}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modalBtn, styles.modalBtnGhost]}
              onPress={() => onComplete && onComplete(winStars, 'list')}
            >
              <Text style={styles.modalBtnGhostText}>返回选关</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* 失败 */}
      <Modal transparent visible={status === 'lost'} animationType="fade" onRequestClose={() => {}}>
        <View style={styles.modalMask}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>步数用尽</Text>
            <Text style={styles.modalSub}>
              本关限 {stepLimit} 步（最少 {optimal} 步）
            </Text>
            <TouchableOpacity style={styles.modalBtn} onPress={doUndo}>
              <Text style={styles.modalBtnText}>撤销一步</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.modalBtn} onPress={resetRound}>
              <Text style={styles.modalBtnText}>重新开始</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modalBtn, styles.modalBtnGhost]}
              onPress={() => navigation.goBack()}
            >
              <Text style={styles.modalBtnGhostText}>返回选关</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BG },

  // 顶部栏
  hudRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingBottom: 4,
    zIndex: 10,
  },
  gearBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#8FB4F5',
    borderWidth: 2,
    borderColor: '#5B7FD0',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  pill: {
    height: 32,
    borderRadius: 16,
    backgroundColor: '#2F2F55',
    borderWidth: 1.5,
    borderColor: '#4B4B78',
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 9,
    flexShrink: 1,
  },
  coinWrap: { width: 36, height: 34, marginLeft: -3, alignItems: 'center', justifyContent: 'center' },
  coinPlus: {
    position: 'absolute',
    right: -5,
    bottom: -2,
    width: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: '#6BD44A',
    borderWidth: 2,
    borderColor: '#3E9A2A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coinPlusText: { color: '#1E5B12', fontSize: 12, fontWeight: '900', lineHeight: 13, marginTop: -1 },
  pillText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800', marginLeft: 2 },
  heartFull: { color: '#FFFFFF', fontSize: 14, fontWeight: '800', marginLeft: 2 },
  infinity: { color: '#FFFFFF', fontSize: 17, fontWeight: '800', marginLeft: 4, marginTop: -2 },
  menuPill: {
    height: 32,
    borderRadius: 16,
    backgroundColor: '#2F2F55',
    borderWidth: 1.5,
    borderColor: '#4B4B78',
    flexDirection: 'row',
    alignItems: 'center',
  },
  menuBtn: { height: 32, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  menuDots: { color: '#FFFFFF', fontSize: 15, fontWeight: '800', letterSpacing: 1, marginTop: -4 },
  menuClose: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  menuDivider: { width: 1, height: 16, backgroundColor: '#5B5B86' },

  // 货架
  shelfBg: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: SHELF_BG,
    borderTopWidth: 2,
    borderTopColor: '#55557C',
  },
  bagsRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 8,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
    paddingHorizontal: 4,
  },
  shelfLip: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 8,
    backgroundColor: '#2B2B49',
    borderTopWidth: 2,
    borderTopColor: '#5A5A85',
  },
  levelInfo: { position: 'absolute', top: 2, left: 0, right: 0, alignItems: 'center', zIndex: 4 },
  levelTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: 1,
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  timerPill: {
    marginTop: 3,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(26,26,46,0.62)',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  timerText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800', marginLeft: 5, letterSpacing: 1 },

  // 棋盘
  boardArea: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    backgroundColor: '#3E3E60',
  },
  tubeSlot: { position: 'absolute' },
  tubeTouch: { width: '100%', height: '100%' },

  // 底部栏
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: '#2B2B49',
    borderTopWidth: 2,
    borderTopColor: '#4E4E78',
    paddingHorizontal: 14,
    paddingTop: 8,
  },
  toolBtn: {
    width: 92,
    height: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#4E5A84',
    borderWidth: 2,
    borderColor: '#6E7AA8',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  toolBtnActive: { backgroundColor: '#8FA4E8', borderWidth: 3, borderColor: '#FFFFFF' },
  disabled: { opacity: 0.55 },
  videoBadge: { position: 'absolute', right: -4, bottom: -4 },
  countBadge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#3D3D5E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  countBadgeText: { color: '#2D2D4E', fontSize: 14, fontWeight: '900' },

  // 轻提示
  toastWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 50 },
  toast: {
    backgroundColor: 'rgba(20,20,38,0.9)',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  toastText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },

  // 弹窗
  modalMask: {
    flex: 1,
    backgroundColor: 'rgba(10,10,24,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCard: {
    width: 280,
    backgroundColor: '#3A3A5E',
    borderRadius: 22,
    borderWidth: 2,
    borderColor: '#6A6A9A',
    padding: 20,
    alignItems: 'center',
  },
  modalTitle: { color: '#FFFFFF', fontSize: 21, fontWeight: '900', marginBottom: 6 },
  modalSub: { color: '#C9CCE8', fontSize: 13, fontWeight: '600', marginBottom: 10, textAlign: 'center' },
  modalBtn: {
    width: '100%',
    backgroundColor: '#7C93E0',
    borderRadius: 14,
    paddingVertical: 11,
    alignItems: 'center',
    marginTop: 8,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  modalBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  modalBtnGhost: { backgroundColor: 'transparent', borderColor: '#7A7AA8' },
  modalBtnGhostText: { color: '#D6D8F0', fontSize: 15, fontWeight: '700' },
  settingRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  settingLabel: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  toggle: {
    width: 46,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#2A2A48',
    borderWidth: 2,
    borderColor: '#5A5A86',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  toggleOn: { backgroundColor: '#6BD44A', borderColor: '#3E9A2A' },
  toggleKnob: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#FFFFFF' },
  toggleKnobOn: { alignSelf: 'flex-end' },
  winTitle: {
    color: '#FFE066',
    fontSize: 26,
    fontWeight: '900',
    marginBottom: 8,
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 3,
  },
  starsRow: { flexDirection: 'row', marginBottom: 8 },

  // 广告
  adMask: {
    flex: 1,
    backgroundColor: 'rgba(5,5,15,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  adPanel: { width: '100%', maxWidth: 300, alignItems: 'center' },
  adVideo: {
    width: '100%',
    height: 190,
    backgroundColor: '#1E1E32',
    borderRadius: 18,
    borderWidth: 2,
    borderColor: '#55557C',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  adPlay: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  adPlayText: { color: '#FFFFFF', fontSize: 24, marginLeft: 3 },
  adTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '800', textAlign: 'center' },
  adCount: { color: '#C9CCE8', fontSize: 13, fontWeight: '600', marginTop: 6 },
  adBar: {
    width: '80%',
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.15)',
    marginTop: 12,
    overflow: 'hidden',
  },
  adBarFill: { height: 6, borderRadius: 3, backgroundColor: '#6BD44A' },
});

export default WaterGame;
