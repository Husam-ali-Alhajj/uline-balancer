import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { deleteRun, listRuns } from "../api/runs.js";
import { useAuth } from "../auth/useAuth.js";

export const RUN_LIST_KEY = ["runs"];

// The mock API has no sign-in, so in mock mode History shows the mock list to everyone (to work on the page offline).
const MOCKS = import.meta.env.VITE_USE_MOCKS === "true";

// True when this visitor has a History: signed in, or the mock API.
export function useHasHistory() {
  const { user } = useAuth();
  return MOCKS || Boolean(user);
}

const IN_PROGRESS = ["queued", "running"];
const LIST_POLL_MS = 3000;

// GET /runs: the caller's runs, newest first, at most 50 (contracts/examples/run_list.json). A guest gets [], so the
// list is not asked for at all without History. While a run is queued or running, the list is fetched again every
// 3 s, so its row turns Completed or Failed without a reload.
export function useRunList() {
  const hasHistory = useHasHistory();
  return useQuery({
    queryKey: RUN_LIST_KEY,
    queryFn: listRuns,
    enabled: hasHistory,
    retry: false,
    refetchInterval: (query) =>
      query.state.data?.some((run) => IN_PROGRESS.includes(run.status)) ? LIST_POLL_MS : false,
  });
}

// DELETE /runs/{id}: on success the run's cached details go and the list is fetched again.
// 404 (not yours or already gone) and 409 run_in_progress come back as the mutation's error.
export function useDeleteRun() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (runId) => deleteRun(runId),
    onSuccess: (_, runId) => {
      queryClient.removeQueries({ queryKey: ["run", runId] });
      return queryClient.invalidateQueries({ queryKey: RUN_LIST_KEY });
    },
  });
}
