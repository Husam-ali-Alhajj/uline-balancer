# Recommendation model: definition (AI engineer, deliverable "Model definition")

Status: **proposal for D9 and D10** (`docs/DECISIONS.md`, "Open"), built and evaluated; the labels are
provisional until the IE students deliver their recommendation rules.

## What the model decides

One question per finished solution: **what is the main issue of this line balance?** One of four classes:

| class | meaning | advice given (`app/ml/main_issue.py`) |
|---|---|---|
| `NONE` | the minimum number of stations (N = N_min) and no bottleneck or high-idle problem | none needed; the idle time is stated |
| `BOTTLENECK` | one station is (almost) full while a typical station is much lighter | move a task away from that station or split its longest task |
| `HIGH_IDLE` | too much paid station time is idle, with at least one station idle above 20% of C | absorb the idle station's work, or check whether a slightly longer cycle time saves a station |
| `EXTRA_STATION` | more stations than N_min, but no single station to blame: the idle time is spread over the stations | a slightly longer cycle time or a longer GA run may save a station; precedence or task sizes may make N_min unreachable |

The model **only reads** the finished result. It never changes the solution and never feeds back into the GA
(project guide section 3). The rule-based recommender (`app/ml/rule_based.py`) is unchanged and remains the
default and the fallback.

## Inputs and output

- **Input:** 13 features computed from the `RecommendationInput` the app already passes to the recommender
  (`app/ml/features.py`): task count, stations, N - N_min, efficiency, largest / smallest / median station
  utilisation, spread of utilisation, busiest minus median, share of high-idle stations, normalised smoothness
  index SI / (C x sqrt(N)), largest and mean task time / C. Everything is divided by C, so the unit of time
  and the size of the line do not matter.
- **Output:** one recommendation with code `MAIN_ISSUE_<class>`, placed first, followed by the unchanged
  rule-based recommendations. `triggered_by` names the model version and the feature values behind the
  decision (requirement ML-N4). `model_version` is `main-issue-tree-v2`. No contract change: the codes are
  free strings in `run_result.schema.json`.

## The rule-based version (labels)

`app/ml/main_issue.py`, `label()`. The first rule that matches wins:

1. `BOTTLENECK`: largest utilisation >= 0.95 and (largest - median utilisation) >= 0.15
2. `HIGH_IDLE`: balance delay >= 0.10 and at least one station idle above 20% of C (MASTER.md section 5)
3. `EXTRA_STATION`: N - N_min >= 1
4. otherwise `NONE` (so `NONE` always means N = N_min)

The 20% threshold is the project's. **All other thresholds (0.95, 0.15, 0.10) are the AI engineer's guesses**,
chosen so that every class occurs in the data; they are not validated by the IE team.

**Changes in v2 (December 2026).**
- `EXTRA_STATION` added. In v1, a result with one station more than N_min whose idle time was spread evenly fell
  through to `NONE` ("evenly loaded, little idle time"), while the rule-based recommender showed
  `ABOVE_MIN_STATIONS` for the same result. This happened to about 12% of GA results (236 of 2,000 in the
  training data, 72 of 600 in the test data). `NONE` now requires N = N_min, and its text states only facts that
  always hold for it (minimum stations, no bottleneck, the idle time in %).
- `UNEVEN_WORKLOAD` removed. The GA's fitness already minimises the smoothness index, so on real GA results the
  class almost never occurred (2 of 2,000 training and 2 of 600 test GA results); it fired mainly on the baseline
  and random solutions, which the app never shows. Its advice ("swap tasks between the busiest and lightest
  stations") is what the GA has already done. Spread-out loads with an extra station are now `EXTRA_STATION`;
  without one, they are `NONE`. If the IE rules define an unevenness problem the GA does leave behind, it can
  come back as a class. **Open for the IE students:** confirm or replace these rules. Changing them means editing
`main_issue.py`, regenerating the data and retraining (README); a test fails until the model is retrained.

## Training data (D10)

- **Instances:** `ml_training/generator.py`: 5 to 50 tasks; five precedence shapes (chain, wide, layered,
  assembly, random); three task-time profiles (uniform, skewed, bimodal); working time 480 min with a break of
  0, 30, 40 or 60 min; the daily production gives a cycle time between the longest task and the total work.
  Every instance passes the app's own input validation (tested).
- **Solutions per instance:** the real GA (quick settings), the D8 baseline, and one random task order
  decoded. This gives good, average and poor balances; every solution passes `check_solution`.
- **Size:** 2,000 training instances (6,000 solutions); a separate seed set of 600 instances (1,800 solutions)
  for the test. Measured on a 4-core cloud machine (Python 3.13): about 50 s for the training set and 16 s for
  the test set; a slower machine takes longer.

## Model

A scikit-learn decision tree (balanced class weights, `random_state` 0). The depth is chosen on a validation
split that keeps all solutions of an instance together; the tree is then exported to JSON
(`app/ml/artifacts/main_issue_tree.json`, about 2 KB (1,958 bytes)) and evaluated in pure Python by
`app/ml/tree_model.py`. So the app needs **no ML library at run time** and `requirements.txt` is unchanged. A
decision tree was chosen because it can be printed and explained rule by rule to the professors.

## How it is switched on

Opt-in: set `ULINE_RECOMMENDER=model` in the backend environment (integration engineer's decision). Without
it, or if the model file is missing or broken, the rule-based recommender is used and the result is never
blocked (requirement ML-N3, tested).

## Honest assessment

The model is trained **and** tested on labels produced by the rules in `main_issue.py`, from the same features
it reads. So it can at best **reproduce** the rules, and the evaluation (`results/evaluation.md`) measures
exactly that agreement: an accuracy of 99.8% means the tree copies the rules well, not that it is "smart" or
that its advice is right for a real line. The model adds no knowledge of its own today, and its advice is only
as good as the thresholds, which are still guesses. Its value is a tested, explainable pipeline that can learn
from better labels (the IE rules, or cases labelled by an engineer) by re-running the four data, training and
evaluation commands in `README.md` (the fifth command there, `experiments`, is the separate GA parameter study).
