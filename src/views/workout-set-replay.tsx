import { useContext, useLayoutEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Animated, I18nManager, ScrollView, StyleSheet, Text, View } from 'react-native';

import { exerciseName, type Exercise } from '../exercises';
import { useRecapSound } from '../recap-audio';
import { hitPitch, replayInterval, replayVolumes } from '../recap-rhythm';
import { motion, nativeMotion, ReducedMotion } from '../motion';
import { bold, coral, ink, mango, mint, SectionTitle } from './rhythm';
import { createThemedStyles, useTheme } from '../theme';
import { useWeightUnit } from '../weight-unit-context';
import { describeWorkingSet } from '../ranking/workout-results';
import type { WorkoutExercise, WorkoutSet } from '../workout';

const entranceDuration = 360;

function SetRow({ exercise, number, set, exerciseId, latest }: {
  exercise: string;
  number: number;
  set: WorkoutSet;
  exerciseId: string;
  latest: boolean;
}) {
  const { pop } = useTheme();
  const styles = useStyles();
  const unit = useWeightUnit();
  const reduced = useContext(ReducedMotion);
  const position = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  const opacity = useRef(new Animated.Value(reduced ? 1 : 0)).current;

  useLayoutEffect(() => {
    if (reduced) {
      position.setValue(1);
      opacity.setValue(1);
      return;
    }
    const entrance = Animated.parallel([
      Animated.spring(position, {
        toValue: 1, ...motion.release, useNativeDriver: nativeMotion, isInteraction: false,
      }),
      Animated.timing(opacity, {
        toValue: 1, duration: 145, easing: motion.enter, useNativeDriver: nativeMotion, isInteraction: false,
      }),
    ]);
    entrance.start();
    return () => entrance.stop();
  }, [opacity, position, reduced]);

  const caption = `Set ${number}${set.isWarmup ? ' · Warm-up' : ''}`;
  const performance = describeWorkingSet(exerciseId, set, unit);
  const slideFrom = I18nManager.isRTL ? -48 : 48;
  return (
    <Animated.View accessible accessibilityLabel={`${exercise}, ${caption}, ${performance}`} style={[
      styles.row, latest && styles.latest, !reduced && {
        opacity,
        transform: [
          { translateX: position.interpolate({ inputRange: [0, 1], outputRange: [slideFrom, 0] }) },
          { scale: position.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) },
        ],
      },
    ]}>
      {pop ? <>
        <View style={[styles.index, { backgroundColor: set.isWarmup ? coral : latest ? mango : mint }]}>
          <Text style={styles.indexText}>{number}</Text>
        </View>
        <Text style={styles.rowName}>{exercise}{set.isWarmup ? ' · Warm-up' : ''}</Text>
      </> : <Text style={[styles.caption, latest && styles.latestText]}>{caption}</Text>}
      <Text style={[styles.performance, latest && styles.latestText]}>{performance}</Text>
    </Animated.View>
  );
}

export type ReplayVolume = { target: number; duration: number };

export function WorkoutSetReplay({ exercises, catalog, delay, pinKgPerLevel, onComplete, onVolumeChange }: {
  exercises: WorkoutExercise[];
  catalog: Exercise[];
  delay: number;
  pinKgPerLevel: number;
  onComplete: (complete: boolean) => void;
  onVolumeChange: (volume: ReplayVolume) => void;
}) {
  const { pop } = useTheme();
  const styles = useStyles();
  const reduced = useContext(ReducedMotion);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const follow = useRef(true);
  const offset = useRef(0);
  const [revealed, setRevealed] = useState(0);
  const [landed, setLanded] = useState(false);
  const { groups, volumes } = useMemo(() => {
    const volumes = replayVolumes(exercises, pinKgPerLevel);
    let offset = 0;
    const groups = exercises.filter(({ sets }) => sets.length > 0).map(({ exerciseId, sets }) => {
      const start = offset;
      offset += sets.length;
      return { exerciseId, sets, start, name: exerciseName(exerciseId, catalog) };
    });
    return { groups, volumes };
  }, [catalog, exercises, pinKgPerLevel]);
  const total = volumes.length - 1;
  const count = reduced ? total : revealed;
  const play = useRecapSound();
  const stagger = replayInterval(total);

  useLayoutEffect(() => {
    if (reduced || total === 0 || landed) return;
    const timeout = setTimeout(() => {
      if (revealed === total) {
        setLanded(true);
        onComplete(true);
      } else {
        const next = revealed + 1;
        play('beat', hitPitch(revealed), stagger < 110 ? 0.62 : 0.86);
        setRevealed(next);
        if (volumes[next] !== volumes[revealed]) {
          play('ticks', Math.max(1, 135 / stagger), 0.75);
          onVolumeChange({ target: volumes[next], duration: Math.min(145, stagger) });
        }
      }
    }, revealed === total ? entranceDuration : revealed === 0 ? delay : stagger);
    return () => clearTimeout(timeout);
  }, [delay, landed, play, onComplete, onVolumeChange, reduced, revealed, stagger, total, volumes]);

  if (total === 0) return null;

  const visibleGroups = groups.filter(({ start }) => start < count);
  const stickyHeaders = visibleGroups.map(({ start }, index) => start + index);

  return (
    <View style={styles.card}>
      <View style={styles.heading}>
        {pop ? <SectionTitle icon="playlist-check" color={mint}>Logged sets</SectionTitle>
          : <Text accessibilityRole="header" style={styles.title}>Logged sets</Text>}
        <Text style={styles.counter} accessibilityLabel={`${total} logged ${total === 1 ? 'set' : 'sets'}`}>
          {count === total ? total : `${count} / ${total}`}
        </Text>
      </View>
      <ScrollView ref={scroll} nestedScrollEnabled showsVerticalScrollIndicator={!pop}
        style={styles.stack} contentContainerStyle={styles.rows} scrollEventThrottle={16}
        stickyHeaderIndices={pop ? undefined : stickyHeaders}
        onScrollBeginDrag={() => { follow.current = false; }}
        onScroll={({ nativeEvent: { contentOffset: { y } } }) => {
          if (y + 1 < offset.current) follow.current = false;
          offset.current = y;
        }}
        onContentSizeChange={() => {
          if (!reduced && follow.current && count > 0) scroll.current?.scrollToEnd({ animated: true });
        }}>
        {visibleGroups.flatMap(({ exerciseId, sets, start, name }) => [
          !pop && <View key={exerciseId} style={styles.groupHeading}>
            <Text accessibilityRole="header" style={styles.exercise}>{name}</Text>
          </View>,
          ...sets.slice(0, count - start).map((set, index) => (
            <SetRow key={`${exerciseId}:${index}`} exerciseId={exerciseId} exercise={name}
              number={index + 1} set={set} latest={!reduced && !landed && start + index === count - 1} />
          )),
        ])}
      </ScrollView>
    </View>
  );
}

const useStyles = createThemedStyles(({ pop, display, colors }) => StyleSheet.create({
  card: { padding: pop ? 0 : 10, gap: 8, borderRadius: 24, backgroundColor: pop ? undefined : colors.surfaceHigh },
  index: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  indexText: { ...bold, fontSize: 14, color: ink },
  rowName: { ...bold, flexGrow: 1, flexBasis: '40%', color: colors.onSurface, fontSize: 15 },
  heading: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6, paddingHorizontal: 4 },
  title: { color: colors.onSurface, fontSize: 17, fontWeight: '800', ...display },
  counter: { color: colors.onSurfaceVariant, fontSize: pop ? 18 : 14, fontWeight: '800', ...display, fontVariant: ['tabular-nums'] },
  stack: { maxHeight: pop ? 178 : 206, flexGrow: 0 },
  rows: { gap: 5 },
  groupHeading: { paddingHorizontal: 10, paddingTop: 8, paddingBottom: 5, backgroundColor: colors.surfaceHigh },
  row: { minHeight: 39, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 10, rowGap: 3, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 16, backgroundColor: pop ? colors.surfaceContainer : colors.surface },
  latest: { backgroundColor: colors.primaryContainer },
  exercise: { color: colors.onSurface, fontSize: 14, fontWeight: '800' },
  caption: { color: colors.onSurfaceVariant, fontSize: 12, fontWeight: '600' },
  performance: { color: colors.onSurface, fontSize: 14, fontWeight: '900', fontVariant: ['tabular-nums'], ...display },
  latestText: { color: colors.onPrimaryContainer },
}));
