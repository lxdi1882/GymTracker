import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useContext, useLayoutEffect, useRef } from 'react';
import { Animated, Image, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { MotionPressable, ReducedMotion, Reveal, motion } from '../motion';
import { type TrainingLevel } from '../ranking';
import { createThemedStyles, useTheme } from '../theme';
import type { Profile } from '../training-profile';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const radius = 39;
const circumference = 2 * Math.PI * radius;

function TrainingLevelRing({ training, compact }: { training?: TrainingLevel; compact: boolean }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const reduced = useContext(ReducedMotion);
  const progress = useRef(new Animated.Value(0)).current;
  const days = training?.days ?? 0;
  const total = training ? days + training.daysToNext : 5;
  const fraction = days / total;
  const size = compact ? 68 : 92;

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
    <View style={[styles.level, compact && styles.compactLevel]} accessible accessibilityRole={training ? 'progressbar' : undefined}
      accessibilityLabel={training ? `Training level ${training.level}` : 'Training level'}
      aria-valuemin={training ? 0 : undefined} aria-valuemax={training ? total : undefined} aria-valuenow={training?.days}
      aria-valuetext={training ? `${days} of ${total} training days toward level ${training.level + 1}` : undefined}>
      <View style={[styles.ring, { width: size, height: size }, compact && styles.compactRing]}>
        <Svg width={size} height={size} viewBox="0 0 92 92" style={StyleSheet.absoluteFill} aria-hidden>
          <Circle cx={46} cy={46} r={radius} stroke={compact ? colors.outlineVariant : colors.chartGrid} strokeWidth={6} fill="none" />
          <AnimatedCircle cx={46} cy={46} r={radius} origin="46, 46" rotation={-90}
            stroke={compact ? colors.primary : colors.secondaryContainer} strokeWidth={6} strokeLinecap="round" fill="none"
            strokeDasharray={[circumference, circumference]}
            strokeDashoffset={progress.interpolate({ inputRange: [0, 1], outputRange: [circumference, 0] })} />
        </Svg>
        <Text style={[styles.levelLabel, compact && styles.compactLevelLabel]} maxFontSizeMultiplier={1.4}>Level</Text>
        <Text style={[styles.levelValue, compact && styles.compactLevelValue]} maxFontSizeMultiplier={1.4}>{training?.level ?? '—'}</Text>
      </View>
      {training && !compact && <Text style={styles.levelHint}>{training.daysToNext} {training.daysToNext === 1 ? 'day' : 'days'} to Level {training.level + 1}</Text>}
    </View>
  );
}

export function HomeProfile({ profile, training, streak, onOpen, actionLabel, compact = false }: {
  profile: Profile;
  training?: TrainingLevel;
  streak?: number;
  onOpen: () => void;
  actionLabel?: string;
  compact?: boolean;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const streakLabel = streak === undefined ? undefined : `${streak}-week streak`;
  const profileLabel = actionLabel ?? `Open profile for ${profile.name}`;
  return (
    <Reveal change="profile" distance={9} style={compact ? undefined : styles.card}>
      <View style={styles.header}>
        <MotionPressable accessibilityRole="button" accessibilityLabel={streakLabel ? `${profileLabel}. ${streakLabel}` : profileLabel}
          onPress={onOpen} style={compact ? styles.compactProfile : styles.profile}>
          <View style={styles.identity}>
            <View style={[styles.avatar, compact && styles.compactAvatar]} aria-hidden>
              {profile.photo ? <Image source={{ uri: profile.photo }} style={[styles.photo, compact && styles.compactPhoto]} accessible={false} />
                : <Text style={[styles.initial, compact && styles.compactInitial]} maxFontSizeMultiplier={1.4}>{profile.name.slice(0, 1).toUpperCase()}</Text>}
            </View>
            <View style={styles.identityCopy}>
              <View style={styles.nameRow}>
                <Text accessibilityRole="header" style={[styles.name, compact && styles.compactName]}>{profile.name}</Text>
                {!actionLabel && <MaterialCommunityIcons name="chevron-right" size={16} color={colors.onSurfaceVariant} accessible={false} aria-hidden />}
              </View>
              {streakLabel && <Text style={styles.streak}>{streakLabel}</Text>}
              {actionLabel && <Text style={styles.profileLink}>{actionLabel} <MaterialCommunityIcons name="chevron-right" size={14} accessible={false} /></Text>}
            </View>
          </View>
        </MotionPressable>
        {(!compact || training) && <TrainingLevelRing training={training} compact={compact} />}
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
  compactProfile: { flex: 1, minWidth: 104, minHeight: 48, justifyContent: 'center' },
  compactAvatar: { width: 68, height: 68, borderRadius: 34, borderColor: colors.outlineVariant,
    backgroundColor: colors.surfaceContainer, boxShadow: depth.compact },
  initial: { color: colors.onPrimaryContainer, fontSize: 25, fontWeight: '900' },
  compactInitial: { color: colors.onSurface, fontSize: 30 },
  identityCopy: { flexShrink: 1, gap: 3 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  photo: { width: 48, height: 48, borderRadius: 24 },
  compactPhoto: { width: 64, height: 64, borderRadius: 32 },
  profileLink: { color: colors.secondaryContainer, fontSize: 14, fontWeight: '700' },
  name: { color: colors.chartInk, fontSize: 25, fontWeight: '900', flexShrink: 1 },
  streak: { color: colors.onSurfaceVariant, fontSize: 13, fontWeight: '600' },
  compactName: { color: colors.onSurface, fontSize: 18 },
  level: { width: 104, gap: 4, alignItems: 'center' },
  compactLevel: { width: 68 },
  ring: { alignItems: 'center', justifyContent: 'center' },
  compactRing: { borderRadius: 34, backgroundColor: colors.surfaceContainer, boxShadow: depth.recessed },
  levelLabel: { color: colors.chartLine, fontSize: 11, fontWeight: '700' },
  levelValue: { color: colors.chartInk, fontSize: 28, fontWeight: '900', fontVariant: ['tabular-nums'] },
  compactLevelLabel: { color: colors.onSurfaceVariant, fontSize: 10 },
  compactLevelValue: { color: colors.onSurface, fontSize: 22, lineHeight: 24 },
  levelHint: { color: colors.chartInk, fontSize: 12, fontWeight: '600', textAlign: 'center' },
}));
