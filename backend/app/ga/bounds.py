"""Lower bounds on the number of stations. Pure Python."""

from __future__ import annotations

import math

from .types import EPS, Instance


def n_min(inst: Instance) -> int:
    return max(1, math.ceil(sum(inst.times.values()) / inst.cycle_time - EPS))


def lower_bound(inst: Instance) -> int:
    """LB = max(N_min, n_big + ceil(n_half / 2)), a lower bound on the stations of ANY feasible solution.

    Used in the quality reports and to explain extra operators (services/whatif.py); the reported min_stations
    stays N_min as defined in the IE document.
    n_big  = tasks with t > C/2 (here t > C/2 + 2 EPS), n_half = tasks with t = C/2 (here |t - C/2| <= EPS).
    Why it is valid: a station holds tasks whose total time is at most C (+ EPS, the tolerance of the decoder,
    placement check and exact solver).
    - Two big tasks never share a station: their sum is above C + 4 EPS. So the n_big tasks need n_big stations.
    - A half task never shares a station with a big task: the sum is above C + EPS. So half tasks sit only in
      the other stations, and at most two of them fit in one (three sum to at least 3C/2 - 3 EPS, above C + EPS
      whenever C > 8 EPS). They need ceil(n_half / 2) more stations.
    - N_min = ceil(sum(t) / C) holds because the stations together must hold all the work.
    Precedence and the U-line rule only remove solutions, never add any, so a bound for this pure packing
    problem also bounds the U-line problem. Tasks just above C/2 + EPS but not above C/2 + 2 EPS are counted in
    neither group, which can only make LB smaller, never wrong. With times given to ordinary precision (such as
    0.1 minutes) the two groups are exactly t > C/2 and t = C/2.
    """
    half_c = inst.cycle_time / 2
    n_big = sum(1 for t in inst.times.values() if t > half_c + 2 * EPS)
    n_half = sum(1 for t in inst.times.values() if abs(t - half_c) <= EPS)
    return max(n_min(inst), n_big + math.ceil(n_half / 2))
