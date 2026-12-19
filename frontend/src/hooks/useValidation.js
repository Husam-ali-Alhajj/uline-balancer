import { useEffect, useMemo, useRef, useState } from "react";
import { validateProblem } from "../api/runs.js";
import { buildRunRequest } from "../lib/buildRunRequest.js";

const DEBOUNCE_MS = 400;

// Live check of the form against the real POST /validate (docs/TRACK_B_HANDOFF.md).
// status: "waiting" (change not checked yet) | "valid" | "invalid" | "unavailable" (/validate itself failed).
// errors: the 422 details [{ field, message }]; kept while waiting so the page does not flicker on every key.
// replaceKey: changes when the whole form is replaced (Excel import). The old errors are then dropped at once,
// since they belong to a form that is gone.
export function useValidation(form, replaceKey = 0) {
  // replaceKey is stored with the result, so errors of a replaced form are never returned, not even for one render.
  const [state, setState] = useState({ status: "waiting", instance: null, errors: [], replaceKey });
  const version = useRef(0); // the newest check; an answer for an older one is ignored

  // Only a change to the request body starts a new check (the body text is the effect's key).
  const body = useMemo(() => JSON.stringify(buildRunRequest(form)), [form]);

  useEffect(() => {
    setState((s) => ({ status: "waiting", instance: null, errors: s.replaceKey === replaceKey ? s.errors : [], replaceKey }));
    const controller = new AbortController(); // aborted when the form changes again (typing or another import)
    const mine = ++version.current;
    const stale = () => controller.signal.aborted || mine !== version.current;
    const timer = setTimeout(async () => {
      try {
        const result = await validateProblem(JSON.parse(body), { signal: controller.signal });
        if (!stale()) setState({ status: "valid", instance: result.instance, errors: [], replaceKey });
      } catch (err) {
        if (stale()) return; // replaced by a newer check: not an error
        if (err.code === "validation_error") {
          setState({ status: "invalid", instance: null, errors: err.details, replaceKey });
        } else if (err.status === 0 || err.status >= 500) {
          setState({ status: "unavailable", instance: null, errors: [], replaceKey });
        } else {
          // Any other API error (for example 413) is a problem with the input: show it in the summary.
          setState({ status: "invalid", instance: null, errors: [{ field: "", message: err.message }], replaceKey });
        }
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [body, replaceKey]);

  if (state.replaceKey !== replaceKey) return { status: "waiting", instance: null, errors: [] };
  return { status: state.status, instance: state.instance, errors: state.errors };
}
