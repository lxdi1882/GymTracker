import { useId } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import { mango, mint, paper } from './rhythm';

// Highlight, enamel and shadow for each plate finish, from Iron to Challenger.
const finishes = [
  ['#F5D4C4', '#9D7977', '#563F50'], ['#FFDCA0', '#ED9255', '#923F2B'],
  ['#E6FFFF', '#A2CCD9', '#526891'], ['#FFF7BB', mango, '#B35818'],
  ['#CDFFFF', '#59D7E8', '#3064A6'], ['#E2FFC3', '#48E7A3', '#147C74'],
  ['#E7F6FF', '#78AEFF', '#5447CE'], ['#FFE7FF', '#DB8AFF', '#7933B2'],
  ['#FFE6C9', '#FF6170', '#9E2257'], ['#FFF9CA', '#FFCE5E', '#B26522'],
];
const steel = '#0A2029';
const unplaced = ['#A2B9BC', '#637E86', '#314D58'];
export const rankNight = '#0C222C';

export function RankCrest({ index = -1 }: { index?: number }) {
  const prefix = useId().replace(/[^a-z0-9]/gi, '');
  const tier = index >= 28 ? index - 21 : Math.floor(index / 4);
  const [light, main, dark] = finishes[tier] ?? unplaced;
  const gem = tier === 9 ? mint : light;
  const id = (name: string) => 'crest' + prefix + name;
  const paint = (name: string) => 'url(#' + id(name) + ')';
  const marks = index < 0 ? 0 : tier >= 7 ? 4 : index % 4 + 1;
  return <View style={{ width: '100%', aspectRatio: 300 / 176 }} aria-hidden>
    <Svg width="100%" height="100%" viewBox="0 0 300 176" strokeLinejoin="round">
      <Defs>
        <LinearGradient id={id('metal')} x1="0%" y1="0%" x2="20%" y2="100%">
          <Stop offset="0" stopColor={light} /><Stop offset=".34" stopColor={main} />
          <Stop offset=".55" stopColor={dark} /><Stop offset=".8" stopColor={main} /><Stop offset="1" stopColor={light} />
        </LinearGradient>
        <RadialGradient id={id('halo')}>
          <Stop offset="0" stopColor={main} stopOpacity={0.42} /><Stop offset="1" stopColor={main} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={150} cy={86} r={90} fill={paint('halo')} />
      {[72, 78].map(r => <Circle key={r} cx={150} cy={86} r={r} stroke={light}
        opacity={0.3} strokeWidth={0.8} strokeDasharray={r === 72 ? '2 7' : '80 43'} fill="none" />)}
      {[false, true].map(right => <G key={String(right)} transform={right ? 'translate(300 0) scale(-1 1)' : undefined}>
        <Path d="M111 70 51 54 9 30 32 69 59 84 42 87 71 104 62 109 112 128Z" fill={paint('metal')} stroke={steel} strokeWidth={3} />
        <Path d="M111 70 51 54 9 30 43 64 99 81Z" fill={light} />
        <Path d="M32 69 99 87 94 96 59 84Z M60 103 104 108 106 118Z" fill={steel} />
        <Path d="M42 87 65 89 104 100 71 101Z M62 109 82 111 100 121Z" fill={main} />
        {tier >= 2 && <Path d="M105 64 63 47 44 17 75 41 114 46Z" fill={main} stroke={light} strokeWidth={1.5} />}
        {tier >= 5 && <Path d="M103 46 81 15 119 35 126 56Z M96 122 72 142 119 133Z" fill={paint('metal')} stroke={light} />}
        {tier >= 7 && <Path d="M136 40 109 7 146 29Z M97 128 110 150 134 148Z" fill={gem} />}
        <Path d="M94 79 71 72 78 89 99 97Z" fill={dark} stroke={light} strokeWidth={1.5} />
        <Path d="M89 48 150 21 150 164 112 137 90 100Z" fill={paint('metal')} stroke={steel} strokeWidth={3} />
        <Path d="M91 49 150 24 123 58 103 80Z M117 135 151 159 146 143Z" fill={light} />
        <Path d="M90 48 102 82 116 136 93 102Z" fill={main} />
        <Path d="M50 113 L53 122 61 125 53 128 50 137 47 128 39 125 47 122Z" fill={light} />
      </G>)}
      <Path d="M150 31 202 60 197 109 150 148 103 109 98 60Z" fill={steel} stroke={light} strokeWidth={2} />
      <Path d="M150 42 190 65 187 104 150 136 113 104 110 65Z" fill={dark} stroke={main} strokeWidth={2} />
      <Path d="M150 44 187 66 150 92 112 66Z M150 93 185 102 150 134Z" fill={main} />
      <Path d="M150 44 150 92 112 66Z M187 66 185 102 150 92Z" fill={light} opacity={0.7} />
      <Path d="M150 134 115 103 150 93Z" fill={steel} opacity={0.45} />
      <Path d="M119 63 136 74 Q150 69 164 74 L181 63 177 85 Q187 106 150 115 Q113 106 123 85Z"
        fill={steel} stroke={gem} strokeWidth={2.5} />
      <Path d="M130 88 144 92 Q136 101 130 88 M170 88 156 92 Q164 101 170 88 M146 99H154L150 103Z" fill={gem} />
      <Path d="M150 6 165 25 150 46 135 25Z" fill={dark} stroke={light} strokeWidth={2} />
      <Path d="M150 7 150 36 135 25Z" fill={gem} /><Path d="M150 7 165 25 150 36Z" fill={main} />
      {Array.from({ length: marks }, (_, i) => <Path key={i} d="M0 -5 4 0 0 5 -4 0Z"
        transform={`translate(${150 + (i - (marks - 1) / 2) * 12} 123)`} fill={paper} stroke={steel} />)}
    </Svg>
  </View>;
}
