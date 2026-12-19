# Defence notes

Notes for the oral defence. Short answers in plain words. **Every result number comes from `docs/results/`
and names its figure number in `docs/results/README.md`** ("Fig. N"). Numbers that are settings, not results,
say where they are set. Under each answer, "My words:" is left empty on purpose.

## Part 1. The modules

All GA code is in `backend/app/ga/`. It is a pure package: standard library only, no web, database or schema
code (`ga/__init__.py`). That keeps it testable and timeable on its own.

### Decoder: `ga/decoder.py`, `decode`

- **What it does.** Turns a chromosome (a priority list of all task names) into stations. It opens a station,
  then keeps adding the first task in chromosome order that is eligible under the U-line rule and still fits
  in the remaining time. When nothing more fits, it closes the station and opens the next.
- **Why this way.** Every chromosome decodes to a feasible solution. So the GA needs no repair step and no
  penalty for infeasible solutions. The rule "fill a station until no assignable task fits" comes from the IE
  formulas document (sections 5 and 9). The U-line rule itself lives only in `placement.py`.
- **Alternatives.** (1) A chromosome that assigns each task to a station directly: it can be infeasible, so
  it needs a repair step or penalties. (2) Random keys (one number per task, sorted into an order): it works
  too, but a permutation is simpler to explain and to show. (3) A different filling rule, such as "largest
  eligible task first": that is exactly what the greedy chromosome gives (see the engine), so it is already
  one member of generation 0.

### Operators: `ga/operators.py`, `tournament_select`, `order_crossover`, `swap_mutation`

- **What they do.** Tournament selection draws a few chromosomes and keeps the best. Order crossover (OX)
  keeps a slice of parent 1 in place and fills the rest in parent 2's order. Swap mutation swaps two
  positions, with probability `mutation_rate`, once per child.
- **Why this way.** All three keep the chromosome a permutation, so the decoder always gets a valid input.
  OX keeps the relative order of tasks, which is what a priority list means. Tournament selection only
  compares fitness values, so it does not care about their scale. Every random choice uses the seeded `rng`
  passed in, so runs are reproducible (`docs/GA_DESIGN.md` section 5).
- **Alternatives.** PMX or cycle crossover (also keep permutations, but keep positions rather than relative
  order); insertion or scramble mutation; roulette-wheel selection (depends on the scale of the fitness).

### Engine: `ga/engine.py`, `solve`, `greedy_chromosome`

- **What it does.** Runs the GA loop. Generation 0 is random permutations plus one greedy chromosome
  (largest task first). Each generation copies the best `elitism_count` chromosomes, then fills up with
  children (tournament, OX, swap). It stops on a time limit, on stagnation, or after `max_generations`
  (`docs/GA_DESIGN.md` section 7). It returns the best solution ever found, decoded and placed.
- **Why this way.** One `random.Random(seed)` drives everything: same input and seed, same result. The
  best-so-far solution is only replaced by a strictly better one, so a time-limit stop still returns a valid
  solution, and the result is never worse than the greedy start (decision D8). A bounded fitness cache
  (`FITNESS_CACHE_SIZE`) avoids decoding the same chromosome twice; results do not depend on its size.
- **Alternatives.** A library such as DEAP (see question 2); a steady-state GA (replace one individual at a
  time); a fully random generation 0 (the greedy seed was chosen in Sprint 2, `docs/GA_DESIGN.md` section 9,
  "Design history").

### Fitness: `ga/fitness.py`, `compute_fitness`

- **What it does.** F = N + SI / (N × C), lower is better. N = stations, SI = smoothness index, C = cycle
  time (decision D7, MASTER.md section 5).
- **Why this way.** SI is at most √(N − 1) × C, so the second term is always below 1. One station fewer
  therefore always wins, and SI only breaks ties between solutions with the same N. It is one number, so
  selection stays simple.
- **Alternatives.** N alone (many ties, so the search gets no signal between equal station counts); a
  weighted sum with tuned weights (the weights would need justifying, and a bad weight could trade a station
  for smoothness); two separate objectives (Pareto front), which is more than a Type 1 problem needs.

### Metrics: `ga/metrics.py`, `compute_metrics`

- **What it does.** Describes a finished solution: line efficiency, balance delay, total idle time,
  smoothness index, bottleneck and high-idle stations, idle-time variation and the gap to N_min.
- **Why this way.** The formulas are the IE formulas document's, written once in MASTER.md section 5, so the
  code, the report and the IE team use one definition. Metrics only describe a solution; they never steer
  the search (only the fitness does).
- **Alternatives.** Few: these are the standard line-balancing measures. The choices are only rounding (4
  decimals) and the "high idle" threshold (idle above 20% of C, `HIGH_IDLE_FRACTION`).

### Exact solver: `ga/exact.py`, `solve_exact`, `solve_chain`, `solve_chain_straight`

- **What it does.** Finds the true minimum number of stations, to measure the GA against it.
  `solve_exact` is branch-and-bound for small instances (up to about 12 tasks). `solve_chain` is dynamic
  programming for U-line chains of any length. `solve_chain_straight` is greedy packing for straight-line
  chains, proved optimal in its docstring.
- **Why this way.** Without a known optimum, "the GA is good" cannot be checked. Pure Python keeps it in the
  same rules as the GA. It is only used by tests and the research scripts, never by the API.
- **Alternatives.** A MILP or CP solver inside the app (an extra dependency in production); we use OR-Tools
  CP-SAT only in research, to check that `exact.py` agrees with the IE document's own model (question 8).

### Placement and side labels: `ga/placement.py`, `is_eligible`, `place_station`, `check_solution`

- **What it does.** `is_eligible` is the U-line rule: a task may be placed when all its predecessors, or all
  its successors, are already assigned. `place_station` orders a station's tasks and labels each one `front`
  or `back` (rule R2). `check_solution` is an independent checker: capacity, every task once, and the U-line
  precedence rule.
- **Why this way.** The rule lives in one place, so the decoder, the exact solver and the checker cannot
  disagree. Labels depend only on the precedence graph and the stations, never on input order. Rule R2
  follows the reasons in the IE document (section 8); the IE team confirmed it on 2026-11-27 (DECISIONS.md,
  "Side labels (R2)").
- **Alternatives.** Labels taken from the order the decoder placed tasks (depends on the chromosome, so the
  same stations could get different labels); the earlier rule R0 (front closure first), which was already
  order-independent but did not match the IE document's reasoning.

## Part 2. Likely questions

*The "My words:" lines below are drafted for Husam to review.*

### 1. Why a genetic algorithm?

U-line balancing (Type 1) is a hard combinatorial problem. Exact methods work on small instances but get slow
as instances grow. A GA gives a good feasible answer quickly at any size the app allows. With our decoder
every chromosome is feasible, so the GA only has to search over task orders. It was also the method the
project set out to build and explain.

My words: Finding the best line is a hard puzzle that gets slow to solve exactly as it grows. A GA tries many task orders and keeps improving the best one, and every order it tries gives a valid line.

### 2. Why your own GA and not a library?

Decision "GA implementation" (DECISIONS.md): write our own small GA, no DEAP. The decoder and the fitness are
custom anyway, and a library would add code we must still explain line by line. Our GA is a few short files
with tests, and every random choice goes through one seed.

My words: Our GA is only a few short files, and we can explain every line of it. A library would still need our own decoder and fitness, plus code we did not write and would have to defend.

### 3. Why the greedy seed, and what does it mean for "GA vs baseline"?

Generation 0 contains one greedy chromosome: largest task first, decoded with the U-line rule. It gives the GA
a good start (DECISIONS.md, "Greedy seeding"). The baseline is that same greedy solution (D8). So the GA
**cannot be worse than the baseline, by construction**: the greedy chromosome is in generation 0 and the GA
keeps its best-so-far solution. The honest claim is therefore "how much better than greedy", not "better than
greedy". On 50-task chains, greedy alone matches the exact optimum on 11 of 30 instances (mean gap 0.87
stations); the GA matches it in 69 of 90 runs (mean gap 0.23) (Fig. 2 and Fig. 5, `quality.md`). Note:
`ga/baseline.py` is implemented, and its result (stations and efficiency) is shown with each run result; the
figures above come from the same greedy solution (`engine.greedy_chromosome`) in the results script.

My words: One of the starting orders is the simple greedy one: biggest task first. The GA always keeps its best answer so far, so it can never end worse than greedy; the real question is how much better it gets.

### 4. Why this fitness function?

F = N + SI / (N × C). The second term is always below 1, so fewer stations always wins, and smoothness only
breaks ties. It is one number, so tournament selection can compare any two solutions.

My words: The score is the number of stations plus a small smoothness part that is always below 1. So one station fewer always wins, and smoothness only decides between answers with the same number of stations.

### 5. How good is the GA?

- **8 to 12 tasks:** it finds the exact optimum in 808 of 810 runs (Fig. 1, `quality.md`; the sum of the nine
  rows). The two misses are on 12-task mixed graphs (88 of 90).
- **50-task chains:** exact in 69 of 90 runs, mean gap 0.23 stations (Fig. 2).
- **50-task wide and mixed graphs:** no exact optimum is known. The mean gap to the lower bound LB is 0.47
  (wide) and 1.48 (mixed) stations (Fig. 3). That is an upper bound on the real gap, not the real gap.

All with default settings and seeds 1, 2, 3.

My words: On small problems the GA almost always finds the true best answer. On bigger ones it is usually close, and where we don't know the true best we only say how far it is at most.

### 6. Why is N_min not the target? What is LB?

N_min = ⌈Σt / C⌉ only counts total work. It ignores precedence and the fact that tasks cannot be split, so
it is often not reachable. On 50-task chains the exact optimum never equals N_min (0 of 30, Fig. 6,
`lower_bound.md`). LB = max(N_min, big tasks + ⌈half tasks / 2⌉) is a slightly stronger lower bound: two tasks
longer than C/2 cannot share a station. LB is above N_min on 2 to 12 of the 30 instances, depending on shape
and size (Fig. 6). So "gap to N_min" overstates how far the GA is from the best possible (Fig. 4); we report
the gap to the exact optimum where we know it, and to LB where we do not.

My words: N_min just divides the total work by the cycle time, so it ignores which task must come first and that tasks can't be split. LB adds one simple rule, that two long tasks can't share a station, so it is a fairer floor.

### 7. How do you know the results are correct?

Three independent checks:
1. **`check_solution`** (`ga/placement.py`) checks every solution: capacity, every task exactly once, the
   U-line rule. Every GA run in the results pack passes it (`quality.md` notes).
2. **The exact solver** gives the true optimum to compare against (Fig. 1, 2).
3. **The IE document's own model** (section 6, unfolded U) solved with CP-SAT agrees with `exact.py` on all
   288 test instances: same optimal count, CP-SAT's solution passes `check_solution`, and `exact.py`'s
   solution is feasible in the IE model (Fig. 9, `agreement.md`).

My words: Every answer goes through a separate checker for time, tasks and the U rule. We also compare with an exact solver that finds the true best, and with the IE team's own model solved by another tool, and they all agree.

### 8. Why compare with the IE document's model at all?

Our code describes the U-line one station at a time; the IE model places tasks on an unfolded line. Agreement
on 288 of 288 instances (Fig. 9) shows that the app solves the problem the IE document defines. It is shown on
small instances (3 to 10 tasks); `unfolded_u_agreement.md` gives the argument why it should hold at any size,
but larger sizes were not tested (Fig. 16).

My words: Our code builds the line station by station, while the IE model lays the tasks out on an unfolded line. Because both give the same best answers, we know we solve the problem the IE team defined.

### 9. Is there a rounding problem with decimal task times?

The app compares loads with a tiny tolerance (`EPS`). The CP-SAT model uses exact integers. In the agreement
test, 188 stations are filled to exactly C, and in 5 of them the floating-point sum is slightly above C; both
solvers handle them the same (Fig. 10, `agreement.md`).

My words: Decimals can add up to a tiny bit more than the cycle time on a computer. We allow a tiny tolerance, and the exact model, which uses whole numbers, agrees with us on those cases.

### 10. When does a U-line help compared with a straight line?

It depends on the precedence graph (exact results, Fig. 7, `line.md`):
- **Chains** gain most: the U-line saves at least one station on 12 of 30 instances at 8 tasks, 22 of 30 at
  12 tasks and 30 of 30 at 50 tasks.
- **Wide graphs** (few precedence links) gain little: 1 of 30 at 8 tasks, 0 of 30 at 12 tasks.
- **Mixed graphs** are in between: 7 of 30 at 8 tasks, 10 of 30 at 12 tasks.

At 50 tasks for wide and mixed graphs we only have GA estimates, not proofs: 3 of 30 and 25 of 30 (Fig. 8).
The reason: on a U-line a task can also go in once all its successors are done, which gives more choices;
with few precedence links the straight line already has most of those choices.

My words: On a U-line a task can also be done from the back once everything after it is done, which gives more ways to fill a station. That helps most when tasks form a long chain, and very little when tasks barely depend on each other.

### 11. Does the IE 8-task example come out right?

Yes: 5 stations on a straight line and 4 on a U-line, both proven optimal (Fig. 15, `docs/GA_DESIGN.md`
section 10; kept under test by `backend/tests/test_straight_line.py`).

My words: Yes. Our solvers give the same station counts as the IE team's worked example, for both the straight line and the U-line, and a test keeps it that way.

### 12. What about real benchmark instances?

We ran the IE benchmark workbook (Fig. 11 to 13, `benchmark.md`). Two caveats first: every row is **"source
pending"** (the IE students have not yet confirmed where the instances come from), and the cycle times are
**placeholders**. On the 19 rows that CP-SAT proved optimal, the GA's best equals the optimum on 18; the
exception is M1_n50 loose (GA best 24, optimum 23) (Fig. 12). The two 100-task sheets are rejected by the
50-task rule with HTTP 422 (Fig. 13).

My words: On the benchmark rows where the exact solver proved the best answer, the GA matches it on all but one. But the source of these instances isn't confirmed yet and the cycle times are placeholders, so we treat them carefully.

### 13. How fast is it?

On the development laptop, a 50-task run with default settings takes a median of 0.67 s (Fig. 14,
`timing_machine_dependent.md`). This depends on the machine; single runs vary by a factor of 2 to 3. The
deployed free server is much slower (see `docs/DEPLOYMENT.md`, which is not part of the results pack).

My words: On a normal laptop a full-size run is quick. On the free server it is much slower, but the page polls for the result, so the wait still works.

### 14. What are the limits?

- **Type 1 only:** we minimise stations for a given cycle time; we do not minimise the cycle time for a given
  number of stations (D1).
- **At most 50 tasks** (D2). Larger inputs are rejected with HTTP 422 (Fig. 13).
- **No special constraints:** no zoning, fixed tasks or parallel stations (D6).
- **The GA is a heuristic:** at 50 tasks it does not always find the optimum (Fig. 2), and for wide and mixed
  graphs we cannot say exactly how far it is (Fig. 3).
- **Small exact checks:** branch-and-bound only up to about 12 tasks; the CP-SAT agreement only up to 10.

My words: We only minimise stations for a given cycle time, we accept up to fifty tasks, and there are no special rules like fixed tasks or zones. The GA is a heuristic, so on big problems it is not guaranteed to find the very best answer.

### 15. Is the GA deterministic?

Yes, for a given seed. All randomness goes through one `random.Random(seed)`. The results pack relies on it:
every file except the timing table is byte-identical on a rerun (`docs/results/README.md`,
"Reproducibility"). If no seed is given, one is drawn and reported, so the run can be repeated.

My words: Yes. All the randomness comes from one seed, so the same input and the same seed always give the same answer.

### 16. Why these default GA settings?

Population 50, 100 generations, stagnation limit 30, crossover 0.8, mutation 0.1, elitism 2, tournament 3
(`docs/GA_DESIGN.md` section 6). They were kept small so a run is quick. With them the GA reaches the
optimum on almost all small instances (Fig. 1). In the 50-task timing runs, 89 of 90 stopped on stagnation
before the generation limit (Fig. 14), so on those instances more generations would rarely be used.

My words: We kept the settings small so a run is quick. On small problems they already find the best answer almost every time, and most runs stop early because they stop improving.

### 17. How do accounts and the database stay safe?

- **Only the backend talks to the database.** Row Level Security is on for every table with no policies, so
  Supabase's public roles see nothing (DECISIONS.md, "Database").
- **Sign-in tokens are checked locally** with Supabase's public keys, with a fixed algorithm list (ES256).
  A bad or expired token gets 401; it is never treated as a guest (`backend/app/auth.py`).
- **Runs belong to their owner.** Someone else's run returns 404, not 403, so its existence is not revealed.
  Guest runs are reachable only by their random id and are never listed (DECISIONS.md, "User accounts design").
- **No secrets in the repository:** the database address is set only on the server.
- **Limits:** request size, active runs and a per-client rate limit on starting runs.

My words: Only our backend can reach the database; the public keys can't read any table. Sign-in tokens are checked on our server, and you can only see or delete your own runs.

### 18. What happens when the server crashes mid-run?

- **When it starts again**, every run still marked queued or running is set to failed with the code
  `server_restarted` (`run_service.mark_stale_runs_failed`). The user sees a clear failure, not a run that
  hangs for ever.
- **GA worker processes** exit on their own when the server process dies (`services/executor.py`, checked by
  `backend/tests/test_orphan_workers.py`).
- **An unexpected error inside a run** marks that run failed with `internal_error`; the server keeps running.
- **The run is not resumed;** the user starts it again. With the same seed, they get the same result.

My words: When the server starts again, any run that was still going is marked as failed with a clear message, so nothing hangs. The user just starts it again, and with the same seed gets the same answer.

### 19. Why does a run start and then get polled, instead of one request?

Decision D5: `POST /runs` returns an id at once, and the page polls `GET /runs/{id}`. A long run cannot time
out the request, and reloading the page does not lose the run. The GA runs in a separate process, so the web
server stays responsive while it computes.

My words: Starting a run gives back an id right away, and the page then asks for the result every few seconds. A long run can't time out, and reloading the page doesn't lose it.

### 20. What would you do with more time?

Honest next steps that follow from the limits: exact optima for 50-task wide and mixed graphs (for example
with CP-SAT given more time), so Fig. 3 becomes a real gap; confirm the benchmark source and real cycle times
(Fig. 11 to 13); test the IE-model agreement on larger instances; and Type 2 or special constraints if the IE
team needs them.

My words: Find the exact best answers for the big mixed problems, so we know the real gap. We'd also confirm the benchmark source, test the IE model on bigger problems, and add special rules if the IE team needs them.
