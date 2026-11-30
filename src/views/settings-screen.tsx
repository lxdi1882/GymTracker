import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { MotionPressable } from '../motion';
import { createThemedStyles, useTheme } from '../theme';
import type { Muscle, PlanContext } from '../training-plan';
import type { Profile, ProfileAction } from '../training-profile';
import type { useAppPreferences } from '../view-models/use-app-preferences';
import { MuscleGoalSettings } from './training-plan-ui';

const themeOptions = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] as const;

const weightOptions = [
  { value: 'kg', label: 'Kilograms (kg)' },
  { value: 'lb', label: 'Pounds (lb)' },
] as const;

function Choices<T extends string>({ label, options, value, disabled, onChange }: {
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

export function SettingsScreen({ app, profile, onProfileChange, onRetryProfile, trainingPlan, trainingPlanFailed, onRetryTrainingPlan, onGoal }: {
  app: ReturnType<typeof useAppPreferences>;
  profile?: Profile;
  onProfileChange: (action: ProfileAction) => Promise<void>;
  onRetryProfile: () => void;
  trainingPlan?: PlanContext;
  trainingPlanFailed: boolean;
  onRetryTrainingPlan: () => void;
  onGoal: (muscle: Muscle, target: number) => Promise<void>;
}) {
  const styles = useStyles();
  const [savingHaptics, setSavingHaptics] = useState(false);
  const [hapticError, setHapticError] = useState('');
  const pendingHaptics = useRef(false);
  const { preferences, ready, loading, saving, error, retry, change } = app;
  const disabled = !ready || saving;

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
      {loading && <Text accessibilityLiveRegion="polite" style={styles.description}>Loading preferences…</Text>}
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      {!ready && !loading && (
        <MotionPressable accessibilityRole="button" onPress={retry} style={styles.option}>
          <Text style={styles.label}>Retry preferences</Text>
        </MotionPressable>
      )}
      {ready && (
        <>
          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.heading}>Appearance</Text>
            <Text style={styles.label}>App theme</Text>
            <Choices label="App theme" options={themeOptions} value={preferences.theme} disabled={disabled}
              onChange={(theme) => void change({ theme })} />
            <PreferenceSwitch label="Reduce motion" description="Limit app animations. Your device’s setting also applies."
              checked={preferences.reduceMotion} disabled={disabled}
              onPress={() => void change({ reduceMotion: !preferences.reduceMotion })} />
          </View>

          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.heading}>Weight units</Text>
            <Text style={styles.description}>Used when logging and viewing weights.</Text>
            <Choices label="Weight units" options={weightOptions} value={preferences.weightUnit} disabled={disabled}
              onChange={(weightUnit) => void change({ weightUnit })} />
          </View>
        </>
      )}

      <MuscleGoalSettings plan={trainingPlan} failed={trainingPlanFailed} onRetry={onRetryTrainingPlan} onGoal={onGoal} />

      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>Workout feedback</Text>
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
    </>
  );
}

const useStyles = createThemedStyles(({ colors, depth }) => StyleSheet.create({
  card: { padding: 16, gap: 8, borderRadius: 24, backgroundColor: colors.surface, boxShadow: depth.compact },
  heading: { color: colors.onSurface, fontSize: 18, fontWeight: '800' },
  label: { color: colors.onSurface, fontSize: 15, fontWeight: '700', flexShrink: 1 },
  description: { color: colors.onSurfaceVariant, fontSize: 14, lineHeight: 20 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { minHeight: 48, maxWidth: '100%', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16,
    backgroundColor: colors.surfaceHigh, flexDirection: 'row', alignItems: 'center', gap: 8 },
  checked: { backgroundColor: colors.primaryContainer },
  checkedLabel: { color: colors.onPrimaryContainer },
  switchRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  copy: { flex: 1, gap: 4 },
  track: { width: 44, height: 26, padding: 3, borderRadius: 13, borderWidth: 1,
    borderColor: colors.outline, backgroundColor: colors.surfaceHigh, justifyContent: 'center' },
  trackOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  thumb: { width: 18, height: 18, borderRadius: 9, backgroundColor: colors.onSurfaceVariant },
  thumbOn: { alignSelf: 'flex-end', backgroundColor: colors.onPrimary },
  error: { color: colors.error, fontSize: 15 },
}));
