# IE benchmark workbook: results

Task A.4.5 and its follow-ups, research only. Run on 2026-12-05 on the development laptop (Windows 11,
Python 3.13.1, ortools 9.15.6755).
**The table is `benchmark.md` in the results pack** (`python scripts/make_results.py --table benchmark`, from
`backend/`); quote its figures from there. This note explains the method, the solver settings and the
follow-up checks. Converted instance files are not committed; `scripts/benchmark.py --convert DIR` regenerates
them from the workbook.

**Every row is "source pending"** until the IE students confirm where the instances come from.

**The cycle times come from placeholder working times.** The workbook sets W = 1.0, 1.25 and 1.5 × the largest
task time for the tight, medium and loose levels, with break time 0 and production 1, so C = W. In the sheet's
own words this is a placeholder, "so that C is never below the largest task", to be replaced if the IE team
agrees on other values. Every station count below depends on these placeholder cycle times.

## Input checks

- **Source:** `UALBP_benchmark_instances_with_parameters.xlsx` (repository root), read directly with openpyxl.
- **Formulas:** the Parameters sheet stores C and N_min as formulas with no cached values (the file was never
  recalculated in Excel), so the script evaluates `=(F-G)/H` and `=ROUNDUP(D/I,0)` itself. It also checks that
  each formula's text has exactly that form.
- **Match with the app:** on all 24 rows (8 instances × 3 levels), C and N_min equal the app's values, and the
  Tasks, Largest task time and Total work columns equal the task sheets. Every row passes the app's input
  validation (`ProblemInput`).
- **Not solved:** L1_n100 and L2_n100 have task sheets but no Parameters rows. One `POST /runs` each (with the
  "tight" placeholder rule) is rejected by the 50-task rule:

```
HTTP 422 {"error": {"code": "validation_error", "message": "The input is not valid.",
          "details": [{"field": "tasks", "message": "List should have at most 50 items after validation, not 100"}]}}
```

## Solver settings

- **CP-SAT:** the IE section 6 model (`research/unfolded_u.py`, checked against exact.py in
  `unfolded_u_agreement.md`).
  - **Model:** M is the greedy station count, and the greedy solution is given as a hint.
  - **Search:** `random_seed` 1, 8 workers with `interleave_search`, and at most **20 interleaved batches**
    (`max_num_deterministic_batches`). No wall-clock limit is set.
  - **Why it is deterministic:** this setup gives the same result on every run and machine. CP-SAT's normal
    parallel search is not deterministic, because its threads share solutions as they come.
  - **Why a batch limit, not a deterministic-time limit:** `max_deterministic_time` with interleaved search was
    tried first. Its work readout varies slightly between runs (60.76 to 61.10 on one row), so the search can
    stop one batch earlier or later. That changed one row's result once (M3_n50 medium: 28 in one run, 29 in
    all 8 others). A batch count has no such drift.
  - **Why 20 batches:** the hardest proved row (S2_n20 loose) needs 5 batches (23.8 units of deterministic
    time). On the 50-task rows, 20 batches are about 70 units and 13 to 16 s.
  - **Why not 1 worker:** it is also deterministic, but within 60 units it did not prove S2_n20 tight (bound
    still 6) or M2_n50 tight.
- **GA:** the default settings (population 50, at most 100 generations, stagnation limit 30), seeds 1, 2 and 3,
  with the server's 60 s limit.
- **Straight-line GA:** the same GA, settings and seeds, with the straight-line rule.
- **Greedy:** the greedy start alone (largest task first, decoded), the D8 baseline. The GA cannot be worse by
  construction.
- **Order in each row:** the two GAs run first, then CP-SAT, one at a time in one process.

**Reproducibility check:**
- **The test:** two full runs, compared with every timing field removed (`seconds`, `seconds_mean`, and the
  `deterministic_time` readout, which is a work measure, not a result).
- **The result:** the two `benchmark.json` files are identical, with 0 differences across all statuses,
  station counts, bounds and GA results. The GA is deterministic for a fixed seed.
- **The limit of this evidence:** two identical runs are evidence, not proof. The batch limit is what CP-SAT
  documents as deterministic.

## Results

The table, with every row's figures, is `benchmark.md` (generated). The two checks below are follow-ups that are
not part of the pack.

### M1_n50 loose: the one proved row the GA misses

- **The gap:** the proven optimum is 23. The GA finds 24 with the default settings on all three seeds.
- **Maximum settings** (population 500, 1000 generations, default stagnation limit 30; `research/ga_timing.py
  --m1-max`): still 24 on every seed.

| Seed | Stations | Time | Generations | Stop reason |
|---|---|---|---|---|
| 1 | 24 | 25.0 s | 155 | stagnation |
| 2 | 24 | 13.3 s | 56 | stagnation |
| 3 | 24 | 15.8 s | 72 | stagnation |

- **The optimum is reachable:** writing CP-SAT's 23-station solution as a chromosome (stations in order, each
  in its feasible task order) and decoding it gives exactly those 23 stations. The miss is a search limitation,
  not a limit of the encoding.
- **The cause:** every run stops on stagnation (30 generations without improvement) long before the
  generation limit. Its 23 stations are loaded 909 to 1039 with C = 1040, so it is a very tight packing.

### GA runtimes

- **Were the first benchmark run's GA times taken alongside CP-SAT?** No: the solvers always ran one after
  another in one process, never in parallel. But those times (0.3 to 0.7 s on 20 tasks, 1.0 to 6.0 s on 50
  tasks) are 2 to 5 times the later measurements of the same runs. The GA results were identical, so only the
  machine was slower.
  - The later measurements: two benchmark runs giving 0.1 to 0.2 s and 0.5 to 1.5 s, and the timing script
    below.
  - Laptop power or thermal state is a likely cause, but it was not measured.
- **The reference GA timing:** `research/ga_timing.py` runs only the GA, one run at a time in one process,
  with nothing else running. It times the 9 fifty-task rows × 3 seeds, and 9 generated 50-task instances from
  `scripts/ga_quality.py` (chain, wide and mixed, indices 0 to 2) × 3 seeds for comparison.

| 27 runs each | Time min | median | max | Generations min / median / max | ms per generation (median) | Stop reasons |
|---|---|---|---|---|---|---|
| Benchmark 50 tasks, U-line GA | 0.58 s | 1.09 s | 2.81 s | 30 / 66 / 100 | 17.5 | 22 stagnation, 5 max generations |
| Benchmark 50 tasks, straight GA | 0.40 s | 0.96 s | 2.69 s | 30 / 45 / 100 | 22.0 | 26 stagnation, 1 max generations |
| Generated 50 tasks, U-line GA | 0.44 s | 0.85 s | 3.76 s | 35 / 51 / 88 | 17.4 | 27 stagnation |
| Generated 50 tasks, straight GA | 0.41 s | 0.93 s | 2.63 s | 30 / 38 / 100 | 20.9 | 25 stagnation, 2 max generations |

- **Are the benchmark rows genuinely slower?** Only a little, about 25% at the median for the U-line GA, and
  only because they run more generations.
  - A generation costs the same on both: 17.5 against 17.4 ms.
  - The benchmark rows need a median of 66 generations against 51, and 5 of 27 runs reach the 100-generation
    limit against none of the generated ones.
  - In other words, the GA keeps finding improvements for longer before the 30-generation stagnation rule
    stops it.
- **The straight-line GA:** takes about the same time on both sets.
- **Noise:** a single run can still vary by a factor of 2 to 3 on the same instance and seed, so compare
  medians.
