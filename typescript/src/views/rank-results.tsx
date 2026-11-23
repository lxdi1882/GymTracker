import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { exerciseName, type Exercise } from '../exercises';
import { MotionSheet } from '../motion-sheet';
import { Disclosure, MotionPressable, ReducedMotion, Reveal, motion, nativeMotion } from '../motion';
import { formatPoints, gainLabel, recordsLabel, type CareerRank, type LiftResult, type RankedWorkout, type SessionGrade, type TrainingLevel } from '../ranking';
import { colors, depth } from '../theme';

const gradeNotes: Record<SessionGrade, string> = {
  C: 'Baseline, warm-up, or a lighter session.',
  B: 'You held your usual strength.',
  A: 'You beat last session’s strength.',
  'A+': 'You set a baseline or matched a previous mark.',
  S: 'New all-time record.',
  SS: 'You beat an established strength record by at least 2.5%.',
  'SS+': 'You beat an established strength record by at least 5%.',
};

function LevelProgress({ training, newTrainingDay, compact = false }: {
  training: TrainingLevel;
  newTrainingDay?: boolean;
  compact?: boolean;
}) {
  const { level, days, daysToNext } = training;
  return (
    <View style={styles.level}>
      <View style={styles.metaLine}>
        <Text style={styles.strong}>Training Level {level}</Text>
        {!compact && newTrainingDay && <Text style={styles.positive}>+1 training day</Text>}
      </View>
      <View style={styles.track} accessibilityRole="progressbar"
        accessibilityLabel={`Training Level ${level}, ${daysToNext} training ${daysToNext === 1 ? 'day' : 'days'} to next level`}
        accessibilityValue={{ min: 0, max: days + daysToNext, now: days }}>
        {Array.from({ length: days + daysToNext }, (_, index) => (
          <View key={index} style={[styles.trackTick, index < days && styles.trackFilled]} />
        ))}
      </View>
      {!compact && <Text style={styles.meta}>{daysToNext} training {daysToNext === 1 ? 'day' : 'days'} to Level {level + 1}</Text>}
    </View>
  );
}

export function CareerCard({ career, onRetry }: { career: CareerRank | null | undefined; onRetry: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.career}>
      {career === null ? (
        <MotionPressable accessibilityRole="button" onPress={onRetry} style={styles.careerRow}>
          <Text style={styles.strong}>Retry Career PP</Text>
          <MaterialCommunityIcons name="reload" size={22} color={colors.primary} accessible={false} />
        </MotionPressable>
      ) : career ? (
        <>
          <MotionPressable accessibilityRole="button" accessibilityState={{ expanded: open }}
            accessibilityLabel={`Career PP, ${formatPoints(career.pp)}. How it works`}
            onPress={() => setOpen((value) => !value)} style={styles.careerRow}>
            <View style={styles.metaLine}>
              <View style={styles.careerIcon}>
                <MaterialCommunityIcons name="trophy-outline" size={20} color={colors.onPrimaryContainer} accessible={false} />
              </View>
              <View>
                <Text style={styles.meta}>Career PP</Text>
                <Text style={styles.careerValue}>{formatPoints(career.pp)}</Text>
              </View>
            </View>
            <View style={styles.careerLevel}><LevelProgress training={career.training} compact /></View>
            <MaterialCommunityIcons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={colors.primary} accessible={false} />
          </MotionPressable>
          <Disclosure open={open}>
            <Text style={styles.careerHelp}>Every lift contributes its best three training days at 100%, 75%, and 50%. Only one score per lift per day counts. Every five training days raises your level.</Text>
          </Disclosure>
        </>
      ) : (
        <View style={styles.careerRow}><Text style={styles.meta}>Loading Career PP…</Text></View>
      )}
    </View>
  );
}

function ResultMedal({ children, label, bigWin }: { children: ReactNode; label: string; bigWin: boolean }) {
  const reduced = useContext(ReducedMotion);
  const value = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useLayoutEffect(() => {
    if (reduced) {
      value.setValue(1);
      return;
    }
    const entrance = Animated.spring(value, {
      toValue: 1,
      ...(bigWin ? { stiffness: 240, damping: 14, mass: 0.9 } : motion.spatial),
      delay: 125,
      useNativeDriver: nativeMotion,
      isInteraction: false,
    });
    entrance.start();
    return () => entrance.stop();
  }, [bigWin, reduced, value]);

  return (
    <Animated.View style={[styles.medal, bigWin && styles.medalWin, {
      opacity: value.interpolate({ inputRange: [0, 1], outputRange: [0.62, 1], extrapolate: 'clamp' }),
      transform: [
        { scale: value.interpolate({ inputRange: [0, 1], outputRange: [bigWin ? 0.58 : 0.78, 1] }) },
        { rotate: value.interpolate({ inputRange: [0, 1], outputRange: [bigWin ? '-12deg' : '-4deg', '0deg'] }) },
      ],
    }]} accessible accessibilityLabel={label}>
      {children}
    </Animated.View>
  );
}

export function SessionResults({ result, catalog, onClose, onHistory }: {
  result: RankedWorkout;
  catalog: Exercise[];
  onClose: () => void;
  onHistory: () => void;
}) {
  const duration = result.workout.durationSeconds;
  const time = duration >= 60 ? `${Math.floor(duration / 60)}m ${duration % 60}s` : `${duration}s`;
  const bigWin = result.grade === 'SS' || result.grade === 'SS+';
  const wins = result.lifts.filter((lift) => lift.ppGain > 0 || recordsLabel(lift) || lift.lastSession === 'better');
  return (
    <MotionSheet expanded onClose={onClose}>
      {(dismiss) => (
        <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.sheet}>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.resultBody}>
            <View style={styles.hero}>
              <ResultMedal bigWin={bigWin} label={`Session grade ${result.grade.replace('+', ' plus')}`}>
                <Text style={[styles.grade, bigWin && styles.gradeWin]}>{result.grade}</Text>
              </ResultMedal>
              <Reveal change={result.grade} style={styles.heroCopy}>
                <Text accessibilityRole="header" style={styles.heroTitle}>Session cleared</Text>
                <Text style={styles.heroCaption}>{gradeNotes[result.grade]}</Text>
              </Reveal>
            </View>
            <View style={styles.statGrid}>
              <Stat label="Duration" value={time} />
              <Stat label={result.lifts.length === 1 ? 'Lift' : 'Lifts'} value={String(result.lifts.length)} />
              <Stat label={result.workingSets === 1 ? 'Working set' : 'Working sets'} value={String(result.workingSets)} />
            </View>
            <View style={styles.earned}>
              <Text style={styles.earnedValue}>{result.ppGain > 0 ? gainLabel(result.ppGain) : '0 PP gained'}</Text>
              {wins.length > 0 && wins.map((lift) => {
                const record = recordsLabel(lift);
                const label = record ?? (lift.firstScore ? 'Baseline scored' : lift.lastSession === 'better' ? 'Beat last session' : 'Ranked board improved');
                return (
                  <View key={lift.exerciseId} style={styles.winRow}>
                    <View style={styles.liftName}>
                      <Text style={styles.strong}>{exerciseName(lift.exerciseId, catalog)}</Text>
                      <Text style={styles.meta}>{label}</Text>
                      {lift.strengthPR && lift.bestSet && (
                        <Text style={styles.meta}>{lift.bestSet.weightKg} kg × {lift.bestSet.reps} · score {formatPoints(lift.score ?? 0)}</Text>
                      )}
                      {lift.weightPR && (!lift.strengthPR || lift.weightPR !== lift.bestSet) && (
                        <Text style={styles.meta}>{lift.weightPR.weightKg} kg × {lift.weightPR.reps} · heaviest set</Text>
                      )}
                    </View>
                    {lift.ppGain > 0 && <Text style={styles.positive}>{gainLabel(lift.ppGain)}</Text>}
                  </View>
                );
              })}
            </View>
            <View style={styles.levelCard}>
              <LevelProgress training={result.training} newTrainingDay={result.newTrainingDay} />
            </View>
          </ScrollView>
          <View style={styles.footer}>
            <MotionPressable accessibilityRole="button" onPress={() => dismiss(onHistory)} style={[styles.footerButton, styles.secondaryButton]}>
              <Text style={styles.secondaryLabel}>View workout</Text>
            </MotionPressable>
            <MotionPressable accessibilityRole="button" onPress={() => dismiss()} style={[styles.footerButton, styles.primaryButton]}>
              <Text style={styles.primaryLabel}>Done</Text>
            </MotionPressable>
          </View>
        </SafeAreaView>
      )}
    </MotionSheet>
  );
}

export function LiftResults({ result, name, onClose }: { result: LiftResult; name: string; onClose: () => void }) {
  const record = recordsLabel(result);
  return (
    <MotionSheet onClose={onClose}>
      {(dismiss) => (
        <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.sheet}>
          <ScrollView contentContainerStyle={styles.resultBody}>
            <Reveal change={result.exerciseId} style={[styles.hero, record && styles.recordHero]}>
              <ResultMedal bigWin={!!record} label={record ?? 'Lift complete'}>
                <MaterialCommunityIcons name={record ? 'trophy' : 'check-decagram'} size={42}
                  color={record ? colors.onTertiaryContainer : colors.onPrimaryContainer} accessible={false} />
              </ResultMedal>
              <Text accessibilityRole="header" style={[styles.heroTitle, record && styles.recordInk]}>{name} complete</Text>
              <Text style={[styles.heroCaption, record && styles.recordInk]}>{record ?? (result.lastSession === 'better' ? 'Beat last session' : 'Lift logged')}</Text>
            </Reveal>
            <View style={styles.statGrid}>
              <Stat label={result.workingSets === 1 ? 'Working set' : 'Working sets'} value={String(result.workingSets)} />
              {result.bestSet && <Stat label="Best working set" value={`${result.bestSet.weightKg} kg × ${result.bestSet.reps}`} />}
              {result.score !== null && <Stat label="Strength score" value={formatPoints(result.score)} />}
            </View>
            {result.ppGain > 0 && (
              <View style={styles.earned}>
                <Text style={styles.earnedValue}>{gainLabel(result.ppGain)} on save</Text>
                <Text style={styles.meta}>{result.firstScore ? 'This lift gets its first ranked score.' : 'This lift improves its ranked board.'}</Text>
              </View>
            )}
            {result.board.length > 0 && (
              <View style={styles.levelCard}>
                <Text style={styles.strong}>{result.ppGain > 0 ? 'Board after saving' : 'Ranked board'}</Text>
                <Text style={styles.meta}>{result.board.map(formatPoints).join('  ·  ')}</Text>
              </View>
            )}
          </ScrollView>
          <View style={styles.footer}>
            <MotionPressable accessibilityRole="button" onPress={() => dismiss()} style={[styles.footerButton, styles.primaryButton]}>
              <Text style={styles.primaryLabel}>Keep training</Text>
            </MotionPressable>
          </View>
        </SafeAreaView>
      )}
    </MotionSheet>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return <View style={styles.stat}><Text style={styles.statValue}>{value}</Text><Text style={styles.meta}>{label}</Text></View>;
}

const styles = StyleSheet.create({
  career: { borderRadius: 20, backgroundColor: colors.surfaceHigh, boxShadow: depth.recessed },
  careerRow: { minHeight: 64, paddingHorizontal: 12, paddingVertical: 9, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  careerIcon: { width: 35, height: 35, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: colors.primaryContainer },
  careerValue: { fontSize: 21, fontWeight: '800', color: colors.onSurface, fontVariant: ['tabular-nums'] },
  careerLevel: { flexGrow: 1, maxWidth: 190 },
  careerHelp: { color: colors.onSurfaceVariant, fontSize: 14, lineHeight: 20, paddingHorizontal: 14, paddingBottom: 14 },
  sheet: { flex: 1, paddingTop: 14, paddingHorizontal: 16 },
  resultBody: { gap: 12, paddingBottom: 10 },
  hero: { borderRadius: 23, backgroundColor: colors.chartSurface, alignItems: 'center', paddingVertical: 19, paddingHorizontal: 13, gap: 8 },
  heroCopy: { alignItems: 'center', gap: 5 },
  heroTitle: { color: colors.chartInk, fontSize: 29, fontWeight: '800', textAlign: 'center' },
  heroCaption: { color: colors.chartInk, fontSize: 14, textAlign: 'center' },
  recordHero: { backgroundColor: colors.tertiaryContainer },
  recordInk: { color: colors.onTertiaryContainer },
  medal: { minWidth: 102, minHeight: 86, borderRadius: 31, backgroundColor: colors.primaryContainer, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  medalWin: { backgroundColor: colors.tertiaryContainer, borderRadius: 28 },
  grade: { color: colors.onPrimaryContainer, fontSize: 50, fontWeight: '900', textAlign: 'center' },
  gradeWin: { color: colors.onTertiaryContainer },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stat: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 3, padding: 10, borderRadius: 16, backgroundColor: colors.surfaceHigh, boxShadow: depth.recessed },
  statValue: { color: colors.onSurface, fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
  levelCard: { backgroundColor: colors.surfaceHigh, borderRadius: 16, padding: 13, gap: 5, boxShadow: depth.recessed },
  level: { gap: 5 },
  track: { flexDirection: 'row', gap: 3, minWidth: 64 },
  trackTick: { flex: 1, height: 5, borderRadius: 3, backgroundColor: colors.outlineVariant },
  trackFilled: { backgroundColor: colors.primary },
  metaLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  meta: { color: colors.onSurfaceVariant, fontSize: 13, lineHeight: 18 },
  strong: { color: colors.onSurface, fontSize: 14, fontWeight: '700' },
  positive: { color: colors.onSecondaryContainer, fontSize: 14, fontWeight: '800' },
  liftName: { flexShrink: 1 },
  earned: { borderRadius: 17, padding: 13, gap: 7, backgroundColor: colors.secondaryContainer },
  earnedValue: { color: colors.onSecondaryContainer, fontSize: 21, fontWeight: '800' },
  winRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  footer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 8 },
  footerButton: { flexGrow: 1, minHeight: 48, justifyContent: 'center', alignItems: 'center', borderRadius: 26, paddingVertical: 9, paddingHorizontal: 12 },
  primaryButton: { backgroundColor: colors.primary },
  primaryLabel: { color: colors.onPrimary, fontSize: 16, fontWeight: '800' },
  secondaryButton: { backgroundColor: colors.primaryContainer },
  secondaryLabel: { color: colors.onPrimaryContainer, fontSize: 16, fontWeight: '800' },
});
