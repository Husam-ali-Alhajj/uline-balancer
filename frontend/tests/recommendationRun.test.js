// node --test (npm test); no test library. The expected bodies are in fixtures/, and backend/tests/test_advice_requests.py
// sends the same files to POST /validate, so what the builders make is known to pass the backend's checks.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { changeRequest, inputChangeRequest, originChange, originRows, originSearch, readOrigin, splitRequest } from "../src/lib/recommendationRun.js";

const load = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const input = () => load("../../contracts/examples/six_task_input.json");
const fixture = (name) => load(`fixtures/${name}.json`);
const byName = (body) => Object.fromEntries(body.tasks.map((t) => [t.name, t]));

test("split: names, times and precedence", () => {
  // C (5 min) comes after A; D and E wait for C
  const body = input();
  const split = splitRequest(body, { task: "C", times: [2.5, 2.5] });
  assert.deepEqual(split.tasks.map((t) => t.name), ["A", "B", "Ca", "Cb", "D", "E", "F"]);
  const tasks = byName(split);
  assert.deepEqual(tasks.Ca, { name: "Ca", time: 2.5, predecessors: ["A"] });
  assert.deepEqual(tasks.Cb, { name: "Cb", time: 2.5, predecessors: ["Ca"] });
  assert.deepEqual(tasks.D.predecessors, ["B", "Cb"]);
  assert.deepEqual(tasks.E.predecessors, ["Cb"]);
  assert.deepEqual(tasks.B, byName(body).B);
  assert.deepEqual(split, fixture("split_c"));
  assert.deepEqual(body, input(), "the original body is not changed");
});

test("split: the first and the last task", () => {
  const first = byName(splitRequest(input(), { task: "A", times: [2, 2] }));
  assert.deepEqual([first.Aa.predecessors, first.Ab.predecessors, first.B.predecessors], [[], ["Aa"], ["Ab"]]);
  const last = byName(splitRequest(input(), { task: "F", times: [2, 2] }));
  assert.deepEqual([last.Fa.predecessors, last.Fb.predecessors], [["D", "E"], ["Fa"]]);
});

test("split: names that are taken or too long", () => {
  const long = "x".repeat(40);
  const body = {
    ...input(),
    tasks: [
      { name: "C", time: 5, predecessors: [] },
      { name: "Ca", time: 4, predecessors: ["C"] },
      { name: long, time: 6, predecessors: ["Ca"] },
    ],
  };
  const taken = splitRequest(body, { task: "C", times: [2.5, 2.5] });
  assert.deepEqual(taken.tasks.map((t) => t.name), ["Ca2", "Cb2", "Ca", long]);
  assert.deepEqual(byName(taken).Ca.predecessors, ["Cb2"]);
  const cut = splitRequest(body, { task: long, times: [3, 3] });
  assert.deepEqual(cut.tasks.slice(2).map((t) => t.name), [`${"x".repeat(39)}a`, `${"x".repeat(39)}b`]);
  assert.deepEqual(taken, fixture("split_taken_name"));
});

test("split: nothing without the backend's data", () => {
  assert.equal(splitRequest(input(), null), null);
  assert.equal(splitRequest(input(), { task: "Z", times: [1, 1] }), null);
  assert.equal(splitRequest(null, { task: "C", times: [1, 1] }), null);
});

test("change: only the value of the row", () => {
  const row = { changed: "working_time", working_time: 528, production: 60 };
  assert.deepEqual(changeRequest(input(), row), { ...input(), working_time_per_day: 528 });
  assert.deepEqual(changeRequest(input(), row), fixture("working_time_528"));
  const units = { changed: "production", working_time: 480, production: 54 };
  assert.deepEqual(changeRequest(input(), units), { ...input(), production_per_day: 54 });
  assert.deepEqual(changeRequest(input(), units), fixture("production_54"));
  assert.equal(changeRequest(input(), { changed: "now", working_time: 480, production: 60 }), null);
});

test("input change: only the fields of the change", () => {
  const body = { ...input(), ga_settings: { seed: 7, population_size: 50 } };
  assert.deepEqual(inputChangeRequest(body, { change: { break_time_per_day: 0 } }), { ...body, break_time_per_day: 0 });
  assert.deepEqual(inputChangeRequest(body, { change: { production_per_day: 54 } }), { ...body, production_per_day: 54 });
  assert.deepEqual(inputChangeRequest(input(), { change: { production_per_day: 54 } }), fixture("production_54"));
  const ga = { population_size: 100, max_generations: 200, stagnation_limit: 60 };
  assert.deepEqual(inputChangeRequest(body, { change: { ga_settings: ga } }), { ...body, ga_settings: { seed: 7, ...ga } });
  const { ga_settings: _, ...plain } = input();
  assert.deepEqual(inputChangeRequest(plain, { change: { ga_settings: ga } }), fixture("stronger_ga"));
  assert.equal(inputChangeRequest(body, null), null);
  assert.equal(inputChangeRequest(body, { task: "C", times: [1, 1] }), null);
  assert.equal(inputChangeRequest(null, { change: { production_per_day: 54 } }), null);
});

test("origin: kept in the address", () => {
  const params = new URLSearchParams(originSearch("run-1", "SPLIT_TASK"));
  assert.deepEqual(readOrigin(params, "run-2"), { runId: "run-1", code: "SPLIT_TASK" });
  assert.equal(readOrigin(params, "run-1"), null, "a run is not compared with itself");
  assert.equal(readOrigin(new URLSearchParams(), "run-2"), null);
});

const side = (operators, efficiency, idle) => ({
  model: { operators: Array(operators).fill({}), metrics: { efficiency, balance_delay: 1 - efficiency, total_idle_time: idle } },
});

test("comparison: the better value, or none on a tie", () => {
  const better = (a, b) => Object.fromEntries(originRows([a, b], "min").map((r) => [r.label, r.better]));
  assert.deepEqual(better(side(20, 0.83, 54), side(16, 0.86, 41)),
    { Operators: "b", Efficiency: "b", "Balance delay": "b", "Total idle time": "b" });
  assert.deepEqual(better(side(3, 0.96, 1), side(3, 0.87, 3.4)),
    { Operators: null, Efficiency: "a", "Balance delay": "a", "Total idle time": "a" });
});

test("comparison: what was changed", () => {
  assert.equal(originChange(input(), fixture("working_time_528")), "Working time 480 to 528 min per day.");
  assert.equal(originChange(input(), fixture("production_54")), "Production 60 to 54 units per day.");
  assert.equal(originChange({ ...input(), break_time_per_day: 40 }, { ...input(), break_time_per_day: 30 }), "Breaks 40 to 30 min per day.");
  const ga = (population_size) => ({ ...input(), ga_settings: { population_size } });
  assert.equal(originChange(ga(50), ga(100)), "Stronger GA settings: population 50 to 100.");
  assert.equal(originChange(input(), fixture("split_c"), { task: "C" }), "Task C split into two parts.");
});
