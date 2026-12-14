import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Fragment, useContext, useMemo, useRef, useState, type ComponentRef, type KeyboardEvent, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View, useWindowDimensions, type ScrollView } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { WorkoutHeatmapFullColorSets } from '../app-preferences';
import type { Exercise } from '../exercises';
import { Disclosure, MotionPressable, ReducedMotion, Reveal } from '../motion';
import { heatmapOpacity, heatmapProgress, heatmapRegions, muscleHeatmap, weeklyHeatmapSetTarget, type HeatmapCounts, type HeatmapRegion } from '../muscle-heatmap';
import { createThemedStyles, themes, useTheme } from '../theme';
import type { Comparison } from '../training-profile';

import { bodyViews } from './muscle-heatmap-anatomy';
import { revealScrollAnchor } from './scroll-view-anchor';

const bodySides = ['Front', 'Back'] as const;
type BodySide = (typeof bodySides)[number];
type BodyModel = keyof typeof bodyViews;

const sideOptions = bodySides.map((side) => ({ value: side, label: side, accessibilityLabel: `${side} view` }));

export function HeatmapToggle<T extends string>({ label, options, value, onChange, fill = false }: {
  label: string;
  options: readonly { value: T; label: string; accessibilityLabel?: string }[];
  value: T;
  onChange: (value: T) => void;
  fill?: boolean;
}) {
  const styles = useStyles();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} style={styles.toggle}>
      <View pointerEvents="none" style={styles.toggleTrack} />
      {options.map((option) => (
        <MotionPressable key={option.value} accessibilityRole="tab" pressCorners={[18, 12]}
          accessibilityLabel={option.accessibilityLabel ?? option.label} accessibilityState={{ selected: value === option.value }}
          onPress={() => onChange(option.value)} style={[styles.segment, fill && styles.segmentFill]}>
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

export function BodyDiagram({ model, side, heatmap, selection, onSelect, height, single }: {
  model: BodyModel;
  side: BodySide;
  heatmap?: { creditedSets: ReadonlyMap<HeatmapRegion, number>; colorLimit: number; selected: HeatmapRegion | null };
  selection?: ReadonlySet<HeatmapRegion>;
  onSelect: (region: HeatmapRegion) => void;
  height: number;
  single: boolean;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const drawing = bodyViews[model][side];
  const web = Platform.OS === 'web';
  const mapLabel = `${model} ${side.toLowerCase()} muscle map`;
  const decorative = web ? { 'aria-hidden': true } : undefined;
  const selectionIndex = drawing.regions.findIndex(([region]) => region === heatmap?.selected);
  const regionLabel = (region: HeatmapRegion) => heatmap
    ? `${heatmapRegions[region]}, ${setLabel(heatmap.creditedSets.get(region) ?? 0)} credited`
    : heatmapRegions[region];
  const adjustable = !web && !!heatmap;
  const actionRegions = !web && selection ? drawing.regions.map(([region]) => ({
    name: region,
    label: `${selection.has(region) ? 'Remove' : 'Select'} ${heatmapRegions[region]}`,
  })) : undefined;

  function moveSelection(direction: number) {
    const count = drawing.regions.length;
    const next = selectionIndex < 0 ? (direction === 1 ? 0 : count - 1) : (selectionIndex + direction + count) % count;
    onSelect(drawing.regions[next][0]);
  }

  return (
    <View style={[styles.figure, single && styles.singleFigure]} accessible={adjustable || !!actionRegions}
      accessibilityRole={adjustable ? 'adjustable' : undefined}
      accessibilityLabel={adjustable || actionRegions ? mapLabel : undefined}
      accessibilityHint={actionRegions ? 'Use accessibility actions to select muscles' : undefined}
      accessibilityValue={adjustable ? { text: selectionIndex >= 0 ? regionLabel(drawing.regions[selectionIndex][0]) : 'Choose a muscle' } : undefined}
      accessibilityActions={adjustable ? [{ name: 'increment' }, { name: 'decrement' }] : actionRegions}
      onAccessibilityAction={web ? undefined : ({ nativeEvent }) => {
        if (adjustable) moveSelection(nativeEvent.actionName === 'increment' ? 1 : -1);
        else {
          const region = actionRegions?.find(({ name }) => name === nativeEvent.actionName)?.name;
          if (region) onSelect(region);
        }
      }}>
      <Svg width="100%" height={height} viewBox={drawing.viewBox} accessible={web ? undefined : false}
        {...(web ? { role: 'group', 'aria-label': mapLabel } : undefined)}>
        <Path d={drawing.neutral} fill={colors.outline} fillOpacity={0.58} pointerEvents="none" {...decorative} />
        {/* Exact shapes win over padded outlines and the larger targets for small regions. */}
        {drawing.regions.map(([region, path]) => {
          const props = { d: path, fill: 'none', stroke: 'transparent', strokeWidth: selection ? 108 : 90,
            strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
          return web
            ? <path key={`padding-${region}`} {...props} onClick={() => onSelect(region)} aria-hidden />
            : <Path key={`padding-${region}`} {...props} onPress={() => onSelect(region)} />;
        })}
        {drawing.touchAreas.map(([region, path]) => web
          ? <path key={`target-${region}`} d={path} fill="transparent" onClick={() => onSelect(region)} aria-hidden />
          : <Path key={`target-${region}`} d={path} fill="transparent" onPress={() => onSelect(region)} />)}
        {drawing.regions.map(([region, path]) => {
          const sets = heatmap?.creditedSets.get(region) ?? 0;
          const fill = heatmapFill(sets, heatmap?.colorLimit ?? 1, colors);
          const active = selection?.has(region) ?? heatmap?.selected === region;
          const shape = { d: path, fill: selection && active ? colors.primary : colors.outline,
            stroke: selection && active ? colors.onPrimary : colors.surface,
            strokeWidth: selection && active ? 6 : 3, strokeLinejoin: 'round' as const };
          return (
            <Fragment key={region}>
              {web ? (
                <path {...shape} role="button" tabIndex={0} aria-label={regionLabel(region)} aria-pressed={active}
                  onClick={() => onSelect(region)} onKeyDown={(event: KeyboardEvent<SVGPathElement>) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onSelect(region);
                    }
                  }} />
              ) : <Path {...shape} onPress={() => onSelect(region)} />}
              {heatmap && (sets > 0 || active) && (
                <Path d={path} fill={sets ? fill.color : 'none'} fillOpacity={fill.opacity}
                  stroke={active ? colors.onSurface : colors.surface} strokeWidth={active ? 6 : 3}
                  strokeLinejoin="round" pointerEvents="none" {...decorative} />
              )}
            </Fragment>
          );
        })}
      </Svg>
      {!single && <Text style={styles.caption}>{side}</Text>}
    </View>
  );
}

export function MuscleHeatmapCard({ title, counts, catalog, profileSex, compact = false, weekly = false, fullColorSets, empty, controls, onRetry, getScrollView }: {
  title: string;
  counts?: HeatmapCounts;
  catalog: Exercise[];
  profileSex?: Comparison['sex'];
  compact?: boolean;
  weekly?: boolean;
  fullColorSets: WorkoutHeatmapFullColorSets;
  empty: string;
  controls?: ReactNode;
  onRetry?: () => void;
  getScrollView: () => ComponentRef<typeof ScrollView> | null | undefined;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const comicHomePanel = compact && theme === themes['last-rep'];
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const single = width < 560;
  const figureHeight = single ? Math.min(500, Math.max(350, width * 1.18)) : 450;
  const colorLimit = weekly ? weeklyHeatmapSetTarget : fullColorSets;
  const map = useMemo(() => counts && muscleHeatmap(counts, catalog, 'full-primary'), [counts, catalog]);
  const creditedSets = useMemo(() => new Map(map?.regions.map(({ region, sets }) => [region, sets])), [map]);
  const [expanded, setExpanded] = useState(true);
  const model: BodyModel = profileSex === 'female' ? 'Female' : 'Male';
  const [selected, setSelected] = useState<HeatmapRegion | null>(null);
  const [side, setSide] = useState<BodySide>('Front');
  const reduced = useContext(ReducedMotion);
  const detailAnchor = useRef<ComponentRef<typeof View>>(null);
  const scrollRequest = useRef<symbol | null>(null);
  const detail = map?.regions.find(({ region }) => region === selected);
  const unmapped = creditedSets.get('unmapped');
  const selectedSets = detail?.sets ?? 0;
  const showColorThreshold = weekly && selected !== null && selected !== 'unmapped';

  function select(region: HeatmapRegion) {
    const next = selected === region ? null : region;
    scrollRequest.current = next ? Symbol() : null;
    setSelected(next);
  }

  function changeSide(option: BodySide) {
    setSide(option);
    if (selected && !bodyViews[model][option].regions.some(([region]) => region === selected)) {
      scrollRequest.current = null;
      setSelected(null);
    }
  }

  function revealSelection() {
    const requested = scrollRequest.current;
    const anchor = detailAnchor.current;
    const scroll = getScrollView();
    if (!requested || !anchor || !scroll) return;

    revealScrollAnchor(scroll, anchor, {
      animated: !reduced,
      isCurrent: () => scrollRequest.current === requested && detailAnchor.current === anchor,
      onReady: () => { scrollRequest.current = null; },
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
    <View style={[styles.card, comicHomePanel && styles.comicPanel]}>
      <View style={styles.header}>
        <MotionPressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ expanded }}
          style={styles.cardToggle} onPress={() => {
            scrollRequest.current = null;
            setExpanded((open) => !open);
          }}>
          <Text style={[styles.title, comicHomePanel && styles.comicTitle]}>{title}</Text>
          <MaterialCommunityIcons name={expanded ? 'chevron-up' : 'chevron-down'} size={20}
            color={colors.primary} accessible={false} />
        </MotionPressable>
        {expanded && controls}
      </View>
      {expanded && (
        <View style={styles.cardContent}>
          {onRetry && (
            <MotionPressable accessibilityRole="button" onPress={onRetry} style={styles.row}>
              <Text style={styles.accent}>Retry heatmap</Text>
            </MotionPressable>
          )}
          {!map?.total ? <Text style={styles.caption}>{empty}</Text> : (
            <>
              <View style={styles.diagramWell}>
                {single && (
                  <View style={styles.diagramControls}>
                    <HeatmapToggle label="Body view" options={sideOptions} value={side} onChange={changeSide} />
                  </View>
                )}
                <Reveal change={`${model}:${single ? side : 'both'}:${weekly}`} distance={5} style={styles.diagrams}>
                  {(single ? [side] : bodySides).map((view) => (
                    <BodyDiagram key={view} model={model} side={view} heatmap={{ creditedSets, colorLimit, selected }}
                      onSelect={select} height={figureHeight} single={single} />
                  ))}
                </Reveal>
              </View>
              {!!unmapped && (
                <MotionPressable accessibilityRole="button" accessibilityState={{ expanded: selected === 'unmapped' }}
                  onPress={() => select('unmapped')} style={styles.row}>
                  <Text style={styles.accent}>Unmapped · {setLabel(unmapped)}</Text>
                </MotionPressable>
              )}
              {detailCard}
            </>
          )}
        </View>
      )}
    </View>
  );
}

const useStyles = createThemedStyles(({ display, colors, depth }) => StyleSheet.create({
  card: { borderRadius: 24, paddingHorizontal: 14, paddingVertical: 6, backgroundColor: colors.surfaceContainer, boxShadow: depth.compact },
  cardContent: { gap: 7, paddingBottom: 8 },
  cardToggle: { flexGrow: 1, flexShrink: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 7 },
  comicPanel: { borderRadius: 2, borderWidth: 2, borderColor: colors.onSurface, boxShadow: 'none' },
  comicTitle: { fontStyle: 'italic', fontWeight: '900', textTransform: 'uppercase' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 8 },
  title: { color: colors.onSurface, fontSize: 18, fontWeight: '800', flexShrink: 1, ...display },
  caption: { color: colors.onSurfaceVariant, fontSize: 13, fontWeight: '600' },
  toggle: { flexDirection: 'row', maxWidth: '100%' },
  toggleTrack: { position: 'absolute', top: 9, bottom: 9, start: 0, end: 0,
    borderRadius: 16, backgroundColor: colors.surfaceHigh, boxShadow: depth.recessed },
  segment: { minWidth: 48, minHeight: 48, flexShrink: 1, justifyContent: 'center' },
  segmentFill: { flex: 1 },
  segmentSurface: { minHeight: 28, paddingHorizontal: 8, paddingVertical: 4, justifyContent: 'center',
    alignItems: 'center' },
  segmentSelected: { backgroundColor: colors.primaryContainer, boxShadow: depth.recessed, borderRadius: 14 },
  segmentLabel: { color: colors.onSurfaceVariant, fontSize: 12, textAlign: 'center', fontWeight: '600' },
  segmentLabelSelected: { color: colors.onPrimaryContainer, fontWeight: '800' },
  diagramWell: { borderRadius: 20, padding: 5, backgroundColor: colors.surface, boxShadow: depth.recessed },
  diagramControls: { alignItems: 'flex-end', paddingHorizontal: 5 },
  diagrams: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  figure: { flex: 1, maxWidth: 300, alignItems: 'center', gap: 2 },
  singleFigure: { maxWidth: 340 },
  row: { minHeight: 48, flexDirection: 'row', gap: 7, alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4 },
  accent: { color: colors.primary, fontSize: 13, fontWeight: '800' },
  detail: { borderRadius: 12, padding: 9, gap: 4, backgroundColor: colors.surfaceContainer, boxShadow: depth.recessed },
  detailTitle: { fontSize: 13, fontWeight: '800', color: colors.onSurface },
}));
