# Results pack

Every figure the report quotes comes from a file in this folder. Each number has one source: quote it from the
file named below, not from older notes. `docs/GA_DESIGN.md` sections 9 and 10 keep only the method and the
design history.

## The command

From `backend/`, with `pip install -r requirements-research.txt` (it includes `requirements-dev.txt`):

```
python scripts/make_results.py                          # every table, into docs/results/ (about 35 min)
python scripts/make_results.py --table quality,line     # some tables only
python scripts/make_results.py --quick                  # small version of every table, into a temporary folder
```

- **Tables:** `quality`, `lower_bound`, `line`, `agreement`, `benchmark`, `cp_sat_50`,
  `cp_sat_50_machine_dependent` and `timing_machine_dependent`. Each is
  written as `.csv` and `.md`; the `.md` files say how they were made and must not be edited by hand.
- **Research dependencies:** `agreement`, `benchmark` and both `cp_sat_50` tables need `ortools` and `openpyxl`
  (`requirements-research.txt`); the other tables need only the backend's own dependencies.
- **Process pool:** `--workers N` sets the pool used for the GA and exact runs. The results do not depend on it.
- **Environment of the committed files:** Python 3.13.1 on Windows 11, 24 logical CPUs, ortools 9.15.6755.
  CI runs Python 3.12 but never runs this script.

## Reproducibility

- **Byte-identical:** every file except `timing_machine_dependent.*` and `cp_sat_50_machine_dependent.*` is
  byte-identical on every run.
  - Seeds are fixed, and no table holds a runtime.
  - The GA never reaches its 60 s limit; the script stops if one does.
  - Every exact solver proves its optimum; the script stops otherwise.
  - CP-SAT is deterministic in the benchmark (fixed seed, a limit on interleaved batches, no wall clock). In the
    agreement table only its proved optima are used.
  - **Checked on 2026-12-05:** two full runs; all 10 deterministic files were byte-identical, and only the two
    timing files differed. `cp_sat_50.*` (added 2026-12-09) uses the same deterministic CP-SAT setup but has been
    generated only once so far.
- **`timing_machine_dependent.*` is machine-dependent.** It changes from run to run and between machines (the
  committed one was measured on 2026-12-05 on the development laptop, plugged in and idle). Regenerate it under the same conditions with
  `--table timing_machine_dependent`, and quote medians.
- **`cp_sat_50_machine_dependent.*` is machine-dependent** for the same reason, and its maximum-settings GA
  rows stop on the 60 s wall-clock limit, so even their station counts depend on the machine. Measured on
  2026-12-09 on the development laptop.

## Instance sets, sample sizes and seeds

| Table | Instances | Sample | Seeds |
|---|---|---|---|
| `quality`, `lower_bound` | `ga_quality.make_instance(shape, n, index)`, seed set `""`: shapes chain, wide, mixed; C = 20; task times 1 to 20; input order shuffled | 3 shapes × sizes 8, 10, 12, 50 × 30 instances = 360 instances | GA seeds 1, 2, 3 (1,080 runs) |
| `line` | the same instances | 3 shapes × sizes 8, 12, 50 × 30 = 270 instances | GA seeds 1, 2, 3 on each line (1,620 runs) |
| `agreement` | `compare_exact.make_instance`: shapes chain, wide, mixed, dense, decimal, tenths | 6 shapes × sizes 3 to 10 × 6 = 288 instances | fixed string seeds; CP-SAT proves every optimum |
| `benchmark` | `UALBP_benchmark_instances_with_parameters.xlsx` (repository root), **source pending**, placeholder cycle times | 8 instances × 3 levels = 24 rows; L1 and L2 (100 tasks) only shown to be rejected | GA seeds 1, 2, 3; CP-SAT random_seed 1, 8 workers interleaved, 20 batches |
| `cp_sat_50`, `cp_sat_50_machine_dependent` | `ga_quality.make_instance(shape, 50, index, "C")`: wide and mixed, a fresh seed set never used in tuning | 2 shapes × 20 instances = 40 instances | GA seeds 1, 2, 3 at default and maximum settings (240 runs); CP-SAT as in `benchmark` |
| `timing_machine_dependent` | `ga_quality.make_instance`, 50 tasks, indices 0 to 9 per shape | 30 instances | GA seeds 1, 2, 3 (90 runs, one at a time) |

- **What every set uses:** the GA's default settings (population 50, 100 generations, stagnation limit 30) and
  `check_solution` on every solution.
- **Exact optima:**
  - branch-and-bound up to 12 tasks;
  - dynamic programming for U-line chains of any length;
  - greedy packing for straight-line chains (proved in `solve_chain_straight`).
- **Maximum settings:** only in `cp_sat_50_machine_dependent`. At 50 tasks those runs stop on the 60 s
  wall-clock limit, so they depend on the machine.

## Figures the report may quote

1. **GA quality, 8 to 12 tasks:** how often the GA finds the exact optimum, over all 810 runs and per shape and
   size. `quality.md` (column "GA = exact"; the 810-run total is the sum of the nine rows).
2. **GA quality, 50-task chains:** GA = exact and the mean gap to the exact optimum. `quality.md`.
3. **GA quality, 50-task wide and mixed graphs:** the mean gap to LB, an upper bound on the GA's real gap (no
   exact optimum is known). `quality.md`.
4. **Gaps to N_min and to LB** for every shape and size. `quality.md`.
5. **Greedy start alone (the D8 baseline) against the exact optimum.** `quality.md`. The report must add that
   the GA cannot be worse than it, by construction.
6. **N_min, LB and the exact optimum:** their means, how often LB > N_min, exact = N_min and exact = LB.
   `lower_bound.md`.
7. **U-line vs straight line, exact:** mean stations on both lines and how often the U-line saves at least one
   station.
   - Chains: 8, 12 and 50 tasks.
   - Wide and mixed graphs: 8 and 12 tasks.

   `line.md` (exact columns).
8. **U-line vs straight line, 50-task wide and mixed graphs:** an estimate from GA results on both lines, not a
   proof. `line.md` (GA columns).
9. **The IE section 6 model agrees with exact.py:** agreement on every instance, all three checks, per shape.
   `agreement.md`.
10. **Capacity tolerance:** stations filled to exactly C, and those whose float sum is above C, all handled the
    same by both solvers. `agreement.md`.
11. **Benchmark workbook, per row:** C, N_min, LB, CP-SAT optimum or bound, GA mean and best, greedy alone, and
    straight-line GA. `benchmark.md`. Every row is "source pending", and the cycle times are placeholders.
12. **Benchmark: rows proved optimal by CP-SAT,** and where the GA's best equals the proved optimum.
    `benchmark.md` ("proved optimal", "GA best").
13. **Benchmark: the 100-task sheets are rejected by the API's 50-task rule (HTTP 422).** `benchmark.md` (notes).
14. **GA runtime, 50 tasks, default settings, one process** (machine-dependent; quote medians and name the
    machine). `timing_machine_dependent.md`.
15. **50-task wide and mixed graphs against CP-SAT** (fresh seed set "C"): how many instances CP-SAT proves
    optimal, the GA's gap to the proved optimum, and its gap to CP-SAT's best bound where it is not proved.
    `cp_sat_50.md` (default settings). The maximum settings and the runtimes of both solvers:
    `cp_sat_50_machine_dependent.md` (machine-dependent).
16. **The IE 8-task example:** 5 stations on a straight line, 4 on a U-line, both proven optimal.
    `docs/GA_DESIGN.md` section 10; kept under test by `backend/tests/test_straight_line.py`.

Supporting notes (method and follow-up checks, not tables of the pack):

17. **Section 6 model:** the constraints as implemented, and the argument for why it agrees with the U-line rule.
    `unfolded_u_agreement.md`.
18. **Benchmark solver settings:** why the CP-SAT setup is deterministic, M1_n50 loose at the maximum GA
    settings (the GA's best stays above the proved optimum), and the GA timing investigation.
    `benchmark_notes.md`. Its runtimes are machine-dependent.
19. **Design history: GA tuning (greedy seeding).** `docs/GA_DESIGN.md` section 9, "Design history". It was made
    with `scripts/ga_tune.py` on other instance sets (A and B), is not regenerated by this pack, and explains a
    decision; it is not a current result.

**Regression guard, not a result:** the D8 thresholds (GA = exact in at least 95% of 8- to 12-task runs, mean
gap at most 0.5 stations on 50-task chains) in `backend/tests/test_ga_quality_guard.py` and `docs/DECISIONS.md`.
They are deliberately set below the measured values so that seed noise does not trip them; they are not
performance figures. The guard also uses a different instance set (B) from the pack.
