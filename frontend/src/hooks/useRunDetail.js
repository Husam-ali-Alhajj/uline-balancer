import { useQuery } from "@tanstack/react-query";
import { getRun } from "../api/runs.js";

// A finished run never changes, so a succeeded run's details stay fresh for good (fetched once per session).
// Same query key as useRun, so the run page and this hook share one cache entry.
export const runStaleTime = (query) => (query.state.data?.status === "succeeded" ? Infinity : 0);

// GET /runs/{id} once, without polling. Also used with useQueries for several runs (Dashboard).
export const runDetailQuery = (runId) => ({
  queryKey: ["run", runId],
  queryFn: () => getRun(runId),
  enabled: Boolean(runId),
  staleTime: runStaleTime,
  retry: false,
});

// For pages that show a saved run's details (History, Dashboard).
export function useRunDetail(runId) {
  return useQuery(runDetailQuery(runId));
}
