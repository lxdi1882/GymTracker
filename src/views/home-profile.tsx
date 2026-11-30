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

export function HomeProfile({ profile, training, onOpen, actionLabel }: {
  profile: Profile;
  training?: TrainingLevel;
  onOpen: () => void;
  actionLabel?: string;
}) {
  const styles = useStyles();
  return (
    <Reveal change="profile" distance={9} style={styles.card}>
      <View style={styles.header}>
        <MotionPressable accessibilityRole="button" accessibilityLabel={actionLabel ?? `Open profile for ${profile.name}`}
          onPress={onOpen} style={styles.profile}>
          <View style={styles.identity}>
            <View style={styles.avatar} aria-hidden>
              {profile.photo ? <Image source={{ uri: profile.photo }} style={styles.photo} accessible={false} />
                : <Text style={styles.initial} maxFontSizeMultiplier={1.4}>{profile.name.slice(0, 1).toUpperCase()}</Text>}
            </View>
            <View style={styles.identityCopy}>
              <Text accessibilityRole="header" style={styles.name}>{profile.name}</Text>
              <Text style={styles.profileLink}>{actionLabel ?? 'Profile'} <MaterialCommunityIcons name="chevron-right" size={14} accessible={false} /></Text>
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
  initial: { color: colors.onPrimaryContainer, fontSize: 25, fontWeight: '900' },
  identityCopy: { flexShrink: 1, gap: 3 },
  photo: { width: 48, height: 48, borderRadius: 24 },
  profileLink: { color: colors.secondaryContainer, fontSize: 14, fontWeight: '700' },
  name: { color: colors.chartInk, fontSize: 25, fontWeight: '900', flexShrink: 1 },
  level: { width: 104, gap: 4, alignItems: 'center' },
  ring: { width: 92, height: 92, alignItems: 'center', justifyContent: 'center' },
  levelLabel: { color: colors.chartLine, fontSize: 11, fontWeight: '700' },
  levelValue: { color: colors.chartInk, fontSize: 28, fontWeight: '900', fontVariant: ['tabular-nums'] },
  levelHint: { color: colors.chartInk, fontSize: 12, fontWeight: '600', textAlign: 'center' },
}));
