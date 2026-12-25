"""What-if recommendations: advice checked by re-running the GA (or check_solution) on a changed problem.

Runs in the GA worker after the main run, within a total time budget (WHATIF_BUDGET_SECONDS). The re-runs use a
small GA with a fixed seed, so a result is the same every time unless the budget cuts it short; a check that
does not fit in the budget is skipped, and the recommendation says so. No database and no web here.

A re-run is a real, feasible line, so "saves an operator" is always proven. The small GA can miss a better line,
though, so a message only states the figures that were found.
"""

from __future__ import annotations

import math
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
BREAK_STEPS = (10, 20)  # minutes less, then no break at all
TARGET_RANGE = max(STEPS)  # how much lower production may go to save an operator, as in the table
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


@dataclass(frozen=True)
class Impact:
    """What a suggestion brings, for the order: operators saved, then efficiency points, then the smaller change."""

    saved: int = 0
    gain: float = 0.0
    size: float = 0.0  # the change as a fraction of today's value; 0 when the input stays the same

    def key(self) -> tuple[int, float, float]:
        return -self.saved, -round(self.gain, 3), self.size


Suggestion = tuple[Recommendation, Impact]


class _QuickGA:
    """Runs the small GA while the budget lasts. `lines`: every line found for the run's own tasks."""

    def __init__(self, budget_seconds: float) -> None:
        self._deadline = time.perf_counter() + budget_seconds
        self._longest = 0.0
        self.lines: list[Stations] = []

    def run(self, instance: Instance, *, own_tasks: bool = True) -> Stations | None:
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
        if own_tasks:
            self.lines.append(stations)
        return stations


def what_if_recommendations(
    instance: Instance,
    stations: Stations,
    working_time: float,
    break_time: float,
    production: int,
    budget_seconds: float,
    ga_settings: dict | None = None,
) -> list[Recommendation]:
    """`stations` is the main run's line, found with `ga_settings`. The suggestions with the most impact come first;
    the explanation of extra operators, which suggests nothing, comes last."""
    ga = _QuickGA(budget_seconds)
    ga.lines.append(stations)
    current, available = len(stations), working_time - break_time
    now = _row("now", instance, stations, working_time, production)
    # Could the current settings already do better? Then a saving must not be credited to a change.
    if current > lower_bound(instance):
        ga.run(instance)

    rows, skipped = _table_rows(ga, instance, list(ga.lines), working_time, break_time, production)
    late = Counter({"change": skipped["time_limit"]})
    found: list[Suggestion | None] = []
    if _better_line(ga, instance, current) is None:
        breaks, late["break time"] = _break_time(ga, instance, now, working_time, break_time)
        split, late["task split"] = _split_task(ga, instance, now)
        target, target_late = _target_operators(ga, instance, now, available)
        found += [breaks, split, target]
        late["production check"] += target_late
    most, most_late = _max_production(ga, instance, now, available)
    late["production check"] += most_late
    move = move_task(instance, stations)
    found += [most, move and (move, Impact())]

    better = _better_line(ga, instance, current)  # any of the re-runs may have found one
    if better is not None:
        only_without_change = {"BREAK_TIME", "SPLIT_TASK", "TARGET_OPERATORS"}
        found = [item for item in found if item and item[0].code not in only_without_change]
        found.append(_rerun_stronger(instance, now, better, ga_settings or {}))
    basis = _basis(instance, len(rows), skipped, late)
    others = any(item is not None for item in found)
    found.append(_table(now, rows, basis, any(late.values()), len(better) if better else None, others))

    ranked = sorted((item for item in found if item is not None), key=lambda item: item[1].key())
    # with a better line known, the extra operators are the GA's doing and RERUN_STRONGER says so
    extra = explain_extra_operators(instance, current) if better is None else None
    return [rec for rec, _ in ranked] + ([extra] if extra else [])


def _better_line(ga: _QuickGA, instance: Instance, current: int) -> Stations | None:
    """A line found by any re-run that works with the current settings and needs fewer operators than the main run."""
    lines = [line for line in ga.lines if len(line) < current and not check_solution(instance, line)]
    return min(lines, key=len, default=None)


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


def _basis(instance: Instance, tested: int, skipped: Counter[str], late: Counter[str]) -> str:
    """What was tested and what was not; the result page shows it under the table. `late`: the checks that did not
    fit in the budget, by noun."""
    parts = [f"{tested} GA {'re-run' if tested == 1 else 're-runs'}."]
    limits = {"longest": _num(max(instance.times.values())), "total": _num(sum(instance.times.values()))}
    for reason, text in SKIP_REASONS.items():
        if skipped[reason]:
            subject = "it" if skipped[reason] == 1 else "they"
            parts.append(f"{_count(skipped[reason], 'change')} skipped: {subject} {text.format(**limits)}.")
    counts = [_count(n, noun) for noun, n in late.items() if n]
    if counts:
        listed = " and ".join(filter(None, [", ".join(counts[:-1]), counts[-1]]))
        parts.append(f"{listed} skipped: the time limit was reached.")
    return " ".join(parts)


def _table(
    now: Row, rows: list[Row], basis: str, limited: bool, better_now: int | None, others: bool = False
) -> Suggestion | None:
    """`better_now`: fewer operators than the main result, found for the current settings, or None.
    `others`: there are other suggestions, so "already the best" is said of this table only."""
    if not rows and not limited:
        return None  # no valid change to test
    if not rows:
        message = "Changes to working time and production were not checked."
    elif better_now is not None:
        message = (
            f"The current settings already allow {_ops(better_now)}, so run the GA again before changing working time or "
            "production. The tested changes are in the table."
        )
    else:
        message = _table_message(now, rows, others)
    if limited:
        message += " The time limit was reached, so this check was limited."
    listed = [now, *sorted(rows, key=lambda r: (r.changed != "working_time", r.working_time, r.production))]
    best = None if better_now is not None else _best(now, rows)
    data = {"rows": [asdict(row) | {"best": row is best} for row in listed]} if rows else None
    impact = Impact(size=math.inf)  # nothing to change: after the suggestions
    if best is not None and best is not now and _worth_it(now, best):
        impact = Impact(now.operators - best.operators, best.efficiency - now.efficiency, _size(now, best))
    return Recommendation("WHATIF_TABLE", "info", None, message, basis, data), impact


def _worth_it(now: Row, row: Row) -> bool:
    return row.efficiency >= now.efficiency + MIN_GAIN - EPS


def _best(now: Row, rows: list[Row]) -> Row:
    """The highest efficiency, compared as shown (0.1%); on a tie the current settings, then fewer operators,
    then the smaller change."""
    return min([now, *rows], key=lambda r: (-round(r.efficiency, 3), r is not now, r.operators, _size(now, r)))


def _table_message(now: Row, rows: list[Row], others: bool = False) -> str:
    best = _best(now, rows)
    if best is now and others:
        return f"Of the changes in this table, none beats your current settings (efficiency {_pct(now.efficiency)})."
    if best is now:
        return f"Your current settings are already the best of the tested changes (efficiency {_pct(now.efficiency)})."
    if not _worth_it(now, best):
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


def _split_task(ga: _QuickGA, instance: Instance, now: Row) -> tuple[Suggestion | None, int]:
    """The best split, and how many splits did not fit in the budget."""
    current = now.operators
    if current <= n_min(instance):
        return None, 0  # a split does not change the total work, so it cannot go below N_min
    largest = sorted(instance.order, key=lambda task: -instance.times[task])[:MAX_SPLITS]
    best: tuple[int, str] | None = None
    skipped = 0
    for name in largest:
        candidate, first, second = split_instance(instance, name)
        stations = ga.run(candidate, own_tasks=False)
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
    half = instance.times[name] / 2
    message = f"Splitting task {name} ({_num(instance.times[name])} min) into two parts would save {_ops(saved)}."
    if skipped:
        message += " The time limit was reached, so not every split was checked."
    return (Recommendation(
        "SPLIT_TASK", "info", None, message,
        f"GA re-run with two parts of {_num(half)} min: {_ops(operators)} instead of {current}",
        {"task": name, "times": [half, half]},
    ), Impact(saved, _efficiency(instance, operators, instance.cycle_time) - now.efficiency)), skipped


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


# ---- 5. BREAK_TIME -----------------------------------------------------------------


def _break_time(
    ga: _QuickGA, instance: Instance, now: Row, working_time: float, break_time: float
) -> tuple[Suggestion | None, int]:
    """The smallest cut of the breaks that saves an operator, and how many break times did not fit in the budget.
    (A shorter break makes the cycle time longer, which can raise efficiency only by saving an operator.)"""
    if break_time <= 0:
        return None, 0
    shorter = [round(break_time - step, 2) for step in BREAK_STEPS if break_time - step > EPS]
    for tested, minutes in enumerate([*shorter, 0]):
        cycle = (working_time - minutes) / now.production
        if cycle > sum(instance.times.values()) + EPS:
            break  # not a valid input, and an even shorter break is not either
        candidate = replace(instance, cycle_time=cycle)
        if ga.run(candidate) is None:
            return None, len(shorter) + 1 - tested
        operators = min(len(line) for line in ga.lines if not check_solution(candidate, line))
        saved, efficiency = now.operators - operators, _efficiency(instance, operators, cycle)
        if saved > 0:
            message = f"Reducing breaks from {_num(break_time)} to {_num(minutes)} min saves {_ops(saved)}."
            return (
                Recommendation(
                    "BREAK_TIME", "info", None, message,
                    f"GA re-run with a cycle time of {_num(cycle)} min: {_ops(operators)} instead of {now.operators}",
                    _change_data({"break_time_per_day": minutes}, operators, efficiency)),
                Impact(saved, efficiency - now.efficiency, (break_time - minutes) / working_time),
            ), 0
    return None, 0


# ---- 6. TARGET_OPERATORS and MAX_PRODUCTION ----------------------------------------


@dataclass(frozen=True)
class _Highest:
    production: int
    proven: bool  # one unit more is impossible, not only not found
    late: bool  # the budget ended the search


def _highest_production(
    ga: _QuickGA, instance: Instance, available: float, operators: int, lowest: int, highest: int | None = None
) -> _Highest:
    """The highest production per day in [lowest, highest] for which a line with `operators` was found; 0 if none.

    A line works for every cycle time from its largest load up, so each line found gives a production at once, and
    a re-run is needed only between that and the bound from the task times.
    """
    smallest = max(max(instance.times.values()), _smallest_top_load(instance, operators))

    def possible(units: int) -> bool:
        cycle = available / units
        return cycle >= smallest - EPS and lower_bound(replace(instance, cycle_time=cycle)) <= operators

    top = max(1, math.floor(available / smallest + EPS))
    top = min(top, highest) if highest is not None else top
    below = lowest - 1  # the largest `units` that is possible (or below the range), by bisection
    while below < top:
        middle = (below + top + 1) // 2
        below, top = (middle, top) if possible(middle) else (below, middle - 1)

    def best() -> int:
        tops = [max(_loads(instance, line)) for line in ga.lines if len(line) <= operators]
        found = max((math.floor(available / load + EPS) for load in tops), default=0)
        return min(found, top) if min(found, top) >= lowest else 0

    limit, units, late = top, top, False  # try the bound first, then halve what is left
    while (found := best()) < limit and limit >= lowest:
        if ga.run(replace(instance, cycle_time=available / units)) is None:
            late = True
            break
        if (found := best()) < units:
            limit = units - 1
        units = (max(found, lowest - 1) + limit + 1) // 2
    found = best()
    return _Highest(found, found > 0 and not possible(found + 1), late)


def _smallest_top_load(instance: Instance, operators: int) -> float:
    """No line with `operators` has a largest load below this: the total work shared equally, rounded up to a sum the
    task times can make (whole minutes when all times are whole minutes)."""
    scaled = [round(t * 1e6) for t in instance.times.values()]
    share = sum(scaled) / operators
    if any(abs(n / 1e6 - t) > 1e-12 * max(1, t) for n, t in zip(scaled, instance.times.values(), strict=True)):
        return share / 1e6 - EPS  # not decimal times, such as a third of a minute: no common step
    step = math.gcd(*scaled)
    return math.ceil(share / step - EPS) * step / 1e6


def _target_operators(ga: _QuickGA, instance: Instance, now: Row, available: float) -> tuple[Suggestion | None, int]:
    """The highest production that one operator fewer can make, and whether the budget ended the search (0 or 1)."""
    operators = now.operators - 1
    if operators < 1:
        return None, 0
    lowest = max(1, math.ceil(now.production * (1 - TARGET_RANGE) - EPS))
    best = _highest_production(ga, instance, available, operators, lowest, now.production - 1)
    if not best.production or available / best.production > sum(instance.times.values()) + EPS:
        return None, int(best.late)
    if best.proven:
        message = f"To run this line with {_ops(operators)}, production must be at most {best.production} units/day."
    else:
        message = (f"To run this line with {_ops(operators)}, reduce production from {now.production} to "
                   f"{best.production} units/day, the highest found.")
    return _production_suggestion("TARGET_OPERATORS", instance, now, available, operators, best, message)


def _max_production(ga: _QuickGA, instance: Instance, now: Row, available: float) -> tuple[Suggestion | None, int]:
    """The highest production that the current number of operators can make, when that is clearly more than now."""
    best = _highest_production(ga, instance, available, now.operators, now.production)
    if best.production <= now.production:
        return None, int(best.late)
    if _efficiency(instance, now.operators, available / best.production) < now.efficiency + MIN_GAIN - EPS:
        return None, int(best.late)
    message = (f"With your current {_ops(now.operators)} you can produce up to {best.production} units/day"
               f"{'' if best.proven else ', the highest found'}.")
    return _production_suggestion("MAX_PRODUCTION", instance, now, available, now.operators, best, message)


def _production_suggestion(
    code: str, instance: Instance, now: Row, available: float, operators: int, best: _Highest, message: str
) -> tuple[Suggestion, int]:
    cycle = available / best.production
    efficiency = _efficiency(instance, operators, cycle)
    if best.late:
        message += " The time limit was reached, so this check was limited."
    rec = Recommendation(
        code, "info", None, message,
        f"GA re-runs with {_ops(operators)}: cycle time {_num(cycle)} min, efficiency {_pct(efficiency)}",
        _change_data({"production_per_day": best.production}, operators, efficiency))
    size = abs(best.production / now.production - 1)
    return (rec, Impact(now.operators - operators, efficiency - now.efficiency, size)), int(best.late)


# ---- 7. RERUN_STRONGER -------------------------------------------------------------


def _rerun_stronger(instance: Instance, now: Row, better: Stations, settings: dict) -> Suggestion:
    """A line with fewer operators exists for the same input: run the GA again with about twice the search."""
    operators = len(better)
    stronger = {
        "population_size": min(500, max(100, 2 * settings.get("population_size", 50))),  # limits: schemas/problem.py
        "max_generations": min(1000, max(200, 2 * settings.get("max_generations", 100))),
        "stagnation_limit": max(60, 2 * settings.get("stagnation_limit", 30)),
    }
    efficiency = _efficiency(instance, operators, instance.cycle_time)
    return Recommendation(
        "RERUN_STRONGER", "info", None,
        f"A quick check found a line with {_ops(operators)} for the same settings, {now.operators - operators} fewer than "
        "this result. Run the GA again with stronger settings.",
        f"GA re-run: {_ops(operators)} instead of {now.operators}",
        _change_data({"ga_settings": stronger}, operators, efficiency),
    ), Impact(now.operators - operators, efficiency - now.efficiency)


# ---- helpers -----------------------------------------------------------------------


def _loads(instance: Instance, stations: Sequence[Sequence[str]]) -> list[float]:
    return [sum(instance.times[name] for name in station) for station in stations]


def _metrics(instance: Instance, stations: Stations) -> Metrics:
    return compute_metrics(instance.cycle_time, _loads(instance, stations))


def _efficiency(instance: Instance, operators: int, cycle_time: float) -> float:
    return round(sum(instance.times.values()) / (operators * cycle_time), 4)


def _change_data(change: dict, operators: int, efficiency: float) -> dict:
    """`change`: the fields of the run's input to replace (run_result.schema.json)."""
    return {"change": change, "operators": operators, "efficiency": efficiency}


def _ops(count: int, adjective: str = "") -> str:
    return f"{count} {adjective}{'operator' if count == 1 else 'operators'}"


def _count(count: int, noun: str) -> str:
    return f"{count} {noun}{'' if count == 1 else 's'}"


def _num(value: float) -> str:
    return f"{value:.2f}".rstrip("0").rstrip(".")


def _pct(fraction: float) -> str:
    return f"{100 * fraction:.1f}%"
