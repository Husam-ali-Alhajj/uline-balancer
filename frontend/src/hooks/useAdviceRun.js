import { useState } from "react";
import { changeRequest, inputChangeRequest, originSearch, splitRequest } from "../lib/recommendationRun.js";
import { MAX_TASKS } from "../lib/taskForm.js";
import { useExampleRun } from "./useExampleRun.js";
import { useRunInput } from "./useRunInput.js";

// Starts a new run with a recommendation's change, from the same input Edit uses, and opens it. The new run's address
// remembers this run (lib/recommendationRun.js), so its page can compare the two. For ResultRecommendations.
export function useAdviceRun(run) {
  const { body, unit } = useRunInput(run);
  const status = useExampleRun(); // the click, the 429 pauses and the problem to show, under the recommendation's code
  const [row, setRow] = useState(null); // the row of the what-if table that was clicked

  const start = (rec, changed) => {
    if (changed) status.start(rec.code, changed, { unit, search: originSearch(run.run_id, rec.code) });
  };
  // The one button of a recommendation, or null: { label, body }. Older results have no data for it. A split adds a task,
  // so a line that is already at the limit cannot be split.
  const action = (rec) => {
    const split = rec.code === "SPLIT_TASK" && body?.tasks.length < MAX_TASKS ? splitRequest(body, rec.data) : null;
    if (split) return { label: "Run with the split", body: split };
    const changed = inputChangeRequest(body, rec.data);
    return changed && { label: rec.code === "RERUN_STRONGER" ? "Run with stronger settings" : "Run with this change", body: changed };
  };
  const isStarting = (rec) => status.pending && status.source === rec.code;
  return {
    status,
    disabled: status.disabled,
    isStarting,
    // The props of WhatIfTable that add its buttons.
    table: (rec) =>
      body
        ? {
            onRun: (next) => {
              setRow(next);
              start(rec, changeRequest(body, next));
            },
            running: isStarting(rec) ? row : null,
            disabled: status.disabled,
          }
        : {},
    action,
    run: (rec) => start(rec, action(rec)?.body),
  };
}
