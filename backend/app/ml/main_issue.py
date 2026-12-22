"""The main issue of a solution: the rule-based labels and the matching advice.

These rules are the rule-based version of the main-issue decision (backend/ml_training/MODEL_DEFINITION.md).
They label the training data, and the trained model is evaluated against them. PROVISIONAL: the thresholds
come from MASTER.md section 5 (high idle = idle above 20% of C); the others are the AI engineer's proposal
until the IE students deliver their recommendation rules. Replacing the rules here and retraining
(ml_training/README.md) is all that is needed.
Pure Python: standard library only.
"""

from __future__ import annotations

from .interface import Recommendation, RecommendationInput
from .rule_based import _operators

ISSUES = ("NONE", "BOTTLENECK", "HIGH_IDLE", "EXTRA_STATION")

BOTTLENECK_UTIL = 0.95  # the busiest station is (almost) full ...
BOTTLENECK_SPREAD = 0.15  # ... and works at least 15 points of C more than the median station
HIGH_IDLE_DELAY = 0.10  # balance delay of at least 10% ...
HIGH_IDLE_SHARE = 0.0  # ... and at least one station idle above 20% of C (share of stations > 0)
EXTRA_STATION_GAP = 1  # at least one station more than N_min (rule_based.py then shows ABOVE_MIN_STATIONS)


def label(features: dict[str, float]) -> str:
    """Rule-based main issue. The first rule that matches wins, so each solution gets exactly one label."""
    if features["max_util"] >= BOTTLENECK_UTIL and features["busiest_minus_median"] >= BOTTLENECK_SPREAD:
        return "BOTTLENECK"
    if 1 - features["efficiency"] >= HIGH_IDLE_DELAY and features["high_idle_share"] > HIGH_IDLE_SHARE:
        return "HIGH_IDLE"
    # An extra station with no single station to blame (the idle time is spread over all stations). Without this
    # rule such a result was labelled NONE, which contradicted the ABOVE_MIN_STATIONS recommendation.
    if features["station_gap"] >= EXTRA_STATION_GAP:
        return "EXTRA_STATION"
    return "NONE"


def _fmt(features: dict[str, float], *names: str) -> str:
    return ", ".join(f"{name}={features[name]:.3f}" for name in names)


def advice(issue: str, data: RecommendationInput, features: dict[str, float], source: str) -> Recommendation:
    """The recommendation that matches a main issue. `source` says who decided it (the model or the rules),
    and triggered_by names the figures behind it (requirement ML-N4)."""
    loads = data.station_loads
    c = data.cycle_time
    if issue == "BOTTLENECK":
        k = max(range(len(loads)), key=lambda i: loads[i]) + 1
        return Recommendation(
            "MAIN_ISSUE_BOTTLENECK",
            "warning",
            k,
            f"Main issue: Operator W{k} is a bottleneck. It is busy {100 * loads[k - 1] / c:.0f}% of the cycle "
            "time while a typical operator is much lighter; move a task from it to a neighbouring operator or "
            "split its longest task.",
            f"{source}: " + _fmt(features, "max_util", "median_util", "busiest_minus_median"),
        )
    if issue == "HIGH_IDLE":
        k = min(range(len(loads)), key=lambda i: loads[i]) + 1
        return Recommendation(
            "MAIN_ISSUE_HIGH_IDLE",
            "warning",
            k,
            f"Main issue: too much idle time ({100 * (1 - data.efficiency):.0f}% of the paid operator time). "
            f"Operator W{k} has the most idle time; check whether its work can be absorbed by other operators, "
            "or whether a slightly longer cycle time would save an operator.",
            f"{source}: " + _fmt(features, "efficiency", "high_idle_share", "min_util"),
        )
    if issue == "EXTRA_STATION":
        extra = data.num_stations - data.min_stations
        return Recommendation(
            "MAIN_ISSUE_EXTRA_STATION",
            "info",
            None,
            f"Main issue: the line uses {extra} more {_operators(extra)} than the theoretical minimum of "
            f"{data.min_stations}, and its idle time ({100 * (1 - data.efficiency):.0f}% of the paid operator "
            "time) is spread over the operators instead of sitting in one. A slightly longer cycle time, or a "
            "longer GA run (more generations or a larger population), may save an operator; precedence "
            "constraints or task sizes may also make the minimum unreachable.",
            f"{source}: " + _fmt(features, "station_gap", "efficiency", "util_std"),
        )
    if issue == "NONE":
        # Only facts that hold for every NONE label: N = N_min and no bottleneck. The idle time is stated, not judged,
        # because it can still be above 10% when N_min itself leaves that much idle time.
        return Recommendation(
            "MAIN_ISSUE_NONE",
            "info",
            None,
            f"Main issue: none found. The line uses the theoretical minimum of {data.num_stations} "
            f"{_operators(data.num_stations)} and no operator is a bottleneck; the idle time is "
            f"{100 * (1 - data.efficiency):.0f}% of the paid operator time.",
            f"{source}: " + _fmt(features, "station_gap", "efficiency", "max_util"),
        )
    raise ValueError(f"unknown issue {issue!r}")
