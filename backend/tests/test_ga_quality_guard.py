"""D8 regression guard (docs/DECISIONS.md): fails when a GA change makes the default settings clearly worse.

This is a guard, not a performance claim: the thresholds sit below what was measured (99.8%, i.e. 808 of 810 runs,
in docs/results/quality.md; 0.18 stations on set B in docs/GA_DESIGN.md section 9, design history), so seed noise
does not trip it, but a real regression does.
  (a) the GA finds the exact optimum in at least 95% of all runs on 8- to 12-task instances (all shapes together);
  (b) on 50-task chains, the mean gap to the exact optimum is at most 0.5 stations.
Instances come from scripts/ga_quality.py (same generator as the measurement; final set B), with fixed seeds.
Run without it: pytest -m "not slow".
"""

import statistics
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

from ga_quality import SHAPES, make_instance  # noqa: E402

from app.ga import engine  # noqa: E402
from app.ga.exact import solve_chain, solve_exact  # noqa: E402
from app.ga.placement import check_solution  # noqa: E402

SEED_SET = "B"
GA_SEED = 1
SMALL_SIZES = (8, 10, 12)
SMALL_COUNT = 10  # per shape and size: 90 runs
CHAIN_COUNT = 10  # 50-task chains


def _ga_stations(inst) -> int:  # noqa: ANN001
    outcome = engine.solve(inst, {}, seed=GA_SEED)
    stations = [[p.name for p in s] for s in outcome.stations]
    assert check_solution(inst, stations) == []
    assert outcome.stop_reason != "time_limit"  # results must not depend on machine speed
    return len(stations)


@pytest.mark.slow
def test_d8a_exact_optimum_in_95_percent_of_small_runs():
    # counted over all shapes together: per shape, 30 runs leave a margin of only one miss
    misses = []
    for shape in SHAPES:
        for n in SMALL_SIZES:
            for i in range(SMALL_COUNT):
                inst = make_instance(shape, n, i, SEED_SET)
                exact = solve_exact(inst)
                assert exact.status == "optimal"
                if _ga_stations(inst) != exact.num_stations:
                    misses.append(f"{shape}-{n}-{i}")
    runs = len(SHAPES) * len(SMALL_SIZES) * SMALL_COUNT
    assert (runs - len(misses)) / runs >= 0.95, f"optimum missed in {len(misses)} of {runs} runs: {misses}"


@pytest.mark.slow
def test_d8b_mean_gap_on_50_task_chains_at_most_half_a_station():
    gaps = []
    for i in range(CHAIN_COUNT):
        inst = make_instance("chain", 50, i, SEED_SET)
        gaps.append(_ga_stations(inst) - solve_chain(inst).num_stations)
    assert min(gaps) >= 0  # the exact optimum is a lower bound
    assert statistics.mean(gaps) <= 0.5, f"mean gap {statistics.mean(gaps):.2f} stations ({gaps})"
