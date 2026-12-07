import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Image, Keyboard, Linking, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import instructions from '../exercise-instructions.json';
import { exerciseArtwork, type ExerciseArtwork } from '../exercise-artwork';
import { baseExerciseId, type Exercise } from '../exercises';
import { exerciseMuscleAllocation, heatmapRegions, type HeatmapRegion } from '../muscle-heatmap';
import { MotionPressable, ReducedMotion, Reveal, motion, nativeMotion } from '../motion';
import { MotionSheet } from '../motion-sheet';
import { createThemedStyles, useTheme } from '../theme';

const guides: Record<string, { equipment: string; steps: string[]; original?: boolean }> = instructions.entries;
const equipmentIcons = [
  [/dumbbell/i, 'dumbbell'],
  [/barbell|ez.bar|landmine/i, 'weight-lifter'],
  [/body weight|mat/i, 'human-handsup'],
  [/machine|cable/i, 'tune-vertical'],
  [/bar|handles/i, 'wall'],
] as const;

export function ExerciseInfoButton({ exercise, onOpen, style }: {
  exercise: Exercise;
  onOpen: (exercise: Exercise) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const id = baseExerciseId(exercise.id);
  const artwork = exerciseArtwork[id];
  const equipment = guides[id]?.equipment ?? '';
  const icon = equipmentIcons.find(([pattern]) => pattern.test(equipment))?.[1] ?? 'weight-lifter';

  return (
    <MotionPressable accessibilityRole="button" accessibilityLabel={`Exercise details for ${exercise.name}`}
      onPress={() => { Keyboard.dismiss(); onOpen(exercise); }} pressCorners={[12, 10]}
      pressFill={[colors.surfaceHigh, colors.primaryContainer]} style={[styles.thumbnail, style]}>
      {artwork ? <Image source={artwork.frames[0]} style={[styles.thumbnailImage, { tintColor: colors.onSurface }]} resizeMode="contain" fadeDuration={0} accessible={false} />
        : <MaterialCommunityIcons name={icon} size={24} color={colors.onSurfaceVariant} style={styles.equipmentIcon} accessible={false} />}
      <View style={styles.infoBadge} pointerEvents="none">
        <MaterialCommunityIcons name="information-outline" size={14} color={colors.onSurface} accessible={false} />
      </View>
    </MotionPressable>
  );
}

function ExerciseDemo({ artwork, name }: { artwork: ExerciseArtwork; name: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const reduced = useContext(ReducedMotion);
  const [playing, setPlaying] = useState(() => !reduced && artwork.frames.length > 1);
  const [step, setStep] = useState(0);
  const scale = useRef(new Animated.Value(reduced ? 1 : 0.94)).current;
  const frameCount = artwork.frames.length;
  const cycle = Math.max(1, (frameCount - 1) * 2);
  const frame = step < frameCount ? step : cycle - step;

  useLayoutEffect(() => {
    if (reduced) { scale.setValue(1); return; }
    const entrance = Animated.spring(scale, { ...motion.spatial, toValue: 1, overshootClamping: true, useNativeDriver: nativeMotion });
    entrance.start();
    return () => entrance.stop();
  }, [reduced, scale]);

  useEffect(() => {
    if (!playing || frameCount < 2) return;
    const playback = setInterval(() => setStep((previous) => (previous + 1) % cycle), 600);
    return () => clearInterval(playback);
  }, [cycle, frameCount, playing]);

  return (
    <Animated.View style={[styles.demo, { transform: [{ scale }] }]}>
      <View style={styles.frames} pointerEvents="none" importantForAccessibility="no-hide-descendants">
        {artwork.frames.map((source, index) => (
          <Image key={index} source={source} accessible={false} resizeMode="contain" fadeDuration={0}
            style={[styles.frame, { tintColor: colors.onSurface, opacity: index === frame ? 1 : 0 }]} />
        ))}
      </View>
      {frameCount > 1 && (
        <MotionPressable accessibilityRole="button"
          accessibilityLabel={playing ? `Pause ${name} demonstration` : `Play ${name} demonstration`}
          onPress={() => setPlaying((value) => !value)} style={styles.play}>
          <MaterialCommunityIcons name={playing ? 'pause' : 'play'} size={24} color={colors.onSurface} accessible={false} />
        </MotionPressable>
      )}
    </Animated.View>
  );
}

export function ExerciseDetails({ exercise, onClose }: { exercise: Exercise; onClose: () => void }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [showLicense, setShowLicense] = useState(false);
  const id = baseExerciseId(exercise.id);
  const guide = guides[id];
  const artwork = exerciseArtwork[id];
  const allocation = Object.entries(exerciseMuscleAllocation(exercise.id, exercise))
    .filter(([region]) => region !== 'unmapped').sort((a, b) => b[1] - a[1]);
  const strongest = allocation[0]?.[1];
  const primary = allocation.filter(([, share]) => share === strongest)
    .map(([region]) => heatmapRegions[region as HeatmapRegion]).join(' · ');
  const secondary = allocation.filter(([, share]) => share !== strongest)
    .map(([region]) => heatmapRegions[region as HeatmapRegion]).join(' · ');

  return (
    <MotionSheet fullScreen fade onClose={onClose}>
      {(dismiss) => (
        <SafeAreaView style={styles.page}>
          <View style={styles.nav}>
            <MotionPressable accessibilityRole="button" accessibilityLabel="Back from exercise details"
              onPress={() => dismiss()} style={styles.back} pressCorners={[24, 16]}>
              <MaterialCommunityIcons name="arrow-left" size={23} color={colors.onSurface} accessible={false} />
            </MotionPressable>
          </View>
          <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
            <View style={styles.content}>
              <Text accessibilityRole="header" style={styles.title}>{exercise.name}</Text>
              {artwork && <ExerciseDemo key={id} artwork={artwork} name={exercise.name} />}
              <Reveal change={exercise.id} distance={8} springFade style={styles.sections}>
                <View style={styles.facts}>
                  {guide && <View style={styles.fact}><Text style={styles.label}>Equipment</Text>
                    <Text style={[styles.body, styles.equipment]}>{guide.equipment}</Text></View>}
                  {(primary || exercise.muscleGroup || exercise.subTarget) ? (
                    <View style={styles.fact}><Text style={styles.label}>Primary muscles</Text>
                      <Text style={styles.body}>{primary || [exercise.muscleGroup, exercise.subTarget].filter(Boolean).join(' · ')}</Text></View>
                  ) : null}
                  {!!secondary && <View style={styles.fact}><Text style={styles.label}>Secondary muscles</Text>
                    <Text style={styles.body}>{secondary}</Text></View>}
                </View>
                {guide && (
                  <View style={styles.steps}>
                    <Text accessibilityRole="header" style={styles.heading}>How to do it</Text>
                    {guide.steps.map((step, index) => (
                      <View key={index} style={styles.step}>
                        <Text style={styles.number}>{index + 1}.</Text>
                        <Text style={[styles.body, styles.stepCopy]}>{step}</Text>
                      </View>
                    ))}
                  </View>
                )}
                {guide && !guide.original && (
                  <View style={styles.demoGroup}>
                    <MotionPressable accessibilityRole="button" accessibilityState={{ expanded: showLicense }}
                      onPress={() => setShowLicense((value) => !value)} style={styles.license}>
                      <Text style={styles.credit}>Instruction source and license</Text>
                      <MaterialCommunityIcons name={showLicense ? 'chevron-up' : 'chevron-down'} size={16}
                        color={colors.onSurfaceVariant} accessible={false} />
                    </MotionPressable>
                    {showLicense && <Text selectable style={styles.credit}>{instructions.license}</Text>}
                  </View>
                )}
                {!!artwork?.license && (
                  <Text style={styles.credit}>Artwork by <Text accessibilityRole="link" style={styles.link}
                    onPress={() => void Linking.openURL(artwork.source)}>{artwork.credit}</Text>.
                    {artwork.license === 'CC0 1.0' ? ' Adapted as a monochrome outline.' : ' Resized and tinted.'}
                    {' '}<Text accessibilityRole="link" style={styles.link}
                      onPress={() => void Linking.openURL(artwork.license === 'CC0 1.0'
                        ? 'https://creativecommons.org/publicdomain/zero/1.0/'
                        : 'https://creativecommons.org/licenses/by-sa/4.0/')}>{artwork.license}</Text></Text>
                )}
              </Reveal>
            </View>
          </ScrollView>
        </SafeAreaView>
      )}
    </MotionSheet>
  );
}

const useStyles = createThemedStyles(({ colors, depth }) => StyleSheet.create({
  thumbnail: { width: 48, height: 48, marginStart: 8, backgroundColor: colors.surfaceHigh,
    borderRadius: 12, alignItems: 'center', justifyContent: 'center', boxShadow: depth.recessed },
  thumbnailImage: { width: 40, height: 40 },
  equipmentIcon: { marginEnd: 4, marginBottom: 4 },
  infoBadge: { position: 'absolute', right: 1, bottom: 1, width: 18, height: 18, borderRadius: 9,
    backgroundColor: colors.surfaceContainer, alignItems: 'center', justifyContent: 'center' },
  page: { flex: 1, backgroundColor: colors.surface },
  nav: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 20, paddingVertical: 4 },
  back: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.surfaceContainer,
    boxShadow: depth.compact, alignItems: 'center', justifyContent: 'center' },
  scroll: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 36 },
  content: { width: '100%', maxWidth: 600, alignSelf: 'center', gap: 20 },
  title: { color: colors.onSurface, fontSize: 30, fontWeight: '800' },
  demoGroup: { gap: 8 },
  demo: { width: '100%', aspectRatio: 16 / 9, borderRadius: 18, overflow: 'hidden', backgroundColor: colors.surfaceHigh },
  frames: { position: 'absolute', top: 12, left: 16, right: 16, bottom: 12 },
  frame: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  play: { position: 'absolute', right: 10, bottom: 10, width: 48, height: 48, borderRadius: 24,
    backgroundColor: colors.surfaceContainer, alignItems: 'center', justifyContent: 'center' },
  credit: { color: colors.onSurfaceVariant, fontSize: 13, lineHeight: 19 },
  link: { color: colors.primary, textDecorationLine: 'underline' },
  sections: { gap: 24 },
  facts: { gap: 14, borderRadius: 18, backgroundColor: colors.surfaceContainer, boxShadow: depth.recessed, padding: 16 },
  fact: { gap: 3 },
  label: { color: colors.onSurfaceVariant, fontSize: 13, fontWeight: '600' },
  body: { color: colors.onSurface, fontSize: 16, lineHeight: 23 },
  equipment: { textTransform: 'capitalize' },
  steps: { gap: 12 },
  heading: { color: colors.onSurface, fontSize: 22, fontWeight: '700' },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  number: { color: colors.primary, fontSize: 16, fontWeight: '700', lineHeight: 23, minWidth: 20 },
  stepCopy: { flex: 1 },
  license: { alignSelf: 'flex-start', minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 5 },
}));
