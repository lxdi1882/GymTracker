import Icon from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MotionPressable, Reveal } from '../motion';
import { MotionSheet } from '../motion-sheet';
import type { Routine } from '../routines';
import { createThemedStyles, useTheme } from '../theme';
import type { WeeklyRoutine } from '../weekly-routine';
import { mint, Stamp } from './rhythm';

const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function WeeklyRoutineSheet({ week, routines, busy, onSave, onClose, onCreate }: {
  week: WeeklyRoutine;
  routines: Routine[];
  busy: boolean;
  onSave: (next: WeeklyRoutine) => Promise<boolean>;
  onClose: () => void;
  onCreate?: () => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [draft, setDraft] = useState(week);
  const [day, setDay] = useState<number>();
  const [failed, setFailed] = useState(false);
  const count = draft.filter(Boolean).length;
  const options = [...routines.map(({ id, name, lifts }) => ({ id, name, lifts: lifts.length })),
    { id: null, name: 'Rest', lifts: 0 }];
  return (
    <MotionSheet expanded busy={busy} onClose={onClose} onBack={day === undefined ? undefined : () => setDay(undefined)}>
      {dismiss => <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.page}>
        <View style={styles.header}>
          <Stamp icon="calendar-sync" color={mint} />
          <Text style={styles.title} accessibilityRole="header">{day === undefined ? 'Weekly routine' : weekdays[day]}</Text>
          <MotionPressable accessibilityRole="button" accessibilityLabel={day === undefined ? 'Close weekly routine' : 'Back to week'}
            disabled={busy} onPress={() => day === undefined ? dismiss() : setDay(undefined)} style={styles.close}>
            <Icon name={day === undefined ? 'close' : 'arrow-left'} color={colors.onSurface} size={24} />
          </MotionPressable>
        </View>
        {!routines.length ? <View style={styles.empty}>
          <Text style={styles.title}>Start with a day routine</Text>
          <Text style={styles.body}>Save a routine like Upper or Lower, then use it on as many days as you like.</Text>
          {onCreate && <MotionPressable accessibilityRole="button" onPress={() => dismiss(onCreate)} style={styles.save}>
            <Text style={styles.saveLabel}>Open routines</Text>
          </MotionPressable>}
        </View> : <>
          <Text style={styles.body}>{day !== undefined ? 'Choose a saved routine or rest.' : count
            ? `${count} training ${count === 1 ? 'day' : 'days'} · Repeats every week` : 'Tap a day to assign a routine. Your week repeats automatically.'}</Text>
          <ScrollView key={day ?? 'week'} style={styles.scroll}>
            <Reveal change={day ?? 'week'} distance={6} style={styles.list}>
              {day === undefined ? weekdays.map((name, i) => {
                const routine = routines.find(({ id }) => id === draft[i]);
                return <MotionPressable key={name} accessibilityRole="button" accessibilityLabel={name + ', ' + (routine?.name ?? 'Rest')}
                  disabled={busy} onPress={() => setDay(i)} style={[styles.row, routine && styles.scheduled]}>
                  <Text style={[styles.day, routine && styles.ink]}>{name}</Text>
                  <Text style={[styles.name, routine ? styles.ink : styles.body]}>{routine?.name ?? 'Rest'}</Text>
                  <Icon name="chevron-right" color={routine ? colors.onPrimaryContainer : colors.onSurfaceVariant} size={20} />
                </MotionPressable>;
              }) : options.map(({ id, name, lifts }) => (
                <MotionPressable key={id ?? 'rest'} accessibilityRole="button" accessibilityState={{ selected: draft[day] === id }}
                  onPress={() => { setDraft(draft.map((value, i) => i === day ? id : value)); setDay(undefined); }}
                  style={styles.row}>
                  <Icon name={id ? 'dumbbell' : 'moon-waning-crescent'} color={colors.primary} size={22} />
                  <View style={styles.name}>
                    <Text style={styles.day}>{name}</Text>
                    {!!lifts && <Text style={styles.body}>{lifts} {lifts === 1 ? 'exercise' : 'exercises'}</Text>}
                  </View>
                  {draft[day] === id && <Icon name="check" color={colors.primary} size={22} />}
                </MotionPressable>
              ))}
            </Reveal>
          </ScrollView>
          {failed && <Text accessibilityRole="alert" style={styles.body}>Couldn’t save this week. Try again.</Text>}
          {day === undefined && <MotionPressable accessibilityRole="button" disabled={busy} pressCorners={[28, 16]}
            onPress={async () => setFailed(!await onSave(draft))} style={styles.save}>
            <Text style={styles.saveLabel}>{count ? 'Save week' : week.some(Boolean) ? 'Clear schedule' : 'Done'}</Text>
          </MotionPressable>}
        </>}
      </SafeAreaView>}
    </MotionSheet>
  );
}

const useStyles = createThemedStyles(({ colors, display }) => StyleSheet.create({
  page: { flex: 1, paddingHorizontal: 20, paddingVertical: 16, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontSize: 24, fontWeight: '800', ...display, color: colors.onSurface, flexShrink: 1 },
  close: { minHeight: 48, width: 48, alignItems: 'center', justifyContent: 'center', marginStart: 'auto' },
  scroll: { flex: 1 },
  empty: { gap: 16, paddingVertical: 32 },
  list: { gap: 4, borderRadius: 24, overflow: 'hidden' },
  body: { color: colors.onSurfaceVariant, fontSize: 15, lineHeight: 21 },
  row: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 58, alignItems: 'center', borderRadius: 8, backgroundColor: colors.surfaceHigh },
  scheduled: { backgroundColor: colors.primaryContainer },
  day: { fontWeight: '700', ...display, fontSize: 16, color: colors.onSurface, flexShrink: 1 },
  name: { flex: 1, fontSize: 15, fontWeight: '700' },
  ink: { color: colors.onPrimaryContainer },
  save: { borderRadius: 28, minHeight: 56, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  saveLabel: { fontWeight: '800', ...display, fontSize: 18, color: colors.onPrimary },
}));
