import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { useRef, useState } from 'react';
import { Image, Linking, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';

import { type Exercise, exerciseLoad, exerciseName } from '../exercises';
import { dateForDay } from '../history';
import { Disclosure, FocusInput, MotionPressable } from '../motion';
import { useWeightUnit } from '../weight-unit-context';
import { formatWeight, parseWeightInput, weightInput, type WeightUnit } from '../weight-units';
import { createThemedStyles, useTheme } from '../theme';
import { ageBands, checkInWeek, profileContext, type Comparison, type Profile, type ProfileAction } from '../training-profile';
import { badgeLifts, describeBadgeTarget, describeWorkingSet, groupBadges, hasGymBenchmark, muscleGroups } from '../workout-results';
import type { loadTrainingProfile } from '../workout-storage';
import { HomeProfile } from './home-profile';

const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });

function parseBodyweight(value: string, unit: WeightUnit, originalKg?: number) {
  const kg = parseWeightInput(value, unit, originalKg);
  if (!Number.isFinite(kg) || kg <= 0) throw new Error(`Enter a positive bodyweight in ${unit}.`);
  return kg;
}

function Option({ label, onPress, disabled, selected }: {
  label: string; onPress: () => void; disabled?: boolean; selected?: boolean;
}) {
  const styles = useStyles();
  return (
    <MotionPressable accessibilityRole="button" accessibilityState={selected === undefined ? undefined : { selected }}
      disabled={disabled} onPress={onPress} pressCorners={[18, 13]} style={[styles.option, selected && styles.selected, disabled && styles.disabled]}>
      <Text style={styles.actionText}>{label}</Text>
    </MotionPressable>
  );
}

export function WeeklyCheckIn({ profile, onChange }: { profile: Profile; onChange: (action: ProfileAction) => Promise<void> }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const unit = useWeightUnit();
  const [editing, setEditing] = useState(false);
  const [input, setInput] = useState({ value: '', unit });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const saving = useRef(false);
  if (!profile.bodyweightKg || profile.checkedWeek === checkInWeek(new Date())) return null;

  const enteredKg = parseWeightInput(input.value, input.unit, profile.bodyweightKg);
  const value = input.unit === unit || !Number.isFinite(enteredKg) ? input.value : weightInput(enteredKg, unit);

  async function submit(type: 'same' | 'skip' | 'weigh') {
    if (saving.current) return;
    saving.current = true;
    setPending(true);
    setError('');
    try {
      await onChange(type === 'weigh' ? { type, kg: parseBodyweight(input.value, input.unit, profile.bodyweightKg) } : { type });
      setEditing(false);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Couldn’t save your check-in.');
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>Still {formatWeight(profile.bodyweightKg, unit)}?</Text>
      {editing && (
        <View style={styles.field}>
          <Text style={styles.body}>Bodyweight ({unit})</Text>
          <FocusInput accessibilityLabel={`Check-in bodyweight (${unit})`} value={value} onChangeText={(value) => setInput({ value, unit })} keyboardType="decimal-pad"
            focusColor={colors.primary} editable={!pending} style={styles.input} />
        </View>
      )}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <View style={styles.actions}>
        {editing ? <>
          <Option label="Save weight" disabled={pending} onPress={() => void submit('weigh')} />
          <Option label="Cancel" disabled={pending} onPress={() => { setEditing(false); setError(''); }} />
        </> : <>
          <Option label="Same" disabled={pending} onPress={() => void submit('same')} />
          <Option label="Update" disabled={pending} onPress={() => { setInput({ value: weightInput(profile.bodyweightKg, unit), unit }); setEditing(true); }} />
          <Option label="Skip this week" disabled={pending} onPress={() => void submit('skip')} />
        </>}
      </View>
    </View>
  );
}

function BodyweightHistory({ weighIns }: Pick<Profile, 'weighIns'>) {
  const { colors } = useTheme();
  const styles = useStyles();
  const unit = useWeightUnit();
  const points = [...weighIns].sort((left, right) => left.day.localeCompare(right.day)).slice(-26);
  if (!points.length) return <Text style={styles.body}>Your confirmed weigh-ins will appear here.</Text>;
  const timestamps = points.map(({ day }) => Date.parse(day));
  const start = timestamps[0];
  const end = timestamps.at(-1)!;
  const low = Math.min(...points.map(({ kg }) => kg));
  const high = Math.max(...points.map(({ kg }) => kg));
  const marks = points.map(({ day, kg }, index) => ({
    day, kg,
    x: end === start ? 160 : 12 + 296 * (timestamps[index] - start) / (end - start),
    y: high === low ? 48 : 84 - 72 * (kg - low) / (high - low),
  }));
  return (
    <View style={styles.field}>
      <View accessible accessibilityLabel={`Bodyweight history. ${points.map(({ day, kg }) => `${shortDate.format(dateForDay(day))}, ${formatWeight(kg, unit)}`).join('. ')}`}>
        <Svg viewBox="0 0 320 96" width="100%" height={96} aria-hidden>
          {[12, 48, 84].map((y) => <Line key={y} x1={12} x2={308} y1={y} y2={y} stroke={colors.outlineVariant} />)}
          {marks.map(({ day, x, y }) => <Circle key={day} cx={x} cy={y} r={4} fill={colors.primary} />)}
        </Svg>
      </View>
      <View style={styles.spread} aria-hidden>
        <Text style={styles.body}>{shortDate.format(dateForDay(points[0].day))}</Text>
        <Text style={styles.body}>Latest · {formatWeight(points.at(-1)!.kg, unit)}</Text>
      </View>
    </View>
  );
}

function EditProfile({ profile, onChange, onDone }: {
  profile: Profile; onChange: (action: ProfileAction) => Promise<void>; onDone: () => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const unit = useWeightUnit();
  const [name, setName] = useState(profile.name);
  const [weight, setWeight] = useState(weightInput(profile.bodyweightKg, unit));
  const [photo, setPhoto] = useState(profile.photo);
  const [sex, setSex] = useState<Comparison['sex'] | undefined>(profile.comparison?.sex);
  const [ageBand, setAgeBand] = useState<Comparison['ageBand'] | undefined>(profile.comparison?.ageBand);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const busy = useRef(false);

  async function choosePhoto() {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError('');
    try {
      const picked = await launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1] });
      if (picked.canceled) return;
      const asset = picked.assets[0];
      const manipulator = ImageManipulator.manipulate(asset.uri);
      try {
        if (asset.width >= asset.height) manipulator.resize({ width: 256 });
        else manipulator.resize({ height: 256 });
        const image = await manipulator.renderAsync();
        try {
          const saved = await image.saveAsync({ base64: true, format: SaveFormat.JPEG, compress: 0.8 });
          if (!saved.base64) throw new Error('Couldn’t read the selected photo.');
          setPhoto(`data:image/jpeg;base64,${saved.base64}`);
        } finally {
          image.release();
        }
      } finally {
        manipulator.release();
      }
    } catch {
      setError('Couldn’t open that photo. Choose another image.');
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  async function save() {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError('');
    try {
      if ((sex && !ageBand) || (!sex && ageBand)) throw new Error('Select both a comparison group and an age range.');
      await onChange({ type: 'edit', name, photo, bodyweightKg: weight.trim() ? parseBodyweight(weight, unit, profile.bodyweightKg) : undefined,
        comparison: sex && ageBand ? { sex, ageBand } : undefined });
      onDone();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Couldn’t save your profile.');
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>Edit profile</Text>
      {photo && <Image source={{ uri: photo }} style={styles.photo} accessibilityLabel="Selected profile photo" />}
      <View style={styles.actions}>
        <Option label="Choose local photo" onPress={choosePhoto} disabled={pending} />
        {photo && <Option label="Remove photo" onPress={() => setPhoto(undefined)} disabled={pending} />}
      </View>
      <Text style={styles.body}>Name</Text>
      <FocusInput accessibilityLabel="Name" value={name} onChangeText={setName} maxLength={60} editable={!pending} focusColor={colors.primary} style={styles.input} />
      <Text style={styles.body}>Bodyweight ({unit})</Text>
      <FocusInput accessibilityLabel={`Profile bodyweight (${unit})`} value={weight} onChangeText={setWeight} editable={!pending}
        keyboardType="decimal-pad" focusColor={colors.primary} style={styles.input} />
      <Text style={styles.body}>Optional comparison group for strength badges</Text>
      <View style={styles.actions}>
        {(['female', 'male'] as const).map((group) => <Option key={group} label={group === 'female' ? 'Female' : 'Male'}
          selected={sex === group} disabled={pending} onPress={() => setSex(group)} />)}
        <Option label="Clear group" disabled={pending} onPress={() => { setSex(undefined); setAgeBand(undefined); }} />
      </View>
      <Text style={styles.body}>Age range</Text>
      <View style={styles.actions}>
        {ageBands.map((band) => <Option key={band} label={band} selected={ageBand === band} disabled={pending} onPress={() => setAgeBand(band)} />)}
      </View>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <View style={styles.actions}>
        <Option label="Save profile" onPress={save} disabled={pending} />
        <Option label="Cancel" onPress={onDone} disabled={pending} />
      </View>
    </View>
  );
}

export function ProfileScreen({ profile, progress, catalog, onChange, onProgress, onRetry }: {
  profile?: Profile;
  progress?: Awaited<ReturnType<typeof loadTrainingProfile>> | null;
  catalog: Exercise[];
  onChange: (action: ProfileAction) => Promise<void>;
  onProgress: (id: string) => void;
  onRetry: () => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const unit = useWeightUnit();
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState<string>();
  if (!profile || progress === null) return <View style={styles.card}>
    <Text style={styles.body}>{progress === null ? 'Couldn’t load your training profile.' : 'Opening your profile…'}</Text>
    <Option label="Retry profile" onPress={onRetry} />
  </View>;
  const context = profileContext(profile);

  return (
    <View style={styles.sections}>
      <HomeProfile profile={profile} training={progress?.training} onOpen={() => setEditing(true)} actionLabel="Edit profile" />
      {editing && <EditProfile profile={profile} onChange={onChange} onDone={() => setEditing(false)} />}
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>Muscle-group badges</Text>
        <Text style={styles.body}>Gold starts at the median for the lift and bodyweight group.</Text>
        {muscleGroups.map((group) => {
          const eligible = badgeLifts(group);
          const badges = groupBadges(group, progress?.badges ?? []);
          const leader = badges[0];
          const legacy = groupBadges(group, progress?.legacyBadges ?? [])[0];
          const next = leader && describeBadgeTarget(leader, unit);
          const history = (progress?.lifts ?? []).filter(({ exerciseId }) => eligible.includes(exerciseId)
            || catalog.some(({ id, muscleGroup }) => id === exerciseId && muscleGroup.toLowerCase() === group.toLowerCase()));
          const supported = eligible.filter((id) => hasGymBenchmark(id, context)).map((id) => exerciseName(id, catalog)).join(' or ');
          const cue = eligible.length === 0 ? 'Published benchmarks are unavailable for this group.'
            : !context ? 'Add bodyweight and a comparison group to earn a badge.'
              : !supported ? 'No published benchmark for your group.'
              : `Badge lifts include ${supported}. Estimates use logged working sets of up to 10 reps.`;
          return (
            <View key={group} style={styles.group}>
              <MotionPressable accessibilityRole="button" accessibilityState={{ expanded: open === group }}
                onPress={() => setOpen(open === group ? undefined : group)} style={styles.groupButton}>
                <View style={styles.copy}>
                  <Text style={styles.groupTitle}>{group} · {leader?.name ?? (legacy ? `Legacy ${legacy.name}` : 'Unranked')}</Text>
                  <Text style={styles.body}>{leader
                    ? `${exerciseName(leader.exerciseId, catalog)}${leader.set ? ` · ${describeWorkingSet(leader.exerciseId, leader.set, unit)}` : ''}`
                    : cue}</Text>
                  {next && <Text style={styles.actionText}>{next}</Text>}
                </View>
                <MaterialCommunityIcons name={open === group ? 'chevron-up' : 'chevron-down'} color={colors.primary} size={20} accessible={false} />
              </MotionPressable>
              <Disclosure open={open === group}>
                <View style={styles.field}>
                  {legacy && <Text style={styles.body}>Legacy rank · {legacy.name} · {exerciseName(legacy.exerciseId, catalog)}</Text>}
                  {history.length ? history.map(({ exerciseId, sessions, weightKg, reps, bestReps, pinLevel }) => {
                    const load = exerciseLoad(exerciseId);
                    const division = badges.find((badge) => badge.exerciseId === exerciseId)?.name;
                    const best = pinLevel !== undefined ? `Pin ${pinLevel} × ${reps} reps` : weightKg > 0 ? `${formatWeight(weightKg, unit)}${load === 'per-hand' ? ' each' : load === 'bodyweight-plus-added' ? ' added' : ''} × ${reps}` : `${reps} reps`;
                    return <MotionPressable key={exerciseId} accessibilityRole="button" onPress={() => onProgress(exerciseId)} style={styles.historyLift}>
                      <Text style={styles.groupTitle}>{exerciseName(exerciseId, catalog)}{division ? ` · ${division}` : ''}</Text>
                      <Text style={styles.body}>{sessions} {sessions === 1 ? 'session' : 'sessions'} · Best load {best} · Most reps in a set {bestReps}</Text>
                    </MotionPressable>;
                  }) : <Text style={styles.body}>Working sets you log for this group will appear here.</Text>}
                </View>
              </Disclosure>
            </View>
          );
        })}
        <MotionPressable accessibilityRole="link" onPress={() => void Linking.openURL('https://www.gymstreak.com/research/strength-standards')}
          style={styles.groupButton}><Text style={styles.actionText}>GymStreak benchmark tables · CC BY 4.0</Text></MotionPressable>
      </View>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>Bodyweight history</Text>
        <BodyweightHistory weighIns={profile.weighIns} />
      </View>
    </View>
  );
}

const useStyles = createThemedStyles(({ colors, depth }) => StyleSheet.create({
  sections: { gap: 12 },
  card: { borderRadius: 24, backgroundColor: colors.surfaceHigh, boxShadow: depth.recessed, padding: 14, gap: 9 },
  title: { color: colors.onSurface, fontSize: 19, fontWeight: '800' },
  body: { color: colors.onSurfaceVariant, fontSize: 14, lineHeight: 20, flexShrink: 1 },
  actions: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  option: { backgroundColor: colors.primaryContainer, minHeight: 48, minWidth: 48, paddingHorizontal: 12, justifyContent: 'center', alignItems: 'center' },
  selected: { backgroundColor: colors.secondaryContainer },
  disabled: { opacity: 0.6 },
  actionText: { color: colors.onPrimaryContainer, fontSize: 14, fontWeight: '800' },
  field: { gap: 5 },
  input: { minHeight: 48, paddingHorizontal: 12, backgroundColor: colors.surface, color: colors.onSurface, fontSize: 16 },
  error: { color: colors.error, fontSize: 14 },
  spread: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 7 },
  photo: { width: 68, height: 68, borderRadius: 34 },
  group: { borderRadius: 16, backgroundColor: colors.surface, paddingHorizontal: 10 },
  groupButton: { minHeight: 54, paddingVertical: 7, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  copy: { flex: 1, gap: 3 },
  groupTitle: { color: colors.onSurface, fontSize: 16, fontWeight: '800' },
  historyLift: { minHeight: 48, paddingVertical: 7, gap: 3 },
}));
