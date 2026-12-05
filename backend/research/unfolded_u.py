"""The unfolded-U model of the IE formulas document, section 6, in OR-Tools CP-SAT (task A.4.4).

Research only: it checks that the station-by-station U-line rule used by the app (placement.py, exact.py) and
the IE team's mathematical model give the same optimum. Not used by the API.

Section 6, as implemented (i = task, j = station 1..M, A = precedence arcs (h, i)):
  x_ij in {0, 1}, y_j in {0, 1}, z_i in {0, 1} (1 = entry leg), s_i = sum_j j * x_ij, p_i in 1..2M
  objective        min sum_j y_j
  (1) assignment   sum_j x_ij = 1                          for all i
  (2) cycle time   sum_i t_i * x_ij <= C * y_j             for all j
  (3) order        y_j >= y_(j+1)                          for j = 1..M-1
  (4) position     p_i = z_i * s_i + (1 - z_i) * (2M + 1 - s_i)
                   as two half-reified linear constraints, no product:
                   p_i = s_i            if z_i = 1   (OnlyEnforceIf(z_i))
                   p_i = 2M + 1 - s_i   if z_i = 0   (OnlyEnforceIf(not z_i))
  (5) precedence   p_h <= p_i                              for every arc (h, i) in A

CP-SAT needs integer coefficients, so task times and C are multiplied by 10^d, where d is the smallest number of
decimals that represents every time and C exactly (at most 6). The capacity check is then exact in integers,
with no tolerance; app code uses floats with EPS = 1e-9 instead.
M defaults to n, a valid upper bound: one task per station, in precedence order, all on the entry leg.
"""

from __future__ import annotations

import math
import time
from dataclasses import dataclass
from decimal import Decimal

from ortools.sat.python import cp_model

from app.ga.types import Instance

MAX_DECIMALS = 6


@dataclass(frozen=True)
class UnfoldedResult:
    status: str  # "optimal" | "feasible" (time limit hit) | "infeasible" | "unknown"
    num_stations: int | None
    stations: list[list[str]]  # used stations in order; tasks in input order
    entry: dict[str, bool]  # z_i of the solution (True = entry leg)
    seconds: float
    bound: int | None = None  # proven lower bound on the station count (equals num_stations when optimal)
    deterministic_seconds: float = 0.0  # CP-SAT's own work measure, the same on every machine and run


def scale_factor(instance: Instance) -> int:
    """Smallest 10^d (d <= 6) that turns every task time and C into an exact integer."""
    values = [*instance.times.values(), instance.cycle_time]
    for d in range(MAX_DECIMALS + 1):
        factor = 10**d
        if all(Decimal(repr(v)) * factor == int(Decimal(repr(v)) * factor) for v in values):
            return factor
    raise ValueError(f"times or cycle time need more than {MAX_DECIMALS} decimals")


def solve_unfolded(
    instance: Instance,
    max_stations: int | None = None,
    fixed: list[list[str]] | None = None,
    time_limit_s: float = 30.0,
    workers: int = 8,
    hint: list[list[str]] | None = None,
    deterministic_limit: float | None = None,
    batch_limit: int | None = None,
    random_seed: int = 0,
    interleave: bool = False,
) -> UnfoldedResult:
    """Solve section 6. With `fixed` (a list of stations), x_ij is fixed to that assignment, so the call only
    asks whether the assignment is feasible in the model (and returns its station count). `hint` (a feasible
    list of stations, e.g. the greedy start) is passed to CP-SAT as a starting point; it changes no constraint.
    `seconds` covers building and solving the model.
    Reproducible runs: pass `deterministic_limit` (CP-SAT's max_deterministic_time, a work measure, not wall
    time); the wall-clock limit is then not set, so the result cannot depend on machine speed or load. With more
    than one worker, also pass `interleave=True` (CP-SAT's interleave_search); the normal parallel portfolio
    shares solutions between threads as they come and is not deterministic. `random_seed` is fixed either way.
    `batch_limit` (CP-SAT's max_num_deterministic_batches, interleaved search only) stops after a fixed number of
    batches. It is the strictest choice: the deterministic-time readout varies a little between runs, so a
    `deterministic_limit` can, rarely, stop one batch earlier or later."""
    started = time.perf_counter()
    names = list(instance.order)
    m = max_stations or len(names)
    factor = scale_factor(instance)
    t = {i: round(Decimal(repr(instance.times[i])) * factor) for i in names}
    cap = round(Decimal(repr(instance.cycle_time)) * factor)
    stations = range(1, m + 1)

    model = cp_model.CpModel()
    x = {(i, j): model.new_bool_var(f"x[{i},{j}]") for i in names for j in stations}
    y = {j: model.new_bool_var(f"y[{j}]") for j in stations}
    z = {i: model.new_bool_var(f"z[{i}]") for i in names}
    s = {i: model.new_int_var(1, m, f"s[{i}]") for i in names}
    p = {i: model.new_int_var(1, 2 * m, f"p[{i}]") for i in names}

    for i in names:
        model.add_exactly_one(x[i, j] for j in stations)  # (1)
        model.add(s[i] == sum(j * x[i, j] for j in stations))
        model.add(p[i] == s[i]).only_enforce_if(z[i])  # (4), entry leg
        model.add(p[i] == 2 * m + 1 - s[i]).only_enforce_if(~z[i])  # (4), exit leg
    for j in stations:
        model.add(sum(t[i] * x[i, j] for i in names) <= cap * y[j])  # (2)
        if j < m:
            model.add(y[j] >= y[j + 1])  # (3)
    for i in names:
        for h in instance.predecessors[i]:
            model.add(p[h] <= p[i])  # (5)
    model.minimize(sum(y.values()))

    if fixed is not None:
        if len(fixed) > m:
            raise ValueError("the fixed assignment uses more stations than max_stations")
        for j, group in enumerate(fixed, start=1):
            for i in group:
                model.add(x[i, j] == 1)

    if hint is not None:
        station_of = {i: j for j, group in enumerate(hint, start=1) for i in group}
        for i in names:
            for j in stations:
                model.add_hint(x[i, j], station_of[i] == j)
        for j in stations:
            model.add_hint(y[j], j <= len(hint))

    solver = cp_model.CpSolver()
    if deterministic_limit is None and batch_limit is None:
        solver.parameters.max_time_in_seconds = time_limit_s
    if deterministic_limit is not None:
        solver.parameters.max_deterministic_time = deterministic_limit
    if batch_limit is not None:
        if not interleave:
            raise ValueError("batch_limit needs interleave=True")
        solver.parameters.max_num_deterministic_batches = batch_limit
    solver.parameters.num_workers = workers
    solver.parameters.random_seed = random_seed
    solver.parameters.interleave_search = interleave
    code = solver.solve(model)
    seconds = time.perf_counter() - started

    status = {
        cp_model.OPTIMAL: "optimal",
        cp_model.FEASIBLE: "feasible",
        cp_model.INFEASIBLE: "infeasible",
    }.get(code, "unknown")
    if status not in ("optimal", "feasible"):
        return UnfoldedResult(status, None, [], {}, seconds, None, solver.response_proto.deterministic_time)
    bound = math.ceil(solver.best_objective_bound - 1e-6)  # station counts are integers

    used = [j for j in stations if solver.value(y[j])]
    groups = [[i for i in names if solver.value(x[i, j])] for j in used]
    entry = {i: bool(solver.value(z[i])) for i in names}
    return UnfoldedResult(status, round(solver.objective_value), groups, entry, seconds, bound,
                          solver.response_proto.deterministic_time)
