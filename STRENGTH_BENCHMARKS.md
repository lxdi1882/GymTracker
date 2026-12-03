# Strength badges and session grades

## Current gym strength ranks

GymTracker bundles the bench press, squat, and deadlift bodyweight brackets from the [GymStreak training data study](https://www.gymstreak.com/research/strength-standards) as `gymstreak-2026-v2`. Source: GymStreak (2026), `b5_strength_standards.csv`, data through September 29, 2026, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). GymTracker transcribes the estimated-max cutoffs in kg and maps them to its own divisions.

The reference group is adult GymStreak app users who logged the lift. Each weight-and-sex bracket represents at least 100 lifters. GymTracker uses the published 10 kg bodyweight brackets without extrapolating missing rows. Age establishes adult eligibility. The source's age breakdowns are separate from its weight brackets. The source estimates each lifter's best working set of 1–10 reps with Epley, including singles. GymTracker uses that same formula for these ranks. The study's 20 kg minimum logged bar weight can bias some lower cutoffs upward, and its bodyweight comes from the user's latest profile. GymTracker scores using the lifter's bodyweight captured for the workout.

| Reference point | First division |
| --- | --- |
| 25th percentile | Silver IV |
| 50th percentile | Gold IV |
| 75th percentile | Platinum II |
| 90th percentile | Emerald II |
| 1.15 × the 90th-percentile load | Diamond IV |
| 1.50 × the 90th-percentile load | Master |
| 1.85 × the 90th-percentile load | Grandmaster |
| 2.25 × the 90th-percentile load | Challenger |

Between anchors, GymTracker interpolates division thresholds in kilograms. Divisions below the 25th percentile and above the 90th percentile use game milestones. The next target is an eligible set at the same load when it can be reached in up to 10 reps, or a rounded-up load at the same rep count. The profile shows the highest current division earned for each lift. It recalculates qualifying `gymstreak-2026-v1` sets from the saved comparison details. History displays the original workout result with a legacy label. For lifts outside the benchmark set, Progress offers a personal target based on the user's working sets. All calculations run offline.

## Legacy competition strength ranks

GymTracker preserves `van-den-hoek-2024-v1` for workouts assessed under that version, including when those workouts are edited. The reference derives from the relative 1RM cut points in Tables 3 and 4 of Daniel J. van den Hoek, Patrick L. Beaumont, Adele K. van den Hoek, Patrick J. Owen, Joel M. Garrett, Robert Buhmann, and Christopher Latella, *Normative data for the squat, bench press and deadlift exercises in powerlifting: Data from 809,986 competition entries*, Journal of Science and Medicine in Sport 27 (2024), 734–742. Tables were checked on November 30, 2026. The article is distributed under CC BY 4.0, which permits redistribution and adaptation with attribution. GymTracker transcribes the cut points, omits sample sizes and confidence intervals from the runtime table, and applies its own division labels. [Paper and tables](https://doi.org/10.1016/j.jsams.2024.07.005) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

The reference observations are successful competition lifts from unequipped, drug-tested powerlifting. GymTracker uses the published female and male reference tables and age bands of 12–17, 18–35, 36–59, 60–79, and 80+. These tables pool weight classes within each sex and age group. Each value already expresses a lift-to-bodyweight ratio. GymTracker divides the lifter’s estimated max by their recorded bodyweight once to put it on the same scale. The selected reference group and bodyweight are captured when a workout starts and saved with the result. The data describe competition entries, including repeated entries by some lifters. GymTracker makes no claim about standing among all gym-goers.

| Group | Badge lifts |
| --- | --- |
| Chest | Barbell bench press |
| Back | Conventional deadlift |
| Legs | Barbell back squat and conventional deadlift |
| Shoulders, Arms, Core | Local lift history and bests |

Use the total barbell load for these lifts. The benchmark follows raw powerlifting conventions, including competition-style squat depth, paused bench, and a deadlift completed to lockout. GymTracker relies on the exercise selection and the load/reps logged. It cannot verify technique or judge meet attempts. The source measured singles. GymTracker uses the logged load for a single and its existing Epley estimate for working sets of 2–10 reps. Estimates from regular training sets can differ from a tested max. Higher-rep and other exercises still contribute to actual volume and comparable rep records. Dumbbell estimates use the recorded per-hand load, and bodyweight-plus-added estimates use the bodyweight recorded for that set plus the external load. Neither receives a competition badge.

The following anchors are GymTracker game-design choices. Intermediate divisions use linear interpolation between adjacent anchors, rounded down to the reached division. The comparison reports an earned division rather than a percentile. Each lift keeps its best earned division and each muscle group shows its highest contributing lift.

| Reference point | Game division |
| --- | --- |
| Lowest positive ratio | Iron IV |
| Half the 10th-percentile cut point | Bronze IV |
| 10th percentile | Silver IV |
| 20th percentile | Gold IV |
| 30th percentile | Platinum IV |
| 40th percentile | Emerald IV |
| 50th percentile | Diamond IV |
| 60th percentile | Diamond I |
| 70th percentile | Master |
| 80th percentile | Grandmaster |
| 90th percentile and above | Challenger |

## Routine targets and letters

A routine freezes its working-set count and any available targets when it starts. Saved fields take precedence. Missing fields can come from the most recent prior working session with the same lift and set structure, at any loads explicitly prescribed. A prior partial session with a known plan cannot serve as a completed comparison. Baseline sets have no letter requirement. A live substitution retains the completed original slots and treats the replacement slots as baseline work. Sets added after the start are extra for that session. The finish options can save those changes to the template for later workouts.

A grade credits each planned set separately. Each set needs its prescribed load and at least the minimum reps. A skipped set or a different load receives no prescribed-rep credit. Reps above the minimum contribute to volume and comparable records. They cannot cover a missed rep elsewhere.

- **A** means every gradable target was hit. Repeats and prescribed deloads can earn A.
- **S** requires A and a planned-lift record against prior sessions. Beat the all-time rep total for the same exercise, load, and planned set count, or beat the previous best eligible estimated max for that lift. An established rep-total comparison needs every planned set. An estimated-max medal uses a gradable planned set.
- **SS** requires A and records on two distinct planned lifts. In a single-lift routine, S and a genuine promotion on gradable planned work also qualifies. First placement is its own event.
- **B** applies when every gradable set was performed at its target load and the workout missed one rep total or at most 10% of the required reps.
- **D** applies when at least half the required reps received no credit or at least half the gradable sets were skipped.
- **C** covers the remaining misses. A skipped gradable set earns C or D regardless of workout length.

Freestyle sessions and routines with only baseline work show volume and training progress without a letter. Workout volume sums logged load in kg × actual reps across all working sets, using the same logging conventions and including extra work. Training Level increases every five distinct local training days.

Existing grades with saved snapshots are displayed as legacy grades. Older workouts with no saved result remain ungraded. Older performances need a recorded comparison context to earn a new badge. Later check-ins affect future workouts, and the app stores the reference inputs used for each saved assessment. The workout log, profile, fixed benchmark data, and scoring all stay local.
