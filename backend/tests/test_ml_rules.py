from app.ga.metrics import compute_metrics
from app.ml.interface import RecommendationInput
from app.ml.rule_based import RuleBasedRecommender


def _codes(cycle, loads, min_stations, times):
    m = compute_metrics(cycle, loads)
    data = RecommendationInput(cycle, min_stations, len(loads), m.efficiency, loads, times, m.high_idle_stations)
    return [r.code for r in RuleBasedRecommender().recommend(data)]


def test_well_balanced_solution_at_minimum():
    codes = _codes(8.0, [8, 8, 7], 3, {"A": 4.0})
    assert codes == ["MIN_STATIONS_REACHED", "WELL_BALANCED"]


def test_above_minimum_and_high_idle():
    codes = _codes(10.0, [10, 10, 3], 2, {"A": 4.0})
    assert "ABOVE_MIN_STATIONS" in codes
    assert "HIGH_IDLE_STATION" in codes


def test_long_task_is_reported():
    assert "LONG_TASK" in _codes(10.0, [9, 8], 2, {"X": 9.0})


def _messages(cycle, loads, min_stations, times):
    m = compute_metrics(cycle, loads)
    data = RecommendationInput(cycle, min_stations, len(loads), m.efficiency, loads, times, m.high_idle_stations)
    return {r.code: r.message for r in RuleBasedRecommender().recommend(data)}


def test_messages_use_operator_wording_with_correct_plurals():
    one = _messages(12.0, [12], 1, {"A": 3.0})
    assert one["MIN_STATIONS_REACHED"].startswith("The solution uses 1 operator, the theoretical minimum")
    three = _messages(8.0, [8, 8, 7], 3, {"A": 4.0})
    assert three["MIN_STATIONS_REACHED"].startswith("The solution uses 3 operators, the theoretical minimum")
    one_more = _messages(10.0, [10, 10, 3], 2, {"A": 4.0})
    assert one_more["ABOVE_MIN_STATIONS"].startswith("The solution uses 1 more operator than the theoretical minimum of 2;")
    assert one_more["HIGH_IDLE_STATION"] == (
        "Operator W3 is idle 70.0% of the cycle time; consider moving work to it or merging it with a "
        "neighbouring operator."
    )
    two_more = _messages(10.0, [10, 10, 3, 3], 2, {"A": 4.0})
    assert two_more["ABOVE_MIN_STATIONS"].startswith("The solution uses 2 more operators than")
    assert not any("station" in msg.lower() for msg in {**one, **three, **one_more, **two_more}.values())


def test_every_recommendation_names_its_trigger():
    m = compute_metrics(10.0, [10, 3])
    data = RecommendationInput(10.0, 2, 2, m.efficiency, [10, 3], {"X": 9.0}, m.high_idle_stations)
    assert all(r.triggered_by for r in RuleBasedRecommender().recommend(data))
