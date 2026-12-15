import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Fragment, useLayoutEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { themeChoices, type ThemeChoice, type WorkoutHeatmapFullColorSets } from '../app-preferences';
import { exerciseArtwork, repDbCredit } from '../exercise-artwork';
import instructions from '../exercise-instructions.json';
import { exerciseName } from '../exercises';
import { Disclosure, MotionPressable } from '../motion';
import { createThemedStyles, themes, useTheme } from '../theme';
import type { Muscle, PlanContext } from '../training-plan';
import type { Profile, ProfileAction } from '../training-profile';
import type { useAppPreferences } from '../view-models/use-app-preferences';
import { requestWorkoutNotificationPermission, supportsWorkoutNotifications } from '../workout-notifications';
import { maxWeeklyWorkoutGoal, type WeeklyWorkouts } from '../weekly-workouts';
import { muscleMapLicense } from './muscle-heatmap-anatomy';
import { coral, mango, mint, SectionTitle } from './rhythm';
import { EditProfile } from './profile-screen';
import { MuscleGoalSettings } from './training-plan-ui';

const themeOptions = themeChoices.map((choice) => ({
  ...choice,
  swatch: choice.value === 'system' ? undefined : themes[choice.value].colors,
}));

const weightOptions = [
  { value: 'kg', label: 'Kilograms' },
  { value: 'lb', label: 'Pounds' },
] as const;

const heatmapOptions: readonly { value: WorkoutHeatmapFullColorSets; label: string }[] = [
  { value: 2, label: '2 sets' },
  { value: 3, label: '3 sets' },
];

function ThemeSwatch({ swatch }: { swatch: { surface: string; primary: string } }) {
  const styles = useStyles();
  return (
    <View aria-hidden style={[styles.swatch, { backgroundColor: swatch.surface }]}>
      <View style={[styles.swatchAccent, { backgroundColor: swatch.primary }]} />
    </View>
  );
}

type DropdownPressState = { pressed: boolean; focused?: boolean };

function ThemeDropdown({ value, disabled, onChange }: {
  value: ThemeChoice;
  disabled: boolean;
  onChange: (theme: ThemeChoice) => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { height } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState(0);
  const trigger = useRef<ComponentRef<typeof Pressable>>(null);
  const rows = useRef<Array<ComponentRef<typeof Pressable> | null>>([]);
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const focusListOnOpen = useRef(false);
  const restoreTriggerFocus = useRef(false);
  const selectedIndex = themeOptions.findIndex((option) => option.value === value);
  const selected = themeOptions[selectedIndex];
  const web = Platform.OS === 'web';

  useLayoutEffect(() => {
    if (open && focusListOnOpen.current) {
      focusListOnOpen.current = false;
      rows.current[selectedIndex]?.focus();
    } else if (!open && !disabled && restoreTriggerFocus.current) {
      restoreTriggerFocus.current = false;
      trigger.current?.focus();
    }
  }, [open, disabled, selectedIndex]);

  function openMenu(focusList = false) {
    focusListOnOpen.current = focusList;
    setFocusedIndex(selectedIndex);
    setOpen(true);
  }

  function closeMenu() {
    restoreTriggerFocus.current = web;
    setOpen(false);
  }

  return (
    <View style={styles.themeField} onAccessibilityEscape={open ? closeMenu : undefined} onKeyDown={web ? (event) => {
      if (open && event.nativeEvent.key === 'Escape') {
        event.preventDefault();
        closeMenu();
      }
    } : undefined}>
      <Pressable ref={trigger} accessibilityRole="button" accessibilityLabel={`App theme, ${selected.label}`}
        accessibilityState={{ expanded: open, disabled }} aria-expanded={open} disabled={disabled}
        onPress={() => { if (open) closeMenu(); else openMenu(); }}
        onKeyDown={web ? (event) => {
          if (disabled || !['ArrowDown', 'ArrowUp'].includes(event.nativeEvent.key)) return;
          event.preventDefault();
          if (open) rows.current[focusedIndex]?.focus();
          else openMenu(true);
        } : undefined}
        style={({ pressed, focused }: DropdownPressState) => [
          styles.option, styles.themeTrigger, focused && styles.themeFocus,
          pressed && styles.themePressed, disabled && styles.disabled,
        ]}>
        <Text style={[styles.label, styles.themeLabel]}>App theme</Text>
        <ThemeSwatch swatch={selected.swatch ?? colors} />
        <Text style={[styles.label, styles.themeValue]}>{selected.label}</Text>
        <MaterialCommunityIcons name={open ? 'chevron-up' : 'chevron-down'} size={20}
          color={colors.onSurfaceVariant} accessible={false} aria-hidden />
      </Pressable>
      {open && (
        <View accessibilityRole={web ? 'listbox' : 'radiogroup'} accessibilityLabel="App theme choices" style={styles.themeMenu}>
          <ScrollView ref={list} nestedScrollEnabled style={{ maxHeight: Math.min(280, height * 0.5) }}
            contentContainerStyle={styles.themeMenuContent}>
            {themeOptions.map((option, index) => {
              const checked = option.value === value;
              const startsCategory = option.category && option.category !== themeOptions[index - 1]?.category;
              return (
                <Fragment key={option.value}>
                  {startsCategory && <Text aria-hidden style={styles.themeCategory}>{option.category}</Text>}
                  <Pressable ref={(node) => { rows.current[index] = node; }}
                    accessibilityRole={web ? 'option' : 'radio'} accessibilityLabel={option.label}
                    accessibilityHint={option.category ?? undefined}
                    accessibilityState={{ checked, disabled }} aria-selected={web ? checked : undefined}
                    disabled={disabled} tabIndex={web ? (index === focusedIndex && !disabled ? 0 : -1) : undefined}
                    onLayout={checked ? ({ nativeEvent }) => {
                      list.current?.scrollTo({ y: Math.max(0, nativeEvent.layout.y - 48), animated: false });
                    } : undefined}
                    onFocus={web ? () => setFocusedIndex(index) : undefined}
                    onKeyDown={web ? (event) => {
                      const { key } = event.nativeEvent;
                      const count = themeOptions.length;
                      let next = index;
                      if (key === 'ArrowDown') next = (index + 1) % count;
                      else if (key === 'ArrowUp') next = (index + count - 1) % count;
                      else if (key === 'Home') next = 0;
                      else if (key === 'End') next = count - 1;
                      else return;
                      event.preventDefault();
                      rows.current[next]?.focus();
                    } : undefined}
                    onPress={() => {
                      closeMenu();
                      if (!checked) onChange(option.value);
                    }}
                    style={({ pressed, focused }: DropdownPressState) => [
                      styles.themeOption, checked && styles.checked, pressed && styles.themePressed,
                      focused && styles.themeFocus, focused && checked && styles.checkedThemeFocus,
                    ]}>
                    {option.swatch ? <ThemeSwatch swatch={option.swatch} /> : (
                      <MaterialCommunityIcons name="theme-light-dark" size={20} color={colors.onSurfaceVariant}
                        accessible={false} aria-hidden />
                    )}
                    <Text style={[styles.label, styles.themeLabel, checked && styles.checkedLabel]}>{option.label}</Text>
                    {checked && <MaterialCommunityIcons name="check" size={20} color={colors.onPrimaryContainer}
                      accessible={false} aria-hidden />}
                  </Pressable>
                </Fragment>
              );
            })}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

function Choices<T extends string | number>({ label, options, value, disabled, onChange }: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  disabled: boolean;
  onChange: (value: T) => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.options}>
      {options.map((option) => {
        const checked = value === option.value;
        return (
          <MotionPressable key={option.value} accessibilityRole="radio" accessibilityLabel={option.label}
            accessibilityState={{ checked, disabled }}
            disabled={disabled} onPress={() => { if (!checked) onChange(option.value); }}
            style={[styles.option, checked && styles.checked]}>
            <MaterialCommunityIcons name={checked ? 'radiobox-marked' : 'radiobox-blank'} size={20}
              color={checked ? colors.onPrimaryContainer : colors.onSurfaceVariant} accessible={false} aria-hidden />
            <Text style={[styles.label, checked && styles.checkedLabel]}>{option.label}</Text>
          </MotionPressable>
        );
      })}
    </View>
  );
}

function PreferenceSwitch({ label, description, checked, disabled, onPress }: {
  label: string; description: string; checked: boolean; disabled: boolean; onPress: () => void;
}) {
  const styles = useStyles();
  return (
    <MotionPressable accessibilityRole="switch" accessibilityLabel={label} accessibilityHint={description}
      accessibilityState={{ checked, disabled }} disabled={disabled} onPress={onPress} style={styles.switchRow}>
      <View style={styles.copy}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.description}>{description}</Text>
      </View>
      <View aria-hidden style={[styles.track, checked && styles.trackOn]}>
        <View style={[styles.thumb, checked && styles.thumbOn]} />
      </View>
    </MotionPressable>
  );
}

export function WeeklyWorkoutGoal({ summary, failed, onRetry, onChange }: {
  summary?: WeeklyWorkouts;
  failed: boolean;
  onRetry: () => void;
  onChange: (goal: number) => Promise<void>;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const pending = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const days = (goal: number) => `${goal} training ${goal === 1 ? 'day' : 'days'}`;

  async function change(goal: number) {
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    setError(false);
    try {
      await onChange(goal);
    } catch {
      setError(true);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return (
    <View style={styles.field}>
      <Text style={styles.label}>Weekly workout goal</Text>
      {failed ? (
        <>
          <Text accessibilityRole="alert" style={styles.error}>Couldn’t load your weekly workout goal.</Text>
          <MotionPressable accessibilityRole="button" onPress={onRetry} style={styles.option}>
            <Text style={styles.label}>Retry weekly goal</Text>
          </MotionPressable>
        </>
      ) : summary ? (
        <>
          <View style={styles.goalControls}>
            {([-1, 1] as const).map((step) => {
              const target = summary.nextGoal + step;
              const disabled = saving || target < 1 || target > maxWeeklyWorkoutGoal;
              return (
                <MotionPressable key={step} accessibilityRole="button"
                  accessibilityLabel={step < 0 ? 'Decrease weekly workout goal' : 'Increase weekly workout goal'}
                  accessibilityState={{ disabled }} disabled={disabled} onPress={() => void change(target)}
                  style={[styles.option, styles.goalButton, disabled && styles.disabled]}>
                  <MaterialCommunityIcons name={step < 0 ? 'minus' : 'plus'} size={20} color={colors.onSurface} accessible={false} aria-hidden />
                </MotionPressable>
              );
            })}
            <Text accessibilityLiveRegion="polite" style={styles.label}>{days(summary.nextGoal)} per week</Text>
          </View>
          <Text style={styles.description}>
            {summary.nextGoal === summary.goal ? 'Changes start next Monday.'
              : `${days(summary.goal)} this week. Your new goal starts next Monday.`}
          </Text>
          {error && <Text accessibilityRole="alert" style={styles.error}>Couldn’t save your weekly goal. Try again.</Text>}
        </>
      ) : <Text accessibilityLiveRegion="polite" style={styles.description}>Loading weekly workout goal…</Text>}
    </View>
  );
}

function AboutDisclosure({ label, children }: { label: string; children: ReactNode }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [open, setOpen] = useState(false);

  return (
    <View style={styles.field}>
      <MotionPressable accessibilityRole="button" accessibilityState={{ expanded: open }}
        onPress={() => setOpen((previous) => !previous)} style={styles.option}>
        <Text style={[styles.label, styles.copy]}>{label}</Text>
        <MaterialCommunityIcons name={open ? 'chevron-up' : 'chevron-down'} size={20}
          color={colors.onSurfaceVariant} accessible={false} aria-hidden />
      </MotionPressable>
      <Disclosure open={open}>{children}</Disclosure>
    </View>
  );
}

function AboutLink({ href, children }: { href: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <Text accessibilityRole="link" style={styles.aboutLink} onPress={() => void Linking.openURL(href)}>
      {children}
    </Text>
  );
}

function SettingsAbout() {
  const { colors } = useTheme();
  const styles = useStyles();

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" aria-level={2} style={styles.heading}>About</Text>
      <MotionPressable accessibilityRole="link" style={styles.option}
        onPress={() => void Linking.openURL(repDbCredit.url)}>
        <Text style={[styles.label, styles.copy]}>{repDbCredit.label}</Text>
        <MaterialCommunityIcons name="open-in-new" size={20} color={colors.onSurfaceVariant} accessible={false} aria-hidden />
      </MotionPressable>
      <AboutDisclosure label="Exercise artwork credits">
        <View style={styles.field}>
          <Text style={styles.description}>
            RepDB stills were traced into transparent outlines, aligned, and tinted.{' '}
            <AboutLink href="https://github.com/RepDB/exercise-dataset/blob/main/LICENSE-DATA.md">RepDB Free Tier License</AboutLink>
          </Text>
          <Text style={styles.description}>
            Workout Guide and GymMane artwork was resized and tinted under{' '}
            <AboutLink href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</AboutLink>.
            {' '}Open Exercise Illustrations artwork was traced and tinted under{' '}
            <AboutLink href="https://creativecommons.org/publicdomain/zero/1.0/">CC0 1.0</AboutLink>.
          </Text>
          <AboutLink href="https://github.com/bryllim/workout-guide/blob/v1.0.0/ATTRIBUTION.md">Workout Guide upstream attribution</AboutLink>
          <AboutDisclosure label="Artwork sources by exercise">
            <View style={styles.field}>
              {Object.entries(exerciseArtwork).map(([id, artwork]) => artwork && (
                <Text key={id} style={styles.description}>
                  <AboutLink href={artwork.kind === 'repdb' ? 'https://exercise-dataset.com/' : artwork.source}>
                    {exerciseName(id)}
                  </AboutLink>
                  {artwork.kind === 'repdb' ? ' · RepDB Free Tier' : ` · ${artwork.credit} · ${artwork.license ?? 'CC BY-SA 4.0'}`}
                </Text>
              ))}
            </View>
          </AboutDisclosure>
        </View>
      </AboutDisclosure>
      <AboutDisclosure label="Exercise instructions license">
        <Text selectable style={styles.description}>{instructions.license}</Text>
      </AboutDisclosure>
      <AboutDisclosure label="MuscleMap license">
        <View style={styles.field}>
          <AboutLink href="https://github.com/melihcolpan/MuscleMap">MuscleMap by Melih Colpan</AboutLink>
          <Text selectable style={styles.description}>{muscleMapLicense}</Text>
        </View>
      </AboutDisclosure>
      <AboutDisclosure label="Doto font license">
        <Text style={styles.description}>
          Copyright 2024 <AboutLink href="https://github.com/oliverlalan/Doto">The Doto Project Authors</AboutLink>.
          {' '}<AboutLink href="https://openfontlicense.org/open-font-license-official-text/">SIL Open Font License 1.1</AboutLink>
        </Text>
      </AboutDisclosure>
    </View>
  );
}

export function SettingsScreen({ app, profile, onProfileChange, onRetryProfile, trainingPlan, trainingPlanFailed, onRetryTrainingPlan, onGoal,
  weeklyWorkouts, weeklyWorkoutsFailed, onRetryWeeklyWorkouts, onWeeklyWorkoutGoal }: {
  app: ReturnType<typeof useAppPreferences>;
  profile?: Profile;
  onProfileChange: (action: ProfileAction) => Promise<void>;
  onRetryProfile: () => void;
  trainingPlan?: PlanContext;
  trainingPlanFailed: boolean;
  onRetryTrainingPlan: () => void;
  onGoal: (muscle: Muscle, target: number) => Promise<void>;
  weeklyWorkouts?: WeeklyWorkouts;
  weeklyWorkoutsFailed: boolean;
  onRetryWeeklyWorkouts: () => void;
  onWeeklyWorkoutGoal: (goal: number) => Promise<void>;
}) {
  const { colors, pop } = useTheme();
  const styles = useStyles();
  const [editingProfile, setEditingProfile] = useState(false);
  const [savingHaptics, setSavingHaptics] = useState(false);
  const [notificationError, setNotificationError] = useState('');
  const [hapticError, setHapticError] = useState('');
  const pendingHaptics = useRef(false);
  const { preferences, ready, loading, saving, error, retry, change } = app;
  const disabled = !ready || saving;

  async function toggleWorkoutNotification(key: 'workoutNotification' | 'restTimerSound') {
    setNotificationError('');
    const enabled = !preferences[key];
    try {
      if (enabled && !await requestWorkoutNotificationPermission()) {
        setNotificationError('Allow Gym Tracker notifications in Android Settings.');
        return;
      }
      await change({ [key]: enabled });
    } catch {
      setNotificationError('Couldn’t change notification access. Try again.');
    }
  }

  async function toggleHaptics() {
    if (!profile || pendingHaptics.current) return;
    pendingHaptics.current = true;
    setSavingHaptics(true);
    setHapticError('');
    try {
      await onProfileChange({ type: 'haptics', enabled: profile.haptics === false });
    } catch {
      setHapticError('Couldn’t save your vibration preference. Try again.');
    } finally {
      pendingHaptics.current = false;
      setSavingHaptics(false);
    }
  }

  return (
    <>
      {profile && editingProfile ? (
        <EditProfile profile={profile} onChange={onProfileChange} onDone={() => setEditingProfile(false)} />
      ) : (
        <View style={styles.card}>
          {pop ? <SectionTitle icon="account" color={mint}>Profile</SectionTitle>
          : <Text accessibilityRole="header" aria-level={2} style={styles.heading}>Profile</Text>}
          <MotionPressable accessibilityRole="button" onPress={profile ? () => setEditingProfile(true) : onRetryProfile} style={styles.option}>
            <Text style={[styles.label, styles.copy]}>{profile ? 'Edit profile' : 'Reload profile'}</Text>
            {profile && <MaterialCommunityIcons name="chevron-right" size={20} color={colors.onSurfaceVariant} accessible={false} aria-hidden />}
          </MotionPressable>
        </View>
      )}
      {loading && <Text accessibilityLiveRegion="polite" style={styles.description}>Loading preferences…</Text>}
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      {!ready && !loading && (
        <MotionPressable accessibilityRole="button" onPress={retry} style={styles.option}>
          <Text style={styles.label}>Retry preferences</Text>
        </MotionPressable>
      )}
      {ready && (
        <View style={styles.card}>
          {pop ? <SectionTitle icon="palette" color={coral}>Appearance</SectionTitle>
          : <Text accessibilityRole="header" aria-level={2} style={styles.heading}>Appearance</Text>}
          <ThemeDropdown value={preferences.theme} disabled={disabled}
            onChange={(theme) => void change({ theme })} />
          <PreferenceSwitch label="App sounds" description="Play sounds for navigation, logged sets and workout results."
            checked={!preferences.muteSounds} disabled={disabled}
            onPress={() => void change({ muteSounds: !preferences.muteSounds })} />
          <PreferenceSwitch label="Reduce motion" description="Limit app animations. Your device’s setting also applies."
            checked={preferences.reduceMotion} disabled={disabled}
            onPress={() => void change({ reduceMotion: !preferences.reduceMotion })} />
        </View>
      )}

      <View style={styles.card}>
        {pop ? <SectionTitle icon="dumbbell" color={mango}>Workout</SectionTitle>
          : <Text accessibilityRole="header" aria-level={2} style={styles.heading}>Workout</Text>}
        {ready && (
          <View style={styles.field}>
            <Text style={styles.label}>Weight units</Text>
            <Choices label="Weight units" options={weightOptions} value={preferences.weightUnit} disabled={disabled}
              onChange={(weightUnit) => void change({ weightUnit })} />
          </View>
        )}
        <View style={ready && styles.dividedField}>
          {profile ? (
            <PreferenceSwitch label="Workout vibration" description="Feel a tap when you log a set or finish a workout."
              checked={profile.haptics !== false} disabled={savingHaptics} onPress={() => void toggleHaptics()} />
          ) : (
            <MotionPressable accessibilityRole="button" onPress={onRetryProfile} style={styles.option}>
              <Text style={styles.label}>Reload workout preferences</Text>
            </MotionPressable>
          )}
          {!!hapticError && <Text accessibilityRole="alert" style={styles.error}>{hapticError}</Text>}
        </View>
        {ready && supportsWorkoutNotifications && (
          <View style={styles.dividedField}>
            <PreferenceSwitch label="Workout notification" description="See your next set and log it from the notification shade."
              checked={preferences.workoutNotification === true} disabled={disabled}
              onPress={() => void toggleWorkoutNotification('workoutNotification')} />
            <PreferenceSwitch label="Rest timer sound" description="Play your Android notification sound when the countdown ends."
              checked={preferences.restTimerSound === true} disabled={disabled}
              onPress={() => void toggleWorkoutNotification('restTimerSound')} />
            {!!notificationError && <Text accessibilityRole="alert" style={styles.error}>{notificationError}</Text>}
          </View>
        )}
        {ready && (
          <View style={[styles.field, styles.dividedField]}>
            <Text style={styles.label}>Muscle heatmap</Text>
            <Text style={styles.description}>Credited sets per muscle for full color in Today and workout results.</Text>
            <Choices label="Sets for full heatmap color" options={heatmapOptions}
              value={preferences.workoutHeatmapFullColorSets} disabled={disabled}
              onChange={(workoutHeatmapFullColorSets) => void change({ workoutHeatmapFullColorSets })} />
          </View>
        )}
      </View>

      <View style={styles.card}>
        {pop ? <SectionTitle icon="target" color={mint}>Training goals</SectionTitle>
          : <Text accessibilityRole="header" aria-level={2} style={styles.heading}>Training goals</Text>}
        <WeeklyWorkoutGoal summary={weeklyWorkouts} failed={weeklyWorkoutsFailed} onRetry={onRetryWeeklyWorkouts} onChange={onWeeklyWorkoutGoal} />
        <View style={styles.dividedField}>
          <MuscleGoalSettings plan={trainingPlan} failed={trainingPlanFailed} onRetry={onRetryTrainingPlan} onGoal={onGoal} />
        </View>
      </View>

      <SettingsAbout />
    </>
  );
}

const useStyles = createThemedStyles(({ display, colors, depth, pop }) => StyleSheet.create({
  card: {
    padding: 16, gap: 12, borderRadius: 24, backgroundColor: colors.surface, boxShadow: depth.compact,
    ...(pop ? { padding: 0, paddingVertical: 9 } : depth.compact === 'none' && {
      backgroundColor: colors.surfaceContainer, borderWidth: 1, borderColor: colors.outlineVariant,
    }),
  },
  heading: { color: colors.onSurface, fontSize: 18, fontWeight: '800', ...display },
  field: { gap: 8 },
  dividedField: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.outlineVariant, paddingTop: 12 },
  label: { color: colors.onSurface, fontSize: 16, fontWeight: '700', flexShrink: 1, ...display },
  description: { color: colors.onSurfaceVariant, fontSize: 14, lineHeight: 20 },
  aboutLink: { color: colors.primary, textDecorationLine: 'underline' },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { minHeight: 48, maxWidth: '100%', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16,
    backgroundColor: colors.surfaceHigh, flexDirection: 'row', alignItems: 'center', gap: 8 },
  checked: { backgroundColor: colors.primaryContainer },
  checkedLabel: { color: colors.onPrimaryContainer },
  themeField: { gap: 8 },
  themeTrigger: { boxShadow: depth.recessed },
  themeLabel: { flex: 1 },
  themeValue: { color: colors.onSurfaceVariant, maxWidth: '54%' },
  themeMenu: { borderRadius: 16, backgroundColor: colors.surfaceHigh, boxShadow: depth.recessed },
  themeMenuContent: { padding: 4, gap: 2 },
  themeCategory: { color: colors.onSurfaceVariant, fontSize: 13, fontWeight: '800', marginTop: 5,
    paddingHorizontal: 10, paddingVertical: 5 },
  themeOption: {
    minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 10, paddingVertical: 8, borderRadius: 12,
  },
  themePressed: { opacity: 0.76 },
  themeFocus: { outlineColor: colors.onSurfaceVariant, outlineStyle: 'solid', outlineWidth: 2, outlineOffset: -2 },
  checkedThemeFocus: { outlineColor: colors.onPrimaryContainer },
  swatch: { width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: colors.outline,
    alignItems: 'center', justifyContent: 'center' },
  swatchAccent: { width: 8, height: 8, borderRadius: 4 },
  goalControls: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  goalButton: { width: 48, justifyContent: 'center' },
  disabled: { opacity: 0.4 },
  switchRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  copy: { flex: 1, gap: 4 },
  track: { width: 44, height: 26, padding: 3, borderRadius: 13, borderWidth: 1,
    borderColor: colors.outline, backgroundColor: colors.surfaceHigh, justifyContent: 'center' },
  trackOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  thumb: { width: 18, height: 18, borderRadius: 9, backgroundColor: colors.onSurfaceVariant },
  thumbOn: { alignSelf: 'flex-end', backgroundColor: colors.onPrimary },
  error: { color: colors.error, fontSize: 15 },
}));
