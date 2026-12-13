"""GA entry point: the genetic algorithm loop (docs/GA_DESIGN.md sections 6 and 7).

Chromosome: a permutation of task names. Every chromosome is decoded into a feasible solution
(decoder.py), scored with compute_fitness (lower is better), and evolved with tournament selection,
order crossover, swap mutation and elitism. Generation 0 is random except one greedy chromosome (largest
task first). All randomness goes through one random.Random(seed),
so the same input and seed give the same result.
"""

from __future__ import annotations

import random
import time
from collections import OrderedDict
from collections.abc import Callable, Sequence

from .decoder import decode
from .fitness import compute_fitness
from .metrics import compute_metrics
from .operators import order_crossover, swap_mutation, tournament_select
from .placement import place_station
from .types import Instance, Placement, SolveOutcome

ProgressCallback = Callable[[int, int], None]

# Fitness cache: the most recently used chromosomes, at most this many (least recently used dropped first).
# 20,000 covers a whole default run (population 50 x 101 generations = 5,050 chromosomes) and about
# 40 generations at the largest population (500), which keeps the elites and recent offspring that
# repeat. A full cache is about 10 MB at 50 tasks (about 0.5 KB per entry). Not a GA setting: it changes
# memory and speed, never results.
FITNESS_CACHE_SIZE = 20_000

DEFAULTS = {
    "population_size": 50,
    "max_generations": 100,
    "crossover_rate": 0.8,
    "mutation_rate": 0.1,
    "elitism_count": 2,
    "tournament_size": 3,
    "stagnation_limit": 30,
}


def _settings(settings: dict) -> dict:
    merged = {key: settings.get(key) if settings.get(key) is not None else value
              for key, value in DEFAULTS.items()}
    # GA_DESIGN.md section 8: keep at least one non-elite slot so the population can change
    merged["elitism_count"] = max(0, min(int(merged["elitism_count"]),
                                         int(merged["population_size"]) - 1))
    return merged


def _score(instance: Instance, chromosome: Sequence[str], straight: bool = False) -> float:
    stations = decode(instance, chromosome, straight)
    loads = [sum(instance.times[name] for name in station) for station in stations]
    metrics = compute_metrics(instance.cycle_time, loads)
    return compute_fitness(len(stations), metrics.smoothness_index, instance.cycle_time)


def greedy_chromosome(instance: Instance) -> list[str]:
    """Largest task first (ties: input order). Decoded, this is the classic greedy: each station takes the
    largest eligible task that still fits. One such chromosome in generation 0 gives the GA a good start."""
    position = {name: i for i, name in enumerate(instance.order)}
    return sorted(instance.order, key=lambda name: (-instance.times[name], position[name]))


def _place(instance: Instance, stations: list[list[str]], straight: bool = False) -> list[list[Placement]]:
    placed_stations: list[list[Placement]] = []
    assigned: set[str] = set()
    for group in stations:
        placed = place_station(instance, group, assigned, straight)
        if placed is None:
            raise AssertionError("decoded station violates the precedence rule")
        placed_stations.append(placed)
        assigned.update(group)
    return placed_stations


def solve(
    instance: Instance,
    settings: dict,
    seed: int | None = None,
    progress: ProgressCallback | None = None,
    time_limit_s: float = 60.0,
    cache_size: int | None = FITNESS_CACHE_SIZE,
    straight: bool = False,
) -> SolveOutcome:
    """Run the GA. `cache_size` is for tests: 0 turns the cache off, None makes it unbounded.
    `straight` balances a straight line instead of a U-line (comparison scripts only; the API never sets it)."""
    started = time.perf_counter()
    used_seed = seed if seed is not None else random.randrange(2**31)
    rng = random.Random(used_seed)
    cfg = _settings(settings)
    pop_size = int(cfg["population_size"])
    max_generations = int(cfg["max_generations"])
    elitism = int(cfg["elitism_count"])
    tasks = list(instance.order)

    # Decoding is deterministic, so a chromosome's fitness can be cached (bounded LRU, see above).
    cache: OrderedDict[tuple[str, ...], float] = OrderedDict()

    def fitness_of(chromosome: list[str]) -> float:
        key = tuple(chromosome)
        if key in cache:
            cache.move_to_end(key)
            return cache[key]
        value = _score(instance, chromosome, straight)
        if cache_size != 0:
            cache[key] = value
            if cache_size is not None and len(cache) > cache_size:
                cache.popitem(last=False)
        return value

    population = [rng.sample(tasks, len(tasks)) for _ in range(pop_size)]
    population[0] = greedy_chromosome(instance)  # replaces a random one; the other draws stay the same
    fitnesses = [fitness_of(c) for c in population]

    best_index = min(range(pop_size), key=lambda i: fitnesses[i])
    best_chromosome = list(population[best_index])
    best_fitness = fitnesses[best_index]
    convergence = [(0, best_fitness, round(sum(fitnesses) / pop_size, 4))]
    if progress:
        progress(0, max_generations)

    generation = 0
    stall = 0
    stop_reason = "max_generations"
    while True:
        if time.perf_counter() - started >= time_limit_s:
            stop_reason = "time_limit"
            break
        if stall >= cfg["stagnation_limit"]:
            stop_reason = "stagnation"
            break
        if generation >= max_generations:
            stop_reason = "max_generations"
            break

        ranked = sorted(range(pop_size), key=lambda i: fitnesses[i])  # stable: ties keep order
        next_population = [list(population[i]) for i in ranked[:elitism]]
        while len(next_population) < pop_size:
            parent_a = tournament_select(population, fitnesses, cfg["tournament_size"], rng)
            parent_b = tournament_select(population, fitnesses, cfg["tournament_size"], rng)
            if rng.random() < cfg["crossover_rate"]:
                child = order_crossover(parent_a, parent_b, rng)
            else:
                child = parent_a
            next_population.append(swap_mutation(child, cfg["mutation_rate"], rng))

        population = next_population
        fitnesses = [fitness_of(c) for c in population]
        generation += 1

        gen_best = min(range(pop_size), key=lambda i: fitnesses[i])
        if fitnesses[gen_best] < best_fitness:
            best_fitness = fitnesses[gen_best]
            best_chromosome = list(population[gen_best])
            stall = 0
        else:
            stall += 1
        convergence.append((generation, best_fitness, round(sum(fitnesses) / pop_size, 4)))
        if progress:
            progress(generation, max_generations)

    return SolveOutcome(
        stations=_place(instance, decode(instance, best_chromosome, straight), straight),
        generations_run=generation,
        stop_reason=stop_reason,
        best_fitness=best_fitness,
        seed=used_seed,
        runtime_seconds=round(time.perf_counter() - started, 4),
        convergence=convergence,
    )
