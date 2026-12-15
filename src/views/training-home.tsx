import Icon from '@expo/vector-icons/MaterialCommunityIcons';
import { Image, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { MotionPressable, Reveal } from '../motion';
import { dateForDay, trainingDay } from '../history';
import { exerciseName } from '../exercises';
import { defaultProfile } from '../training-profile';
import { workoutWeek } from '../weekly-workouts';
import { useHomeMuscleHeatmap } from '../view-models/use-history-view-model';
import { useTheme } from '../theme';
import { useWeightUnit } from '../weight-unit-context';
import { formatWeight } from '../weight-units';
import type { HomeProps } from './home-screen';
import { WeeklyCheckIn } from './profile-screen';
import { HeatmapToggle, MuscleHeatmapCard } from './muscle-heatmap-card';
import { trainingCoverageStatus } from './training-plan-ui';
import { GymCat } from './gym-cat';
import { bold, Bounce, coral, ink, mango, marine, medium, mint, paper, Stamp, Wave } from './rhythm';

const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'narrow' });
const date = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const longDate = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
const compact = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 });
const ranges = [{ value: 'week', label: 'This week' }, { value: 'today', label: 'Today' }] as const;

export function TrainingHome({ onRecords, onPlanWeek, scheduledRoutine, weeklyRoutine, visible, today, profile, trainingLevel, weeklyWorkouts, draft, recap, progressFailed,
  catalog, onProfile, onWorkout, onHistory, onRetry, onProfileChange, trainingPlan, trainingPlanFailed,
  onGraphs, onMuscleGoals, onMuscleSplit, historyRevision, workoutHeatmapFullColorSets, getScrollView }: HomeProps) {
  const { colors } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const small = width < 370 || fontScale > 1.15;
  const unit = useWeightUnit();
  const heatmap = useHomeMuscleHeatmap(historyRevision);
  const athlete = profile ?? defaultProfile;
  const training = recap?.training;
  const last = training?.latest;
  const pr = recap?.progress.records[0];
  const day = dateForDay(today);
  const start = workoutWeek(day);
  const trained = training?.trainingDays ?? [];
  const goal = weeklyWorkouts?.goal;
  const days = weeklyWorkouts?.thisWeek ?? trained.length;
  const week = Array.from({ length: 7 }, (_, index) => {
    const d = dateForDay(start);
    d.setDate(d.getDate() + index);
    return { d, key: trainingDay(d) };
  });
  const name = last?.routineName || (last?.exerciseId ? exerciseName(last.exerciseId, catalog) : 'Workout');
  const text = { color: colors.onSurface };
  const detail = { color: colors.onSurfaceVariant };
  const cover = athlete.coverPhoto;
  const headerInk = cover ? paper : ink;

  return (
    <View style={s.page}>
      <View style={s.hero}>
        {cover && <View aria-hidden style={StyleSheet.absoluteFill}>
          <Image style={StyleSheet.absoluteFill} source={{ uri: cover }} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: '#092122A8' }]} />
        </View>}
        <Wave fill={colors.surface} height={50} />
        <MotionPressable onPress={onProfile} accessibilityRole="button"
          accessibilityLabel={`Open profile for ${athlete.name}. Level ${trainingLevel?.level ?? 1}, ${weeklyWorkouts?.streak ?? 0}-week streak`}
          style={s.profile}>
          <View style={s.avatar}>
            {athlete.photo ? <Image style={StyleSheet.absoluteFill} source={{ uri: athlete.photo }} /> :
              <Text style={s.initial}>{Array.from(athlete.name)[0]?.toUpperCase()}</Text>}
          </View>
          <View style={s.flex}>
            <Text style={[s.name, { color: headerInk }]} numberOfLines={1}>Hi, {athlete.name}</Text>
            <Text style={[s.date, { color: headerInk }]}>{longDate.format(day)}</Text>
          </View>
          <View style={s.level}>
            <Icon name="star-four-points" size={15} color={mango} />
            <Text style={s.levelLabel}>Lv. {trainingLevel?.level ?? '–'}</Text>
          </View>
        </MotionPressable>
        <MotionPressable accessibilityRole="button" accessibilityLabel={draft ? `Resume workout, ${draft.name}` : 'Start workout'}
          accessibilityHint={draft ? `${draft.setCount} sets logged` : undefined} style={s.launch} onPress={onWorkout}>
          <View style={s.flex}>
            <Reveal change={draft ? 'resume' : 'start'} distance={16}>
              <Text style={[s.heroType, { fontSize: small ? 33 : 42, color: headerInk }]}>{draft ? 'Resume' : 'Start'}{'\n'}workout</Text>
              {draft && <Text style={[s.context, { color: headerInk }]}>{draft.name} · {draft.setCount} {draft.setCount === 1 ? 'set' : 'sets'}</Text>}
              <View style={s.play}>
                <Icon name="play" size={24} color={paper} />
                <Text style={s.playText}>{draft ? 'Continue' : 'Let’s go'}</Text>
              </View>
            </Reveal>
          </View>
          <Bounce active={visible} style={s.lifter} tilt={13} delay={80}><GymCat active={visible} /></Bounce>
        </MotionPressable>
      </View>

      <View style={s.body}>
        <MotionPressable accessibilityRole="button" onPress={() => onHistory(trained.at(-1) ?? today)}
          accessibilityLabel={`Open workout calendar. ${days}${goal ? ' of ' + goal : ''} training days this week. ${trained.map(key => longDate.format(dateForDay(key))).join(', ')}`}
          style={s.week}>
          <View style={s.line}>
            <Text style={[s.heading, text]}>This week</Text>
            <View style={s.inline}>
              <Icon name="fire" color={colors.statusBar === 'light' ? mango : '#AD4B26'} size={18} />
              <Text style={[s.streak, detail]}>{weeklyWorkouts?.streak ?? 0}-week streak</Text>
              <Icon name="arrow-top-right" size={18} color={colors.onSurface} />
            </View>
          </View>
          <View style={s.days}>
            {week.map(({ d, key }, i) => {
              const done = trained.includes(key);
              const current = key === today;
              return <Bounce key={key} tilt={0} active={visible} delay={90 + i * 34} style={s.flex}>
                <View style={[s.day, { backgroundColor: current ? mango : done ? mint : colors.surfaceHigh }]}>
                  <Text style={[s.dayLabel, done || current ? s.ink : detail]}>{weekday.format(d)}</Text>
                  <Text style={[s.dayNum, done || current ? s.ink : text]}>{d.getDate()}</Text>
                  {done ? <Icon name="check-bold" size={13} color={ink} /> : <View style={[s.dot, current && s.today]} />}
                </View>
              </Bounce>;
            })}
          </View>
          {recap ? <View style={s.totals}>
            {[
              { label: 'Volume', value: formatWeight(recap.training.volumeKg, unit, compact), full: formatWeight(recap.training.volumeKg, unit) },
              { label: 'Sets', value: recap.training.workingSets.toLocaleString() },
              { label: 'PRs', value: recap.progress.recordCount.toLocaleString() },
              { label: 'Days', value: goal ? `${days}/${goal}` : String(days) },
            ].map(({ label, value, full }, index) => (
              <View key={label} style={[s.stat, index === 0 && { flexGrow: 1.5 }, index > 0 && { borderStartColor: colors.outlineVariant, borderStartWidth: 1 }]}>
                <Text accessibilityLabel={full} style={[s.figure, text, small && { fontSize: 20 }]} adjustsFontSizeToFit numberOfLines={1}>{value}</Text>
                <Text style={[s.label, detail]}>{label}</Text>
              </View>
            ))}
          </View> : <Text style={detail}>{progressFailed ? 'Couldn’t load weekly stats.' : 'Loading…'}</Text>}
        </MotionPressable>

        <MotionPressable accessibilityRole="button" accessibilityLabel="Weekly routine" onPress={onPlanWeek}
          style={[s.line, { backgroundColor: colors.primaryContainer, borderRadius: 24, padding: 16 }]}>
          <Icon name="calendar-sync" size={24} color={colors.onPrimaryContainer} />
          <View style={[s.flex, { marginHorizontal: 8 }]}>
            <Text style={[s.entryTitle, { color: colors.onPrimaryContainer }]}>Weekly routine</Text>
            <Text style={[s.label, { color: colors.onPrimaryContainer }]}>
              {scheduledRoutine ? 'Today · ' + scheduledRoutine.name : weeklyRoutine.some(Boolean) ? 'Rest today' : 'Plan your week'}
            </Text>
          </View>
          <Icon name="chevron-right" size={22} color={colors.onPrimaryContainer} />
        </MotionPressable>

        <View style={s.journal}>
          <MotionPressable onPress={last ? () => onHistory(last.day) : onRetry} disabled={!last && !progressFailed}
            accessibilityRole={last || progressFailed ? 'button' : undefined} style={s.entry}>
            <Stamp icon="history" color={mint} size={46} turn={-10} />
            <View style={s.flex}>
              <Text style={s.entryLabel}>Last workout{last ? '   ·   ' + date.format(dateForDay(last.day)) : ''}</Text>
              <Text style={s.entryTitle}>{last ? name : progressFailed ? 'Tap to retry' : recap ? 'No workouts yet' : 'Loading…'}</Text>
              {last && <Text style={s.entryLabel}>{last.totalSets} {last.totalSets === 1 ? 'set' : 'sets'}</Text>}
            </View>
            {!!(last || progressFailed) && <Icon name="arrow-top-right" size={23} color={paper} />}
          </MotionPressable>
          {pr && <MotionPressable accessibilityRole="button" style={[s.entry, s.record]} onPress={() => onHistory(pr.day ?? trainingDay(new Date(pr.completedAt)))}>
            <Stamp icon="trophy" size={46} turn={9} />
            <View style={s.flex}>
              <Text style={s.entryLabel}>Recent {pr.kind === 'strength' ? 'strength' : 'weight'} PR</Text>
              <Text style={s.entryTitle}>{exerciseName(pr.exerciseId, catalog)}</Text>
              <Text style={s.entryLabel}>{formatWeight(pr.weightKg, unit)} × {pr.reps}</Text>
            </View>
            <Icon name="arrow-top-right" size={23} color={paper} />
          </MotionPressable>}
        </View>
        {profile && <WeeklyCheckIn profile={profile} onChange={onProfileChange} />}
        <View style={s.links}>
          {([
            ['Records', 'trophy-outline', mango, () => onRecords()],
            ['Graphs', 'chart-timeline-variant', coral, onGraphs],
            ['Muscle split', 'chart-donut', mango, onMuscleSplit],
            ['Weekly muscle goals', 'bullseye-arrow', mint, onMuscleGoals],
          ] as const).map(([label, icon, bg, press], i) => (
            <MotionPressable accessibilityRole="button" key={label} onPress={press}
              style={[s.link, { backgroundColor: bg }, i === 3 && s.full]}>
              <View style={s.line}>
                <Icon name={icon} size={26} color={ink} />
                <Icon name="arrow-top-right" size={20} color={ink} />
              </View>
              <View>
                <Text style={s.linkTitle}>{label}</Text>
                {i === 3 && <Text style={[s.label, s.ink]}>{trainingCoverageStatus(trainingPlan, trainingPlanFailed)}</Text>}
              </View>
            </MotionPressable>
          ))}
        </View>
        <MuscleHeatmapCard title="Muscle heatmap" getScrollView={getScrollView} compact catalog={catalog} counts={heatmap.result.data}
          profileSex={profile?.comparison?.sex} weekly={heatmap.range === 'week'} fullColorSets={workoutHeatmapFullColorSets}
          empty={heatmap.result.error ? 'Couldn’t load working sets.' : !heatmap.result.data ? 'Loading working sets…'
            : heatmap.range === 'week' ? 'No working sets logged this week.' : 'No working sets logged today.'}
          onRetry={heatmap.result.error ? heatmap.result.retry : undefined}
          controls={<HeatmapToggle label="Heatmap date range" options={ranges} value={heatmap.range} onChange={heatmap.setRange} />} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  page: { marginHorizontal: -20, marginTop: -8 },
  hero: { backgroundColor: coral, paddingHorizontal: 21, paddingTop: 15, paddingBottom: 49 },
  profile: { flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 50 },
  avatar: { width: 47, height: 47, borderRadius: 24, overflow: 'hidden', backgroundColor: paper, alignItems: 'center', justifyContent: 'center' },
  initial: { ...bold, fontSize: 23, color: ink },
  name: { ...bold, fontSize: 19, letterSpacing: -0.4 },
  date: { ...medium, fontSize: 13 },
  level: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: ink, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 22 },
  levelLabel: { ...bold, color: paper, fontSize: 14 },
  launch: { flexDirection: 'row', alignItems: 'center', paddingTop: 15, minHeight: 186 },
  flex: { flex: 1, minWidth: 0 },
  heroType: { ...bold, letterSpacing: -1.6 },
  context: { ...medium, fontSize: 14, marginTop: 5 },
  play: { flexDirection: 'row', alignItems: 'center', gap: 3, alignSelf: 'flex-start', borderRadius: 30, marginTop: 14,
    backgroundColor: ink, paddingStart: 13, paddingEnd: 19, minHeight: 46 },
  playText: { ...bold, color: paper, fontSize: 16 },
  lifter: { width: '53%', aspectRatio: 240 / 226, marginEnd: -12 },
  body: { paddingHorizontal: 19, gap: 17 },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4 },
  inline: { flexDirection: 'row', gap: 4, alignItems: 'center' },
  streak: { ...medium, fontSize: 13 },
  heading: { ...bold, fontSize: 27, letterSpacing: -0.9 },
  week: { gap: 13 },
  days: { flexDirection: 'row', gap: 5 },
  day: { borderRadius: 27, alignItems: 'center', gap: 3, paddingVertical: 9 },
  dayLabel: { ...medium, fontSize: 12 },
  dayNum: { ...bold, fontSize: 17 },
  ink: { color: ink },
  dot: { width: 5, height: 5, marginVertical: 4, borderRadius: 3 },
  today: { backgroundColor: ink },
  totals: { flexDirection: 'row', alignItems: 'center', paddingVertical: 5 },
  stat: { flex: 1, minWidth: 0, alignItems: 'center', gap: 1 },
  figure: { ...bold, fontSize: 25, letterSpacing: -0.9, maxWidth: '100%' },
  label: { ...medium, fontSize: 14 },
  journal: { backgroundColor: marine, borderRadius: 29, paddingHorizontal: 16 },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 91, paddingVertical: 13 },
  entryLabel: { ...medium, fontSize: 13, color: '#C5EDDF' },
  entryTitle: { ...bold, fontSize: 19, color: paper, letterSpacing: -0.4 },
  record: { borderTopWidth: 1, borderColor: '#FFFFFF40' },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  link: { flexGrow: 1, flexBasis: '45%', minHeight: 99, padding: 15, gap: 11, borderRadius: 26, justifyContent: 'space-between' },
  full: { flexBasis: '100%' },
  linkTitle: { ...bold, fontSize: 19, letterSpacing: -0.6, color: ink },
});
