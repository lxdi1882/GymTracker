import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { exerciseName, matchesExerciseSearch, type Exercise } from '../exercises';
import { FocusInput, MotionPressable, Reveal } from '../motion';
import { MotionSheet } from '../motion-sheet';
import type { Routine } from '../routines';
import { colors, depth } from '../theme';

export function RoutinePicker({ routines, catalog, busy, onStart, onSave, onEmpty, onClose }: {
  routines: Routine[];
  catalog: Exercise[];
  busy: boolean;
  onStart: (routine: Routine) => Promise<boolean>;
  onSave: (routine: Routine) => Promise<boolean>;
  onEmpty: () => void;
  onClose: () => void;
}) {
  const [editing, setEditing] = useState<Routine>();
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const matches = editing ? catalog.filter(({ id, name }) =>
    !editing.lifts.some(({ exerciseId }) => exerciseId === id)
    && matchesExerciseSearch(name, query)) : [];

  return (
    <MotionSheet expanded busy={busy} onClose={onClose}>
      {(dismiss) => (
        <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.sheet}>
          <View style={styles.row}>
            <Text accessibilityRole="header" style={styles.title}>{editing ? 'Edit routine' : 'Start workout'}</Text>
            <MotionPressable accessibilityRole="button" accessibilityLabel={editing ? 'Back to routines' : 'Close routines'}
              style={styles.icon} disabled={busy} onPress={() => {
                if (editing) { setEditing(undefined); setError(''); }
                else dismiss();
              }}>
              <MaterialCommunityIcons name={editing ? 'arrow-left' : 'close'} color={colors.primary} size={23} accessible={false} />
            </MotionPressable>
          </View>
          {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.list}>
            {editing ? (
              <>
                <Text style={styles.label}>Routine name</Text>
                <FocusInput accessibilityLabel="Routine name" focusColor={colors.primary} value={editing.name} maxLength={60}
                  onChangeText={(name) => setEditing({ ...editing, name })} style={styles.input} />
                {editing.lifts.map(({ exerciseId, setCount }, index) => {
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
                    </Reveal>
                  );
                })}
                <FocusInput accessibilityLabel="Find an exercise to add" focusColor={colors.primary} placeholder="Find an exercise"
                  placeholderTextColor={colors.onSurfaceVariant} value={query} onChangeText={setQuery} style={styles.input} />
                {matches.map(({ id, name }) => (
                  <MotionPressable key={id} accessibilityRole="button" accessibilityLabel={`Add ${name} to routine`}
                    onPress={() => {
                      setEditing({ ...editing, lifts: [...editing.lifts, { exerciseId: id, setCount: 2 }] });
                      setQuery('');
                    }} style={[styles.row, styles.option]}>
                    <Text style={styles.lift}>{name}</Text>
                    <MaterialCommunityIcons name="plus" size={21} color={colors.primary} accessible={false} />
                  </MotionPressable>
                ))}
              </>
            ) : (
              <>
                {routines.map((routine) => (
                  <View key={routine.id} style={[styles.tile, styles.row]}>
                    <MotionPressable accessibilityRole="button" accessibilityLabel={`Start ${routine.name}`} disabled={busy}
                      onPress={async () => { if (await onStart(routine) === false) setError('Couldn’t start the routine.'); }} style={styles.start}>
                      <Text style={styles.lift}>{routine.name}</Text>
                      <Text style={styles.label}>{routine.lifts.length} {routine.lifts.length === 1 ? 'exercise' : 'exercises'}</Text>
                    </MotionPressable>
                    <MotionPressable accessibilityRole="button" accessibilityLabel={`Edit ${routine.name}`} disabled={busy}
                      onPress={() => { setEditing(routine); setQuery(''); setError(''); }} style={styles.icon}>
                      <MaterialCommunityIcons name="pencil-outline" size={21} color={colors.primary} accessible={false} />
                    </MotionPressable>
                  </View>
                ))}
                <MotionPressable accessibilityRole="button" style={styles.secondary}
                  disabled={busy} onPress={() => { setEditing({ id: `routine-${Date.now()}-${Math.random().toString(36).slice(2)}`, name: '', lifts: [] }); setQuery(''); setError(''); }}>
                  <Text style={styles.lift}>New routine</Text>
                </MotionPressable>
                <MotionPressable accessibilityRole="button" disabled={busy} onPress={() => dismiss(onEmpty)} style={styles.secondary}>
                  <Text style={styles.label}>Start empty workout</Text>
                </MotionPressable>
              </>
            )}
          </ScrollView>
          {editing && (
            <MotionPressable accessibilityRole="button" disabled={busy || !editing.name.trim() || !editing.lifts.length}
              onPress={async () => {
                if (await onSave({ ...editing, name: editing.name.trim() })) setEditing(undefined);
                else setError('Couldn’t save the routine.');
              }} style={[styles.primary, (!editing.name.trim() || !editing.lifts.length) && styles.inactive]}>
              <Text style={styles.primaryText}>Save routine</Text>
            </MotionPressable>
          )}
        </SafeAreaView>
      )}
    </MotionSheet>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, paddingHorizontal: 16, paddingVertical: 10, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  inline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 },
  title: { color: colors.onSurface, fontSize: 25, fontWeight: '900', flexShrink: 1 },
  icon: { width: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 20 },
  list: { gap: 8, paddingBottom: 12 },
  tile: { borderRadius: 22, backgroundColor: colors.primaryContainer, paddingHorizontal: 12, paddingVertical: 6 },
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
});
