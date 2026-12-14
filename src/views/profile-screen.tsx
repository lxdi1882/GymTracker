import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { useRef, useState } from 'react';
import { Image, Linking, StyleSheet, Text, View } from 'react-native';

import { type Exercise, exerciseName } from '../exercises';
import { Disclosure, FocusInput, MotionPressable, Reveal } from '../motion';
import { useWeightUnit } from '../weight-unit-context';
import { formatWeight, parseWeightInput, weightInput, type WeightUnit } from '../weight-units';
import { createThemedStyles, useTheme } from '../theme';
import { ageBands, checkInWeek, profileBioLimit, profileContext, type Comparison, type Profile, type ProfileAction } from '../training-profile';
import { describeBadgeTarget, describeWorkingSet, hasGymBenchmark, rankedLifts } from '../ranking/workout-results';
import type { loadTrainingProfile } from '../workout-storage';
import { coral, ink, mango, mint, SectionTitle } from './rhythm';
import { ProfileActivity, ProfileStats } from './profile-showcase';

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

export function EditProfile({ profile, onChange, onDone }: {
  profile: Profile; onChange: (action: ProfileAction) => Promise<void>; onDone: () => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const unit = useWeightUnit();
  const [name, setName] = useState(profile.name);
  const [bio, setBio] = useState(profile.bio ?? '');
  const [weight, setWeight] = useState(weightInput(profile.bodyweightKg, unit));
  const [photo, setPhoto] = useState(profile.photo);
  const [coverPhoto, setCoverPhoto] = useState(profile.coverPhoto);
  const [sex, setSex] = useState<Comparison['sex'] | undefined>(profile.comparison?.sex);
  const [ageBand, setAgeBand] = useState<Comparison['ageBand'] | undefined>(profile.comparison?.ageBand);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const busy = useRef(false);

  async function choosePhoto(kind: 'avatar' | 'cover') {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError('');
    try {
      const cover = kind === 'cover';
      const picked = await launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: !cover, aspect: [1, 1] });
      if (picked.canceled) return;
      const asset = picked.assets[0];
      const manipulator = ImageManipulator.manipulate(asset.uri);
      try {
        const size = cover ? 1200 : 256;
        if (asset.width >= asset.height) manipulator.resize({ width: Math.min(size, asset.width) });
        else manipulator.resize({ height: Math.min(size, asset.height) });
        const image = await manipulator.renderAsync();
        try {
          const saved = await image.saveAsync({ base64: true, format: SaveFormat.JPEG, compress: 0.8 });
          if (!saved.base64) throw new Error('Couldn’t read the selected photo.');
          const uri = `data:image/jpeg;base64,${saved.base64}`;
          if (cover) setCoverPhoto(uri);
          else setPhoto(uri);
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
      await onChange({ type: 'edit', name, bio, photo, coverPhoto: coverPhoto ?? null,
        bodyweightKg: weight.trim() ? parseBodyweight(weight, unit, profile.bodyweightKg) : undefined,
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
      {coverPhoto && <Image source={{ uri: coverPhoto }} style={styles.coverPreview} accessibilityLabel="Selected cover photo" />}
      <View style={styles.actions}>
        <Option label={coverPhoto ? 'Change cover photo' : 'Choose cover photo'} onPress={() => void choosePhoto('cover')} disabled={pending} />
        {coverPhoto && <Option label="Remove cover photo" onPress={() => setCoverPhoto(undefined)} disabled={pending} />}
      </View>
      {photo && <Image source={{ uri: photo }} style={styles.photo} accessibilityLabel="Selected profile photo" />}
      <View style={styles.actions}>
        <Option label="Choose profile photo" onPress={() => void choosePhoto('avatar')} disabled={pending} />
        {photo && <Option label="Remove photo" onPress={() => setPhoto(undefined)} disabled={pending} />}
      </View>
      <Text style={styles.body}>Name</Text>
      <FocusInput accessibilityLabel="Name" value={name} onChangeText={setName} maxLength={60} editable={!pending} focusColor={colors.primary} style={styles.input} />
      <Text style={styles.body}>Bio (optional)</Text>
      <FocusInput accessibilityLabel="Bio (optional)" value={bio} onChangeText={setBio} maxLength={profileBioLimit}
        editable={!pending} focusColor={colors.primary} style={styles.input} />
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

export function ProfileScreen({ profile, progress, catalog, onProgress, onRetry }: {
  profile?: Profile;
  progress?: Awaited<ReturnType<typeof loadTrainingProfile>> | null;
  catalog: Exercise[];
  onProgress: (id: string) => void;
  onRetry: () => void;
}) {
  const { colors, pop } = useTheme();
  const styles = useStyles();
  const unit = useWeightUnit();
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
      <ProfileStats summary={progress?.summary} />
      {progress && <ProfileActivity workoutsByDay={progress.summary.workoutsByDay} today={new Date()} />}
      <View style={pop ? styles.rankSection : styles.card}>
        {pop ? <SectionTitle icon="podium" color={mango}>Strength ranks</SectionTitle>
          : <Text accessibilityRole="header" style={styles.title}>Strength ranks</Text>}
        <Text style={styles.body}>Gold IV starts at the median. Diamond and above are strength milestones.</Text>
        <View style={styles.ranks}>
          {rankedLifts.map((id, index) => {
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
                  <View style={[styles.rankIcon, pop && { backgroundColor: [coral, mango, mint][index % 3], borderRadius: 24 }]} aria-hidden>
                    <MaterialCommunityIcons name={pop && badge ? 'medal' : 'dumbbell'} color={pop ? ink : colors.primary} size={20} accessible={false} />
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
    </View>
  );
}

const useStyles = createThemedStyles(({ display, colors, depth }) => StyleSheet.create({
  rankSection: { gap: 10 },
  sections: { gap: 19, paddingVertical: 4 },
  card: { borderRadius: 28, backgroundColor: colors.surfaceContainer, boxShadow: depth.compact, padding: 16, gap: 8 },
  title: { color: colors.onSurface, fontSize: 20, fontWeight: '800', ...display },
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
  photo: { width: 68, height: 68, borderRadius: 34 },
  coverPreview: { width: '100%', aspectRatio: 3, borderRadius: 16 },
  ranks: { gap: 8, paddingTop: 4 },
  rank: { borderRadius: 20, backgroundColor: colors.surfaceHigh, boxShadow: depth.compact },
  rankOpen: { boxShadow: depth.recessed },
  rankButton: { minHeight: 64, paddingVertical: 8, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rankIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: colors.surfaceContainer,
    boxShadow: depth.recessed, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  rankTitle: { color: colors.onSurface, fontSize: 16, fontWeight: '800', ...display },
  earnedRank: { color: colors.primary, fontWeight: '800' },
  rankDetails: { paddingHorizontal: 12, paddingBottom: 12, gap: 8 },
  historyLift: { minHeight: 48, justifyContent: 'center', paddingVertical: 8, paddingHorizontal: 12, gap: 4,
    backgroundColor: colors.surfaceContainer },
  source: { minHeight: 48, paddingHorizontal: 4, justifyContent: 'center' },
  linkText: { color: colors.primary, fontSize: 14, fontWeight: '700' },
}));
