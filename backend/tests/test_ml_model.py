"""Main-issue rules, the trained tree model and the recommender choice with its fallback (app/ml/)."""

import json
import logging

import pytest

from app.ga.metrics import compute_metrics
from app.ml import main_issue
from app.ml.features import FEATURE_NAMES, as_vector, extract
from app.ml.interface import RecommendationInput
from app.ml.main_issue import ISSUES, advice, label
from app.ml.registry import load_recommender
from app.ml.rule_based import RuleBasedRecommender
from app.ml.tree_model import DEFAULT_ARTIFACT, DecisionTree, TreeRecommender
from ml_training.generate_data import rows_for


def _input(cycle, loads, min_stations, times):
    m = compute_metrics(cycle, loads)
    return RecommendationInput(cycle, min_stations, len(loads), m.efficiency, loads, times, m.high_idle_stations)


SIX_TASK = _input(8.0, [8.0, 8.0, 7.0], 3, {"A": 4.0, "B": 3.0, "C": 5.0, "D": 2.0, "E": 5.0, "F": 4.0})
BOTTLENECK = _input(10.0, [10.0, 7.5, 7.5, 7.0], 3, {"A": 6.0, "B": 4.0, "C": 7.5, "D": 7.5, "E": 7.0})
HIGH_IDLE = _input(10.0, [10.0, 10.0, 3.0], 3, {"A": 5.0, "B": 5.0, "C": 5.0, "D": 5.0, "E": 3.0})
# One station above N_min = 4, idle time spread evenly (every station idle exactly 20% of C, so none is "high idle")
EXTRA_STATION = _input(10.0, [8.0, 8.0, 8.0, 8.0, 8.0], 4, {f"T{i}": 2.0 for i in range(20)})


@pytest.mark.parametrize(
    "data, expected",
    [(SIX_TASK, "NONE"), (BOTTLENECK, "BOTTLENECK"), (HIGH_IDLE, "HIGH_IDLE"), (EXTRA_STATION, "EXTRA_STATION")],
)
def test_rule_labels(data, expected):
    assert label(extract(data)) == expected


def test_features_match_their_names():
    features = extract(SIX_TASK)
    assert tuple(features) == FEATURE_NAMES
    assert features["efficiency"] == pytest.approx(23 / 24, abs=1e-4)
    assert features["max_util"] == 1.0 and features["station_gap"] == 0.0


@pytest.mark.parametrize("issue", ISSUES)
def test_every_issue_has_advice_that_names_its_trigger(issue):
    rec = advice(issue, HIGH_IDLE, extract(HIGH_IDLE), "rules")
    assert rec.code == f"MAIN_ISSUE_{issue}"
    assert rec.severity in ("info", "warning")
    assert rec.triggered_by.startswith("rules: ") and "=" in rec.triggered_by
    assert rec.station is None or 1 <= rec.station <= HIGH_IDLE.num_stations


def test_extra_station_is_not_reported_as_no_issue():
    # Before the EXTRA_STATION rule this case was labelled NONE ("evenly loaded, little idle time") while the
    # rule-based recommender showed ABOVE_MIN_STATIONS for the same result.
    features = extract(EXTRA_STATION)
    assert features["high_idle_share"] == 0 and features["util_std"] == 0
    rec = advice(label(features), EXTRA_STATION, features, "rules")
    assert rec.code == "MAIN_ISSUE_EXTRA_STATION"
    assert "1 more operator than the theoretical minimum of 4" in rec.message
    assert "ABOVE_MIN_STATIONS" in {r.code for r in RuleBasedRecommender().recommend(EXTRA_STATION)}


def test_no_issue_only_when_the_minimum_station_count_is_reached():
    rows = [row for i in range(40) for row in rows_for(("test-none", i))]
    assert any(row["label"] == "NONE" for row in rows)
    assert all(row["station_gap"] == 0 for row in rows if row["label"] == "NONE")


def _message(issue, data):
    return advice(issue, data, extract(data), "rules").message


def test_advice_uses_operator_wording_like_the_rule_based_recommender():
    assert _message("BOTTLENECK", BOTTLENECK).startswith("Main issue: Operator W1 is a bottleneck.")
    assert "Operator W3 has the most idle time" in _message("HIGH_IDLE", HIGH_IDLE)
    assert "minimum of 3 operators and no operator is a bottleneck" in _message("NONE", SIX_TASK)
    two_more = _input(10.0, [8.0] * 6, 4, {f"T{i}": 2.0 for i in range(24)})
    assert "2 more operators than the theoretical minimum of 4" in _message("EXTRA_STATION", two_more)
    assert all("station" not in _message(issue, HIGH_IDLE).lower() for issue in ISSUES)


def test_station_of_bottleneck_and_high_idle_advice():
    assert advice("BOTTLENECK", BOTTLENECK, extract(BOTTLENECK), "rules").station == 1
    assert advice("HIGH_IDLE", HIGH_IDLE, extract(HIGH_IDLE), "rules").station == 3


def test_committed_model_loads_and_was_trained_with_the_current_rules():
    tree = DecisionTree.load()
    data = json.loads(DEFAULT_ARTIFACT.read_text(encoding="utf-8"))
    current = {name: getattr(main_issue, name) for name in data["meta"]["rule_thresholds"]}
    assert data["meta"]["rule_thresholds"] == current, "rules changed: retrain (ml_training/README.md)"
    assert tree.version == data["version"]


@pytest.mark.parametrize("data", [SIX_TASK, BOTTLENECK, HIGH_IDLE, EXTRA_STATION])
def test_model_agrees_with_the_rules_on_clear_cases(data):
    features = extract(data)
    assert DecisionTree.load().predict(as_vector(features)) == label(features)


def test_model_agrees_with_the_rules_on_fresh_generated_solutions():
    rows = [row for i in range(40) for row in rows_for(("test-model", i))]
    tree = DecisionTree.load()
    agree = sum(tree.predict([row[name] for name in FEATURE_NAMES]) == row["label"] for row in rows)
    assert agree / len(rows) >= 0.97


def test_tree_recommender_adds_main_issue_in_front_of_the_rules():
    recs = TreeRecommender(DecisionTree.load()).recommend(SIX_TASK)
    assert recs[0].code == "MAIN_ISSUE_NONE"
    assert recs[0].triggered_by.startswith("model ")
    assert recs[1:] == RuleBasedRecommender().recommend(SIX_TASK)


def test_rule_based_is_the_default(monkeypatch):
    monkeypatch.delenv("ULINE_RECOMMENDER", raising=False)
    assert isinstance(load_recommender(), RuleBasedRecommender)


def test_model_is_used_when_turned_on(monkeypatch):
    monkeypatch.setenv("ULINE_RECOMMENDER", "model")
    rec = load_recommender()
    assert isinstance(rec, TreeRecommender)
    assert rec.model_version.startswith("main-issue-tree")


@pytest.mark.parametrize("content", [None, "not json", '{"version": "x"}'])
def test_broken_or_missing_model_falls_back_to_rules(tmp_path, content):
    path = tmp_path / "model.json"
    if content is not None:
        path.write_text(content, encoding="utf-8")
    assert isinstance(load_recommender("model", path), RuleBasedRecommender)


def test_fallback_log_names_the_error_type(tmp_path, caplog):
    path = tmp_path / "model.json"
    path.write_text("not json", encoding="utf-8")
    with caplog.at_level(logging.WARNING, logger="app.ml.registry"):
        load_recommender("model", path)
    assert "JSONDecodeError" in caplog.text
    load_recommender("model", tmp_path / "missing.json")
    assert "FileNotFoundError" in caplog.text


def test_model_with_other_features_is_refused(tmp_path):
    data = json.loads(DEFAULT_ARTIFACT.read_text(encoding="utf-8"))
    data["feature_names"] = data["feature_names"][::-1]
    path = tmp_path / "model.json"
    path.write_text(json.dumps(data), encoding="utf-8")
    assert isinstance(load_recommender("model", path), RuleBasedRecommender)


def test_tree_with_a_loop_raises_instead_of_hanging():
    data = json.loads(DEFAULT_ARTIFACT.read_text(encoding="utf-8"))
    data |= {"feature": [0, 0], "threshold": [1e9, 1e9], "left": [1, 0], "right": [1, 0], "leaf_class": [0, 0]}
    with pytest.raises(ValueError):
        DecisionTree(data).predict([0.0] * len(FEATURE_NAMES))
