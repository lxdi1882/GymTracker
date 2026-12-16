# GymTracker

An offline strength-training tracker for planning workouts, logging sets, and seeing your progress over time. Built with Expo, React Native, and TypeScript.

## Pop theme

<table>
  <tr>
    <td><img src="docs/images/pop-home.jpg" width="230" alt="Pop Home with weekly training summary and gym cat" /></td>
    <td><img src="docs/images/pop-history.jpg" width="230" alt="Pop History with workout calendar and monthly totals" /></td>
    <td><img src="docs/images/pop-graph.jpg" width="230" alt="Pop exercise graph showing estimated strength over time" /></td>
  </tr>
  <tr>
    <td>Home</td>
    <td>History</td>
    <td>Exercise graph</td>
  </tr>
</table>

Screenshots from the web preview using sample workout data.

## Features

- Plan a repeating weekly routine or start a workout from scratch.
- Log working sets and warm-ups, track rest time, and resume unfinished workouts.
- Review personal records, lift graphs, and workout history.
- Follow weekly muscle goals and a muscle heatmap.
- Track strength ranks and optional sleep and energy ratings.
- Choose a theme and weight unit. Workout data stays on the device or in browser storage.

## Run locally

You’ll need Node.js and npm.

```sh
npm install
npm start
```

Open the project in a compatible Expo Go client, or run the web preview with `npm run web`.

For a native Android build, use `npm run android`. The workout notification requires a native build with the Android module.

## Documentation

- [Developer guide and feature map](docs/README.md)
- [Android testing](docs/android-testing.md)
- [UI and UX workflow](docs/ui-ux.md)

Run `npm run typecheck` and `npm test` to check changes.
