// API functions. Shapes are defined in ../../../contracts (JSON schemas + examples).
import { request } from "./client.js";

export const getHealth = () => request("/health"); // -> { status: "ok" }

// signal: an AbortSignal, so a newer check can cancel this one (useValidation).
export const validateProblem = (problem, { signal } = {}) =>
  request("/validate", { method: "POST", body: JSON.stringify(problem), signal });

export const createRun = (problem) =>
  request("/runs", { method: "POST", body: JSON.stringify(problem) }); // -> { run_id, status }

export const getRun = (runId) => request(`/runs/${runId}`); // -> RunStatus

export const listRuns = () => request("/runs");

export const deleteRun = (runId) => request(`/runs/${runId}`, { method: "DELETE" });
