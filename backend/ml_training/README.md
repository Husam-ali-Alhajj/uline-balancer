# ML training (AI engineer)

Everything about training and evaluating the recommendation model lives here, NOT in `app/`.
The backend only loads the finished model (`app/ml/registry.py`), and only when `ULINE_RECOMMENDER=model`.

Read first: `MODEL_DEFINITION.md` (what the model decides and why), `MASTER.md` section 7 (ML module) and
`app/ml/interface.py`.

## Contents

| file | what it does | needs |
|---|---|---|
| `MODEL_DEFINITION.md` | one-page definition: classes, inputs, labels, data plan, honest assessment | |
| `DEFENSE_NOTES_ML.md` | oral-defence notes for the ML part: how it works and likely questions | |
| `generator.py` | random realistic instances (5 shapes, 3 time profiles, 5 to 50 tasks) | standard library |
| `generate_data.py` | GA, baseline and random solutions per instance, features and rule labels to CSV | standard library |
| `train.py` | trains the decision tree and exports it to `app/ml/artifacts/main_issue_tree.json` | `requirements-ml.txt` |
| `evaluate.py` | compares the model with the rule-based labels on unseen instances | standard library |
| `experiments.py` | GA parameter study (population, mutation rate, generations) with SVG charts | standard library |
| `svg_chart.py` | the small SVG line chart used by `experiments.py` | standard library |
| `results/` | generated report material: `evaluation.md`, `experiments.md`, the SVG charts, CSV and JSON | |
| `data/` | generated CSV files; regenerate them, do not commit them | |

Code that lives in `app/ml/` because the app runs it: `features.py` (features), `main_issue.py` (rule labels and
advice), `tree_model.py` (pure-Python tree and `TreeRecommender`), `registry.py` (choice and fallback).

## Reproduce everything (from `backend/`)

```bash
pip install -r requirements-ml.txt
python -m ml_training.generate_data --seed-set train --count 2000 --out ml_training/data/train.csv
python -m ml_training.generate_data --seed-set test --count 600 --out ml_training/data/test.csv
python -m ml_training.train --data ml_training/data/train.csv
python -m ml_training.evaluate --data ml_training/data/test.csv
python -m ml_training.experiments
```

Everything is seeded, so the data, the model and the quality figures are the same on every run; only the
runtimes change with the machine.

## When the IE recommendation rules arrive

1. Put the rules into `app/ml/main_issue.py` (`label()`, the thresholds, and `advice()` texts).
2. Run the five commands above. `tests/test_ml_model.py` fails until the model is retrained, because the model
   file records the thresholds it was trained with.
3. Update `MODEL_DEFINITION.md` and the label section in it.

## Tests (`backend/tests/`)

- `test_ml_generator.py`: generated instances pass the app's validation, every shape and profile, repeatable.
- `test_ml_model.py`: rule labels, advice, model file, model vs rules agreement, default and fallback.
- `test_ga_random_instances.py`: algorithm test suite: GA and baseline solutions on many random instances pass
  `check_solution`, use at least N_min stations, GA never worse than the baseline, same seed same result.
  400 more instances are marked `slow`.

## Related work by Track A (not duplicated here)

- Baseline method: `app/ga/baseline.py` (D8; ownership exception in `docs/DECISIONS.md`).
- Benchmark table (GA vs baseline vs CP-SAT on the IE workbook): `scripts/benchmark.py`,
  `docs/results/benchmark.md`. The published best values of the instances are still "source pending".
