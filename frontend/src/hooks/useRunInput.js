import { useNavigate } from "react-router-dom";
import { resolveUnit } from "../lib/format.js";
import { formFromRequest, formFromSavedInput } from "../lib/taskForm.js";
import { useBalanceStore } from "../state/BalanceStore.jsx";

// A run's input, for Edit and Try again: the body sent from this tab, else the one the server saved (run.input).
// -> { body, unit, edit }: unit is how its times are shown, edit opens the form filled with it (undefined without one).
export function useRunInput(run) {
  const navigate = useNavigate();
  const { runInputs, runUnit, setForm } = useBalanceStore();
  const typed = runInputs[run?.run_id];
  const body = typed ?? run?.input ?? null;
  const cycleTime = body && (body.working_time_per_day - (body.break_time_per_day ?? 0)) / body.production_per_day;
  const unit = resolveUnit(runUnit(run?.run_id), cycleTime);
  const edit = body
    ? () => {
        setForm(typed ? formFromRequest(typed, unit) : formFromSavedInput(body, unit));
        navigate("/balance");
      }
    : undefined;
  return { body, unit, edit };
}
