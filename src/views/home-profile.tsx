import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useContext, useLayoutEffect, useRef } from 'react';
import { Animated, Image, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { MotionPressable, ReducedMotion, Reveal, motion } from '../motion';
import { type TrainingLevel } from '../ranking';
import { createThemedStyles, useTheme } from '../theme';
import type { Profile } from '../training-profile';
import type { WeeklyWorkouts } from '../weekly-workouts';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const radius = 39;
const circumference = 2 * Math.PI * radius;

function TrainingLevelRing({ training }: { training?: TrainingLevel }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const reduced = useContext(ReducedMotion);
  const progress = useRef(new Animated.Value(0)).current;
  const days = training?.days ?? 0;
  const total = training ? days + training.daysToNext : 5;
  const fraction = days / total;

  useLayoutEffect(() => {
    if (reduced) {
      progress.setValue(fraction);
      return;
    }
    const fill = Animated.spring(progress, {
      toValue: fraction, ...motion.spatial, overshootClamping: true, useNativeDriver: false, isInteraction: false,
    });
    fill.start();
    return () => fill.stop();
  }, [fraction, progress, reduced]);

  return (
    <View style={styles.level} accessible accessibilityRole={training ? 'progressbar' : undefined}
      accessibilityLabel={training ? `Training level ${training.level}` : 'Training level'}
      aria-valuemin={training ? 0 : undefined} aria-valuemax={training ? total : undefined} aria-valuenow={training?.days}
      aria-valuetext={training ? `${days} of ${total} training days toward level ${training.level + 1}` : undefined}>
      <View style={styles.ring}>
        <Svg width={92} height={92} viewBox="0 0 92 92" style={StyleSheet.absoluteFill} aria-hidden>
          <Circle cx={46} cy={46} r={radius} stroke={colors.chartGrid} strokeWidth={6} fill="none" />
          <AnimatedCircle cx={46} cy={46} r={radius} origin="46, 46" rotation={-90}
            stroke={colors.secondaryContainer} strokeWidth={6} strokeLinecap="round" fill="none"
            strokeDasharray={[circumference, circumference]}
            strokeDashoffset={progress.interpolate({ inputRange: [0, 1], outputRange: [circumference, 0] })} />
        </Svg>
        <Text style={styles.levelLabel} maxFontSizeMultiplier={1.4}>Level</Text>
        <Text style={styles.levelValue} maxFontSizeMultiplier={1.4}>{training?.level ?? '—'}</Text>
      </View>
      {training && <Text style={styles.levelHint}>{training.daysToNext} {training.daysToNext === 1 ? 'day' : 'days'} to Level {training.level + 1}</Text>}
    </View>
  );
}

export function HomeProfile({ profile, training, weeklyWorkouts, onOpen, actionLabel }: {
  profile: Profile;
  training?: TrainingLevel;
  weeklyWorkouts?: WeeklyWorkouts;
  onOpen: () => void;
  actionLabel?: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const streak = weeklyWorkouts && `${weeklyWorkouts.streak}-week streak`;
  const progress = weeklyWorkouts && `${weeklyWorkouts.thisWeek} of ${weeklyWorkouts.goal} training days this week`;
  const profileLabel = actionLabel ?? `Open profile for ${profile.name}`;
  return (
    <Reveal change="profile" distance={9} style={styles.card}>
      <View style={styles.header}>
        <MotionPressable accessibilityRole="button" accessibilityLabel={streak ? `${profileLabel}. ${streak}. ${progress}.` : profileLabel}
          onPress={onOpen} style={styles.profile}>
          <View style={styles.identity}>
            <View style={[styles.avatar, !actionLabel && styles.homeAvatar]} aria-hidden>
              {profile.photo ? <Image source={{ uri: profile.photo }} style={[styles.photo, !actionLabel && styles.homePhoto]} accessible={false} />
                : <Text style={[styles.initial, !actionLabel && styles.homeInitial]} maxFontSizeMultiplier={1.4}>{profile.name.slice(0, 1).toUpperCase()}</Text>}
            </View>
            <View style={styles.identityCopy}>
              <View style={styles.nameRow}>
                <Text accessibilityRole="header" style={styles.name}>{profile.name}</Text>
                {!actionLabel && <MaterialCommunityIcons name="chevron-right" size={16} color={colors.chartInk} accessible={false} aria-hidden />}
              </View>
              {weeklyWorkouts && <Text style={styles.streak}>{streak} · {weeklyWorkouts.thisWeek}/{weeklyWorkouts.goal}</Text>}
              {actionLabel && <Text style={styles.profileLink}>{actionLabel} <MaterialCommunityIcons name="chevron-right" size={14} accessible={false} /></Text>}
            </View>
          </View>
        </MotionPressable>
        <TrainingLevelRing training={training} />
      </View>
    </Reveal>
  );
}

const useStyles = createThemedStyles(({ colors, depth }) => StyleSheet.create({
  card: { borderRadius: 30, backgroundColor: colors.chartSurface, padding: 16, boxShadow: depth.raised },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  profile: { flexGrow: 1, flexBasis: '54%', minWidth: 120, gap: 8 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  avatar: {
    width: 52, height: 52, borderRadius: 26, borderWidth: 2, borderColor: colors.chartLine,
    backgroundColor: colors.primaryContainer, alignItems: 'center', justifyContent: 'center',
  },
  homeAvatar: { width: 68, height: 68, borderRadius: 34 },
  initial: { color: colors.onPrimaryContainer, fontSize: 25, fontWeight: '900' },
  homeInitial: { fontSize: 32 },
  identityCopy: { flexShrink: 1, gap: 3 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  streak: { color: colors.chartInk, fontSize: 13, fontWeight: '700' },
  photo: { width: 48, height: 48, borderRadius: 24 },
  homePhoto: { width: 64, height: 64, borderRadius: 32 },
  profileLink: { color: colors.secondaryContainer, fontSize: 14, fontWeight: '700' },
  name: { color: colors.chartInk, fontSize: 25, fontWeight: '900', flexShrink: 1 },
  level: { width: 104, gap: 4, alignItems: 'center' },
  ring: { width: 92, height: 92, alignItems: 'center', justifyContent: 'center' },
  levelLabel: { color: colors.chartLine, fontSize: 11, fontWeight: '700' },
  levelValue: { color: colors.chartInk, fontSize: 28, fontWeight: '900', fontVariant: ['tabular-nums'] },
  levelHint: { color: colors.chartInk, fontSize: 12, fontWeight: '600', textAlign: 'center' },
}));
