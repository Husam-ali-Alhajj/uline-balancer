import { useQueries } from "@tanstack/react-query";
import { toRunModel } from "../lib/runModel.js";
import { runDetailQuery } from "./useRunDetail.js";
import { useRunList } from "./useRunList.js";

export const DASHBOARD_RUNS = 12; // the newest succeeded runs whose details the Dashboard reads

// The Dashboard's data: GET /runs, then GET /runs/{id} for the newest 12 succeeded runs (cached for good once loaded),
// each read through toRunModel. A detail that fails to load is skipped and counted in `skipped`.
// -> { list, listQuery, runs: [{ summary, model }] newest first, loadingDetails, skipped }
export function useDashboard() {
  const listQuery = useRunList();
  const list = listQuery.data ?? [];
  const summaries = list.filter((run) => run.status === "succeeded").slice(0, DASHBOARD_RUNS);
  const details = useQueries({ queries: summaries.map((run) => runDetailQuery(run.run_id)) });

  const runs = [];
  let skipped = 0;
  summaries.forEach((summary, i) => {
    const query = details[i];
    if (query.isPending) return;
    const model = query.data?.status === "succeeded" ? toRunModel(query.data) : null;
    if (model) runs.push({ summary, model });
    else skipped += 1; // failed to load, or not a usable result
  });

  return {
    list,
    listQuery,
    runs,
    loadingDetails: details.some((q) => q.isPending),
    skipped,
  };
}
