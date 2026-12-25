import { compareRuns } from "./compare.js";

// A new run from a recommendation (hooks/useAdviceRun.js). Pure: no React, no fetch.
// body: a POST /runs body (contracts/problem_input.schema.json); it is never changed, a new one is returned.

export const MAX_NAME = 40; // contracts/problem_input.schema.json, a task's name

// The body with one row of the what-if table: only that row's value changes. null when the row changes nothing.
export function changeRequest(body, row) {
  if (row?.changed === "working_time") return { ...body, working_time_per_day: row.working_time };
  if (row?.changed === "production") return { ...body, production_per_day: row.production };
  return null;
}

// The body with data.change of BREAK_TIME, TARGET_OPERATORS, MAX_PRODUCTION or RERUN_STRONGER: the input fields to replace.
// The GA settings that are not in the change stay as they are. null without a change (older results).
export function inputChangeRequest(body, data) {
  if (!body || !data?.change) return null;
  const { ga_settings: ga, ...fields } = data.change;
  return { ...body, ...fields, ...(ga && { ga_settings: { ...body.ga_settings, ...ga } }) };
}

// The body with one task as two in a chain. data: SPLIT_TASK's { task, times: [first, second] }. The first part keeps the
// predecessors; every task that waited for the original waits for the second part. null when the task is not in the body.
export function splitRequest(body, data) {
  const tasks = body?.tasks ?? [];
  if (data?.times?.length !== 2 || !tasks.some((task) => task.name === data.task)) return null;
  const [first, second] = partNames(data.task, new Set(tasks.map((task) => task.name)));
  const [firstTime, secondTime] = data.times;
  return {
    ...body,
    tasks: tasks.flatMap((task) => {
      if (task.name === data.task) {
        return [
          { ...task, name: first, time: firstTime, predecessors: [...(task.predecessors ?? [])] },
          { ...task, name: second, time: secondTime, predecessors: [first] },
        ];
      }
      return [{ ...task, predecessors: (task.predecessors ?? []).map((name) => (name === data.task ? second : name)) }];
    }),
  };
}

// "T9" -> ["T9a", "T9b"]. When one of them is taken: "T9a2", "T9b2", and so on. A long name is cut to fit the limit.
function partNames(name, taken) {
  for (let n = 1; ; n += 1) {
    const names = ["a", "b"].map((letter) => {
      const end = n === 1 ? letter : `${letter}${n}`;
      return name.slice(0, MAX_NAME - end.length) + end;
    });
    if (!names.some((part) => taken.has(part))) return names;
  }
}

// Where a run came from, kept in its address: /runs/<new>?from=<original run>&advice=<recommendation code>.
export const originSearch = (runId, code) => `?${new URLSearchParams({ from: runId, advice: code })}`;

export function readOrigin(params, runId) {
  const from = params.get("from");
  return from && from !== runId ? { runId: from, code: params.get("advice") } : null;
}

// The rows of "Compared with the original run": { label, a, b, differs, change, better }. better: "a" (the original),
// "b" (the new run) or null when both show the same value. sides: [{ model, input }, { model, input }].
const LOWER_IS_BETTER = { Operators: true, Efficiency: false, "Balance delay": true, "Total idle time": true };

export function originRows(sides, unit) {
  const compared = compareRuns(sides, unit);
  const rows = [compared.operators, compared.efficiency, ...compared.results];
  const value = {
    Operators: (model) => model.operators.length,
    Efficiency: (model) => model.metrics.efficiency,
    "Balance delay": (model) => model.metrics.balance_delay,
    "Total idle time": (model) => model.metrics.total_idle_time,
  };
  return Object.entries(LOWER_IS_BETTER).map(([label, lower]) => {
    const row = rows.find((r) => r.label === label);
    const [a, b] = sides.map(({ model }) => value[label](model));
    return { ...row, better: row.differs ? (a < b === lower ? "a" : "b") : null };
  });
}

// What was changed, from the two runs' saved inputs: "Working time 480 to 576 min".
export function originChange(before, after, splitData) {
  if (before?.working_time_per_day !== after?.working_time_per_day) {
    return `Working time ${before?.working_time_per_day} to ${after?.working_time_per_day} min per day.`;
  }
  if (before?.production_per_day !== after?.production_per_day) {
    return `Production ${before?.production_per_day} to ${after?.production_per_day} units per day.`;
  }
  const [breakBefore, breakAfter] = [before?.break_time_per_day ?? 0, after?.break_time_per_day ?? 0];
  if (breakBefore !== breakAfter) return `Breaks ${breakBefore} to ${breakAfter} min per day.`;
  const [gaBefore, gaAfter] = [before?.ga_settings, after?.ga_settings];
  if (gaBefore && gaAfter && gaBefore.population_size !== gaAfter.population_size) {
    return `Stronger GA settings: population ${gaBefore.population_size} to ${gaAfter.population_size}.`;
  }
  return splitData ? `Task ${splitData.task} split into two parts.` : null;
}
