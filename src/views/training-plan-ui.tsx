import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Disclosure, MotionPressable, ReducedMotion, motion, nativeMotion } from '../motion';
import { MotionSheet } from '../motion-sheet';
import { createThemedStyles, useTheme } from '../theme';
import { muscleName, splits, type Coverage, type Muscle, type PlanContext, type Split } from '../training-plan';
import { MuscleGoalRing, sweepSpring } from './muscle-goal-reveal';

const icons = {
  upper: 'human-handsup', push: 'arrow-up-bold-outline', pull: 'arrow-down-bold-outline',
  torso: 'shield-outline', arms: 'arm-flex-outline', legs: 'shoe-sneaker', 'full-body': 'dumbbell',
} as const;

export function SplitChoices({ choice, onChoose, disabled }: {
  choice?: Split | null;
  onChoose: (split: Split | null) => void;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.splitGrid}>
      {splits.map(({ id, name }, index) => (
        <MotionPressable key={id} accessibilityRole="button" accessibilityLabel={name}
          accessibilityState={{ selected: choice === id, disabled }} disabled={disabled}
          onPress={() => onChoose(id)} style={[
            styles.splitTile, index % 3 === 0 ? styles.lavender : index % 3 === 1 ? styles.mint : styles.amber,
            choice === id && styles.selected,
          ]}>
          <MaterialCommunityIcons name={icons[id]} size={22} color={colors.onSurface} accessible={false} />
          <Text style={styles.strong}>{name}</Text>
        </MotionPressable>
      ))}
      <MotionPressable accessibilityRole="button" accessibilityLabel="Just log" accessibilityState={{ selected: choice === null, disabled }}
        disabled={disabled} onPress={() => onChoose(null)} style={[styles.splitTile, styles.recessed, choice === null && styles.selected]}>
        <MaterialCommunityIcons name="lightning-bolt-outline" size={22} color={colors.primary} accessible={false} />
        <Text style={styles.strong}>Just log</Text>
      </MotionPressable>
    </View>
  );
}

type GoalPlanProps = { plan?: PlanContext; failed: boolean; onRetry: () => void };

const goalAreas: { name: string; muscles: Muscle[]; subTargets?: 'chest' | 'core' }[] = [
  { name: 'Chest', muscles: ['chest'], subTargets: 'chest' },
  { name: 'Back', muscles: ['lats', 'upper-back', 'lower-back'] },
  { name: 'Shoulders', muscles: ['front-delts', 'side-delts', 'rear-delts'] },
  { name: 'Arms', muscles: ['biceps', 'triceps', 'forearms'] },
  { name: 'Legs', muscles: ['quads', 'adductors', 'hamstrings', 'glutes', 'calves'] },
  { name: 'Core', muscles: ['core'], subTargets: 'core' },
];

export function TrainingCoverage({ plan, failed, onOpen }: {
  plan?: PlanContext; failed: boolean; onOpen: () => void;
}) {
  const active = plan?.coverage.filter(({ target }) => target > 0) ?? [];
  const met = active.filter(({ count, target }) => count >= target).length;
  const status = failed ? 'Couldn’t refresh goals' : !plan ? 'Loading goals…'
    : active.length ? `${met} of ${active.length} goals met` : 'No active goals';
  return <GoalEntry title="Weekly muscle goals" description={status} onPress={onOpen} />;
}

export function WeeklyMuscleGoalsScreen({ plan, failed, onRetry }: GoalPlanProps) {
  const styles = useStyles();
  const groups = goalAreas.flatMap(({ name, muscles, subTargets }) => {
    const goals = plan?.coverage.filter(({ muscle, target }) => target > 0 && muscles.includes(muscle)) ?? [];
    return goals.length ? [{ name, goals, details: subTargets && plan?.subTargetCoverage[subTargets] }] : [];
  });

  return (
    <>
      {(!plan || failed) && <GoalLoadStatus failed={failed} onRetry={onRetry} />}
      {groups.length > 0 && <GoalGroups groups={groups} />}
      {plan && !groups.length && (
        <Text style={styles.muted}>Set weekly muscle goals in Settings to see your progress here.</Text>
      )}
    </>
  );
}

type GoalGroup = { name: string; goals: Coverage[]; details?: { name: string; count: number }[] };

function GoalGroups({ groups }: { groups: GoalGroup[] }) {
  const styles = useStyles();
  const reduced = useContext(ReducedMotion);
  const [expanded, setExpanded] = useState<string>();
  const entrance = useRef(new Animated.Value(0)).current;
  const sweep = useRef(new Animated.Value(0)).current;

  useLayoutEffect(() => {
    if (reduced) {
      entrance.setValue(1);
      sweep.setValue(1);
      return;
    }
    const arrival = Animated.parallel([
      Animated.timing(entrance, {
        toValue: 1, duration: 520, easing: motion.enter, useNativeDriver: nativeMotion, isInteraction: false,
      }),
      Animated.spring(sweep, {
        toValue: 1, delay: 140, ...sweepSpring, overshootClamping: true,
        restDisplacementThreshold: 0.002, restSpeedThreshold: 0.02,
        useNativeDriver: false, isInteraction: false,
      }),
    ]);
    arrival.start();
    return () => arrival.stop();
  }, [entrance, reduced, sweep]);

  return (
    <View style={styles.breakdown}>
      {groups.map((group, index) => {
        const start = index * 0.09;
        const end = start + 0.5;
        const visibility = entrance.interpolate({
          inputRange: [start, end], outputRange: [0, 1], extrapolate: 'clamp',
        });
        return (
          <Animated.View key={group.name} style={reduced ? undefined : {
            opacity: visibility,
            transform: [
              { translateY: visibility.interpolate({ inputRange: [0, 0.8, 1], outputRange: [36, -3, 0] }) },
              { scale: visibility.interpolate({ inputRange: [0, 0.8, 1], outputRange: [0.92, 1.015, 1] }) },
            ],
          }}>
            <GoalGroupCard group={group} open={expanded === group.name} sweep={reduced ? undefined : sweep}
              onToggle={() => setExpanded((current) => current === group.name ? undefined : group.name)} />
          </Animated.View>
        );
      })}
    </View>
  );
}

function GoalGroupCard({ group, open, sweep, onToggle }: {
  group: GoalGroup; open: boolean; sweep?: Animated.Value; onToggle: () => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const reduced = useContext(ReducedMotion);
  const { fontScale } = useWindowDimensions();
  const arrow = useRef(new Animated.Value(0)).current;
  const { name, goals, details } = group;
  const count = goals.filter((goal) => goal.count >= goal.target).length;
  const target = goals.length;

  useLayoutEffect(() => {
    if (reduced) {
      arrow.setValue(open ? 1 : 0);
      return;
    }
    const turn = Animated.spring(arrow, {
      toValue: open ? 1 : 0, ...motion.spatial, useNativeDriver: nativeMotion, isInteraction: false,
    });
    turn.start();
    return () => turn.stop();
  }, [arrow, open, reduced]);

  return (
    <View style={styles.goalArea}>
      <MotionPressable accessibilityRole="button" accessibilityState={{ expanded: open }}
        accessibilityLabel={`${name}, ${count} of ${target} ${target === 1 ? 'goal' : 'goals'} met this week`}
        onPress={onToggle} style={[styles.goalAreaButton, open && styles.goalAreaOpen]} pressCorners={[24, 16]}>
        <View style={styles.ringWell}>
          <MuscleGoalRing before={0} count={count} target={target} fontScale={Math.min(fontScale, 2)}
            achieved={count >= target} sweep={sweep} size={76} />
        </View>
        <View style={styles.grow}>
          <Text style={styles.groupName}>{name}</Text>
          <Text style={styles.muted}>goals met</Text>
        </View>
        <Animated.View aria-hidden style={{ transform: [{
          rotate: arrow.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }),
        }] }}>
          <MaterialCommunityIcons name="chevron-down" size={24} color={colors.primary} />
        </Animated.View>
      </MotionPressable>
      <Disclosure open={open}>
        <View style={styles.goalDetails}>
          {goals.map((goal) => <GoalDetailRow key={goal.muscle} goal={goal} />)}
          {details?.map(({ name: detailName, count: days }) => (
            <View key={detailName} style={[styles.goalLine, styles.subTargetLine]}>
              <Text style={styles.goalName}>{detailName}</Text>
              <Text style={styles.dayCount}>{days} {days === 1 ? 'day' : 'days'}</Text>
            </View>
          ))}
        </View>
      </Disclosure>
    </View>
  );
}

function GoalDetailRow({ goal: { muscle, count, target, supportingDays } }: { goal: Coverage }) {
  const styles = useStyles();
  const name = muscleName[muscle];

  return (
    <View style={styles.breakdownRow}>
      <View style={styles.goalLine}>
        <Text style={styles.goalName}>{name}</Text>
        <Text style={styles.dayCount}>{count}/{target} days</Text>
      </View>
      <View aria-hidden style={styles.bar}>
        <View style={[styles.barFill, count >= target && styles.barMet, { width: `${Math.min(count / target, 1) * 100}%` }]} />
      </View>
      {!!supportingDays && (
        <Text style={styles.muted}>{supportingDays} supporting {supportingDays === 1 ? 'day' : 'days'}</Text>
      )}
    </View>
  );
}

export function MuscleGoalSettings({ plan, failed, onRetry, onGoal }: GoalPlanProps & {
  onGoal: (muscle: Muscle, target: number) => Promise<void>;
}) {
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);

  async function change(muscle: Muscle, target: number) {
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    setError('');
    try {
      await onGoal(muscle, target);
    } catch {
      setError('Couldn’t update the goal. Try again.');
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return (
    <>
      <GoalEntry title="Weekly muscle goals" description="Set training days per muscle" onPress={() => {
        setError('');
        setOpen(true);
      }} />
      {open && (
        <MotionSheet expanded busy={saving} onClose={() => setOpen(false)}>
          {(dismiss) => (
            <GoalSheet title="Edit weekly muscle goals" onClose={() => dismiss()} busy={saving}>
              {(!plan || failed) && <GoalLoadStatus failed={failed} onRetry={onRetry} />}
              {plan && (
                <>
                  <Text style={styles.muted}>Each muscle counts once per training day. Set a target to zero to turn it off.</Text>
                  {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
                  {plan.coverage.map(({ muscle, target }) => (
                    <View key={muscle} style={styles.goal}>
                      <View style={styles.grow}>
                        <Text style={styles.strong}>{muscleName[muscle]}</Text>
                        <Text style={styles.muted}>{target ? `${target} ${target === 1 ? 'day' : 'days'} per week` : 'Goal off'}</Text>
                      </View>
                      <IconButton label={`Decrease ${muscleName[muscle]} goal`} icon="minus"
                        disabled={saving || !target} onPress={() => void change(muscle, target - 1)} />
                      <IconButton label={`Increase ${muscleName[muscle]} goal`} icon="plus"
                        disabled={saving || target >= 7} onPress={() => void change(muscle, target + 1)} />
                    </View>
                  ))}
                </>
              )}
            </GoalSheet>
          )}
        </MotionSheet>
      )}
    </>
  );
}

function GoalEntry({ title, description, onPress }: { title: string; description: string; onPress: () => void }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <MotionPressable accessibilityRole="button" accessibilityLabel={`${title}. ${description}`}
      onPress={onPress} style={styles.coverage} pressCorners={[25, 19]}>
      <View style={styles.coverageIcon}>
        <MaterialCommunityIcons name="chart-donut" size={23} color={colors.onSecondaryContainer} accessible={false} />
      </View>
      <View style={styles.grow}>
        <Text style={styles.coverageTitle}>{title}</Text>
        <Text style={styles.coverageStatus}>{description}</Text>
      </View>
      <MaterialCommunityIcons name="chevron-right" size={22} color={colors.onSecondaryContainer} accessible={false} />
    </MotionPressable>
  );
}

function GoalSheet({ title, busy, onClose, children }: {
  title: string; busy?: boolean; onClose: () => void; children: ReactNode;
}) {
  const styles = useStyles();
  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.sheet}>
      <SheetTitle title={title} onClose={onClose} disabled={busy} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.sheetScroll}>{children}</ScrollView>
    </SafeAreaView>
  );
}

function GoalLoadStatus({ failed, onRetry }: Pick<GoalPlanProps, 'failed' | 'onRetry'>) {
  const styles = useStyles();
  return failed ? (
    <View>
      <Text accessibilityRole="alert" style={styles.error}>Couldn’t load weekly goals.</Text>
      <MotionPressable accessibilityRole="button" onPress={onRetry} style={styles.retry}>
        <Text style={styles.strong}>Retry goals</Text>
      </MotionPressable>
    </View>
  ) : <Text accessibilityLiveRegion="polite" style={styles.muted}>Loading weekly goals…</Text>;
}

function SheetTitle({ title, onClose, disabled }: {
  title: string; onClose: () => void; disabled?: boolean;
}) {
  const styles = useStyles();
  return (
    <View style={styles.actionHeading}>
      <Text style={styles.title} accessibilityRole="header">{title}</Text>
      <IconButton label="Close" icon="close" disabled={disabled} onPress={onClose} />
    </View>
  );
}

function IconButton({ label, icon, disabled, onPress }: {
  label: string;
  icon: 'plus' | 'minus' | 'close';
  disabled?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <MotionPressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}
      disabled={disabled} onPress={onPress} style={[styles.icon, disabled && styles.disabled]}>
      <MaterialCommunityIcons name={icon} size={21} color={colors.primary} accessible={false} />
    </MotionPressable>
  );
}

const useStyles = createThemedStyles(({ colors, depth }) => StyleSheet.create({
  sheet: { flex: 1, gap: 10, paddingHorizontal: 16, paddingTop: 10 },
  sheetScroll: { gap: 10, padding: 4, paddingBottom: 16 },
  splitGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  splitTile: { minHeight: 72, flexBasis: '45%', flexGrow: 1, borderRadius: 19, padding: 11, gap: 5, borderWidth: 1, borderColor: 'transparent', boxShadow: depth.compact },
  selected: { borderColor: colors.primary },
  lavender: { backgroundColor: colors.primaryContainer },
  mint: { backgroundColor: colors.secondaryContainer },
  amber: { backgroundColor: colors.tertiaryContainer },
  recessed: { backgroundColor: colors.surfaceHigh, boxShadow: depth.recessed },
  title: { flex: 1, fontSize: 22, fontWeight: '800', color: colors.onSurface },
  strong: { color: colors.onSurface, fontSize: 16, fontWeight: '800' },
  muted: { color: colors.onSurfaceVariant, fontSize: 13 },
  error: { color: colors.error, fontWeight: '700' },
  grow: { flex: 1, gap: 3, minWidth: 0 },
  actionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  coverage: { minHeight: 64, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 13, paddingVertical: 9, gap: 11, borderRadius: 25, backgroundColor: colors.secondaryContainer, boxShadow: depth.compact },
  coverageIcon: { width: 41, height: 41, borderRadius: 21, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  coverageTitle: { color: colors.onSecondaryContainer, fontSize: 16, fontWeight: '800' },
  coverageStatus: { color: colors.onSecondaryContainer, fontSize: 13 },
  breakdown: { gap: 12 },
  goalArea: { borderRadius: 24, backgroundColor: colors.surface, boxShadow: depth.compact },
  goalAreaButton: { minHeight: 88, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12,
    paddingVertical: 8, gap: 12, borderRadius: 24 },
  goalAreaOpen: { backgroundColor: colors.primaryContainer },
  ringWell: { backgroundColor: colors.surfaceHigh, borderRadius: 100, boxShadow: depth.recessed },
  groupName: { color: colors.onSurface, fontSize: 20, fontWeight: '800' },
  goalDetails: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16, gap: 12 },
  goalLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
  subTargetLine: { paddingStart: 10 },
  goalName: { color: colors.onSurface, fontSize: 14, fontWeight: '700', flexShrink: 1 },
  dayCount: { color: colors.onSurfaceVariant, fontSize: 13, fontVariant: ['tabular-nums'] },
  breakdownRow: { gap: 4 },
  bar: { height: 6, borderRadius: 3, backgroundColor: colors.surfaceHigh, boxShadow: depth.recessed },
  barFill: { height: '100%', borderRadius: 3, backgroundColor: colors.primary },
  barMet: { backgroundColor: colors.onSecondaryContainer },
  goal: { paddingVertical: 3, paddingHorizontal: 8, borderRadius: 16, flexDirection: 'row', gap: 5,
    alignItems: 'center', backgroundColor: colors.surfaceHigh, boxShadow: depth.recessed },
  retry: { minHeight: 48, alignSelf: 'flex-start', justifyContent: 'center', paddingHorizontal: 12 },
  icon: { minWidth: 44, minHeight: 48, justifyContent: 'center', alignItems: 'center', borderRadius: 14 },
  disabled: { opacity: 0.36 },
}));
