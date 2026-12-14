import { memo, useContext, useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Animated, AppState, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { nativeMotion, ReducedMotion } from '../motion';
import { coral, marine, mint, paper } from './rhythm';

const fur = '#141819';
const gold = '#FFCD52';

// A single native clock keeps the grip, expression and weight in sync.
// Animate view layers so SVG paths stay static, even while a recap counts up.
function useCatClock(active: boolean, duration: number) {
  const reduced = useContext(ReducedMotion);
  const time = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!active || reduced) return;
    let loop: Animated.CompositeAnimation | undefined;
    function sync(state: string | null) {
      loop?.stop();
      time.setValue(0);
      if (state && state !== 'active') return;
      loop = Animated.loop(Animated.timing(time, {
        toValue: duration, duration, easing: Easing.linear, isInteraction: false, useNativeDriver: nativeMotion,
      }));
      loop.start();
    }
    sync(AppState.currentState ?? null);
    const listener = AppState.addEventListener('change', sync);
    return () => {
      listener.remove();
      loop?.stop();
      time.setValue(0);
    };
  }, [active, reduced, time, duration]);
  return time;
}

function Layer({ style, children }: { style?: ComponentProps<typeof Animated.View>['style']; children: ReactNode }) {
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Svg viewBox="0 0 240 226" width="100%" height="100%" strokeLinecap="round" strokeLinejoin="round">
        {children}
      </Svg>
    </Animated.View>
  );
}

type Pose = { time: Animated.Value; unit: number };
const mirror = 'translate(240 0) scale(-1 1)';
const degrees = (angle: number) => `${angle}deg`;

function Head({ victory, time }: { victory: boolean; time: Animated.Value }) {
  const blink = time.interpolate({
    inputRange: [0, 650, 730, 800, 910, 2420, 2490, 2600, 2690, 4740, 4820, 4960, 5100],
    outputRange: [1, 1, 0.12, 0.12, 1, 1, 0.12, 0.12, 1, 1, 0.12, 0.12, 1],
    extrapolate: 'clamp',
  });
  return (
    <>
      {[false, true].map(right => (
        <Layer key={String(right)} style={{ transformOrigin: right ? '68% 21%' : '32% 21%', transform: [
          { rotate: time.interpolate({
            inputRange: right ? [0, 1060, 1160, 1270, 1390, 5600, 5700, 5830, 5970] : [0, 390, 485, 590, 700, 5230, 5310, 5440, 5580],
            outputRange: (right ? [0, 0, 19, -5, 0, 0, 15, -4, 0] : [0, 0, -19, 5, 0, 0, -17, 4, 0]).map(degrees),
            extrapolate: 'clamp',
          }) },
        ] }}>
          <G transform={right ? mirror : undefined}>
            <Path fill={fur} d="M57 63 Q50 39 55 13 Q57 5 64 10 L112 42 L98 60Z" />
            <Path fill={coral} d="M65 48 L63 22 L83 36Z" />
          </G>
        </Layer>
      ))}
      <Layer>
        <Path fill={fur} d="M57 67 C57 16 183 16 183 67 C202 112 170 132 120 132 C70 132 38 112 57 67Z" />
        <Path fill={paper} stroke={fur} strokeWidth={4}
          d="M53 50 Q120 25 187 50 Q191 58 188 71 Q120 47 52 71 Q49 58 53 50Z" />
        <Path fill="none" stroke={mint} strokeWidth={8} d="M54 60 Q120 36 186 60" />
        <Path fill="none" stroke={fur} strokeWidth={4.5} d="M62 95 L37 90 M63 102 L39 106 M178 95 L198 90 M177 102 L197 106" />
        <Path fill="none" stroke={paper} strokeWidth={3.5} d="M109 105 Q115 109 120 102 Q125 109 131 105" />
        <Path fill={coral} d="M114 95 Q120 93 126 95 Q126 99 120 102 Q114 99 114 95Z" />
        {victory && <Path fill="none" stroke={gold} strokeWidth={6} d="M78 88 Q89 69 100 86 M140 86 Q151 69 162 88" />}
      </Layer>
      {!victory && (
        <Layer style={{ transformOrigin: '50% 37%', transform: [{ scaleY: blink }] }}>
          <Path fill={gold} d="M74 76 H106 C106 101 74 101 74 76Z M134 76 H166 C166 101 134 101 134 76Z" />
          <Path stroke={fur} strokeWidth={10} d="M93 76 V84 M147 76 V84" />
        </Layer>
      )}
    </>
  );
}

function Deadlift({ time, unit }: Pose) {
  // Brace, pull, settle, then sneak in a second rep before the long exhale.
  const lift = time.interpolate({
    inputRange: [0, 950, 1140, 1250, 1470, 1620, 1780, 1950, 2290, 2410, 2660, 2810, 3100, 3200, 3540, 3920, 4060],
    outputRange: [0, 0, 3, 0, -18, -23, -21, -22, 1, 0, 0, 3, -19, -22, -20, 1, 0].map(y => y * unit),
    extrapolate: 'clamp',
  });
  const nod = time.interpolate({
    inputRange: [0, 580, 1160, 1480, 1810, 2200, 2410, 2780, 3110, 3510, 3930, 4240, 4900, 5680, 6400],
    outputRange: [0, -2, 5, -4, -5, 2, 0, 5, -5, -4, 4, 1, -3, 2, 0].map(y => y * unit),
  });
  return (
    <>
      <Layer style={{ transformOrigin: '90% 60%', transform: [{ rotate: time.interpolate({
        inputRange: [0, 390, 870, 1230, 1550, 2000, 2750, 3150, 4020, 4700, 4920, 5130, 5400, 6000, 6400],
        outputRange: [0, 12, -5, 1, 15, 10, -6, 16, -5, 5, 15, 2, 12, -6, 0].map(degrees),
      }) }] }}>
        <Path fill="none" stroke={fur} strokeWidth={13} d="M151 166 C224 184 228 112 220 93 Q215 80 206 75" />
      </Layer>
      <Layer>
        <Path fill={fur} d="M90 107 Q67 125 67 161 L72 186 Q56 188 59 202 Q60 209 69 209 H94 Q103 209 103 200 L105 182
          H135 L137 200 Q137 209 146 209 H171 Q180 209 181 202 Q184 188 168 186 L173 161 Q173 125 150 107Z" />
        <Path fill="none" stroke={paper} strokeWidth={3} d="M70 207 L71 201 M81 207 L82 201 M159 201 L160 207 M170 201 L171 207" />
        <Path fill={paper} d="M103 125 Q120 129 137 125 L120 142Z" />
      </Layer>
      <Layer style={{ transform: [{ translateY: lift }] }}>
        <G transform="rotate(-3 120 162)">
          <Rect x={4} y={156} width={232} height={13} rx={5} fill={paper} stroke={fur} strokeWidth={4} />
          {[false, true].map(right => (
            <G key={String(right)} transform={right ? mirror : undefined}>
              <G stroke={fur} strokeWidth={4}>
                <Rect x={14} y={137} width={22} height={51} rx={7} fill={marine} />
                <Rect x={28} y={123} width={30} height={79} rx={9} fill={mint} />
                <Path d="M46 124 Q51 128 51 135 V190 Q51 198 46 201" fill="none" />
              </G>
              <Path d="M36 135 V150" fill="none" stroke={paper} strokeWidth={5} />
              <Path d="M73 128 L74 160 Q74 175 90 175 Q105 175 105 160 L101 128Z" fill={fur} />
              <Path d="M74 141 L102 139" stroke={mint} strokeWidth={9} />
              <Path d="M84 169 V162 M94 169 V162" stroke={paper} strokeWidth={3} />
            </G>
          ))}
        </G>
      </Layer>
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateY: nod }] }]}>
        <Head victory={false} time={time} />
      </Animated.View>
      <Layer style={{ opacity: time.interpolate({
        inputRange: [0, 920, 1090, 1590, 1870, 2800, 3140, 3610, 3960, 6000, 6400],
        outputRange: [1, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1],
      }) }}>
        <Path stroke={paper} strokeWidth={6} d="M30 66 L16 61 M38 49 L30 37" />
      </Layer>
    </>
  );
}

function Celebration({ time, unit }: Pose) {
  const beats = [0, 420, 560, 750, 1020, 1270, 1530, 1750, 2000, 2240, 2520, 2800, 3200];
  const hop = time.interpolate({
    inputRange: beats,
    outputRange: [0, 0, 6, -9, 5, -10, 5, -6, 4, -4, 3, -1, 0].map(y => y * unit),
  });
  const sway = time.interpolate({
    inputRange: beats,
    outputRange: [0, 0, 0, -5, 0, 5, 0, -4, 0, 4, 0, -1, 0].map(degrees),
  });
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateY: hop }, { rotate: sway }] }]}>
      <Layer>
        <Path d="M150 161 C209 196 224 126 204 132" fill="none" stroke={fur} strokeWidth={15} />
        <Path fill={fur} d="M87 103 Q62 132 81 159 L57 175 Q46 185 57 196 Q66 205 78 198 L106 175 Q121 178 135 173
          L160 191 Q175 202 184 188 Q191 178 181 169 L159 156 Q175 126 153 102Z" />
      </Layer>
      {[false, true].map(right => (
        <Layer key={String(right)} style={{ transformOrigin: right ? '70% 55%' : '30% 55%', transform: [
          { rotate: time.interpolate({
            inputRange: beats,
            outputRange: (right ? [0, 0, 5, -9, 5, 0, 4, -10, 6, -2, 3, -2, 0]
              : [0, 0, -5, 0, -4, 10, -4, 2, -4, 9, -4, 2, 0]).map(degrees),
          }) },
        ] }}>
          <G transform={right ? mirror : undefined}>
            <Path d="M92 135 Q38 123 26 58" fill="none" stroke={fur} strokeWidth={25} />
            <Path d="M21 88 L46 78" stroke={mint} strokeWidth={10} />
            <G transform="rotate(-22 26 57)" fill={coral}>
              <Ellipse cx={26} cy={57} rx={19} ry={21} fill={fur} />
              <Circle cx={17} cy={51} r={3.5} /><Circle cx={26} cy={46} r={3.5} /><Circle cx={35} cy={51} r={3.5} />
              <Ellipse cx={26} cy={62} rx={8} ry={6} />
            </G>
          </G>
        </Layer>
      ))}
      <Layer style={{ transformOrigin: '50% 51%', transform: [{ rotate: time.interpolate({
        inputRange: [0, 570, 860, 1130, 1380, 1620, 1860, 2110, 2360, 2600, 2880, 3200],
        outputRange: [0, 0, 17, -3, -19, 4, 16, -4, -14, 5, -2, 0].map(degrees),
      }) }] }}>
        <Path d="M94 115 L120 148 L146 115" fill="none" stroke={coral} strokeWidth={13} />
        <Circle cx={120} cy={154} r={20} fill={gold} stroke={fur} strokeWidth={4} />
        <Path stroke={fur} strokeWidth={5} fill="none" d="M114 150 L121 145 V162" />
      </Layer>
      <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: '50% 38%', transform: [{ rotate: '-9deg' }] }]}>
        <Head victory time={time} />
      </Animated.View>
    </Animated.View>
  );
}

export const GymCat = memo(function GymCat({ victory = false, active = true }: { victory?: boolean; active?: boolean }) {
  const time = useCatClock(active, victory ? 3200 : 6400);
  const [unit, setUnit] = useState(0);
  return (
    <View aria-hidden pointerEvents="none" style={StyleSheet.absoluteFill}
      onLayout={({ nativeEvent }) => setUnit(nativeEvent.layout.height / 226)}>
      <Layer>
        <Ellipse cx={120} cy={211} rx={victory ? 49 : 92} ry={8} fill={fur} opacity={0.13} />
      </Layer>
      {victory ? <Celebration time={time} unit={unit} /> : <Deadlift time={time} unit={unit} />}
    </View>
  );
});
