# Defence notes: the ML part (AI engineer)

Notes for the oral defence of the recommendation model. They complete `docs/DEFENSE_NOTES.md`, which covers the
GA. Short answers in plain words. **Every result number comes from `results/evaluation.md`, `results/README.md`
or the model file's `meta` block** (`app/ml/artifacts/main_issue_tree.json`); settings name the file that sets
them. "My words:" under each answer is a suggestion for how to say it out loud; change it to your own words.

## Part 1. The pieces

### What the ML module does, in one sentence

After the GA has found a line balance, the model reads the result and names its **main issue**: `NONE`,
`BOTTLENECK`, `HIGH_IDLE` or `EXTRA_STATION`. A matching advice text is then shown first, above the rule-based
recommendations, which stay unchanged. It only reads the result and never changes the solution or the GA.

My words: When the GA is done, the model looks at the result and says what its biggest problem is, in one
sentence with a tip. It never changes the answer the GA found.

### Features: `app/ml/features.py`, `extract`

- **What it does.** Turns one result into 13 numbers: task count, stations, N - N_min, efficiency, the largest,
  smallest and median station utilisation, their spread, busiest minus median, the share of high-idle stations,
  a normalised smoothness index, and the largest and mean task time as a share of C.
- **Why this way.** Loads and times are divided by the cycle time, so the features do not depend on the time
  unit or the size of the line. They are computed from the same `RecommendationInput` the app already passes to
  every recommender (`app/ml/interface.py`), so training and the app see exactly the same thing.

My words: The model gets 13 numbers about the result, like efficiency and how full the busiest station is.
Everything is divided by the cycle time, so minutes or seconds give the same answer.

### Labels: `app/ml/main_issue.py`, `label`

The first rule that matches wins, so every result gets exactly one label:

1. `BOTTLENECK`: busiest station at least 95% full and at least 15 points of C above the median station.
2. `HIGH_IDLE`: balance delay of at least 10% and at least one station idle above 20% of C.
3. `EXTRA_STATION`: at least one station more than N_min.
4. Otherwise `NONE`, which therefore always means N = N_min.

The 20% limit is the project's (MASTER.md section 5). **0.95, 0.15 and 0.10 are the AI engineer's guesses**,
picked so that every class occurs in the data, until the IE students send their recommendation rules.

My words: Four simple rules decide the label. The 20% idle limit comes from the project; the other limits are my
own first guess, and the IE team will replace them.

### Model: `ml_training/train.py`, exported to JSON

- **What it is.** A scikit-learn decision tree with balanced class weights and a fixed `random_state` (0). The
  depth is chosen on a validation split that keeps the three solutions of one instance together, by macro F1:
  depth 4 was chosen (12 leaves). Depth 3 reaches a validation macro F1 of 0.9645, depth 4 reaches 0.9919, and
  deeper trees add nothing.
- **How the app runs it.** The tree is exported to a 1.8 KB JSON file and evaluated by about 40 lines of plain
  Python (`app/ml/tree_model.py`). The app needs **no ML library at run time**; `requirements.txt` is unchanged.

My words: It is a small decision tree. We train it with scikit-learn, save it as a tiny JSON file, and the app
reads it with plain Python, so the server does not need any ML library.

### Choosing and falling back: `app/ml/registry.py`

- **What it does.** The rule-based recommender is the default. With `ULINE_RECOMMENDER=model`, the tree is loaded
  once and reused. If the file is missing, broken or does not match the code (other features or classes), the app
  logs the reason (for example `JSONDecodeError`) and uses the rules. If a recommender fails during a run, the
  solver (`app/services/solver.py`) also falls back. Either way the result is never blocked (requirement ML-N3).
- **Tested.** `tests/test_ml_model.py` covers a missing file, invalid JSON, a wrong file, swapped features, a tree
  with a loop, and the logged error type.

My words: The model is switched on with one setting. If anything is wrong with it, the app quietly uses the
rules instead and writes down why, so the user always gets a result.

### Training data: `ml_training/generator.py`, `generate_data.py`

- **What it does.** Makes random but valid problems (5 to 50 tasks; five precedence shapes; three task-time
  profiles; realistic shifts and breaks). Each problem gets three solutions: the real GA, the baseline, and a
  random task order. That gives good, average and poor balances. Every solution passes `check_solution`.
- **Size.** 2,000 training instances (6,000 solutions) and a separate set of 600 test instances (1,800
  solutions) from other seeds. About 50 s and 16 s to generate on a 4-core machine.

My words: We have no real labelled data, so we generate thousands of realistic problems, solve them three ways
and label each result with the rules.

## Part 2. Likely questions

### 1. What does 99.8% accuracy mean? Is the model smart?

No. The model is trained **and** tested on labels made by the same rules, from the same features it reads. So
99.78% (1,796 of 1,800 unseen test solutions, macro F1 0.9977) only means the tree **copies the rules** well.
It does not show that the advice is right for a real line, and the model knows nothing the rules do not.
The honest comparison is in `results/evaluation.md`: always guessing the most common class gives 44.8%.

My words: It means the model copies our rules almost perfectly. It is not smarter than the rules, because the
rules are where its labels come from.

### 2. Then why have a model at all, and not just the rules?

Because the pipeline is the deliverable. Once the IE students send their rules, or an engineer labels real
cases, the same code learns them by re-running four commands (`README.md`), and the evaluation shows how well.
With expert-labelled cases, the model could learn patterns that nobody has written down as a rule. That is
where a model can beat hand-written rules; today it cannot, and we say so.

My words: Today the rules would be enough. The model is ready for the day we get better labels, from the IE
team or from real cases, and then it can learn things the rules don't say.

### 3. Why a decision tree, and not a neural network or a random forest?

- It can be printed and explained rule by rule, which matters for a recommendation and for this defence.
- The data is small and tabular (13 numbers per result); a tree fits that well.
- It runs in plain Python from a 1.8 KB file, so the backend needs no new library (MASTER.md section 9 picks
  scikit-learn for exactly this kind of small tabular model, and rules out deep learning as far too heavy).
- A random forest or boosting would not help: the tree already copies the rules almost perfectly, and those
  models are harder to explain and to run without a library.

My words: A tree is easy to explain and tiny to run, and our data is just a table of numbers. Bigger models
would be harder to explain and would not do better here.

### 4. Why is the test fair? Could the model have seen the test data?

The test instances come from a different seed set (`test`), never used in training. During training, the depth
is chosen on a validation part that keeps all three solutions of an instance together, so near-copies of one
problem never sit on both sides (`GroupShuffleSplit` in `train.py`).

My words: The test problems are completely new to the model, and when we tune it we never split one problem
between training and checking.

### 5. Where does the model go wrong?

On 4 of 1,800 test solutions, each right at a rule limit, where the tree's split is a fraction off the rule's
value (`results/evaluation.md`, "Disagreements"). Three sit at the 10% balance-delay limit (efficiency 0.899,
0.899 and 0.8988 against the rule's 0.90; the model says `NONE`, the rules `HIGH_IDLE`). The fourth, test:428
(random solution, efficiency 0.7989), sits at the 0.15 bottleneck spread limit (busiest minus median 0.15); the
model says `BOTTLENECK`, the rules `HIGH_IDLE`. On GA results it agrees on all 600. A mistake there has a mild
effect: when the model wrongly says `NONE`, its text is still true, because the tree only reaches `NONE` when
N = N_min and no station is a bottleneck.

My words: It misses 4 of 1,800 cases, all right on the edge of a limit. On the GA's own results it makes no
mistakes.

### 6. Why did you add EXTRA_STATION?

In the first version, a result with one station more than N_min and the idle time spread evenly fell through to
`NONE` ("evenly loaded, little idle time"). Right next to it, the rule-based recommender said "above the
minimum number of operators". That contradiction happened on about 12% of GA results (236 of 2,000 training and
72 of 600 test GA results). The new class covers exactly that case, and `NONE` now requires N = N_min.

My words: The old version sometimes said "no problem" while the app also warned about an extra station. We added
a class for that case, so the two messages always agree.

### 7. Why did you remove UNEVEN_WORKLOAD?

On real GA results it almost never happened: 2 of 2,000. The GA's fitness already minimises the smoothness index,
so the GA leaves little unevenness behind. The class fired mainly on the baseline and random solutions, which the
app never shows, and its advice ("swap tasks between the busiest and lightest stations") is what the GA already
did. If the IE rules define an unevenness problem the GA does leave behind, it can come back.

My words: The GA already evens out the stations, so this warning almost never showed up on real results, and its
tip was something the GA had already done.

### 8. Where do the thresholds come from? Are they right?

Only the 20% high-idle limit is the project's. The other three are our guesses, chosen so that every class occurs
in the data. We do not claim they are right for a real factory; they wait for the IE students' rules. Changing
them is one file (`main_issue.py`) plus a retrain, and a test fails until the model is retrained, so the model can
never silently go out of date.

My words: Most limits are our first guess, and we say so. When the IE team gives us theirs, we change one file and
retrain, and a test makes sure we don't forget.

### 9. Why train on generated data and not real data?

There is no labelled real data: nobody has marked real line balances with "the main problem is X". Generated
problems can be made in any number, cover every shape and size up to 50 tasks, and every one passes the app's
own input checks. Real factory data would also have to be anonymised and is never committed (MASTER.md section
11). The weakness: generated problems may not look like a real factory's, so the model's view of "typical" may
differ.

My words: There is no real labelled data, so we make our own. That lets us cover many kinds of problems, but they
may not look exactly like a real factory.

### 10. Is it reproducible?

Yes. The generator, the GA, the data split and the tree all use fixed seeds. The data, the model file and the
quality figures come out the same on every run; only the runtimes change. A teammate reproduced the training
exactly on another machine.

My words: Everything uses fixed seeds, so anyone who runs it gets the same model and the same numbers. A teammate
checked that on another machine.

### 11. Is it fast enough?

The tree takes about 0.36 µs per call and the rules 0.14 µs (`results/evaluation.md`, "Speed"; feature
extraction not included, machine dependent). The requirement is under one second (ML-N1). The model is loaded
once and reused. Next to a GA run, both are negligible.

My words: It takes less than a millionth of a second, far below the one-second limit.

### 12. Does every recommendation explain itself?

Yes (requirement ML-N4). Every recommendation has a `triggered_by` field. For the main issue it names who decided
(the model and its version, or the rules) and the feature values behind it, for example
`model main-issue-tree-v2: station_gap=1.000, efficiency=0.800, util_std=0.000`.

My words: Every tip says which numbers caused it, and whether the model or the rules decided.

### 13. Is the model on in the app?

Not yet by default; it is opt-in with `ULINE_RECOMMENDER=model`, and switching it on is the integration engineer's
decision. That keeps the API output, and the contract example built from it, unchanged until the team decides.
The model version is stored with every saved run (ML-F4), so it is always clear which recommender produced a
result.

My words: It's ready and tested, but turned on with one setting, which the team lead controls. Every saved run
records which version made its recommendations.

### 14. What did the GA parameter study show?

45 runs per setting (15 instances of 40 and 50 tasks, 3 seeds each; `results/README.md`). Only population size
showed a clear effect: 10 and 25 miss the best station count in 9 and 6 of 45 runs, while 50 (the default) and
above miss it in 0 to 2. Mutation rate and number of generations changed the result by one or two runs in 45,
which is noise, so we do not claim that 200 generations are better.

My words: A population of at least 50 clearly helps. The other settings changed the result by only one or two
runs out of 45, which is too small to say anything.

### 15. What would you do with more time?

- Put the IE students' rules in and retrain.
- Collect real or engineer-labelled cases and test the model on them; that is the only way to show the advice is
  actually useful.
- Add a class for a problem the GA does leave behind, if the IE rules define one.
- Run the parameter study on more instances and seeds, so small differences can be told apart from noise.

My words: Get real rules and real cases, so we can check the advice against what an engineer would say. And run
bigger experiments so small differences mean something.
