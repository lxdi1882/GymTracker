import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, Easing, I18nManager, ScrollView, StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { WorkoutHeatmapFullColorSets } from '../app-preferences';
import { exerciseName, type Exercise } from '../exercises';
import { MotionSheet } from '../motion-sheet';
import { MotionPressable, ReducedMotion, Reveal, motion, nativeMotion } from '../motion';
import { workoutHeatmapCounts } from '../muscle-heatmap';
import type { TrainingLevel } from '../ranking/ranking';
import { workoutCheckInRecap } from '../workout-check-in';
import { CheckInEmblem } from './check-in-motion';
import { describeBadgeTarget, describeHighlight, describeSessionGrade, describeWorkingSet } from '../ranking/workout-results';
import { useWeightUnit } from '../weight-unit-context';
import { formatWeight } from '../weight-units';
import { createThemedStyles, newspaperSerif, themes, useTheme } from '../theme';
import type { Comparison } from '../training-profile';
import { formatSessionMinutes, recapPinKgPerLevel, sessionVolume } from '../workout';
import { ComicBurst, ComicHalftone } from './comic-art';
import { MuscleGoalReveal } from './muscle-goal-reveal';
import { MuscleHeatmapCard } from './muscle-heatmap-card';
import { MedalBurst } from './pop-art';
import { RecapSound, useRecapAudio, useRecapSound } from '../recap-audio';
import { GymCat } from './gym-cat';
import { bold, Bounce, coral, ink, mango, marine, medium, mint, paper, Wave } from './rhythm';
import { WorkoutSetReplay, type ReplayVolume } from './workout-set-replay';

import { RankUp } from './rank-up';
import { orderRecap, type Recap } from '../workout-replay';

const replayDelay = 860;

function LevelProgress({ training, newTrainingDay, ready }: {
  ready: boolean;
  training: TrainingLevel;
  newTrainingDay: boolean;
}) {
  const styles = useStyles();
  const reduced = useContext(ReducedMotion);
  const play = useRecapSound();
  const { level, days, daysToNext } = training;
  const rollover = newTrainingDay && days === 0 && level > 1;
  const finalFraction = days / 5;
  const beforeFraction = rollover ? 0.8 : Math.max(0, finalFraction - 0.2);
  const progress = useRef(new Animated.Value(!reduced && newTrainingDay ? beforeFraction : finalFraction)).current;
  const [phase, setPhase] = useState<'before' | 'rollover' | 'after'>(reduced || !rollover ? 'after' : 'before');

  useLayoutEffect(() => {
    if (reduced || !newTrainingDay) {
      progress.setValue(finalFraction);
      setPhase('after');
      return;
    }
    if (!ready) return;
    setPhase(rollover ? 'before' : 'after');
    progress.setValue(beforeFraction);
    let reset: ReturnType<typeof setTimeout> | undefined;
    const charge = setTimeout(() => play('charge'), 215);
    const fill = Animated.timing(progress, {
      toValue: rollover ? 1 : finalFraction, delay: 215, duration: 420, easing: motion.enter,
      useNativeDriver: nativeMotion, isInteraction: false,
    });
    fill.start(({ finished }) => {
      if (!finished) return;
      play(rollover ? 'level' : 'goal');
      if (!rollover) return;
      setPhase('rollover');
      reset = setTimeout(() => {
        progress.setValue(finalFraction);
        setPhase('after');
      }, 520);
    });
    return () => {
      clearTimeout(charge);
      fill.stop();
      clearTimeout(reset);
    };
  }, [ready, play, beforeFraction, finalFraction, newTrainingDay, progress, reduced, rollover]);

  return (
    <View style={styles.level} accessible
      accessibilityLabel={`Training Level ${level}, ${daysToNext} training ${daysToNext === 1 ? 'day' : 'days'} to next level${newTrainingDay ? '. One training day earned.' : ''}`}>
      <View style={styles.metaLine}>
        <Text style={styles.strong}>{phase === 'before' ? `Training Level ${level - 1}`
          : phase === 'rollover' ? `Level ${level - 1} → Level ${level}` : `Training Level ${level}`}</Text>
        {rollover && phase === 'after' ? <Text style={styles.positive}>Level up</Text>
          : newTrainingDay ? <Text style={styles.positive}>+1 training day</Text> : null}
      </View>
      <View style={styles.track}>
        <Animated.View style={[styles.trackFill, { transform: [{ scaleX: progress }] }]} />
      </View>
      <Text style={styles.meta}>{phase === 'before' ? `1 training day to Level ${level}`
        : `${daysToNext} training ${daysToNext === 1 ? 'day' : 'days'} to Level ${level + 1}`}</Text>
    </View>
  );
}

function AfterVolume({ children, ready }: { children: ReactNode; ready: boolean }) {
  const play = useRecapSound();
  const styles = useStyles();
  const reduced = useContext(ReducedMotion);
  const progress = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useLayoutEffect(() => {
    if (reduced) {
      progress.setValue(1);
      return;
    }
    if (!ready) return;
    play('shine');
    const reveal = Animated.spring(progress, {
      toValue: 1, ...motion.spatial,
      overshootClamping: true, useNativeDriver: nativeMotion, isInteraction: false,
    });
    reveal.start();
    return () => reveal.stop();
  }, [ready, play, progress, reduced]);
  return (
    <Animated.View style={[styles.winList, {
      opacity: progress,
      transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
    }]}>
      {children}
    </Animated.View>
  );
}

function ResultMedal({ children, label, bigWin }: {
  children: ReactNode;
  label: string;
  bigWin: boolean;
}) {
  const styles = useStyles();
  const theme = useTheme();
  const { pop } = theme;
  const newspaper = theme === themes['training-times'];
  const reduced = useContext(ReducedMotion);
  const value = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useLayoutEffect(() => {
    if (reduced) {
      value.setValue(1);
      return;
    }
    const entrance = Animated.spring(value, {
      toValue: 1,
      ...(bigWin ? { stiffness: 240, damping: 14, mass: 0.9 } : motion.spatial),
      delay: 125,
      useNativeDriver: nativeMotion,
      isInteraction: false,
    });
    entrance.start();
    return () => entrance.stop();
  }, [bigWin, reduced, value]);

  return (
    <Animated.View style={[styles.medal, bigWin && styles.medalWin, pop && styles.popMedal, newspaper && styles.printMedal, {
      opacity: value.interpolate({ inputRange: [0, 1], outputRange: [0.62, 1], extrapolate: 'clamp' }),
      transform: [
        { scale: value.interpolate({ inputRange: [0, 1], outputRange: [bigWin ? 0.58 : 0.78, 1] }) },
        { rotate: value.interpolate({ inputRange: [0, 1], outputRange: [bigWin ? '-12deg' : '-4deg', '0deg'] }) },
      ],
    }]} accessible accessibilityLabel={label}>
      {children}
    </Animated.View>
  );
}

const countEasing = Easing.bezier(0.25, 0.55, 0.4, 1);

function ResultVolume({ label, progress, total, style }: {
  label: string;
  progress: ReplayVolume;
  total: number;
  style: StyleProp<TextStyle>;
}) {
  const unit = useWeightUnit();
  const reduced = useContext(ReducedMotion);
  const play = useRecapSound();
  const animate = !reduced && Number.isFinite(total);
  const { target, duration } = progress;
  const [value, setValue] = useState(0);
  const count = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(1)).current;

  useLayoutEffect(() => {
    if (!animate || target === 0) return;
    const subscription = count.addListener(({ value: next }) => setValue(next));
    const animation = Animated.timing(count, {
      toValue: target, duration, easing: countEasing, useNativeDriver: false, isInteraction: false,
    });
    const land = Animated.sequence([
      Animated.spring(scale, {
        toValue: 1.07, ...motion.press, overshootClamping: true,
        useNativeDriver: nativeMotion, isInteraction: false,
      }),
      Animated.spring(scale, {
        toValue: 1, ...motion.release, useNativeDriver: nativeMotion, isInteraction: false,
      }),
    ]);
    animation.start(({ finished }) => {
      if (!finished) return;
      setValue(target);
      if (target === total) {
        play('land');
        land.start();
      }
    });
    return () => {
      count.removeListener(subscription);
      animation.stop();
      land.stop();
      scale.setValue(1);
    };
  }, [play, animate, count, duration, scale, target, total]);

  return (
    <Animated.Text accessible adjustsFontSizeToFit numberOfLines={1} style={[style, { transform: [{ scale }] }]}
      accessibilityLabel={`${label}, ${formatWeight(total, unit)}`}>
      {formatWeight(animate && value !== total ? Math.floor(value) : total, unit)}
    </Animated.Text>
  );
}

type ResultProps = {
  muted: boolean;
  result: Recap;
  catalog: Exercise[];
  profileSex?: Comparison['sex'];
  workoutHeatmapFullColorSets: WorkoutHeatmapFullColorSets;
  onClose: () => void;
  onHistory?: () => void;
};

export function SessionResults(props: ResultProps) {
  const [run, setRun] = useState(0);
  const result = useMemo(() => orderRecap(props.result), [props.result]);
  return <RecapSequence key={run} {...props} result={result} replay={() => setRun(n => n + 1)} />;
}

function RecapSequence(props: ResultProps & { replay: () => void }) {
  const reduced = useContext(ReducedMotion);
  const [index, setIndex] = useState(0);
  const advance = useCallback(() => setIndex(current => current + 1), []);
  const changes = props.result.badgeChanges;
  const badge = changes[index];
  if (badge && !reduced) return <MotionSheet fullScreen fade onClose={props.onClose}>
    {() => <RankUp key={badge.exerciseId} badge={badge} catalog={props.catalog} muted={props.muted}
      onFinish={advance} onSkip={() => setIndex(changes.length)} />}
  </MotionSheet>;
  return <ScoreReveal {...props} />;
}

function ScoreReveal({ result, catalog, profileSex, workoutHeatmapFullColorSets, muted, onClose, onHistory, replay }: ResultProps & { replay: () => void }) {
  const theme = useTheme();
  const { colors } = theme;
  const newspaper = theme === themes['training-times'];
  const comic = theme === themes['last-rep'];
  const styles = useStyles();
  const unit = useWeightUnit();
  const reduced = useContext(ReducedMotion);
  const scrollView = useRef<ComponentRef<typeof ScrollView>>(null);
  const userScrolled = useRef(false);
  const autoScroll = useCallback(() => userScrolled.current ? null : scrollView.current, []);
  const getScrollView = useCallback(() => scrollView.current, []);
  const [settled, setSettled] = useState(reduced);
  const [summaryRevealed, setSummaryRevealed] = useState(false);
  const [volumeProgress, setVolumeProgress] = useState<ReplayVolume>({ target: 0, duration: 0 });
  const [goalsRevealed, setGoalsRevealed] = useState(!result.muscleGoalGains.length);
  const [setsRevealed, setSetsRevealed] = useState(() => result.workout.exercises.every(({ sets }) => !sets.length));
  const [followGoals, setFollowGoals] = useState(false);
  useLayoutEffect(() => {
    // Give even a one-set workout time to show the grade and volume before following goals.
    if (settled || reduced || !setsRevealed || !result.muscleGoalGains.length) return;
    const timer = setTimeout(() => setFollowGoals(true), result.newTrainingDay ? 1250 : 740);
    return () => clearTimeout(timer);
  }, [reduced, settled, setsRevealed, result.newTrainingDay, result.muscleGoalGains.length]);
  const { play, stop } = useRecapAudio(muted);
  const [recordHit, setRecordHit] = useState(false);
  useLayoutEffect(() => {
    const cue = setTimeout(() => play('finish'), reduced ? 0 : 125);
    return () => clearTimeout(cue);
  }, [play, reduced]);
  useLayoutEffect(() => {
    if (!result.recordCount || (settled && !reduced)) return;
    const cue = setTimeout(() => {
      play('record');
      setRecordHit(true);
    }, reduced ? 470 : 540);
    return () => clearTimeout(cue);
  }, [play, reduced, result.recordCount, settled]);
  const canSkip = !reduced && !settled && (!summaryRevealed || !goalsRevealed || !setsRevealed);
  useLayoutEffect(() => {
    if (reduced) setSettled(true);
  }, [reduced]);
  useLayoutEffect(() => {
    if (reduced || settled) return;
    if (!setsRevealed) return;
    const timer = setTimeout(() => setSummaryRevealed(true), 1550);
    return () => clearTimeout(timer);
  }, [reduced, settled, setsRevealed]);

  const duration = result.workout.durationSeconds;
  const time = duration < 60 ? '<1 min' : formatSessionMinutes(duration * 1000);
  const { kg: volume, label: volumeLabel } = sessionVolume(result.workout.exercises);
  const pinSets = result.workout.exercises.flatMap(({ exerciseId, sets }) => sets
    .filter((set) => set.pinLevel !== undefined)
    .map((set) => ({ exerciseId, set })));
  const featuredPin = volume === 0 ? pinSets.find(({ set }) => !set.isWarmup) ?? pinSets[0] : undefined;
  const heatmapCounts = useMemo(() => workoutHeatmapCounts(result.workout.exercises), [result.workout.exercises]);
  const grade = result.legacyGrade ?? result.grade;
  const caption = result.missingAssessment ? result.legacyGrade ? 'Legacy workout' : 'Logged sets' : describeSessionGrade(result);
  const bigWin = result.grade === 'S' || result.grade === 'SS';
  const featuredBadge = result.badgeChanges.find(({ previous }) => previous) ?? result.badgeChanges[0];
  const badgeTarget = featuredBadge && describeBadgeTarget(featuredBadge, unit);
  const highlights = result.highlights;
  const featuredRecord = highlights[0];
  const comicRecord = comic
    ? highlights.find(({ kind }) => kind === 'weight' || kind === 'pin') ?? featuredRecord
    : undefined;
  const firstWorking = result.workout.exercises.find(({ sets }) => sets.some((set) => !set.isWarmup));
  const firstLiftSets = firstWorking?.sets.filter((set) => !set.isWarmup).length ?? 0;
  const name = (id: string) => exerciseName(id, catalog);
  const checkInMessage = workoutCheckInRecap(result, name);
  const { sleepRating = 3, energyRating = 3 } = result.workout;
  const checkInIcon = sleepRating <= 2 || (energyRating === 3 && sleepRating >= 4) ? 'weather-night' : 'lightning-bolt';
  const lifts = result.workout.exercises.length;
  const headline = featuredBadge
    ? featuredBadge.previous
      ? `${featuredBadge.previous} → ${featuredBadge.name}`
      : `First placement · ${featuredBadge.name}`
    : featuredRecord ? describeHighlight(featuredRecord, name, unit)
      : firstWorking ? `${name(firstWorking.exerciseId)} · ${firstLiftSets} working ${firstLiftSets === 1 ? 'set' : 'sets'} logged`
        : 'Warm-up saved';
  const supportingHeadline = (!comicRecord || featuredBadge) && headline;
  const supportingHighlights = highlights.filter((highlight) => highlight !== comicRecord
    && (comicRecord || featuredBadge || highlight !== featuredRecord));
  const boxScore = (
    <View style={[styles.statGrid, newspaper && styles.boxScore]}>
      <Stat tone="primaryContainer" label="Duration" value={time} />
      <Stat tone="tertiaryContainer" label={lifts === 1 ? 'Lift' : 'Lifts'} value={String(lifts)} />
      <Stat tone="secondaryContainer" label={result.plannedSets ? 'Planned sets completed' : 'Working sets'} value={result.plannedSets
        ? `${result.completedSets}/${result.plannedSets}` : String(result.workingSets)} />
    </View>
  );

  return (
    <MotionSheet expanded onClose={onClose} fullScreen={theme.pop}>
      {(dismiss) => (
        <RecapSound.Provider value={play}>
          <SafeAreaView edges={theme.pop ? ['top', 'bottom', 'left', 'right'] : ['bottom', 'left', 'right']} style={styles.sheet}>
            <ReducedMotion.Provider value={reduced || settled}>
              <ScrollView ref={scrollView} onScrollBeginDrag={() => { userScrolled.current = true; }}
                showsVerticalScrollIndicator={false} contentContainerStyle={styles.resultBody}>
                {comicRecord && (
                  <View style={styles.comicSplash}>
                    <View style={styles.splashArt}>
                      <ComicHalftone style={styles.splashDots} color={colors.primary} />
                      <Reveal change="personal record" distance={8}>
                        <ComicBurst style={styles.recordBurst}>
                          <Text style={styles.kapow} maxFontSizeMultiplier={1.2}>KAPOW!</Text>
                        </ComicBurst>
                      </Reveal>
                    </View>
                    <Text accessibilityRole="header" style={styles.comicRecordTitle}>
                      {result.recordCount === 1 ? 'New personal record' : `PRs on ${result.recordCount} lifts`}
                    </Text>
                    <Text style={styles.comicRecordDetail}>{describeHighlight(comicRecord, name, unit)}</Text>
                  </View>
                )}
                {theme.pop ? <>
                  <View style={styles.banner}>
                    <View style={styles.bannerCopy}>
                      <Text accessibilityRole="header" style={styles.headline}>{result.historical ? 'Workout replay' : 'Workout complete!'}</Text>
                      <Text style={styles.caption}>{caption}</Text>
                      {result.workout.lightDay && <Text style={styles.caption}>Light Day</Text>}
                      {result.recordCount > 0 &&
                        <Reveal change={Number(recordHit)} distance={5} popIn={recordHit} style={styles.recordLabel}>
                          <Text style={styles.ribbon}>{result.recordCount === 1 ? 'New PR' : `PRs on ${result.recordCount} lifts`}</Text>
                        </Reveal>}
                    </View>
                    <Bounce delay={125} tilt={12} style={styles.cat}>
                      <GymCat victory />
                      <MedalBurst />
                    </Bounce>
                    <Wave fill={marine} height={35} />
                  </View>
                  <View style={styles.score}>
                    <View style={styles.scoreLine}>
                      <View style={styles.resultText}>
                        {featuredPin ? <>
                          <Text style={styles.scoreLabel}>{name(featuredPin.exerciseId)}{featuredPin.set.isWarmup ? ' · Warm-up' : ''}</Text>
                          <Text style={styles.pinValue}>{describeWorkingSet(featuredPin.exerciseId, featuredPin.set, unit)}</Text>
                        </> : <>
                          <Text aria-hidden style={styles.scoreLabel}>{volumeLabel}</Text>
                          <ResultVolume label={volumeLabel} total={volume} progress={volumeProgress} style={styles.scoreValue} />
                        </>}
                      </View>
                      <ResultMedal bigWin={bigWin || !!result.recordCount}
                        label={grade ? 'Session grade ' + grade : result.recordCount ? 'Personal record' : result.historical ? 'Workout replay' : 'Workout saved'}>
                        {grade ? <Text style={styles.scoreGrade}>{grade}</Text> :
                          <MaterialCommunityIcons name={result.recordCount ? 'trophy' : 'check-bold'} size={35} color={ink} />}
                      </ResultMedal>
                    </View>
                    {boxScore}
                  </View>
                  {checkInMessage && <Bounce delay={365} tilt={0} onStart={() => play('shine')} style={styles.message}>
                    <MaterialCommunityIcons name={checkInIcon} color={colors.primary} size={24} accessible={false} />
                    <Text style={styles.messageCopy}>{checkInMessage}</Text>
                  </Bounce>}
                </> : <View style={[styles.sessionHero, newspaper && styles.printHero, comic && styles.comicHero]}>
                  {newspaper && <Text style={styles.sportsDesk}>Workout recap</Text>}
                  <View style={styles.sessionHeading}>
                    <View style={styles.sessionHeadingText}>
                      <Text accessibilityRole="header" style={[styles.sessionTitle, newspaper && styles.printHeadline]}>
                        {result.historical ? 'Workout replay' : newspaper && featuredRecord ? `${name(featuredRecord.exerciseId)} sets a PR` : 'Workout complete'}
                      </Text>
                      {result.recordCount > 0 && !comicRecord && !(newspaper && featuredRecord && result.recordCount === 1) && (
                        <Reveal change={Number(recordHit)} distance={4} popIn={recordHit} style={styles.recordLabel}>
                          <Text style={[styles.sessionRecord, newspaper && styles.printRecord]}>
                            {result.recordCount === 1 ? 'New PR' : `PRs on ${result.recordCount} lifts`}
                          </Text>
                        </Reveal>
                      )}
                      {result.workout.lightDay && <Text style={styles.sessionRecord}>Light Day</Text>}
                      <Text style={styles.sessionCaption}>{caption}</Text>
                    </View>
                    {grade ? (
                      <ResultMedal bigWin={bigWin} label={`Session grade ${grade}`}>
                        <Text style={[styles.grade, bigWin && styles.gradeWin, newspaper && styles.printGrade]}>{grade}</Text>
                      </ResultMedal>
                    ) : null}
                  </View>
                  {checkInMessage && (
                    <Reveal change={result.workout.id} springFade style={styles.checkInMoment}>
                      <CheckInEmblem icon={checkInIcon} />
                      <Text style={styles.checkInMessage}>{checkInMessage}</Text>
                    </Reveal>
                  )}
                  <View style={styles.volumeRow}>
                    <View style={styles.resultText}>
                      {featuredPin ? <>
                        <Text style={styles.volumeLabel}>{name(featuredPin.exerciseId)}{featuredPin.set.isWarmup ? ' · Warm-up' : ''}</Text>
                        <Text style={styles.volumeValue}>{describeWorkingSet(featuredPin.exerciseId, featuredPin.set, unit)}</Text>
                      </> : <>
                        <Text aria-hidden style={styles.volumeLabel}>{volumeLabel}</Text>
                        <ResultVolume label={volumeLabel} total={volume} progress={volumeProgress} style={styles.volumeValue} />
                      </>}
                    </View>
                    {!featuredPin && (
                      <View style={styles.volumeIcon}>
                        <MaterialCommunityIcons name="dumbbell" size={24} color={colors.chartInk} accessible={false} />
                      </View>
                    )}
                  </View>
                </View>}
                {newspaper && boxScore}
                <WorkoutSetReplay exercises={result.workout.exercises} catalog={catalog} pinKgPerLevel={recapPinKgPerLevel}
                  delay={replayDelay} onComplete={setSetsRevealed} onVolumeChange={setVolumeProgress} />
                {!newspaper && !theme.pop && boxScore}
                {result.plannedSets > 0 && result.workingSets > result.completedSets && (
                  <Text style={styles.meta}>{result.workingSets} working sets logged, including extras</Text>
                )}
                {(!result.missingAssessment || result.legacyGrade) && <View style={styles.levelCard}>
                  <LevelProgress ready={setsRevealed} training={result.training} newTrainingDay={result.newTrainingDay} />
                </View>}
                {!!result.muscleGoalGains.length && (
                  <MuscleGoalReveal gains={result.muscleGoalGains} ready={followGoals}
                    getScrollView={autoScroll} onComplete={setGoalsRevealed} />
                )}
                <MuscleHeatmapCard title="Muscles worked" counts={heatmapCounts} catalog={catalog} getScrollView={getScrollView}
                  profileSex={profileSex} fullColorSets={workoutHeatmapFullColorSets} empty="No working sets in this workout." />
                {(supportingHeadline || supportingHighlights.length > 0 || result.baselines.length > 0) && <AfterVolume ready={setsRevealed}>
                  {supportingHeadline && <Text accessibilityRole="header" style={styles.strong}>{supportingHeadline}</Text>}
                  {featuredBadge && <Text style={styles.meta}>{name(featuredBadge.exerciseId)}
                    {featuredBadge.set ? ` · ${describeWorkingSet(featuredBadge.exerciseId, featuredBadge.set, unit)}` : ''}
                  </Text>}
                  {badgeTarget && <Text style={styles.meta}>{badgeTarget}</Text>}
                  {supportingHighlights.map((highlight, index) => (
                    <Text key={`${highlight.exerciseId}:${highlight.kind}:${index}`} style={styles.meta}>{describeHighlight(highlight, name, unit)}</Text>
                  ))}
                  {result.badgeChanges.filter((badge) => badge !== featuredBadge).map((badge) => (
                    <Text key={badge.exerciseId} style={styles.meta}>{name(badge.exerciseId)} · {badge.previous ? `${badge.previous} → ` : 'First placement · '}{badge.name}</Text>
                  ))}
                  {!!result.baselines.length && <Text style={styles.meta}>Baseline work · {result.baselines.map(name).join(', ')}</Text>}
                </AfterVolume>}
              </ScrollView>
            </ReducedMotion.Provider>
            <View style={styles.footer}>
              {!reduced && (
                <MotionPressable accessibilityRole="button" onPress={() => {
                  stop();
                  if (canSkip) setSettled(true);
                  else replay();
                }} style={styles.skipButton}>
                  <MaterialCommunityIcons name={canSkip ? 'skip-forward' : 'replay'} size={17} color={colors.primary} accessible={false} />
                  <Text style={styles.skipLabel}>{canSkip ? 'Skip reveal' : 'Replay'}</Text>
                </MotionPressable>
              )}
              <View style={styles.footerActions}>
                {onHistory && <MotionPressable accessibilityRole="button" onPress={() => { stop(); dismiss(onHistory); }} style={[styles.footerButton, styles.secondaryButton]}>
                  <Text style={styles.secondaryLabel}>View workout</Text>
                </MotionPressable>}
                <MotionPressable accessibilityRole="button" onPress={() => { stop(); dismiss(); }} style={[styles.footerButton, styles.primaryButton]}>
                  <Text style={styles.primaryLabel}>{result.historical ? 'Back to workout' : 'Done'}</Text>
                </MotionPressable>
              </View>
            </View>
          </SafeAreaView>
        </RecapSound.Provider>
      )}
    </MotionSheet>
  );
}

function Stat({ label, value, tone }: {
  label: string; value: string; tone: 'primaryContainer' | 'secondaryContainer' | 'tertiaryContainer';
}) {
  const theme = useTheme();
  const { pop } = theme;
  const styles = useStyles();
  const newspaper = theme === themes['training-times'];
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, pop && { color: tone === 'primaryContainer' ? mint : tone === 'secondaryContainer' ? mango : coral }, newspaper && styles.boxScoreValue]}>{value}</Text>
      {label && <Text style={[styles.meta, styles.statLabel]}>{label}</Text>}
    </View>
  );
}

const useStyles = createThemedStyles(({ pop, display, colors, depth }) => StyleSheet.create({
  sheet: { flex: 1, alignSelf: 'center', width: '100%', maxWidth: 600, paddingTop: pop ? 0 : 14,
    backgroundColor: pop ? colors.surface : colors.surfaceContainer },
  banner: { marginHorizontal: -16, backgroundColor: mango, paddingHorizontal: 21, paddingTop: 16, paddingBottom: 38,
    flexDirection: 'row', alignItems: 'center', minHeight: 205 },
  bannerCopy: { flex: 1, gap: 6 },
  headline: { ...bold, fontSize: 34, color: ink, letterSpacing: -1.3 },
  caption: { ...medium, fontSize: 14, color: ink },
  ribbon: { ...bold, fontSize: 15, color: paper, backgroundColor: ink, paddingHorizontal: 13, paddingVertical: 5, borderRadius: 20, overflow: 'hidden' },
  cat: { width: '43%', marginEnd: -10, aspectRatio: 240 / 226 },
  score: { marginTop: -13, marginHorizontal: -16, backgroundColor: marine, borderBottomLeftRadius: 37, borderBottomRightRadius: 37,
    paddingHorizontal: 21, paddingBottom: 9, paddingTop: 6, gap: 12 },
  scoreLine: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  scoreLabel: { ...medium, fontSize: 15, color: '#C5EDDF' },
  scoreValue: { ...bold, fontSize: 45, color: paper, letterSpacing: -1.5, transformOrigin: 'left center' },
  pinValue: { ...bold, fontSize: 26, color: paper },
  scoreGrade: { ...bold, color: ink, fontSize: 36 },
  message: { flexDirection: 'row', gap: 10, alignItems: 'center', paddingHorizontal: 5, paddingVertical: 4 },
  messageCopy: { ...medium, color: colors.onSurface, flex: 1, fontSize: 15 },

  resultBody: { paddingHorizontal: 16, gap: 12, paddingBottom: 10 },
  sessionHero: { borderRadius: 32, backgroundColor: colors.chartSurface, padding: 17, gap: 12, boxShadow: depth.compact },
  printHero: { borderRadius: 0, borderTopWidth: 3, borderBottomWidth: 1, borderColor: colors.chartInk,
    backgroundColor: colors.surface, paddingHorizontal: 4, boxShadow: 'none' },
  comicHero: { borderRadius: 2, borderWidth: 2, borderColor: colors.onSurface },
  comicSplash: { borderWidth: 2, borderColor: colors.onSurface, borderRadius: 2, paddingHorizontal: 12, paddingBottom: 13,
    alignItems: 'center', backgroundColor: colors.surfaceHigh, boxShadow: depth.compact, overflow: 'hidden' },
  splashArt: { width: '100%', minHeight: 124, justifyContent: 'center', alignItems: 'center' },
  splashDots: { width: 182, height: 182, position: 'absolute', top: -23, opacity: 0.72 },
  recordBurst: { width: 212, height: 104, transform: [{ rotate: '-7deg' }] },
  kapow: { color: colors.onTertiaryContainer, fontSize: 33, fontWeight: '900', fontStyle: 'italic', letterSpacing: -1.5 },
  comicRecordTitle: { color: colors.onSurface, backgroundColor: colors.surfaceHigh,
    fontSize: 20, fontWeight: '900', fontStyle: 'italic', textAlign: 'center' },
  comicRecordDetail: { color: colors.onSurfaceVariant, backgroundColor: colors.surfaceHigh,
    fontSize: 14, fontWeight: '700', textAlign: 'center', marginTop: 2 },
  sportsDesk: { color: colors.chartLine, fontSize: 12, fontWeight: '800', letterSpacing: 1.4, textTransform: 'uppercase' },
  sessionHeading: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12 },
  sessionHeadingText: { flexGrow: 1, flexBasis: '54%', gap: 5 },
  sessionTitle: { color: colors.chartInk, fontSize: 29, fontWeight: '900', ...display },
  printHeadline: { fontFamily: newspaperSerif, fontSize: 30, letterSpacing: -0.65 },
  sessionRecord: { color: colors.chartInk, fontSize: 16, fontWeight: '800' },
  printRecord: { color: colors.chartLine },
  checkInMoment: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.secondaryContainer, borderRadius: 20, padding: 10 },
  checkInMessage: { flex: 1, color: colors.onSecondaryContainer, fontSize: 15, lineHeight: 21, fontWeight: '800' },
  sessionCaption: { color: colors.chartInk, fontSize: 14 },
  volumeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: colors.chartGrid, paddingTop: 13 },
  resultText: { flex: 1, gap: 3 },
  volumeLabel: { color: colors.chartLine, fontSize: 13, fontWeight: '700' },
  volumeValue: { color: colors.chartInk, fontSize: 33, fontWeight: '900', fontVariant: ['tabular-nums'], transformOrigin: I18nManager.isRTL ? 'right center' : 'left center', ...display },
  volumeIcon: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, borderColor: colors.chartGrid, alignItems: 'center', justifyContent: 'center' },
  winList: { paddingHorizontal: 6, paddingVertical: 3, gap: 10 },
  medal: { minWidth: 86, minHeight: 86, borderRadius: 100, borderWidth: 2, borderColor: colors.chartLine, backgroundColor: colors.primaryContainer, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  medalWin: { backgroundColor: colors.tertiaryContainer },
  popMedal: { minWidth: 72, minHeight: 72, backgroundColor: mango, borderWidth: 3, borderColor: paper, boxShadow: '0px 4px 0px #D68035' },
  recordLabel: { alignSelf: 'flex-start', maxWidth: '100%' },
  printMedal: { borderRadius: 2, borderWidth: 3, backgroundColor: colors.surface },
  grade: { color: colors.onPrimaryContainer, fontSize: 50, fontWeight: '900', textAlign: 'center', ...display },
  gradeWin: { color: colors.onTertiaryContainer },
  printGrade: { color: colors.chartLine, fontFamily: newspaperSerif },
  statGrid: { borderTopWidth: pop ? 1 : 0, borderTopColor: '#FFFFFF45', flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  boxScore: { borderTopWidth: 2, borderBottomWidth: 1, borderColor: colors.outline, backgroundColor: colors.surfaceContainer },
  boxScoreValue: { fontFamily: newspaperSerif, fontSize: 23 },
  stat: { borderRadius: 20, flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'flex-start', gap: 3, paddingVertical: 10, paddingHorizontal: 4 },
  statLabel: { textAlign: 'center', color: pop ? paper : colors.onSurfaceVariant },
  statValue: { color: colors.onSurface, fontSize: pop ? 22 : 18, fontWeight: '800', fontVariant: ['tabular-nums'], ...display },
  levelCard: { backgroundColor: pop ? colors.primaryContainer : colors.surfaceHigh, borderRadius: pop ? 26 : 16, padding: 16, gap: 5, boxShadow: depth.recessed },
  level: { gap: 5 },
  track: { height: pop ? 10 : 6, borderRadius: 6, backgroundColor: pop ? colors.surface : colors.outlineVariant, overflow: 'hidden' },
  trackFill: { height: pop ? 10 : 6, borderRadius: 3, backgroundColor: colors.primary, transformOrigin: I18nManager.isRTL ? 'right center' : 'left center' },
  metaLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  meta: { color: colors.onSurfaceVariant, fontSize: 13, lineHeight: 18 },
  strong: { color: colors.onSurface, fontSize: pop ? 17 : 14, fontWeight: '700', ...display },
  positive: { color: pop ? colors.onPrimaryContainer : colors.onSecondaryContainer, fontSize: 14, fontWeight: '800' },
  footer: { gap: 2, paddingHorizontal: 16, paddingBottom: 9, borderTopWidth: pop ? 1 : 0, borderColor: colors.outlineVariant },
  footerActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  skipButton: { flexDirection: 'row', gap: 6, alignSelf: 'center', minHeight: 44, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  skipLabel: { color: colors.primary, fontSize: 14, fontWeight: '700' },
  footerButton: { flexGrow: 1, minHeight: 48, justifyContent: 'center', alignItems: 'center', borderRadius: 26, paddingVertical: 9, paddingHorizontal: 12 },
  primaryButton: { backgroundColor: colors.primary },
  primaryLabel: { color: colors.onPrimary, fontSize: 16, fontWeight: '800', ...display },
  secondaryButton: { backgroundColor: colors.primaryContainer },
  secondaryLabel: { color: colors.onPrimaryContainer, fontSize: 16, fontWeight: '800', ...display },
}));
