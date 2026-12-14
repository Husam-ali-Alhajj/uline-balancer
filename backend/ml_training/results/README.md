# AI results for the report

Generated files (do not edit by hand; regenerate with the commands in `../README.md`):

- `evaluation.md`, `evaluation.json`: the main-issue model against the rule-based labels on 1,800 unseen solutions.
- `experiments.md`, `experiments.csv`, `experiment_*.svg`: the GA parameter study (720 runs).

## How to read them (written by hand, 14 December 2026)

**Model.** The tree agrees with the rule labels on 1,799 of the 1,800 test solutions (accuracy 0.9994, macro F1
0.9987, against 0.4478 for always answering the most common class). The one miss sits exactly on the
bottleneck threshold. This is the expected result: the labels come from rules on the same features, so the
model reproduces the rules and adds nothing of its own. The rule-based recommender stays the default.

**Parameters** (15 instances of 40 and 50 tasks, 3 seeds each, so 45 runs per setting; one run more or less
at the best station count moves "mean extra stations" by 0.022, so smaller differences are noise):

- *Population size:* 10 and 25 miss the best station count in 20% and 13% of runs; from 50 (the default) the
  misses are 0 to 2 runs out of 45. Runtime grows about linearly with the population (0.05 s at 10, about 3 s
  at 200 on this machine), so 50 is a reasonable default.
- *Mutation rate:* best at 0.1 (the default); both no mutation and 0.4 are slightly worse, and higher rates
  cost time because the population keeps changing and the stagnation stop comes later.
- *Generations* (with no stagnation stop): up to 100 generations the result is the same as the default; 200
  and 400 generations reach the best station count in every run and also give smoother workloads (fitness gap
  0.003 instead of 0.026), at 2 to 4 times the runtime.

The reference is the best run of this study, not a proven optimum; proven optima and the CP-SAT comparison are
in Track A's `docs/results/` (quality, benchmark).
