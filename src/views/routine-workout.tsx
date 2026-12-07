import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { exerciseLoad, exerciseName, supportsPinLevel, type Exercise } from '../exercises';
import { MotionPressable, Reveal } from '../motion';
import { setComparison } from '../progression';
import { completedRoutineSlots, sessionSetTarget, setTargetLoad, type RoutineSession, type SetTarget } from '../routines';
import { useWeightUnit } from '../weight-unit-context';
import { formatWeight, parseWeightInput, weightInput, type WeightUnit } from '../weight-units';
import { createThemedStyles, useTheme } from '../theme';
import { formatSetLoad, isPinLevel, lastTimedSet, parseSetInput, type WorkoutExercise, type WorkoutSet } from '../workout';

import { MachineLoadChoice, type MachineLoadPreferences } from './machine-load-choice';
import { ExerciseDetails, ExerciseInfoButton } from './exercise-details';

type LogSet = (exerciseId: string, slot: number, set: WorkoutSet) => Promise<boolean>;
type Field = 'weight' | 'reps' | 'bodyweight';
type Slot = { exerciseId: string; slot: number; pinMode: boolean; previous?: WorkoutSet; prescription?: SetTarget };
type SetInput = Record<Field, string> & {
  weighted: boolean;
  warmup: boolean;
  unit: WeightUnit;
  weightKg?: number;
  bodyweightKg?: number;
};

function inputKey({ exerciseId, slot }: Slot) {
  return `${exerciseId}:${slot}`;
}

function startingInput({ exerciseId, previous, prescription, pinMode }: Slot, unit: WeightUnit, bodyweightKg?: number): SetInput {
  const load = exerciseLoad(exerciseId);
  const bodyweightLift = load === 'bodyweight-plus-added';
  const pinLevel = prescription?.pinLevel ?? previous?.pinLevel;
  const weightKg = pinMode ? undefined : prescription?.weightKg ?? previous?.weightKg ?? (bodyweightLift ? 0 : undefined);
  const prescribed = setTargetLoad(prescription, pinMode);
  const reps = prescription?.minReps ?? (prescribed === undefined || setTargetLoad(previous, pinMode) === prescribed ? previous?.reps : undefined);
  return {
    weight: pinMode ? String(pinLevel ?? '') : weightInput(weightKg, unit),
    reps: String(reps ?? ''),
    bodyweight: weightInput(bodyweightKg, unit),
    unit,
    weightKg,
    bodyweightKg,
    weighted: load !== 'reps-only' && (!bodyweightLift || !!weightKg),
    warmup: false,
  };
}

function convertSetInput(input: SetInput, unit: WeightUnit, pinMode: boolean): SetInput {
  if (input.unit === unit) return input;
  const weightKg = parseWeightInput(input.weight, input.unit, input.weightKg);
  const bodyweightKg = parseWeightInput(input.bodyweight, input.unit, input.bodyweightKg);
  return {
    ...input, unit, weightKg, bodyweightKg,
    weight: !pinMode && Number.isFinite(weightKg) ? weightInput(weightKg, unit) : input.weight,
    bodyweight: Number.isFinite(bodyweightKg) ? weightInput(bodyweightKg, unit) : input.bodyweight,
  };
}

export function useRoutineSetInput(sessionStart: number | undefined, draft: WorkoutExercise[], profileWeight?: number) {
  const unit = useWeightUnit();
  const [values, setValues] = useState<Record<string, SetInput>>({});
  const [focus, setFocus] = useState<{ slot: Slot; field: Field; replace: boolean }>();
  const bodyweight = draft.flatMap(({ sets }) => sets).findLast((set) => set.bodyweightKg !== undefined)?.bodyweightKg ?? profileWeight;

  useEffect(() => {
    setValues({});
    setFocus(undefined);
  }, [sessionStart]);

  function readInput(slot: Slot, input?: SetInput) {
    return input ? convertSetInput(input, unit, slot.pinMode) : startingInput(slot, unit, bodyweight);
  }

  function read(slot: Slot) {
    return readInput(slot, values[inputKey(slot)]);
  }

  function edit(slot: Slot, patch: Partial<SetInput>) {
    const key = inputKey(slot);
    setValues((current) => ({ ...current, [key]: { ...readInput(slot, current[key]), ...patch } }));
  }

  function open(slot: Slot, field: Field) {
    setFocus({ slot, field, replace: true });
  }

  const close = useCallback(() => setFocus(undefined), []);

  function saved(slot: Slot) {
    const key = inputKey(slot);
    setFocus((current) => current && inputKey(current.slot) === key ? undefined : current);
    setValues((current) => {
      if (!Object.hasOwn(current, key)) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function keypress(key: string) {
    if (!focus) return;
    const { slot, field, replace } = focus;
    const current = read(slot)[field];
    const wholeNumber = field === 'reps' || (field === 'weight' && slot.pinMode);
    if (key === '.' && (wholeNumber || (!replace && current.includes('.')))) return;
    let next = replace ? key : current + key;
    if (key === 'delete') next = current.slice(0, -1);
    if (key === '+' || key === '−') {
      const change = (field === 'weight' && !slot.pinMode ? (unit === 'lb' ? 5 : 2.5) : 1) * (key === '+' ? 1 : -1);
      next = String(Number(Math.max(wholeNumber ? 1 : 0, (Number(current) || 0) + change).toFixed(4)));
    }
    if (next === '.') next = '0.';
    if (next.length > 7) return;
    edit(slot, { [field]: next });
    setFocus({ ...focus, replace: false });
  }

  function clearLift(exerciseId: string) {
    setValues((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !key.startsWith(`${exerciseId}:`))));
  }

  return { focus, read, edit, open, close, saved, clearLift, keypress };
}

type Editor = ReturnType<typeof useRoutineSetInput>;

export function RoutineWorkout({ active, draft, catalog, busy, editor, machineLoad, onLog, onRemove, onAddSet, onAddExercise, onSwap, onDiscard, onJump, onReveal }: {
  active: RoutineSession;
  draft: WorkoutExercise[];
  catalog: Exercise[];
  busy: boolean;
  editor: Editor;
  machineLoad: MachineLoadPreferences;
  onLog: LogSet;
  onRemove: (exerciseId: string, index: number) => void;
  onAddSet: (exerciseId: string) => void;
  onAddExercise: () => void;
  onSwap: (exerciseId: string) => void;
  onDiscard: () => void;
  onJump: (offset: number) => void;
  onReveal: (offset: number) => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const unit = useWeightUnit();
  const [invalid, setInvalid] = useState<{ key: string; message: string }>();
  const [details, setDetails] = useState<Exercise>();
  const rowOffsets = useRef<Record<string, number>>({});
  const positions = useRef<Record<string, number>>({});
  const contentOffset = useRef(0);
  const completed = draft.reduce((count, lift) => count + lift.sets.length, 0);
  const latest = lastTimedSet(draft);
  const planned = active.plan?.length;
  const workingCount = draft.reduce((sum, { sets }) => sum + sets.filter(({ isWarmup }) => !isWarmup).length, 0);
  const plannedDone = active.plan?.filter(({ exerciseId, slot }) => draft.some((lift) =>
    lift.exerciseId === exerciseId && lift.sets.some((set) => !set.isWarmup && set.routineSlot === slot))).length;
  const next = active.routine.lifts.find(({ exerciseId, setCount }) =>
    completedRoutineSlots(active, exerciseId, draft).size < setCount);

  function openField(slot: Slot, field: Field) {
    const key = inputKey(slot);
    if (!editor.focus || inputKey(editor.focus.slot) !== key) {
      const lift = positions.current[slot.exerciseId] ?? 0;
      onReveal(contentOffset.current + lift + (rowOffsets.current[key] ?? 0));
    }
    if (invalid?.key === key) setInvalid(undefined);
    editor.open(slot, field);
  }

  async function complete(slot: Slot, input: SetInput) {
    const key = inputKey(slot);
    let set: WorkoutSet;
    try {
      set = parseSetInput(input.weighted ? input.weight : '0', input.reps, input.warmup,
        exerciseLoad(slot.exerciseId) === 'bodyweight-plus-added' ? input.bodyweight : '', unit,
        { weightKg: input.weighted ? input.weightKg : 0, bodyweightKg: input.bodyweightKg }, slot.pinMode);
    } catch (failure) {
      const field = input.weighted && (slot.pinMode ? !isPinLevel(Number(input.weight)) : !/^\d+(?:[.,]\d+)?$/.test(input.weight)) ? 'weight' : !/^\d+$/.test(input.reps) || Number(input.reps) < 1 ? 'reps' : exerciseLoad(slot.exerciseId) === 'bodyweight-plus-added' ? 'bodyweight' : 'reps';
      openField(slot, field);
      if (input.reps || (input.weight && input.weight !== '0')) {
        setInvalid({ key, message: failure instanceof Error ? failure.message : 'Check the set values.' });
      }
      return;
    }
    if (await onLog(slot.exerciseId, slot.slot, set)) {
      setInvalid(undefined);
      editor.saved(slot);
    }
  }

  return (
    <View style={styles.list} onLayout={({ nativeEvent }) => { contentOffset.current = nativeEvent.layout.y; }}>
      <View style={styles.header}>
        <View style={styles.grow}>
          {!active.unplanned && <Text accessibilityRole="header" style={styles.title}>{active.routine.name}</Text>}
          <Text style={styles.meta}>{planned ? `${plannedDone}/${planned} planned sets completed` : `${workingCount} working sets logged`}</Text>
        </View>
        {next && completed > 0 && (
          <MotionPressable accessibilityRole="button" accessibilityLabel="Jump to next unfinished exercise" style={styles.action}
            onPress={() => onJump(contentOffset.current + (positions.current[next.exerciseId] ?? 0))}>
            <Text style={styles.accent}>Next unfinished</Text>
          </MotionPressable>
        )}
      </View>
      {active.routine.lifts.map(({ exerciseId, setCount }) => {
        const exercise = catalog.find(({ id }) => id === exerciseId);
        const name = exercise?.name ?? exerciseId;
        const logged = completedRoutineSlots(active, exerciseId, draft);
        let inheritedCount = 0;
        return (
          <View key={exerciseId} onLayout={({ nativeEvent }) => { positions.current[exerciseId] = nativeEvent.layout.y; }} style={styles.lift}>
            <View style={styles.header}>
              {exercise && <ExerciseInfoButton exercise={exercise} onOpen={setDetails} />}
              <Text accessibilityRole="header" style={styles.liftTitle}>{name}</Text>
              {logged.size < setCount && (
                <MotionPressable accessibilityRole="button" accessibilityLabel={`Swap ${name}`} disabled={busy}
                  onPress={() => { setInvalid(undefined); onSwap(exerciseId); }} style={styles.swap}>
                  <MaterialCommunityIcons name="swap-horizontal" size={20} color={colors.primary} accessible={false} />
                  <Text style={styles.accent}>Swap</Text>
                </MotionPressable>
              )}
            </View>
            {supportsPinLevel(exerciseId, exercise) && (
              <MachineLoadChoice name={name} pinMode={machineLoad.pinIds.includes(exerciseId)}
                disabled={busy || machineLoad.saving}
                onChange={async (pinMode) => {
                  editor.close();
                  if (!await machineLoad.change(exerciseId, pinMode)) return false;
                  editor.clearLift(exerciseId);
                  setInvalid(undefined);
                  return true;
                }} />
            )}
            {Array.from({ length: setCount }, (_, slot) => {
              const entry = logged.get(slot);
              const saved = entry?.set;
              const rowExerciseId = entry?.exerciseId ?? exerciseId;
              const inherited = rowExerciseId !== exerciseId;
              const pinMode = saved ? saved.pinLevel !== undefined : machineLoad.pinIds.includes(rowExerciseId);
              const previous = active.previous[rowExerciseId]?.filter((set) =>
                (set.pinLevel !== undefined) === pinMode)[inherited ? slot : slot - inheritedCount];
              if (inherited) inheritedCount += 1;
              const rowName = inherited ? exerciseName(rowExerciseId, catalog) : name;
              const load = exerciseLoad(rowExerciseId);
              const prescription = sessionSetTarget(active, rowExerciseId, slot, pinMode);
              const targetLoad = setTargetLoad(prescription, pinMode);
              const target = { exerciseId, slot, previous, prescription, pinMode };
              const targetReps = prescription?.maxReps ? `${prescription.minReps}–${prescription.maxReps}` : prescription?.minReps;
              const suggestBaselineReps = !saved && targetReps === undefined && !previous;
              const key = inputKey(target);
              const input = editor.read(target);
              const focused = !!editor.focus && inputKey(editor.focus.slot) === key;
              const weighted = saved ? load !== 'reps-only' && (load !== 'bodyweight-plus-added' || !!saved.weightKg) : input.weighted;
              const fields = weighted ? ['weight', 'reps'] as const : ['reps'] as const;
              const isLatest = latest?.exerciseId === rowExerciseId && latest.set.routineSlot === slot;
              const comparison = saved && isLatest && !inherited
                ? setComparison(saved, previous ? { sets: [previous] } : null, unit)
                : null;
              return (
                <View key={slot} onLayout={({ nativeEvent }) => { rowOffsets.current[key] = nativeEvent.layout.y; }} style={styles.setBlock}>
                  {inherited && <Text style={styles.meta}>Logged as {rowName}</Text>}
                  {!!prescription && (
                    <Text style={styles.meta}>{targetLoad === undefined || targetReps === undefined
                      ? suggestBaselineReps ? 'Baseline set · Try 8 reps' : 'Baseline set'
                      : `Target · ${load === 'reps-only' ? '' : `${pinMode ? `Pin ${targetLoad}` : formatWeight(targetLoad, unit)}${load === 'per-hand' ? ' each' : load === 'bodyweight-plus-added' ? ' added' : ''} × `}${targetReps} reps`}</Text>
                  )}
                  <View style={[styles.setRow, saved && styles.logged]}>
                    <Text accessibilityLabel={`Set ${slot + 1}`} style={styles.slot}>{slot + 1}</Text>
                    {fields.map((field) => {
                      const label = field === 'reps' ? 'Reps' : pinMode ? 'Pin level' : load === 'per-hand' ? `${unit} each` : load === 'bodyweight-plus-added' ? `Added ${unit}` : `Weight (${unit})`;
                      const amount = saved ? (field === 'reps' ? saved.reps : pinMode ? saved.pinLevel : weightInput(saved.weightKg, unit)) : input[field];
                      const oldAmount = field === 'reps' ? previous?.reps : pinMode ? previous?.pinLevel : previous && weightInput(previous.weightKg, unit);
                      const isPrevious = !saved && oldAmount !== undefined && String(amount) === String(oldAmount);
                      const selected = focused && editor.focus?.field === field;
                      return (
                        <MotionPressable key={field} accessibilityRole={saved ? undefined : 'button'}
                          accessibilityLabel={`${rowName} set ${slot + 1} ${label.toLowerCase()}${amount === '' ? '' : `, ${amount}`}${isPrevious ? ', previous workout' : ''}`}
                          accessibilityState={{ selected }} disabled={busy || !!saved} onPress={() => openField(target, field)}
                          style={[styles.valueBox, saved && styles.savedBox, selected && styles.focusedBox]}>
                          <Text style={styles.fieldLabel}>{label}</Text>
                          <Text style={[styles.valuesText, isPrevious && styles.previewValue]}>{amount === '' ? '—' : amount}</Text>
                        </MotionPressable>
                      );
                    })}
                    <MotionPressable accessibilityRole="button" disabled={busy}
                      accessibilityLabel={saved ? `Undo ${rowName} set ${slot + 1}` : `Complete ${name} set ${slot + 1}`}
                      pressCorners={[18, 13]} onPress={() => {
                        if (entry) onRemove(entry.exerciseId, entry.index);
                        else void complete(target, input);
                      }} style={[styles.check, saved && styles.checkDone]}>
                      <Reveal change={saved ? 'logged' : 'planned'} distance={3}>
                        <MaterialCommunityIcons name="check" size={21} color={saved ? colors.onPrimary : colors.primary} accessible={false} />
                      </Reveal>
                    </MotionPressable>
                  </View>
                  {invalid?.key === key && <Text accessibilityRole="alert" style={styles.meta}>{invalid.message}</Text>}
                  {comparison && (
                    <Reveal change={saved?.loggedAtMs ?? slot} distance={6} style={styles.feedback}>
                      <View accessibilityLiveRegion="polite" style={styles.feedbackCopy}>
                        <Text style={styles.feedbackTitle}>{comparison.headline}</Text>
                        {comparison.detail && <Text style={styles.meta}>{comparison.detail}</Text>}
                      </View>
                    </Reveal>
                  )}
                </View>
              );
            })}
            {draft.find((lift) => lift.exerciseId === exerciseId)?.sets.map((set, index) =>
              set.isWarmup && set.routineSlot === undefined ? (
                <MotionPressable key={index} accessibilityRole="button" accessibilityLabel={`Undo ${name} warm-up ${index + 1}`}
                  onPress={() => onRemove(exerciseId, index)} style={styles.action} disabled={busy}>
                  <Text style={styles.meta}>Warm-up · {formatSetLoad(set, unit)} × {set.reps} · Undo</Text>
                </MotionPressable>
              ) : null)}
            <MotionPressable accessibilityRole="button" accessibilityLabel={`Add set for ${name}`}
              onPress={() => onAddSet(exerciseId)} disabled={busy || (!active.unplanned && setCount >= 30)} style={styles.action}>
              <Text style={styles.accent}>+ Add set</Text>
            </MotionPressable>
          </View>
        );
      })}
      <MotionPressable accessibilityRole="button" onPress={onAddExercise} disabled={busy} style={styles.secondary}>
        <Text style={styles.accent}>+ Add exercise</Text>
      </MotionPressable>
      <MotionPressable accessibilityRole="button" onPress={onDiscard} disabled={busy} style={styles.action}>
        <Text style={styles.meta}>End without saving</Text>
      </MotionPressable>
      {details && <ExerciseDetails exercise={details} onClose={() => setDetails(undefined)} />}
    </View>
  );
}

export function RoutineKeypad({ editor, busy }: { editor: Editor; busy: boolean }) {
  const styles = useStyles();
  const unit = useWeightUnit();
  const focus = editor.focus;
  if (!focus) return null;
  const { slot, field } = focus;
  const input = editor.read(slot);
  const bodyweightLift = exerciseLoad(slot.exerciseId) === 'bodyweight-plus-added';
  const keys = ['1', '2', '3', '+', '4', '5', '6', '−', '7', '8', '9', 'delete', '.', '0'];

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.padSurface}>
      <Reveal change="inline keypad" distance={12} style={styles.pad}>
        <View style={styles.header}>
          <MotionPressable accessibilityRole="switch" accessibilityState={{ checked: input.warmup }} disabled={busy}
            onPress={() => editor.edit(slot, { warmup: !input.warmup })} style={styles.action}>
            <Text style={styles.accent}>{input.warmup ? 'Warm-up on' : 'Warm-up'}</Text>
          </MotionPressable>
          {bodyweightLift && (
            <MotionPressable accessibilityRole="switch" accessibilityState={{ checked: input.weighted }} disabled={busy}
              onPress={() => {
                editor.edit(slot, { weighted: !input.weighted });
                editor.open(slot, input.weighted ? 'reps' : 'weight');
              }} style={styles.action}>
              <Text style={styles.accent}>{input.weighted ? 'Bodyweight only' : '+ Add weight'}</Text>
            </MotionPressable>
          )}
          {bodyweightLift && input.weighted && (
            <MotionPressable accessibilityRole="button" accessibilityState={{ selected: field === 'bodyweight' }} disabled={busy}
              onPress={() => editor.open(slot, 'bodyweight')} style={styles.action}>
              <Text style={styles.accent}>{input.bodyweight ? `${input.bodyweight} ${unit} BW` : 'Set BW'}</Text>
            </MotionPressable>
          )}
        </View>
        <View style={styles.keys}>
          {keys.map((key) => (
            <MotionPressable key={key} accessibilityRole="button"
              accessibilityLabel={key === 'delete' ? 'Backspace' : key === '+' ? 'Increase value' : key === '−' ? 'Decrease value' : key}
              disabled={busy || (key === '.' && (field === 'reps' || (field === 'weight' && slot.pinMode)))} onPress={() => editor.keypress(key)} style={styles.digit}>
              <Text style={styles.valuesText}>{key === 'delete' ? '⌫' : key}</Text>
            </MotionPressable>
          ))}
          <MotionPressable accessibilityRole="button" onPress={editor.close} style={styles.done}>
            <Text style={styles.doneText}>Done</Text>
          </MotionPressable>
        </View>
      </Reveal>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ colors, depth }) => StyleSheet.create({
  list: { gap: 14 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  grow: { flex: 1, gap: 3 },
  title: { color: colors.onSurface, fontSize: 24, fontWeight: '900' },
  meta: { color: colors.onSurfaceVariant, fontSize: 13 },
  lift: { backgroundColor: colors.surfaceContainer, boxShadow: depth.compact, borderRadius: 22, paddingHorizontal: 12, paddingTop: 14, gap: 8 },
  swap: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8 },
  liftTitle: { flex: 1, color: colors.onSurface, fontWeight: '800', fontSize: 18 },
  setRow: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 8, borderRadius: 16, backgroundColor: colors.surfaceHigh },
  logged: { backgroundColor: colors.secondaryContainer },
  slot: { minWidth: 20, color: colors.onSurfaceVariant, fontSize: 14, fontWeight: '800' },
  setBlock: { gap: 5 },
  valueBox: { flex: 1, minWidth: 0, minHeight: 48, justifyContent: 'center', gap: 2, paddingHorizontal: 7, paddingVertical: 4,
    borderRadius: 11, borderWidth: 1, borderColor: colors.outlineVariant, backgroundColor: colors.surfaceContainer },
  focusedBox: { borderColor: colors.primary, backgroundColor: colors.primaryContainer },
  savedBox: { borderColor: colors.secondaryContainer, backgroundColor: colors.secondaryContainer },
  fieldLabel: { color: colors.onSurfaceVariant, fontSize: 11, fontWeight: '600' },
  previewValue: { color: colors.onSurfaceVariant },
  feedback: { marginStart: 27, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 14, backgroundColor: colors.primaryContainer },
  feedbackCopy: { gap: 3 },
  feedbackTitle: { color: colors.onPrimaryContainer, fontSize: 14, fontWeight: '800' },
  valuesText: { color: colors.onSurface, fontWeight: '800', fontSize: 17, fontVariant: ['tabular-nums'] },
  check: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: colors.primaryContainer },
  checkDone: { backgroundColor: colors.primary },
  action: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingHorizontal: 6 },
  accent: { color: colors.primary, fontSize: 14, fontWeight: '800' },
  secondary: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primaryContainer },
  padSurface: { backgroundColor: colors.surfaceContainer, borderTopLeftRadius: 23, borderTopRightRadius: 23, boxShadow: depth.compact },
  pad: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: 12, paddingBottom: 7 },
  keys: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  digit: { flexBasis: '23%', flexGrow: 1, minHeight: 44, borderRadius: 13, backgroundColor: colors.surfaceHigh, justifyContent: 'center', alignItems: 'center' },
  done: { flexBasis: '48%', flexGrow: 1, minHeight: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  doneText: { color: colors.onPrimary, fontSize: 16, fontWeight: '800' },
}));
