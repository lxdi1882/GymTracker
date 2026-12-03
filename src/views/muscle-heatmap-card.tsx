import { useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

import type { WorkoutHeatmapFullColorSets } from '../app-preferences';
import type { Exercise } from '../exercises';
import { MotionPressable } from '../motion';
import { heatmapOpacity, heatmapProgress, heatmapRegions, muscleHeatmap, weeklyHeatmapSetTarget, type HeatmapCounts, type HeatmapRegion } from '../muscle-heatmap';
import { createThemedStyles, useTheme } from '../theme';

type Shape = [HeatmapRegion, string];

// One side of each figure. The opposite side uses the same geometry reflected.
const outline = 'M50 27H43L39 34 29 36Q19 37 15 47Q12 53 12 61L8 75 9 82Q6 87 5 98L4 109Q1 115 3 120Q6 124 11 121L15 116 15 110 21 95Q24 88 23 82L28 65 28 60 31 70 33 88 28 111 29 130 34 149 33 166 36 184 35 196 29 202Q33 207 45 204L47 197 46 180 47 163 45 150 48 126 50 117Z';
const sideDelt: Shape = ['sideDelts', 'M23 40Q17 42 15 49L13 56Q20 58 26 51L29 49Z'];
const forearm: Shape = ['forearms', 'M9 82Q15 86 23 82Q24 88 20 96L14 111 5 110 6 96Q7 86 9 82Z'];

const front: Shape[] = [
  ['frontDelts', 'M39 36Q30 34 23 40L29 49 32 46 39 39Z'],
  sideDelt,
  ['chest', 'M49 38Q43 36 39 40L30 50 31 57Q37 65 49 61Z'],
  ['biceps', 'M13 56Q20 58 27 51L28 60Q28 66 24 75L23 82Q16 85 9 81L9 75Z'],
  forearm,
  ['abs', 'M49 63Q39 64 32 60L34 87 40 97 49 103Z'],
  ['hipFlexors', 'M34 89Q40 99 49 104L47 116 40 112 31 107Z'],
  ['quads', 'M30 110Q37 110 41 116L40 134 43 148 35 148 30 130Z'],
  ['adductors', 'M42 115L47 118 46 133 44 145 41 132Z'],
];

const back: Shape[] = [
  ['rearDelts', 'M39 35Q29 34 23 40L29 49 34 55 40 46Z'],
  sideDelt,
  ['upperBack', 'M50 32L42 34 40 46 34 55 46 69 50 65Z'],
  ['lats', 'M29 49L34 55 46 69 41 86 33 89 31 70 28 60Z'],
  ['lowerBack', 'M49 67L46 71 42 87 35 89 34 94 42 98 49 96Z'],
  ['triceps', 'M13 56Q20 57 27 51L28 60Q27 68 24 75L23 82Q17 85 9 81L9 75Z'],
  forearm,
  ['glutes', 'M33 96L42 100 49 98 48 110Q45 118 30 112Z'],
  ['hamstrings', 'M30 114Q40 119 47 113L46 128 43 147 35 148 30 129Z'],
  ['calves', 'M35 151L44 151 46 162 44 175 42 185 37 183 34 166Z'],
];

const bodyViews = {
  Front: front,
  Back: back,
};
const bodySides = ['Front', 'Back'] as const;
type BodySide = (typeof bodySides)[number];

const setNumber = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

function setLabel(sets: number) {
  return `${setNumber.format(sets)} ${sets === 1 ? 'set' : 'sets'}`;
}

function heatmapFill(sets: number, colorLimit: number, colors: ReturnType<typeof useTheme>['colors']) {
  if (sets === 0) return { color: colors.surfaceHigh, opacity: 1 };
  const intensity = Math.sqrt(heatmapProgress(sets, colorLimit));
  const hue = 42 * (1 - intensity);
  return {
    color: `hsl(${hue}, ${colors.heatmapSaturation}%, ${colors.heatmapLightness}%)`,
    opacity: heatmapOpacity(sets, colorLimit),
  };
}

function BodyDiagram({ side, creditedSets, colorLimit, selected, onSelect, height, single }: {
  side: BodySide;
  creditedSets: ReadonlyMap<HeatmapRegion, number>;
  colorLimit: number;
  selected: HeatmapRegion | null;
  onSelect: (region: HeatmapRegion) => void;
  height: number;
  single: boolean;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={[styles.figure, single && styles.singleFigure]} aria-hidden importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height={height} viewBox="0 0 100 208" accessible={false}>
        <Circle cx={50} cy={15} r={11} fill={colors.outlineVariant} />
        {[false, true].map((mirrored) => (
          <G key={String(mirrored)} transform={mirrored ? 'translate(100 0) scale(-1 1)' : undefined}>
            <Path d={outline} fill={colors.outlineVariant} />
            {bodyViews[side].map(([region, path]) => {
              const fill = heatmapFill(creditedSets.get(region) ?? 0, colorLimit, colors);
              return (
                <G key={region}>
                  {fill.opacity < 1 && <Path d={path} fill={colors.surfaceHigh} />}
                  <Path d={path} fill={fill.color} fillOpacity={fill.opacity}
                    stroke={selected === region ? colors.onPrimaryContainer : colors.surface}
                    strokeWidth={selected === region ? 2 : 1}
                    onPress={() => onSelect(region)} />
                </G>
              );
            })}
          </G>
        ))}
      </Svg>
      {!single && <Text style={styles.caption}>{side}</Text>}
    </View>
  );
}

export function MuscleHeatmapCard({ title, counts, catalog, compact = false, weekly = false, fullColorSets, empty, controls }: {
  title: string;
  counts?: HeatmapCounts;
  catalog: Exercise[];
  compact?: boolean;
  weekly?: boolean;
  fullColorSets: WorkoutHeatmapFullColorSets;
  empty: string;
  controls?: ReactNode;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { width, height } = useWindowDimensions();
  const single = width < 480;
  const figureHeight = single ? Math.min(compact ? 312 : 336, Math.max(224, height * 0.5)) : compact ? 224 : 252;
  const colorLimit = weekly ? weeklyHeatmapSetTarget : fullColorSets;
  const map = useMemo(() => counts && muscleHeatmap(counts, catalog, 'full-primary'), [counts, catalog]);
  const creditedSets = useMemo(() => new Map(map?.regions.map(({ region, sets }) => [region, sets])), [map]);
  const [selected, setSelected] = useState<HeatmapRegion | null>(null);
  const [side, setSide] = useState<BodySide>('Front');
  const detail = map?.regions.find(({ region }) => region === selected);
  const selectedSets = detail?.sets ?? 0;
  const showColorThreshold = weekly && selected !== null && selected !== 'unmapped';

  function select(region: HeatmapRegion) {
    const other = side === 'Front' ? 'Back' : 'Front';
    if (single && !bodyViews[side].some(([key]) => key === region) && bodyViews[other].some(([key]) => key === region)) {
      setSide(other);
    }
    setSelected((current) => current === region ? null : region);
  }

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      {controls}
      {!map?.total ? <Text style={styles.caption}>{empty}</Text> : (
        <>
          {single && (
            <View style={styles.sideControls}>
              {bodySides.map((option) => (
                <MotionPressable key={option} accessibilityRole="button" accessibilityLabel={`${option} view`}
                  accessibilityState={{ selected: side === option }}
                  onPress={() => {
                    setSide(option);
                    if (selected && !bodyViews[option].some(([region]) => region === selected)) setSelected(null);
                  }}
                  style={[styles.region, styles.sideControl, side === option && styles.regionSelected]}>
                  <Text style={styles.regionLabel}>{option}</Text>
                </MotionPressable>
              ))}
            </View>
          )}
          <View style={styles.diagrams}>
            {(single ? [side] : bodySides).map((view) => (
              <BodyDiagram key={view} side={view} creditedSets={creditedSets} colorLimit={colorLimit}
                selected={selected} onSelect={select} height={figureHeight} single={single} />
            ))}
          </View>
          {selected && (
            <View style={styles.detail}>
              <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.regionLabel}>
                {heatmapRegions[selected]}{!showColorThreshold && ` · ${setLabel(selectedSets)}`}
              </Text>
              {showColorThreshold && (
                <Text accessibilityLiveRegion="polite" style={styles.caption}>
                  {selectedSets <= colorLimit
                    ? `${setNumber.format(selectedSets)} of ${setNumber.format(colorLimit)} credited sets for full color`
                    : `${setNumber.format(selectedSets)} credited sets · full color at ${setNumber.format(colorLimit)}`}
                </Text>
              )}
              {!showColorThreshold && !detail && <Text style={styles.caption}>No working sets credited in this view.</Text>}
              {selected === 'unmapped' && detail && <Text style={styles.caption}>These exercises have no recognized muscle target.</Text>}
              {detail?.lifts.map(({ id, name, sets }) => (
                <Text key={id} style={styles.caption}>{name} · {setLabel(sets)}</Text>
              ))}
            </View>
          )}
          <View style={styles.regions}>
            {map.regions.map(({ region, sets }) => (
              <MotionPressable key={region} accessibilityRole="button"
                accessibilityLabel={`${heatmapRegions[region]}, ${setLabel(sets)} credited`}
                accessibilityState={{ expanded: selected === region }}
                onPress={() => select(region)} style={[styles.region, selected === region && styles.regionSelected]}>
                <Text style={styles.regionLabel}>{heatmapRegions[region]} · {setLabel(sets)}</Text>
              </MotionPressable>
            ))}
          </View>
        </>
      )}
    </View>
  );
}

const useStyles = createThemedStyles(({ colors, depth }) => StyleSheet.create({
  card: { borderRadius: 24, padding: 16, gap: 8, backgroundColor: colors.surfaceContainer, boxShadow: depth.compact },
  title: { color: colors.onSurface, fontSize: 18, fontWeight: '800' },
  caption: { color: colors.onSurfaceVariant, fontSize: 13, fontWeight: '600' },
  diagrams: { flexDirection: 'row', justifyContent: 'center', gap: 16, paddingVertical: 4 },
  figure: { flex: 1, maxWidth: 172, alignItems: 'center', gap: 4 },
  singleFigure: { maxWidth: 250 },
  sideControls: { flexDirection: 'row', gap: 8, alignSelf: 'center' },
  sideControl: { minWidth: 88, alignItems: 'center', flexShrink: 1 },
  regions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  region: { minHeight: 48, maxWidth: '100%', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6,
    justifyContent: 'center', backgroundColor: colors.surfaceHigh },
  regionSelected: { backgroundColor: colors.primaryContainer },
  regionLabel: { fontSize: 13, fontWeight: '800', color: colors.onPrimaryContainer },
  detail: { borderRadius: 16, padding: 12, gap: 6, backgroundColor: colors.surfaceHigh },
}));
