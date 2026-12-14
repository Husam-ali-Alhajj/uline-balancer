"""Random but realistic line-balancing instances (AI engineer, deliverable "Instance generator").

Standard library only, so the tests in CI can use it without the ML dependencies. Every instance follows the
app's input rules (MASTER.md section 4): 1 to 50 tasks, unique names, positive times, an acyclic precedence
graph, and max(t) <= C <= total work, with C = (working time - break time) / production per day.

Instances are deterministic: the same (seed_set, index) always gives the same instance on every machine
(string seeds are hashed with SHA-512 by `random.Random`).

Precedence shapes:
  chain     each task needs the one before it (no freedom at all)
  wide      few links: about half of the tasks have one predecessor, the rest none
  layered   tasks in 3 to 6 levels; each task needs 1 to 3 tasks of the level before
  assembly  several sub-assembly chains that merge into a final chain (a typical assembly line)
  random    each task needs 0 to 3 of the 6 tasks just before it

Task-time profiles (minutes per unit, one decimal):
  uniform   1.0 to 10.0
  skewed    log-normal: many short tasks, a few long ones
  bimodal   85% short (0.5 to 3), 15% long (6 to 12)
"""

from __future__ import annotations

import math
import random
from dataclasses import dataclass

from app.ga.types import Instance

SHAPES = ("chain", "wide", "layered", "assembly", "random")
TIME_PROFILES = ("uniform", "skewed", "bimodal")
MIN_TASKS = 5
MAX_TASKS = 50  # the app's limit (D2)
WORKING_TIME = 480.0  # one 8-hour shift, minutes
BREAK_TIMES = (0.0, 30.0, 40.0, 60.0)


@dataclass(frozen=True)
class GeneratedInstance:
    instance: Instance
    shape: str
    time_profile: str
    working_time_per_day: float
    break_time_per_day: float
    production_per_day: int
    seed_label: str

    @property
    def n_tasks(self) -> int:
        return len(self.instance.order)

    def to_problem_input(self, ga_settings: dict | None = None) -> dict:
        """The instance in the contract's problem_input format (contracts/problem_input.schema.json)."""
        data = {
            "title": f"Generated {self.seed_label}",
            "tasks": [
                {
                    "name": name,
                    "time": self.instance.times[name],
                    "predecessors": list(self.instance.predecessors[name]),
                }
                for name in self.instance.order
            ],
            "working_time_per_day": self.working_time_per_day,
            "break_time_per_day": self.break_time_per_day,
            "production_per_day": self.production_per_day,
        }
        if ga_settings is not None:
            data["ga_settings"] = ga_settings
        return data


def _predecessors(shape: str, n: int, rng: random.Random) -> list[list[int]]:
    preds: list[list[int]] = [[] for _ in range(n)]
    if shape == "chain":
        for i in range(1, n):
            preds[i] = [i - 1]
    elif shape == "wide":
        for i in range(1, n):
            if rng.random() < 0.5:
                preds[i] = [rng.randrange(i)]
    elif shape == "layered":
        levels = rng.randint(3, min(6, n))
        cuts = sorted(rng.sample(range(1, n), levels - 1))
        bounds = [0, *cuts, n]
        for level in range(1, levels):
            previous = list(range(bounds[level - 1], bounds[level]))
            for i in range(bounds[level], bounds[level + 1]):
                preds[i] = sorted(rng.sample(previous, min(len(previous), rng.randint(1, 3))))
    elif shape == "assembly":
        branches = rng.randint(2, max(2, min(5, n // 3)))
        final = max(1, n // 4)
        branch_tasks = n - final
        # split the first branch_tasks tasks into `branches` chains, each at least one task long
        cuts = sorted(rng.sample(range(1, branch_tasks), branches - 1)) if branch_tasks > branches else []
        bounds = [0, *cuts, branch_tasks]
        ends = []
        for b in range(len(bounds) - 1):
            for i in range(bounds[b] + 1, bounds[b + 1]):
                preds[i] = [i - 1]
            ends.append(bounds[b + 1] - 1)
        for i in range(branch_tasks, n):
            preds[i] = sorted(ends) if i == branch_tasks else [i - 1]
    elif shape == "random":
        for i in range(1, n):
            window = list(range(max(0, i - 6), i))
            preds[i] = sorted(rng.sample(window, min(len(window), rng.randint(0, 3))))
    else:
        raise ValueError(f"unknown shape {shape!r}")
    return preds


def _times(profile: str, n: int, rng: random.Random) -> list[float]:
    if profile == "uniform":
        values = [rng.uniform(1.0, 10.0) for _ in range(n)]
    elif profile == "skewed":
        values = [min(15.0, rng.lognormvariate(math.log(3.0), 0.7)) for _ in range(n)]
    elif profile == "bimodal":
        values = [rng.uniform(6.0, 12.0) if rng.random() < 0.15 else rng.uniform(0.5, 3.0) for _ in range(n)]
    else:
        raise ValueError(f"unknown time profile {profile!r}")
    return [max(0.1, round(v, 1)) for v in values]


def _production(total: float, longest: float, n: int, rng: random.Random, available: float) -> int:
    """Daily production that gives a valid cycle time: longest <= C <= total. The target number of stations
    is drawn between 2 and about n / 2, which covers tight lines (few tasks per station) and loose ones."""
    upper_stations = max(2, n // 2)
    target_stations = rng.randint(2, upper_stations) if upper_stations > 2 else 2
    target_cycle = max(longest, total / target_stations)
    production = max(1, math.floor(available / target_cycle))
    # C = available / production must stay inside [longest, total]
    while available / production < longest - 1e-9 and production > 1:
        production -= 1
    while available / production > total + 1e-9:
        production += 1
    return production


def generate(index: int, seed_set: str = "train", shape: str | None = None, n_tasks: int | None = None,
             time_profile: str | None = None) -> GeneratedInstance:
    """One instance. Unset arguments are drawn from the seeded generator."""
    rng = random.Random(f"uline-ml:{seed_set}:{index}")
    shape = shape or rng.choice(SHAPES)
    n = n_tasks or rng.randint(MIN_TASKS, MAX_TASKS)
    if not MIN_TASKS <= n <= MAX_TASKS:
        raise ValueError(f"n_tasks must be between {MIN_TASKS} and {MAX_TASKS}")
    profile = time_profile or rng.choice(TIME_PROFILES)

    preds = _predecessors(shape, n, rng)
    times = _times(profile, n, rng)
    names = [f"T{i + 1}" for i in range(n)]
    breaks = rng.choice(BREAK_TIMES)
    available = WORKING_TIME - breaks
    total = sum(times)
    longest = max(times)
    if longest * 1.0001 > available:  # never happens with the profiles above; guards future edits
        raise ValueError("a task is longer than the available time per day")
    production = _production(total, longest, n, rng, available)

    order = names[:]
    rng.shuffle(order)  # the user may type tasks in any order
    instance = Instance(
        times={names[i]: times[i] for i in range(n)},
        predecessors={names[i]: tuple(names[j] for j in preds[i]) for i in range(n)},
        cycle_time=available / production,
        order=tuple(order),
    )
    return GeneratedInstance(
        instance=instance,
        shape=shape,
        time_profile=profile,
        working_time_per_day=WORKING_TIME,
        break_time_per_day=breaks,
        production_per_day=production,
        seed_label=f"{seed_set}:{index}",
    )
