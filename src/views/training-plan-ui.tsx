import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MotionPressable } from '../motion';
import { MotionSheet } from '../motion-sheet';
import { colors, depth } from '../theme';
import { calculateCoverage, muscleName, splits, type Muscle, type PlanContext, type Split } from '../training-plan';

const icons = {
  upper: 'human-handsup', push: 'arrow-up-bold-outline', pull: 'arrow-down-bold-outline',
  torso: 'shield-outline', arms: 'arm-flex-outline', legs: 'shoe-sneaker', 'full-body': 'dumbbell',
} as const;

export function SplitChoices({ choice, onChoose, disabled }: {
  choice?: Split | null;
  onChoose: (split: Split | null) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.splitGrid}>
      {splits.map(({ id, name }, index) => (
        <MotionPressable key={id} accessibilityRole="button" accessibilityLabel={name}
          accessibilityState={{ selected: choice === id, disabled }} disabled={disabled}
          onPress={() => onChoose(id)} style={[
            styles.splitTile, index % 3 === 0 ? styles.lavender : index % 3 === 1 ? styles.mint : styles.amber,
            choice === id && styles.selected,
          ]}>
          <MaterialCommunityIcons name={icons[id]} size={22} color={colors.onSurface} accessible={false} />
          <Text style={styles.strong}>{name}</Text>
        </MotionPressable>
      ))}
      <MotionPressable accessibilityRole="button" accessibilityLabel="Just log" accessibilityState={{ selected: choice === null, disabled }}
        disabled={disabled} onPress={() => onChoose(null)} style={[styles.splitTile, styles.recessed, choice === null && styles.selected]}>
        <MaterialCommunityIcons name="lightning-bolt-outline" size={22} color={colors.primary} accessible={false} />
        <Text style={styles.strong}>Just log</Text>
      </MotionPressable>
    </View>
  );
}

export function TrainingCoverage({ plan, onGoal }: {
  plan?: PlanContext;
  onGoal: (muscle: Muscle, target: number) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const coverage = plan?.coverage ?? calculateCoverage([], {});
  const active = coverage.filter(({ target }) => target > 0);
  const done = active.filter(({ count, target }) => count >= target).length;
  const status = !plan ? 'Loading goals…' : !active.length ? 'Set a weekly goal' : `${done} of ${active.length} goals met`;

  async function change(muscle: Muscle, target: number) {
    if (busy) return;
    setBusy(true);
    setError('');
    try { await onGoal(muscle, target); } catch { setError('Couldn’t save the goal. Try again.'); }
    finally { setBusy(false); }
  }

  return (
    <>
      <MotionPressable accessibilityRole="button" accessibilityLabel={`Weekly muscle goals. ${status}`}
        onPress={() => setOpen(true)} style={styles.coverage}>
        <View style={styles.coverageIcon}>
          <MaterialCommunityIcons name="arm-flex-outline" size={23} color={colors.onSecondaryContainer} accessible={false} />
        </View>
        <View style={styles.grow}>
          <Text style={styles.coverageTitle}>Muscle goals</Text>
          <Text style={styles.coverageStatus}>{status}</Text>
        </View>
        <MaterialCommunityIcons name="chevron-right" size={22} color={colors.onSecondaryContainer} accessible={false} />
      </MotionPressable>
      {open && (
        <MotionSheet expanded busy={busy} onClose={() => setOpen(false)}>
          {(dismiss) => (
            <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.sheet}>
              <SheetTitle title="Weekly muscle goals" onClose={() => dismiss()} disabled={busy} />
              <Text style={styles.muted}>One hit per muscle per training day. Some lifts count toward more than one muscle goal.</Text>
              {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
              <ScrollView contentContainerStyle={styles.sheetScroll}>
                {coverage.map(({ muscle, count, target, supportingDays }) => (
                  <View key={muscle} style={[styles.goal, target > 0 && count >= target ? styles.mint : styles.recessed]}>
                    <View style={styles.grow}>
                      <Text style={styles.strong}>{muscleName[muscle]}</Text>
                      <Text style={styles.muted}>{target ? `${count}/${target} days this week` : `${count} logged · goal off`}</Text>
                      {!!supportingDays && <Text style={styles.muted}>{supportingDays} supporting {supportingDays === 1 ? 'day' : 'days'}</Text>}
                    </View>
                    <IconButton label={`Decrease ${muscleName[muscle]} goal`} icon="minus" disabled={busy || !target} onPress={() => void change(muscle, target - 1)} />
                    <IconButton label={`Increase ${muscleName[muscle]} goal`} icon="plus" disabled={busy || target >= 7} onPress={() => void change(muscle, target + 1)} />
                  </View>
                ))}
              </ScrollView>
            </SafeAreaView>
          )}
        </MotionSheet>
      )}
    </>
  );
}

function SheetTitle({ title, onClose, disabled }: { title: string; onClose: () => void; disabled?: boolean }) {
  return (
    <View style={styles.actionHeading}>
      <Text style={styles.title} accessibilityRole="header">{title}</Text>
      <IconButton label="Close" icon="close" disabled={disabled} onPress={onClose} />
    </View>
  );
}

function IconButton({ label, icon, disabled, onPress }: {
  label: string;
  icon: 'plus' | 'minus' | 'close';
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <MotionPressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}
      disabled={disabled} onPress={onPress} style={[styles.icon, disabled && styles.disabled]}>
      <MaterialCommunityIcons name={icon} size={21} color={colors.primary} accessible={false} />
    </MotionPressable>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, gap: 10, paddingHorizontal: 16, paddingTop: 10 },
  sheetScroll: { gap: 10, paddingBottom: 12 },
  splitGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  splitTile: { minHeight: 72, flexBasis: '45%', flexGrow: 1, borderRadius: 19, padding: 11, gap: 5, borderWidth: 1, borderColor: 'transparent', boxShadow: depth.compact },
  selected: { borderColor: colors.primary },
  lavender: { backgroundColor: colors.primaryContainer },
  mint: { backgroundColor: colors.secondaryContainer },
  amber: { backgroundColor: colors.tertiaryContainer },
  recessed: { backgroundColor: colors.surfaceHigh, boxShadow: depth.recessed },
  title: { flexShrink: 1, fontSize: 22, fontWeight: '800', color: colors.onSurface },
  strong: { color: colors.onSurface, fontSize: 16, fontWeight: '800' },
  muted: { color: colors.onSurfaceVariant, fontSize: 13 },
  error: { color: colors.error, fontWeight: '700' },
  grow: { flex: 1, gap: 3, minWidth: 0 },
  actionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  coverage: { minHeight: 64, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 13, paddingVertical: 9, gap: 11, borderRadius: 25, backgroundColor: colors.secondaryContainer, boxShadow: depth.compact },
  coverageIcon: { width: 41, height: 41, borderRadius: 21, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  coverageTitle: { color: colors.onSecondaryContainer, fontSize: 16, fontWeight: '800' },
  coverageStatus: { color: colors.onSecondaryContainer, fontSize: 13 },
  goal: { paddingVertical: 3, paddingHorizontal: 8, borderRadius: 16, flexDirection: 'row', gap: 5, alignItems: 'center' },
  icon: { minWidth: 44, minHeight: 48, justifyContent: 'center', alignItems: 'center', borderRadius: 14 },
  disabled: { opacity: 0.36 },
});
