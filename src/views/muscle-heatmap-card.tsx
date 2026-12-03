import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useContext, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions, type ScrollView } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';

import type { WorkoutHeatmapFullColorSets } from '../app-preferences';
import type { Exercise } from '../exercises';
import { Disclosure, MotionPressable, ReducedMotion, Reveal } from '../motion';
import { heatmapOpacity, heatmapProgress, heatmapRegions, muscleHeatmap, weeklyHeatmapSetTarget, type HeatmapCounts, type HeatmapRegion } from '../muscle-heatmap';
import { createThemedStyles, useTheme } from '../theme';

import { bodyViews } from './muscle-heatmap-anatomy';

const bodySides = ['Front', 'Back'] as const;
type BodySide = (typeof bodySides)[number];
// Extend small targets into the blank space beside the figure. Painted muscle shapes
// sit above these paths, so each adjacent muscle keeps its own touch area.
const shoulderTouchArea = 'M-12 16 H34 V40 L31 49 L28 60 H-12Z';
const calfTouchArea = 'M23 144 L44 144 L43 176 H24Z';

const sideOptions = bodySides.map((side) => ({ value: side, label: side, accessibilityLabel: `${side} view` }));

export function HeatmapToggle<T extends string>({ label, options, value, onChange }: {
  label: string;
  options: readonly { value: T; label: string; accessibilityLabel?: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const styles = useStyles();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} style={styles.toggle}>
      <View pointerEvents="none" style={styles.toggleTrack} />
      {options.map((option) => (
        <MotionPressable key={option.value} accessibilityRole="tab"
          accessibilityLabel={option.accessibilityLabel ?? option.label} accessibilityState={{ selected: value === option.value }}
          onPress={() => onChange(option.value)} style={styles.segment}>
          <View style={[styles.segmentSurface, value === option.value && styles.segmentSelected]}>
            <Text style={[styles.segmentLabel, value === option.value && styles.segmentLabelSelected]}>{option.label}</Text>
          </View>
        </MotionPressable>
      ))}
    </View>
  );
}

const setNumber = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

function setLabel(sets: number) {
  return `${setNumber.format(sets)} ${sets === 1 ? 'set' : 'sets'}`;
}

function heatmapFill(sets: number, colorLimit: number, colors: ReturnType<typeof useTheme>['colors']) {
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
  const drawing = bodyViews[side];
  return (
    <View style={[styles.figure, single && styles.singleFigure]} aria-hidden importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height={height} viewBox="-12 0 134 208" accessible={false}>
        <Path d={drawing.neutral} fill={colors.outline} fillOpacity={0.78} />
        {[false, true].map((mirrored) => (
          <G key={String(mirrored)} transform={mirrored ? 'translate(110 0) scale(-1 1)' : undefined}>
            <Path d={drawing.neutralPaired} fill={colors.outline} fillOpacity={0.78} />
            {single && (
              <>
                <Path d={shoulderTouchArea} fill="transparent" onPress={() => onSelect('sideDelts')} />
                {side === 'Back' && <Path d={calfTouchArea} fill="transparent" onPress={() => onSelect('calves')} />}
              </>
            )}
            {drawing.regions.map(([region, path, paired]) => {
              if (mirrored && !paired) return null;
              const sets = creditedSets.get(region) ?? 0;
              const fill = heatmapFill(sets, colorLimit, colors);
              const active = selected === region;
              const calf = region === 'calves';
              return (
                <G key={`${region}-${paired}`}>
                  <Path d={path} fill={calf && sets > 0 ? colors.surfaceHigh : colors.outline}
                    fillOpacity={calf && sets > 0 ? 1 : 0.78}
                    stroke={calf && active ? colors.surface : undefined} strokeWidth={calf && active ? 2.6 : 0} />
                  <Path d={path} fill={sets ? fill.color : 'transparent'} fillOpacity={fill.opacity}
                    stroke={active ? colors.onSurface : calf && sets > 0 ? fill.color : 'transparent'}
                    strokeOpacity={!active && calf ? fill.opacity : 1}
                    strokeWidth={active ? 0.9 : region === 'sideDelts' ? 2 : calf ? 1 : 0}
                    strokeLinejoin="round" onPress={() => onSelect(region)} />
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

export function MuscleHeatmapCard({ title, counts, catalog, compact = false, weekly = false, fullColorSets, empty, controls, onRetry, getScrollView }: {
  title: string;
  counts?: HeatmapCounts;
  catalog: Exercise[];
  compact?: boolean;
  weekly?: boolean;
  fullColorSets: WorkoutHeatmapFullColorSets;
  empty: string;
  controls?: ReactNode;
  onRetry?: () => void;
  getScrollView: () => ComponentRef<typeof ScrollView> | null | undefined;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { width, height, fontScale } = useWindowDimensions();
  const single = width < 480;
  const overlayControls = single && fontScale <= 1.2;
  const figureHeight = Math.min(compact ? 212 : 236, Math.max(176, height * 0.37));
  const colorLimit = weekly ? weeklyHeatmapSetTarget : fullColorSets;
  const map = useMemo(() => counts && muscleHeatmap(counts, catalog, 'full-primary'), [counts, catalog]);
  const creditedSets = useMemo(() => new Map(map?.regions.map(({ region, sets }) => [region, sets])), [map]);
  const [selected, setSelected] = useState<HeatmapRegion | null>(null);
  const [side, setSide] = useState<BodySide>('Front');
  const [breakdownOpen, setBreakdownOpen] = useState(false);
  const reduced = useContext(ReducedMotion);
  const detailAnchor = useRef<ComponentRef<typeof View>>(null);
  const scrollRequest = useRef<symbol | null>(null);
  const detail = map?.regions.find(({ region }) => region === selected);
  const selectedSets = detail?.sets ?? 0;
  const showColorThreshold = weekly && selected !== null && selected !== 'unmapped';

  function select(region: HeatmapRegion) {
    const other = side === 'Front' ? 'Back' : 'Front';
    if (single && !bodyViews[side].regions.some(([key]) => key === region) && bodyViews[other].regions.some(([key]) => key === region)) {
      setSide(other);
    }
    const nextSelection = selected === region ? null : region;
    scrollRequest.current = nextSelection ? Symbol() : null;
    setSelected(nextSelection);
  }

  function revealSelection() {
    const requested = scrollRequest.current;
    const anchor = detailAnchor.current;
    const scroll = getScrollView();
    const viewport = scroll?.getNativeScrollRef();
    const content = scroll?.getInnerViewRef();
    if (!requested || !anchor || !scroll || !viewport || !content) return;

    const edge = 12;
    viewport.measureInWindow((_, top, __, viewportHeight) => {
      anchor.measureInWindow((_, detailTop, __, detailHeight) => {
        const below = detailTop + detailHeight > top + viewportHeight - edge;
        const above = detailTop < top + edge;
        if (scrollRequest.current !== requested || detailAnchor.current !== anchor || !viewportHeight || !detailHeight) return;
        if (!above && !below) {
          scrollRequest.current = null;
          return;
        }

        anchor.measureLayout(content, (_, y) => {
          if (scrollRequest.current !== requested || detailAnchor.current !== anchor) return;
          scrollRequest.current = null;
          const fits = detailHeight + edge * 2 <= viewportHeight;
          scroll.scrollTo({ y: Math.max(0, below && !above && fits ? y + detailHeight - viewportHeight + edge : y - edge),
            animated: !reduced });
        });
      });
    });
  }

  const detailCard = (
    <Disclosure open={selected !== null} change={selected ?? undefined} onOpened={revealSelection} spring>
      {selected && (
        <View ref={detailAnchor} collapsable={false}>
          <Reveal change={selected} distance={-16} style={styles.detail}>
            <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.detailTitle}>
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
          </Reveal>
        </View>
      )}
    </Disclosure>
  );

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
        {controls}
      </View>
      {onRetry && (
        <MotionPressable accessibilityRole="button" onPress={onRetry} style={styles.row}>
          <Text style={styles.accent}>Retry heatmap</Text>
        </MotionPressable>
      )}
      {!map?.total ? <Text style={styles.caption}>{empty}</Text> : (
        <>
          <View style={[styles.diagramWell, overlayControls && styles.diagramWithOverlay]}>
            {single && (
              <View style={[styles.sideControls, overlayControls && styles.sideControlsOverlay]}>
                <HeatmapToggle label="Body view" options={sideOptions} value={side} onChange={(option) => {
                  setSide(option);
                  if (selected && !bodyViews[option].regions.some(([region]) => region === selected)) {
                    scrollRequest.current = null;
                    setSelected(null);
                  }
                }} />
              </View>
            )}
            <Reveal change={`${single ? side : 'both'}:${weekly}`} distance={5} style={styles.diagrams}>
              {(single ? [side] : bodySides).map((view) => (
                <BodyDiagram key={view} side={view} creditedSets={creditedSets} colorLimit={colorLimit}
                  selected={selected} onSelect={select} height={figureHeight} single={single} />
              ))}
            </Reveal>
          </View>
          {!breakdownOpen && detailCard}
          <View style={styles.breakdown}>
            <MotionPressable accessibilityRole="button" accessibilityState={{ expanded: breakdownOpen }} style={styles.row}
              onPress={() => setBreakdownOpen((open) => !open)} pressCorners={[16, 12]}>
              <Text style={[styles.accent, styles.rowCopy]}>Muscle breakdown</Text>
              <MaterialCommunityIcons name={breakdownOpen ? 'chevron-up' : 'chevron-down'} size={19}
                color={colors.primary} accessible={false} />
            </MotionPressable>
            <Disclosure open={breakdownOpen} spring>
              <View style={styles.regions}>
                {map.regions.map(({ region, sets }) => (
                  <Pressable key={region} accessibilityRole="button"
                    accessibilityLabel={`${heatmapRegions[region]}, ${setLabel(sets)} credited`}
                    aria-pressed={selected === region}
                    onPress={() => select(region)}
                    style={({ pressed }) => [styles.row, (pressed || selected === region) && styles.rowSelected]}>
                    <Text style={[styles.regionLabel, styles.rowCopy]}>{heatmapRegions[region]}</Text>
                    <Text style={styles.caption}>{setLabel(sets)}</Text>
                  </Pressable>
                ))}
              </View>
            </Disclosure>
          </View>
          {breakdownOpen && detailCard}
        </>
      )}
    </View>
  );
}

const useStyles = createThemedStyles(({ colors, depth }) => StyleSheet.create({
  card: { borderRadius: 24, padding: 14, gap: 7, backgroundColor: colors.surfaceContainer, boxShadow: depth.compact },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 8 },
  title: { color: colors.onSurface, fontSize: 18, fontWeight: '800', flexShrink: 1 },
  caption: { color: colors.onSurfaceVariant, fontSize: 13, fontWeight: '600' },
  toggle: { flexDirection: 'row', maxWidth: '100%' },
  toggleTrack: { position: 'absolute', top: 9, bottom: 9, start: 0, end: 0,
    borderRadius: 16, backgroundColor: colors.surfaceHigh, boxShadow: depth.recessed },
  segment: { minWidth: 48, minHeight: 48, flexShrink: 1, justifyContent: 'center' },
  segmentSurface: { minHeight: 28, paddingHorizontal: 8, paddingVertical: 4, justifyContent: 'center',
    alignItems: 'center' },
  segmentSelected: { backgroundColor: colors.primaryContainer, boxShadow: depth.recessed, borderRadius: 14 },
  segmentLabel: { color: colors.onSurfaceVariant, fontSize: 12, textAlign: 'center', fontWeight: '600' },
  segmentLabelSelected: { color: colors.onPrimaryContainer, fontWeight: '800' },
  diagramWell: { borderRadius: 20, padding: 5, backgroundColor: colors.surface, boxShadow: depth.recessed },
  diagramWithOverlay: { paddingTop: 18 },
  diagrams: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  figure: { flex: 1, maxWidth: 172, alignItems: 'center', gap: 2 },
  singleFigure: { maxWidth: 150 },
  sideControls: { alignItems: 'flex-end', paddingHorizontal: 5 },
  sideControlsOverlay: { position: 'absolute', zIndex: 1, top: 2, end: 6, paddingHorizontal: 0 },
  breakdown: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.outlineVariant },
  regions: { borderRadius: 16, backgroundColor: colors.surfaceHigh, boxShadow: depth.recessed, paddingHorizontal: 6, paddingVertical: 2 },
  row: { minHeight: 48, flexDirection: 'row', gap: 7, alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4 },
  rowSelected: { borderRadius: 12, backgroundColor: colors.primaryContainer },
  rowCopy: { flex: 1, minWidth: 0 },
  accent: { color: colors.primary, fontSize: 13, fontWeight: '800' },
  regionLabel: { fontSize: 13, fontWeight: '700', color: colors.onSurface },
  detail: { borderRadius: 12, padding: 9, gap: 4, backgroundColor: colors.surfaceContainer, boxShadow: depth.recessed },
  detailTitle: { fontSize: 13, fontWeight: '800', color: colors.onSurface },
}));
