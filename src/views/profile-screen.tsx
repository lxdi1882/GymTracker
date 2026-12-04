import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { useRef, useState } from 'react';
import { Image, Linking, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg';

import { type Exercise, exerciseName } from '../exercises';
import { dateForDay } from '../history';
import { Disclosure, FocusInput, MotionPressable, Reveal } from '../motion';
import { useWeightUnit } from '../weight-unit-context';
import { formatWeight, parseWeightInput, weightInput, type WeightUnit } from '../weight-units';
import { createThemedStyles, useTheme } from '../theme';
import { ageBands, checkInWeek, profileContext, type Comparison, type Profile, type ProfileAction } from '../training-profile';
import { describeBadgeTarget, describeWorkingSet, hasGymBenchmark, rankedLifts } from '../workout-results';
import type { loadTrainingProfile } from '../workout-storage';
import { HomeProfile } from './home-profile';

const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const axisWeight = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });

function parseBodyweight(value: string, unit: WeightUnit, originalKg?: number) {
  const kg = parseWeightInput(value, unit, originalKg);
  if (!Number.isFinite(kg) || kg <= 0) throw new Error(`Enter a positive bodyweight in ${unit}.`);
  return kg;
}

function Option({ label, onPress, disabled, selected, primary }: {
  label: string; onPress: () => void; disabled?: boolean; selected?: boolean; primary?: boolean;
}) {
  const styles = useStyles();
  return (
    <MotionPressable accessibilityRole="button" accessibilityState={{ selected, disabled }}
      disabled={disabled} onPress={onPress} pressCorners={[24, 16]}
      style={[styles.option, selected && styles.selected, primary && styles.primary, disabled && styles.disabled]}>
      <Text style={[styles.actionText, selected && styles.selectedText, primary && styles.primaryText]}>{label}</Text>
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
  if (!points.length) return <Text style={styles.body}>Save your bodyweight in Edit profile to start tracking it.</Text>;
  const first = points[0];
  const latest = points[points.length - 1];
  const latestDate = shortDate.format(dateForDay(latest.day));
  const summary = (
    <View style={styles.spread}>
      <Text style={styles.latestWeight}>{formatWeight(latest.kg, unit)}</Text>
      <Text style={styles.body}>Latest weigh-in · {latestDate}</Text>
    </View>
  );
  if (points.length === 1) return (
    <View style={styles.field}>
      {summary}
      <Text style={styles.body}>Your trend appears after a weigh-in on another day.</Text>
    </View>
  );

  const timestamps = points.map(({ day }) => Date.parse(day));
  const start = timestamps[0];
  const end = timestamps[timestamps.length - 1];
  const low = Math.min(...points.map(({ kg }) => kg));
  const high = Math.max(...points.map(({ kg }) => kg));
  const padding = Math.max(0.5, (high - low) * 0.12);
  const min = Math.max(0, low - padding);
  const max = high + padding;
  const left = 65;
  const right = 309;
  const top = 12;
  const bottom = 98;
  const marks = points.map(({ day, kg }, index) => ({
    day,
    x: left + (right - left) * (end > start ? (timestamps[index] - start) / (end - start) : index / (points.length - 1)),
    y: bottom - (bottom - top) * (kg - min) / (max - min),
  }));
  const trend = marks.map(({ x, y }, index) => `${index === 0 ? 'M' : 'L'}${x} ${y}`).join(' ');
  return (
    <View style={styles.field}>
      {summary}
      <View style={styles.chart} accessible accessibilityLabel={`Bodyweight history. ${points.map(({ day, kg }) => `${shortDate.format(dateForDay(day))}, ${formatWeight(kg, unit)}`).join('. ')}`}>
        <Svg viewBox="0 0 320 110" width="100%" height={110} aria-hidden>
          {[max, (min + max) / 2, min].map((kg, index) => {
            const y = top + (bottom - top) * index / 2;
            return (
              <G key={index}>
                <Line x1={left} x2={right} y1={y} y2={y} stroke={colors.outlineVariant} />
                <SvgText x={left - 8} y={y + 4} textAnchor="end" fontSize={12} fill={colors.onSurfaceVariant}>
                  {formatWeight(kg, unit, axisWeight)}
                </SvgText>
              </G>
            );
          })}
          <Path d={trend} stroke={colors.primary} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" fill="none" />
          {marks.map(({ day, x, y }) => <Circle key={day} cx={x} cy={y} r={day === latest.day ? 4.5 : 3} fill={colors.primary} />)}
        </Svg>
      </View>
      <View style={styles.spread} aria-hidden>
        <Text style={styles.body}>{shortDate.format(dateForDay(first.day))}</Text>
        <Text style={styles.body}>{latestDate}</Text>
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
    <Reveal change="edit-profile" distance={6} style={styles.card}>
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
      <Text style={styles.body}>Optional comparison group for strength ranks and muscle map</Text>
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
        <Option label="Save profile" onPress={save} disabled={pending} primary />
        <Option label="Cancel" onPress={onDone} disabled={pending} />
      </View>
    </Reveal>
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
  const [open, setOpen] = useState<(typeof rankedLifts)[number]>();
  if (!profile || progress === null) return (
    <View style={styles.card}>
      <Text accessibilityRole={progress === null ? 'alert' : undefined} style={styles.body}>
        {progress === null ? 'Couldn’t load your training profile.' : 'Opening your profile…'}
      </Text>
      <Option label="Retry profile" onPress={onRetry} />
    </View>
  );
  const context = profileContext(profile);

  return (
    <View style={styles.sections}>
      <HomeProfile profile={profile} training={progress?.training} onOpen={() => setEditing(true)} actionLabel="Edit profile" />
      {editing && <EditProfile profile={profile} onChange={onChange} onDone={() => setEditing(false)} />}
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>Strength ranks</Text>
        <Text style={styles.body}>Gold IV starts at the median. Diamond and above are strength milestones.</Text>
        <View style={styles.ranks}>
          {rankedLifts.map((id) => {
            const name = exerciseName(id, catalog);
            const badge = progress?.badges.find(({ exerciseId }) => exerciseId === id);
            const history = progress?.lifts.find(({ exerciseId }) => exerciseId === id);
            const expanded = open === id;
            const rank = badge?.name ?? 'Unranked';
            const next = badge && describeBadgeTarget(badge, unit);
            const cue = !progress ? 'Loading strength ranks…'
              : !context ? 'Add bodyweight and a comparison group to earn a rank.'
                : !hasGymBenchmark(id, context) ? 'No published benchmark for your comparison group.'
                  : 'Log a weighted working set of 1–10 reps to earn a rank.';
            return (
              <View key={id} style={[styles.rank, expanded && styles.rankOpen]}>
                <MotionPressable accessibilityRole="button" accessibilityLabel={`${name}, ${rank}`}
                  accessibilityState={{ expanded }} pressCorners={[20, 12]}
                  onPress={() => setOpen(expanded ? undefined : id)} style={styles.rankButton}>
                  <View style={styles.rankIcon} aria-hidden>
                    <MaterialCommunityIcons name="dumbbell" color={colors.primary} size={20} accessible={false} />
                  </View>
                  <View style={styles.copy}>
                    <Text style={styles.rankTitle}>{name}</Text>
                    <Text style={[styles.body, badge && styles.earnedRank]}>{rank}</Text>
                  </View>
                  <MaterialCommunityIcons name={expanded ? 'chevron-up' : 'chevron-down'}
                    color={colors.onSurfaceVariant} size={20} accessible={false} aria-hidden />
                </MotionPressable>
                <Disclosure open={expanded} spring>
                  <View style={styles.rankDetails}>
                    {badge?.set && <Text style={styles.body}>Ranked set · {describeWorkingSet(id, badge.set, unit)}</Text>}
                    {next && <Text style={styles.linkText}>{next}</Text>}
                    {!badge && <Text style={styles.body}>{cue}</Text>}
                    {history && (
                      <MotionPressable accessibilityRole="button" accessibilityLabel={`View ${name} history`}
                        onPress={() => onProgress(id)} pressCorners={[16, 10]} style={styles.historyLift}>
                        <Text style={styles.linkText}>View lift history</Text>
                        <Text style={styles.body}>{history.sessions} {history.sessions === 1 ? 'session' : 'sessions'}
                          {' · Best load '}{describeWorkingSet(id, history, unit)}{' · Most reps '}{history.bestReps}</Text>
                      </MotionPressable>
                    )}
                  </View>
                </Disclosure>
              </View>
            );
          })}
        </View>
        <MotionPressable accessibilityRole="link" onPress={() => void Linking.openURL('https://www.gymstreak.com/research/strength-standards')}
          style={styles.source}><Text style={styles.linkText}>GymStreak benchmark tables · CC BY 4.0</Text></MotionPressable>
      </View>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>Bodyweight history</Text>
        <BodyweightHistory weighIns={profile.weighIns} />
      </View>
    </View>
  );
}

const useStyles = createThemedStyles(({ colors, depth }) => StyleSheet.create({
  sections: { gap: 16, paddingVertical: 4 },
  card: { borderRadius: 28, backgroundColor: colors.surfaceContainer, boxShadow: depth.compact, padding: 16, gap: 8 },
  title: { color: colors.onSurface, fontSize: 20, fontWeight: '800' },
  body: { color: colors.onSurfaceVariant, fontSize: 14, lineHeight: 20, flexShrink: 1 },
  actions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  option: { backgroundColor: colors.primaryContainer, minHeight: 48, minWidth: 48, paddingHorizontal: 14, paddingVertical: 8,
    justifyContent: 'center', alignItems: 'center' },
  selected: { backgroundColor: colors.secondaryContainer },
  primary: { backgroundColor: colors.primary, boxShadow: depth.raised },
  disabled: { opacity: 0.6 },
  actionText: { color: colors.onPrimaryContainer, fontSize: 14, fontWeight: '800', textAlign: 'center' },
  selectedText: { color: colors.onSecondaryContainer },
  primaryText: { color: colors.onPrimary },
  field: { gap: 8 },
  input: { minHeight: 48, paddingHorizontal: 12, backgroundColor: colors.surface, boxShadow: depth.recessed,
    color: colors.onSurface, fontSize: 16 },
  error: { color: colors.error, fontSize: 14 },
  spread: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  latestWeight: { color: colors.onSurface, fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'] },
  photo: { width: 68, height: 68, borderRadius: 34 },
  chart: { borderRadius: 20, backgroundColor: colors.surface, boxShadow: depth.recessed, padding: 8 },
  ranks: { gap: 8, paddingTop: 4 },
  rank: { borderRadius: 20, backgroundColor: colors.surfaceHigh, boxShadow: depth.compact },
  rankOpen: { boxShadow: depth.recessed },
  rankButton: { minHeight: 64, paddingVertical: 8, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rankIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: colors.surfaceContainer,
    boxShadow: depth.recessed, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  rankTitle: { color: colors.onSurface, fontSize: 16, fontWeight: '800' },
  earnedRank: { color: colors.primary, fontWeight: '800' },
  rankDetails: { paddingHorizontal: 12, paddingBottom: 12, gap: 8 },
  historyLift: { minHeight: 48, justifyContent: 'center', paddingVertical: 8, paddingHorizontal: 12, gap: 4,
    backgroundColor: colors.surfaceContainer },
  source: { minHeight: 48, paddingHorizontal: 4, justifyContent: 'center' },
  linkText: { color: colors.primary, fontSize: 14, fontWeight: '700' },
}));
