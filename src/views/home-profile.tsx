import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useContext, useLayoutEffect, useRef, type ComponentPropsWithRef } from 'react';
import { Animated, Image, Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { MotionPressable, ReducedMotion, Reveal, motion } from '../motion';
import { type TrainingLevel } from '../ranking/ranking';
import { createThemedStyles, useTheme } from '../theme';
import type { Profile } from '../training-profile';

// React Native Animated adds a native-only prop that SVG forwards to the DOM.
function WebCircle({ collapsable: _, ...props }: ComponentPropsWithRef<typeof Circle> & { collapsable?: boolean }) {
  return <Circle {...props} />;
}
export const AnimatedCircle = Animated.createAnimatedComponent(Platform.OS === 'web' ? WebCircle : Circle);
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
  const size = compact ? 50 : 76;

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
      <View style={[styles.ring, compact && styles.compactRing, { width: size, height: size, borderRadius: size / 2 }]}>
        <Svg width={size} height={size} viewBox="0 0 92 92" style={StyleSheet.absoluteFill} aria-hidden>
          <Circle cx={46} cy={46} r={radius} stroke={compact ? '#ffffff66' : colors.outlineVariant} strokeWidth={6} fill="none" />
          <AnimatedCircle cx={46} cy={46} r={radius} transform="rotate(-90 46 46)"
            stroke={compact ? '#fff' : colors.primary} strokeWidth={6} strokeLinecap="round" fill="none"
            strokeDasharray={[circumference, circumference]}
            strokeDashoffset={progress.interpolate({ inputRange: [0, 1], outputRange: [circumference, 0] })} />
        </Svg>
        <Text style={[styles.levelLabel, compact && styles.compactLevelLabel]} maxFontSizeMultiplier={1.4}>Level</Text>
        <Text style={[styles.levelValue, compact && styles.compactLevelValue]} maxFontSizeMultiplier={1.4}>{training?.level ?? '—'}</Text>
      </View>
      {training && !compact && <Text style={styles.levelHint}>
        {training.daysToNext} {training.daysToNext === 1 ? 'day' : 'days'} to Level{'\u00a0'}{training.level + 1}
      </Text>}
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
    <Reveal change="profile" distance={9} style={compact ? styles.compactCard : styles.card}>
      <View style={[styles.header, compact && styles.compactHeader]}>
        <MotionPressable accessibilityRole="button" accessibilityLabel={streakLabel ? `${profileLabel}. ${streakLabel}` : profileLabel}
          onPress={onOpen} pressCorners={compact ? undefined : [24, 16]} style={compact ? styles.compactProfile : styles.profile}>
          <View style={styles.identity}>
            <View style={[styles.avatar, compact && styles.compactAvatar]} aria-hidden>
              {profile.photo ? <Image source={{ uri: profile.photo }} style={[styles.photo, compact && styles.compactPhoto]} accessible={false} />
                : <Text style={[styles.initial, compact && styles.compactInitial]} maxFontSizeMultiplier={1.4}>{profile.name.slice(0, 1).toUpperCase()}</Text>}
            </View>
            <View style={[styles.identityCopy, compact && styles.compactIdentityCopy]}>
              <View style={styles.nameRow}>
                <Text accessibilityRole="header" numberOfLines={compact ? 1 : undefined} style={[styles.name, compact && styles.compactName]}>{profile.name}</Text>
                {!actionLabel && <MaterialCommunityIcons name="chevron-right" size={16} color={compact ? '#e3e7eb' : colors.onSurfaceVariant} accessible={false} aria-hidden />}
              </View>
              {streakLabel && <Text style={[styles.streak, compact && styles.compactStreak]}>{streakLabel}</Text>}
              {actionLabel && <Text style={styles.profileLink}>{actionLabel} <MaterialCommunityIcons name="chevron-right" size={14} accessible={false} /></Text>}
            </View>
          </View>
        </MotionPressable>
        {(!compact || training) && <TrainingLevelRing training={training} compact={compact} />}
      </View>
    </Reveal>
  );
}

const useStyles = createThemedStyles(({ display, colors, depth }) => StyleSheet.create({
  card: { borderRadius: 30, backgroundColor: colors.surfaceContainer, padding: 16, boxShadow: depth.raised },
  compactCard: { minHeight: 64, borderRadius: 18, overflow: 'hidden', backgroundColor: '#182024', boxShadow: depth.compact,
    paddingHorizontal: 10, paddingVertical: 7, justifyContent: 'center' },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  compactHeader: { flexWrap: 'nowrap', gap: 8 },
  profile: { flexGrow: 1, flexBasis: '54%', minWidth: 120, gap: 8 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  avatar: {
    width: 76, height: 76, borderRadius: 38, borderWidth: 2, borderColor: colors.outlineVariant,
    backgroundColor: colors.surfaceContainer, boxShadow: depth.compact, alignItems: 'center', justifyContent: 'center',
  },
  compactProfile: { flex: 1, minWidth: 0, minHeight: 48, justifyContent: 'center' },
  compactAvatar: { width: 48, height: 48, borderRadius: 24, borderColor: '#ffffff80', boxShadow: 'none' },
  initial: { color: colors.onSurface, fontSize: 34, fontWeight: '900', ...display },
  compactInitial: { fontSize: 22 },
  identityCopy: { flexShrink: 1, gap: 3 },
  compactIdentityCopy: { flex: 1, minWidth: 0, gap: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  photo: { width: 72, height: 72, borderRadius: 36 },
  compactPhoto: { width: 44, height: 44, borderRadius: 22 },
  profileLink: { color: colors.primary, fontSize: 14, fontWeight: '700' },
  name: { color: colors.onSurface, fontSize: 25, fontWeight: '900', flexShrink: 1, ...display },
  streak: { color: colors.onSurfaceVariant, fontSize: 13, fontWeight: '600' },
  compactStreak: { color: '#e3e7eb' },
  compactName: { color: '#fff', fontSize: 16 },
  level: { width: 88, gap: 4, alignItems: 'center' },
  compactLevel: { width: 50 },
  ring: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceContainer, boxShadow: depth.recessed },
  compactRing: { backgroundColor: '#141a20cc', boxShadow: 'none' },
  levelLabel: { color: colors.onSurfaceVariant, fontSize: 11, fontWeight: '700' },
  levelValue: { color: colors.onSurface, fontSize: 24, fontWeight: '900', fontVariant: ['tabular-nums'], ...display },
  compactLevelLabel: { color: '#e3e7eb', fontSize: 9 },
  compactLevelValue: { color: '#fff', fontSize: 16, lineHeight: 18 },
  levelHint: { color: colors.onSurfaceVariant, fontSize: 12, fontWeight: '600', textAlign: 'center' },
}));
