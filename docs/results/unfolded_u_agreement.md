# Unfolded-U model (IE section 6) vs exact.py: agreement report

Task A.4.4, research only (nothing in `backend/app/` changed). Run on 2026-12-02.
**The reproducible table is `agreement.md` in the results pack** (`python scripts/make_results.py --table
agreement`); quote counts from there. This note explains the model and the argument. Raw data of the 2026-12-02
run, with its solver times: `docs/results/unfolded_u_agreement.json`.

**Result: 288 of 288 instances agree.** Both solvers prove the same optimal station count on every instance,
every CP-SAT solution passes `check_solution`, and every exact.py solution is feasible in the CP-SAT model with
the same number of stations. No mismatch was found, so there was nothing to explain (step 3).

## 1. What was compared

- **The IE team's mathematical model**, section 6 of *U-Shaped Assembly Line Balancing: Formulas and Worked
  Example*, solved with OR-Tools CP-SAT (`backend/research/unfolded_u.py`).
- **The app's own exact solver**, `backend/app/ga/exact.py` (`solve_exact`, branch-and-bound station by station
  under the U-line rule of `placement.py`).

The two describe the U-line in different ways: the IE model puts every task at a position on the unfolded line
and asks for `pₕ ≤ pᵢ` on every arc; the app opens stations one at a time and lets a task in when all its
predecessors or all its successors are already done. Agreement shows that the app solves the problem the IE
document defines.

### Section 6 constraints implemented (quoted from the IE document)

| # | IE document, section 6 | In CP-SAT |
|---|---|---|
| – | "Objective: min Σⱼ yⱼ" | `minimize(sum(y))` |
| 1 | "Each task assigned once: Σⱼ xᵢⱼ = 1 for all i" | `add_exactly_one(x[i, j] for j)` |
| 2 | "Cycle time: Σᵢ tᵢ·xᵢⱼ ≤ C·yⱼ for all j" | `sum(t[i] * x[i, j]) <= C * y[j]` |
| 3 | "Stations opened in order: yⱼ ≥ yⱼ₊₁" | `y[j] >= y[j + 1]` |
| 4 | "Position along the unfolded U: pᵢ = zᵢ·sᵢ + (1 − zᵢ)·(2M + 1 − sᵢ)" | `p[i] == s[i]` `.only_enforce_if(z[i])` and `p[i] == 2M + 1 - s[i]` `.only_enforce_if(~z[i])` |
| 5 | "Precedence: pₕ ≤ pᵢ for every arc (h, i) in A" | `p[h] <= p[i]` |
| – | "sᵢ = Σⱼ j·xᵢⱼ is the station index of task i" | `s[i] == sum(j * x[i, j])`, `s[i]` in 1..M |

**Implementation notes:**
- **Constraint 4:** the document asks for a big-M linearisation. CP-SAT's half-reified constraints
  (`OnlyEnforceIf`) express the same two cases exactly, with no product and no big-M constant.
- **M:** M = n (one task per station, in precedence order, all on the entry leg), always a valid upper bound.
- **Integer scaling:** CP-SAT needs integer coefficients, so all times and C are multiplied by the smallest 10ᵈ
  (d ≤ 6) that makes them exact integers (a `Decimal` of each value, so 0.1 becomes exactly 1, not
  0.1000000000000000055…). The capacity check in the model is therefore exact and has no tolerance.
- **Solver:** 8 workers, 30 s limit per solve (never reached).

## 2. Instances

288 random instances with fixed string seeds (stable on every machine): 6 shapes × sizes 3 to 10 tasks × 6
instances per size. The input order is shuffled.

| Shape | Precedence graph | Times, C | Optimal stations | Stations filled to exactly C |
|---|---|---|---|---|
| chain | T0 → T1 → … | integers 1..20, C = 20 | 2 to 8 | 30 |
| wide | each task: one random earlier predecessor with probability 0.5 (a forest) | integers 1..20, C = 20 | 1 to 8 | 41 |
| mixed | each task: 1 or 2 predecessors among the 5 tasks before it | integers 1..20, C = 20 | 1 to 7 | 38 |
| dense | each earlier task is a predecessor with probability 0.35 | integers 1..20, C = 20 | 2 to 7 | 39 |
| decimal | as mixed | 0.5..20.0 in steps of 0.1, C = 20 | 1 to 7 | 12 |
| tenths | as mixed | 0.1..2.8 in steps of 0.1, C = 2.8 | 2 to 8 | 28 (5 with a float sum above C) |

**Spread of optimal station counts:** 1 station 3 instances; 2: 51; 3: 61; 4: 60; 5: 58; 6: 30; 7: 20; 8: 5.

## 3. Results

Each instance gets three checks; an instance agrees only if all three pass.

| Check | Result |
|---|---|
| (a) Both solvers prove the optimum, and the optimal station counts are equal | 288 / 288 |
| (b) The CP-SAT solution passes `check_solution` (model solution is valid under the app's U-line rule) | 288 / 288 |
| (c) exact.py's stations, fixed as xᵢⱼ in the model, are feasible there with the same count (app solution is valid in the model) | 288 / 288 |

Per shape: 48 / 48 agree in every shape. Every solve ended `optimal` (no time or node limit was hit).

**Mismatches: none.** The script shrinks any failing instance to the smallest one that still fails, by removing
one task at a time and passing its predecessors on to its successors. With no failure, it had nothing to shrink.

### Does the check catch a real difference?

Yes. As a control, the model was run once with its precedence arcs removed (a deliberately wrong model, not
kept in the code). The comparison flagged 24 of the 48 dense instances, and the shrinker reduced the first one to
3 tasks (C = 20: T0 = 10; T1 = 19 after T0; T3 = 17 after T0 and T1). On that instance the station count
happened to be equal (3), but check (b) failed: "station 1 violates the U-line precedence rule". So checks (b)
and (c) catch a wrong model even when the counts agree by chance.

### Tolerance

- **How each solver checks capacity:** exact.py and `check_solution` compare float sums with
  `load <= C + EPS` (EPS = 1e-9). The CP-SAT model works in exact integers.
- **Where they could differ:** only on a station whose true load is exactly C but whose float sum comes out a
  little above it.
- **Coverage in this run:** in the solutions found, 188 stations are filled to exactly C. In 5 of them (all in
  the tenths shape, e.g. 0.1 + 2.7 = 2.8000000000000003), the float sum is above C. EPS accepts these, the
  integer model accepts them too, and the results agree.
- **Choice of C:** C = 2.8 was chosen because sums of tenths that equal 1.0 never come out above 1.0 in
  floating point (they give 1.0 or 0.9999999999999999), so C = 1.0 would not have tested this.

## 4. Why the two agree (argument)

- **Positions:** in the model a task on the entry leg (z = 1) has position s ≤ M; on the exit leg it has
  2M + 1 − s ≥ M + 1.
- **The four cases for an arc (h, i):**
  - *both entry:* `pₕ ≤ pᵢ` means sₕ ≤ sᵢ, so the predecessor is in the same or an earlier station.
  - *both exit:* it means sₕ ≥ sᵢ, so the successor is in the same or an earlier station.
  - *h entry, i exit:* always true.
  - *h exit, i entry:* impossible (an exit position is above every entry position).
- **The consequences:**
  - an entry task has all its predecessors on the entry leg, in the same or earlier stations;
  - an exit task has all its successors on the exit leg, in the same or earlier stations.
- **Matching the app's rule:** this is exactly the condition under which a station can be filled task by task
  with the U-line rule: entry tasks after their predecessors, then exit tasks after their successors. That is
  the order `place_station` builds.
- **Conclusion:** both describe the same set of feasible station assignments, so their optima must be equal.
  The experiment confirms this on 288 instances. It is an argument, not a formal proof.

## 5. Solver times

Wall time per solve on the development laptop (Windows 11, Python 3.13.1, ortools 9.15.6755, 8 CP-SAT workers).
CP-SAT time includes building the model.

| Solver | All 288: mean | median | max | 10 tasks: mean | max |
|---|---|---|---|---|---|
| CP-SAT, section 6 model | 0.029 s | 0.032 s | 0.064 s | 0.035 s | 0.064 s |
| exact.py (branch-and-bound) | 0.0004 s | 0.0002 s | 0.005 s | 0.0008 s | 0.003 s |

On instances this small, exact.py is 40 to 70 times faster (mean at 10 tasks and over all sizes). The whole run
(288 instances; per instance one exact.py solve and two CP-SAT solves, the second for check (c)) takes about 14 s. Larger sizes were not measured here.

## 6. Limits

- At most 10 tasks: the agreement is shown on small instances only. The argument in section 4 does not depend on
  size, but larger instances were not tested.
- Times are at most 6 decimals (the model refuses more); the app itself has no such limit.
- The model's entry/exit labels (zᵢ) are not compared with the app's labels (rule R2). Where both labels are
  valid, the model may pick either; the IE document says the label does not change N, E, idle time or SI.

## 7. Reproduce

From `backend/`, with `pip install -r requirements-research.txt`:

```
python -m research.compare_exact --out ../docs/results/unfolded_u_agreement.json
pytest tests/test_unfolded_u.py     # 30-instance version (slow) and 3 quick checks; skipped without ortools
```
