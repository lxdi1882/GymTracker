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
import { homeStats } from './home-stats';
import { GymCat } from './gym-cat';
import { bold, Bounce, coral, ink, mango, marine, medium, mint, paper, Stamp, Wave } from './rhythm';

const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'narrow' });
const date = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const longDate = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
const ranges = [{ value: 'week', label: 'This week' }, { value: 'today', label: 'Today' }] as const;

export function TrainingHome({ onRecords, onPlanWeek, scheduledRoutine, weeklyRoutine, visible, today, profile, trainingLevel, weeklyWorkouts, draft, recap, progressFailed,
  catalog, onProfile, onWorkout, onHistory, onRetry, onProfileChange, trainingPlan, trainingPlanFailed,
  onGraphs, onMuscleGoals, onMuscleSplit, historyRevision, workoutHeatmapFullColorSets, getScrollView }: HomeProps) {
  const { colors } = useTheme();
  const { width, height, fontScale } = useWindowDimensions();
  const small = width < 370 || fontScale > 1.15;
  const short = height < 710;
  const unit = useWeightUnit();
  const heatmap = useHomeMuscleHeatmap(historyRevision);
  const athlete = profile ?? defaultProfile;
  const training = recap?.training;
  const last = training?.latest;
  const stats = recap && homeStats(recap, unit);
  const statsLabel = stats?.map(stat => stat.spoken ?? stat.value + ' ' + stat.label).join(', ');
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
  const plan = scheduledRoutine?.name ?? (weeklyRoutine.some(Boolean) ? 'Rest day' : 'Plan your week');
  const planLabel = weeklyRoutine.some(Boolean) ? 'Today’s plan' : 'Weekly routine';
  const titleStyle = [s.heroType, small && s.smallTitle, (draft?.name ?? plan).length > 15 && s.longTitle];

  return (
    <View style={s.page}>
      <View style={s.hero}>
        <Wave fill={colors.surface} height={34} />
        <MotionPressable onPress={onProfile} accessibilityRole="button"
          accessibilityLabel={`Open profile for ${athlete.name}. Level ${trainingLevel?.level ?? 1}, ${weeklyWorkouts?.streak ?? 0}-week streak`}
          style={s.profile}>
          <View style={s.avatar}>
            {athlete.photo ? <Image style={StyleSheet.absoluteFill} source={{ uri: athlete.photo }} /> :
              <Text style={s.initial}>{Array.from(athlete.name)[0]?.toUpperCase()}</Text>}
          </View>
          <View style={s.flex}>
            <Text style={[s.name, s.ink]} numberOfLines={1}>Hi, {athlete.name}</Text>
            <Text style={[s.date, s.ink]}>{longDate.format(day)}</Text>
          </View>
          <View style={s.level}>
            <Icon name="star-four-points" size={15} color={mango} />
            <Text style={s.levelLabel}>Lv. {trainingLevel?.level ?? '–'}</Text>
          </View>
        </MotionPressable>
        <View style={s.launch}>
          <View style={s.flex}>
            <Reveal change={draft ? 'resume' : plan} distance={12}>
              {draft ? <>
                <Text style={s.planLabel}>In progress</Text>
                <Text style={titleStyle} numberOfLines={3} adjustsFontSizeToFit>{draft.name}</Text>
                <Text style={s.context}>{draft.setCount} {draft.setCount === 1 ? 'set' : 'sets'} logged</Text>
              </> : (
                <MotionPressable accessibilityRole="button" accessibilityLabel="Weekly routine"
                  accessibilityHint={planLabel + ', ' + plan + '. Edit your week'} onPress={onPlanWeek} style={s.plan}>
                  <View style={s.inline}>
                    <Icon name="calendar-sync" color={ink} size={17} />
                    <Text style={s.planLabel}>{planLabel}</Text>
                    <Icon name="chevron-right" color={ink} size={16} />
                  </View>
                  <Text style={titleStyle} numberOfLines={3} adjustsFontSizeToFit>{plan}</Text>
                  {scheduledRoutine && <Text style={s.context}>{scheduledRoutine.lifts.length} {scheduledRoutine.lifts.length === 1 ? 'exercise' : 'exercises'}</Text>}
                </MotionPressable>
              )}
            </Reveal>
          </View>
          <Bounce active={visible} style={s.lifter} tilt={10} delay={80}><GymCat active={visible} /></Bounce>
        </View>
        <MotionPressable accessibilityRole="button" accessibilityLabel={draft ? `Resume workout, ${draft.name}` : 'Start workout'}
          accessibilityHint={draft ? `${draft.setCount} sets logged` : 'Choose a routine or an empty workout'}
          style={s.play} pressCorners={[30, 18]} onPress={onWorkout}>
          <Icon name="play" size={26} color={mango} />
          <Text style={s.playText}>{draft ? 'Resume workout' : 'Start workout'}</Text>
        </MotionPressable>
      </View>

      <View style={[s.body, short && { gap: 10 }]}>
        {draft && <MotionPressable accessibilityRole="button" accessibilityLabel="Weekly routine" onPress={onPlanWeek}
          style={[s.draftPlan, { backgroundColor: colors.surfaceContainer }]}>
          <Icon name="calendar-sync" color={colors.primary} size={20} />
          <Text style={[s.flex, s.label, text]}>{weeklyRoutine.some(Boolean) ? 'Today · ' + plan : plan}</Text>
          <Icon name="chevron-right" color={colors.primary} size={21} />
        </MotionPressable>}
        <MotionPressable accessibilityRole="button" onPress={() => onHistory(trained.at(-1) ?? today)}
          accessibilityLabel={`Open workout calendar. ${statsLabel ? statsLabel + '. ' : ''}${days}${goal ? ' of ' + goal : ''} training days this week. ${trained.map(key => longDate.format(dateForDay(key))).join(', ')}`}
          style={s.week}>
          <View style={s.line}>
            <View style={s.inline}>
              <Text style={[s.heading, text, small && { fontSize: 20 }]}>This week</Text>
              <Text style={[s.goal, { backgroundColor: colors.primaryContainer, color: colors.onPrimaryContainer }]}>
                {goal ? `${days}/${goal} days` : `${days} ${days === 1 ? 'day' : 'days'}`}
              </Text>
            </View>
            <View style={s.inline}>
              <Icon name="fire" color={colors.statusBar === 'light' ? mango : '#AD4B26'} size={18} />
              <Text style={[s.streak, detail]}>{weeklyWorkouts?.streak ?? 0}-week streak</Text>
              {!small && <Icon name="arrow-top-right" size={16} color={colors.onSurface} />}
            </View>
          </View>
          <View style={s.days}>
            {week.map(({ d, key }, i) => {
              const done = trained.includes(key);
              const current = key === today;
              return <Bounce key={key} tilt={0} active={visible} delay={90 + i * 34} style={s.flex}>
                <View style={[s.day, short && { paddingVertical: 6 }, { backgroundColor: current ? mango : done ? mint : colors.surfaceHigh }]}>
                  <Text style={[s.dayLabel, done || current ? s.ink : detail]}>{weekday.format(d)}</Text>
                  <Text style={[s.dayNum, done || current ? s.ink : text]}>{d.getDate()}</Text>
                  {done ? <Icon name="check-bold" size={13} color={ink} /> : <View style={[s.dot, current && s.today]} />}
                </View>
              </Bounce>;
            })}
          </View>
          {stats ? <View style={[s.totals, short && { paddingVertical: 2 }]}>
            {stats.map(({ label, value, spoken }, index) => (
              <View key={label} style={[s.stat, index < 2 && { flexGrow: 1.7 },
                index > 0 && { borderStartColor: colors.outlineVariant, borderStartWidth: 1 }]}>
                <Text accessibilityLabel={spoken} style={[s.figure, text, index < 2 && { fontSize: small ? 17 : 19 }]}
                  adjustsFontSizeToFit>{value}</Text>
                <Text style={[s.label, detail]}>{label}</Text>
              </View>
            ))}
          </View> : <Text style={detail}>{progressFailed ? 'Couldn’t load weekly stats.' : 'Loading…'}</Text>}
        </MotionPressable>

        <View style={s.links}>
          {([
            ['Records', 'trophy-outline', mango, () => onRecords()],
            ['Graphs', 'chart-timeline-variant', mint, onGraphs],
            ['Weekly goals', 'bullseye-arrow', coral, onMuscleGoals],
            ['Muscle split', 'chart-donut', colors.tertiaryContainer, onMuscleSplit],
          ] as const).map(([label, icon, bg, press], index) => {
            const color = index === 3 ? colors.onTertiaryContainer : ink;
            return <MotionPressable accessibilityRole="button" accessibilityLabel={label} key={label} onPress={press}
              style={[s.link, { backgroundColor: bg }, short && { minHeight: 49 }]} pressCorners={[20, 14]}>
              <Icon name={icon} size={small ? 20 : 23} color={color} />
              <Text style={[s.linkTitle, { color, fontSize: small ? 15 : 17 }]}>{label}</Text>
            </MotionPressable>;
          })}
        </View>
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
          {pr && <MotionPressable accessibilityRole="button" style={[s.entry, s.record]} onPress={() => onRecords(pr.exerciseId)}>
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
        <MotionPressable accessibilityRole="button" onPress={onMuscleGoals} style={[s.line, { minHeight: 48 }]}>
          <Text style={[s.heading, text]}>Muscle goals</Text>
          <View style={s.inline}>
            <Text style={[s.label, detail]}>{trainingCoverageStatus(trainingPlan, trainingPlanFailed)}</Text>
            <Icon name="chevron-right" color={colors.primary} size={20} />
          </View>
        </MotionPressable>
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
  hero: { backgroundColor: coral, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 36 },
  profile: { flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 50 },
  avatar: { width: 47, height: 47, borderRadius: 24, overflow: 'hidden', backgroundColor: paper, alignItems: 'center', justifyContent: 'center' },
  initial: { ...bold, fontSize: 23, color: ink },
  name: { ...bold, fontSize: 19, letterSpacing: -0.4 },
  date: { ...medium, fontSize: 13 },
  level: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: ink, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 22 },
  levelLabel: { ...bold, color: paper, fontSize: 14 },
  launch: { flexDirection: 'row', alignItems: 'center', minHeight: 140, paddingVertical: 4 },
  flex: { flex: 1, minWidth: 0 },
  plan: { minHeight: 56, justifyContent: 'center', gap: 2 },
  draftPlan: { flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 48, borderRadius: 20, paddingHorizontal: 16 },
  planLabel: { ...bold, fontSize: 14, color: ink, flexShrink: 1 },
  heroType: { ...bold, fontSize: 38, color: ink, letterSpacing: -1.3 },
  smallTitle: { fontSize: 30 },
  longTitle: { fontSize: 23, letterSpacing: -0.5 },
  context: { ...medium, fontSize: 14, color: ink },
  play: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: ink, minHeight: 54, paddingHorizontal: 14 },
  playText: { ...bold, color: paper, fontSize: 20, letterSpacing: -0.3, flexShrink: 1 },
  lifter: { width: '48%', maxWidth: 228, aspectRatio: 240 / 226, marginEnd: -5 },
  body: { paddingHorizontal: 19, gap: 14 },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4 },
  inline: { flexDirection: 'row', gap: 4, alignItems: 'center' },
  streak: { ...medium, fontSize: 12 },
  heading: { ...bold, fontSize: 23, letterSpacing: -0.9 },
  goal: { ...bold, fontSize: 12, borderRadius: 14, overflow: 'hidden', paddingHorizontal: 8, paddingVertical: 4 },
  week: { gap: 9 },
  days: { flexDirection: 'row', gap: 5 },
  day: { borderRadius: 27, alignItems: 'center', gap: 3, paddingVertical: 9 },
  dayLabel: { ...medium, fontSize: 12 },
  dayNum: { ...bold, fontSize: 17 },
  ink: { color: ink },
  dot: { width: 5, height: 5, marginVertical: 4, borderRadius: 3 },
  today: { backgroundColor: ink },
  totals: { flexDirection: 'row', alignItems: 'center', paddingVertical: 5 },
  stat: { flex: 1, minWidth: 0, alignItems: 'center', gap: 1 },
  figure: { ...bold, fontSize: 22, textAlign: 'center', letterSpacing: -0.7, maxWidth: '100%' },
  label: { ...medium, fontSize: 14 },
  journal: { backgroundColor: marine, borderRadius: 29, paddingHorizontal: 16 },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 91, paddingVertical: 13 },
  entryLabel: { ...medium, fontSize: 13, color: '#C5EDDF' },
  entryTitle: { ...bold, fontSize: 19, color: paper, letterSpacing: -0.4 },
  record: { borderTopWidth: 1, borderColor: '#FFFFFF40' },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  link: { flexGrow: 1, flexBasis: '45%', flexDirection: 'row', alignItems: 'center', minHeight: 57, gap: 7, paddingHorizontal: 11, paddingVertical: 8 },
  linkTitle: { ...bold, flexShrink: 1, letterSpacing: -0.4 },
});
