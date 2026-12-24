// Mock API (MSW). Same endpoints and shapes as the real backend, built from
// contracts/examples so the frontend can be developed without the backend.
// A run goes queued -> running -> succeeded over successive polls.
// Two titles show the error states: "Failing example (mock)" ends failed, "Rate limit (mock)" answers 429.
const FAILING_TITLE = "Failing example (mock)";
const RATE_LIMIT_TITLE = "Rate limit (mock)";
const BUSY_TITLE = "Busy (mock)"; // 429 too_many_active_runs, with no Retry-After (as the real backend)
import { http, HttpResponse } from "msw";
import exampleInput from "../../../contracts/examples/six_task_input.json";
import exampleResult from "../../../contracts/examples/six_task_result.json";
import exampleStatus from "../../../contracts/examples/six_task_run_status_succeeded.json";
import { brokenRunIds, runList, savedRuns } from "./runList.js";

// Saved real runs (src/mocks/fixtures/*.json): GET /runs/{id} with a fixture's run_id returns it as saved.
const fixtures = Object.fromEntries(
  Object.values(import.meta.glob("./fixtures/*.json", { eager: true, import: "default" })).map((run) => [run.run_id, run]),
);

const runs = new Map(); // run_id -> { title, createdAt, polls }: runs started in this browser session

// A started run's status after its polls so far (the same steps as GET /runs/{id} below).
function startedStatus(run) {
  if (run.polls < 2) return "queued";
  if (run.polls < 3) return "running";
  return run.fails ? "failed" : "succeeded";
}

function errorResponse(status, code, message, details = []) {
  return HttpResponse.json({ error: { code, message, details } }, { status });
}

function summarize(problem) {
  const total = problem.tasks.reduce((sum, t) => sum + t.time, 0);
  const cycle = (problem.working_time_per_day - (problem.break_time_per_day ?? 0)) / problem.production_per_day;
  return {
    task_count: problem.tasks.length,
    total_work_content: total,
    cycle_time: cycle,
    min_stations: Math.max(1, Math.ceil(total / cycle - 1e-9)),
  };
}

function checkMinimal(problem) {
  if (!problem?.tasks?.length) {
    return errorResponse(422, "validation_error", "The input is not valid.", [
      { field: "tasks", message: "at least one task is required" },
    ]);
  }
  return null;
}

export const handlers = [
  http.get("*/health", () => HttpResponse.json({ status: "ok" })),

  http.post("*/validate", async ({ request }) => {
    const problem = await request.json();
    return checkMinimal(problem) ?? HttpResponse.json({ valid: true, instance: summarize(problem) });
  }),

  http.post("*/runs", async ({ request }) => {
    const problem = await request.json();
    const bad = checkMinimal(problem);
    if (bad) return bad;
    if (problem.title === BUSY_TITLE) {
      return errorResponse(429, "too_many_active_runs", "Too many runs in progress. Try again shortly.");
    }
    if (problem.title === RATE_LIMIT_TITLE) {
      return HttpResponse.json(
        { error: { code: "rate_limited", message: "Too many runs started. Try again in a minute.", details: [] } },
        { status: 429, headers: { "Retry-After": "42", "Access-Control-Expose-Headers": "Retry-After" } },
      );
    }
    const runId = crypto.randomUUID();
    runs.set(runId, {
      title: problem.title ?? null,
      createdAt: new Date().toISOString(),
      polls: 0,
      fails: problem.title === FAILING_TITLE,
    });
    return HttpResponse.json({ run_id: runId, status: "queued" }, { status: 202 });
  }),

  // Newest first, at most 50: the runs started in this session, then the saved mock History (runList.js).
  http.get("*/runs", () => {
    const started = [...runs.entries()].reverse().map(([runId, run]) => {
      const status = startedStatus(run);
      const succeeded = status === "succeeded";
      return {
        run_id: runId,
        title: run.title,
        status,
        created_at: run.createdAt,
        task_count: exampleInput.tasks.length,
        num_stations: succeeded ? exampleResult.solution.num_stations : null,
        efficiency: succeeded ? exampleResult.metrics.efficiency : null,
      };
    });
    return HttpResponse.json([...started, ...runList].slice(0, 50));
  }),

  http.get("*/runs/:runId", ({ params }) => {
    if (brokenRunIds.has(params.runId)) return errorResponse(500, "internal_error", "Something went wrong on the server.");
    if (fixtures[params.runId]) return HttpResponse.json(fixtures[params.runId]);
    if (savedRuns.has(params.runId)) return HttpResponse.json(savedRuns.get(params.runId));
    const run = runs.get(params.runId);
    if (!run) return errorResponse(404, "not_found", "Run not found.");
    run.polls += 1;
    const base = {
      run_id: params.runId,
      title: run.title,
      created_at: run.createdAt,
      started_at: null,
      finished_at: null,
      progress: null,
      error: null,
      // The six-task input, whatever was sent: it belongs to the result every mock run ends with.
      input: { ...exampleStatus.input, title: run.title },
      result: null,
    };
    if (run.polls === 1) return HttpResponse.json({ ...base, status: "queued" });
    if (run.polls === 2) {
      return HttpResponse.json({
        ...base,
        status: "running",
        started_at: run.createdAt,
        progress: { generation: 40, max_generations: 100 },
      });
    }
    if (run.fails) {
      return HttpResponse.json({
        ...base,
        status: "failed",
        started_at: run.createdAt,
        finished_at: new Date().toISOString(),
        progress: { generation: 40, max_generations: 100 },
        error: { code: "invalid_solution", message: "The solver produced an invalid solution." },
      });
    }
    return HttpResponse.json({
      ...base,
      status: "succeeded",
      started_at: run.createdAt,
      finished_at: new Date().toISOString(),
      progress: { generation: 100, max_generations: 100 },
      result: exampleResult,
    });
  }),

  // As the backend: 204, 409 run_in_progress while queued or running, 404 for any other id.
  http.delete("*/runs/:runId", ({ params }) => {
    const started = runs.get(params.runId);
    if (started && !["succeeded", "failed"].includes(startedStatus(started))) {
      return errorResponse(409, "run_in_progress", "A run in progress cannot be deleted.");
    }
    if (started) {
      runs.delete(params.runId);
      return new HttpResponse(null, { status: 204 });
    }
    const i = runList.findIndex((run) => run.run_id === params.runId);
    if (i < 0) return errorResponse(404, "not_found", "Run not found.");
    runList.splice(i, 1);
    savedRuns.delete(params.runId);
    return new HttpResponse(null, { status: 204 });
  }),
];
