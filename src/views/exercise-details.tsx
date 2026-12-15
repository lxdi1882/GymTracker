import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Image, Keyboard, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import instructions from '../exercise-instructions.json';
import { exerciseArtwork, type ExerciseArtwork } from '../exercise-artwork';
import { ExerciseRecords } from './records-screen';
import { baseExerciseId, machineLabel, type Exercise } from '../exercises';
import { exerciseMuscleAllocation, heatmapRegions, type HeatmapRegion } from '../muscle-heatmap';
import { MotionPressable, ReducedMotion, Reveal, motion, nativeMotion } from '../motion';
import { MotionSheet } from '../motion-sheet';
import { createThemedStyles, useTheme } from '../theme';

const guides: Record<string, { equipment: string; steps: string[] }> = instructions.entries;
export function ExerciseInfoButton({ exercise, onOpen, style }: {
  exercise: Exercise;
  onOpen: (exercise: Exercise) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const id = baseExerciseId(exercise.id);
  const artwork = exerciseArtwork[id];

  return (
    <MotionPressable accessibilityRole="button" accessibilityLabel={`Exercise details for ${exercise.name}`}
      onPress={() => { Keyboard.dismiss(); onOpen(exercise); }} pressCorners={[12, 10]}
      pressFill={[colors.surfaceHigh, colors.primaryContainer]} style={[styles.thumbnail, style]}>
      {artwork && <Image source={artwork.frames[0]} style={[styles.thumbnailImage, { tintColor: colors.onSurface }]}
        resizeMode="contain" fadeDuration={0} accessible={false} />}
      <View style={artwork && styles.infoBadge} pointerEvents="none">
        <MaterialCommunityIcons name="information-outline" size={artwork ? 14 : 24} color={colors.onSurface} accessible={false} />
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
      <View style={styles.frames} pointerEvents="none" accessible accessibilityRole="image"
        accessibilityLabel={`${name} demonstration`}>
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

export function ExerciseDetails({ exercise, catalog, onClose }: { exercise: Exercise; catalog: Exercise[]; onClose: () => void }) {
  const [records, setRecords] = useState(false);
  const [machine, setMachine] = useState(exercise.id);
  const machines = catalog.filter(item => baseExerciseId(item.id) === baseExerciseId(exercise.id));
  const { colors } = useTheme();
  const styles = useStyles();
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
            <View style={styles.tabs} accessibilityRole="tablist">
              {['Guide', 'Records'].map((label, index) => {
                const selected = records === !!index;
                return <MotionPressable key={label} accessibilityRole="tab" accessibilityState={{ selected }}
                  style={[styles.tab, selected && styles.selected]} pressCorners={[24, 16]} onPress={() => setRecords(!!index)}>
                  <Text style={[styles.label, selected && { color: colors.onPrimary }]}>{label}</Text>
                </MotionPressable>;
              })}
            </View>
          </View>
          <ScrollView key={records ? 'records' : 'guide'} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
            <View style={styles.content}>
              <Text accessibilityRole="header" style={styles.title}>{records ? machines.find(item => item.id === machine)?.name ?? exercise.name : exercise.name}</Text>
              {records ? <>
                {machines.length > 1 && <View style={styles.machineRow}>
                  {machines.map(item => <MotionPressable accessibilityRole="button" key={item.id}
                    accessibilityState={{ selected: item.id === machine }} onPress={() => setMachine(item.id)}
                    style={[styles.tab, item.id === machine && styles.selected]}>
                    <Text style={[styles.label, item.id === machine && { color: colors.onPrimary }]}>{machineLabel(item)}</Text>
                  </MotionPressable>)}
                </View>}
                <ExerciseRecords catalog={catalog} key={machine} exerciseId={machine} />
              </> : <>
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
              </Reveal>
              </>}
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
  infoBadge: { position: 'absolute', right: 1, bottom: 1, width: 18, height: 18, borderRadius: 9,
    backgroundColor: colors.surfaceContainer, alignItems: 'center', justifyContent: 'center' },
  page: { flex: 1, backgroundColor: colors.surface },
  tabs: { flexDirection: 'row', gap: 4, padding: 3, backgroundColor: colors.surfaceHigh, borderRadius: 28, flex: 1 },
  tab: { minHeight: 48, borderRadius: 24, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', flexGrow: 1, flexShrink: 1, backgroundColor: colors.surfaceHigh },
  machineRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  selected: { backgroundColor: colors.primary },
  nav: { flexDirection: 'row', gap: 12, alignItems: 'center', width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 20, paddingVertical: 4 },
  back: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.surfaceContainer,
    boxShadow: depth.compact, alignItems: 'center', justifyContent: 'center' },
  scroll: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 36 },
  content: { width: '100%', maxWidth: 600, alignSelf: 'center', gap: 20 },
  title: { color: colors.onSurface, fontSize: 30, fontWeight: '800' },
  demo: { width: '100%', aspectRatio: 16 / 9, borderRadius: 18, overflow: 'hidden', backgroundColor: colors.surfaceHigh },
  frames: { position: 'absolute', top: 12, left: 16, right: 16, bottom: 12 },
  frame: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  play: { position: 'absolute', right: 10, bottom: 10, width: 48, height: 48, borderRadius: 24,
    backgroundColor: colors.surfaceContainer, alignItems: 'center', justifyContent: 'center' },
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
}));
