import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useMemo, useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { exerciseLoad, exerciseName, groupExerciseMachines, matchesExerciseSearch, supportsPinLevel, type Exercise } from '../exercises';
import { FocusInput, MotionPressable, Reveal } from '../motion';
import { MotionSheet } from '../motion-sheet';
import { checkRoutine, setTargetLoad, type Routine } from '../routines';
import { goalAreaNames, recommendRoutine, routineGoalMuscles, type PlanContext } from '../training-plan';
import { useWeightUnit } from '../weight-unit-context';
import { parseWeightInput, weightInput } from '../weight-units';
import { createThemedStyles, useTheme } from '../theme';

import { isPinLevel } from '../workout';
import { MachineLoadChoice, type MachineLoadPreferences } from './machine-load-choice';
import { MachineOptions, type MachinePicker } from './machine-options';

export function RoutinePicker({ machinePicker, machineLoad, routines, catalog, goals, busy, onStart, onSave, onDelete, onEmpty, onClose }: {
  machinePicker: MachinePicker;
  machineLoad: MachineLoadPreferences;
  routines: Routine[];
  catalog: Exercise[];
  goals?: PlanContext;
  busy: boolean;
  onStart: (routine: Routine) => Promise<boolean>;
  onSave: (routine: Routine) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
  onEmpty: () => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const unit = useWeightUnit();
  const [editing, setEditing] = useState<Routine>();
  const [deleting, setDeleting] = useState<Routine>();
  const [targetFields, setTargetFields] = useState<Record<string, string>>({});
  const [targetLifts, setTargetLifts] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState('');
  const [machineGroup, setMachineGroup] = useState<string>();
  const [error, setError] = useState('');
  const exercisesById = useMemo(() => new Map(catalog.map((exercise) => [exercise.id, exercise])), [catalog]);
  const recommended = useMemo(() => goals && recommendRoutine(routines, exercisesById, goals), [goals, routines, exercisesById]);
  const orderedRoutines = recommended
    ? [recommended.routine, ...routines.filter(({ id }) => id !== recommended.routine.id)] : routines;
  const coveredAreas = editing ? goalAreaNames(routineGoalMuscles(editing, exercisesById)
    .filter((muscle) => goals?.goals[muscle] !== 0)) : [];
  const groups = useMemo(() => groupExerciseMachines(catalog), [catalog]);
  const used = new Set(editing?.lifts.map(({ exerciseId }) => exerciseId));
  const group = groups.find(({ exercise }) => exercise.id === machineGroup);
  const matches = editing ? groups.filter(({ exercise, machines }) =>
    (supportsPinLevel(exercise.id) || machines.some(({ id }) => !used.has(id)))
    && machines.some(({ name }) => matchesExerciseSearch(name, query))) : [];

  function addLift(exerciseId: string) {
    setEditing((current) => !current || current.lifts.some((lift) => lift.exerciseId === exerciseId) ? current
      : { ...current, lifts: [...current.lifts, { exerciseId, setCount: 2 }] });
    machinePicker.remember(exerciseId);
    setMachineGroup(undefined);
    setQuery('');
  }

  function editRoutine(routine: Routine) {
    setEditing(routine);
    setMachineGroup(undefined);
    setTargetFields({});
    setTargetLifts({});
    setQuery('');
    setError('');
  }

  function targetField(exerciseId: string, slot: number, field: string, fallback: string) {
    return targetFields[`${exerciseId}:${slot}:${field}`] ?? fallback;
  }

  async function save() {
    if (!editing) return;
    try {
      const lifts = editing.lifts.map((lift) => {
        const pinMode = machineLoad.pinIds.includes(lift.exerciseId);
        const targets = Array.from({ length: lift.setCount }, (_, slot) => {
          const original = lift.targets?.[slot];
          const load = targetField(lift.exerciseId, slot, pinMode ? 'pin' : 'load',
            pinMode ? String(original?.pinLevel ?? '') : weightInput(original?.weightKg, unit)).trim();
          const originalReps = original?.maxReps ? `${original.minReps}–${original.maxReps}` : String(original?.minReps ?? '');
          const reps = targetField(lift.exerciseId, slot, 'reps', originalReps).trim();
          const range = reps.match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/);
          if ((load && (pinMode ? !/^\d+$/.test(load) || !isPinLevel(Number(load)) : !/^\d+(?:[.,]\d+)?$/.test(load))) || (reps && !range)) {
            throw new Error(`${exerciseName(lift.exerciseId, catalog)}, set ${slot + 1}. Enter ${pinMode ? 'a positive pin level' : `weight in ${unit}`} and reps or a range such as 8–12.`);
          }
          const otherLoad = setTargetLoad(original, !pinMode);
          if (!load && !reps && otherLoad === undefined) return null;
          return {
            ...(pinMode ? { pinLevel: load ? Number(load) : undefined, weightKg: otherLoad }
              : { weightKg: load ? parseWeightInput(load, unit, original?.weightKg) : undefined, pinLevel: otherLoad }),
            ...(range ? { minReps: Number(range[1]) } : {}),
            ...(range?.[2] ? { maxReps: Number(range[2]) } : {}),
          };
        });
        return { ...lift, targets: targets.some(Boolean) ? targets : undefined };
      });
      const routine = { ...editing, name: editing.name.trim(), lifts };
      checkRoutine(routine, new Set(catalog.map(({ id }) => id)));
      if (await onSave(routine)) setEditing(undefined);
      else setError('Couldn’t save the routine.');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Check the routine targets.');
    }
  }

  return (
    <MotionSheet expanded busy={busy} onClose={onClose}>
      {(dismiss) => (
        <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.sheet}>
          <View style={styles.row}>
            <Text accessibilityRole="header" style={styles.title}>
              {deleting ? 'Delete routine?' : group?.exercise.name ?? (editing ? 'Edit routine' : 'Start workout')}
            </Text>
            <MotionPressable accessibilityRole="button" accessibilityLabel={group ? 'Back to editing routine' : editing || deleting ? 'Back to routines' : 'Close routines'}
              style={styles.icon} disabled={busy} onPress={() => {
                if (group) { Keyboard.dismiss(); setMachineGroup(undefined); }
                else if (deleting) { setDeleting(undefined); setError(''); }
                else if (editing) { setEditing(undefined); setError(''); }
                else dismiss();
              }}>
              <MaterialCommunityIcons name={editing || deleting ? 'arrow-left' : 'close'} color={colors.primary} size={23} accessible={false} />
            </MotionPressable>
          </View>
          {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          <ScrollView key={deleting ? 'confirm-delete' : 'routine-picker'} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.list}>
            {deleting ? (
              <>
                <Text style={styles.lift}>{deleting.name}</Text>
                <Text style={styles.label}>This removes the saved routine. Completed workouts stay in your history.</Text>
                <MotionPressable accessibilityRole="button" disabled={busy}
                  onPress={() => { setDeleting(undefined); setError(''); }} style={styles.secondary}>
                  <Text style={styles.lift}>Keep routine</Text>
                </MotionPressable>
                <MotionPressable accessibilityRole="button" disabled={busy} onPress={async () => {
                  setError('');
                  if (await onDelete(deleting.id)) setDeleting(undefined);
                  else setError('Couldn’t delete the routine. Try again.');
                }} style={[styles.secondary, busy && styles.inactive]}>
                  <Text style={[styles.lift, styles.error]}>{busy ? 'Deleting…' : 'Delete routine'}</Text>
                </MotionPressable>
              </>
            ) : group ? (
              <Reveal change={group.exercise.id} distance={8}>
                <MachineOptions key={group.exercise.id} machines={group.machines.filter(({ id }) => !used.has(id))}
                  selected={machinePicker.lastUsed[group.exercise.id] ?? group.exercise.id} excluded={used} onSelect={addLift}
                  onCreate={supportsPinLevel(group.exercise.id) ? (name) => machinePicker.create(group.exercise.id, name) : undefined} />
              </Reveal>
            ) : editing ? (
              <>
                <Text style={styles.label}>Routine name</Text>
                <FocusInput accessibilityLabel="Routine name" focusColor={colors.primary} value={editing.name} maxLength={60}
                  onChangeText={(name) => setEditing({ ...editing, name })} style={styles.input} />
                {editing.lifts.length > 0 && (
                  <Text accessibilityLiveRegion="polite" style={[styles.label, styles.goalPreview]}>
                    {coveredAreas.length ? `${goals ? 'Counts toward' : 'Muscle groups'} · ${coveredAreas.join(' · ')}`
                      : goals ? 'No active goals covered' : 'No muscles mapped'}
                  </Text>
                )}
                {editing.lifts.map(({ exerciseId, setCount, targets }, index) => {
                  const name = exerciseName(exerciseId, catalog);
                  return (
                    <Reveal key={exerciseId} change={exerciseId} style={styles.tile}>
                      <View style={styles.row}>
                        <Text style={styles.lift}>{name}</Text>
                        <MotionPressable accessibilityRole="button" accessibilityLabel={`Remove ${name}`} style={styles.icon}
                          onPress={() => setEditing({ ...editing, lifts: editing.lifts.filter((lift) => lift.exerciseId !== exerciseId) })}>
                          <MaterialCommunityIcons name="close" size={20} color={colors.primary} accessible={false} />
                        </MotionPressable>
                      </View>
                      <View style={styles.row}>
                        <View style={styles.inline}>
                          {[-1, 1].map((delta) => (
                            <MotionPressable key={delta} accessibilityRole="button"
                              accessibilityLabel={`${delta < 0 ? 'Decrease' : 'Increase'} ${name} set count`}
                              disabled={setCount + delta < 1 || setCount + delta > 30}
                              onPress={() => setEditing({ ...editing, lifts: editing.lifts.map((lift) =>
                                lift.exerciseId === exerciseId ? { ...lift, setCount: setCount + delta } : lift) })} style={styles.icon}>
                              <MaterialCommunityIcons name={delta < 0 ? 'minus' : 'plus'} size={19} color={colors.primary} accessible={false} />
                            </MotionPressable>
                          ))}
                          <Text style={styles.label}>{setCount} {setCount === 1 ? 'set' : 'sets'}</Text>
                        </View>
                        <MotionPressable accessibilityRole="button" accessibilityLabel={`Move ${name} earlier`} disabled={index === 0}
                          onPress={() => {
                            const lifts = [...editing.lifts];
                            [lifts[index - 1], lifts[index]] = [lifts[index], lifts[index - 1]];
                            setEditing({ ...editing, lifts });
                          }} style={styles.icon}>
                          <MaterialCommunityIcons name="arrow-up" size={20} color={index ? colors.primary : colors.outline} accessible={false} />
                        </MotionPressable>
                      </View>
                      {supportsPinLevel(exerciseId, exercisesById.get(exerciseId)) && (
                        <MachineLoadChoice name={name} pinMode={machineLoad.pinIds.includes(exerciseId)}
                          disabled={busy || machineLoad.saving} onChange={(pinMode) => machineLoad.change(exerciseId, pinMode)} />
                      )}
                      <MotionPressable accessibilityRole="button" accessibilityState={{ expanded: !!targetLifts[exerciseId] }}
                        accessibilityLabel={`Working-set targets for ${name}`} style={styles.targetsToggle}
                        onPress={() => setTargetLifts({ ...targetLifts, [exerciseId]: !targetLifts[exerciseId] })}>
                        <Text style={styles.label}>Working-set targets</Text>
                        <MaterialCommunityIcons name={targetLifts[exerciseId] ? 'chevron-up' : 'chevron-down'} size={19} color={colors.primary} accessible={false} />
                      </MotionPressable>
                      {targetLifts[exerciseId] && (
                        <View style={styles.targetList}>
                          <Text style={styles.label}>Leave fields blank to use comparable history.</Text>
                          {Array.from({ length: setCount }, (_, slot) => {
                            const target = targets?.[slot];
                            const pinMode = machineLoad.pinIds.includes(exerciseId);
                            const values = [pinMode ? String(target?.pinLevel ?? '') : weightInput(target?.weightKg, unit), target?.maxReps ? `${target.minReps}–${target.maxReps}` : String(target?.minReps ?? '')];
                            const load = exerciseLoad(exerciseId);
                            const loadLabel = pinMode ? 'Pin level' : load === 'per-hand' ? `${unit} each` : load === 'bodyweight-plus-added' ? `Added ${unit}` : `Weight (${unit})`;
                            return <View key={slot} style={styles.row}>
                              <Text style={styles.label}>Set {slot + 1}</Text>
                              {[pinMode ? 'pin' : 'load', 'reps'].map((field, index) => index === 0 && load === 'reps-only' ? null : (
                                <View key={field} style={styles.targetField}>
                                  <Text style={styles.label}>{index === 0 ? loadLabel : 'Reps or range'}</Text>
                                  <FocusInput accessibilityLabel={`${name} set ${slot + 1} target ${index === 0 ? loadLabel : 'reps'}`}
                                    focusColor={colors.primary} value={targetField(exerciseId, slot, field, values[index])}
                                    placeholder={index === 0 ? pinMode ? 'e.g. 5' : 'e.g. 60' : 'e.g. 8–12'} placeholderTextColor={colors.onSurfaceVariant}
                                    keyboardType={index === 0 ? pinMode ? 'number-pad' : 'decimal-pad' : 'default'} maxLength={12}
                                    onChangeText={(value) => setTargetFields((current) => ({ ...current, [`${exerciseId}:${slot}:${field}`]: value }))}
                                    style={styles.input} />
                                </View>
                              ))}
                            </View>;
                          })}
                        </View>
                      )}
                    </Reveal>
                  );
                })}
                <FocusInput accessibilityLabel="Find an exercise to add" focusColor={colors.primary} placeholder="Find an exercise"
                  placeholderTextColor={colors.onSurfaceVariant} value={query} onChangeText={setQuery} style={styles.input} />
                {matches.map(({ exercise: { id, name }, machines }) => {
                  const choose = supportsPinLevel(id) || machines.length > 1;
                  return (
                    <MotionPressable key={id} accessibilityRole="button" accessibilityLabel={choose ? `Choose machine for ${name}` : `Add ${name} to routine`}
                      pressCorners={[16, 12]} onPress={() => {
                        if (choose) { Keyboard.dismiss(); setMachineGroup(id); }
                        else addLift(id);
                      }} style={[styles.row, styles.option]}>
                      <Text style={styles.lift}>{name}</Text>
                      <MaterialCommunityIcons name={choose ? 'chevron-right' : 'plus'} size={21} color={colors.primary} accessible={false} />
                    </MotionPressable>
                  );
                })}
              </>
            ) : (
              <>
                {orderedRoutines.map((routine) => {
                  const areas = recommended?.routine.id === routine.id ? goalAreaNames(recommended.muscles) : undefined;
                  return (
                    <View key={routine.id} style={[styles.tile, areas && styles.recommended]}>
                      {areas && <Text accessibilityRole="header" style={styles.recommendationLabel}>Recommended</Text>}
                      <View style={styles.row}>
                        <MotionPressable accessibilityRole="button" accessibilityLabel={`Start ${routine.name}`} disabled={busy}
                          onPress={async () => { if (await onStart(routine) === false) setError('Couldn’t start the routine.'); }} style={styles.start}>
                          <Text style={styles.lift}>{routine.name}</Text>
                          <Text style={styles.label}>{areas ? `Helps with ${areas.join(' · ')}`
                            : `${routine.lifts.length} ${routine.lifts.length === 1 ? 'exercise' : 'exercises'}`}</Text>
                        </MotionPressable>
                        <MotionPressable accessibilityRole="button" accessibilityLabel={`Edit ${routine.name}`} disabled={busy}
                          onPress={() => editRoutine(routine)} style={styles.icon}>
                          <MaterialCommunityIcons name="pencil-outline" size={21} color={colors.primary} accessible={false} />
                        </MotionPressable>
                        <MotionPressable accessibilityRole="button" accessibilityLabel={`Delete ${routine.name}`} disabled={busy}
                          onPress={() => { setDeleting(routine); setError(''); }} style={[styles.icon, styles.deleteIcon]}>
                          <MaterialCommunityIcons name="trash-can-outline" size={21} color={colors.error} accessible={false} />
                        </MotionPressable>
                      </View>
                    </View>
                  );
                })}
                <MotionPressable accessibilityRole="button" style={styles.secondary}
                  disabled={busy} onPress={() => editRoutine({ id: `routine-${Date.now()}-${Math.random().toString(36).slice(2)}`, name: '', lifts: [] })}>
                  <Text style={styles.lift}>New routine</Text>
                </MotionPressable>
                <MotionPressable accessibilityRole="button" disabled={busy} onPress={() => dismiss(onEmpty)} style={styles.secondary}>
                  <Text style={styles.label}>Start empty workout</Text>
                </MotionPressable>
              </>
            )}
          </ScrollView>
          {editing && !group && (
            <MotionPressable accessibilityRole="button" disabled={busy || !editing.name.trim() || !editing.lifts.length}
              onPress={save} style={[styles.primary, (!editing.name.trim() || !editing.lifts.length) && styles.inactive]}>
              <Text style={styles.primaryText}>Save routine</Text>
            </MotionPressable>
          )}
        </SafeAreaView>
      )}
    </MotionSheet>
  );
}

const useStyles = createThemedStyles(({ colors, depth }) => StyleSheet.create({
  sheet: { flex: 1, paddingHorizontal: 16, paddingVertical: 10, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  inline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 },
  targetsToggle: { minHeight: 48, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  targetList: { gap: 8, paddingBottom: 8 },
  targetField: { flex: 1, gap: 3 },
  title: { color: colors.onSurface, fontSize: 25, fontWeight: '900', flexShrink: 1 },
  icon: { width: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 20 },
  deleteIcon: { width: 48, minHeight: 48 },
  list: { gap: 8, paddingBottom: 12 },
  tile: { borderRadius: 22, backgroundColor: colors.primaryContainer, paddingHorizontal: 12, paddingVertical: 6 },
  goalPreview: { paddingHorizontal: 4, paddingVertical: 4 },
  recommended: { paddingVertical: 12, backgroundColor: colors.surfaceHigh, borderColor: colors.primary, borderWidth: 1 },
  recommendationLabel: { color: colors.primary, fontSize: 14, fontWeight: '800' },
  option: { minHeight: 48, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.outlineVariant, paddingHorizontal: 8 },
  start: { flex: 1, minHeight: 54, justifyContent: 'center', gap: 3 },
  lift: { color: colors.onSurface, fontSize: 16, fontWeight: '800', flexShrink: 1 },
  label: { color: colors.onSurfaceVariant, fontSize: 14, fontWeight: '600' },
  input: { minHeight: 48, backgroundColor: colors.surfaceHigh, color: colors.onSurface, paddingHorizontal: 12, fontSize: 16 },
  secondary: { minHeight: 48, justifyContent: 'center', alignItems: 'center', borderRadius: 24, backgroundColor: colors.surfaceHigh },
  primary: { minHeight: 50, justifyContent: 'center', alignItems: 'center', borderRadius: 25, backgroundColor: colors.primary, boxShadow: depth.compact },
  primaryText: { color: colors.onPrimary, fontWeight: '800', fontSize: 16 },
  inactive: { opacity: 0.5 },
  error: { color: colors.error, fontWeight: '700' },
}));
