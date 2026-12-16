import { useQuery } from "@tanstack/react-query";
import { getRun } from "../api/runs.js";

const DONE = ["succeeded", "failed"];

// Polls GET /runs/{id} every 1.5 s until the run is finished (start-and-poll design).
// React Query stops polling when the page is left (no observer left).
// A failed poll shows at once (no retry with back-off); polling goes on, so the page recovers when the backend is
// back, except after a 404: that run will not appear.
export function useRun(runId) {
  return useQuery({
    queryKey: ["run", runId],
    queryFn: () => getRun(runId),
    retry: false,
    refetchInterval: (query) => {
      if (DONE.includes(query.state.data?.status)) return false;
      if (query.state.error?.status === 404) return false;
      return 1500;
    },
  });
}
