import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getRun } from "../api/runs.js";
import { runStaleTime } from "./useRunDetail.js";
import { RUN_LIST_KEY } from "./useRunList.js";

const DONE = ["succeeded", "failed"];
const FIRST_POLL_MS = 300;
const POLL_MS = 1500;

// Polls GET /runs/{id} until the run is finished (start-and-poll design): the first poll 300 ms after the first answer,
// so a run of about a second still shows its progress once, then every 1.5 s.
// React Query stops polling when the page is left (no observer left).
// A failed poll shows at once (no retry with back-off); polling goes on, so the page recovers when the backend is
// back, except after a 404: that run will not appear.
// A succeeded run stays cached (runStaleTime). When this page sees a run finish, the History list is fetched again.
export function useRun(runId) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["run", runId],
    queryFn: () => getRun(runId),
    retry: false,
    staleTime: runStaleTime,
    refetchInterval: (query) => {
      if (DONE.includes(query.state.data?.status)) return false;
      if (query.state.error?.status === 404) return false;
      return query.state.dataUpdateCount <= 1 ? FIRST_POLL_MS : POLL_MS;
    },
  });

  const status = query.data?.status;
  const previous = useRef(status);
  useEffect(() => {
    if (DONE.includes(status) && previous.current && !DONE.includes(previous.current)) {
      queryClient.invalidateQueries({ queryKey: RUN_LIST_KEY });
    }
    previous.current = status;
  }, [status, queryClient]);

  return query;
}
