import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { calendarDays, dateForDay, shiftMonth, type MuscleDateRange } from '../history';
import { MotionPressable, Reveal } from '../motion';
import { MotionSheet } from '../motion-sheet';
import { createThemedStyles, isNeumorphicTheme, useTheme } from '../theme';

const monthFormat = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const spokenDateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'full' });
const weekdayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const weekdays = Array.from({ length: 7 }, (_, day) => weekdayFormat.format(new Date(2026, 10, 23 + day, 12)));

export function MuscleDateRangeSheet({ today, initial, onApply, onClose }: {
  today: string;
  initial?: MuscleDateRange;
  onApply: (range: MuscleDateRange) => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const currentMonth = today.slice(0, 7);
  const [month, setMonth] = useState((initial?.end ?? today).slice(0, 7));
  const [draft, setDraft] = useState<{ start: string; end?: string } | undefined>(initial);
  const canApply = !!draft?.end;
  const days = calendarDays(month);

  function selectDate(day: string) {
    setDraft((previous) => {
      if (!previous || previous.end) return { start: day };
      return day < previous.start ? { start: day, end: previous.start } : { start: previous.start, end: day };
    });
  }

  return (
    <MotionSheet expanded maxHeight={640} onClose={onClose}>
      {(dismiss) => (
        <View style={styles.sheet}>
          <View style={styles.heading}>
            <Text accessibilityRole="header" style={styles.title}>Custom range</Text>
            <MotionPressable accessibilityRole="button" onPress={() => dismiss()} style={styles.cancel}>
              <Text style={styles.accent}>Cancel</Text>
            </MotionPressable>
          </View>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.body}>
            <View style={styles.dates}>
              {([{ label: 'Start date', day: draft?.start }, { label: 'End date', day: draft?.end }]).map(({ label, day }) => (
                <View key={label} style={styles.date}>
                  <Text style={styles.muted}>{label}</Text>
                  <Text style={styles.dateValue}>{day ? dateFormat.format(dateForDay(day)) : 'Select date'}</Text>
                </View>
              ))}
            </View>
            <Text accessibilityLiveRegion="polite" style={styles.muted}>
              {!draft ? 'Select a start date' : draft.end ? 'Tap a date to start a new range' : 'Select an end date'}
            </Text>
            <View style={styles.calendar}>
              <View style={[styles.heading, styles.monthHeading]}>
                <Text accessibilityLiveRegion="polite" style={styles.month}>{monthFormat.format(dateForDay(month))}</Text>
                <View style={styles.arrows}>
                  <MotionPressable accessibilityRole="button" accessibilityLabel="Previous month" style={styles.arrow}
                    onPress={() => setMonth((value) => shiftMonth(value, -1))}>
                    <View style={styles.arrowFace}>
                      <MaterialCommunityIcons name="chevron-left" size={24} color={colors.primary} accessible={false} />
                    </View>
                  </MotionPressable>
                  <MotionPressable accessibilityRole="button" accessibilityLabel="Next month" style={styles.arrow}
                    disabled={month >= currentMonth} accessibilityState={{ disabled: month >= currentMonth }}
                    onPress={() => setMonth((value) => shiftMonth(value, 1))}>
                    <View style={styles.arrowFace}>
                      <MaterialCommunityIcons name="chevron-right" size={24} color={month >= currentMonth ? colors.outline : colors.primary}
                        accessible={false} />
                    </View>
                  </MotionPressable>
                </View>
              </View>
              <View style={styles.week} aria-hidden>
                {weekdays.map((label, index) => <Text key={index} style={styles.weekday}>{label}</Text>)}
              </View>
              <Reveal change={month} distance={4} springFade>
                {Array.from({ length: days.length / 7 }, (_, week) => {
                  const dates = days.slice(week * 7, week * 7 + 7);
                  const isInRange = (day: string | null) => !!day && !!draft?.end && day >= draft.start && day <= draft.end;
                  const first = dates.findIndex(isInRange);
                  const last = dates.findLastIndex(isInRange);

                  return <View key={week} style={styles.week}>
                    {first >= 0 && draft?.end && draft.start !== draft.end && (
                      <Reveal change={`${draft.start}/${draft.end}`} distance={0} springFade style={[styles.band, {
                        start: `${(first + (dates[first] === draft.start ? 0.5 : 0)) / 7 * 100}%`,
                        end: `${(6 - last + (dates[last] === draft.end ? 0.5 : 0)) / 7 * 100}%`,
                      }]}><View /></Reveal>
                    )}
                    {dates.map((day, index) => {
                      if (!day) return <View key={index} style={styles.cell} />;
                      const start = day === draft?.start;
                      const end = day === draft?.end;
                      const endpoint = start || end;
                      const disabled = day > today;
                      const detail = start && end ? ', start and end date' : start ? ', start date' : end ? ', end date' : '';

                      return (
                        <View key={day} style={styles.cell}>
                          <MotionPressable accessibilityRole="button"
                            accessibilityLabel={`${spokenDateFormat.format(dateForDay(day))}${detail}${day === today ? ', today' : ''}`}
                            accessibilityState={{ selected: endpoint || isInRange(day), disabled }} disabled={disabled}
                            onPress={() => selectDate(day)} style={styles.day}>
                            <View style={[styles.dayFace, day === today && styles.today, endpoint && styles.endpoint]}>
                              <Text style={[styles.dayText, disabled && styles.disabledDay, endpoint && styles.endpointText]}>
                                {Number(day.slice(-2))}
                              </Text>
                            </View>
                          </MotionPressable>
                        </View>
                      );
                    })}
                  </View>;
                })}
              </Reveal>
            </View>
          </ScrollView>
          <View style={[styles.footer, { paddingBottom: Math.max(16, bottom) }]}>
            <MotionPressable accessibilityRole="button" accessibilityState={{ disabled: !canApply }} disabled={!canApply}
              style={[styles.apply, !canApply && styles.applyDisabled]} pressCorners={canApply ? [28, 16] : undefined}
              onPress={() => {
                if (!draft?.end) return;
                const range = { start: draft.start, end: draft.end };
                dismiss(() => onApply(range));
              }}>
              <Text style={[styles.applyText, !canApply && styles.muted]}>Apply range</Text>
            </MotionPressable>
          </View>
        </View>
      )}
    </MotionSheet>
  );
}

const useStyles = createThemedStyles((theme) => {
  const { colors, depth } = theme;
  const neumorphic = isNeumorphicTheme(theme);
  return StyleSheet.create({
    sheet: { flex: 1, paddingTop: 10 },
    heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    title: { fontSize: 24, fontWeight: '800', color: colors.onSurface, marginStart: 16, flexShrink: 1 },
    accent: { fontSize: 15, fontWeight: '700', color: colors.primary },
    cancel: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 18 },
    scroll: { flex: 1 },
    body: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, gap: 8 },
    dates: { flexDirection: 'row', gap: 8 },
    date: { flex: 1, minHeight: 48, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: colors.surfaceHigh,
      boxShadow: neumorphic ? depth.recessed : undefined },
    muted: { fontSize: 13, color: colors.onSurfaceVariant },
    dateValue: { fontSize: 15, color: colors.onSurface, fontWeight: '700' },
    calendar: { gap: 8, ...(neumorphic && {
      backgroundColor: colors.surfaceContainer, boxShadow: depth.raised, borderRadius: 24, paddingVertical: 4,
    }) },
    monthHeading: { paddingStart: neumorphic ? 12 : 0 },
    month: { fontSize: 17, color: colors.onSurface, fontWeight: '800', flexShrink: 1 },
    arrows: { flexDirection: 'row' },
    arrow: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
    arrowFace: neumorphic ? { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
      backgroundColor: colors.surfaceHigh, boxShadow: depth.recessed } : {},
    week: { flexDirection: 'row' },
    weekday: { flex: 1, textAlign: 'center', fontSize: 12, fontWeight: '600', color: colors.onSurfaceVariant },
    cell: { flex: 1, minWidth: 0 },
    band: { position: 'absolute', top: 8, bottom: 8, borderRadius: neumorphic ? 16 : 2, backgroundColor: colors.primaryContainer,
      boxShadow: neumorphic ? depth.recessed : undefined },
    day: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
    dayFace: { width: '100%', maxWidth: 40, minHeight: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
    dayText: { fontSize: 15, color: colors.onSurface, fontVariant: ['tabular-nums'] },
    today: { borderWidth: 1, borderColor: colors.outline },
    endpoint: { backgroundColor: colors.primary, borderWidth: 0, boxShadow: neumorphic ? depth.compact : undefined },
    endpointText: { color: colors.onPrimary, fontWeight: '800' },
    disabledDay: { color: colors.onSurfaceVariant, opacity: 0.48 },
    footer: { paddingHorizontal: 16, paddingTop: 8 },
    apply: { minHeight: 56, paddingVertical: 8, paddingHorizontal: 16, borderRadius: 28, justifyContent: 'center',
      alignItems: 'center', backgroundColor: colors.primary, boxShadow: neumorphic ? depth.raised : undefined },
    applyDisabled: { backgroundColor: colors.surfaceHigh, boxShadow: neumorphic ? depth.recessed : undefined },
    applyText: { color: colors.onPrimary, fontSize: 16, fontWeight: '800' },
  });
});
