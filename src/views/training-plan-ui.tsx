import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { Exercise } from '../exercises';
import { exerciseName } from '../exercises';
import { FocusInput, MotionPressable, Reveal } from '../motion';
import { MotionSheet } from '../motion-sheet';
import { colors, depth } from '../theme';
import { calculateCoverage, muscleName, splitName, splits, suggestedSplit, type Muscle, type PlanContext, type Split, type TrainingFocus } from '../training-plan';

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

export function TrainingSplitPicker({ focus, plan, changing, onClose, onChoose }: {
  focus: TrainingFocus;
  plan?: PlanContext;
  changing: boolean;
  onClose: () => void;
  onChoose: (focus: TrainingFocus) => void;
}) {
  const [core, setCore] = useState(focus.core);
  const suggested = plan && suggestedSplit(plan.coverage);
  return (
    <MotionSheet expanded onClose={onClose}>
      {(dismiss) => (
        <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.sheet}>
          <SheetTitle title={changing ? 'Change workout focus' : 'What are you training?'} onClose={() => dismiss()} />
          <ScrollView contentContainerStyle={styles.sheetScroll}>
            {suggested && !changing && (
              <Reveal change={suggested.id} distance={12}>
                <MotionPressable accessibilityRole="button" accessibilityLabel={`Start suggested ${splitName(suggested.id)} workout`}
                  onPress={() => dismiss(() => onChoose({ split: suggested.id, core }))} style={styles.suggested}>
                  <View style={styles.grow}>
                    <Text style={styles.chartLabel}>Suggested for this week</Text>
                    <Text style={styles.suggestedTitle}>{splitName(suggested.id)}</Text>
                    <Text style={styles.chartLabel}>{suggested.due.slice(0, 2).map((item) => `${muscleName[item.muscle]} ${item.count}/${item.target}`).join(' · ')}</Text>
                  </View>
                  <MaterialCommunityIcons name="arrow-right" size={26} color={colors.chartInk} accessible={false} />
                </MotionPressable>
              </Reveal>
            )}
            <MotionPressable accessibilityRole="switch" accessibilityLabel="Add core"
              accessibilityState={{ checked: core }} onPress={() => setCore(!core)}
              style={[styles.actionRow, core ? styles.mint : styles.recessed]}>
              <View style={styles.grow}>
                <Text style={styles.strong}>Add core</Text>
                <Text style={styles.muted}>Keep core lifts in the shortcuts</Text>
              </View>
              <MaterialCommunityIcons name={core ? 'checkbox-marked' : 'checkbox-blank-outline'} size={22} color={colors.primary} accessible={false} />
            </MotionPressable>
            <SplitChoices choice={changing ? focus.split : undefined} onChoose={(split) => dismiss(() => onChoose({ split, core }))} />
          </ScrollView>
        </SafeAreaView>
      )}
    </MotionSheet>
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

export function LiftShortcuts({ selected, next, ids, catalog, onPick, onSearch, disabled }: {
  selected: string;
  next?: string;
  ids: string[];
  catalog: Exercise[];
  onPick: (id: string) => void;
  onSearch: () => void;
  disabled: boolean;
}) {
  const alternatives = ids.filter((id) => id !== selected && id !== next).slice(0, 5);
  return (
    <View style={styles.shortcutGroup}>
      <View style={styles.actionHeading}>
        {!!next && (
          <Reveal change={next} distance={7} style={styles.grow}>
            <MotionPressable accessibilityRole="button" accessibilityLabel={`Next lift, ${exerciseName(next, catalog)}`}
              onPress={() => onPick(next)} disabled={disabled} style={styles.next}>
              <View style={styles.grow}>
                <Text style={styles.nextLabel}>Next lift</Text>
                <Text style={styles.nextName}>{exerciseName(next, catalog)}</Text>
              </View>
              <MaterialCommunityIcons name="arrow-right" size={21} color={colors.onSecondaryContainer} accessible={false} />
            </MotionPressable>
          </Reveal>
        )}
        <MotionPressable accessibilityRole="button" accessibilityLabel="All exercises" onPress={onSearch}
          disabled={disabled} style={[styles.browseLifts, !next && styles.grow]}>
          <MaterialCommunityIcons name="magnify" size={22} color={colors.primary} accessible={false} />
          <Text style={styles.browseText}>Browse</Text>
        </MotionPressable>
      </View>
      {alternatives.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.alternatives}>
          {alternatives.map((id, index) => (
            <MotionPressable key={id} accessibilityRole="button" accessibilityLabel={`Switch to ${exerciseName(id, catalog)}`}
              disabled={disabled} onPress={() => onPick(id)} style={[styles.alt, index === 0 ? styles.mint : styles.recessed]}>
              <Text style={styles.chipText}>{exerciseName(id, catalog)}</Text>
            </MotionPressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

export function SetStepper({ title, inputLabel, value, last, kind, onChange, onStep, disabled }: {
  title: string;
  inputLabel: string;
  value: string;
  last?: string;
  kind: 'decimal-pad' | 'number-pad';
  onChange: (text: string) => void;
  onStep: (direction: number) => void;
  disabled: boolean;
}) {
  return (
    <View style={styles.stepper}>
      <View style={styles.stepperLabels}>
        <Text style={styles.muted}>{title}</Text>
        {last && <Text accessibilityLabel={`Previous workout, ${title}, ${last}`} style={styles.lastValue}>Last {last}</Text>}
      </View>
      <View style={styles.stepperBody}>
        <IconButton label={`Decrease ${title.toLowerCase()}`} icon="minus" disabled={disabled} onPress={() => onStep(-1)} />
        <FocusInput focusColor={colors.primary} accessibilityLabel={inputLabel} keyboardType={kind}
          value={value} onChangeText={onChange} editable={!disabled} maxLength={kind === 'decimal-pad' ? 12 : 6}
          placeholder="—" placeholderTextColor={colors.onSurfaceVariant} style={styles.valueInput} />
        <IconButton label={`Increase ${title.toLowerCase()}`} icon="plus" disabled={disabled} onPress={() => onStep(1)} />
      </View>
    </View>
  );
}

function IconButton({ label, icon, disabled, onPress }: {
  label: string;
  icon: 'plus' | 'minus' | 'close' | 'magnify';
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
  suggested: { minHeight: 86, padding: 14, borderRadius: 22, backgroundColor: colors.chartSurface, boxShadow: depth.compact, alignItems: 'center', flexDirection: 'row', gap: 8 },
  chartLabel: { color: colors.chartInk, fontSize: 12 },
  suggestedTitle: { color: colors.chartInk, fontWeight: '900', fontSize: 23 },
  title: { flexShrink: 1, fontSize: 22, fontWeight: '800', color: colors.onSurface },
  strong: { color: colors.onSurface, fontSize: 16, fontWeight: '800' },
  muted: { color: colors.onSurfaceVariant, fontSize: 13 },
  error: { color: colors.error, fontWeight: '700' },
  grow: { flex: 1, gap: 3, minWidth: 0 },
  actionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 58, borderRadius: 18, padding: 10 },
  coverage: { minHeight: 64, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 13, paddingVertical: 9, gap: 11, borderRadius: 25, backgroundColor: colors.secondaryContainer, boxShadow: depth.compact },
  coverageIcon: { width: 41, height: 41, borderRadius: 21, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  coverageTitle: { color: colors.onSecondaryContainer, fontSize: 16, fontWeight: '800' },
  coverageStatus: { color: colors.onSecondaryContainer, fontSize: 13 },
  chipText: { color: colors.onSurface, fontSize: 13, fontWeight: '700' },
  goal: { paddingVertical: 3, paddingHorizontal: 8, borderRadius: 16, flexDirection: 'row', gap: 5, alignItems: 'center' },
  shortcutGroup: { gap: 10 },
  next: { minHeight: 68, borderRadius: 21, backgroundColor: colors.secondaryContainer, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 13, paddingVertical: 9, boxShadow: depth.compact },
  nextLabel: { color: colors.onSecondaryContainer, fontSize: 12, fontWeight: '600' },
  nextName: { color: colors.onSecondaryContainer, fontSize: 16, fontWeight: '800' },
  browseLifts: { minWidth: 68, minHeight: 68, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 21, backgroundColor: colors.surfaceHigh, boxShadow: depth.recessed },
  browseText: { color: colors.primary, fontSize: 12, fontWeight: '800' },
  alternatives: { flexDirection: 'row', gap: 6, paddingHorizontal: 2, paddingVertical: 2 },
  alt: { minHeight: 44, justifyContent: 'center', borderRadius: 14, paddingHorizontal: 9 },
  stepper: { minWidth: 138, flexGrow: 1, flexBasis: '46%', gap: 5 },
  stepperLabels: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', columnGap: 5 },
  lastValue: { color: colors.onPrimaryContainer, fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'], backgroundColor: colors.primaryContainer, borderRadius: 8, paddingHorizontal: 5, paddingVertical: 2 },
  stepperBody: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, backgroundColor: colors.surfaceHigh, boxShadow: depth.recessed },
  icon: { minWidth: 44, minHeight: 48, justifyContent: 'center', alignItems: 'center', borderRadius: 14 },
  valueInput: { flex: 1, minWidth: 38, minHeight: 48, paddingHorizontal: 2, textAlign: 'center', fontSize: 18, fontWeight: '800', color: colors.onSurface, fontVariant: ['tabular-nums'] },
  disabled: { opacity: 0.36 },
});
