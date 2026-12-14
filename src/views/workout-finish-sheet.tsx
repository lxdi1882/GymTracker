import Icon from '@expo/vector-icons/MaterialCommunityIcons';
import { Bounce, coral, ink, mango, mint, Stamp } from './rhythm';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FocusInput, MotionPressable, Reveal } from '../motion';
import { MotionSheet } from '../motion-sheet';
import type { WorkoutRating } from '../workout';
import { CheckInEmblem } from './check-in-motion';
import type { WorkoutFinishOptions } from '../routines';
import { createThemedStyles, useTheme } from '../theme';

export function WorkoutFinishSheet({ busy, canUpdate, onSave, onClose }: {
  busy: boolean;
  canUpdate: boolean;
  onSave: (options: WorkoutFinishOptions) => Promise<boolean | undefined> | undefined;
  onClose: () => void;
}) {
  const { colors, pop } = useTheme();
  const styles = useStyles();
  const [sleepRating, setSleepRating] = useState<WorkoutRating>();
  const [energyRating, setEnergyRating] = useState<WorkoutRating>();
  const [note, setNote] = useState('');
  const [updateRoutine, setUpdateRoutine] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <MotionSheet compact busy={busy} onClose={onClose}>
      {(dismiss) => (
        <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.content}>
          <View style={styles.heading}>
            {pop ? <Bounce><Stamp icon="flag-checkered" color={mango} size={50} turn={-10} /></Bounce>
              : <CheckInEmblem icon="weather-night-partly-cloudy" idle={!busy} />}
            <View style={styles.headingText}>
              <Text accessibilityRole="header" style={styles.title}>Finish workout?</Text>
              <Text style={styles.optional}>Check-in is optional</Text>
            </View>
          </View>
          <ScrollView style={styles.formScroll} contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
            <RatingGroup title="Last night’s sleep" labels={sleepLabels} value={sleepRating} onChange={setSleepRating} busy={busy} />
            <RatingGroup title="Energy when you started" labels={energyLabels} value={energyRating} onChange={setEnergyRating} busy={busy} />
            <Text style={styles.label}>Workout note (optional)</Text>
            <FocusInput accessibilityLabel="Workout note" focusColor={colors.primary} value={note} maxLength={1000}
              multiline onChangeText={setNote} editable={!busy} style={styles.input} />
            {canUpdate && (
              <MotionPressable accessibilityRole="switch" accessibilityState={{ checked: updateRoutine }}
                onPress={() => setUpdateRoutine(!updateRoutine)} disabled={busy}
                style={[styles.update, updateRoutine && styles.checked]}>
                <Text style={styles.label}>{updateRoutine ? '✓ Save changes to the routine' : 'Save changes to the routine'}</Text>
              </MotionPressable>
            )}
          </ScrollView>
          {failed && <Text accessibilityRole="alert" style={styles.error}>Couldn’t save the workout. Try again.</Text>}
          <View style={styles.actions}>
            <MotionPressable accessibilityRole="button" disabled={busy} onPress={() => dismiss()} style={styles.cancel}>
              <Text style={styles.label}>Keep training</Text>
            </MotionPressable>
            <MotionPressable accessibilityRole="button" disabled={busy} onPress={async () => {
              if (await onSave({ note, updateRoutine, sleepRating, energyRating })) onClose();
              else setFailed(true);
            }} style={styles.save}>
              <Text style={styles.saveText}>{busy ? 'Saving workout…' : 'Save workout'}</Text>
            </MotionPressable>
          </View>
        </SafeAreaView>
      )}
    </MotionSheet>
  );
}

const ratingValues = [1, 2, 3, 4, 5] as const;
const sleepLabels = ['Very poor', 'Poor', 'Okay', 'Good', 'Great'] as const;
const energyLabels = ['Very low', 'Low', 'Okay', 'High', 'Very high'] as const;

function RatingGroup({ title, labels, value, onChange, busy }: {
  title: string;
  labels: readonly [string, string, string, string, string];
  value?: WorkoutRating;
  onChange: (value?: WorkoutRating) => void;
  busy: boolean;
}) {
  const { colors, pop } = useTheme();
  const styles = useStyles();
  const sleep = labels === sleepLabels;
  return (
    <View style={styles.ratingCard}>
      <View style={styles.ratingHeading}>
        {pop && <Stamp icon={sleep ? 'weather-night' : 'lightning-bolt'} size={30} color={sleep ? mint : coral} />}
        <Text style={styles.ratingTitle}>{title}</Text>
        <Reveal change={value ?? 0} distance={3} springFade>
          <Text accessibilityLiveRegion="polite" style={styles.optional}>{value ? labels[value - 1] : '1 low · 5 high'}</Text>
        </Reveal>
      </View>
      <View style={styles.ratingRow}>
        {ratingValues.map((rating) => {
          const selected = rating === value;
          return <MotionPressable key={rating} accessibilityRole="button"
            accessibilityLabel={`${title}, ${rating} of 5, ${labels[rating - 1]}`}
            accessibilityState={{ selected, disabled: busy }} disabled={busy}
            pressCorners={[pop ? 30 : selected ? 24 : 12, 9]}
            style={[styles.rating, selected && styles.ratingSelected, pop && selected && { backgroundColor: sleep ? mint : coral }]}
            onPress={() => onChange(selected ? undefined : rating)}>
            <Reveal change={Number(selected)} distance={3} popIn={selected}>
              <View style={styles.face}>
                {pop && <Icon name={(['emoticon-cry-outline', 'emoticon-sad-outline', 'emoticon-neutral-outline',
                  'emoticon-happy-outline', 'emoticon-excited-outline'] as const)[rating - 1]}
                  color={selected ? ink : colors.onSurface} size={25} accessible={false} />}
                <Text style={[styles.ratingValue, selected && styles.saveText, pop && selected && { color: ink }]}>{rating}</Text>
              </View>
            </Reveal>
          </MotionPressable>;
        })}
      </View>
    </View>
  );
}

export function WorkoutDiscardSheet({ busy, onDiscard, onClose }: {
  busy: boolean;
  onDiscard: () => Promise<boolean>;
  onClose: () => void;
}) {
  const styles = useStyles();
  const [failed, setFailed] = useState(false);
  return (
    <MotionSheet compact busy={busy} onClose={onClose}>
      {(dismiss) => (
        <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.content}>
          <Text accessibilityRole="header" style={styles.title}>End without saving?</Text>
          <Text style={styles.description}>The sets you logged in this workout will be discarded.</Text>
          {failed && <Text accessibilityRole="alert" style={styles.error}>Couldn’t discard the workout. Try again.</Text>}
          <View style={styles.actions}>
            <MotionPressable accessibilityRole="button" disabled={busy} onPress={() => dismiss()} style={styles.cancel}>
              <Text style={styles.label}>Keep training</Text>
            </MotionPressable>
            <MotionPressable accessibilityRole="button" disabled={busy} onPress={async () => {
              setFailed(false);
              if (!(await onDiscard())) setFailed(true);
            }} style={styles.discard}>
              <Text style={styles.error}>{busy ? 'Discarding…' : 'Discard workout'}</Text>
            </MotionPressable>
          </View>
        </SafeAreaView>
      )}
    </MotionSheet>
  );
}

const useStyles = createThemedStyles(({ display, colors, pop }) => StyleSheet.create({
  content: { paddingHorizontal: 16, paddingVertical: 12, gap: 9 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headingText: { flex: 1 },
  optional: { color: colors.onSurfaceVariant, fontSize: 13 },
  formScroll: { flexGrow: 0, flexShrink: 1 },
  form: { gap: 9, paddingVertical: 2 },
  face: { alignItems: 'center', gap: 1 },
  ratingCard: { borderRadius: 20, backgroundColor: pop ? undefined : colors.surfaceHigh, padding: pop ? 0 : 8, gap: 8 },
  ratingHeading: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 5 },
  ratingTitle: { flexGrow: 1, flexShrink: 1, color: colors.onSurface, fontWeight: '800', fontSize: 14, ...display },
  ratingRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  rating: { flexGrow: 1, flexBasis: 48, minWidth: 48, minHeight: pop ? 64 : 48, justifyContent: 'center', alignItems: 'center', backgroundColor: pop ? colors.surfaceHigh : colors.surfaceContainer },
  ratingSelected: { backgroundColor: colors.primary },
  ratingValue: { color: colors.onSurface, fontSize: 16, fontWeight: '800' },
  title: { color: colors.onSurface, fontWeight: '900', fontSize: pop ? 26 : 22, ...display },
  description: { color: colors.onSurfaceVariant, fontSize: 15, lineHeight: 21 },
  label: { color: colors.primary, fontWeight: '700', fontSize: 14 },
  input: { borderRadius: 16, minHeight: 65, backgroundColor: colors.surfaceHigh, color: colors.onSurface, padding: 9, fontSize: 15, textAlignVertical: 'top' },
  update: { minHeight: 46, justifyContent: 'center', paddingHorizontal: 13, borderRadius: 22, backgroundColor: colors.surfaceHigh },
  checked: { backgroundColor: colors.primaryContainer },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  cancel: { flexGrow: 1, minHeight: 48, paddingHorizontal: 13, justifyContent: 'center', alignItems: 'center', borderRadius: 24, backgroundColor: colors.primaryContainer },
  save: { flexGrow: 1, minHeight: 48, paddingHorizontal: 13, justifyContent: 'center', alignItems: 'center', borderRadius: 24, backgroundColor: colors.primary },
  discard: { flexGrow: 1, minHeight: 48, paddingHorizontal: 13, justifyContent: 'center', alignItems: 'center', borderRadius: 24, backgroundColor: colors.surfaceHigh },
  saveText: { color: colors.onPrimary, fontWeight: '800', fontSize: 15, ...display },
  error: { color: colors.error, fontWeight: '700' },
}));
