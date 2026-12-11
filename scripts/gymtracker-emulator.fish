#!/usr/bin/env fish

argparse 'h/help' 'app' 'headless' -- $argv
or exit 2

if set -q _flag_help
    printf '%s\n' 'Usage: gymtracker-emulator [--app] [--headless]' \
        '  --app       Build and run GymTracker with Expo on the emulator.' \
        '  --headless  Run the emulator without a window.'
    exit 0
end

if test (count $argv) -gt 0
    printf 'Unexpected arguments. Run gymtracker-emulator --help.\n' >&2
    exit 2
end

set -l sdk "$ANDROID_HOME"
if test -z "$sdk"
    set sdk "$ANDROID_SDK_ROOT"
end
if test -z "$sdk"
    set sdk "$HOME/Android/Sdk"
end
set -lx ANDROID_HOME "$sdk"
set -l emulator "$sdk/emulator/emulator"
set -l adb "$sdk/platform-tools/adb"
set -l avd GymTracker_API_35

if not test -x "$emulator"; or not test -x "$adb"
    printf 'Android Emulator and Platform Tools are required in %s.\n' "$sdk" >&2
    exit 1
end
if not "$emulator" -list-avds | string match -q -- "$avd"
    printf 'Android virtual device %s is missing.\n' "$avd" >&2
    exit 1
end

function gymtracker_serial --argument-names adb avd
    for serial in ("$adb" devices | string match -r '^emulator-[0-9]+(?=\s+device$)')
        if "$adb" -s "$serial" emu avd name 2>/dev/null | string trim | string match -q -- "$avd"
            printf '%s\n' "$serial"
            return 0
        end
    end
    return 1
end

set -l serial (gymtracker_serial "$adb" "$avd")
set -l emulator_args -avd "$avd" -accel on
if set -q _flag_headless
    set -a emulator_args -no-window -no-audio -gpu software
else
    set -a emulator_args -gpu auto
end

if not set -q _flag_app
    if test -n "$serial"
        printf '%s is already running (%s).\n' "$avd" "$serial"
        exit 0
    end
    exec "$emulator" $emulator_args
end

set -l project (path dirname (path dirname (realpath (status filename))))
if not test -x "$project/node_modules/.bin/expo"
    printf 'Run npm ci in %s before using --app.\n' "$project" >&2
    exit 1
end
if not set -q JAVA_HOME; and test -x /usr/lib/jvm/java-21-openjdk/bin/java
    set -gx JAVA_HOME /usr/lib/jvm/java-21-openjdk
    set -gx PATH "$JAVA_HOME/bin" $PATH
end

set -l emulator_pid
set -l log
if test -z "$serial"
    set log (mktemp -t gymtracker-emulator.XXXXXXXX.log)
    or exit 1
    "$emulator" $emulator_args >"$log" 2>&1 &
    set emulator_pid $last_pid
    disown $emulator_pid
    printf 'Starting %s. Emulator log is %s\n' "$avd" "$log"
end

printf 'Waiting for Android to finish booting…\n'
for attempt in (seq 150)
    set serial (gymtracker_serial "$adb" "$avd")
    if test -n "$serial"; and "$adb" -s "$serial" shell getprop sys.boot_completed 2>/dev/null | string trim | string match -q 1
        cd "$project"; or exit 1
        exec "$project/node_modules/.bin/expo" run:android --device "$serial" --port 8091
    end
    if test -n "$emulator_pid"; and not kill -0 $emulator_pid 2>/dev/null
        printf 'Emulator exited during startup. See %s.\n' "$log" >&2
        exit 1
    end
    sleep 2
end

printf 'Timed out waiting for %s to finish booting.\n' "$avd" >&2
exit 1
