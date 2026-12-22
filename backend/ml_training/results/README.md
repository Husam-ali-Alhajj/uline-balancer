# AI results for the report

Generated files (do not edit by hand; regenerate with the commands in `../README.md`):

- `evaluation.md`, `evaluation.json`: the main-issue model against the rule-based labels on 1,800 unseen solutions.
- `experiments.md`, `experiments.csv`, `experiment_*.svg`: the GA parameter study (720 runs).

## How to read them (written by hand, 14 December 2026; updated 20 December 2026 for model v2)

**What the model figures mean (say this in the report too).** The model is trained and tested on labels made by
the rules in `app/ml/main_issue.py`, from the same features it reads. The accuracy therefore measures how well
the tree **copies the rules**, not whether it is "smart" or whether its advice is right for a real line. It adds
no knowledge of its own. The thresholds behind the rules are still the AI engineer's guesses (except the 20%
high-idle limit from MASTER.md) until the IE students send their recommendation rules. The rule-based
recommender stays the default.

**Model (v2).** The tree agrees with the rule labels on 1,796 of the 1,800 test solutions (accuracy 0.9978,
macro F1 0.9977, against 0.4478 for always answering the most common class). The 4 misses all sit at a rule
threshold: three at the 10% balance-delay threshold (efficiency 0.899, 0.899 and 0.8988 against the rule's 0.90;
model `NONE`, rules `HIGH_IDLE`), and test:428 (random, efficiency 0.7989) at the 0.15 bottleneck spread
threshold (busiest minus median 0.15; model `BOTTLENECK`, rules `HIGH_IDLE`). v2 adds the `EXTRA_STATION` class
and drops `UNEVEN_WORKLOAD` (`../MODEL_DEFINITION.md`, "Changes in v2"); v1 agreed on 1,799 of 1,800, so v2 is
not better at copying the rules, it copies better rules.

**Parameters** (15 instances of 40 and 50 tasks, 3 seeds each, so 45 runs per setting). One run more or less at
the best station count moves "best share" by 2.2 points and "mean extra stations" by 0.022, and with 45 runs a
difference of one or two runs is within noise. Only the population-size result is clearly larger than that.

- *Population size:* 10 and 25 miss the best station count in 9 and 6 of 45 runs; from 50 (the default) upwards
  the misses are 0 to 2 runs, which these runs cannot tell apart. Runtime grows about linearly with the
  population (0.05 s at 10, about 3 s at 200 on this machine), so 50 looks like a reasonable default.
- *Mutation rate:* the misses range from 1 run (0.1, the default) to 3 runs (0 and 0.4) out of 45. That is too
  small a difference to rank the rates; the data only shows that no rate in this range is clearly better than the
  default. Higher rates do cost time, because the population keeps changing and the stagnation stop comes later.
- *Generations* (with no stagnation stop): 10 to 100 generations miss the best station count in 1 run of 45, and
  200 and 400 generations in none. A difference of one run is noise, so this does not show that more
  generations are better. The lower mean fitness gap at 200 and 400 (0.003 against 0.026) comes almost entirely
  from that same run, since one extra station adds about 1 to its fitness. Showing a real effect would need
  more instances or seeds.

The reference is the best run of this study, not a proven optimum; proven optima and the CP-SAT comparison are
in Track A's `docs/results/` (quality, benchmark).
