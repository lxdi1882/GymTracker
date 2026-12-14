import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { coral, marine, mint, paper } from './rhythm';

const fur = '#141819';
const gold = '#FFCD52';

function Head({ victory }: { victory: boolean }) {
  return (
    <G transform={victory ? 'rotate(-9 120 85)' : undefined}>
      <Path fill={fur} d="M57 67 Q50 39 55 13 Q57 5 64 10 L97 31 Q119 26 143 31 L175 10 Q183 5 185 15 Q190 36 183 67
        C202 112 170 132 120 132 C70 132 38 112 57 67Z" />
      <Path fill={coral} d="M65 48 L63 22 L83 36Z M157 36 L177 22 L175 48Z" />
      <Path fill={paper} stroke={fur} strokeWidth={4}
        d="M53 50 Q120 25 187 50 Q191 58 188 71 Q120 47 52 71 Q49 58 53 50Z" />
      <Path fill="none" stroke={mint} strokeWidth={8} d="M54 60 Q120 36 186 60" />
      <Path fill="none" stroke={fur} strokeWidth={4.5} d="M62 95 L37 90 M63 102 L39 106 M178 95 L203 90 M177 102 L201 106" />
      {victory ? (
        <Path fill="none" stroke={gold} strokeWidth={6} d="M78 88 Q89 69 100 86 M140 86 Q151 69 162 88" />
      ) : (
        <G>
          <Path fill={gold} d="M74 76 H106 C106 101 74 101 74 76Z M134 76 H166 C166 101 134 101 134 76Z" />
          <Path stroke={fur} strokeWidth={10} d="M93 76 V84 M147 76 V84" />
        </G>
      )}
      <Path fill="none" stroke={paper} strokeWidth={3.5} d="M109 105 Q115 109 120 102 Q125 109 131 105" />
      <Path fill={coral} d="M114 95 Q120 93 126 95 Q126 99 120 102 Q114 99 114 95Z" />
    </G>
  );
}

function Deadlift() {
  return (
    <G>
      <Path fill="none" stroke={fur} strokeWidth={16} d="M147 176 C219 188 195 112 224 114" />
      <Path fill={fur} d="M90 107 Q67 125 67 161 L72 186 Q56 188 59 202 Q60 209 69 209 H94 Q103 209 103 200 L105 182
        H135 L137 200 Q137 209 146 209 H171 Q180 209 181 202 Q184 188 168 186 L173 161 Q173 125 150 107Z" />
      <Path fill="none" stroke={paper} strokeWidth={3} d="M70 207 L71 201 M81 207 L82 201 M159 201 L160 207 M170 201 L171 207" />
      <Path fill={paper} d="M103 125 Q120 129 137 125 L120 142Z" />
      <G transform="rotate(-3 120 162)">
        <Rect x={4} y={156} width={232} height={13} rx={5} fill={paper} stroke={fur} strokeWidth={4} />
        {[false, true].map(right => (
          <G key={String(right)} transform={right ? 'translate(240 0) scale(-1 1)' : undefined}>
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
      <Head victory={false} />
      <Path stroke={paper} strokeWidth={6} d="M30 66 L16 61 M38 49 L30 37" />
    </G>
  );
}

function Celebration() {
  return (
    <G>
      <Path d="M150 161 C209 196 224 126 204 132" fill="none" stroke={fur} strokeWidth={15} />
      <Path fill={fur} d="M87 103 Q62 132 81 159 L57 175 Q46 185 57 196 Q66 205 78 198 L106 175 Q121 178 135 173
        L160 191 Q175 202 184 188 Q191 178 181 169 L159 156 Q175 126 153 102Z" />
      {[false, true].map(right => (
        <G key={String(right)} transform={right ? 'translate(240 0) scale(-1 1)' : undefined}>
          <Path d="M92 135 Q38 123 26 58" fill="none" stroke={fur} strokeWidth={25} />
          <Path d="M21 88 L46 78" stroke={mint} strokeWidth={10} />
          <G transform="rotate(-22 26 57)" fill={coral}>
            <Ellipse cx={26} cy={57} rx={19} ry={21} fill={fur} />
            <Circle cx={17} cy={51} r={3.5} /><Circle cx={26} cy={46} r={3.5} /><Circle cx={35} cy={51} r={3.5} />
            <Ellipse cx={26} cy={62} rx={8} ry={6} />
          </G>
        </G>
      ))}
      <Path d="M94 115 L120 148 L146 115" fill="none" stroke={coral} strokeWidth={13} />
      <Circle cx={120} cy={154} r={20} fill={gold} stroke={fur} strokeWidth={4} />
      <Path stroke={fur} strokeWidth={5} fill="none" d="M114 150 L121 145 V162" />
      <Head victory />
    </G>
  );
}

export function GymCat({ victory = false }: { victory?: boolean }) {
  return (
    <Svg viewBox="0 0 240 226" width="100%" height="100%" aria-hidden strokeLinecap="round" strokeLinejoin="round">
      <Ellipse cx={120} cy={211} rx={victory ? 49 : 92} ry={8} fill={fur} opacity={0.13} />
      {victory ? <Celebration /> : <Deadlift />}
    </Svg>
  );
}
