import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, AppState, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { exerciseName, type Exercise } from '../exercises';
import { MotionPressable, ReducedMotion, motion, nativeMotion } from '../motion';
import { MotionSheet } from '../motion-sheet';
import { useWeightUnit } from '../weight-unit-context';
import { formatWeight } from '../weight-units';
import { createThemedStyles, useTheme } from '../theme';
import { elapsedWorkoutMs, formatElapsed, formatSessionMinutes, loggedSetGaps, type WorkoutDraft } from '../workout';

function useTimerNow(anchor: number | null) {
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    if (anchor === null) return;
    let interval: ReturnType<typeof setInterval> | undefined;
    function update(active: boolean) {
      clearInterval(interval);
      if (active) {
        setNow(Date.now());
        interval = setInterval(() => setNow(Date.now()), 1000);
      }
    }
    update(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
    const subscription = AppState.addEventListener('change', (state) => update(state === 'active'));
    return () => { clearInterval(interval); subscription.remove(); };
  }, [anchor]);

  return now;
}

export function WorkoutTimers({ draft, totalSets, restSince, onOpen }: {
  draft: WorkoutDraft;
  totalSets: number;
  restSince: number | null;
  onOpen: () => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const reduced = useContext(ReducedMotion);
  const { fontScale } = useWindowDimensions();
  const resting = restSince !== null;
  const now = useTimerNow(restSince ?? draft.runningSinceMs);
  const session = formatSessionMinutes(elapsedWorkoutMs(draft, now));
  const rest = formatElapsed(restSince === null ? 0 : now - restSince);
  const position = useRef(new Animated.Value(resting ? 1 : 0)).current;
  const fade = useRef(new Animated.Value(resting ? 1 : 0)).current;
  const restPulse = useRef(new Animated.Value(0)).current;
  const previousSet = useRef(restSince);

  useLayoutEffect(() => {
    const toValue = resting ? 1 : 0;
    if (reduced) position.setValue(toValue);
    const contrast = Animated.timing(fade, {
      toValue, duration: reduced ? 110 : 210, easing: motion.enter, useNativeDriver: nativeMotion, isInteraction: false,
    });
    const transition = reduced ? contrast : Animated.parallel([contrast, Animated.spring(position, {
      toValue, ...motion.spatial, useNativeDriver: nativeMotion, isInteraction: false,
    })]);
    transition.start();
    return () => transition.stop();
  }, [fade, position, reduced, resting]);

  useLayoutEffect(() => {
    const previous = previousSet.current;
    previousSet.current = restSince;
    if (restSince === null || (previous !== null && restSince <= previous)) return;
    restPulse.setValue(1);
    const pulse = Animated.timing(restPulse, {
      toValue: 0, duration: reduced ? 130 : 490,
      easing: motion.enter, useNativeDriver: nativeMotion, isInteraction: false,
    });
    pulse.start();
    return () => {
      pulse.stop();
      restPulse.setValue(0);
    };
  }, [reduced, restPulse, restSince]);

  const oldOpacity = fade.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  const up = position.interpolate({ inputRange: [0, 1], outputRange: [0, -18] });
  const enter = position.interpolate({ inputRange: [0, 1], outputRange: [18, 0] });

  return (
    <View style={styles.timerCard}>
      <Animated.View pointerEvents="none" style={[styles.timerPulse, {
        opacity: restPulse.interpolate({ inputRange: [0, 1], outputRange: [0, 0.18] }),
      }]} />
      <View style={[styles.primaryTimer, { minHeight: Math.max(64, 63 * fontScale) }]}>
        <Animated.View pointerEvents="none" aria-hidden={resting}
          accessibilityElementsHidden={resting} importantForAccessibility={resting ? 'no-hide-descendants' : 'auto'}
          style={[styles.primaryLayer, { opacity: oldOpacity }, !reduced && { transform: [{ translateY: up }] }]}>
          <Text style={styles.timerLabel}>Session time</Text>
          <Text style={styles.sessionTime}>{session}</Text>
        </Animated.View>
        <Animated.View pointerEvents="none" aria-hidden={!resting}
          accessibilityElementsHidden={!resting} importantForAccessibility={resting ? 'auto' : 'no-hide-descendants'}
          style={[styles.primaryLayer, { opacity: fade }, !reduced && { transform: [{ translateY: enter }] }]}>
          <Text style={styles.restLabel}>Rest since last set</Text>
          <Text style={styles.restTime}>{rest}</Text>
        </Animated.View>
      </View>
      <Animated.View pointerEvents="none" aria-hidden={!resting}
        accessibilityElementsHidden={!resting} importantForAccessibility={resting ? 'auto' : 'no-hide-descendants'}
        style={[styles.sessionBadge, { opacity: fade }, !reduced && { transform: [{ translateY: enter }] }]}>
        <Text style={styles.badgeLabel}>Session</Text>
        <Text style={styles.badgeTime}>{session}</Text>
      </Animated.View>
      <MotionPressable accessibilityRole="button" accessibilityLabel={`Open session log, ${totalSets} ${totalSets === 1 ? 'set' : 'sets'}`}
        onPress={onOpen} style={styles.logButton}>
        <MaterialCommunityIcons name="playlist-check" size={21} color={colors.chartInk} accessible={false} />
        <Text style={styles.logButtonText}>{totalSets} {totalSets === 1 ? 'set' : 'sets'}</Text>
      </MotionPressable>
    </View>
  );
}

export function SessionLogSheet({ draft, catalog, restSince, onRemove, onClose, busy, error }: {
  draft: WorkoutDraft;
  catalog: Exercise[];
  restSince: number | null;
  onRemove: (exerciseId: string, index: number) => void;
  onClose: () => void;
  busy: boolean;
  error: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const unit = useWeightUnit();
  const gaps = loggedSetGaps(draft.exercises);
  const now = useTimerNow(restSince ?? draft.runningSinceMs);
  return (
    <MotionSheet expanded busy={busy} onClose={onClose}>
      {(dismiss) => (
        <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <Text accessibilityRole="header" style={styles.sheetTitle}>Session log</Text>
            <MotionPressable accessibilityRole="button" accessibilityLabel="Close session log" onPress={() => dismiss()} disabled={busy} style={styles.iconButton}>
              <MaterialCommunityIcons name="close" size={23} color={colors.primary} accessible={false} />
            </MotionPressable>
          </View>
          <View style={styles.clocks}>
            <View style={[styles.clockTile, styles.sessionTile]}>
              <Text style={styles.logLabel}>Session time</Text>
              <Text style={styles.tileNumber}>{formatSessionMinutes(elapsedWorkoutMs(draft, now))}</Text>
            </View>
            <View style={[styles.clockTile, styles.restTile]}>
              <Text style={styles.logLabel}>Since last set</Text>
              <Text style={styles.tileNumber}>{restSince === null ? '—' : formatElapsed(now - restSince)}</Text>
            </View>
          </View>
          {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          <ScrollView contentContainerStyle={styles.sets}>
            {draft.exercises.length === 0 && <Text style={styles.meta}>Logged sets will appear here.</Text>}
            {draft.exercises.map(({ exerciseId, sets }) => {
              const name = exerciseName(exerciseId, catalog);
              return (
                <View key={exerciseId} style={styles.liftCard}>
                  <Text accessibilityRole="header" style={styles.liftName}>{name}</Text>
                  {sets.map((set, index) => {
                    const gap = gaps.get(set);
                    return (
                      <View key={`${set.loggedAtMs ?? 'legacy'}:${index}`} style={styles.setRow}>
                        <View style={styles.setInfo}>
                          <Text style={styles.setValue}>{set.pinLevel === undefined ? formatWeight(set.weightKg, unit) : `Pin ${set.pinLevel}`} × {set.reps}</Text>
                          <Text style={styles.meta}>
                            {set.isWarmup ? 'Warm-up' : `Set ${index + 1}`}{gap === undefined ? '' : ` · ${formatElapsed(gap)} since previous log`}
                          </Text>
                        </View>
                        <MotionPressable accessibilityRole="button" accessibilityLabel={`Remove ${name} set ${index + 1}`}
                          disabled={busy} onPress={() => onRemove(exerciseId, index)} style={styles.iconButton}>
                          <MaterialCommunityIcons name="close" size={20} color={colors.onSurfaceVariant} accessible={false} />
                        </MotionPressable>
                      </View>
                    );
                  })}
                </View>
              );
            })}
          </ScrollView>
        </SafeAreaView>
      )}
    </MotionSheet>
  );
}

const useStyles = createThemedStyles(({ colors, depth }) => StyleSheet.create({
  timerCard: { minHeight: 84, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 24, backgroundColor: colors.chartSurface, boxShadow: depth.compact },
  timerPulse: { ...StyleSheet.absoluteFill, borderRadius: 24, backgroundColor: colors.secondaryContainer },
  primaryTimer: { flexGrow: 1, flexBasis: '34%', minWidth: 116, overflow: 'hidden' },
  primaryLayer: { ...StyleSheet.absoluteFill, justifyContent: 'center' },
  timerLabel: { color: colors.chartInk, fontSize: 12, fontWeight: '700' },
  restLabel: { color: colors.secondaryContainer, fontSize: 12, fontWeight: '700' },
  sessionTime: { color: colors.chartInk, fontSize: 30, fontWeight: '900', fontVariant: ['tabular-nums'] },
  restTime: { color: colors.secondaryContainer, fontSize: 34, fontWeight: '900', fontVariant: ['tabular-nums'] },
  sessionBadge: { minWidth: 64, flexShrink: 1, paddingVertical: 5, paddingHorizontal: 8, borderRadius: 11, backgroundColor: colors.primaryContainer },
  badgeLabel: { color: colors.onPrimaryContainer, fontSize: 10, fontWeight: '600' },
  badgeTime: { color: colors.onPrimaryContainer, fontSize: 14, fontWeight: '900', fontVariant: ['tabular-nums'] },
  logButton: { minWidth: 55, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 9, borderRadius: 15, borderWidth: 1, borderColor: colors.chartGrid },
  logButtonText: { color: colors.chartInk, fontSize: 11, fontWeight: '800' },
  logLabel: { color: colors.onSurface, fontSize: 13, fontWeight: '700' },
  sheet: { flex: 1, paddingHorizontal: 16, gap: 10, paddingTop: 10 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  sheetTitle: { color: colors.onSurface, fontWeight: '800', fontSize: 24, flexShrink: 1 },
  iconButton: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 15 },
  clocks: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  clockTile: { flex: 1, minWidth: 120, padding: 10, borderRadius: 16, gap: 4, boxShadow: depth.compact },
  sessionTile: { backgroundColor: colors.primaryContainer },
  restTile: { backgroundColor: colors.secondaryContainer },
  tileNumber: { fontSize: 25, fontWeight: '900', color: colors.onSurface, fontVariant: ['tabular-nums'] },
  sets: { gap: 9, paddingTop: 3, paddingBottom: 12 },
  liftCard: { padding: 10, backgroundColor: colors.surfaceHigh, borderRadius: 18, gap: 2, boxShadow: depth.recessed },
  liftName: { color: colors.onSurface, fontSize: 17, fontWeight: '800' },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: 6, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.outlineVariant },
  setInfo: { flex: 1, gap: 3, paddingVertical: 5 },
  setValue: { color: colors.primary, fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  meta: { color: colors.onSurfaceVariant, fontSize: 13 },
  error: { color: colors.error, fontSize: 14, fontWeight: '700' },
}));
