import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { useRef, useState } from 'react';
import { Image, Linking, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import { type Exercise, exerciseName } from '../exercises';
import { FocusInput, MotionPressable, Reveal } from '../motion';
import { useWeightUnit } from '../weight-unit-context';
import { formatWeight, parseWeightInput, weightInput, type WeightUnit } from '../weight-units';
import { createThemedStyles, useTheme } from '../theme';
import { ageBands, checkInWeek, profileBioLimit, profileContext, type Comparison, type Profile, type ProfileAction } from '../training-profile';
import { describeWorkingSet, hasGymBenchmark, rankedLifts } from '../ranking/workout-results';
import type { loadTrainingProfile } from '../workout-storage';
import { Bounce, bold, medium, mint, paper } from './rhythm';
import { RankCrest } from './rank-crest';
import { useAppSound } from '../app-sounds';
import { ProfileActivity, ProfileHero } from './profile-showcase';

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

export function ProfileScreen({ profile, profileFailed, progress, catalog, onProgress, onRetry, onActivity, today, topInset, onSettings, onLayout }: {
  topInset: number; onSettings: () => void; onLayout: (event: LayoutChangeEvent) => void;
  onActivity: () => void;
  today: string;
  profile?: Profile;
  profileFailed: boolean;
  progress?: Awaited<ReturnType<typeof loadTrainingProfile>> | null;
  catalog: Exercise[];
  onProgress: (id: string) => void;
  onRetry: () => void;
}) {
  const play = useAppSound();
  const { colors } = useTheme();
  const styles = useStyles();
  const unit = useWeightUnit();
  const [selected, setSelected] = useState<(typeof rankedLifts)[number]>();
  if (!profile) return (
    <View style={[styles.card, { marginTop: topInset + 16, marginHorizontal: 16 }]}>
      <Text accessibilityRole={profileFailed ? 'alert' : undefined} style={styles.body}>
        {profileFailed ? 'Couldn’t load your profile.' : 'Opening your profile…'}
      </Text>
      {profileFailed && <Option label="Retry profile" onPress={onRetry} />}
      <Option label="Settings" onPress={onSettings} />
    </View>
  );
  const context = profileContext(profile);
  const strongest = progress?.badges.reduce<typeof progress.badges[number] | undefined>((best, badge) =>
    !best || badge.index > best.index ? badge : best, undefined);
  const id = selected ?? strongest?.exerciseId ?? rankedLifts[0];
  const badge = progress?.badges.find(item => item.exerciseId === id);
  const history = progress?.lifts.find(item => item.exerciseId === id);
  const cue = !progress ? 'Loading strength ranks…'
    : !context ? 'Add your bodyweight and comparison group in Edit profile to unlock ranks.'
      : !hasGymBenchmark(id, context) ? 'No benchmark for this comparison group.'
        : 'Log a weighted working set of 1–10 reps to earn a rank.';
  return (
    <>
      <ProfileHero profile={profile} summary={progress?.summary} training={progress?.training}
        topInset={topInset} onLayout={onLayout} onSettings={onSettings}
        spotlight={<Reveal change={id} style={styles.showcase}>
          <Bounce key={id + badge?.name} tilt={-9} style={styles.crest}><RankCrest index={badge?.index} /></Bounce>
          <Text style={styles.rankTitle} accessibilityLiveRegion="polite">{badge?.name ?? 'Unranked'}</Text>
          <Text style={styles.rankCopy}>{exerciseName(id, catalog)}{badge?.set ? ' · ' + describeWorkingSet(id, badge.set, unit) : ''}</Text>
        </Reveal>}
        switcher={
        <View style={styles.ranks} accessibilityRole="tablist" accessibilityLabel="Ranked lifts">
          {rankedLifts.map((lift, i) => {
            const active = id === lift;
            const placement = progress?.badges.find(item => item.exerciseId === lift);
            const rank = placement?.name ?? 'Unranked';
            return <MotionPressable key={lift} accessibilityRole="tab" accessibilityState={{ selected: active }}
              accessibilityLabel={exerciseName(lift, catalog) + ', ' + rank}
              onPress={() => { if (!active) { play('step'); setSelected(lift); } }}
              pressCorners={[18, 12]} style={[styles.rankButton, active && styles.selectedLift]}>
              <Text style={[styles.liftName, active && styles.activeText]}>{['Deadlift', 'Bench', 'Squat'][i]}</Text>
              <View style={styles.miniCrest}><RankCrest index={placement?.index} /></View>
              <Text style={[styles.division, active && styles.activeText]}>{rank}</Text>
            </MotionPressable>;
          })}
        </View>} />
      <View style={styles.sections}>
        {progress === null ? <View style={styles.card}>
          <Text accessibilityRole="alert" style={styles.body}>Couldn’t load your training history.</Text>
          <Option label="Retry profile" onPress={onRetry} />
        </View> : <View style={styles.target}>
          <View style={styles.copy}>
            <Text style={styles.title}>{badge?.next ? 'Next rank · ' + badge.next.name : badge ? 'Top division' : 'First rank · ' + exerciseName(id, catalog)}</Text>
            <Text style={styles.body}>{badge?.next ? describeWorkingSet(id, badge.next, unit) : badge ? 'Highest division reached' : cue}</Text>
          </View>
          {history && <MotionPressable accessibilityRole="button" accessibilityLabel={'View ' + exerciseName(id, catalog) + ' graph'}
            style={styles.historyLift} onPress={() => onProgress(id)}>
            <Text style={styles.linkText}>View graph</Text>
            <MaterialCommunityIcons name="arrow-top-right" color={colors.primary} size={17} />
          </MotionPressable>}
        </View>}
      {progress && <ProfileActivity workoutsByDay={progress.summary.workoutsByDay} today={today} onOpen={onActivity} />}
      <View>
        <Text style={styles.body}>Gold IV starts at the median. Diamond and above are strength milestones.</Text>
        <MotionPressable accessibilityRole="link" onPress={() => void Linking.openURL('https://www.gymstreak.com/research/strength-standards')}
          style={styles.source}><Text style={styles.linkText}>GymStreak benchmark tables · CC BY 4.0</Text></MotionPressable>
      </View>
    </View>
    </>
  );
}

const useStyles = createThemedStyles(({ display, colors, depth }) => StyleSheet.create({
  sections: { gap: 16, paddingHorizontal: 20 },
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
  target: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  copy: { flexGrow: 1, flexBasis: 160, gap: 4 },
  historyLift: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 4 },
  showcase: { alignItems: 'center', gap: 2 },
  crest: { width: '100%', maxWidth: 248 },
  rankTitle: { ...bold, color: paper, fontSize: 30, letterSpacing: -1, textAlign: 'center' },
  rankCopy: { ...medium, fontSize: 14, color: paper, textAlign: 'center' },
  ranks: { flexDirection: 'row', gap: 5, flexWrap: 'wrap' },
  rankButton: { flex: 1, minWidth: 78, alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 6, borderBottomWidth: 3, borderBottomColor: 'transparent' },
  miniCrest: { width: 62 },
  selectedLift: { borderBottomColor: mint },
  liftName: { ...bold, fontSize: 15, color: paper, textAlign: 'center' },
  division: { ...medium, fontSize: 13, color: paper, textAlign: 'center' },
  activeText: { color: mint },
  source: { minHeight: 48, paddingHorizontal: 4, justifyContent: 'center' },
  linkText: { color: colors.primary, fontSize: 14, fontWeight: '700' },
}));
