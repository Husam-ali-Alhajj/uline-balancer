"""The results pack (task A.4.6): regenerates every report table as CSV and markdown in docs/results/.
Report only, not part of the app. From backend/:

    python scripts/make_results.py                      # every table, into docs/results/
    python scripts/make_results.py --table quality,line # some tables only
    python scripts/make_results.py --quick              # small version of every table, for checking; writes
                                                        # into a temporary folder unless --out-dir is given

Tables (file names without .csv / .md):
  quality              THE REFERENCE TABLE for GA quality: 30 instances per shape and size x GA seeds 1, 2, 3,
                       default settings, against the exact optimum, N_min, LB, and the greedy start alone.
  lower_bound          N_min, LB, exact optimum and GA (same instances and runs as quality).
  line                 U-line vs straight line. Chains are exact on both sides at every size (straight line:
                       greedy packing, solve_chain_straight; U-line: dynamic programming, solve_chain); wide and
                       mixed graphs are exact up to 12 tasks (branch-and-bound) and GA-only at 50 tasks.
  agreement            The IE section 6 CP-SAT model against exact.py (research/compare_exact.py, task A.4.4).
  benchmark            The IE benchmark workbook (scripts/benchmark.py, task A.4.5), with deterministic CP-SAT.
  cp_sat_50            50-task wide and mixed graphs of a fresh instance set (seed set "C", never used in tuning),
                       against CP-SAT (the benchmark's deterministic setup): % proved, GA default settings' gap to
                       the proved optimum, or to CP-SAT's best bound where it is not proved.
  cp_sat_50_machine_dependent
                       The same instances: CP-SAT and GA runtimes, and the GA at the maximum settings (stopped by
                       the 60 s wall-clock limit, so machine-dependent).
  timing_machine_dependent
                       GA runtime, default settings, 50 tasks, one run at a time in one process. The only table
                       that depends on the machine and changes from run to run.

Every table except the two *_machine_dependent ones is byte-identical on every run: seeds are fixed, no table holds a
runtime, the GA never reaches its 60 s limit (checked: a run that does stops the script), every exact solver
proves its optimum (checked), and CP-SAT is run deterministically or only its proved optimum is used.
GA results at the maximum settings are only in cp_sat_50_machine_dependent: at 50 tasks those runs stop on the
60 s wall-clock limit, so their results depend on the machine.

Instances: scripts/ga_quality.py make_instance with seed set "" (cycle time 20, task times 1 to 20, shapes chain,
wide, mixed, input order shuffled), the same set as the earlier tables in docs/GA_DESIGN.md. The D8 regression
guard (tests/test_ga_quality_guard.py) uses a different set (B) and is not a result.

The agreement, benchmark and cp_sat_50 tables need requirements-research.txt (ortools, openpyxl).
GA and exact runs of quality, lower_bound and line use a process pool (--workers); the results do not depend on
it. The timing table always runs last, alone, in this process.
"""

from __future__ import annotations

import argparse
import csv
import io
import os
import platform
import statistics
import sys
import tempfile
import time
from collections.abc import Callable
from concurrent.futures import ProcessPoolExecutor
from dataclasses import dataclass
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))
sys.path.insert(0, str(BACKEND / "scripts"))

from ga_quality import GA_SEEDS, MODES, SHAPES, lower_bound, make_instance, n_min  # noqa: E402

from app.ga import engine  # noqa: E402
from app.ga.decoder import decode  # noqa: E402
from app.ga.exact import solve_chain, solve_chain_straight, solve_exact  # noqa: E402
from app.ga.placement import check_solution  # noqa: E402

RESULTS = BACKEND.parent / "docs" / "results"
TABLES = ("quality", "lower_bound", "line", "agreement", "benchmark", "cp_sat_50", "cp_sat_50_machine_dependent",
          "timing_machine_dependent")
EXACT_MAX_TASKS = 12  # branch-and-bound above this is too slow; chains are exact at any size
GA_TIME_LIMIT_S = 60.0  # the server's limit; never reached with the default settings (checked)
CP50_SEED_SET = "C"  # fresh: "" is the pack's set, "A" and "B" were used for tuning and the D8 guard
CP50_SHAPES = ("wide", "mixed")
CP50_SIZE = 50
CP50_MAX_POOL = 8  # GA runs at the maximum settings side by side; they hit the wall-clock limit, so load matters


@dataclass(frozen=True)
class Plan:
    sizes: tuple[int, ...]  # quality and lower_bound
    line_sizes: tuple[int, ...]
    count: int  # instances per shape and size
    timing_count: int  # 50-task instances per shape for the timing table
    timing_size: int
    agreement_sizes: tuple[int, ...]
    agreement_per_size: int
    benchmark_rows: set[str] | None  # None: all 24 rows
    cp50_count: int  # instances per shape for cp_sat_50


FULL = Plan(sizes=(8, 10, 12, 50), line_sizes=(8, 12, 50), count=30, timing_count=10, timing_size=50,
            agreement_sizes=tuple(range(3, 11)), agreement_per_size=6, benchmark_rows=None,
            cp50_count=20)
QUICK = Plan(sizes=(8, 10), line_sizes=(8,), count=3, timing_count=1, timing_size=50,
             agreement_sizes=(3, 4, 5), agreement_per_size=1, benchmark_rows={"S1_n20:tight", "S4_n20:loose"},
             cp50_count=1)


# ---------- jobs (module level, so the process pool can run them) ----------

def _ga_job(job: tuple[str, int, int, int, bool]) -> tuple[tuple[str, int, int, int, bool], int]:
    shape, n, index, seed, straight = job
    inst = make_instance(shape, n, index)
    outcome = engine.solve(inst, {}, seed=seed, time_limit_s=GA_TIME_LIMIT_S, straight=straight)
    if outcome.stop_reason == "time_limit":
        raise RuntimeError(f"GA hit the time limit on {job}: the result would depend on the machine")
    stations = [[p.name for p in s] for s in outcome.stations]
    if check_solution(inst, stations, straight):
        raise AssertionError(f"GA returned an invalid solution on {job}")
    return job, len(stations)


def _exact_job(job: tuple[str, int, int, bool]) -> tuple[tuple[str, int, int, bool], int | None]:
    """Exact optimum, or None when no exact method covers the instance (50-task wide and mixed graphs)."""
    shape, n, index, straight = job
    inst = make_instance(shape, n, index)
    if shape == "chain":
        result = solve_chain_straight(inst) if straight else solve_chain(inst)
    elif n <= EXACT_MAX_TASKS:
        result = solve_exact(inst, straight=straight)
    else:
        return job, None
    if result.status != "optimal":
        raise RuntimeError(f"exact solver hit its limit on {job}")
    return job, result.num_stations


def _cp50_ga_job(job: tuple[str, int, int, str]) -> tuple[tuple[str, int, int, str], dict]:
    shape, index, seed, mode = job
    inst = make_instance(shape, CP50_SIZE, index, CP50_SEED_SET)
    started = time.perf_counter()
    outcome = engine.solve(inst, MODES[mode], seed=seed, time_limit_s=GA_TIME_LIMIT_S)
    seconds = time.perf_counter() - started
    if mode == "default" and outcome.stop_reason == "time_limit":
        raise RuntimeError(f"GA hit the time limit on {job}: the result would depend on the machine")
    stations = [[p.name for p in s] for s in outcome.stations]
    if check_solution(inst, stations):
        raise AssertionError(f"GA returned an invalid solution on {job}")
    return job, {"stations": len(stations), "seconds": seconds, "stop": outcome.stop_reason}


class Runs:
    """GA and exact results, computed once per invocation and shared by the tables."""

    def __init__(self, workers: int) -> None:
        self.workers = workers
        self.ga: dict[tuple, int] = {}
        self.exact: dict[tuple, int | None] = {}
        self.cp50: dict | None = None

    def need(self, keys: list[tuple[str, int, int]], straight: bool) -> None:
        ga_jobs = [(*k, seed, straight) for k in keys for seed in GA_SEEDS if (*k, seed, straight) not in self.ga]
        exact_jobs = [(*k, straight) for k in keys if (*k, straight) not in self.exact]
        if not ga_jobs and not exact_jobs:
            return
        started = time.perf_counter()
        with ProcessPoolExecutor(max_workers=self.workers) as pool:
            self.exact.update(pool.map(_exact_job, exact_jobs, chunksize=4))
            self.ga.update(pool.map(_ga_job, ga_jobs, chunksize=4))
        line = "straight" if straight else "U-line"
        print(f"  {line}: {len(ga_jobs)} GA runs, {len(exact_jobs)} exact solves "
              f"({time.perf_counter() - started:.0f} s)", file=sys.stderr, flush=True)

    def counts(self, key: tuple[str, int, int], straight: bool = False) -> list[int]:
        return [self.ga[(*key, seed, straight)] for seed in GA_SEEDS]


# ---------- output ----------

def _fmt(x: float) -> str:
    return f"{x:.2f}"


def _pct(hits: int, total: int) -> str:
    return f"{hits}/{total} ({100 * hits / total:.1f}%)"


def write_table(out: Path, name: str, title: str, notes: list[str], header: list[str], rows: list[list]) -> None:
    buffer = io.StringIO()
    writer = csv.writer(buffer, lineterminator="\n")
    writer.writerow(header)
    writer.writerows(rows)
    (out / f"{name}.csv").write_bytes(buffer.getvalue().encode("utf-8"))
    lines = [f"# {title}", "", "Generated by `python scripts/make_results.py` (from `backend/`); do not edit by hand.",
             f"The same numbers as CSV: `{name}.csv`.", ""]
    lines += [f"- {note}" for note in notes] + [""]
    lines.append("| " + " | ".join(header) + " |")
    lines.append("|" + "---|" * len(header))
    lines += ["| " + " | ".join(str(c) for c in row) + " |" for row in rows]
    (out / f"{name}.md").write_bytes(("\n".join(lines) + "\n").encode("utf-8"))


# ---------- tables ----------

def _keys(plan: Plan, sizes: tuple[int, ...]) -> list[tuple[str, int, int]]:
    return [(s, n, i) for n in sizes for s in SHAPES for i in range(plan.count)]


def table_quality(plan: Plan, runs: Runs, out: Path) -> None:
    keys = _keys(plan, plan.sizes)
    runs.need(keys, straight=False)
    header = ["shape", "tasks", "instances", "GA runs", "GA = exact", "GA mean gap to exact", "GA mean gap to N_min",
              "GA mean gap to LB", "greedy alone = exact", "greedy alone mean gap to exact"]
    rows = []
    for n in plan.sizes:
        for shape in SHAPES:
            ks = [k for k in keys if k[:2] == (shape, n)]
            known = all(runs.exact[(*k, False)] is not None for k in ks)
            pairs = [(k, c) for k in ks for c in runs.counts(k)]
            greedy = {k: len(decode(make_instance(*k), engine.greedy_chromosome(make_instance(*k)))) for k in ks}
            row = [shape, n, len(ks), len(pairs)]
            if known:
                ex = {k: runs.exact[(*k, False)] for k in ks}
                row += [_pct(sum(c == ex[k] for k, c in pairs), len(pairs)),
                        _fmt(statistics.mean(c - ex[k] for k, c in pairs))]
            else:
                row += ["n/a", "n/a"]
            row += [_fmt(statistics.mean(c - n_min(make_instance(*k)) for k, c in pairs)),
                    _fmt(statistics.mean(c - lower_bound(make_instance(*k)) for k, c in pairs))]
            if known:
                row += [_pct(sum(greedy[k] == ex[k] for k in ks), len(ks)),
                        _fmt(statistics.mean(greedy[k] - ex[k] for k in ks))]
            else:
                row += ["n/a", "n/a"]
            rows.append(row)
    notes = [
        "**This is the reference table for GA quality.** Quote GA quality figures from here.",
        f"Instances: `ga_quality.make_instance(shape, n, index)` for index 0 to {plan.count - 1} (seed set \"\"); "
        "cycle time 20, task times 1 to 20, input order shuffled.",
        "GA: default settings (population 50, 100 generations, stagnation limit 30), seeds 1, 2, 3; every run "
        "passes `check_solution` and none reaches the 60 s limit.",
        "Exact optimum: branch-and-bound up to 12 tasks, dynamic programming for chains of any length; "
        "n/a = no exact optimum known (50-task wide and mixed).",
        "Gaps are in stations, averaged over runs (GA) or instances (greedy alone). LB = max(N_min, big tasks + "
        "ceil(half tasks / 2)), `ga_quality.lower_bound`.",
        "Greedy alone: the largest-task-first chromosome decoded once (the D8 baseline). The GA cannot be worse "
        "than it, by construction: it is in generation 0 and the GA returns its best-so-far solution.",
    ]
    write_table(out, "quality", "GA quality (reference table)", notes, header, rows)


def table_lower_bound(plan: Plan, runs: Runs, out: Path) -> None:
    keys = _keys(plan, plan.sizes)
    runs.need(keys, straight=False)
    header = ["shape", "tasks", "instances", "mean N_min", "mean LB", "mean exact", "mean GA", "LB > N_min",
              "exact = N_min", "exact = LB"]
    rows = []
    for n in plan.sizes:
        for shape in SHAPES:
            ks = [k for k in keys if k[:2] == (shape, n)]
            nm = {k: n_min(make_instance(*k)) for k in ks}
            lb = {k: lower_bound(make_instance(*k)) for k in ks}
            ex = {k: runs.exact[(*k, False)] for k in ks}
            known = all(v is not None for v in ex.values())
            row = [shape, n, len(ks), _fmt(statistics.mean(nm.values())), _fmt(statistics.mean(lb.values())),
                   _fmt(statistics.mean(ex.values())) if known else "n/a",
                   _fmt(statistics.mean(c for k in ks for c in runs.counts(k))),
                   _pct(sum(lb[k] > nm[k] for k in ks), len(ks))]
            row += ([_pct(sum(ex[k] == nm[k] for k in ks), len(ks)), _pct(sum(ex[k] == lb[k] for k in ks), len(ks))]
                    if known else ["n/a", "n/a"])
            rows.append(row)
    notes = [
        "Same instances and GA runs as `quality.md`. Mean GA = mean over all runs (3 seeds per instance).",
        "N_min = ceil(sum t / C) as in the IE document and the API. LB = max(N_min, big tasks + ceil(half tasks / "
        "2)), used only in reports; `tests/test_lower_bound.py` checks N_min <= LB <= exact on 300 instances.",
        "Exact: branch-and-bound up to 12 tasks, dynamic programming for chains; n/a = not known.",
    ]
    write_table(out, "lower_bound", "Lower bounds: N_min, LB, exact optimum and GA", notes, header, rows)


def table_line(plan: Plan, runs: Runs, out: Path) -> None:
    keys = _keys(plan, plan.line_sizes)
    runs.need(keys, straight=False)
    runs.need(keys, straight=True)
    header = ["shape", "tasks", "instances", "GA straight: mean stations", "GA U-line: mean stations",
              "GA: U saves >= 1 station", "exact straight: mean", "exact U-line: mean", "exact: U saves >= 1 station"]
    rows = []
    for n in plan.line_sizes:
        for shape in SHAPES:
            ks = [k for k in keys if k[:2] == (shape, n)]
            mean = {line: statistics.mean(c for k in ks for c in runs.counts(k, line)) for line in (True, False)}
            best = {line: {k: min(runs.counts(k, line)) for k in ks} for line in (True, False)}
            row = [shape, n, len(ks), _fmt(mean[True]), _fmt(mean[False]),
                   _pct(sum(best[False][k] < best[True][k] for k in ks), len(ks))]
            ex = {line: {k: runs.exact[(*k, line)] for k in ks} for line in (True, False)}
            if all(v is not None for line in ex for v in ex[line].values()):
                row += [_fmt(statistics.mean(ex[True].values())), _fmt(statistics.mean(ex[False].values())),
                        _pct(sum(ex[False][k] < ex[True][k] for k in ks), len(ks))]
            else:
                row += ["n/a", "n/a", "n/a"]
            rows.append(row)
    notes = [
        "IE formulas document section 10; report only, the API always balances a U-line. The straight line is the "
        "same code with `straight=True` (a task only after all its predecessors).",
        "Same instances as `quality.md`; GA default settings, seeds 1, 2, 3 on both lines. \"GA: U saves\" counts "
        "instances whose best U-line result over the 3 seeds is at least one station below the best straight one.",
        "Exact on both sides: chains at every size (straight line: greedy packing, `solve_chain_straight`, proved "
        "optimal in its docstring and tested against branch-and-bound; U-line: dynamic programming, "
        "`solve_chain`); wide and mixed up to 12 tasks by branch-and-bound; n/a = no exact optimum (50-task wide "
        "and mixed, GA only).",
    ]
    write_table(out, "line", "U-line vs straight line", notes, header, rows)


def table_agreement(plan: Plan, runs: Runs, out: Path) -> None:
    from research import compare_exact

    result = compare_exact.run(plan.agreement_sizes, plan.agreement_per_size)
    rows_all = result["rows"]
    if any(r["exact_status"] != "optimal" or r["model_status"] != "optimal" for r in rows_all):
        raise RuntimeError("a solver did not prove its optimum: the table would not be reproducible")
    header = ["shape", "instances", "agree (all 3 checks)", "(a) same optimal count", "(b) CP-SAT passes check_solution",
              "(c) exact.py feasible in the model", "optimal stations (min-max)", "stations filled to exactly C",
              "of which float sum above C"]
    rows = []
    for shape in [*compare_exact.SHAPES, "all"]:
        rs = rows_all if shape == "all" else [r for r in rows_all if r["shape"] == shape]
        rows.append([
            shape, len(rs), _pct(sum(r["ok"] for r in rs), len(rs)),
            _pct(sum(r["exact_stations"] == r["model_stations"] for r in rs), len(rs)),
            _pct(sum(not r["check_solution"] for r in rs), len(rs)),
            _pct(sum(r["fixed_status"] == "optimal" and r["fixed_stations"] == r["exact_stations"] for r in rs),
                 len(rs)),
            f"{min(r['exact_stations'] for r in rs)}-{max(r['exact_stations'] for r in rs)}",
            sum(r["full_stations"] for r in rs), sum(r["float_overshoots"] for r in rs),
        ])
    sizes = plan.agreement_sizes
    notes = [
        "The IE formulas document's section 6 model (unfolded U) in OR-Tools CP-SAT against the app's exact "
        "branch-and-bound (`research/compare_exact.py`); method and argument in `unfolded_u_agreement.md`.",
        f"Instances: `compare_exact.make_instance`, sizes {sizes[0]} to {sizes[-1]} tasks, "
        f"{plan.agreement_per_size} per shape and size, fixed string seeds.",
        "Only proved optima and checks are reported (CP-SAT proves every one; the script stops otherwise), so the "
        "table does not depend on which optimal solution CP-SAT returns. Solver times are not in the pack.",
        f"Mismatches: {len(result['summary']['mismatches'])}.",
    ]
    write_table(out, "agreement", "CP-SAT section 6 model vs exact.py", notes, header, rows)


def table_benchmark(plan: Plan, runs: Runs, out: Path) -> None:
    import benchmark

    result = benchmark.run(benchmark.BATCH_LIMIT, plan.benchmark_rows)
    header = ["instance", "level", "tasks", "C", "N_min", "LB", "CP-SAT stations", "CP-SAT bound", "proved optimal",
              "GA mean", "GA best", "greedy alone", "straight GA mean", "straight GA best", "source"]
    rows = []
    for r in result["rows"]:
        cp, ga, sg = r["cp_sat"], r["ga"], r["straight_ga"]
        rows.append([r["name"], r["level"], r["n"], f"{r['C']:g}", r["n_min"], r["lb"], cp["stations"], cp["bound"],
                     "yes" if cp["proved_optimal"] else "no", _fmt(ga["mean"]), ga["best"],
                     r["greedy"]["stations"], _fmt(sg["mean"]), sg["best"], r["source"]])
    rejected = "; ".join(f"{x['name']} ({x['tasks']} tasks): HTTP {x['status']}" for x in result["rejected_over_50_tasks"])
    settings = benchmark.CP_SAT_SETTINGS
    notes = [
        "**Every row is \"source pending\"** until the IE students confirm where the instances come from.",
        "**Placeholder cycle times:** the workbook sets W = 1.0, 1.25 and 1.5 x the largest task (tight, medium, "
        "loose), break 0, production 1, so C = W. Every station count depends on these placeholders.",
        "Read directly from `UALBP_benchmark_instances_with_parameters.xlsx`; C and N_min match the app on every "
        f"row (checked by the script). Rejected by the 50-task rule, not solved: {rejected}.",
        f"CP-SAT: IE section 6 model, random_seed {settings['random_seed']}, {settings['workers']} workers with "
        f"interleave_search, at most {benchmark.BATCH_LIMIT} batches (deterministic; why: `benchmark_notes.md`). "
        "\"CP-SAT bound\" equals the stations when proved optimal.",
        "GA: default settings, seeds 1, 2, 3; straight GA the same on a straight line; greedy alone = the D8 "
        "baseline. Runtimes are not in the pack (see `timing_machine_dependent.md` and `benchmark_notes.md`).",
    ]
    write_table(out, "benchmark", "IE benchmark workbook", notes, header, rows)


def _cp50(plan: Plan, runs: Runs) -> dict:
    """CP-SAT and GA (default and maximum settings) on the cp_sat_50 instances, computed once per invocation.
    The GAs run before CP-SAT, as in the benchmark, so CP-SAT's 8 threads cannot slow the GA timing."""
    if runs.cp50 is not None:
        return runs.cp50
    import benchmark

    from research.unfolded_u import solve_unfolded

    keys = [(shape, i) for shape in CP50_SHAPES for i in range(plan.cp50_count)]
    ga: dict[tuple, dict] = {}
    for mode, pool_size in (("default", runs.workers), ("max", min(runs.workers, CP50_MAX_POOL))):
        jobs = [(*k, seed, mode) for k in keys for seed in GA_SEEDS]
        started = time.perf_counter()
        with ProcessPoolExecutor(max_workers=pool_size) as pool:
            ga.update(pool.map(_cp50_ga_job, jobs))
        print(f"  cp_sat_50: {len(jobs)} GA runs at the {mode} settings ({time.perf_counter() - started:.0f} s)",
              file=sys.stderr, flush=True)
    cp = {}
    for k in keys:
        inst = make_instance(k[0], CP50_SIZE, k[1], CP50_SEED_SET)
        greedy = decode(inst, engine.greedy_chromosome(inst))
        result = solve_unfolded(inst, max_stations=len(greedy), hint=greedy, batch_limit=benchmark.BATCH_LIMIT,
                                **benchmark.CP_SAT_SETTINGS)
        if result.status not in ("optimal", "feasible") or check_solution(inst, result.stations):
            raise AssertionError(f"CP-SAT gave no valid solution on {k} ({result.status})")
        best_ga = min(ga[(*k, seed, mode)]["stations"] for seed in GA_SEEDS for mode in MODES)
        if best_ga < result.bound or len(greedy) < result.bound:
            raise AssertionError(f"a heuristic beat CP-SAT's proven bound on {k}: the model or a solver is wrong")
        cp[k] = {"stations": result.num_stations, "bound": result.bound, "proved": result.status == "optimal",
                 "seconds": result.seconds, "greedy": len(greedy), "n_min": n_min(inst), "lb": lower_bound(inst)}
    print(f"  cp_sat_50: {len(keys)} CP-SAT solves", file=sys.stderr, flush=True)
    runs.cp50 = {"keys": keys, "ga": ga, "cp": cp}
    return runs.cp50


def _cp50_quality(data: dict, shape: str, mode: str) -> list:
    """[runs, GA = optimum (proved), mean gap to optimum (proved), mean gap to bound (unproved)]."""
    ks = [k for k in data["keys"] if k[0] == shape]
    cp = data["cp"]
    pairs = [(k, data["ga"][(*k, seed, mode)]["stations"]) for k in ks for seed in GA_SEEDS]
    proved = [(k, c) for k, c in pairs if cp[k]["proved"]]
    unproved = [(k, c) for k, c in pairs if not cp[k]["proved"]]
    return [len(pairs),
            _pct(sum(c == cp[k]["stations"] for k, c in proved), len(proved)) if proved else "n/a",
            _fmt(statistics.mean(c - cp[k]["stations"] for k, c in proved)) if proved else "n/a",
            _fmt(statistics.mean(c - cp[k]["bound"] for k, c in unproved)) if unproved else "n/a"]


def _cp50_notes(plan: Plan) -> list[str]:
    import benchmark

    settings = benchmark.CP_SAT_SETTINGS
    return [
        f"Instances: `ga_quality.make_instance(shape, {CP50_SIZE}, index, \"{CP50_SEED_SET}\")` for index 0 to "
        f"{plan.cp50_count - 1}, shapes wide and mixed (cycle time 20, task times 1 to 20, input order shuffled). "
        f"Seed set \"{CP50_SEED_SET}\" was never used in tuning: set \"\" is the rest of the pack, \"A\" and \"B\" were the "
        "tuning and final sets of `ga_tune.py` and the D8 guard.",
        f"CP-SAT: IE section 6 model, the benchmark's deterministic setup (random_seed {settings['random_seed']}, "
        f"{settings['workers']} workers with interleave_search, at most {benchmark.BATCH_LIMIT} batches, M = greedy "
        "station count, greedy solution as a hint). Proved = optimum proved within that limit; otherwise its best "
        "bound is a proven lower bound on the stations of any solution.",
        "Gaps are in stations, averaged over GA runs (3 seeds per instance): to the proved optimum on proved "
        "instances, to CP-SAT's bound on the others (an upper bound on the real gap). n/a = no such instance.",
        "Every GA and CP-SAT solution passes `check_solution`; the script stops if a GA or the greedy start beats "
        "a proven bound.",
    ]


def table_cp_sat_50(plan: Plan, runs: Runs, out: Path) -> None:
    data = _cp50(plan, runs)
    cp = data["cp"]
    header = ["shape", "tasks", "instances", "CP-SAT proved", "mean N_min", "mean LB", "mean CP-SAT stations",
              "mean CP-SAT bound", "greedy alone = CP-SAT", "GA runs", "GA = proved optimum",
              "GA mean gap to proved optimum", "GA mean gap to bound (unproved)"]
    rows = []
    for shape in CP50_SHAPES:
        ks = [k for k in data["keys"] if k[0] == shape]
        rows.append([shape, CP50_SIZE, len(ks), _pct(sum(cp[k]["proved"] for k in ks), len(ks)),
                     _fmt(statistics.mean(cp[k]["n_min"] for k in ks)), _fmt(statistics.mean(cp[k]["lb"] for k in ks)),
                     _fmt(statistics.mean(cp[k]["stations"] for k in ks)),
                     _fmt(statistics.mean(cp[k]["bound"] for k in ks)),
                     _pct(sum(cp[k]["greedy"] == cp[k]["stations"] for k in ks), len(ks)),
                     *_cp50_quality(data, shape, "default")])
    notes = [*_cp50_notes(plan),
             "GA: default settings (population 50, 100 generations, stagnation limit 30), seeds 1, 2, 3; none "
             "reaches the 60 s limit (checked). The maximum settings and all runtimes: "
             "`cp_sat_50_machine_dependent.md`."]
    write_table(out, "cp_sat_50", "50-task wide and mixed graphs against CP-SAT", notes, header, rows)


def table_cp_sat_50_timing(plan: Plan, runs: Runs, out: Path) -> None:
    data = _cp50(plan, runs)
    header = ["shape", "solver", "runs", "= proved optimum", "mean gap to proved optimum",
              "mean gap to bound (unproved)", "median s", "max s", "stopped by the 60 s limit"]
    rows = []
    for shape in CP50_SHAPES:
        ks = [k for k in data["keys"] if k[0] == shape]
        secs = [data["cp"][k]["seconds"] for k in ks]
        rows.append([shape, "CP-SAT", len(ks), "", "", "", f"{statistics.median(secs):.2f}", f"{max(secs):.2f}", ""])
        for mode in MODES:
            rs = [data["ga"][(*k, seed, mode)] for k in ks for seed in GA_SEEDS]
            secs = [r["seconds"] for r in rs]
            rows.append([shape, f"GA {mode}", *_cp50_quality(data, shape, mode), f"{statistics.median(secs):.2f}",
                         f"{max(secs):.2f}", sum(r["stop"] == "time_limit" for r in rs)])
    notes = [
        "**MACHINE-DEPENDENT: these numbers change from run to run and between machines.** The GA at the maximum "
        "settings stops on the 60 s wall-clock limit, so its station counts depend on the machine too.",
        f"Machine: {platform.system()} {platform.release()}, {platform.machine()}, {os.cpu_count()} logical CPUs, "
        f"Python {platform.python_version()}.",
        *_cp50_notes(plan),
        "GA default: population 50, 100 generations, stagnation limit 30, run in a process pool of "
        f"{runs.workers}. GA max: population 500, 1000 generations, stagnation limit 1000, a pool of "
        f"{min(runs.workers, CP50_MAX_POOL)} (runs side by side, so each is a little slower than alone). CP-SAT "
        "runs one instance at a time, after all GA runs. Wall-clock seconds; CP-SAT's include building the model.",
        "CP-SAT rows: quality columns are empty (CP-SAT defines the optimum and the bound).",
    ]
    write_table(out, "cp_sat_50_machine_dependent", "50-task wide and mixed graphs against CP-SAT: runtimes and "
                "maximum settings (machine-dependent)", notes, header, rows)


def table_timing(plan: Plan, runs: Runs, out: Path) -> None:
    rows = []
    every = []
    for shape in SHAPES:
        rs = []
        for index in range(plan.timing_count):
            inst = make_instance(shape, plan.timing_size, index)
            for seed in GA_SEEDS:
                started = time.perf_counter()
                outcome = engine.solve(inst, {}, seed=seed, time_limit_s=GA_TIME_LIMIT_S)
                rs.append({"seconds": time.perf_counter() - started, "generations": outcome.generations_run,
                           "stop": outcome.stop_reason})
        every += rs
        rows.append(_timing_row(shape, rs))
    rows.append(_timing_row("all", every))
    header = ["shape", "runs", "min s", "median s", "mean s", "max s", "median generations", "ms per generation (median)",
              "stopped by stagnation", "stopped by max generations"]
    notes = [
        "**MACHINE-DEPENDENT: these numbers change from run to run and between machines.** It is the only table of "
        "the pack that is not byte-identical on a rerun.",
        f"Machine: {platform.system()} {platform.release()}, {platform.machine()}, {os.cpu_count()} logical CPUs, "
        f"Python {platform.python_version()}.",
        f"GA default settings, {plan.timing_size} tasks, `ga_quality.make_instance` indices 0 to "
        f"{plan.timing_count - 1} per shape, seeds 1, 2, 3; one run at a time in one process, after every other "
        "table (nothing else of the script running). Wall-clock time of `engine.solve`.",
        "Single runs vary by a factor of 2 to 3 on the same instance and seed (machine state); quote medians.",
    ]
    write_table(out, "timing_machine_dependent", "GA runtime (machine-dependent)", notes, header, rows)


def _timing_row(label: str, rs: list[dict]) -> list:
    secs = [r["seconds"] for r in rs]
    per_gen = [r["seconds"] / max(1, r["generations"]) * 1000 for r in rs]
    return [label, len(rs), f"{min(secs):.2f}", f"{statistics.median(secs):.2f}", f"{statistics.mean(secs):.2f}",
            f"{max(secs):.2f}", f"{statistics.median(r['generations'] for r in rs):g}", f"{statistics.median(per_gen):.1f}",
            sum(r["stop"] == "stagnation" for r in rs), sum(r["stop"] == "max_generations" for r in rs)]


BUILDERS: dict[str, Callable[[Plan, Runs, Path], None]] = {
    "quality": table_quality, "lower_bound": table_lower_bound, "line": table_line,
    "agreement": table_agreement, "benchmark": table_benchmark, "cp_sat_50": table_cp_sat_50,
    "cp_sat_50_machine_dependent": table_cp_sat_50_timing, "timing_machine_dependent": table_timing,
}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--table", help=f"comma-separated subset of: {', '.join(TABLES)} (default: all)")
    parser.add_argument("--quick", action="store_true", help="small instance counts, for checking the script")
    parser.add_argument("--out-dir", type=Path, help="default: docs/results/ (with --quick: a temporary folder)")
    parser.add_argument("--workers", type=int, default=os.cpu_count() or 1, help="process pool size")
    args = parser.parse_args()

    names = [t.strip() for t in args.table.split(",")] if args.table else list(TABLES)
    unknown = [t for t in names if t not in TABLES]
    if unknown:
        parser.error(f"unknown table(s): {', '.join(unknown)}")
    names = [t for t in TABLES if t in names]  # fixed order: timing always last
    out = args.out_dir or (Path(tempfile.mkdtemp(prefix="make_results_quick_")) if args.quick else RESULTS)
    out.mkdir(parents=True, exist_ok=True)
    plan = QUICK if args.quick else FULL
    runs = Runs(args.workers)
    for name in names:
        started = time.perf_counter()
        print(f"{name} ...", file=sys.stderr, flush=True)
        BUILDERS[name](plan, runs, out)
        print(f"{name}: {time.perf_counter() - started:.0f} s", file=sys.stderr, flush=True)
    print(f"written to {out}")


if __name__ == "__main__":
    main()
