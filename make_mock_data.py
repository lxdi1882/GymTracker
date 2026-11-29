#!/usr/bin/env python3
"""
make_mock_data.py - fill a TEST copy of the GymTracker database with a year of fake workouts.

  python3 make_mock_data.py ~/gymtracker-mock.db3
  python3 make_mock_data.py ~/gymtracker-mock.db3 --wipe        # replace history already in the test db
  python3 make_mock_data.py ~/gymtracker-mock.db3 --weeks 104   # two years

The database file must already exist: run the app once with GYMTRACKER_DB pointing at it,
so the app creates the tables and seeds the exercises itself. This script only adds history.

It refuses to touch any file called gymtracker.db3, because that is your real database.
"""
import argparse
import os
import random
import sqlite3
import sys
from datetime import date, datetime, timedelta

# name: (start_kg, end_kg, step_kg, rep_low, rep_high, sets)
# start -> end is roughly what a year of steady training looks like. Pull-ups and dips are
# the weight ADDED on top of bodyweight, so they start at 0.
PLAN = {
    "Incline Dumbbell Press":     (18,  30,   2,   8, 12, 3),
    "Peck Deck Machine":          (35,  55,   2.5, 10, 15, 3),
    "Close Grip Pull-Ups":        (0,   12.5, 2.5, 6, 10, 3),
    "T-Bar Rows (Wide Grip)":     (30,  55,   2.5, 8, 12, 3),
    "Lat Pulldown Machine":       (45,  65,   2.5, 8, 12, 3),
    "Dips":                       (0,   20,   2.5, 6, 10, 3),
    "Single Arm Cable Extension": (10,  20,   2.5, 10, 15, 3),
    "Preacher Curls Machine":     (20,  35,   2.5, 8, 12, 3),
    "Reverse Curls":              (15,  25,   2.5, 10, 15, 3),
    "Machine Shoulder Press":     (30,  50,   2.5, 8, 12, 3),
    "Lateral Raise":              (6,   12,   1,   12, 20, 4),
    "Deadlift":                   (70,  130,  5,   4, 6, 3),
    "Leg Press Machine":          (100, 180,  5,   8, 12, 4),
    "Leg Extension":              (35,  60,   2.5, 10, 15, 3),
    "Hamstring Curls":            (30,  50,   2.5, 10, 15, 3),
}

TEMPLATES = [
    ("Push", ["Incline Dumbbell Press", "Peck Deck Machine", "Machine Shoulder Press",
              "Lateral Raise", "Single Arm Cable Extension", "Dips"]),
    ("Pull", ["Close Grip Pull-Ups", "T-Bar Rows (Wide Grip)", "Lat Pulldown Machine",
              "Preacher Curls Machine", "Reverse Curls"]),
    ("Legs", ["Deadlift", "Leg Press Machine", "Leg Extension", "Hamstring Curls"]),
    ("Upper", ["Machine Shoulder Press", "Lat Pulldown Machine", "Incline Dumbbell Press",
               "T-Bar Rows (Wide Grip)", "Preacher Curls Machine", "Lateral Raise"]),
]

# weeks ago -> how many sessions that week. These are the dents that make the streak,
# history months and charts look like a real year instead of a perfect machine.
MISSED_WEEKS = {8: 2, 15: 0, 16: 2, 29: 0, 30: 2, 41: 1}
DELOAD_WEEKS = {5, 19, 34, 47}    # same sessions, lighter weights
GOAL_FOR_SUMMARY = 3              # the app's default weekly goal

DOTNET_EPOCH = datetime(1, 1, 1)


def dotnet_ticks(dt: datetime) -> int:
    """.NET DateTime.Ticks: 100ns steps since 0001-01-01. sqlite-net stores DateTime like this."""
    delta = dt - DOTNET_EPOCH
    return (delta.days * 86400 + delta.seconds) * 10_000_000 + delta.microseconds * 10


# ---------------------------------------------------------------- generating the fake year

def monday_of(d: date) -> date:
    return d - timedelta(days=d.weekday())


def plan_week(rng, weeks_ago, weeks_total):
    if weeks_ago in MISSED_WEEKS:
        n = MISSED_WEEKS[weeks_ago]
    elif weeks_ago >= weeks_total - 2:
        n = 2                                  # easing back in during the first two weeks
    else:
        n = 4 if rng.random() < 0.65 else 3

    layouts = {
        4: [(0, 1, 3, 4)],
        3: [(0, 2, 4), (0, 3, 5), (1, 3, 5)],
        2: [(1, 4), (2, 5), (0, 3)],
        1: [(2,), (3,), (4,)],
        0: [()],
    }
    days = list(rng.choice(layouts[n]))

    # sometimes a session slides one day later, but never onto another session
    if days and rng.random() < 0.25:
        i = rng.randrange(len(days))
        if days[i] < 6 and (days[i] + 1) not in days:
            days[i] += 1
    return sorted(days)


def weight_for(rng, name, d, start_date, end_date, deload):
    start, end, step, *_ = PLAN[name]
    span = max(1, (end_date - start_date).days)
    t = min(1.0, max(0.0, (d - start_date).days / span))
    # fast gains early, slower later, but never flat, so there are still records near the end
    progress = 0.5 * t + 0.5 * (1 - (1 - t) ** 2)
    w = start + (end - start) * progress
    if deload:
        w *= 0.9
    w = round(w / step) * step
    if rng.random() < 0.08:                    # an off day
        w -= step
    return max(0.0, round(w, 2))


def make_sets(rng, name, w):
    _, _, _, lo, hi, n = PLAN[name]
    reps = rng.randint(lo, hi)
    out = []
    for _ in range(n):
        out.append((w, reps))
        reps = max(max(1, lo - 2), reps - rng.choice([0, 0, 1, 2]))   # fatigue across sets
    return out


def generate(rng, today, weeks, available):
    """Returns a list of sessions in date order. Never creates a session for today or later."""
    end_date = today
    start_date = today - timedelta(days=weeks * 7)
    this_monday = monday_of(today)
    sessions = []
    rotation = 0

    for weeks_ago in range(weeks - 1, -1, -1):
        monday = this_monday - timedelta(days=7 * weeks_ago)
        deload = weeks_ago in DELOAD_WEEKS

        for day_index in plan_week(rng, weeks_ago, weeks):
            d = monday + timedelta(days=day_index)
            if d >= today or d < start_date:
                continue

            _, names = TEMPLATES[rotation % len(TEMPLATES)]
            rotation += 1

            todays = []
            for name in names:
                if name not in available:
                    continue
                if len(names) > 3 and rng.random() < 0.08:   # skipped one that day
                    continue
                todays.append(name)
            if not todays:
                continue

            logs = [(name, make_sets(rng, name, weight_for(rng, name, d, start_date, end_date, deload)))
                    for name in todays]

            n_sets = sum(len(s) for _, s in logs)
            minutes = n_sets * 2.2 + len(logs) * 2.5 + rng.uniform(5, 12)
            duration = int(minutes * 60)
            # the first months pre-date the workout timer, so those have no duration
            if (d - start_date).days < 91 and rng.random() < 0.10:
                duration = 0

            when = datetime(d.year, d.month, d.day, rng.randint(16, 20), rng.randint(0, 59))
            sessions.append({"date": when, "duration": duration, "logs": logs})

    return sessions


# ------------------------------------------------- mirrors of what the app computes on Home

def recent_prs(sessions, now, days_back=7):
    """Same rule as DatabaseService.GetRecentPRsAsync."""
    cutoff = now - timedelta(days=days_back)
    prs = []
    for s in sessions:
        if s["date"] < cutoff:
            continue
        for name, sets in s["logs"]:
            best = 0.0
            for other in sessions:
                if other["date"] >= s["date"]:
                    continue
                for oname, osets in other["logs"]:
                    if oname == name:
                        best = max(best, max(w for w, _ in osets))
            for w, r in sets:
                if w > best:
                    prs.append((name, w, r, s["date"]))
                    best = w
    return prs


def ensure_recent_prs(sessions, today, want=2):
    """Make sure Home has a couple of personal records to show, by bumping the newest sessions."""
    have = {p[0] for p in recent_prs(sessions, datetime.combine(today, datetime.min.time()))}
    if len(have) >= want:
        return

    for s in reversed(sessions):
        if len(have) >= want or (today - s["date"].date()).days > 4:
            break
        for i, (name, sets) in enumerate(s["logs"]):
            if len(have) >= want:
                break
            if name in have:
                continue
            prev = [max(w for w, _ in os_)
                    for o in sessions if o["date"] < s["date"]
                    for n2, os_ in o["logs"] if n2 == name]
            if not prev:
                continue
            step = PLAN[name][2]
            new_w = max(prev) + step
            s["logs"][i] = (name, [(new_w, r) for _, r in sets])
            have.add(name)


def start_of_week(d):
    return d - timedelta(days=d.weekday())


def weekly_streak(sessions, today, goal):
    """Same rule as DatabaseService.GetWeeklyStreakAsync."""
    counts = {}
    for s in sessions:
        counts.setdefault(start_of_week(s["date"].date()), set()).add(s["date"].date())
    week = start_of_week(today)
    this_week = len(counts.get(week, ()))
    streak = 1 if this_week >= goal else 0
    week -= timedelta(days=7)
    while len(counts.get(week, ())) >= goal:
        streak += 1
        week -= timedelta(days=7)
    return streak, this_week


# ----------------------------------------------------------------------------- the database

def table_columns(conn, table):
    return {row[1]: (row[2] or "").lower() for row in conn.execute(f'PRAGMA table_info("{table}")')}


def insert(conn, table, cols, values):
    """Insert only the columns this database actually has, so a later model change can't break it."""
    keep = [(c, v) for c, v in values.items() if c in cols]
    names = ",".join(f'"{c}"' for c, _ in keep)
    marks = ",".join("?" for _ in keep)
    cur = conn.execute(f'INSERT INTO "{table}" ({names}) VALUES ({marks})', [v for _, v in keep])
    return cur.lastrowid


def main():
    ap = argparse.ArgumentParser(description="Fill a TEST GymTracker database with fake workout history.")
    ap.add_argument("db", help="path to the TEST database (must already exist)")
    ap.add_argument("--weeks", type=int, default=52, help="how many weeks of history (default 52)")
    ap.add_argument("--wipe", action="store_true", help="delete history already in the test db first")
    ap.add_argument("--seed", type=int, default=7, help="same seed = same fake year")
    ap.add_argument("--today", help="pretend today is YYYY-MM-DD (default: really today)")
    args = ap.parse_args()

    path = os.path.abspath(os.path.expanduser(args.db))

    if os.path.basename(path).lower() == "gymtracker.db3":
        sys.exit("Refusing: that file name is your REAL database (gymtracker.db3).\n"
                 "Use a different file, like ~/gymtracker-mock.db3.")
    if not os.path.isfile(path):
        sys.exit(f"{path} doesn't exist yet.\n"
                 "Run the app once with GYMTRACKER_DB pointing at it, close it, then run this again.")

    today = date.fromisoformat(args.today) if args.today else date.today()
    conn = sqlite3.connect(path)

    try:
        needed = ["Exercise", "WorkoutSession", "ExerciseLog", "SetEntry"]
        have = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        missing = [t for t in needed if t not in have]
        if missing:
            sys.exit("This database is missing tables: " + ", ".join(missing) + ".\n"
                     "Run the app once with GYMTRACKER_DB pointing at it first, so it creates them.")

        existing = conn.execute('SELECT COUNT(*) FROM "WorkoutSession"').fetchone()[0]
        if existing and not args.wipe:
            sys.exit(f"This test database already has {existing} workouts.\n"
                     "Add --wipe to replace them.")

        ids = {name: i for i, name in conn.execute('SELECT "Id","Name" FROM "Exercise"')}
        available = [n for n in PLAN if n in ids]
        if not available:
            sys.exit("None of the exercises are in this database. Was it created by the app?")
        absent = [n for n in PLAN if n not in ids]
        if absent:
            print("Skipping exercises not found in the database: " + ", ".join(absent))

        rng = random.Random(args.seed)
        sessions = generate(rng, today, args.weeks, set(available))
        ensure_recent_prs(sessions, today)

        s_cols = table_columns(conn, "WorkoutSession")
        l_cols = table_columns(conn, "ExerciseLog")
        e_cols = table_columns(conn, "SetEntry")
        as_ticks = "int" in s_cols.get("Date", "bigint")    # sqlite-net default: DateTime as ticks

        def stored(dt):
            return dotnet_ticks(dt) if as_ticks else dt.strftime("%Y-%m-%dT%H:%M:%S.0000000")

        with conn:    # one transaction: all of it lands or none of it does
            if args.wipe:
                conn.execute('DELETE FROM "SetEntry"')
                conn.execute('DELETE FROM "ExerciseLog"')
                conn.execute('DELETE FROM "WorkoutSession"')

            n_logs = n_sets = 0
            for s in sessions:
                sid = insert(conn, "WorkoutSession", s_cols, {
                    "ProgramId": 0, "TrainingDayId": 0,
                    "Date": stored(s["date"]), "DurationSeconds": s["duration"],
                })
                for name, sets in s["logs"]:
                    lid = insert(conn, "ExerciseLog", l_cols,
                                 {"WorkoutSessionId": sid, "ExerciseId": ids[name]})
                    n_logs += 1
                    for w, r in sets:
                        insert(conn, "SetEntry", e_cols,
                               {"ExerciseLogId": lid, "Weight": w, "Reps": r})
                        n_sets += 1

        goal = GOAL_FOR_SUMMARY
        if "AppSetting" in have:    # use the goal you set in the app, if you changed it
            row = conn.execute('SELECT "Value" FROM "AppSetting" WHERE "Key" = ?', ("WeeklyGoal",)).fetchone()
            if row and str(row[0]).isdigit() and int(row[0]) > 0:
                goal = int(row[0])

        streak, this_week = weekly_streak(sessions, today, goal)
        prs = recent_prs(sessions, datetime.combine(today, datetime.min.time()))
        pr_names = sorted({p[0] for p in prs})

        print(f"Added {len(sessions)} workouts, {n_logs} exercise logs, {n_sets} sets")
        print(f"From {sessions[0]['date']:%Y-%m-%d} to {sessions[-1]['date']:%Y-%m-%d}")
        print(f"Home should show: streak {streak}, {this_week} days this week (goal {goal}), "
              f"{len(pr_names)} exercises with a record this week")
        print(f"Saved to {path}")
    finally:
        conn.close()


if __name__ == "__main__":
    main()
