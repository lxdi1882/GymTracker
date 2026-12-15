import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useMemo, useState } from 'react';
import { FlatList, Keyboard, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { mint, Stamp } from './rhythm';
import { FocusInput, MotionPressable, Reveal } from '../motion';
import { MotionSheet } from '../motion-sheet';
import { baseExerciseId, groupExerciseMachines, machineLabel, matchesExerciseSearch, supportsPinLevel, type Exercise } from '../exercises';
import { exerciseGoalMuscles, muscleName, suggestExerciseSwaps } from '../training-plan';
import { createThemedStyles, useTheme } from '../theme';
import { MachineOptions, type MachinePicker } from './machine-options';
import { ExerciseDetails, ExerciseInfoButton } from './exercise-details';

function exerciseTargetLabel(exercise: Exercise) {
  const goals = exerciseGoalMuscles(exercise);
  const isBack = exercise.muscleGroup.trim().toLowerCase() === 'back';
  return goals.length > 1 || (isBack && goals.length === 1)
    ? goals.map((muscle) => muscleName[muscle]).join(' · ')
    : exercise.subTarget;
}

type ExercisePickerProps = {
  selected?: string;
  catalog: Exercise[];
  excluded?: ReadonlySet<string>;
  swapping?: Exercise;
  machinePicker: MachinePicker;
  onSelect: (id: string) => void;
  onClose: () => void;
};

export function ExercisePicker({ onSelect, onClose, ...props }: ExercisePickerProps) {
  return (
    <MotionSheet onClose={onClose}>
      {(dismiss) => <ExercisePickerContent {...props} onSelect={(id) => dismiss(() => onSelect(id))} onClose={() => dismiss()} />}
    </MotionSheet>
  );
}

export function ExercisePickerContent({ selected, catalog, excluded, swapping, machinePicker, onSelect, onClose, fullScreen = false }:
  ExercisePickerProps & { fullScreen?: boolean }) {
  const { colors, pop } = useTheme();
  const styles = useStyles();
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [machineGroup, setMachineGroup] = useState<string>();
  const [details, setDetails] = useState<Exercise>();
  const search = query.trim();
  const groups = useMemo(() => groupExerciseMachines(catalog), [catalog]);
  const available = groups.filter(({ exercise, machines }) => supportsPinLevel(exercise.id)
    || machines.some(({ id }) => !excluded?.has(id)));
  const suggested = swapping ? suggestExerciseSwaps(swapping, available.map(({ exercise }) => exercise)) : [];
  const swapBase = swapping && supportsPinLevel(swapping.id) ? baseExerciseId(swapping.id) : undefined;
  const showingSuggestions = !!swapping && !showAll && !search && (suggested.length > 0 || !!swapBase);
  const matches = showingSuggestions
    ? [swapBase, ...suggested.map(({ id }) => id)].flatMap((id, index, ids) => {
      const group = available.find(({ exercise }) => exercise.id === id);
      return group && ids.indexOf(id) === index ? [group] : [];
    })
    : available.filter(({ exercise, machines }) => machines.some(({ name }) =>
      matchesExerciseSearch(`${name} ${exercise.muscleGroup} ${exerciseTargetLabel(exercise)}`, search)));
  const group = groups.find(({ exercise }) => exercise.id === machineGroup);

  return (
    <SafeAreaView edges={fullScreen ? ['top', 'bottom', 'left', 'right'] : ['bottom', 'left', 'right']}
      style={[styles.content, fullScreen && styles.fullPage]}>
      <View style={[styles.heading, fullScreen && styles.pageHeading]}>
        <Text accessibilityRole="header" style={styles.title}>{group?.exercise.name ?? (swapping ? 'Swap exercise' : 'Choose exercise')}</Text>
        <MotionPressable accessibilityLabel={group ? 'Back to exercises' : fullScreen ? 'Back to editing routine' : 'Close exercise picker'}
          accessibilityRole="button"
          pressCorners={[24, 16]} onPress={() => {
            if (group) { Keyboard.dismiss(); setMachineGroup(undefined); }
            else { Keyboard.dismiss(); onClose(); }
          }} style={styles.close}>
          <MaterialCommunityIcons name={group || fullScreen ? 'arrow-left' : 'close'} size={24} color={colors.onSurface} accessible={false} />
        </MotionPressable>
      </View>
      {group ? (
        <ScrollView keyboardShouldPersistTaps="handled">
          <Reveal change={group.exercise.id} distance={8}>
            <MachineOptions key={group.exercise.id} machines={group.machines.filter(({ id }) => !excluded?.has(id))}
              selected={machinePicker.lastUsed[group.exercise.id] ?? group.exercise.id} excluded={excluded}
              onSelect={onSelect}
              onCreate={supportsPinLevel(group.exercise.id) ? (name) => machinePicker.create(group.exercise.id, name) : undefined} />
          </Reveal>
        </ScrollView>
      ) : (
        <>
          {swapping && <Text style={styles.context}>{swapping.name}</Text>}
          <View style={styles.search}>
            <MaterialCommunityIcons name="magnify" size={22} color={colors.onSurfaceVariant} accessible={false} />
            <FocusInput
              focusColor={colors.primary}
              accessibilityLabel="Search exercises"
              placeholder="Search exercises or muscles"
              placeholderTextColor={colors.onSurfaceVariant}
              value={query}
              onChangeText={setQuery}
              style={styles.searchInput}
            />
          </View>
          <Reveal change={showingSuggestions ? 'suggestions' : search ? 'search' : 'catalog'} springFade={fullScreen} style={styles.results}>
            <FlatList
              data={matches}
              keyExtractor={({ exercise }) => exercise.id}
              keyboardShouldPersistTaps="handled"
              ListHeaderComponent={showingSuggestions
                ? <Text accessibilityRole="header" style={styles.context}>Similar exercises</Text>
                : undefined}
              renderItem={({ item: { exercise, machines } }) => {
                const canChooseMachine = supportsPinLevel(exercise.id) || machines.length > 1;
                const recent = machines.find(({ id }) => id === machinePicker.lastUsed[exercise.id] && id !== exercise.id);
                const current = !!selected && baseExerciseId(selected) === exercise.id;
                return (
                  <View style={[styles.optionRow, current && styles.selected]}>
                    <ExerciseInfoButton exercise={exercise} onOpen={setDetails} />
                    <MotionPressable accessibilityRole="button" accessibilityState={{ selected: current }} pressCorners={[16, 12]}
                      onPress={() => {
                        if (canChooseMachine) { Keyboard.dismiss(); setMachineGroup(exercise.id); }
                        else { Keyboard.dismiss(); onSelect(exercise.id); }
                      }} style={[styles.option, styles.selectExercise]}>
                      <View style={styles.optionCopy}>
                        <Text style={styles.optionText}>{exercise.name}</Text>
                        {(recent || exercise.subTarget) && <Text style={styles.context}>{recent ? machineLabel(recent) : exerciseTargetLabel(exercise)}</Text>}
                      </View>
                      {pop ? <Stamp icon={canChooseMachine ? 'chevron-right' : current ? 'check' : 'plus'} size={32} color={mint} />
                        : (canChooseMachine || current) && (
                        <MaterialCommunityIcons name={canChooseMachine ? 'chevron-right' : 'check'} size={22} color={colors.primary} accessible={false} />
                      )}
                    </MotionPressable>
                  </View>
                );
              }}
              ListFooterComponent={showingSuggestions ? (
                <MotionPressable accessibilityRole="button" android_ripple={{ color: colors.primaryContainer }}
                  onPress={() => setShowAll(true)} style={styles.option}>
                  <Text style={styles.browse}>Browse all exercises</Text>
                </MotionPressable>
              ) : undefined}
              ListEmptyComponent={<Text style={styles.empty}>{search ? 'No exercises match your search.' : 'No exercises available.'}</Text>}
            />
          </Reveal>
        </>
      )}
      {details && <ExerciseDetails catalog={catalog} exercise={details} onClose={() => setDetails(undefined)} />}
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ display, colors, depth, pop }) => StyleSheet.create({
  content: { flex: 1, gap: 12, paddingHorizontal: 20, paddingTop: 12 },
  fullPage: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 10 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  pageHeading: { flexDirection: 'row-reverse', justifyContent: 'flex-end' },
  title: { color: colors.onSurface, fontSize: pop ? 28 : 24, fontWeight: '700', flexShrink: 1, ...display },
  close: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: colors.surfaceContainer, boxShadow: depth.compact },
  search: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, backgroundColor: colors.surfaceHigh, borderRadius: 26, boxShadow: depth.recessed, borderWidth: 1, borderColor: colors.outline },
  searchInput: { flex: 1, paddingVertical: 10, color: colors.onSurface, fontSize: 16 },
  results: { flex: 1 },
  option: { overflow: 'hidden', minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16 },
  optionRow: { marginVertical: pop ? 3 : 0, backgroundColor: pop ? colors.surface : undefined, paddingStart: pop ? 7 : 0, flexDirection: 'row', alignItems: 'center', minHeight: 56, borderRadius: 16 },
  selectExercise: { flex: 1, alignSelf: 'stretch', paddingStart: 8 },
  selected: { backgroundColor: colors.primaryContainer },
  optionCopy: { flex: 1, gap: 2 },
  context: { color: colors.onSurfaceVariant, fontSize: 14 },
  browse: { color: colors.primary, fontSize: 16, fontWeight: '700' },
  optionText: { color: colors.onSurface, fontSize: 16, flexShrink: 1, ...display },
  empty: { color: colors.onSurfaceVariant, fontSize: 16, padding: 14 },
}));
