"""The trained main-issue model, evaluated in pure Python.

The model is a small decision tree trained with scikit-learn in backend/ml_training/train.py and exported as
JSON (artifacts/main_issue_tree.json). Evaluating a tree needs only comparisons, so the app needs no ML
library at run time and requirements.txt is unchanged. Standard library only.

TreeRecommender adds one MAIN_ISSUE_* recommendation, decided by the model, in front of the rule-based
recommendations, which it keeps unchanged.
"""

from __future__ import annotations

import json
from pathlib import Path

from .features import FEATURE_NAMES, as_vector, extract
from .interface import Recommendation, RecommendationInput
from .main_issue import ISSUES, advice
from .rule_based import RuleBasedRecommender

DEFAULT_ARTIFACT = Path(__file__).resolve().parent / "artifacts" / "main_issue_tree.json"


class DecisionTree:
    """A binary tree: at node i, go left when x[feature[i]] <= threshold[i]; a leaf has feature -1."""

    def __init__(self, data: dict) -> None:
        if tuple(data["feature_names"]) != FEATURE_NAMES:
            raise ValueError("model features do not match app/ml/features.py")
        if not set(data["classes"]) <= set(ISSUES):
            raise ValueError("model classes do not match app/ml/main_issue.py")
        self.version: str = data["version"]
        self.classes: list[str] = list(data["classes"])
        self.feature: list[int] = data["feature"]
        self.threshold: list[float] = data["threshold"]
        self.left: list[int] = data["left"]
        self.right: list[int] = data["right"]
        self.leaf_class: list[int] = data["leaf_class"]
        size = len(self.feature)
        if not size or any(
            len(column) != size for column in (self.threshold, self.left, self.right, self.leaf_class)
        ):
            raise ValueError("malformed tree")

    @classmethod
    def load(cls, path: Path = DEFAULT_ARTIFACT) -> DecisionTree:
        return cls(json.loads(Path(path).read_text(encoding="utf-8")))

    def predict(self, x: list[float]) -> str:
        node = 0
        for _ in range(len(self.feature)):  # a valid tree reaches a leaf in fewer steps than it has nodes
            if self.feature[node] < 0:
                return self.classes[self.leaf_class[node]]
            node = self.left[node] if x[self.feature[node]] <= self.threshold[node] else self.right[node]
        raise ValueError("malformed tree: no leaf reached")


class TreeRecommender:
    def __init__(self, tree: DecisionTree) -> None:
        self.tree = tree
        self.model_version = tree.version
        self._rules = RuleBasedRecommender()

    def recommend(self, data: RecommendationInput) -> list[Recommendation]:
        features = extract(data)
        issue = self.tree.predict(as_vector(features))
        return [advice(issue, data, features, f"model {self.model_version}"), *self._rules.recommend(data)]
