import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, Keyboard, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { exerciseLoad, exerciseName, matchesExerciseSearch, supportsPinLevel, type Exercise } from '../exercises';
import type { HistorySession } from '../history';
import { FocusInput, MotionPressable, Reveal } from '../motion';
import { MotionSheet } from '../motion-sheet';
import { useWeightUnit } from '../weight-unit-context';
import { weightInput } from '../weight-units';
import { createThemedStyles, useTheme } from '../theme';
import { parseSetInput, type Workout, type WorkoutExercise, type WorkoutSet } from '../workout';
import { deleteHistoryWorkout, loadWorkoutForEdit, saveHistorySplit, updateHistoryWorkout } from '../workout-storage';

import { SplitChoices } from './training-plan-ui';
import { ExerciseDetails, ExerciseInfoButton } from './exercise-details';

const dateTime = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
type DraftSet = { key: number; weight: string; reps: string; warmup: boolean; pinMode: boolean; bodyweight: string; loggedAtMs?: number; routineSlot?: number; original?: WorkoutSet };
type DraftLift = { exerciseId: string; sets: DraftSet[] };
type Stage = 'menu' | 'delete' | 'edit' | 'exercise' | 'split';
type Change = 'saved' | 'deleted';

export function WorkoutActions({ session, catalog, onClose, onChanged }: {
  session: HistorySession;
  catalog: Exercise[];
  onClose: () => void;
  onChanged: (change: Change) => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const unit = useWeightUnit();
  const [stage, setStage] = useState<Stage>('menu');
  const [original, setOriginal] = useState<Workout>();
  const [draft, setDraft] = useState<DraftLift[]>([]);
  const [picker, setPicker] = useState<{ replace?: string }>({});
  const [query, setQuery] = useState('');
  const [details, setDetails] = useState<Exercise>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const saving = useRef(false);
  const closed = useRef(false);
  const nextSet = useRef(0);
  const when = dateTime.format(new Date(session.completedAt));

  useEffect(() => {
    closed.current = false;
    return () => { closed.current = true; };
  }, []);

  function makeSet(set?: WorkoutSet): DraftSet {
    return { key: nextSet.current++, weight: set?.pinLevel === undefined ? weightInput(set?.weightKg, unit) : String(set.pinLevel), pinMode: set?.pinLevel !== undefined, reps: set ? String(set.reps) : '', warmup: !!set?.isWarmup, bodyweight: weightInput(set?.bodyweightKg, unit), loggedAtMs: set?.loggedAtMs, routineSlot: set?.routineSlot, original: set };
  }

  async function startEdit() {
    if (loading || closed.current) return;
    setError('');
    setStage('edit');
    if (original) return;
    setLoading(true);
    try {
      const workout = await loadWorkoutForEdit(session.id);
      if (closed.current) return;
      if (!workout) throw new Error('This workout is no longer available.');
      setOriginal(workout);
      setDraft(workout.exercises.map(({ exerciseId, sets }) => ({ exerciseId, sets: sets.map(makeSet) })));
    } catch {
      if (!closed.current) setError('Couldn’t open this workout. Try again.');
    } finally {
      if (!closed.current) setLoading(false);
    }
  }

  function editSet(exerciseId: string, key: number, patch: Partial<DraftSet>) {
    setError('');
    setDraft((current) => current.map((lift) => lift.exerciseId === exerciseId
      ? { ...lift, sets: lift.sets.map((set) => set.key === key ? { ...set, ...patch } : set) } : lift));
  }

  function addSet(lift: DraftLift) {
    const set = { ...makeSet(), pinMode: !!lift.sets.at(-1)?.pinMode, weight: lift.sets.at(-1)?.weight ?? '', reps: lift.sets.at(-1)?.reps ?? '', bodyweight: lift.sets.at(-1)?.bodyweight ?? '' };
    setError('');
    setDraft((current) => current.map((item) => item.exerciseId === lift.exerciseId ? { ...item, sets: [...item.sets, set] } : item));
  }

  function removeSet(exerciseId: string, key: number) {
    setError('');
    setDraft((current) => current.map((lift) => lift.exerciseId === exerciseId
      ? { ...lift, sets: lift.sets.filter((set) => set.key !== key) } : lift).filter((lift) => lift.sets.length));
  }

  function chooseExercise(exerciseId: string) {
    if (draft.some((lift) => lift.exerciseId === exerciseId && lift.exerciseId !== picker.replace)) return;
    if (picker.replace) {
      const existing = draft.find(({ exerciseId }) => exerciseId === picker.replace);
      if (existing?.sets.some(({ pinMode }) => pinMode) && !supportsPinLevel(exerciseId, catalog.find(({ id }) => id === exerciseId))) {
        setError('Choose a machine that supports pin levels.');
        return;
      }
      setDraft((current) => current.map((lift) => lift.exerciseId === picker.replace ? { ...lift, exerciseId } : lift));
    } else {
      const set = makeSet();
      setDraft((current) => [...current, { exerciseId, sets: [set] }]);
    }
    setError('');
    Keyboard.dismiss();
    setStage('edit');
  }

  function openPicker(replace?: string) {
    setPicker({ replace });
    setQuery('');
    Keyboard.dismiss();
    setStage('exercise');
  }

  async function mutate(operation: () => Promise<unknown>, done: () => void) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      await operation();
      done();
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : '';
      setError(message.startsWith('This workout') ? message : 'Couldn’t update your workout. Try again.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  function save(done: () => void) {
    if (!original || !draft.length) return;
    const exercises: WorkoutExercise[] = [];
    for (const lift of draft) {
      const sets: WorkoutSet[] = [];
      for (const [index, set] of lift.sets.entries()) {
        try {
          const weight = exerciseLoad(lift.exerciseId) === 'reps-only' && !set.weight ? '0' : set.weight;
          const values = parseSetInput(weight, set.reps, set.warmup, set.bodyweight, unit, set.original, set.pinMode);
          sets.push({ ...values, ...(set.loggedAtMs === undefined ? {} : { loggedAtMs: set.loggedAtMs }),
            ...(set.routineSlot === undefined ? {} : { routineSlot: set.routineSlot }) });
        } catch {
          setError(`${exerciseName(lift.exerciseId, catalog)}, set ${index + 1}. Check ${set.pinMode ? 'pin level and reps' : 'weight, reps, and any bodyweight'}.`);
          return;
        }
      }
      exercises.push({ exerciseId: lift.exerciseId, sets });
    }
    void mutate(() => updateHistoryWorkout(session.id, exercises, original.exercises), done);
  }

  return (
    <MotionSheet onClose={onClose} busy={busy} compact={stage === 'menu' || stage === 'delete'} expanded={stage === 'edit' || stage === 'exercise' || stage === 'split'}>
      {(dismiss) => (
        <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.sheet, (stage === 'edit' || stage === 'exercise' || stage === 'split') && styles.full]}>
          <View style={styles.heading}>
            <View style={styles.titleGroup}>
              <Text accessibilityRole="header" style={styles.title}>{{ menu: 'Workout options', delete: 'Delete this workout?', edit: 'Edit workout', exercise: 'Choose exercise', split: 'Change workout split' }[stage]}</Text>
              {stage !== 'exercise' && <Text style={styles.muted}>{when}</Text>}
            </View>
            <MotionPressable accessibilityRole="button" accessibilityLabel={stage === 'exercise' ? 'Back to editing' : 'Close workout options'}
              disabled={busy} style={styles.iconButton} onPress={() => stage === 'exercise' ? setStage('edit') : dismiss()}>
              <MaterialCommunityIcons name={stage === 'exercise' ? 'arrow-left' : 'close'} size={22} color={colors.primary} accessible={false} />
            </MotionPressable>
          </View>

          {stage === 'menu' && (
            <Reveal change={stage} style={styles.menu}>
              <Button icon="pencil-outline" onPress={startEdit}>Edit workout</Button>
              <Button onPress={() => setStage('split')}>Change split</Button>
              <Button icon="trash-can-outline" tone="danger" onPress={() => setStage('delete')}>Delete workout</Button>
            </Reveal>
          )}

          {stage === 'split' && (
            <>
              {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
              <ScrollView contentContainerStyle={styles.editor}>
                <SplitChoices choice={session.split ?? null} disabled={busy} onChoose={(split) => {
                  void mutate(() => saveHistorySplit(session.id, split), () => dismiss(() => onChanged('saved')));
                }} />
              </ScrollView>
            </>
          )}

          {stage === 'delete' && (
            <Reveal change={stage} style={styles.menu}>
              <Text style={styles.body}>This permanently removes the session and its sets. Records, badges, and training days will update from your remaining workouts.</Text>
              {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
              <View style={styles.footer}>
                <Button disabled={busy} onPress={() => { setError(''); setStage('menu'); }}>Keep workout</Button>
                <Button disabled={busy} tone="danger" onPress={() => void mutate(() => deleteHistoryWorkout(session.id), () => dismiss(() => onChanged('deleted')))}>
                  {busy ? 'Deleting…' : 'Delete workout'}
                </Button>
              </View>
            </Reveal>
          )}

          {stage === 'edit' && (
            <>
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.editor}>
                {loading ? <ActivityIndicator accessibilityLabel="Loading workout" color={colors.primary} /> : !original ? (
                  <Button onPress={startEdit}>Retry loading workout</Button>
                ) : (
                  <>
                    {draft.map((lift) => {
                      const name = exerciseName(lift.exerciseId, catalog);
                      return (
                        <View key={lift.exerciseId} style={styles.lift}>
                          <View style={styles.liftHeading}>
                            <Text style={styles.liftName}>{name}</Text>
                            <Button compact label={`Swap ${name}`} disabled={busy} onPress={() => openPicker(lift.exerciseId)}>Swap</Button>
                          </View>
                          {lift.sets.map((set, index) => (
                            <View key={set.key} style={styles.set}>
                              <View style={styles.setHeading}>
                                <Text style={styles.muted}>Set {index + 1}</Text>
                                <MotionPressable accessibilityRole="switch" accessibilityLabel={`Warm-up, ${name} set ${index + 1}`}
                                  accessibilityState={{ checked: set.warmup, disabled: busy }} disabled={busy} onPress={() => editSet(lift.exerciseId, set.key, { warmup: !set.warmup })}
                                  style={[styles.warmup, set.warmup && styles.warmupActive]}>
                                  <MaterialCommunityIcons name={set.warmup ? 'checkbox-marked' : 'checkbox-blank-outline'} size={18} color={colors.primary} accessible={false} />
                                  <Text style={styles.buttonText}>Warm-up</Text>
                                </MotionPressable>
                                <MotionPressable accessibilityRole="button" accessibilityLabel={`Remove ${name} set ${index + 1}`}
                                  disabled={busy} onPress={() => removeSet(lift.exerciseId, set.key)} style={styles.iconButton}>
                                  <MaterialCommunityIcons name="close" size={19} color={colors.error} accessible={false} />
                                </MotionPressable>
                              </View>
                              <View style={styles.fields}>
                                <View style={styles.field}>
                                  <Text style={styles.muted}>{set.pinMode ? 'Pin level' : exerciseLoad(lift.exerciseId) === 'bodyweight-plus-added' ? `Added ${unit}` : exerciseLoad(lift.exerciseId) === 'per-hand' ? `Per hand (${unit})` : `Weight (${unit})`}</Text>
                                  <FocusInput focusColor={colors.primary} accessibilityLabel={`${name} set ${index + 1} ${set.pinMode ? 'pin level' : `weight in ${unit}`}`}
                                    value={set.weight} keyboardType={set.pinMode ? "number-pad" : "decimal-pad"} maxLength={12} editable={!busy}
                                    onChangeText={(weight) => editSet(lift.exerciseId, set.key, { weight })} style={styles.input} />
                                </View>
                                <View style={styles.field}>
                                  <Text style={styles.muted}>Reps</Text>
                                  <FocusInput focusColor={colors.primary} accessibilityLabel={`${name} set ${index + 1} reps`}
                                    value={set.reps} keyboardType="number-pad" maxLength={6} editable={!busy}
                                    onChangeText={(reps) => editSet(lift.exerciseId, set.key, { reps })} style={styles.input} />
                                </View>
                              </View>
                              {exerciseLoad(lift.exerciseId) === 'bodyweight-plus-added' && (
                                <View style={styles.field}>
                                  <Text style={styles.muted}>Bodyweight ({unit})</Text>
                                  <FocusInput focusColor={colors.primary} accessibilityLabel={`${name} set ${index + 1} bodyweight in ${unit}`}
                                    value={set.bodyweight} keyboardType="decimal-pad" maxLength={8} editable={!busy}
                                    onChangeText={(bodyweight) => editSet(lift.exerciseId, set.key, { bodyweight })} style={styles.input} />
                                </View>
                              )}
                            </View>
                          ))}
                          <Button icon="plus" label={`Add ${name} set`} disabled={busy} onPress={() => addSet(lift)}>Add set</Button>
                        </View>
                      );
                    })}
                    {!draft.length && <Text style={styles.body}>Add a set to keep this workout.</Text>}
                    <Button icon="plus" onPress={() => openPicker()} disabled={busy || draft.length >= catalog.length}>Add exercise</Button>
                  </>
                )}
              </ScrollView>
              {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
              <View style={styles.footer}>
                <Button disabled={busy} onPress={() => dismiss()}>Cancel</Button>
                <Button disabled={busy || !original || !draft.length} tone="primary"
                  onPress={() => save(() => dismiss(() => onChanged('saved')))}>
                  {busy ? 'Saving…' : 'Save changes'}
                </Button>
              </View>
            </>
          )}

          {stage === 'exercise' && (
            <>
              <FocusInput focusColor={colors.primary} accessibilityLabel="Search exercises" placeholder="Search exercises"
                value={query} onChangeText={setQuery} style={styles.input} />
              <FlatList keyboardShouldPersistTaps="handled" contentContainerStyle={styles.editor}
                data={catalog.filter(({ name }) => matchesExerciseSearch(name, query))}
                keyExtractor={({ id }) => id}
                renderItem={({ item: exercise }) => (
                  <View style={styles.exerciseOption}>
                    <ExerciseInfoButton exercise={exercise} onOpen={setDetails} />
                    <View style={styles.exerciseChoice}>
                      <Button disabled={draft.some((lift) => lift.exerciseId === exercise.id && lift.exerciseId !== picker.replace)}
                        onPress={() => chooseExercise(exercise.id)}>{exercise.name}</Button>
                    </View>
                  </View>
                )} />
            </>
          )}
          {details && <ExerciseDetails catalog={catalog} exercise={details} onClose={() => setDetails(undefined)} />}
        </SafeAreaView>
      )}
    </MotionSheet>
  );
}

function Button({ children, tone, icon, label, onPress, disabled, compact = false }: {
  children: ReactNode;
  tone?: 'primary' | 'danger';
  compact?: boolean;
  icon?: 'pencil-outline' | 'trash-can-outline' | 'plus';
  label?: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const foreground = tone === 'primary' ? colors.onPrimary : tone === 'danger' ? colors.error : colors.primary;
  return (
    <MotionPressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled}
      onPress={onPress} style={[styles.button, compact && styles.compactButton, tone === 'primary' && styles.primary, tone === 'danger' && styles.danger, disabled && styles.disabled]}>
      {!!icon && <MaterialCommunityIcons name={icon} size={20} color={foreground} accessible={false} />}
      <Text style={[styles.buttonText, { color: foreground }]}>{children}</Text>
    </MotionPressable>
  );
}

const useStyles = createThemedStyles(({ colors, depth }) => StyleSheet.create({
  exerciseOption: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  exerciseChoice: { flex: 1 },
  sheet: { padding: 16, gap: 12 },
  full: { flex: 1 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  titleGroup: { flexShrink: 1, gap: 4 },
  title: { color: colors.onSurface, fontWeight: '800', fontSize: 24 },
  muted: { color: colors.onSurfaceVariant, fontSize: 13 },
  body: { color: colors.onSurface, fontSize: 15, lineHeight: 22 },
  error: { color: colors.error, fontSize: 14, fontWeight: '700' },
  menu: { gap: 8 },
  editor: { gap: 12, paddingVertical: 4 },
  lift: { backgroundColor: colors.surfaceHigh, borderRadius: 18, padding: 10, gap: 8, boxShadow: depth.recessed },
  liftHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  liftName: { flexShrink: 1, color: colors.onSurface, fontSize: 16, fontWeight: '800' },
  set: { padding: 8, backgroundColor: colors.surfaceContainer, borderRadius: 14, gap: 3 },
  setHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4 },
  iconButton: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 18 },
  warmup: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 6, borderRadius: 14 },
  warmupActive: { backgroundColor: colors.secondaryContainer },
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  field: { flex: 1, minWidth: 85, gap: 4 },
  input: { minHeight: 48, color: colors.onSurface, backgroundColor: colors.surfaceHigh, paddingHorizontal: 10, fontSize: 16 },
  footer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { minHeight: 48, flexGrow: 1, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18, backgroundColor: colors.primaryContainer, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  compactButton: { flexGrow: 0 },
  buttonText: { color: colors.primary, flexShrink: 1, fontSize: 14, fontWeight: '800' },
  primary: { backgroundColor: colors.primary },
  danger: { backgroundColor: colors.surfaceHigh },
  disabled: { opacity: 0.4 },
}));
