import Icon from '@expo/vector-icons/MaterialCommunityIcons';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useState, type ReactNode } from 'react';
import { Image, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { calendarDays, dateForDay, trainingDay } from '../history';
import { MotionPressable, Reveal } from '../motion';
import type { TrainingLevel } from '../ranking/ranking';
import { createThemedStyles, useTheme } from '../theme';
import type { Profile, summarizeProfileWorkouts } from '../training-profile';
import { useWeightUnit } from '../weight-unit-context';
import { formatWeight } from '../weight-units';
import { bold, ink, mango, marine, medium, mint, paper } from './rhythm';

type Summary = ReturnType<typeof summarizeProfileWorkouts>;
const compact = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 });
const monthLabel = new Intl.DateTimeFormat(undefined, { month: 'short' });

export function ProfileHero({ profile, training, summary, topInset, onSettings, onLayout, spotlight, switcher }: {
  spotlight: ReactNode; switcher: ReactNode;
  profile?: Profile; training?: TrainingLevel; summary?: Summary; topInset: number;
  onSettings: () => void; onLayout: (event: LayoutChangeEvent) => void;
}) {
  const styles = useStyles();
  const unit = useWeightUnit();
  const minutes = Math.round((summary?.durationSeconds ?? 0) / 60);
  const time = minutes >= 60 ? compact.format(minutes / 60) + 'h' : minutes + 'm';
  const stats = [
    ['Workouts', summary?.workouts.toLocaleString()], ['Gym time', summary && time],
    ['Volume', summary && (summary.estimatedVolume ? '≈' : '') + formatWeight(summary.volumeKg, unit, compact)],
  ];
  return <View>
    <View onLayout={onLayout} style={[styles.cover, { paddingTop: topInset }]}>
      <Image source={profile?.coverPhoto ? { uri: profile.coverPhoto } : require('../../assets/profile-cover.jpg')}
        style={styles.image} resizeMode="cover" accessible={false} />
      <View style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden>
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="profileFade" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0" stopColor={ink} stopOpacity={0.68} />
              <Stop offset=".31" stopColor={ink} stopOpacity={0.1} />
              <Stop offset=".67" stopColor={ink} stopOpacity={0.85} />
              <Stop offset=".95" stopColor={ink} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#profileFade)" />
        </Svg>
      </View>
      <View style={styles.stage}>
        <View style={styles.pennant}>
          <View style={styles.identity}>
            <Text style={styles.name} numberOfLines={3} adjustsFontSizeToFit accessibilityRole="header">{profile?.name}</Text>
            <View style={styles.rule}><View style={styles.diamond} /></View>
            <View style={styles.ring}>
              <View style={styles.avatar} aria-hidden>
                {profile?.photo ? <Image source={{ uri: profile.photo }} style={styles.image} /> :
                  <Text style={styles.initial}>{Array.from(profile?.name ?? '')[0]?.toUpperCase()}</Text>}
              </View>
            </View>
            {training && <View style={styles.level} accessible accessibilityLabel={`Level ${training.level}, ${training.daysToNext} training days to the next level`}>
              <Text style={styles.levelText}>Lv. {training.level}</Text>
              <View style={styles.bar}>
                {Array.from({ length: 5 }, (_, i) => <View key={i} style={[styles.tick, i < training.days && styles.filled]} />)}
              </View>
            </View>}
          </View>
          <Svg width="100%" height={24} viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden>
            <Path d="M0 0 H100 L50 24Z" fill={marine} />
            <Path d="M3 0 50 20 97 0" stroke={mint} strokeWidth={1.5} fill="none" />
          </Svg>
        </View>
        <View style={styles.feature}>
          <View style={styles.top}>
            {!!profile?.bio && <Text style={styles.coverBio}>{profile.bio}</Text>}
            <MotionPressable accessibilityRole="button" accessibilityLabel="Settings" onPress={onSettings} style={styles.settings}>
              <Icon name="cog-outline" size={23} color={paper} />
            </MotionPressable>
          </View>
          {spotlight}
        </View>
      </View>
      {switcher}
    </View>
    <View style={styles.stats}>
      {stats.map(([label, value]) => <View style={styles.stat} key={label} accessible accessibilityLabel={label + ', ' + (value ?? '—')}>
        <Text style={[styles.value, value && value.length > 7 ? { fontSize: 16 } : null]} numberOfLines={1} adjustsFontSizeToFit>{value ?? '—'}</Text>
        <Text style={styles.caption}>{label}</Text>
      </View>)}
    </View>
  </View>;
}

type Activity = { workoutsByDay: Summary['workoutsByDay']; today: string };
export function ProfileActivity({ workoutsByDay, today, onOpen }: Activity & { onOpen: () => void }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const start = dateForDay(today);
  start.setDate(start.getDate() - (start.getDay() + 6) % 7 - 11 * 7);
  const days = Array.from({ length: 84 }, (_, index) => {
    const date = new Date(start);
    date.setDate(date.getDate() + index);
    return trainingDay(date);
  });
  const active = days.filter(day => day <= today && workoutsByDay[day]).length;
  return <MotionPressable accessibilityRole="button" accessibilityLabel={`Training activity, ${active} days in 12 weeks. View full year`}
    style={styles.panel} onPress={onOpen} pressCorners={[24, 16]}>
    <View style={styles.row}>
      <Text style={styles.heading}>Training activity</Text>
      <Text style={styles.link}>Full year</Text>
      <Icon name="arrow-top-right" color={colors.primary} size={18} />
    </View>
    <View aria-hidden style={styles.matrix}>
      {Array.from({ length: 12 }, (_, week) => <View key={week} style={styles.week}>
        {days.slice(week * 7, week * 7 + 7).map(day => <View key={day} style={[styles.dot,
          workoutsByDay[day] > 0 && styles.trained, workoutsByDay[day] > 1 && styles.double, day > today && styles.empty]} />)}
      </View>)}
    </View>
    <Text style={styles.bio}>{active} training {active === 1 ? 'day' : 'days'} in the last 12 weeks</Text>
  </MotionPressable>;
}

export function ActivityScreen({ workoutsByDay, today, onHistory }: Activity & { onHistory: (day: string) => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const thisYear = Number(today.slice(0, 4));
  const [year, setYear] = useState(thisYear);
  const dates = Object.keys(workoutsByDay).filter(day => day.startsWith(year + '-') && day <= today);
  const count = dates.reduce((n, day) => n + workoutsByDay[day], 0);
  return <>
    <View style={styles.row}>
      {[-1, 1].map(step => {
        const disabled = step > 0 && year >= thisYear || step < 0 && year <= 1000;
        return <MotionPressable key={step} accessibilityRole="button" accessibilityLabel={step < 0 ? 'Previous year' : 'Next year'}
          disabled={disabled} onPress={() => setYear(year + step)} style={[styles.arrow, disabled && styles.disabled]}>
          <Icon name={step < 0 ? 'chevron-left' : 'chevron-right'} color={colors.onSurface} size={24} />
        </MotionPressable>;
      }).flatMap((button, i) => i ? [<Text key="year" accessibilityLiveRegion="polite" style={styles.year}>{year}</Text>, button] : [button])}
    </View>
    <Text style={styles.bio}>{dates.length} training {dates.length === 1 ? 'day' : 'days'} · {count} {count === 1 ? 'workout' : 'workouts'}</Text>
    <Reveal change={year} style={styles.months}>
      {Array.from({ length: 12 }, (_, i) => {
        const month = year + '-' + String(i + 1).padStart(2, '0');
        const label = monthLabel.format(dateForDay(month));
        const grid = calendarDays(month);
        const trained = grid.filter((day): day is string => !!day && day <= today && !!workoutsByDay[day]);
        const future = month > today.slice(0, 7);
        return <MotionPressable key={month} accessibilityRole="button" disabled={future}
          accessibilityLabel={`${label} ${year}, ${trained.length} training days. Open in History`}
          onPress={() => onHistory(trained.at(-1) ?? month + '-01')} style={[styles.month, future && styles.disabled]}>
          <View style={styles.row}>
            <Text style={styles.monthName}>{label}</Text>
            <Text style={styles.caption}>{trained.length}</Text>
          </View>
          {Array.from({ length: grid.length / 7 }, (_, row) =>
            <View key={row} style={styles.matrix} aria-hidden>
              {grid.slice(row * 7, row * 7 + 7).map((day, idx) =>
                <View key={idx} style={[styles.cell, !day && styles.empty, day && workoutsByDay[day] > 0 ? styles.trained : null,
                  day && workoutsByDay[day] > 1 ? styles.double : null]} />)}
            </View>)}
        </MotionPressable>;
      })}
    </Reveal>
  </>;
}

const useStyles = createThemedStyles(({ colors, display, pop }) => StyleSheet.create({
  cover: { backgroundColor: ink, paddingHorizontal: 16, gap: 16, paddingBottom: 8 },
  image: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stage: { flexDirection: 'row', gap: 10 },
  pennant: { width: '32%', maxWidth: 148, minWidth: 95, alignSelf: 'flex-start' },
  identity: { alignItems: 'center', paddingHorizontal: 5, paddingTop: 20, paddingBottom: 14, gap: 14, backgroundColor: marine },
  name: { ...bold, fontSize: 21, color: paper, textAlign: 'center' },
  rule: { width: '78%', height: 1, backgroundColor: mint, alignItems: 'center', justifyContent: 'center' },
  diamond: { width: 8, height: 8, backgroundColor: mint, transform: [{ rotate: '45deg' }] },
  ring: { borderRadius: 80, width: '86%', maxWidth: 102, padding: 4, borderWidth: 2, borderColor: mint },
  avatar: { width: '100%', aspectRatio: 1, borderRadius: 72, backgroundColor: mint, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  initial: { ...bold, fontSize: 36, color: ink },
  level: { alignItems: 'center', width: '86%', gap: 10 },
  levelText: { ...bold, backgroundColor: ink, color: paper, fontSize: 14, paddingHorizontal: 12, paddingVertical: 4, overflow: 'hidden', borderRadius: 20, marginTop: -24 },
  bar: { width: '100%', flexDirection: 'row', gap: 2 },
  tick: { flex: 1, height: 5, borderRadius: 1, backgroundColor: ink },
  filled: { backgroundColor: mango },
  feature: { flex: 1, justifyContent: 'space-between', gap: 12 },
  top: { flexDirection: 'row', alignItems: 'flex-start', paddingTop: 8, gap: 6 },
  coverBio: { ...medium, flex: 1, paddingTop: 10, fontSize: 14, lineHeight: 19, color: paper, textShadowColor: ink, textShadowRadius: 4 },
  settings: { marginStart: 'auto', width: 48, height: 48, borderRadius: 24, justifyContent: 'center', alignItems: 'center', backgroundColor: ink },
  stats: { marginTop: 4, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4, paddingVertical: 10 },
  stat: { flex: 1, minWidth: 54, alignItems: 'center' },
  value: { maxWidth: '100%', color: colors.onSurface, fontSize: 19, fontWeight: '800', ...display },
  caption: { color: colors.onSurfaceVariant, fontSize: 12, textAlign: 'center' },
  bio: { color: colors.onSurfaceVariant, fontSize: 15, lineHeight: 21 },
  panel: { backgroundColor: colors.surfaceContainer, padding: 16, gap: 12 },
  heading: { flex: 1, color: colors.onSurface, fontSize: 19, fontWeight: '800', ...display },
  link: { color: colors.primary, fontSize: 14, fontWeight: '700' },
  matrix: { flexDirection: 'row', gap: 3 },
  week: { flex: 1, gap: 3 },
  dot: { height: 10, borderRadius: 4, backgroundColor: colors.surfaceHigh },
  trained: { backgroundColor: colors.primary },
  double: { backgroundColor: colors.onTertiaryContainer },
  empty: { opacity: 0 },
  arrow: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceHigh, borderRadius: 24 },
  disabled: { opacity: 0.4 },
  year: { flex: 1, fontWeight: '800', ...display, fontSize: 26, color: colors.onSurface, textAlign: 'center' },
  months: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  month: { flexBasis: '30%', minWidth: 88, flexGrow: 1, backgroundColor: colors.surfaceContainer, padding: 9, borderRadius: 16, gap: 3 },
  monthName: { flex: 1, color: colors.onSurface, fontSize: 15, fontWeight: '700', ...display },
  cell: { flex: 1, aspectRatio: 1, backgroundColor: colors.surfaceHigh, borderRadius: 3 },
}));
