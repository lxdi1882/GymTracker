import Icon from '@expo/vector-icons/MaterialCommunityIcons';
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { baseExerciseId, exerciseName, matchesExerciseSearch, type Exercise } from '../exercises';
import { dateForDay } from '../history';
import { FocusInput, MotionPressable, Reveal } from '../motion';
import { describeHighlight, describeWorkingSet, type LiftHistory } from '../ranking/workout-results';
import { createThemedStyles, useTheme } from '../theme';
import { useExerciseRecords } from '../view-models/use-exercise-records';
import { useWeightUnit } from '../weight-unit-context';
import { formatWeight } from '../weight-units';
import { mango, Stamp } from './rhythm';

type OpenWorkout = (day: string, id: string) => void;
const date = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });

function RecordRow({ day, workoutId, onHistory, children }: {
  day: string; workoutId: string; onHistory?: OpenWorkout; children: ReactNode;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const row = <>
    <View style={styles.flex}>
      <Text style={styles.meta}>{date.format(dateForDay(day))}</Text>
      {children}
    </View>
    {onHistory && <Icon name="arrow-top-right" size={18} color={colors.primary} />}
  </>;
  return onHistory ? <MotionPressable accessibilityRole="button" accessibilityHint="Open this workout in History"
    style={styles.row} onPress={() => onHistory(day, workoutId)}>{row}</MotionPressable> : <View style={styles.row}>{row}</View>;
}

export function ExerciseRecords({ exerciseId, catalog, revision = 0, onHistory }: {
  exerciseId: string; catalog: Exercise[]; revision?: number; onHistory?: OpenWorkout;
}) {
  const styles = useStyles();
  const unit = useWeightUnit();
  const { data, error, retry } = useExerciseRecords(exerciseId, revision);
  const [allSets, setAllSets] = useState(false);
  const [limit, setLimit] = useState(6);
  if (error) return <MotionPressable accessibilityRole="button" onPress={retry} style={styles.row}>
    <Text style={styles.body}>Couldn’t load records. Tap to retry.</Text>
  </MotionPressable>;
  if (!data) return <Text style={styles.meta}>Loading personal records…</Text>;
  if (!data.sessions) return <Text style={styles.body}>Finish a workout with a working set to see your first record here.</Text>;

  const { bestSets, estimate, sessions, workingSets, improvements } = data;
  return <Reveal change={exerciseId} style={styles.section}>
    <Text style={styles.meta}>{sessions} {sessions === 1 ? 'workout' : 'workouts'} · {workingSets} working {workingSets === 1 ? 'set' : 'sets'}</Text>
    <View style={styles.group}>
      <View style={styles.banner}>
        <Stamp icon="trophy" color={mango} size={44} turn={-10} />
        <View style={styles.flex}>
          <Text style={styles.bannerLabel}>{estimate ? 'Estimated one-rep max' : bestSets[0].set.pinLevel ? 'Highest pin' : bestSets[0].set.weightKg ? 'Heaviest set' : 'Most reps'}</Text>
          <Text style={styles.best}>{estimate ? formatWeight(estimate.kg, unit, number) : describeWorkingSet(exerciseId, bestSets[0].set, unit)}</Text>
        </View>
      </View>
      {estimate && <RecordRow {...estimate} onHistory={onHistory}>
        <Text style={styles.body}>{describeWorkingSet(exerciseId, estimate.set, unit)}</Text>
      </RecordRow>}
    </View>
    <Text style={styles.title} accessibilityRole="header">{bestSets.length === 1 ? 'Best set' : 'Best reps by load'}</Text>
    <View style={styles.group}>
      {bestSets.slice(0, allSets ? undefined : 3).map((entry, index) =>
        <RecordRow key={index} {...entry} onHistory={onHistory}>
          <Text style={styles.body}>{describeWorkingSet(exerciseId, entry.set, unit)}</Text>
        </RecordRow>)}
      {bestSets.length > 3 && <MotionPressable accessibilityRole="button" accessibilityState={{ expanded: allSets }}
        onPress={() => setAllSets(!allSets)} style={styles.row}>
        <Text style={styles.link}>{allSets ? 'Show less' : 'Show all ' + bestSets.length + ' loads'}</Text>
      </MotionPressable>}
    </View>
    <Text style={styles.title} accessibilityRole="header">PR history</Text>
    {!improvements.length && <Text style={styles.meta}>Your first sets establish a baseline. New PRs will appear here.</Text>}
    <View style={styles.group}>
      {improvements.slice(0, limit).map(entry => <RecordRow key={entry.workoutId} {...entry} onHistory={onHistory}>
        {entry.changes.map((change, i) => <Text key={i} style={styles.body}>
          {describeHighlight(change, () => exerciseName(baseExerciseId(exerciseId), catalog), unit)}
        </Text>)}
      </RecordRow>)}
      {improvements.length > limit && <MotionPressable accessibilityRole="button" style={styles.row} onPress={() => setLimit(limit + 10)}>
        <Text style={styles.link}>Earlier records</Text>
      </MotionPressable>}
    </View>
  </Reveal>;
}

export function RecordsScreen({ catalog, exerciseId, lifts, onChoose, onHistory, onGraph, onRetry, revision }: {
  catalog: Exercise[]; exerciseId?: string; lifts?: LiftHistory[] | null; revision: number;
  onChoose: (id: string) => void; onHistory: OpenWorkout; onGraph: (id: string) => void; onRetry: () => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const unit = useWeightUnit();
  const [query, setQuery] = useState('');
  if (exerciseId) return <>
    <View style={styles.heading}>
      <Text style={[styles.title, styles.flex]}>{exerciseName(exerciseId, catalog)}</Text>
      <MotionPressable accessibilityRole="button" onPress={() => onGraph(exerciseId)} style={styles.graph}>
        <Icon name="chart-line" size={20} color={colors.primary} />
        <Text style={styles.link}>Graph</Text>
      </MotionPressable>
    </View>
    <ExerciseRecords catalog={catalog} exerciseId={exerciseId} revision={revision} onHistory={onHistory} />
  </>;
  if (lifts === null) return <MotionPressable accessibilityRole="button" onPress={onRetry} style={styles.row}>
    <Text style={styles.body}>Couldn’t load records. Tap to retry.</Text>
  </MotionPressable>;
  if (!lifts) return <Text style={styles.meta}>Loading records…</Text>;
  const matches = lifts.filter(lift => matchesExerciseSearch(exerciseName(lift.exerciseId, catalog), query));
  return <>
    <View style={styles.search}>
      <Icon name="magnify" color={colors.onSurfaceVariant} size={22} />
      <FocusInput style={styles.input} focusColor={colors.primary} placeholder="Search exercises or machines"
        placeholderTextColor={colors.onSurfaceVariant} accessibilityLabel="Search records" value={query} onChangeText={setQuery} />
    </View>
    {!matches.length && <Text style={styles.meta}>{lifts.length ? 'No matching exercises.' : 'Log a working set to start tracking records.'}</Text>}
    <View style={styles.group}>
      {matches.map(lift => <MotionPressable accessibilityRole="button" key={lift.exerciseId}
        onPress={() => onChoose(lift.exerciseId)} style={styles.row}>
        <Icon name="trophy-outline" color={colors.primary} size={24} />
        <View style={styles.flex}>
          <Text style={styles.body}>{exerciseName(lift.exerciseId, catalog)}</Text>
          <Text style={styles.meta}>{describeWorkingSet(lift.exerciseId, lift, unit)} · {lift.sessions} {lift.sessions === 1 ? 'workout' : 'workouts'}</Text>
        </View>
        <Icon name="chevron-right" color={colors.onSurfaceVariant} size={21} />
      </MotionPressable>)}
    </View>
  </>;
}

const useStyles = createThemedStyles(({ colors, display }) => StyleSheet.create({
  section: { gap: 12 },
  flex: { flex: 1, gap: 3, minWidth: 0 },
  title: { fontWeight: '800', ...display, fontSize: 21, color: colors.onSurface },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  graph: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48, paddingHorizontal: 14, borderRadius: 24, backgroundColor: colors.surfaceHigh },
  banner: { backgroundColor: colors.primaryContainer, padding: 20, gap: 14, flexDirection: 'row', alignItems: 'center' },
  bannerLabel: { color: colors.onPrimaryContainer, fontSize: 15 },
  best: { color: colors.onPrimaryContainer, fontWeight: '800', ...display, fontSize: 30, letterSpacing: -1 },
  body: { color: colors.onSurface, fontWeight: '700', ...display, fontSize: 16 },
  link: { color: colors.primary, fontWeight: '800', ...display, fontSize: 15 },
  meta: { color: colors.onSurfaceVariant, fontSize: 14 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, borderRadius: 28, backgroundColor: colors.surfaceHigh },
  input: { flex: 1, minHeight: 52, color: colors.onSurface, fontSize: 16, borderWidth: 0 },
  group: { borderRadius: 24, overflow: 'hidden', gap: 3 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 52, paddingVertical: 12, paddingHorizontal: 16, backgroundColor: colors.surfaceContainer, borderRadius: 6 },
}));
