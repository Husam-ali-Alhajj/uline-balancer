"""Runs the GA and the recommender and assembles a RunResult. No database here."""

from __future__ import annotations

import logging
from collections.abc import Callable

from app import config
from app.ga import baseline as baseline_heuristic
from app.ga import engine
from app.ga.metrics import compute_metrics
from app.ga.placement import check_solution
from app.ga.types import Instance
from app.ml.interface import Recommendation, RecommendationInput
from app.ml.registry import get_recommender
from app.ml.rule_based import RuleBasedRecommender
from app.schemas import result as r
from app.schemas.problem import ProblemInput
from app.services.instance import summarize, to_instance
from app.services.whatif import what_if_recommendations

logger = logging.getLogger(__name__)


class SolverError(Exception):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


def _baseline(instance: Instance) -> r.BaselineInfo | None:
    """The D8 baseline on the same instance, for comparison with the GA. Its efficiency comes from
    compute_metrics, as the GA result's. Any failure is logged and gives null: it never breaks the result."""
    try:
        stations = baseline_heuristic.solve_baseline(instance)
        if check_solution(instance, stations):
            raise ValueError("the baseline solution failed the feasibility check")
        loads = [sum(instance.times[name] for name in station) for station in stations]
        efficiency = compute_metrics(instance.cycle_time, loads).efficiency
        return r.BaselineInfo(name=baseline_heuristic.NAME, num_stations=len(stations), efficiency=efficiency)
    except Exception:
        logger.warning("baseline heuristic failed; the result has no baseline", exc_info=True)
        return None


def _what_if(problem: ProblemInput, instance: Instance, stations: list[list[str]]) -> list[Recommendation]:
    """The what-if recommendations. Any failure is logged and gives none: it never breaks the result."""
    if config.WHATIF_BUDGET_SECONDS <= 0:
        return []
    try:
        return what_if_recommendations(
            instance,
            stations,
            working_time=problem.working_time_per_day,
            break_time=problem.break_time_per_day,
            production=problem.production_per_day,
            budget_seconds=config.WHATIF_BUDGET_SECONDS,
            ga_settings=problem.ga_settings.model_dump(),
        )
    except Exception:
        logger.warning("what-if recommendations failed; the result has none", exc_info=True)
        return []


def solve_problem(
    problem: ProblemInput, progress: Callable[[int, int], None] | None = None
) -> r.RunResult:
    instance = to_instance(problem)
    summary = summarize(problem)
    settings = problem.ga_settings.model_dump()
    outcome = engine.solve(
        instance,
        settings,
        seed=settings["seed"],
        progress=progress,
        time_limit_s=config.MAX_RUN_SECONDS,
    )

    names = [[p.name for p in station] for station in outcome.stations]
    problems = check_solution(instance, names)
    if problems:  # safety net: never return an infeasible solution (requirement AI-N1)
        raise SolverError("invalid_solution", "The solver produced an invalid solution.")

    cycle = instance.cycle_time
    stations: list[r.Station] = []
    loads: list[float] = []
    for index, placed in enumerate(outcome.stations, start=1):
        load = sum(instance.times[p.name] for p in placed)
        loads.append(load)
        stations.append(
            r.Station(
                index=index,
                tasks=[
                    r.StationTask(name=p.name, time=instance.times[p.name], side=p.side)
                    for p in placed
                ],
                load=round(load, 4),
                idle=round(cycle - load, 4),
                utilization=round(load / cycle, 4),
            )
        )

    m = len(stations)
    metrics = compute_metrics(cycle, loads, summary.min_stations)
    total = summary.total_work_content
    workers_count = problem.workers or m

    rec_input = RecommendationInput(
        cycle_time=cycle,
        min_stations=summary.min_stations,
        num_stations=m,
        efficiency=metrics.efficiency,
        station_loads=loads,
        task_times=dict(instance.times),
        high_idle_stations=metrics.high_idle_stations,
    )
    try:
        recommender = get_recommender()
        recs = recommender.recommend(rec_input)
        version = recommender.model_version
    except Exception:  # ML-N3: a recommender failure never blocks the result
        fallback = RuleBasedRecommender()
        recs = fallback.recommend(rec_input)
        version = fallback.model_version
    recs = [*_what_if(problem, instance, names), *recs]

    return r.RunResult(
        instance=summary,
        solution=r.Solution(num_stations=m, stations=stations),
        metrics=r.Metrics(
            efficiency=metrics.efficiency,
            balance_delay=metrics.balance_delay,
            total_idle_time=metrics.total_idle_time,
            smoothness_index=metrics.smoothness_index,
            bottleneck_stations=metrics.bottleneck_stations,
            high_idle_stations=metrics.high_idle_stations,
            workers=r.WorkersInfo(
                count=workers_count,
                suggested=m,
                workload_per_worker=round(total / workers_count, 4),
            ),
            idle_time_variation=metrics.idle_time_variation,
            gap_to_minimum=metrics.gap_to_minimum,
        ),
        ga=r.GARunInfo(
            seed=outcome.seed,
            settings=r.StoredGASettings(**(problem.ga_settings.model_dump() | {"seed": outcome.seed})),
            generations_run=outcome.generations_run,
            stop_reason=outcome.stop_reason,
            best_fitness=outcome.best_fitness,
            runtime_seconds=outcome.runtime_seconds,
            convergence=[
                r.ConvergencePoint(generation=g, best_fitness=b, avg_fitness=a)
                for g, b, a in outcome.convergence
            ],
        ),
        baseline=_baseline(instance),
        recommendations=[
            r.Recommendation(
                code=x.code,
                severity=x.severity,
                station=x.station,
                message=x.message,
                triggered_by=x.triggered_by,
                data=x.data,
            )
            for x in recs
        ],
        model_version=version,
    )
