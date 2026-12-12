# Android testing with QEMU and ADB

Use Expo Go to test GymTracker’s TypeScript and UI changes on Android. This is the workflow that opened the live app on the `GymTracker_API_35` QEMU emulator. Run the Metro commands from the project root.

## Connect the running emulator

1. Run `adb devices -l`. On this setup the device usually appears as `emulator-5554`. Use the listed serial if it differs. If it is already online, reuse it. For a manual boot, open the **Android Emulator** desktop shortcut for `GymTracker_API_35` and wait for `adb -s emulator-5554 shell getprop sys.boot_completed` to return `1`.
2. Check Expo Go with `adb -s emulator-5554 shell pm path host.exp.exponent`. If it is missing or incompatible, install the Android emulator APK that matches the Expo SDK in `package.json`. For example, an `expo` version starting with `58` needs the SDK 58 client. [Official Expo Go downloads](https://expo.dev/go)

   ```sh
   adb -s emulator-5554 install -r /path/to/Expo-Go.apk
   ```

3. Check the local server with `curl -fsS http://127.0.0.1:8081/status`. If it returns `packager-status:running`, reuse the server if it belongs to this GymTracker checkout. If the port is free, start Metro in its own terminal with one worker to limit load while QEMU is running.

   ```sh
   EXPO_OFFLINE=1 CI=1 npm start -- --go --localhost --port 8081 --max-workers 1
   ```

4. In another terminal, route the device’s localhost port to Metro and open GymTracker in Expo Go.

   ```sh
   gym_device=emulator-5554
   adb -s "$gym_device" reverse tcp:8081 tcp:8081
   adb -s "$gym_device" shell am start -W -a android.intent.action.VIEW \
     -d exp://127.0.0.1:8081 -p host.exp.exponent
   ```

5. Wait for GymTracker’s screen. The first Android bundle can take a while. An ADB `Status: ok` confirms the launch intent. Confirm the app rendered by looking at the emulator or inspecting an ADB screenshot. Dismiss Expo Go’s first-run developer prompt if it covers the app.

   ```sh
   adb -s "$gym_device" exec-out screencap -p > /tmp/gymtracker-android.png
   ```

## Update the running preview after a source change

1. Stop the GymTracker Metro process from its terminal with `Ctrl+C` and run the same Metro command above. `CI=1` disables file watching, so restarting Metro makes it read the updated checkout. If the server was launched in the background, identify its process and confirm it belongs to this checkout before stopping it.
2. Once `/status` responds, reapply the ADB mapping and reopen the project. Keep the emulator running. Force-stopping Expo Go restarts its app process and leaves its stored data in place.

   ```sh
   gym_device=emulator-5554
   adb -s "$gym_device" reverse tcp:8081 tcp:8081
   adb -s "$gym_device" shell am force-stop host.exp.exponent
   adb -s "$gym_device" shell am start -W -a android.intent.action.VIEW \
     -d exp://127.0.0.1:8081 -p host.exp.exponent
   ```

3. Check that Metro reports `Android Bundled` and that the changed UI appears on the device. For the rest timer, open or resume a workout and look for **Rest timer** under the exercise name. Exercises follow the workout default until you choose a duration or **Off** for that exercise. The header shows **Since last set** when the countdown is off.

## Rebuild the native Android app

Changes to native modules or Android app configuration need a native rebuild. Use the project’s Android script to compile and install GymTracker on the selected device. You can also update an existing install from a compatible APK built and signed for the same app.

```sh
npm run android -- --device
# To install an existing compatible APK:
adb -s emulator-5554 install -r /path/to/GymTracker.apk
```

## Check the workout notification

1. Open the native GymTracker build and turn on **Workout notification** and **Rest timer sound** under **Settings → Workout**. Grant Android notification access when prompted.
2. Start a workout with at least two exercises. Expand Gym Tracker in the notification shade. Use **−** and **+** below each value to adjust it with the same increments as the app. Use **Edit weight**, **Edit pin level**, or **Edit reps** below the row to type a new value in Android’s inline field. Tap **Set 1** to mark it **Warm-up**. Tap **Warm-up** to switch back. **Log warm-up** records the warm-up and keeps the working set available. **Log set** records the displayed values and advances. If a value is missing, **Open set** brings up the relevant field in the app. After the last set, **Review workout** opens the finish sheet.
3. Log a set with the timer enabled to check **Rest left** and the **Rest done** alert. Set an exercise to **Off** and check that the next log shows **Since last set**. In Android’s notification settings for Gym Tracker, the **Rest timer** channel controls the sound.
4. During an active workout, choose a Flat theme and then a Neumorphic theme under **Settings → Appearance**. Reopen the expanded notification after each change and check that the timer and fields follow the selected palette. In a Neumorphic theme, the fields have a thin outline and soft shadow. The outer card and inline keyboard use Android’s styling.

## Connection checks

- If Expo Go cannot connect, check `/status` on the host. Then run `adb -s emulator-5554 reverse --list` and reapply `reverse tcp:8081 tcp:8081` if the rule disappeared after a disconnect. The `exp://127.0.0.1:8081` URL over ADB worked on this setup when `10.0.2.2` did not.
- If it stays on the loading spinner, read the Metro terminal for bundle progress or errors. If Expo Go returns to the Android launcher during a refresh, send the project URL again after Metro finishes bundling and verify the rendered screen.
- If QEMU exits or reports a hang, stop there and report it. The emulator previously crashed during launch and hung on a retry. Keep the one-worker Metro setup when testing on this machine.
