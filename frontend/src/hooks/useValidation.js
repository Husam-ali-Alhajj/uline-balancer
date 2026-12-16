import { useEffect, useMemo, useState } from "react";
import { validateProblem } from "../api/runs.js";
import { buildRunRequest } from "../lib/buildRunRequest.js";

const DEBOUNCE_MS = 400;

// Live check of the form against the real POST /validate (docs/TRACK_B_HANDOFF.md).
// status: "waiting" (change not checked yet) | "valid" | "invalid" | "unavailable" (/validate itself failed).
// errors: the 422 details [{ field, message }]; kept while waiting so the page does not flicker on every key.
export function useValidation(form) {
  const [state, setState] = useState({ status: "waiting", instance: null, errors: [] });

  // Only a change to the request body starts a new check (the body text is the effect's key).
  const body = useMemo(() => JSON.stringify(buildRunRequest(form)), [form]);

  useEffect(() => {
    setState((s) => ({ ...s, status: "waiting", instance: null }));
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const result = await validateProblem(JSON.parse(body), { signal: controller.signal });
        if (!controller.signal.aborted) setState({ status: "valid", instance: result.instance, errors: [] });
      } catch (err) {
        if (controller.signal.aborted) return; // replaced by a newer check: not an error
        if (err.code === "validation_error") {
          setState({ status: "invalid", instance: null, errors: err.details });
        } else if (err.status === 0 || err.status >= 500) {
          setState({ status: "unavailable", instance: null, errors: [] });
        } else {
          // Any other API error (for example 413) is a problem with the input: show it in the summary.
          setState({ status: "invalid", instance: null, errors: [{ field: "", message: err.message }] });
        }
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [body]);

  return state;
}
