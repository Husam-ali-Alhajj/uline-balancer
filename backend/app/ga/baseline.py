"""Baseline heuristic (requirement AI-F6, decision D8): the greedy start alone, without the GA.

Largest task first (engine.greedy_chromosome), decoded with the U-line decoder: each station takes the
largest eligible task that still fits. It is the "greedy alone" column of docs/results/benchmark.md and
shows how much the GA adds over a simple method.
"""

from __future__ import annotations

from .decoder import decode
from .engine import greedy_chromosome
from .types import Instance

NAME = "Largest task first"  # the baseline's name in a run result (BaselineInfo.name)


def solve_baseline(instance: Instance) -> list[list[str]]:
    return decode(instance, greedy_chromosome(instance))
