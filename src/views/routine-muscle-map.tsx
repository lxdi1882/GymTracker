import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MotionPressable, Reveal } from '../motion';
import { heatmapRegions, type HeatmapRegion } from '../muscle-heatmap';
import { createThemedStyles, useTheme } from '../theme';
import { bodyViews } from './muscle-heatmap-anatomy';
import { BodyDiagram, HeatmapToggle } from './muscle-heatmap-card';

const sides = [{ value: 'Front', label: 'Front' }, { value: 'Back', label: 'Back' }] as const;
export type RoutineBodySide = (typeof sides)[number]['value'];

export function RoutineMuscleMap({ model, selected, side, onSideChange, onToggle }: {
  model: keyof typeof bodyViews;
  selected: ReadonlySet<HeatmapRegion>;
  side: RoutineBodySide;
  onSideChange: (side: RoutineBodySide) => void;
  onToggle: (region: HeatmapRegion) => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { height, width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // Leave room for the page controls and one row of selected muscles on short phones.
  const diagramHeight = Math.max(200, Math.min(620, height - insets.top - insets.bottom - 284, (width - 56) * 1.76));

  return (
    <Reveal change="choose muscles" distance={12} springFade style={styles.content}>
      <View style={styles.summary}>
        <Text style={styles.instructions}>Tap muscles to train.</Text>
        <Text accessibilityLiveRegion="polite" style={styles.count}>{selected.size} selected</Text>
      </View>
      <View style={styles.well}>
        <HeatmapToggle label="Body view" options={sides} value={side} onChange={onSideChange} fill />
        <Reveal change={side} distance={5} springFade style={styles.diagram}>
          <BodyDiagram model={model} side={side} selection={selected} onSelect={onToggle} height={diagramHeight} single />
        </Reveal>
      </View>
      {selected.size > 0 && (
        <View style={styles.chips}>
          {[...selected].map((region) => (
            <Reveal key={region} change={region} distance={5}>
              <MotionPressable accessibilityRole="button" accessibilityLabel={`Remove ${heatmapRegions[region]}`}
                pressCorners={[22, 14]} onPress={() => onToggle(region)} style={styles.chip}>
                <Text style={styles.chipLabel}>{heatmapRegions[region]}</Text>
                <MaterialCommunityIcons name="close" size={17} color={colors.onPrimaryContainer} accessible={false} />
              </MotionPressable>
            </Reveal>
          ))}
        </View>
      )}
    </Reveal>
  );
}

const useStyles = createThemedStyles(({ colors, depth }) => StyleSheet.create({
  content: { gap: 10, paddingTop: 4 },
  summary: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 12, rowGap: 4 },
  instructions: { color: colors.onSurfaceVariant, fontSize: 15, fontWeight: '600' },
  count: { color: colors.onSurface, fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
  well: {
    borderRadius: 28, backgroundColor: colors.surface, borderColor: colors.outlineVariant,
    borderWidth: StyleSheet.hairlineWidth, boxShadow: depth.recessed, paddingHorizontal: 10, paddingBottom: 8,
  },
  diagram: { flexDirection: 'row', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: 14, gap: 6,
    borderRadius: 22, backgroundColor: colors.primaryContainer, borderColor: colors.primary, borderWidth: 1,
  },
  chipLabel: { color: colors.onPrimaryContainer, fontSize: 14, fontWeight: '700', flexShrink: 1 },
}));
