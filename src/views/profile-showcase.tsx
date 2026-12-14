import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ComponentProps } from 'react';
import { Image, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { bold, Bounce, coral, ink, mango, medium, mint, SectionTitle, Wave } from './rhythm';
import { MotionPressable } from '../motion';
import { trainingDay } from '../history';
import type { TrainingLevel } from '../ranking/ranking';
import { createThemedStyles, useTheme } from '../theme';
import type { Profile, summarizeProfileWorkouts } from '../training-profile';
import { useWeightUnit } from '../weight-unit-context';
import { formatWeight } from '../weight-units';

type Summary = ReturnType<typeof summarizeProfileWorkouts>;
type Icon = ComponentProps<typeof MaterialCommunityIcons>['name'];
const statNumber = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const compactWeight = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 });

export function ProfileCover({ photo }: { photo?: string }) {
  const styles = useStyles();
  return (
    <View aria-hidden pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Image source={photo ? { uri: photo } : require('../../assets/profile-cover.jpg')}
        style={styles.coverImage} resizeMode="cover" accessible={false} />
      <View style={styles.coverShade} />
    </View>
  );
}

export function ProfileHero({ profile, training, topInset, onSettings, onLayout }: {
  profile?: Profile;
  training?: TrainingLevel;
  topInset: number;
  onSettings: () => void;
  onLayout: (event: LayoutChangeEvent) => void;
}) {
  const { colors, pop } = useTheme();
  const styles = useStyles();
  const showFade = colors.statusBar === 'light';
  const gradientColor = showFade ? colors.surface : '#080d11';
  const handle = profile?.name.toLowerCase().replace(/^@+/, '').replace(/\s+/g, '');

  return (
    <View onLayout={onLayout} style={[styles.cover, !showFade && styles.lightCover, {
      minHeight: (pop ? 209 : 176) + topInset, paddingTop: 8 + topInset, paddingBottom: pop ? 46 : showFade ? 28 : 16,
    }]}>
      <ProfileCover photo={profile?.coverPhoto} />
      {pop && <Wave fill={colors.surface} height={40} />}
      {!pop && <View pointerEvents="none" aria-hidden style={[styles.coverFade, { height: showFade ? 54 : 72 }]}>
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="profileCoverFade" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor={gradientColor} stopOpacity={0} />
              <Stop offset="48%" stopColor={gradientColor} stopOpacity={showFade ? 0.06 : 0.08} />
              <Stop offset="77%" stopColor={gradientColor} stopOpacity={showFade ? 0.48 : 0.24} />
              <Stop offset="100%" stopColor={gradientColor} stopOpacity={showFade ? 1 : 0.4} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#profileCoverFade)" />
        </Svg>
      </View>}
      <MotionPressable accessibilityRole="button" accessibilityLabel="Settings" onPress={onSettings} style={styles.settingsButton}>
        <View style={styles.settingsButtonFace}>
          <MaterialCommunityIcons name="cog-outline" size={19} color="#fff" accessible={false} aria-hidden />
        </View>
      </MotionPressable>
      {profile && (
        <View style={styles.coverContent}>
          <View style={styles.coverIdentityRow}>
            <View style={styles.avatar} aria-hidden>
              {profile.photo
                ? <Image source={{ uri: profile.photo }} style={styles.avatarPhoto} accessible={false} />
                : <Text style={styles.initial}>{Array.from(profile.name)[0]?.toUpperCase()}</Text>}
            </View>
            <View style={styles.identity}>
              <Text accessibilityRole="header" numberOfLines={2} style={styles.name}>{profile.name}</Text>
              {handle ? <Text style={styles.handle} numberOfLines={1}>@{handle}</Text> : null}
              {profile.bio ? <Text style={styles.bio}>{profile.bio}</Text> : null}
            </View>
          </View>
          {training && (
            <View style={styles.coverLevel} accessible
              accessibilityLabel={`Level ${training.level}. ${training.daysToNext} training ${training.daysToNext === 1 ? 'day' : 'days'} to the next level.`}>
              <LevelRing training={training} />
              <Text style={styles.coverLevelText}>Level {training.level.toLocaleString()}</Text>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

export function ProfileStats({ summary }: { summary?: Summary }) {
  const styles = useStyles();
  const unit = useWeightUnit();
  const minutes = Math.floor((summary?.durationSeconds ?? 0) / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const time = days ? `${days} ${days === 1 ? 'day' : 'days'}${hours % 24 ? ` ${hours % 24}h` : ''}`
    : hours ? `${hours}h${minutes % 60 ? ` ${minutes % 60}m` : ''}`
      : summary?.durationSeconds && !minutes ? '<1m' : `${minutes}m`;
  const volume = summary && (unit === 'kg' && summary.volumeKg >= 1000
    ? `${statNumber.format(summary.volumeKg / 1000)} t` : formatWeight(summary.volumeKg, unit, compactWeight));

  return (
    <View style={styles.statRow} role="group" aria-label="Profile stats">
      <Stat icon="dumbbell" label="Workouts" value={summary?.workouts.toLocaleString() ?? '—'} />
      <Stat icon="timer-outline" value={summary ? time : '—'} accessibilityLabel={`Gym time, ${summary ? time : '—'}`} />
      <Stat icon="trending-up" value={volume ?? '—'} accessibilityLabel={`Volume, ${volume ?? '—'}`} />
    </View>
  );
}

function LevelRing({ training }: { training: TrainingLevel }) {
  const circumference = 2 * Math.PI * 8;
  const fraction = training.days / (training.days + training.daysToNext);
  return (
    <Svg width={14} height={14} viewBox="0 0 20 20" aria-hidden>
      <Circle cx={10} cy={10} r={8} strokeWidth={2.5} fill="none" stroke="#ffffff66" />
      {fraction > 0 && <Circle cx={10} cy={10} r={8} rotation={-90} origin="10, 10"
        strokeWidth={2.5} fill="none" stroke="#fff" strokeLinecap="round"
        strokeDasharray={[circumference, circumference]} strokeDashoffset={circumference * (1 - fraction)} />}
    </Svg>
  );
}

function Stat({ icon, label, value, accessibilityLabel }: {
  icon: Icon; label?: string; value: string; accessibilityLabel?: string;
}) {
  const { colors, pop } = useTheme();
  const styles = useStyles();
  if (pop) {
    const index = icon === 'dumbbell' ? 0 : icon === 'timer-outline' ? 1 : 2;
    return (
      <Bounce delay={60 * index} tilt={index === 1 ? 7 : -7} style={[styles.totals, { backgroundColor: [mint, coral, mango][index] }]}>
        <View accessible accessibilityLabel={accessibilityLabel ?? `${label}, ${value}`} style={styles.totalCopy}>
          <MaterialCommunityIcons name={icon} size={21} color={ink} aria-hidden />
          <Text style={styles.bigValue}>{value}</Text>
          <Text style={styles.totalLabel}>{label ?? (index === 1 ? 'Gym time' : 'Volume')}</Text>
        </View>
      </Bounce>
    );
  }
  return (
    <View accessible accessibilityLabel={accessibilityLabel ?? `${label}, ${value}`} style={styles.stat}>
      <MaterialCommunityIcons name={icon} size={17} color={colors.onSurface} aria-hidden />
      <Text style={styles.statValue}>{value}</Text>
      {label && <Text style={styles.statLabel}>{label}</Text>}
    </View>
  );
}

const activityWeeks = 12;
const weekdays = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const monthLabel = new Intl.DateTimeFormat(undefined, { month: 'short' });

export function ProfileActivity({ workoutsByDay, today }: { workoutsByDay: Summary['workoutsByDay']; today: Date }) {
  const styles = useStyles();
  const { pop } = useTheme();
  const dayOfWeek = (today.getDay() + 6) % 7;
  const start = new Date(today);
  start.setDate(start.getDate() - dayOfWeek - (activityWeeks - 1) * 7);
  const weeks = Array.from({ length: activityWeeks }, (_, week) => weekdays.map((_, day) => {
    const date = new Date(start);
    date.setDate(date.getDate() + week * 7 + day);
    return { date, count: workoutsByDay[trainingDay(date)] ?? 0, future: week === activityWeeks - 1 && day > dayOfWeek };
  }));
  const active = weeks.flat().filter(({ count, future }) => !future && count > 0).length;

  return (
    <View style={styles.panel}>
      {pop ? <SectionTitle icon="calendar-check" color={mint}>Training activity</SectionTitle>
        : <Text accessibilityRole="header" style={styles.title}>Training activity</Text>}
      <View accessible accessibilityLabel={`${active} training ${active === 1 ? 'day' : 'days'} across the last 12 weeks`} style={styles.calendar}>
        <View style={styles.weekdayColumn} aria-hidden>
          {weekdays.map((label, index) => <Text key={index} style={styles.weekday}>{index % 2 === 0 ? label : ' '}</Text>)}
        </View>
        {weeks.map((week, index) => {
          const date = week[0].date;
          const month = index === 0 || date.getMonth() !== weeks[index - 1][0].date.getMonth() ? monthLabel.format(date) : undefined;
          return (
            <View key={trainingDay(date)} style={styles.week} aria-hidden>
              {month && <Text style={[styles.month, index >= activityWeeks - 2 && styles.lastMonth]} numberOfLines={1}>{month}</Text>}
              {week.map(({ date, count, future }) => (
                <View key={trainingDay(date)} style={[styles.day, count > 0 && styles.activeDay, count > 1 && styles.multipleDay,
                  future && styles.futureDay]} />
              ))}
            </View>
          );
        })}
      </View>
      <Text style={styles.body}>{active} training {active === 1 ? 'day' : 'days'}</Text>
    </View>
  );
}

const useStyles = createThemedStyles(({ display, colors, depth, pop }) => StyleSheet.create({
  totals: { flexBasis: '27%', flexGrow: 1, borderRadius: 27, paddingVertical: 14, paddingHorizontal: 4 },
  totalCopy: { alignItems: 'center', gap: 3 },
  totalLabel: { ...medium, fontSize: 13, color: ink },
  bigValue: { ...bold, fontSize: 20, color: ink, textAlign: 'center' },
  cover: { overflow: 'hidden', backgroundColor: '#182024', paddingHorizontal: 20, gap: 8 },
  lightCover: pop ? {} : { borderBottomLeftRadius: 18, borderBottomRightRadius: 18,
    boxShadow: '0 3px 6px rgba(16, 24, 36, 0.16), 0 10px 22px rgba(16, 24, 36, 0.13)' },
  coverFade: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  settingsButton: { width: 48, minHeight: 48, alignSelf: 'flex-end', alignItems: 'flex-end', justifyContent: 'center' },
  settingsButtonFace: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#141a20dd', boxShadow: '0 2px 8px rgba(0, 0, 0, 0.28)' },
  coverContent: { marginTop: 'auto', flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  coverImage: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
  coverShade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(8, 13, 17, 0.60)' },
  coverIdentityRow: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  identity: { flex: 1, minWidth: 0, gap: 2 },
  avatar: { width: 66, height: 66, borderRadius: 33, borderWidth: 2, borderColor: '#ffffff80',
    overflow: 'hidden', backgroundColor: colors.primaryContainer, alignItems: 'center', justifyContent: 'center' },
  avatarPhoto: { width: '100%', height: '100%' },
  initial: { color: colors.onPrimaryContainer, fontSize: 30, fontWeight: '800' },
  name: { color: '#fff', fontSize: pop ? 29 : 20, lineHeight: pop ? 34 : 24, fontWeight: '900', ...display },
  handle: { color: '#e3e7eb', fontSize: 14, lineHeight: 18 },
  bio: { color: '#f1f2f3', fontSize: 13, lineHeight: 18, marginTop: 3 },
  coverLevel: { flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 8, paddingVertical: 4, borderRadius: 100, backgroundColor: '#141a20cc' },
  coverLevelText: { color: '#fff', fontSize: 12, fontWeight: '800', flexShrink: 1 },
  statRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stat: { flexDirection: 'row', flexShrink: 0, maxWidth: '100%', minHeight: 34, borderRadius: 100,
    paddingHorizontal: 10, paddingVertical: 6, gap: 5, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.surfaceContainer, boxShadow: depth.compact },
  statValue: { color: colors.onSurface, flexShrink: 1, fontSize: 14, fontWeight: '900', fontVariant: ['tabular-nums'], ...display },
  statLabel: { color: colors.onSurfaceVariant, flexShrink: 1, fontSize: 13 },
  panel: { gap: 12, padding: pop ? 0 : 14, borderRadius: 24, backgroundColor: pop ? colors.surface : colors.surfaceContainer, boxShadow: depth.compact,
    borderWidth: pop ? 0 : 1, borderColor: colors.outlineVariant },
  title: { color: colors.onSurface, fontSize: 18, fontWeight: '900', flexShrink: 1, ...display },
  body: { color: colors.onSurfaceVariant, fontSize: 13, lineHeight: 18 },
  calendar: { flexDirection: 'row', gap: 3, paddingTop: 21 },
  weekdayColumn: { width: 13, gap: 3 },
  week: { flex: 1, minWidth: 0, gap: 3 },
  month: { position: 'absolute', top: -21, left: 0, width: 48, color: colors.onSurfaceVariant, fontSize: 10, lineHeight: 17 },
  lastMonth: { left: undefined, right: 0, textAlign: 'right' },
  weekday: { height: 13, fontSize: 9, lineHeight: 13, color: colors.onSurfaceVariant },
  day: { height: 13, borderRadius: pop ? 8 : 3, backgroundColor: colors.surfaceHigh, borderWidth: 1, borderColor: colors.outlineVariant },
  activeDay: { backgroundColor: colors.primary, borderColor: colors.primary },
  multipleDay: { borderWidth: 2, borderColor: colors.onPrimary },
  futureDay: { opacity: 0 },
}));
