import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { createRun } from "../api/runs.js";
import { useBalanceStore } from "../state/BalanceStore.jsx";

// Starts a run with a request body: remembers the body for the run page (Edit input, Try again), then opens
// the run. mutate({ body, unit, search }): search is added to
// the run page's address (lib/recommendationRun.js originSearch). unit is what its task times were typed in, "min" by default. onRateLimited(seconds) is called on 429 rate_limited (client.js sets retryAfter, 60 s by default);
// onBusy() on 429 too_many_active_runs (the server is full; no countdown, just a short pause).
export const BUSY_PAUSE_S = 5;

export function useStartRun({ onRateLimited, onBusy } = {}) {
  const navigate = useNavigate();
  const { saveRunInput } = useBalanceStore();

  return useMutation({
    mutationFn: async ({ body, unit }) => {
      const started = await createRun(body);
      saveRunInput(started.run_id, body, unit);
      return started;
    },
    onSuccess: ({ run_id }, { search = "" }) => navigate(`/runs/${run_id}${search}`),
    onError: (err) => {
      if (err?.code === "rate_limited") onRateLimited?.(err.retryAfter);
      if (err?.code === "too_many_active_runs") onBusy?.();
    },
  });
}
