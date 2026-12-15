# GymTracker project guide

GymTracker is an offline strength-training tracker built with Expo, React Native, and TypeScript. Users can start a blank workout or build a routine manually or from a muscle map. They log sets, rest, and resume an unfinished session. The app tracks workout history, weekly goals, muscle coverage, lift trends, and strength ranks.

The shell has three tabs: Home, History, and Profile. Workout, Muscle Split, Graphs, and Settings open from within the app. Native builds save data in SQLite. The web build uses browser local storage.

## Find the owner of a feature

| Task | Where to start |
| --- | --- |
| Entry point, tabs, and screen routing | [App.tsx](../App.tsx) → [gym-tracker-screen.tsx](../src/views/gym-tracker-screen.tsx), [bottom-navigation.tsx](../src/views/bottom-navigation.tsx), [main view model](../src/view-models/use-gym-tracker-view-model.ts) |
| Home, weekly workout and muscle goals, heatmap | [home-screen.tsx](../src/views/home-screen.tsx), [training-home.tsx](../src/views/training-home.tsx), [weekly-workouts.ts](../src/weekly-workouts.ts), [training-plan.ts](../src/training-plan.ts), [muscle-heatmap.ts](../src/muscle-heatmap.ts) |
| Routine builder, exercise priorities, and targets | [routine-picker.tsx](../src/views/routine-picker.tsx), [routine-generator.ts](../src/routine-generator.ts), [routines.ts](../src/routines.ts) |
| In-workout logging, keypad, resume, and finish | [routine-workout.tsx](../src/views/routine-workout.tsx), [main view model](../src/view-models/use-gym-tracker-view-model.ts), [workout-resume.ts](../src/workout-resume.ts), [workout-finish-sheet.tsx](../src/views/workout-finish-sheet.tsx) |
| Android workout notification, set actions, and rest sound | [workout-notifications.ts](../src/workout-notifications.ts), [workout-set-input.ts](../src/workout-set-input.ts), [Android module](../modules/workout-notification/), [Android testing guide](android-testing.md) |
| Exercises, named machines, art, and instructions | [exercise-picker.tsx](../src/views/exercise-picker.tsx), [exercises.ts](../src/exercises.ts), [machine-options.tsx](../src/views/machine-options.tsx), [exercise-artwork.ts](../src/exercise-artwork.ts), [exercise instructions](../src/exercise-instructions.json), [artwork credits](../assets/exercises/ARTWORK-NOTICE.md) |
| History calendar, session detail, and Muscle Split | [history-screen.tsx](../src/views/history-screen.tsx), [muscle-split-screen.tsx](../src/views/muscle-split-screen.tsx), [date-range sheet](../src/views/muscle-date-range-sheet.tsx), [history view model](../src/view-models/use-history-view-model.ts), [history.ts](../src/history.ts) |
| Lift graphs, personal records, and volume calculations | [graphs-screen.tsx](../src/views/graphs-screen.tsx), [progress-screen.tsx](../src/views/progress-screen.tsx), [use-lift-trend.ts](../src/view-models/use-lift-trend.ts), [progression.ts](../src/progression.ts), [workout.ts](../src/workout.ts) |
| Session recap, grades, and strength ranks | [rank-results.tsx](../src/views/rank-results.tsx), [workout-results.ts](../src/ranking/workout-results.ts), [strength-rank.ts](../src/ranking/strength-rank.ts), [benchmark references](reference/strength-benchmarks.md) |
| Profile, theme, weight units, and settings | [profile-screen.tsx](../src/views/profile-screen.tsx), [settings-screen.tsx](../src/views/settings-screen.tsx), [training-profile.ts](../src/training-profile.ts), [app-preferences.ts](../src/app-preferences.ts), [UI/UX guide](ui-ux.md) |
| Database, workout persistence, and migrations | [native storage facade](../src/workout-storage.ts), [SQLite repository](../src/storage/workout-repository.ts), [schema and migrations](../src/storage/schema.ts), [web storage](../src/workout-storage.web.ts) |

## Home

[Pop](../src/views/training-home.tsx) and [Classic](../src/views/home-screen.tsx) keep the cover on Profile. On Pop, tap the plan beside the lifting cat to edit the weekly routine. **Start workout** opens the picker, and **Resume workout** returns to a draft. The week shows training days, gym time, working volume, sets and PRs. Volume marked ≈ includes estimated pin loads. **Weekly goals** opens both the training-day controls and muscle goals. Changes to the weekly workout goal start next Monday.

## Weekly routine

Tap today’s plan on Home or open **Weekly routine** in the routine picker. Assign any saved day routine to one or more weekdays and leave the others as rest days. **Save week** repeats the schedule every Monday through Sunday in local time. Set every day to Rest to clear it. [Weekly routine](../src/views/weekly-routine.tsx) uses [stable routine IDs](../src/weekly-routine.ts), so renaming or editing a routine updates its scheduled days. Deleting a routine clears only its assignments.

**Start workout** puts today's scheduled routine first. Other routines, Light Day and an empty workout remain available. An active draft always takes precedence. Planning does not change weekly goals or log a workout.

## Personal records

Open [Records](../src/views/records-screen.tsx) from Home or an exercise graph. Search by exercise or machine and tap a dated result to open the workout. Exercise Info keeps the animated guide and has a Records tab with a machine selector. [Record calculations](../src/exercise-records.ts) exclude warmups, keep pin levels separate from weights and use saved assessments for improvements. Older workouts show comparable best sets. Graphs retain measure and date filters.

## History and replay

History opens on the calendar with monthly totals and the selected day’s workouts. Expand a workout for the logged sets and **Replay recap**. **More detail** shows grade and target context. Exercises appear in order of their last logged set. Untimed lifts follow in saved order. [Replay](../src/workout-replay.ts) reads the original session without saving or earning progress. New assessments store weekly muscle goal gains. Older or reassessed sessions omit unavailable gains and ungraded logs stay ungraded.

## Profile and promotions

[Profile](../src/views/profile-screen.tsx) opens on the highest division earned across Deadlift, Bench and Squat. Tap another crest to see its set, next target and graph. The gear opens Settings, including Edit profile. [Training activity](../src/views/profile-showcase.tsx) opens a full year and each month links to History. [Promotions](../src/views/rank-up.tsx) play before the recap, including when replaying saved placements. Skip to recap bypasses the remaining promotions. Reduce motion skips the sequence and App sounds controls the cue.

## Appearance and feedback

Fresh installs use **Pop · System**, which follows the device’s light or dark mode. Select **Pop · Light** or **Pop · Dark** in **Profile → Settings → Appearance** to pin a mode. Existing explicit theme selections are preserved. [Theme styles](../src/theme.ts) supply the palette and display type. [The gym cat](../src/views/gym-cat.tsx) and [shared motion and illustration components](../src/views/rhythm.tsx) give Home, the workout screens and the recap their visual identity. The cat lifts on Home and dances during the recap. These animations are silent and pause when the app goes into the background. **Reduce motion** keeps both poses still.

**App sounds** in Appearance controls [navigation and set confirmation](../src/app-sounds.tsx) and [recap cues](../src/recap-audio.ts). All sounds are bundled locally. Rest timer sound is separate. Native development builds made before the addition of Expo Audio need a rebuild.

The [set replay](../src/views/workout-set-replay.tsx) uses [pitched hits and cumulative volume](../src/recap-rhythm.ts) for each saved set. The level bar and [weekly muscle goals](../src/views/muscle-goal-reveal.tsx) follow the count. **Skip reveal** stops the cues and shows final values immediately. **Replay** repeats the presentation without saving again. **Reduce motion** shows final values directly and retains completion and record sounds when enabled.

## Details that affect changes

- [workout.ts](../src/workout.ts) distinguishes weight, pin level, warmups, and bodyweight. Use the existing helpers for volume and load comparisons. Muscle Split counts working sets. The heatmap and session volume use different calculations.
- [routines.ts](../src/routines.ts) owns set suggestions and slot handling. Explicit targets and Auto targets follow different paths. Check warmups, partial sessions, and named machines when changing suggestions.
- The workout header clock in [session-clock.tsx](../src/views/session-clock.tsx) opens live rest controls and the default duration. It counts up since the last set when the countdown is off. Each exercise can use the default, set its own duration, or turn its timer off. Durations are saved by exercise ID, and custom values range from 0:05 to 8:00. Adjustments and Skip affect the current countdown.
- In an Android development build, enable **Workout notification** or **Rest timer sound** under **Settings → Workout**. The **Rest timer** notification channel controls playback. On devices in deep idle, Android may delay the rest-finished alert when exact alarms are unavailable.
- Native and web storage expose the same workout actions through platform-specific files. Check both when changing the draft, History, or the shape of stored data. [Repository tests](../tests/workout-repository.test.mjs) and [web storage tests](../tests/workout-storage.web.test.mjs) cover these paths.

- The finish sheet accepts optional sleep and energy ratings. The recap acknowledges a logged accomplishment, and **Graphs → Sleep & Energy** charts rated workouts against recent lift history. The opening cards show the performance difference for poor sleep and low energy together. Each trend line shows weekly comparisons over a rolling 90-day window, with gaps where there are too few workouts. The 12-month chart has its own Sleep and Energy switch. The monthly tally shows low, average, and high ratings for each metric, including Light Days. **Go lighter today** on a saved routine reduces that session’s working sets without changing the template. Light Days count toward goals and records and are excluded from Auto targets and sleep and energy comparisons.

## Run the app and checks

See [Android testing with QEMU and ADB](android-testing.md) to open the latest code in Expo Go, refresh an existing preview, or rebuild the Android app.

| Command | Purpose |
| --- | --- |
| `npm start` | Start the Expo development server |
| `npm run web` | Open the web version for a quick flow check |
| `npm run android` | Build and run on an Android emulator or connected device |
| `npm run typecheck` | Check TypeScript and imports |
| `npm test` | Run the [Node test suite](../tests/) |

[Demo data generator](../scripts/generate-demo.mjs) prints synthetic workout data as JSON for isolated previews. Keep preview data separate from real workout history.
