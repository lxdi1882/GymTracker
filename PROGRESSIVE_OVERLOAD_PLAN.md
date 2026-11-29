# Gym Ranked · Progressive overload tracker

## Goal

Help me get stronger by showing what I lifted last time, what I beat today, and which lifts are improving over time. I freestyle my workouts, so comparisons follow the same exercise across sessions. Logging should feel good on ordinary training days too. I should be able to lift, log, and finish without learning the scoring rules.

## Already built

- SQLite workout logging, drafts, warm-up tags, and saved workout history.
- Last-session reference and feedback on working sets. At the same weight, compare reps with the best set at that weight last time. At different weights, show the estimated strength difference alongside both sets. If there’s no comparable set, show **Baseline logged**.
- A welcoming Home with **Start workout** or **Resume workout**, weekly strength gains, and recent PRs.
- Calendar History. Load month markers first, fetch a short recap for the selected day, and fetch individual sets only when I open that workout.

## Strength score, PRs, and Career PP

The **strength score** for a working set is its estimated one-rep max (e1RM). Use the Epley formula for sets of 2–10 reps and the actual lifted weight for a single rep:

```text
e1RM = weight × (1 + reps / 30)
```

**60 kg × 7** scores **74.0**, and **65 kg × 5** scores **75.8**. Warm-ups stay in History and are excluded from strength scoring, PP, and PRs. Higher-rep or unweighted sets can still get rep feedback when there’s a comparable set. Older sets without a warm-up tag count as working sets.

Keep these outcomes distinct:

- **Beat last session** gives me an immediate comparison for this lift.
- **New all-time PR** means I beat the lift’s best-ever result. Distinguish a heaviest-set PR from an estimated-strength PR.
- **Career PP** is the rank number. The osu!-inspired approach lets a lift contribute its three best daily results, weighted at **100%, 75%, and 50%**. Only the best eligible set per lift per training day can take a spot. PP moves when the weighted board improves, including when a lower spot is replaced.

Example: My squat board is **75.8 · 73.0 · 70.0**. Today’s **72.0** replaces the third spot and earns **+1.0 Career PP** because that spot has half weight. It’s a ranked improvement and the all-time PR stays at **75.8**. The main UI shows the gain and the lift that earned it. The calculation can live behind **How did I earn this?**

Career PP adds the weighted boards from every logged lift. A lift’s first eligible set starts its board and counts toward Career PP as a baseline. Saving another workout on the same day can improve that day’s score and never adds another slot. Career PP updates when a workout is saved. The lift recap previews the gain for the current draft.

[Study comparing one-rep max estimates](https://vbn.aau.dk/ws/portalfiles/portal/799845937/Open_Access_Article.pdf) · [osu! weighting system](https://osu.ppy.sh/wiki/en/Performance_points/Weighting_system)

## Feedback during and after training

| Moment | What I should see |
| --- | --- |
| Log a set | An immediate snap animation and one useful line, such as **Two more reps than last time**. Show the strength score when there is one. |
| Finish an exercise | A quick recap every time, such as **Squat complete · 3 working sets · best set 65 kg × 5**. Show **+PP** if it improves the ranked board. Give an all-time PR a bigger animation. |
| Finish a workout | A **Session cleared** results screen with duration, lifts, working sets, and any wins. Show Career PP gained when earned and progress toward the next **Training Level**. Every distinct logged training day fills one step. Five steps raise Training Level, including days with zero PP. |

Tap **Finish lift** for a recap and preview of earned PP. The sets stay in the draft, so I can switch lifts or keep training. **Finish workout** saves the workout and opens the results.

| Grade | What earned it |
| --- | --- |
| **C** | Logged a baseline or warm-up session, or finished more than 2% below the previous strength marks |
| **B** | Roughly matched previous strength marks, within 2% |
| **A** | Improved at least 2% on previous strength marks |
| **S** | Set a new strength or weight PR |
| **SS** | Beat an established strength PR by at least 2.5% |
| **SS+** | Beat an established strength PR by at least 5% |

A strength record is established after at least three earlier ranked days for that lift. Grades C–A compare the median change across eligible lifts logged in the workout, so changing exercise order or skipping an exercise carries no penalty. PP still follows the same board rules, and Training Level still tracks distinct days. Saved historical grades keep their original grade. Tap **Use last set** to fill weight and reps for the lift you choose.


## Home redesign

- Keep Home welcoming. Put **Start or Resume Workout** within easy reach. If there is a draft, show the active lift and logged set count.
- Give the **weekly strength story** the most space. Show one takeaway I can act on. Feature a recent PR when there is one, or recap the last session on a quieter week.
### Colorful bento direction

| Tile | Layout and emphasis | Theme roles |
| --- | --- | --- |
| Welcome and Start / Resume | Full-width, raised card with the clearest button on the page | Primary container and on-primary-container text, with a primary button |
| This Week | Full-width strength takeaway with one comparison worth opening | Secondary container and on-secondary-container text |
| Recent PR | Smaller celebration tile. Show the lift, exact set, and earned PP when available | Tertiary container and on-tertiary-container text |
| Training days or last session | Smaller companion tile with recessed day markers or a compact recap | Surface container and on-surface text |

Give the large tiles room to breathe and try the two smaller tiles side by side where they fit. Stack them on narrow screens or with large text. Keep the raised and recessed neumorphic depth. Bring the page to life with tinted surfaces and a more vivid accent for the main action or PR.

Start the drafts with **lavender for the welcome**, **mint for weekly progress**, and **amber for PRs**. These are example colors for a palette. The tiles use paired **Material 3 color roles** from the shared theme, so swapping themes updates all the tiles without editing the screens. Use labels and icons alongside color so the meaning stays clear.

Keep Home light on charts. A relevant lift or PR can link to its progression detail.

## Build order

1. Draft Home, exercise completion, and the results screen so I can choose how they feel before coding.
2. Settle the PP board, Training Level, and grade rules. Test improvements below the all-time PR, ties, limited history, warm-ups, and multiple sets or sessions on the same day.
3. Wire the chosen screens to SQLite. Keep History’s month → day → workout loading flow and keep scoring automatic.

## Later

Add per-lift graphs with tap-through to the exact set. The session-best graph shows how performance fluctuates, and a PR view shows how the record rises. Consider an overall strength trend across pinned lifts once per-lift scoring feels right. Routine tags and rest-day tracking can come later.

## Sample data

Run `node scripts/generate-demo.mjs` from the repository root to generate about four months of fictional workout history. Pass `--today YYYY-MM-DD` and `--seed NUMBER` to reproduce a particular fixture. The generator writes JSON to stdout. The workouts include mixed lift choices, missed days, lighter weeks, warm-ups, plateaus, and occasional PRs. Demo session IDs use a separate prefix.
