"""Train the main-issue model (deliverable "Trained model"). Run from backend/, with requirements-ml.txt:

    python -m ml_training.train --data ml_training/data/train.csv

A scikit-learn DecisionTreeClassifier with a fixed random_state. The rows of one instance (its ga, baseline
and random solutions) stay together: 80% of the instances train the tree, 20% validate it. The depth is chosen
on the validation part by macro F1 (every class counts the same, so the rare BOTTLENECK class is not ignored),
with balanced class weights. The tree is then refitted on all rows and exported as JSON to
app/ml/artifacts/main_issue_tree.json, which the app evaluates in pure Python (app/ml/tree_model.py).
The artifact records the label thresholds it was trained with; a test fails if the rules change without retraining.
"""

from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path

import numpy as np
import sklearn
from sklearn.metrics import accuracy_score, f1_score
from sklearn.model_selection import GroupShuffleSplit
from sklearn.tree import DecisionTreeClassifier

from app.ml import main_issue
from app.ml.features import FEATURE_NAMES
from app.ml.main_issue import ISSUES
from app.ml.tree_model import DEFAULT_ARTIFACT

MODEL_VERSION = "main-issue-tree-v2"
RANDOM_STATE = 0
DEPTHS = (2, 3, 4, 5, 6, 8, 10)


def rule_thresholds() -> dict[str, float]:
    return {
        name: getattr(main_issue, name)
        for name in ("BOTTLENECK_UTIL", "BOTTLENECK_SPREAD", "HIGH_IDLE_DELAY", "HIGH_IDLE_SHARE", "EXTRA_STATION_GAP")
    }


def load(path: Path) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    with path.open(newline="") as f:
        rows = list(csv.DictReader(f))
    x = np.array([[float(row[name]) for name in FEATURE_NAMES] for row in rows])
    y = np.array([ISSUES.index(row["label"]) for row in rows])
    groups = np.array([row["instance"] for row in rows])
    return x, y, groups


def make_tree(depth: int) -> DecisionTreeClassifier:
    return DecisionTreeClassifier(max_depth=depth, class_weight="balanced", random_state=RANDOM_STATE)


def export(tree: DecisionTreeClassifier, meta: dict) -> dict:
    t = tree.tree_
    classes = [ISSUES[int(c)] for c in tree.classes_]
    return {
        "version": MODEL_VERSION,
        "feature_names": list(FEATURE_NAMES),
        "classes": classes,
        "feature": [int(v) for v in t.feature],
        "threshold": [float(v) for v in t.threshold],
        "left": [int(v) for v in t.children_left],
        "right": [int(v) for v in t.children_right],
        "leaf_class": [int(np.argmax(v)) for v in t.value[:, 0, :]],
        "meta": meta,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--data", type=Path, required=True)
    parser.add_argument("--out", type=Path, default=DEFAULT_ARTIFACT)
    args = parser.parse_args()

    x, y, groups = load(args.data)
    split = GroupShuffleSplit(n_splits=1, test_size=0.2, random_state=RANDOM_STATE)
    train_idx, val_idx = next(split.split(x, y, groups))

    print("depth  val_accuracy  val_macro_f1  leaves")
    scores = {}
    for depth in DEPTHS:
        tree = make_tree(depth).fit(x[train_idx], y[train_idx])
        pred = tree.predict(x[val_idx])
        acc = accuracy_score(y[val_idx], pred)
        f1 = f1_score(y[val_idx], pred, average="macro")
        scores[depth] = (f1, acc)
        print(f"{depth:5d}  {acc:12.4f}  {f1:12.4f}  {tree.get_n_leaves():6d}")
    # best macro F1; on a tie (within 0.002) the shallower tree, which is easier to explain
    top = max(f1 for f1, _ in scores.values())
    depth = min(d for d, (f1, _) in scores.items() if f1 >= top - 0.002)
    print(f"chosen depth: {depth}")

    final = make_tree(depth).fit(x, y)
    meta = {
        "trained_on": str(args.data.name),
        "rows": int(len(y)),
        "instances": int(len(set(groups))),
        "max_depth": depth,
        "leaves": int(final.get_n_leaves()),
        "validation_macro_f1": round(scores[depth][0], 4),
        "validation_accuracy": round(scores[depth][1], 4),
        "class_counts": {ISSUES[c]: int((y == c).sum()) for c in sorted(set(y.tolist()))},
        "rule_thresholds": rule_thresholds(),
        "random_state": RANDOM_STATE,
        "sklearn_version": sklearn.__version__,
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(export(final, meta), indent=1) + "\n", encoding="utf-8")
    print(f"model written to {args.out}")


if __name__ == "__main__":
    main()
