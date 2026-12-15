import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Fragment, useCallback, useContext, useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import { Animated, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { restTimerForExercise, type RestTimerPreferences } from '../app-preferences';
import { exerciseLoad, exerciseName, supportsPinLevel, type Exercise } from '../exercises';
import { MotionPressable, ReducedMotion, Reveal, motion } from '../motion';
import { useAppSound } from '../app-sounds';
import { workoutSetComparison } from '../progression';
import { completedRoutineSlots, workoutSetSuggestion, type RoutineSession } from '../routines';
import { useWeightUnit } from '../weight-unit-context';
import { weightInput } from '../weight-units';
import { createThemedStyles, useTheme } from '../theme';
import { convertSetInput, inputKey, missingSetField, parseWorkoutSetInput, startingInput, stepSetField, type WorkoutSetSlot as Slot } from '../workout-set-input';
import type { PendingSetInput as SetInput, SetField as Field } from '../workout-resume';
import { formatElapsed, formatSetLoad, lastTimedSet, type WorkoutExercise, type WorkoutSet } from '../workout';

import { type MachineLoadPreferences } from './machine-load-choice';
import { ExerciseDetails, ExerciseInfoButton } from './exercise-details';
import { WorkoutExerciseMenu, type ExerciseMenuAnchor } from './workout-exercise-menu';
import { bold, coral, ink, mango, medium, mint, paper } from './rhythm';
import { WorkoutSwipeRow } from './workout-swipe-row';

type LogSet = (exerciseId: string, slot: number, set: WorkoutSet) => Promise<boolean>;
export function useRoutineSetInput(sessionStart: number | undefined, draft: WorkoutExercise[], profileWeight: number | undefined,
  initialValues: Record<string, SetInput> | undefined, onValuesChange: (values: Record<string, SetInput>) => void) {
  const unit = useWeightUnit();
  const values = useRef<Record<string, SetInput>>({});
  const [, refresh] = useState(values.current);

  function updateValues(update: (current: Record<string, SetInput>) => Record<string, SetInput>) {
    const updated = update(values.current);
    if (updated === values.current) return;
    values.current = updated;
    refresh(updated);
    onValuesChange(updated);
  }
  const [focus, setFocus] = useState<{ slot: Slot; field: Field; replace: boolean }>();
  const bodyweight = draft.flatMap(({ sets }) => sets).findLast((set) => set.bodyweightKg !== undefined)?.bodyweightKg ?? profileWeight;

  useLayoutEffect(() => {
    values.current = initialValues ?? {};
    refresh(values.current);
    setFocus(undefined);
  }, [sessionStart, initialValues]);

  function readInput(slot: Slot, input?: SetInput) {
    return input ? convertSetInput(input, unit, slot.pinMode) : startingInput(slot, unit, bodyweight);
  }

  function read(slot: Slot) {
    return readInput(slot, values.current[inputKey(slot)]);
  }

  function edit(slot: Slot, patch: Partial<SetInput>, field?: Field) {
    const key = inputKey(slot);
    updateValues((current) => {
      const input = readInput(slot, current[key]);
      const edited = field ? { ...input.edited, [field]: true as const } : input.edited;
      return { ...current, [key]: { ...input, ...patch, edited } };
    });
  }

  function open(slot: Slot, field: Field) {
    setFocus({ slot, field, replace: true });
  }

  const close = useCallback(() => setFocus(undefined), []);

  function saved(slot: Slot) {
    const key = inputKey(slot);
    setFocus((current) => current && inputKey(current.slot) === key ? undefined : current);
    updateValues((current) => {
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
      next = stepSetField(current, field, unit, slot.pinMode, key === '+' ? 1 : -1);
    }
    if (next === '.') next = '0.';
    if (next.length > 7) return;
    edit(slot, { [field]: next }, field);
    setFocus({ ...focus, replace: false });
  }

  function clearLift(exerciseId: string) {
    updateValues((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !key.startsWith(`${exerciseId}:`))));
  }

  function removeSlot(exerciseId: string, slot: number) {
    const prefix = `${exerciseId}:`;
    updateValues((current) => Object.fromEntries(Object.entries(current).flatMap(([key, value]) => {
      if (!key.startsWith(prefix)) return [[key, value]];
      const position = Number(key.slice(prefix.length));
      if (position === slot) return [];
      return [[position > slot ? `${prefix}${position - 1}` : key, value]];
    })));
    setFocus((current) => {
      if (!current || current.slot.exerciseId !== exerciseId || current.slot.slot < slot) return current;
      if (current.slot.slot === slot) return undefined;
      return { ...current, slot: { ...current.slot, slot: current.slot.slot - 1 } };
    });
  }

  return { focus, values: values.current, read, edit, open, close, saved, clearLift, removeSlot, keypress };
}

type Editor = ReturnType<typeof useRoutineSetInput>;

export function RoutineWorkout({ active, draft, catalog, busy, editor, machineLoad, restTimerPreferences, onRestTimer, requestedEditor, onRequestedEditorOpened,
  onLog, onRemove, onAddSet, onDeleteSlot, onAddExercise, onSwap, onDiscard, onExercise, onLocate, onJump, onReveal }: {
  active: RoutineSession;
  draft: WorkoutExercise[];
  catalog: Exercise[];
  busy: boolean;
  editor: Editor;
  machineLoad: MachineLoadPreferences;
  restTimerPreferences: RestTimerPreferences;
  requestedEditor?: { slot: Slot; field: Field };
  onRequestedEditorOpened: () => void;
  onRestTimer: (exerciseId: string) => void;
  onLog: LogSet;
  onRemove: (exerciseId: string, index: number) => void;
  onAddSet: (exerciseId: string) => void;
  onDeleteSlot: (exerciseId: string, slot: number, beforeApply: () => void) => Promise<boolean>;
  onAddExercise: () => void;
  onSwap: (exerciseId: string) => void;
  onDiscard: () => void;
  onExercise: (id: string) => void;
  onLocate: (id: string, offset: () => number) => void;
  onJump: (id: string) => void;
  onReveal: (offset: number) => void;
}) {
  const { colors, pop } = useTheme();
  const play = useAppSound();
  const styles = useStyles();
  const unit = useWeightUnit();
  const reduced = useContext(ReducedMotion);
  const [invalid, setInvalid] = useState<{ key: string; message: string }>();
  const [details, setDetails] = useState<Exercise>();
  const [exerciseMenu, setExerciseMenu] = useState<{ id: string; anchor: ExerciseMenuAnchor }>();
  const [swiped, setSwiped] = useState<string>();
  const [removedRow, setRemovedRow] = useState<{ exerciseId: string; slot: number; remaining: number }>();
  const collapseHeight = useRef(new Animated.Value(0)).current;
  const rowOffsets = useRef<Record<string, number>>({});
  const fieldOffsets = useRef<Record<string, number>>({});
  const fieldHeights = useRef<Record<string, number>>({});
  const positions = useRef<Record<string, number>>({});
  const menuButtons = useRef(new Map<string, ComponentRef<typeof View>>());
  const contentOffset = useRef(0);
  const latest = lastTimedSet(draft);
  const next = draft.length ? active.routine.lifts.find(({ exerciseId, setCount }) =>
    completedRoutineSlots(active, exerciseId, draft).size < setCount) : undefined;
  const menuLift = exerciseMenu && active.routine.lifts.find(({ exerciseId }) => exerciseId === exerciseMenu.id);
  const menuExercise = menuLift && catalog.find(({ id }) => id === menuLift.exerciseId);

  useLayoutEffect(() => {
    if (!removedRow) return;
    const collapse = Animated.timing(collapseHeight, {
      toValue: 0, duration: reduced ? 0 : 165, easing: motion.enter, useNativeDriver: false, isInteraction: false,
    });
    collapse.start(({ finished }) => {
      if (finished) setRemovedRow((current) => current === removedRow ? undefined : current);
    });
    return () => collapse.stop();
  }, [collapseHeight, reduced, removedRow]);

  function openField(slot: Slot, field: Field) {
    onExercise(slot.exerciseId);
    setSwiped(undefined);
    const key = inputKey(slot);
    if (!editor.focus || inputKey(editor.focus.slot) !== key) {
      const lift = positions.current[slot.exerciseId] ?? 0;
      onReveal(contentOffset.current + lift + (rowOffsets.current[key] ?? 0) + (fieldOffsets.current[key] ?? 0));
    }
    if (invalid?.key === key) setInvalid(undefined);
    editor.open(slot, field);
  }

  useLayoutEffect(() => {
    if (!requestedEditor || busy) return;
    const frame = requestAnimationFrame(() => {
      openField(requestedEditor.slot, requestedEditor.field);
      onRequestedEditorOpened();
    });
    return () => cancelAnimationFrame(frame);
  }, [requestedEditor, busy]);

  async function complete(slot: Slot, input: SetInput) {
    onExercise(slot.exerciseId);
    setSwiped(undefined);
    const key = inputKey(slot);
    let set: WorkoutSet;
    try {
      set = parseWorkoutSetInput(slot, input);
    } catch (failure) {
      const field = missingSetField(slot, input);
      openField(slot, field);
      if (input.reps || (input.weight && input.weight !== '0')) {
        setInvalid({ key, message: failure instanceof Error ? failure.message : 'Check the set values.' });
      }
      return;
    }
    if (await onLog(slot.exerciseId, slot.slot, set)) {
      setInvalid(undefined);
      editor.saved(slot);
      play('set');
    }
  }

  return (
    <View style={styles.list} onLayout={({ nativeEvent }) => { contentOffset.current = nativeEvent.layout.y; }}>
      {(!active.unplanned || next) && (
        <View style={styles.header}>
          {!active.unplanned && <Text accessibilityRole="header" style={styles.title}>{active.routine.name}</Text>}
          {next && <MotionPressable accessibilityRole="button" accessibilityLabel="Jump to next unfinished exercise"
            style={styles.action} onPress={() => { onExercise(next.exerciseId); onJump(next.exerciseId); }}>
            <Text style={styles.accent}>Next unfinished</Text>
          </MotionPressable>}
        </View>
      )}
      {active.routine.lifts.map(({ exerciseId, setCount }, liftIndex) => {
        const exercise = catalog.find(({ id }) => id === exerciseId);
        const name = exercise?.name ?? exerciseId;
        const logged = completedRoutineSlots(active, exerciseId, draft);
        const hasOptions = logged.size < setCount || supportsPinLevel(exerciseId, exercise);
        const currentSets = draft.find((lift) => lift.exerciseId === exerciseId)?.sets ?? [];
        const ids = new Set([exerciseId, ...(active.swappedFrom?.[exerciseId] ?? [])]);
        const warmups = new Map<number, { exerciseId: string; set: WorkoutSet; index: number }[]>();
        for (const lift of draft) {
          if (!ids.has(lift.exerciseId)) continue;
          lift.sets.forEach((set, index) => {
            if (!set.isWarmup) return;
            const slot = Math.min(set.routineSlot ?? 0, Math.max(0, setCount - 1));
            const group = warmups.get(slot) ?? [];
            group.push({ exerciseId: lift.exerciseId, set, index });
            warmups.set(slot, group);
          });
        }
        const renderWarmups = (slot: number) => warmups.get(slot)?.map(({ exerciseId: warmupId, set, index }) => {
          const warmupKey = `${warmupId}:warmup:${index}`;
          const warmupName = exerciseName(warmupId, catalog);
          const isLatestWarmup = latest?.exerciseId === warmupId && latest.set.isWarmup
            && latest.set.loggedAtMs === set.loggedAtMs && latest.set.routineSlot === set.routineSlot;
          return (
            <Fragment key={warmupKey}>
              <WorkoutSwipeRow open={swiped === warmupKey} disabled={busy}
                onOpen={(open) => setSwiped((current) => open ? warmupKey : current === warmupKey ? undefined : current)}
                deleteAction={{ label: `Delete ${warmupName} warm-up`,
                  onPress: () => { setSwiped(undefined); onRemove(warmupId, index); } }}>
                <View style={[styles.setRow, styles.logged]}>
                  <Text style={styles.warmupText}>Warm-up</Text>
                  <Text style={styles.warmupLoad}>{warmupId !== exerciseId ? `${warmupName} · ` : ''}
                    {exerciseLoad(warmupId) === 'reps-only' ? `${set.reps} reps` : `${formatSetLoad(set, unit)} × ${set.reps}`}
                  </Text>
                  <MotionPressable accessibilityRole="button" accessibilityLabel={`Actions for ${warmupName} warm-up`}
                    accessibilityState={{ expanded: swiped === warmupKey }} disabled={busy}
                    onPress={() => setSwiped(swiped === warmupKey ? undefined : warmupKey)} style={styles.check}>
                    <MaterialCommunityIcons name="dots-horizontal" size={20} color={pop ? ink : colors.primary} accessible={false} />
                  </MotionPressable>
                </View>
              </WorkoutSwipeRow>
              {isLatestWarmup && (
                <Reveal change={latest.set.loggedAtMs} distance={6} style={styles.feedback}>
                  <Text accessibilityLiveRegion="polite" style={styles.feedbackTitle}>Warm-up logged</Text>
                </Reveal>
              )}
            </Fragment>
          );
        });
        let inheritedCount = 0;
        const restSeconds = restTimerForExercise(restTimerPreferences, exerciseId);
        const loadType = exerciseLoad(exerciseId);
        const usePin = machineLoad.pinIds.includes(exerciseId);
        // Mixed machines, swapped exercises and optional bodyweight loads need per-row units.
        const table = pop && setCount > 0 && ids.size === 1 && loadType !== 'bodyweight-plus-added'
          && !currentSets.some(set => !set.isWarmup && (set.pinLevel !== undefined) !== usePin);
        const addSet = (
          <MotionPressable accessibilityRole="button" accessibilityLabel={`Add set for ${name}`}
            onPress={() => { onExercise(exerciseId); setSwiped(undefined); onAddSet(exerciseId); }} disabled={busy || (!active.unplanned && setCount >= 30)} style={styles.action}>
            <Text style={styles.accent}>+ Add set</Text>
          </MotionPressable>
        );
        const restDuration = restSeconds ? formatElapsed(restSeconds * 1000) : 'Off';
        return (
          <View key={exerciseId} onLayout={({ nativeEvent }) => {
            positions.current[exerciseId] = nativeEvent.layout.y;
            onLocate(exerciseId, () => contentOffset.current + positions.current[exerciseId]);
          }} style={styles.lift}>
            <View style={[styles.header, pop && styles.liftBanner,
              pop && { backgroundColor: [mint, mango, coral][liftIndex % 3] }]}>
              {exercise && <ExerciseInfoButton exercise={exercise} onOpen={setDetails} />}
              <View style={styles.grow}>
                {pop && <Text style={styles.liftCount}>{logged.size}/{setCount} sets</Text>}
                <Text accessibilityRole="header" style={styles.liftTitle}>{name}</Text>
              </View>
              {hasOptions && (
                <View collapsable={false} ref={(view) => {
                  if (view) menuButtons.current.set(exerciseId, view);
                  else menuButtons.current.delete(exerciseId);
                }}>
                  <MotionPressable accessibilityRole="button" accessibilityLabel={`Exercise options for ${name}`}
                    accessibilityState={{ expanded: exerciseMenu?.id === exerciseId }}
                    disabled={busy} style={styles.exerciseOptions}
                    onPress={() => {
                      menuButtons.current.get(exerciseId)?.measureInWindow((x, y, width, height) => {
                        if (!width || !height) return;
                        setSwiped(undefined);
                        setExerciseMenu({ id: exerciseId, anchor: { x, y, width, height } });
                      });
                    }}>
                    <MaterialCommunityIcons name="dots-vertical" size={22} color={pop ? ink : colors.primary} accessible={false} />
                  </MotionPressable>
                </View>
              )}
            </View>
            <View style={styles.tools}>
              <MotionPressable accessibilityRole="button" accessibilityLabel={`Rest timer for ${name}, ${restDuration}`}
                disabled={busy} onPress={() => { setSwiped(undefined); onRestTimer(exerciseId); }}
                style={styles.restTimerButton}>
                <MaterialCommunityIcons name="timer-outline" size={16} color={colors.primary} accessible={false} />
                <Text style={styles.restTimerLabel}>Rest timer · {restDuration}</Text>
                <MaterialCommunityIcons name="chevron-down" size={16} color={colors.primary} accessible={false} />
              </MotionPressable>
              {pop && addSet}
            </View>
            {table && <View style={styles.columns} aria-hidden>
              <Text style={styles.endColumn}>Set</Text>
              {loadType !== 'reps-only' && <Text style={styles.column}>{usePin ? 'Pin level' : loadType === 'per-hand' ? `${unit} each` : `Weight (${unit})`}</Text>}
              <Text style={styles.column}>Reps</Text>
              <Text style={styles.endColumn}>Log</Text>
            </View>}
            {setCount === 0 && renderWarmups(0)}
            {Array.from({ length: setCount + Number(removedRow?.exerciseId === exerciseId && removedRow.remaining === setCount) }, (_, position) => {
              const collapsing = removedRow?.exerciseId === exerciseId && removedRow.remaining === setCount ? removedRow.slot : undefined;
              if (position === collapsing) return <Animated.View key="removed-slot" aria-hidden style={{ height: collapseHeight }} />;
              const slot = collapsing !== undefined && position > collapsing ? position - 1 : position;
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
              const isLatest = !!saved && latest?.exerciseId === rowExerciseId && !latest.set.isWarmup
                && latest.set.routineSlot === slot;
              const { target: suggested, fromToday } = workoutSetSuggestion(
                active, rowExerciseId, slot, Math.max(0, slot - inheritedCount), pinMode,
                isLatest ? currentSets.filter((set) => set !== saved) : currentSets);
              const target = { exerciseId, slot, previous, prescription: suggested, pinMode };
              const suggestBaselineReps = !saved && suggested.minReps === undefined;
              const key = inputKey(target);
              const input = editor.read(target);
              const focused = !!editor.focus && inputKey(editor.focus.slot) === key;
              const weighted = saved ? load !== 'reps-only' && (load !== 'bodyweight-plus-added' || !!saved.weightKg) : input.weighted;
              const fields = weighted ? ['weight', 'reps'] as const : ['reps'] as const;
              const comparison = saved && isLatest
                ? workoutSetComparison(saved, suggested, previous, unit)
                : null;
              const open = swiped === key;
              const revealDelete = (show: boolean) => setSwiped((current) => show ? key : current === key ? undefined : current);
              const toggleWarmup = () => {
                onExercise(exerciseId);
                setSwiped(undefined);
                editor.edit(target, { warmup: !input.warmup });
              };
              const deleteAction = {
                label: `Delete ${rowName} set ${slot + 1}`,
                onPress: () => {
                  void onDeleteSlot(exerciseId, slot, () => {
                    const height = fieldHeights.current[key];
                    if (height && !reduced) {
                      collapseHeight.setValue(height);
                      setRemovedRow({ exerciseId, slot, remaining: setCount - 1 });
                    }
                    editor.removeSlot(exerciseId, slot);
                    setInvalid(undefined);
                    setSwiped(undefined);
                  });
                },
              };

              return (
                <View key={slot} onLayout={({ nativeEvent }) => { rowOffsets.current[key] = nativeEvent.layout.y; }} style={styles.setBlock}>
                  {renderWarmups(slot)}
                  {inherited && <Text style={styles.meta}>Logged as {rowName}</Text>}
                  <View onLayout={({ nativeEvent }) => {
                    fieldOffsets.current[key] = nativeEvent.layout.y;
                    fieldHeights.current[key] = nativeEvent.layout.height;
                  }}>
                    <WorkoutSwipeRow open={open} disabled={busy} deleteAction={deleteAction} onOpen={revealDelete}>
                      <View style={[styles.setRow, saved && styles.logged]}>
                        {saved ? (
                          <MotionPressable accessibilityRole="button" accessibilityLabel={`Actions for ${rowName} set ${slot + 1}`}
                            accessibilityState={{ expanded: open }} disabled={busy} onPress={() => revealDelete(!open)} style={styles.slotButton}>
                            <Text style={styles.savedSlot}>{slot + 1}</Text>
                          </MotionPressable>
                        ) : (
                          <MotionPressable accessibilityRole="switch" disabled={busy}
                            accessibilityState={{ checked: input.warmup }}
                            accessibilityLabel={`${name} set ${slot + 1} warm-up`}
                            accessibilityActions={[{ name: 'showDelete', label: 'Show Delete' }]}
                            onAccessibilityAction={() => revealDelete(true)}
                            onLongPress={() => revealDelete(true)}
                            onPress={toggleWarmup}
                            style={[styles.slotButton, input.warmup && styles.warmupChip]}>
                            <Text style={input.warmup ? styles.warmupText : styles.slotText}>{input.warmup ? 'Warm-up' : table ? slot + 1 : `Set ${slot + 1}`}</Text>
                          </MotionPressable>
                        )}
                        {fields.map((field) => {
                          const label = field === 'reps' ? 'Reps' : pinMode ? 'Pin level' : load === 'per-hand' ? `${unit} each` : load === 'bodyweight-plus-added' ? `Added ${unit}` : `Weight (${unit})`;
                          const amount = saved ? (field === 'reps' ? saved.reps : pinMode ? saved.pinLevel : weightInput(saved.weightKg, unit)) : input[field];
                          const isSuggested = !saved && amount !== '' && !input.edited?.[field];
                          const selected = focused && editor.focus?.field === field;
                          const showTry = field === 'reps' && amount === '' && suggestBaselineReps && !selected;
                          return (
                            <MotionPressable key={field} accessibilityRole={saved ? undefined : 'button'}
                              accessibilityLabel={`${rowName} set ${slot + 1} ${label.toLowerCase()}${amount === '' ? '' : `, ${amount}`}${showTry ? ', try 8 reps' : isSuggested ? fromToday ? ', suggested from this workout' : ', suggested' : ''}`}
                              accessibilityState={{ selected }} disabled={busy || !!saved} onPress={() => {
                                if (showTry) {
                                  onExercise(exerciseId);
                                  setSwiped(undefined);
                                  editor.edit(target, { reps: '8' }, 'reps');
                                } else openField(target, field);
                              }}
                              style={[styles.valueBox, saved && styles.savedBox, selected && styles.focusedBox]}>
                              {!table && <Text style={styles.fieldLabel}>{label}</Text>}
                              <Text style={[styles.valuesText, (isSuggested || showTry) && styles.previewValue, showTry && styles.tryValue]}>{showTry ? 'Try 8 reps' : amount === '' ? '—' : amount}</Text>
                            </MotionPressable>
                          );
                        })}
                        <MotionPressable accessibilityRole="button" disabled={busy}
                          accessibilityLabel={saved ? `Undo log for ${rowName} set ${slot + 1}` : `Complete ${name} set ${slot + 1}`}
                          pressCorners={pop ? [24, 16] : [18, 13]} onPress={() => {
                            if (open) setSwiped(undefined);
                            else if (entry) onRemove(entry.exerciseId, entry.index);
                            else void complete(target, input);
                          }} style={[styles.check, saved && styles.checkDone]}>
                          <Reveal change={saved ? 'logged' : 'planned'} distance={3} popIn={!!saved}>
                            <MaterialCommunityIcons name={pop && saved ? "check-bold" : "check"} size={21} color={pop ? saved ? paper : ink : saved ? colors.onPrimary : colors.primary} accessible={false} />
                          </Reveal>
                        </MotionPressable>
                      </View>
                    </WorkoutSwipeRow>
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
            {!pop && addSet}
          </View>
        );
      })}
      <MotionPressable accessibilityRole="button" onPress={onAddExercise} disabled={busy} style={styles.secondary}>
        <Text style={styles.accent}>+ Add exercise</Text>
      </MotionPressable>
      <MotionPressable accessibilityRole="button" onPress={onDiscard} disabled={busy} style={styles.action}>
        <Text style={styles.meta}>End without saving</Text>
      </MotionPressable>
      {exerciseMenu && menuLift && (
        <WorkoutExerciseMenu anchor={exerciseMenu.anchor} name={menuExercise?.name ?? menuLift.exerciseId}
          onClose={() => setExerciseMenu((current) => current === exerciseMenu ? undefined : current)}
          load={supportsPinLevel(menuLift.exerciseId, menuExercise) ? {
            pinMode: machineLoad.pinIds.includes(menuLift.exerciseId),
            disabled: busy || machineLoad.saving,
            onChange: async (pinMode) => {
              editor.close();
              if (!await machineLoad.change(menuLift.exerciseId, pinMode)) return false;
              editor.clearLift(menuLift.exerciseId);
              setInvalid(undefined);
              return true;
            },
          } : undefined}
          onSwap={completedRoutineSlots(active, menuLift.exerciseId, draft).size < menuLift.setCount ? () => {
            setExerciseMenu(undefined);
            setInvalid(undefined);
            onSwap(menuLift.exerciseId);
          } : undefined} />
      )}
      {details && <ExerciseDetails catalog={catalog} exercise={details} onClose={() => setDetails(undefined)} />}
    </View>
  );
}

export function RoutineKeypad({ editor, busy }: { editor: Editor; busy: boolean }) {
  const styles = useStyles();
  const { pop } = useTheme();
  const unit = useWeightUnit();
  const { width, height } = useWindowDimensions();
  const shortLandscape = width > height && height < 480;
  const focus = editor.focus;
  if (!focus) return null;
  const { slot, field } = focus;
  const input = editor.read(slot);
  const bodyweightLift = exerciseLoad(slot.exerciseId) === 'bodyweight-plus-added';
  const keys = ['1', '2', '3', '+', '4', '5', '6', '−', '7', '8', '9', 'delete', '.', '0'];

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.padSurface}>
      <Reveal change="inline keypad" distance={12} style={styles.pad}>
        {bodyweightLift && (
          <View style={styles.header}>
            <MotionPressable accessibilityRole="switch" accessibilityState={{ checked: input.weighted }} disabled={busy}
              onPress={() => {
                editor.edit(slot, { weighted: !input.weighted });
                editor.open(slot, input.weighted ? 'reps' : 'weight');
              }} style={styles.action}>
              <Text style={styles.accent}>{input.weighted ? 'Bodyweight only' : '+ Add weight'}</Text>
            </MotionPressable>
            {input.weighted && (
              <MotionPressable accessibilityRole="button" accessibilityState={{ selected: field === 'bodyweight' }} disabled={busy}
                onPress={() => editor.open(slot, 'bodyweight')} style={styles.action}>
                <Text style={styles.accent}>{input.bodyweight ? `${input.bodyweight} ${unit} BW` : 'Set BW'}</Text>
              </MotionPressable>
            )}
          </View>
        )}
        <View style={styles.keys}>
          {keys.map((key) => (
            <MotionPressable key={key} accessibilityRole="button"
              accessibilityLabel={key === 'delete' ? 'Backspace' : key === '+' ? 'Increase value' : key === '−' ? 'Decrease value' : key}
              disabled={busy || (key === '.' && (field === 'reps' || (field === 'weight' && slot.pinMode)))} onPress={() => editor.keypress(key)} style={[styles.digit,
                pop && (key === '+' || key === '−') && styles.stepKey, pop && key === 'delete' && styles.eraseKey, shortLandscape && styles.landscapeDigit]}>
              <Text style={styles.valuesText}>{key === 'delete' ? '⌫' : key}</Text>
            </MotionPressable>
          ))}
          <MotionPressable accessibilityRole="button" onPress={editor.close} style={[styles.done, shortLandscape && styles.landscapeDone]}>
            <Text style={styles.doneText}>Done</Text>
          </MotionPressable>
        </View>
      </Reveal>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ display, pop, colors, depth }) => StyleSheet.create({
  list: { gap: pop ? 15 : 9 },
  liftBanner: { paddingStart: 13, paddingEnd: 6, marginHorizontal: -8, paddingVertical: 9, borderRadius: 25 },
  liftCount: { ...medium, color: ink, fontSize: 13 },
  tools: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' },
  columns: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4, paddingBottom: 4 },
  endColumn: { ...medium, color: colors.onSurfaceVariant, fontSize: 13, width: 48, textAlign: 'center' },
  column: { ...medium, color: colors.onSurfaceVariant, fontSize: 13, flex: 1, textAlign: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  grow: { flex: 1, gap: 3 },
  title: { flexShrink: 1, color: colors.onSurface, fontSize: 19, fontWeight: '800', ...display },
  meta: { color: colors.onSurfaceVariant, fontSize: 13 },
  lift: { backgroundColor: colors.surfaceContainer, boxShadow: depth.compact, borderRadius: pop ? 28 : 22, paddingHorizontal: 8, paddingTop: pop ? 0 : 4, paddingBottom: pop ? 9 : 0, gap: 3 },
  exerciseOptions: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 16 },
  liftTitle: { color: pop ? ink : colors.onSurface, fontWeight: '800', fontSize: pop ? 20 : 18, ...display },
  restTimerButton: { minHeight: 48, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 8, borderRadius: 16, flexShrink: 1 },
  restTimerLabel: { color: colors.primary, fontSize: 13, fontWeight: '700', flexShrink: 1 },
  setRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4, borderRadius: 12, backgroundColor: colors.surfaceHigh },
  logged: { backgroundColor: pop ? colors.primaryContainer : colors.secondaryContainer },
  slotButton: { minWidth: 48, width: pop ? 48 : undefined, minHeight: 48, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 3 },
  slotText: { ...display, color: colors.onSurfaceVariant, fontSize: pop ? 16 : 13, fontWeight: '800' },
  savedSlot: { width: 48, textAlign: 'center', color: pop ? colors.onPrimaryContainer : colors.onSecondaryContainer, fontSize: pop ? 16 : 13, fontWeight: '800', ...display },
  warmupChip: { backgroundColor: pop ? colors.secondaryContainer : colors.primaryContainer, borderRadius: 10, maxWidth: '28%' },
  warmupText: { color: colors.onSurface, fontSize: 12, fontWeight: '800', paddingHorizontal: 3 },
  warmupLoad: { flex: 1, color: colors.onSurface, fontSize: 14, fontWeight: '700' },
  tryValue: { fontSize: 13 },
  setBlock: { gap: 2 },
  valueBox: { flex: 1, minWidth: 0, minHeight: 48, justifyContent: 'center', gap: 0, paddingHorizontal: 6, paddingVertical: 2,
    alignItems: pop ? 'center' : undefined, borderRadius: 14, borderWidth: 1, borderColor: colors.outlineVariant, backgroundColor: colors.surfaceContainer },
  focusedBox: { borderColor: colors.primary, backgroundColor: colors.primaryContainer },
  savedBox: { borderColor: pop ? 'transparent' : colors.secondaryContainer, backgroundColor: pop ? 'transparent' : colors.secondaryContainer },
  fieldLabel: { color: colors.onSurfaceVariant, fontSize: 11, fontWeight: '600' },
  previewValue: { color: colors.onSurfaceVariant, opacity: 0.8 },
  feedback: { marginStart: pop ? 0 : 27, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 14, backgroundColor: colors.primaryContainer },
  feedbackCopy: { gap: 3 },
  feedbackTitle: { color: colors.onPrimaryContainer, fontSize: 14, fontWeight: '800' },
  valuesText: { color: colors.onSurface, fontWeight: '800', fontSize: pop ? 20 : 17, fontVariant: ['tabular-nums'], ...display },
  check: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: pop ? mango : colors.primaryContainer },
  checkDone: { backgroundColor: pop ? '#08665B' : colors.primary },
  action: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingHorizontal: 6 },
  accent: { color: colors.primary, fontSize: 14, fontWeight: '800', ...display },
  secondary: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primaryContainer },
  padSurface: { backgroundColor: colors.surfaceContainer, borderTopLeftRadius: 23, borderTopRightRadius: 23, boxShadow: depth.compact },
  pad: { paddingTop: pop ? 9 : 0, width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: 12, paddingBottom: 7 },
  keys: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  digit: { flexBasis: '23%', flexGrow: 1, minHeight: 44, borderRadius: pop ? 22 : 13, backgroundColor: colors.surfaceHigh, justifyContent: 'center', alignItems: 'center' },
  stepKey: { backgroundColor: colors.primaryContainer },
  eraseKey: { backgroundColor: colors.tertiaryContainer },
  landscapeDigit: { flexBasis: '11.5%' },
  landscapeDone: { flexBasis: '23%' },
  done: { flexBasis: '48%', flexGrow: 1, minHeight: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  doneText: { color: colors.onPrimary, fontSize: 16, fontWeight: '800', ...display },
}));
