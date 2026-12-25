"""What-if recommendations: advice checked by re-running the GA (or check_solution) on a changed problem.

Runs in the GA worker after the main run, within a total time budget (WHATIF_BUDGET_SECONDS). The re-runs use a
small GA with a fixed seed, so a result is the same every time unless the budget cuts it short; a check that
does not fit in the budget is skipped, and the recommendation says so. No database and no web here.

A re-run is a real, feasible line, so "saves an operator" is always proven. The small GA can miss a better line,
though, so a message only states the figures that were found.
"""

from __future__ import annotations

import time
from collections import Counter
from collections.abc import Sequence
from dataclasses import asdict, dataclass, replace

from app.ga import engine
from app.ga.bounds import lower_bound, n_min
from app.ga.metrics import Metrics, compute_metrics
from app.ga.placement import check_solution
from app.ga.types import EPS, Instance
from app.ml.interface import Recommendation

Stations = list[list[str]]

QUICK_GA = {"population_size": 20, "max_generations": 30, "stagnation_limit": 10}
QUICK_SEED = 1
# Most useful first, in case the budget runs out: the small steps, then the large ones.
STEPS = (0.10, -0.10, 0.20, -0.20)
MIN_GAIN = 0.01  # a change is recommended only if efficiency rises by at least 1 percentage point
MAX_SPLITS = 3
MINUTES_PER_DAY = 1440


@dataclass(frozen=True)
class Row:
    """One line of the what-if table."""

    changed: str  # "now", "working_time" or "production"
    working_time: float
    production: int
    cycle_time: float
    operators: int
    efficiency: float
    balance_delay: float
    total_idle_time: float


class _QuickGA:
    """Runs the small GA while the budget lasts."""

    def __init__(self, budget_seconds: float) -> None:
        self._deadline = time.perf_counter() + budget_seconds
        self._longest = 0.0

    def run(self, instance: Instance) -> Stations | None:
        """A feasible line, or None when the check does not fit in the remaining budget."""
        started = time.perf_counter()
        remaining = self._deadline - started
        if remaining <= self._longest:
            return None
        outcome = engine.solve(instance, QUICK_GA, seed=QUICK_SEED, time_limit_s=remaining)
        self._longest = max(self._longest, time.perf_counter() - started)
        if outcome.stop_reason == "time_limit":
            return None  # cut short: its figures would be too weak to report
        stations = [[p.name for p in station] for station in outcome.stations]
        problems = check_solution(instance, stations)
        if problems:
            raise ValueError(f"what-if solution failed the feasibility check: {problems}")
        return stations


def what_if_recommendations(
    instance: Instance,
    stations: Stations,
    working_time: float,
    break_time: float,
    production: int,
    budget_seconds: float,
) -> list[Recommendation]:
    """`stations` is the main run's line. Most important recommendation first."""
    ga = _QuickGA(budget_seconds)
    # Could the current settings already do better? Then a saving must not be credited to a change.
    control = ga.run(instance) if len(stations) > lower_bound(instance) else None

    rows, skipped = _table_rows(ga, instance, [stations, *([control] if control else [])],
                                working_time, break_time, production)
    better_line_exists = control is not None and len(control) < len(stations)
    split, splits_skipped = (None, 0) if better_line_exists else _split_task(ga, instance, len(stations))
    now = _row("now", instance, stations, working_time, production)
    basis = _basis(instance, len(rows), skipped, splits_skipped)
    limited = bool(skipped["time_limit"] or splits_skipped)
    found = [
        _table(now, rows, basis, limited, len(control) if better_line_exists else None),
        split,
        move_task(instance, stations),
        explain_extra_operators(instance, len(stations)),
    ]
    return [rec for rec in found if rec is not None]


# ---- 1. WHATIF_TABLE ---------------------------------------------------------------


def _changes(working_time: float, production: int) -> list[tuple[str, float, int]]:
    """(what changed, working time, production), one change at a time."""
    changes: list[tuple[str, float, int]] = []
    for step in STEPS:
        changes.append(("working_time", round(working_time * (1 + step), 2), production))
        units = max(1, round(production * (1 - step)))  # a longer day and fewer units both relax the line
        if units != production and ("production", working_time, units) not in changes:
            changes.append(("production", working_time, units))
    return changes


def _table_rows(
    ga: _QuickGA, instance: Instance, known: list[Stations], working_time: float, break_time: float, production: int
) -> tuple[list[Row], Counter[str]]:
    """The rows that were checked, and how many changes were skipped for each reason (the keys of SKIP_REASONS)."""
    longest, total = max(instance.times.values()), sum(instance.times.values())
    solved: list[tuple[str, float, int, Instance, Stations]] = []
    skipped: Counter[str] = Counter()
    for changed, minutes, units in _changes(working_time, production):
        cycle = (minutes - break_time) / units
        # the input rules: max(t) <= C <= sum(t); and a day has 24 hours
        if cycle < longest - EPS:
            skipped["too_short"] += 1
            continue
        if cycle > total + EPS:
            skipped["too_long"] += 1
            continue
        if minutes > max(MINUTES_PER_DAY, working_time):
            skipped["over_a_day"] += 1
            continue
        candidate = replace(instance, cycle_time=cycle)
        found = ga.run(candidate)
        if found is None:
            skipped["time_limit"] += 1
        else:
            solved.append((changed, minutes, units, candidate, found))

    # A line that works at one cycle time also works at every longer one, so each row takes the best of its own
    # re-run and the lines found for shorter cycle times. This removes misses of the small GA.
    lines = known + [line for *_, line in solved]
    rows = []
    for changed, minutes, units, candidate, _ in solved:
        feasible = [line for line in lines if not check_solution(candidate, line)]
        best = min(feasible, key=lambda line: (len(line), _metrics(candidate, line).smoothness_index))
        rows.append(_row(changed, candidate, best, minutes, units))
    return rows, skipped


# Why a change was not tested (a change that did not fit in the budget is "time_limit").
SKIP_REASONS = {
    "too_short": "would make the cycle time shorter than the longest task ({longest} min)",
    "too_long": "would make the cycle time longer than the total work ({total} min)",
    "over_a_day": "would need more than 24 hours a day",
}


def _basis(instance: Instance, tested: int, skipped: Counter[str], splits_skipped: int) -> str:
    """What was tested and what was not; the result page shows it under the table."""
    parts = [f"{tested} GA {'re-run' if tested == 1 else 're-runs'}."]
    limits = {"longest": _num(max(instance.times.values())), "total": _num(sum(instance.times.values()))}
    for reason, text in SKIP_REASONS.items():
        if skipped[reason]:
            subject = "it" if skipped[reason] == 1 else "they"
            parts.append(f"{_count(skipped[reason], 'change')} skipped: {subject} {text.format(**limits)}.")
    late = [_count(n, noun) for n, noun in ((skipped["time_limit"], "change"), (splits_skipped, "task split")) if n]
    if late:
        parts.append(f"{' and '.join(late)} skipped: the time limit was reached.")
    return " ".join(parts)


def _table(
    now: Row, rows: list[Row], basis: str, limited: bool, better_now: int | None
) -> Recommendation | None:
    """`better_now`: fewer operators than the main result, found for the current settings, or None."""
    if not rows and not limited:
        return None  # no valid change to test
    if not rows:
        message = "Changes to working time and production were not checked."
    elif better_now is not None:
        message = (
            f"A quick re-check found a line with {_ops(better_now)} for the current settings. Run the GA again with a "
            "larger population before changing working time or production."
        )
    else:
        message = _table_message(now, rows)
    if limited:
        message += " The time limit was reached, so this check was limited."
    listed = [now, *sorted(rows, key=lambda r: (r.changed != "working_time", r.working_time, r.production))]
    best = None if better_now is not None else _best(now, rows)
    data = {"rows": [asdict(row) | {"best": row is best} for row in listed]} if rows else None
    return Recommendation("WHATIF_TABLE", "info", None, message, basis, data)


def _best(now: Row, rows: list[Row]) -> Row:
    """The highest efficiency, compared as shown (0.1%); on a tie the current settings, then fewer operators,
    then the smaller change."""
    return min([now, *rows], key=lambda r: (-round(r.efficiency, 3), r is not now, r.operators, _size(now, r)))


def _table_message(now: Row, rows: list[Row]) -> str:
    best = _best(now, rows)
    if best is now:
        return f"Your current settings are already the best of the tested changes (efficiency {_pct(now.efficiency)})."
    if best.efficiency < now.efficiency + MIN_GAIN - EPS:
        return (
            f"Your current settings are fine: the best tested change only raises efficiency from "
            f"{_pct(now.efficiency)} to {_pct(best.efficiency)}."
        )
    saved = now.operators - best.operators
    if saved > 0:
        effect = f"saves {_ops(saved)} and raises"
    elif saved < 0:
        effect = f"needs {-saved} more {'operator' if saved == -1 else 'operators'} but raises"
    else:
        effect = f"keeps {_ops(now.operators)} and raises"
    message = (
        f"{_change(now, best)} {effect} efficiency from {_pct(now.efficiency)} to "
        f"{_pct(best.efficiency)}"
    )
    further = [r for r in rows if r.changed == best.changed and _size(now, r) > _size(now, best)
               and (r.cycle_time > now.cycle_time) == (best.cycle_time > now.cycle_time)]
    if further and all(r.total_idle_time > best.total_idle_time + EPS for r in further):
        message += "; going further adds idle time"
    return message + "."


def _change(now: Row, row: Row) -> str:
    if row.changed == "working_time":
        up, text = row.working_time > now.working_time, (
            f"working time from {_num(now.working_time)} to {_num(row.working_time)} min")
    else:
        up, text = row.production > now.production, (
            f"production from {now.production} to {row.production} units per day")
    verb = "Increasing" if up else "Reducing"
    return f"{verb} {text}"


def _size(now: Row, row: Row) -> float:
    """How large the change is, as a fraction of today's value."""
    return round(abs(row.working_time / now.working_time - 1) + abs(row.production / now.production - 1), 6)


def _row(changed: str, instance: Instance, stations: Stations, working_time: float, production: int) -> Row:
    m = _metrics(instance, stations)
    return Row(changed, working_time, production, round(instance.cycle_time, 4), len(stations), m.efficiency,
               m.balance_delay, m.total_idle_time)


# ---- 2. SPLIT_TASK -----------------------------------------------------------------


def split_instance(instance: Instance, name: str) -> tuple[Instance, str, str]:
    """`name` as two equal halves in a chain: the first keeps the predecessors, the second the successors."""
    first, second = f"{name} (1)", f"{name} (2)"
    while first in instance.times or second in instance.times:
        first, second = first + "'", second + "'"
    times, predecessors, order = {}, {}, []
    for task in instance.order:
        if task == name:
            order += [first, second]
            times[first] = times[second] = instance.times[name] / 2
            predecessors[first], predecessors[second] = instance.predecessors[name], (first,)
        else:
            order.append(task)
            times[task] = instance.times[task]
            predecessors[task] = tuple(second if p == name else p for p in instance.predecessors[task])
    return Instance(times, predecessors, instance.cycle_time, tuple(order)), first, second


def _split_task(ga: _QuickGA, instance: Instance, current: int) -> tuple[Recommendation | None, int]:
    """The best split, and how many splits did not fit in the budget. `current`: operators without a split."""
    if current <= n_min(instance):
        return None, 0  # a split does not change the total work, so it cannot go below N_min
    largest = sorted(instance.order, key=lambda task: -instance.times[task])[:MAX_SPLITS]
    best: tuple[int, str] | None = None
    skipped = 0
    for name in largest:
        candidate, first, second = split_instance(instance, name)
        stations = ga.run(candidate)
        if stations is None:
            skipped += 1
            continue
        if len(stations) >= current or (best is not None and len(stations) >= best[0]):
            continue
        # Both halves with one operator may be a line for the unsplit task too; then the split is not the reason.
        merged = [[name if task == first else task for task in s if task != second] if first in s and second in s
                  else s for s in stations]
        if check_solution(instance, merged):
            best = (len(stations), name)
    if best is None:
        return None, skipped
    operators, name = best
    saved = current - operators
    message = f"Splitting task {name} ({_num(instance.times[name])} min) into two parts would save {_ops(saved)}."
    if skipped:
        message += " The time limit was reached, so not every split was checked."
    return Recommendation(
        "SPLIT_TASK", "info", None, message,
        f"GA re-run with two parts of {_num(instance.times[name] / 2)} min: {_ops(operators)} instead of {current}",
    ), skipped


# ---- 3. MOVE_TASK ------------------------------------------------------------------


def move_task(instance: Instance, stations: Stations) -> Recommendation | None:
    """The one task move to the most idle station that lowers the smoothness index the most."""
    loads = _loads(instance, stations)
    target = min(range(len(stations)), key=lambda i: loads[i])
    before = compute_metrics(instance.cycle_time, loads).smoothness_index
    best: tuple[float, str, int] | None = None
    for source, tasks in enumerate(stations):
        if loads[source] <= loads[target] + EPS:
            continue
        for name in tasks:
            moved = [list(s) for s in stations]
            moved[source].remove(name)
            moved[target].append(name)
            if check_solution(instance, moved):  # U-line rule, cycle time, and no station left empty
                continue
            after = _metrics(instance, moved).smoothness_index
            if after < before - 1e-3 and (best is None or after < best[0]):
                best = (after, name, source)
    if best is None:
        return None
    after, name, source = best
    return Recommendation(
        "MOVE_TASK", "info", target + 1,
        f"Move task {name} from W{source + 1} to W{target + 1} to even out the workload.",
        f"smoothness index {_num(before)} -> {_num(after)} (lower is more even)",
    )


# ---- 4. EXTRA_OPERATORS_EXPLAINED --------------------------------------------------


def explain_extra_operators(instance: Instance, operators: int) -> Recommendation | None:
    minimum, bound = n_min(instance), lower_bound(instance)
    extra, unavoidable = operators - minimum, bound - minimum
    if extra <= 0:
        return None
    reason = "too many tasks take half the cycle time or more, and those can rarely share an operator"
    if unavoidable == 0:
        message = (
            f"Task sizes alone do not explain the {_ops(extra, 'extra ')} above the minimum of {minimum}; the task "
            "order may require it, or a longer GA run may find a better line."
        )
    elif unavoidable == extra:
        lead = "The extra operator is" if extra == 1 else f"All {extra} extra operators are"
        message = f"{lead} unavoidable because of task sizes: {reason}."
    else:
        verb = "is" if unavoidable == 1 else "are"
        message = (
            f"{unavoidable} of the {extra} extra operators {verb} unavoidable because of task sizes: {reason}. The "
            "rest may come from the task order, or a longer GA run may save some."
        )
    return Recommendation(
        "EXTRA_OPERATORS_EXPLAINED", "info", None, message,
        f"{_ops(operators)}, minimum {minimum}, lower bound from task sizes {bound}",
    )


# ---- helpers -----------------------------------------------------------------------


def _loads(instance: Instance, stations: Sequence[Sequence[str]]) -> list[float]:
    return [sum(instance.times[name] for name in station) for station in stations]


def _metrics(instance: Instance, stations: Stations) -> Metrics:
    return compute_metrics(instance.cycle_time, _loads(instance, stations))


def _ops(count: int, adjective: str = "") -> str:
    return f"{count} {adjective}{'operator' if count == 1 else 'operators'}"


def _count(count: int, noun: str) -> str:
    return f"{count} {noun}{'' if count == 1 else 's'}"


def _num(value: float) -> str:
    return f"{value:.2f}".rstrip("0").rstrip(".")


def _pct(fraction: float) -> str:
    return f"{100 * fraction:.1f}%"
