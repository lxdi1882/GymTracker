# Gym Tracker muscle heatmap proposal

**Status:** Proposal for later implementation.

## Where the maps go

Put a tappable front/back body map in History for the selected day and a compact weekly map on Home. Shade each region by its estimated share of the completed working volume in that period. Keep the numerical Muscle Split report based on completed working-set counts.

## How to assign volume

Use the existing working-volume calculation of logged kilograms × reps as the starting point. Exclude warm-ups. Multiply each working set's volume by the exercise's muscle allocation, then sum by region across the selected period. Each exercise's shares should total 100%.

A flat barbell bench set of 60 kg × 8 contributes 480 kg·reps. With the proposed allocation, the map assigns 240 to chest, 120 to triceps, and 120 to front delts.

### Proposed starting allocations

| Exercise | Muscle shares |
| --- | --- |
| Flat barbell bench press | 50% chest, 25% triceps, 25% front delts |
| Incline bench press | 50% upper chest, 30% front delts, 20% triceps |
| Back squat | 45% quads, 35% glutes, 20% adductors |
| Romanian deadlift | 40% hamstrings, 40% glutes, 20% lower back |

These coefficients are app defaults for visualization. Muscle-activity studies inform which regions to include and how exercise variations shift emphasis. Surface EMG measures muscle excitation. Assigning an exact share of muscle force would require a different measurement or model. The bench defaults also draw on fractional counting of supporting work as a starting heuristic. [Bench inclination](https://pmc.ncbi.nlm.nih.gov/articles/PMC7579505/) · [Interpreting surface EMG](https://pmc.ncbi.nlm.nih.gov/articles/PMC5758546/) · [Fractional volume](https://link.springer.com/article/10.1007/s40279-025-02344-w)

The squat and Romanian deadlift studies support including the regions shown in the table. The table's numerical shares are proposed coefficients. [Squat and hip thrust](https://pmc.ncbi.nlm.nih.gov/articles/PMC10593473/) · [Romanian deadlift](https://pmc.ncbi.nlm.nih.gov/articles/PMC8835508/)

## Bodyweight and remaining decisions

Keep reps-only logging for unweighted bodyweight exercises. Where saved bodyweight is available, estimate an exercise's effective load for the map. A standard push-up can start at roughly 70% of saved bodyweight × reps. The supported load varies with position. [Push-up loading](https://pubmed.ncbi.nlm.nih.gov/20179649/)

Before implementation, settle how to handle older bodyweight sets with no saved weight, how paired dumbbell loads should contribute, and how to scale colors across daily and weekly views. Extend the exercise-to-muscle allocations beyond the four starter examples as part of the heatmap work.
