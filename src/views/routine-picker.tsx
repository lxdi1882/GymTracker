import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Keyboard, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ExercisePickerContent } from './exercise-picker';
import { exerciseLoad, exerciseName, groupExerciseMachines, matchesExerciseSearch, supportsPinLevel, type Exercise } from '../exercises';
import { heatmapRegions, type HeatmapCounts, type HeatmapRegion } from '../muscle-heatmap';
import { Disclosure, FocusInput, MotionPressable, Reveal } from '../motion';
import { MotionSheet } from '../motion-sheet';
import { estimateRoutineDuration, generateRoutineLifts, isFullBodySelection, routineModes, routineMuscleCoverage, type RoutineMode } from '../routine-generator';
import { checkRoutine, lightenRoutine, setTargetLoad, type Routine } from '../routines';
import { goalAreaNames, recommendRoutine, routineGoalMuscles, type PlanContext } from '../training-plan';
import { useWeightUnit } from '../weight-unit-context';
import { parseWeightInput, weightInput } from '../weight-units';
import { coral, ink, mango, mint, paper, Stamp } from './rhythm';
import { createThemedStyles, useTheme } from '../theme';
import type { Comparison } from '../training-profile';
import { loadWorkingSetCounts } from '../workout-storage';

import { isPinLevel } from '../workout';
import { ExerciseDetails, ExerciseInfoButton } from './exercise-details';
import { MachineLoadChoice, type MachineLoadPreferences } from './machine-load-choice';
import { MachineOptions, type MachinePicker } from './machine-options';
import { CheckInEmblem } from './check-in-motion';
import { RoutineMuscleMap, type RoutineBodySide } from './routine-muscle-map';

function durationLabel({ minMinutes, maxMinutes }: ReturnType<typeof estimateRoutineDuration>) {
  return `~${minMinutes}–${maxMinutes} min`;
}

export function RoutinePicker({ scheduledRoutine, onPlanWeek, machinePicker, machineLoad, routines, catalog, goals, profileSex, busy, onGenerated, onStart, onSave, onDelete, onEmpty, onClose }: {
  scheduledRoutine?: Routine;
  onPlanWeek: () => void;
  machinePicker: MachinePicker;
  machineLoad: MachineLoadPreferences;
  routines: Routine[];
  catalog: Exercise[];
  goals?: PlanContext;
  profileSex?: Comparison['sex'];
  busy: boolean;
  onGenerated: () => void;
  onStart: (routine: Routine, lightDay?: boolean) => Promise<boolean>;
  onSave: (routine: Routine) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
  onEmpty: () => void;
  onClose: () => void;
}) {
  const { colors, pop } = useTheme();
  const styles = useStyles();
  const unit = useWeightUnit();
  const [lightPreview, setLightPreview] = useState<Routine>();
  const [editing, setEditing] = useState<Routine>();
  const [choosingMuscles, setChoosingMuscles] = useState(false);
  const [selectedMuscles, setSelectedMuscles] = useState<ReadonlySet<HeatmapRegion>>(new Set());
  const [bodySide, setBodySide] = useState<RoutineBodySide>('Front');
  const [mode, setMode] = useState<RoutineMode>('standard');
  const [history, setHistory] = useState<HeatmapCounts>();
  const [draftFromMuscles, setDraftFromMuscles] = useState(false);
  const [generatedMode, setGeneratedMode] = useState<RoutineMode>();
  const [showCoverage, setShowCoverage] = useState(false);
  const [deleting, setDeleting] = useState<Routine>();
  const [targetFields, setTargetFields] = useState<Record<string, string>>({});
  const [targetLifts, setTargetLifts] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState('');
  const [details, setDetails] = useState<Exercise>();
  const [machineGroup, setMachineGroup] = useState<string>();
  const [swapFrom, setSwapFrom] = useState<string>();
  const [error, setError] = useState('');
  const exercisesById = useMemo(() => new Map(catalog.map((exercise) => [exercise.id, exercise])), [catalog]);
  useEffect(() => {
    if (!choosingMuscles || history !== undefined) return;
    let active = true;
    void loadWorkingSetCounts().catch((): HeatmapCounts => []).then((counts) => {
      if (active) setHistory(counts);
    });
    return () => { active = false; };
  }, [choosingMuscles, history]);
  const modePreviews = useMemo(() => {
    if (!choosingMuscles || !selectedMuscles.size || !history) return [];
    return routineModes.map((option) => {
      const lifts = generateRoutineLifts([...selectedMuscles], catalog, history, machinePicker.lastUsed, option.value);
      return { ...option, lifts, estimate: lifts.length ? estimateRoutineDuration(lifts, option.value) : undefined };
    });
  }, [catalog, choosingMuscles, history, machinePicker.lastUsed, selectedMuscles]);
  const preview = modePreviews.find(({ value }) => value === mode);
  const fullBody = isFullBodySelection(selectedMuscles);
  const canGenerate = !busy && !!preview?.lifts.length;
  const draftEstimate = editing?.lifts.length && generatedMode ? estimateRoutineDuration(editing.lifts, generatedMode) : undefined;
  const draftCoverage = editing && generatedMode ? routineMuscleCoverage(selectedMuscles, editing.lifts, exercisesById) : undefined;
  const recommended = useMemo(() => goals && recommendRoutine(routines, exercisesById, goals), [goals, routines, exercisesById]);
  const first = scheduledRoutine ?? recommended?.routine;
  const orderedRoutines = first ? [first, ...routines.filter(({ id }) => id !== first.id)] : routines;
  const coveredAreas = editing ? goalAreaNames(routineGoalMuscles(editing, exercisesById)
    .filter((muscle) => goals?.goals[muscle] !== 0)) : [];
  const groups = useMemo(() => groupExerciseMachines(catalog), [catalog]);
  const used = new Set(editing?.lifts.map(({ exerciseId }) => exerciseId));
  const group = groups.find(({ exercise }) => exercise.id === machineGroup);
  const swapping = swapFrom ? exercisesById.get(swapFrom) : undefined;
  const fullScreen = choosingMuscles || !!editing;
  const canSave = !!editing?.name.trim() && editing.lifts.length > 0 && !busy;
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

  function editRoutine(routine: Routine, fromMuscles = false) {
    setChoosingMuscles(false);
    setEditing(routine);
    setDraftFromMuscles(fromMuscles);
    setGeneratedMode(undefined);
    setShowCoverage(false);
    setMachineGroup(undefined);
    setSwapFrom(undefined);
    setTargetFields({});
    setTargetLifts({});
    setQuery('');
    setError('');
  }

  function swapLift(exerciseId: string) {
    if (!editing || !swapFrom || used.has(exerciseId)) return;
    setEditing({
      ...editing,
      lifts: editing.lifts.map((lift) => lift.exerciseId !== swapFrom ? lift : {
        exerciseId,
        setCount: lift.setCount,
        targets: lift.targets?.map((target) => target?.minReps === undefined
          ? null : { minReps: target.minReps, maxReps: target.maxReps }),
      }),
    });
    setTargetFields((current) => {
      const fields: Record<string, string> = {};
      for (const [key, value] of Object.entries(current)) {
        if (key.startsWith(`${swapFrom}:`)) {
          if (key.endsWith(':reps')) fields[exerciseId + key.slice(swapFrom.length)] = value;
        } else if (!key.startsWith(`${exerciseId}:`)) {
          fields[key] = value;
        }
      }
      return fields;
    });
    setTargetLifts((current) => ({ ...current, [swapFrom]: false, [exerciseId]: !!current[swapFrom] }));
    machinePicker.remember(exerciseId);
    setSwapFrom(undefined);
  }

  function createDraft(name = '', lifts: Routine['lifts'] = []) {
    editRoutine({ id: `routine-${Date.now()}-${Math.random().toString(36).slice(2)}`, name, lifts }, true);
  }

  function toggleMuscle(region: HeatmapRegion) {
    setError('');
    setSelectedMuscles((current) => {
      const next = new Set(current);
      if (!next.delete(region)) next.add(region);
      return next;
    });
  }

  function generate() {
    if (!canGenerate || !preview) return;
    const name = fullBody ? 'Full body workout' : `${[...selectedMuscles].map((region) => heatmapRegions[region]).join(' + ')} workout`;
    createDraft(name.length <= 60 ? name : 'Muscle-focused workout', preview.lifts);
    setGeneratedMode(mode);
    onGenerated();
  }

  function goBack() {
    Keyboard.dismiss();
    if (choosingMuscles) setChoosingMuscles(false);
    else if (swapping) setSwapFrom(undefined);
    else if (group) setMachineGroup(undefined);
    else if (deleting) setDeleting(undefined);
    else if (editing) {
      setEditing(undefined);
      setChoosingMuscles(draftFromMuscles);
      setDraftFromMuscles(false);
    }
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

  if (lightPreview) {
    const countSets = (routine: Routine) => routine.lifts.reduce((total, lift) => total + lift.setCount, 0);
    return (
      <MotionSheet key="light-day" compact busy={busy} onClose={() => { setLightPreview(undefined); setError(''); }}>
        {(dismiss) => (
          <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.lightSheet}>
            <View style={styles.row}>
              <Text accessibilityRole="header" style={styles.title}>Go lighter today</Text>
              <MotionPressable accessibilityRole="button" accessibilityLabel="Back to routines" disabled={busy}
                onPress={() => dismiss()} pressCorners={[20, 14]} style={styles.icon}>
                <MaterialCommunityIcons name="arrow-left" color={colors.primary} size={23} accessible={false} />
              </MotionPressable>
            </View>
            <ScrollView style={styles.lightScroll}>
              <Reveal change={lightPreview.id} springFade style={styles.lightPreview}>
                <CheckInEmblem icon="feather" idle={!busy} />
                <Text style={styles.lift}>{lightPreview.name}</Text>
                <Text style={styles.lightCount}>{countSets(lightPreview)} → {countSets(lightenRoutine(lightPreview))}</Text>
                <Text style={styles.label}>Working sets · same weights and rep targets</Text>
              </Reveal>
            </ScrollView>
            {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
            <MotionPressable accessibilityRole="button" disabled={busy} pressCorners={[24, 16]}
              onPress={async () => {
                setError('');
                if (await onStart(lightPreview, true) === false) setError('Couldn’t start your Light Day. Try again.');
              }} style={styles.lightConfirm}>
              <Text style={styles.lightConfirmText}>{busy ? 'Starting…' : 'Start Light Day'}</Text>
            </MotionPressable>
          </SafeAreaView>
        )}
      </MotionSheet>
    );
  }

  return (
    <MotionSheet expanded maxHeight={pop && !fullScreen ? 272 + routines.length * 148 : undefined} fullScreen={fullScreen} busy={busy} onClose={onClose}
      onBack={fullScreen ? goBack : undefined}>
      {(dismiss) => swapping ? (
        <ExercisePickerContent fullScreen key={swapping.id} catalog={catalog} excluded={used} swapping={swapping}
          machinePicker={machinePicker} onSelect={swapLift} onClose={goBack} />
      ) : (
        <SafeAreaView edges={fullScreen ? ['top', 'bottom', 'left', 'right'] : ['bottom', 'left', 'right']}
          style={[styles.sheet, fullScreen && styles.fullPage]}>
          <View style={[styles.row, fullScreen && styles.pageHeading]}>
            <Text accessibilityRole="header" style={styles.title}>
              {choosingMuscles ? 'Choose muscles' : deleting ? 'Delete routine?' : group?.exercise.name ?? (editing ? 'Edit routine' : 'Start workout')}
            </Text>
            <MotionPressable accessibilityRole="button" accessibilityLabel={group ? 'Back to editing routine'
              : editing && draftFromMuscles ? 'Back to muscle selection'
              : editing || deleting || choosingMuscles ? 'Back to routines' : 'Close routines'}
              style={styles.icon} disabled={busy} pressCorners={[20, 14]} onPress={() => {
                if (choosingMuscles || group || deleting || editing) goBack();
                else dismiss();
              }}>
              <MaterialCommunityIcons name={editing || deleting || choosingMuscles ? 'arrow-left' : 'close'} color={colors.primary} size={23} accessible={false} />
            </MotionPressable>
          </View>
          {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          <FlatList key={choosingMuscles ? 'muscle-map' : deleting ? 'confirm-delete' : 'routine-picker'}
            keyboardShouldPersistTaps="handled" contentContainerStyle={styles.list} showsVerticalScrollIndicator={!fullScreen}
            data={editing && !group ? matches : []} keyExtractor={({ exercise }) => exercise.id}
            renderItem={({ item: { exercise, machines } }) => {
              const { id, name } = exercise;
              const choose = supportsPinLevel(id) || machines.length > 1;
              return (
                <View style={[styles.row, styles.option]}>
                  <ExerciseInfoButton exercise={exercise} onOpen={setDetails} />
                  <MotionPressable accessibilityRole="button" accessibilityLabel={choose ? `Choose machine for ${name}` : `Add ${name} to routine`}
                    pressCorners={[16, 12]} onPress={() => {
                      if (choose) { Keyboard.dismiss(); setMachineGroup(id); }
                      else addLift(id);
                    }} style={[styles.row, styles.addOption]}>
                    <Text style={styles.lift}>{name}</Text>
                    <MaterialCommunityIcons name={choose ? 'chevron-right' : 'plus'} size={21} color={colors.primary} accessible={false} />
                  </MotionPressable>
                </View>
              );
            }}
            ListHeaderComponent={<Reveal change={editing?.id ?? 'routine picker'} distance={editing ? 12 : 0}
              springFade={!!editing} style={styles.listHeader}>
            {choosingMuscles ? (
              <RoutineMuscleMap model={profileSex === 'female' ? 'Female' : 'Male'} selected={selectedMuscles}
                side={bodySide} onSideChange={setBodySide} onToggle={toggleMuscle} />
            ) : deleting ? (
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
                {draftEstimate && (
                  <Text accessibilityLiveRegion="polite" style={styles.label}>
                    {draftEstimate.workingSets} working sets · {durationLabel(draftEstimate)}
                  </Text>
                )}
                {draftCoverage && (
                  <View>
                    <MotionPressable accessibilityRole="button" accessibilityLabel="Muscle coverage" accessibilityState={{ expanded: showCoverage }}
                      onPress={() => setShowCoverage((open) => !open)} style={[styles.row, styles.targetsToggle]}>
                      <Text style={styles.lift}>Muscle coverage</Text>
                      <MaterialCommunityIcons name={showCoverage ? 'chevron-up' : 'chevron-down'} color={colors.primary} size={22} accessible={false} />
                    </MotionPressable>
                    <Disclosure open={showCoverage} spring>
                      <View style={styles.coverageList}>
                        {([
                          ['Direct', draftCoverage.direct], ['Indirect', draftCoverage.indirect], ['Uncovered', draftCoverage.uncovered],
                        ] as const).map(([label, regions]) => regions.length > 0 && (
                          <Text key={label} style={styles.label}>{label} · {regions.map((region) => heatmapRegions[region]).join(', ')}</Text>
                        ))}
                      </View>
                    </Disclosure>
                  </View>
                )}
                {editing.lifts.length > 0 && (
                  <Text accessibilityLiveRegion="polite" style={[styles.label, styles.goalPreview]}>
                    {coveredAreas.length ? `${goals ? 'Counts toward' : 'Muscle groups'} · ${coveredAreas.join(' · ')}`
                      : goals ? 'No active goals covered' : 'No muscles mapped'}
                  </Text>
                )}
                {editing.lifts.map(({ exerciseId, setCount, targets }, index) => {
                  const exercise = exercisesById.get(exerciseId);
                  const name = exercise?.name ?? exerciseId;
                  return (
                    <Reveal key={exerciseId} change={exerciseId} style={styles.tile}>
                      <View style={styles.row}>
                        {exercise && <ExerciseInfoButton exercise={exercise} onOpen={setDetails} style={styles.liftThumbnail} />}
                        <Text style={[styles.lift, styles.liftTitle]}>{name}</Text>
                        <View style={styles.liftActions}>
                          <MotionPressable accessibilityRole="button" accessibilityLabel={`Swap ${name}`} style={styles.icon}
                            pressCorners={[20, 14]} disabled={busy || !exercise}
                            onPress={() => { Keyboard.dismiss(); setError(''); setSwapFrom(exerciseId); }}>
                            <MaterialCommunityIcons name="swap-horizontal" size={22} color={colors.primary} accessible={false} />
                          </MotionPressable>
                          <MotionPressable accessibilityRole="button" accessibilityLabel={`Remove ${name}`} style={styles.icon}
                            onPress={() => setEditing({ ...editing, lifts: editing.lifts.filter((lift) => lift.exerciseId !== exerciseId) })}>
                            <MaterialCommunityIcons name="close" size={20} color={colors.primary} accessible={false} />
                          </MotionPressable>
                        </View>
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
                      <MotionPressable accessibilityRole="button" accessibilityState={{ expanded: !!targetLifts[exerciseId] }} pressCorners={[12, 8]}
                        accessibilityLabel={`Working-set targets for ${name}`} style={styles.targetsToggle}
                        onPress={() => setTargetLifts({ ...targetLifts, [exerciseId]: !targetLifts[exerciseId] })}>
                        <Text style={styles.label}>Working-set targets</Text>
                        <MaterialCommunityIcons name={targetLifts[exerciseId] ? 'chevron-up' : 'chevron-down'} size={19} color={colors.primary} accessible={false} />
                      </MotionPressable>
                      <Disclosure open={!!targetLifts[exerciseId]} spring>
                        {targetLifts[exerciseId] && (
                          <View style={styles.targetList}>
                            <Text style={styles.label}>Leave fields blank to use comparable sets when you start the workout.</Text>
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
                                      placeholder={index === 0 ? pinMode ? 'e.g. 5' : 'e.g. 60' : 'Auto'} placeholderTextColor={colors.onSurfaceVariant}
                                      keyboardType={index === 0 ? pinMode ? 'number-pad' : 'decimal-pad' : 'default'} maxLength={12}
                                      onChangeText={(value) => setTargetFields((current) => ({ ...current, [`${exerciseId}:${slot}:${field}`]: value }))}
                                      style={styles.input} />
                                  </View>
                                ))}
                              </View>;
                            })}
                          </View>
                        )}
                      </Disclosure>
                    </Reveal>
                  );
                })}
                <FocusInput accessibilityLabel="Find an exercise to add" focusColor={colors.primary} placeholder="Find an exercise"
                  placeholderTextColor={colors.onSurfaceVariant} value={query} onChangeText={setQuery} style={styles.input} />
              </>
            ) : (
              <>
                {orderedRoutines.map((routine) => {
                  const scheduled = scheduledRoutine?.id === routine.id;
                  const areas = !scheduledRoutine && recommended?.routine.id === routine.id ? goalAreaNames(recommended.muscles) : undefined;
                  return (
                    <View key={routine.id} style={[styles.tile, (areas || scheduled) && styles.recommended]}>
                      {scheduled && <Text accessibilityRole="header" style={styles.recommendationLabel}>Planned for today</Text>}
                      {areas && <Text accessibilityRole="header" style={styles.recommendationLabel}>Recommended</Text>}
                      <View style={styles.row}>
                        <MotionPressable accessibilityRole="button" accessibilityLabel={`Start ${routine.name}`} disabled={busy}
                          onPress={async () => { if (await onStart(routine) === false) setError('Couldn’t start the routine.'); }} style={styles.start}>
                          <View style={[styles.row, { justifyContent: 'flex-start' }]}>
                            {pop && <Stamp icon="play" size={33} color={mango} />}
                            <Text style={styles.lift}>{routine.name}</Text>
                          </View>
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
                      {routine.lifts.some(({ setCount }) => setCount > 1) && (
                        <MotionPressable accessibilityRole="button" accessibilityLabel={`Go lighter today for ${routine.name}`}
                          disabled={busy} pressCorners={[24, 16]} onPress={() => { setLightPreview(routine); setError(''); }} style={styles.lightAction}>
                          <MaterialCommunityIcons name="feather" size={19} color={colors.onPrimaryContainer} accessible={false} />
                          <Text style={styles.label}>Go lighter today</Text>
                        </MotionPressable>
                      )}
                    </View>
                  );
                })}
                {routines.length > 0 && <MotionPressable accessibilityRole="button" disabled={busy}
                  onPress={onPlanWeek} style={styles.secondary}>
                  <MaterialCommunityIcons name="calendar-sync" color={colors.primary} size={22} />
                  <Text style={styles.lift}>Weekly routine</Text>
                </MotionPressable>}
                <View style={styles.launchOptions}>
                  <MotionPressable accessibilityRole="button" style={[styles.secondary, pop && styles.create]}
                    disabled={busy} onPress={() => {
                      setSelectedMuscles(new Set());
                      setBodySide('Front');
                      setMode('standard');
                      setHistory(undefined);
                      setChoosingMuscles(true);
                      setError('');
                    }}>
                    {pop && <Stamp icon="playlist-plus" color={paper} size={44} turn={-8} />}
                    <Text style={[styles.lift, pop && styles.launchTitle]}>New routine</Text>
                  </MotionPressable>
                  <MotionPressable accessibilityRole="button" disabled={busy} onPress={() => dismiss(onEmpty)}
                    style={[styles.secondary, pop && styles.empty]}>
                    {pop && <Stamp icon="dumbbell" color={paper} size={44} turn={-24} />}
                    <Text style={pop ? styles.launchTitle : styles.label}>Start empty workout</Text>
                  </MotionPressable>
                </View>
              </>
            )}
            </Reveal>} />
          {choosingMuscles && (
            <View style={styles.mapFooter}>
              {selectedMuscles.size > 0 && (
                <>
                  <View accessibilityRole="radiogroup" accessibilityLabel="Routine mode" style={styles.modeOptions}>
                    {routineModes.map((option) => {
                      const estimate = modePreviews.find(({ value }) => value === option.value)?.estimate;
                      const selected = mode === option.value;
                      return (
                        <MotionPressable key={option.value} accessibilityRole="radio" accessibilityState={{ checked: selected }}
                          accessibilityLabel={estimate ? `${option.label}, ${durationLabel(estimate)}` : option.label}
                          pressCorners={[16, 12]} onPress={() => setMode(option.value)}
                          style={[styles.modeOption, selected && styles.modeSelected]}>
                          <Text style={[styles.modeLabel, selected && styles.modeTextSelected]}>{option.label}</Text>
                          {estimate && <Text style={[styles.modeTime, selected && styles.modeTextSelected]}>{durationLabel(estimate)}</Text>}
                        </MotionPressable>
                      );
                    })}
                  </View>
                  <Text accessibilityLiveRegion="polite" style={styles.modeSummary}>
                    {preview?.estimate ? `${fullBody ? 'Full body · ' : ''}${preview.lifts.length} ${preview.lifts.length === 1 ? 'exercise' : 'exercises'} · ${preview.estimate.workingSets} working sets`
                      : history ? 'No matching exercises' : 'Estimating workout…'}
                  </Text>
                </>
              )}
              <View style={styles.mapActions}>
                <MotionPressable accessibilityRole="button" disabled={busy} pressCorners={[24, 16]}
                  onPress={() => createDraft()} style={[styles.secondary, styles.manual]}>
                  <Text style={styles.manualText}>Build manually</Text>
                </MotionPressable>
                <MotionPressable accessibilityRole="button" accessibilityState={{ disabled: !canGenerate }}
                  disabled={!canGenerate} pressCorners={[25, 16]} onPress={generate}
                  style={[styles.primary, styles.generate, !canGenerate && styles.inactive]}>
                  <Text style={styles.primaryText}>Generate routine</Text>
                </MotionPressable>
              </View>
            </View>
          )}
          {editing && !group && (
            <MotionPressable accessibilityRole="button" accessibilityState={{ disabled: !canSave }} disabled={!canSave}
              pressCorners={[27, 17]} onPress={save} style={[styles.primary, styles.saveRoutine, !canSave && styles.inactive]}>
              <Text style={styles.primaryText}>Save routine</Text>
            </MotionPressable>
          )}
          {details && <ExerciseDetails catalog={catalog} exercise={details} onClose={() => setDetails(undefined)} />}
        </SafeAreaView>
      )}
    </MotionSheet>
  );
}

const useStyles = createThemedStyles(({ display, colors, depth, pop }) => StyleSheet.create({
  sheet: { flex: 1, paddingHorizontal: 16, paddingVertical: 10, gap: 10 },
  fullPage: { width: '100%', maxWidth: 680, alignSelf: 'center' },
  pageHeading: { flexDirection: 'row-reverse', justifyContent: 'flex-end' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  liftThumbnail: { marginStart: 0 },
  liftTitle: { flex: 1 },
  liftActions: { flexDirection: 'row', gap: 4 },
  inline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 },
  targetsToggle: { minHeight: 48, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  targetList: { gap: 8, paddingBottom: 8 },
  targetField: { flex: 1, gap: 3 },
  title: { color: colors.onSurface, fontSize: pop ? 29 : 25, fontWeight: '900', flexShrink: 1, ...display },
  icon: { width: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 20 },
  deleteIcon: { width: 48, minHeight: 48 },
  list: { gap: 8, paddingBottom: 12 },
  launchOptions: { flexDirection: pop ? 'row' : 'column', gap: 9 },
  launchTitle: { ...display, color: ink, fontSize: 19, letterSpacing: -0.45, flexShrink: 1 },
  create: { alignItems: 'flex-start', justifyContent: 'space-between', flex: 1, minHeight: 138, padding: 15, gap: 12, backgroundColor: coral },
  empty: { alignItems: 'flex-start', justifyContent: 'space-between', flex: 1, minHeight: 138, padding: 15, gap: 12, backgroundColor: mint },
  listHeader: { gap: 8 },
  lightSheet: { paddingHorizontal: 16, paddingVertical: 10, gap: 10 },
  lightScroll: { flexGrow: 0, flexShrink: 1 },
  lightPreview: { borderRadius: 28, backgroundColor: colors.secondaryContainer, alignItems: 'center', padding: 18, gap: 8 },
  lightCount: { color: colors.onSecondaryContainer, fontSize: 36, fontWeight: '900', fontVariant: ['tabular-nums'], ...display },
  lightAction: { minHeight: 48, alignSelf: 'flex-start', alignItems: 'center', flexDirection: 'row', gap: 7, paddingHorizontal: 12 },
  lightConfirm: { minHeight: 48, justifyContent: 'center', alignItems: 'center', borderRadius: 24, backgroundColor: colors.primary },
  lightConfirmText: { color: colors.onPrimary, fontWeight: '800', fontSize: 15 },
  tile: { borderRadius: 22, backgroundColor: colors.primaryContainer, paddingHorizontal: 12, paddingVertical: 6 },
  goalPreview: { paddingHorizontal: 4, paddingVertical: 4 },
  recommended: { paddingVertical: 12, backgroundColor: colors.surfaceHigh, borderColor: colors.primary, borderWidth: 1 },
  recommendationLabel: { color: colors.primary, fontSize: 14, fontWeight: '800' },
  option: { minHeight: 56, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.outlineVariant, paddingEnd: 8 },
  addOption: { flex: 1, minHeight: 56, alignSelf: 'stretch', paddingStart: 4 },
  start: { flex: 1, minHeight: 54, justifyContent: 'center', gap: 3 },
  lift: { color: colors.onSurface, fontSize: 16, fontWeight: '800', flexShrink: 1, ...display },
  label: { color: colors.onSurfaceVariant, fontSize: 14, fontWeight: '600' },
  input: { minHeight: 48, backgroundColor: colors.surfaceHigh, color: colors.onSurface, paddingHorizontal: 12, fontSize: 16 },
  secondary: { minHeight: 48, justifyContent: 'center', alignItems: 'center', borderRadius: 24, backgroundColor: colors.surfaceHigh },
  primary: { minHeight: 50, justifyContent: 'center', alignItems: 'center', borderRadius: 25, backgroundColor: colors.primary, boxShadow: depth.compact },
  saveRoutine: { minHeight: 54, paddingHorizontal: 16, paddingVertical: 10 },
  mapFooter: { gap: 7 },
  modeOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  modeOption: { flex: 1, minWidth: 88, minHeight: 50, padding: 5, gap: 2, borderRadius: 16,
    borderWidth: 1, borderColor: colors.outlineVariant, backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center' },
  modeSelected: { borderColor: colors.primary, backgroundColor: colors.primaryContainer },
  modeLabel: { color: colors.onSurface, fontSize: 13, fontWeight: '800', textAlign: 'center' },
  modeTime: { color: colors.onSurfaceVariant, fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'], textAlign: 'center' },
  modeTextSelected: { color: colors.onPrimaryContainer },
  modeSummary: { color: colors.onSurfaceVariant, fontSize: 13, fontWeight: '600', textAlign: 'center' },
  coverageList: { gap: 5, paddingBottom: 8 },
  mapActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', gap: 8 },
  manual: { flexGrow: 1, paddingHorizontal: 14, paddingVertical: 10 },
  manualText: { color: colors.onSurface, fontWeight: '800', fontSize: 14, textAlign: 'center' },
  generate: { flexGrow: 1, minHeight: 54, paddingHorizontal: 16, paddingVertical: 10 },
  primaryText: { color: colors.onPrimary, fontWeight: '800', fontSize: 16, flexShrink: 1, textAlign: 'center' },
  inactive: { opacity: 0.5 },
  error: { color: colors.error, fontWeight: '700' },
}));
