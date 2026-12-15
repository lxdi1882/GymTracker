import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';

import { baseExerciseId, groupExerciseMachines, matchesExerciseSearch, type Exercise } from '../exercises';
import { FocusInput, MotionPressable } from '../motion';
import { createThemedStyles, useTheme } from '../theme';
import type { useAppPreferences } from '../view-models/use-app-preferences';
import { loadWorkingSetCounts } from '../workout-storage';
import { ExerciseDetails, ExerciseInfoButton } from './exercise-details';

function muscleLabel({ muscleGroup, subTarget }: Exercise) {
  const target = muscleGroup === 'Chest' && /^(Upper|Mid|Lower)$/.test(subTarget) ? `${subTarget} chest` : subTarget;
  return [muscleGroup, target].filter(Boolean).join(' | ');
}

export function GraphExerciseScreen({ heading, catalog, selected, revision, app, onSelect }: {
  heading: ReactNode;
  catalog: Exercise[];
  selected?: string;
  revision: number;
  app: ReturnType<typeof useAppPreferences>;
  onSelect: (id: string) => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [query, setQuery] = useState('');
  const [details, setDetails] = useState<Exercise>();
  const [attempt, setAttempt] = useState(0);
  const [counts, setCounts] = useState<Map<string, number> | null>();
  const { pinnedGraphExerciseIds: pinnedIds, lastMachineByExercise } = app.preferences;
  const pins = useMemo(() => new Set(pinnedIds?.map(baseExerciseId)), [pinnedIds]);

  useEffect(() => {
    let active = true;
    void loadWorkingSetCounts().then((rows) => {
      if (active) setCounts(new Map(rows.map(({ exerciseId, workingSets }) => [exerciseId, workingSets])));
    }).catch(() => {
      if (active) setCounts(null);
    });
    return () => { active = false; };
  }, [attempt, revision]);

  const ordered = useMemo(() => {
    if (!counts) return [];
    const setCount = (id: string) => counts.get(id) ?? 0;
    return groupExerciseMachines(catalog).flatMap(({ exercise, machines }) => {
      const loggedMachines = machines.filter(({ id }) => setCount(id) > 0)
        .sort((a, b) => setCount(b.id) - setCount(a.id));
      if (!loggedMachines.length) return [];
      return [{ exercise, machines: loggedMachines, pinned: pins.has(exercise.id),
        sets: loggedMachines.reduce((sum, { id }) => sum + setCount(id), 0), muscles: muscleLabel(exercise) }];
    }).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.sets - a.sets
      || a.exercise.name.localeCompare(b.exercise.name) || a.exercise.id.localeCompare(b.exercise.id));
  }, [catalog, counts, pins]);
  const matches = ordered.filter(({ machines, muscles }) => machines.some(({ name }) => matchesExerciseSearch(`${name} ${muscles}`, query)));

  function togglePin(id: string) {
    const next = new Set(pins);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    void app.change({ pinnedGraphExerciseIds: [...next] });
  }

  const picker = (
    <FlatList
      style={styles.list}
      contentContainerStyle={styles.results}
      data={matches}
      keyExtractor={({ exercise }) => exercise.id}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={
        <View style={styles.header}>
          {heading}
          <View style={styles.search}>
            <MaterialCommunityIcons name="magnify" size={22} color={colors.onSurfaceVariant} accessible={false} />
            <FocusInput
              accessibilityLabel="Search exercises"
              focusColor={colors.primary}
              placeholder="Search exercises or muscles"
              placeholderTextColor={colors.onSurfaceVariant}
              value={query}
              onChangeText={setQuery}
              style={styles.input}
            />
          </View>
          {app.error ? (
            app.ready ? <Text accessibilityRole="alert" style={styles.status}>{app.error}</Text> : (
              <MotionPressable accessibilityRole="button" onPress={app.retry} style={styles.message}>
                <Text style={styles.status}>Couldn’t load pins. Tap to retry.</Text>
              </MotionPressable>
            )
          ) : null}
          {counts === null ? (
            <MotionPressable accessibilityRole="button" onPress={() => { setCounts(undefined); setAttempt((value) => value + 1); }} style={styles.message}>
              <Text style={styles.status}>Couldn’t load set counts. Tap to retry.</Text>
            </MotionPressable>
          ) : !counts && (
            <View style={styles.loading} accessibilityState={{ busy: true }}>
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.status}>Loading set counts…</Text>
            </View>
          )}
        </View>
      }
      ListEmptyComponent={counts ? (
        <Text style={styles.status}>{query.trim() ? 'No logged exercises match your search.' : 'No working sets logged yet.'}</Text>
      ) : undefined}
      renderItem={({ item: { exercise, machines, sets, pinned, muscles } }) => {
        const current = machines.find(({ id }) => id === selected);
        const recent = machines.find(({ id }) => id === lastMachineByExercise?.[exercise.id]);
        const searchMatch = query.trim() && !matchesExerciseSearch(`${exercise.name} ${muscles}`, query)
          ? machines.find(({ name }) => matchesExerciseSearch(`${name} ${muscles}`, query)) : undefined;
        const chartId = (searchMatch ?? current ?? recent ?? machines[0]).id;
        return (
          <View style={[styles.row, current && styles.current]}>
            <ExerciseInfoButton exercise={exercise} onOpen={setDetails} />
            <MotionPressable
              accessibilityRole="button"
              accessibilityState={{ selected: !!current }}
              android_ripple={{ color: colors.primaryContainer }}
              onPress={() => onSelect(chartId)}
              style={styles.exercise}
            >
              <View style={styles.copy}>
                <Text style={styles.name}>{exercise.name}</Text>
                <Text style={styles.detail}>{muscles}</Text>
                <Text style={styles.detail}>{sets} {sets === 1 ? 'set' : 'sets'}</Text>
              </View>
              {current && <MaterialCommunityIcons name="check" size={20} color={colors.primary} accessible={false} />}
            </MotionPressable>
            <MotionPressable
              accessibilityRole="button"
              accessibilityLabel={`${pinned ? 'Unpin' : 'Pin'} ${exercise.name}`}
              aria-pressed={pinned}
              disabled={!app.ready || app.saving}
              onPress={() => togglePin(exercise.id)}
              style={styles.pin}
            >
              <MaterialCommunityIcons name={pinned ? 'pin' : 'pin-outline'} size={22}
                color={pinned ? colors.primary : colors.onSurfaceVariant} accessible={false} />
            </MotionPressable>
          </View>
        );
      }}
    />
  );
  return (
    <>
      {picker}
      {details && <ExerciseDetails catalog={catalog} exercise={details} onClose={() => setDetails(undefined)} />}
    </>
  );
}

const useStyles = createThemedStyles(({ colors, depth }) => StyleSheet.create({
  header: { gap: 12 },
  search: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14,
    borderWidth: 1, borderColor: colors.outline, borderRadius: 26, backgroundColor: colors.surfaceHigh, boxShadow: depth.recessed },
  input: { flex: 1, minWidth: 0, paddingVertical: 10, color: colors.onSurface, fontSize: 16 },
  status: { color: colors.onSurfaceVariant, fontSize: 14 },
  message: { minHeight: 48, justifyContent: 'center' },
  loading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  list: { flex: 1 },
  results: { gap: 8, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24 },
  row: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, backgroundColor: colors.surfaceContainer, overflow: 'hidden' },
  current: { backgroundColor: colors.primaryContainer },
  exercise: { flex: 1, minHeight: 64, paddingStart: 8, paddingEnd: 8, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 8 },
  copy: { flex: 1, gap: 2 },
  name: { color: colors.onSurface, fontSize: 16, fontWeight: '600' },
  detail: { color: colors.onSurfaceVariant, fontSize: 14 },
  pin: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', marginEnd: 4 },
}));
