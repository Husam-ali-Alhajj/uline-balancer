"""Chooses which recommender the backend uses.

Default: RuleBasedRecommender. With the environment variable ULINE_RECOMMENDER=model, the trained main-issue
model (tree_model.py, artifacts/main_issue_tree.json) is loaded once. If loading fails for any reason, the
rule-based recommender is used (requirement ML-N3: a model failure never blocks the main result).
The model is opt-in so that the API output, and the contract example built from it, only change when the
integration engineer turns it on.
"""

from __future__ import annotations

import logging
import os

from .interface import Recommender
from .rule_based import RuleBasedRecommender
from .tree_model import DEFAULT_ARTIFACT, DecisionTree, TreeRecommender

ENV_VAR = "ULINE_RECOMMENDER"
_log = logging.getLogger(__name__)
_recommender: Recommender | None = None


def load_recommender(choice: str | None = None, artifact=DEFAULT_ARTIFACT) -> Recommender:
    choice = (choice if choice is not None else os.environ.get(ENV_VAR, "rules")).strip().lower()
    if choice != "model":
        return RuleBasedRecommender()
    try:
        return TreeRecommender(DecisionTree.load(artifact))
    except Exception as exc:  # ML-N3: any problem with the model falls back to the rules
        _log.warning(
            "recommendation model could not be loaded (%s: %s); using the rule-based recommender",
            type(exc).__name__,
            exc,
        )
        return RuleBasedRecommender()


def get_recommender() -> Recommender:
    global _recommender
    if _recommender is None:
        _recommender = load_recommender()
    return _recommender
