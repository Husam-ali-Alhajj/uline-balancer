import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDeleteRun, useHasHistory } from "../../hooks/useRunList.js";
import Button from "../ui/Button.jsx";

export const RUN_DELETED_NOTICE = "Run deleted";

// Delete in the result header: a red button, then an inline confirm (no browser dialog). The run response has no owner field, so it shows whenever the user is signed in (hidden for guests,
// whose runs cannot be deleted); someone else's run answers 404, shown next to the button like a 409.
// After a delete: History, with a one-line notice.
export default function DeleteRunButton({ runId }) {
  const hasHistory = useHasHistory();
  const navigate = useNavigate();
  const remove = useDeleteRun();
  const [confirming, setConfirming] = useState(false);
  if (!hasHistory) return null;

  if (!confirming && !remove.isError) {
    return (
      <Button variant="danger" onClick={() => setConfirming(true)}>
        Delete
      </Button>
    );
  }

  const deleting = remove.isPending || remove.isSuccess;
  const deleteRun = () =>
    remove.mutate(runId, {
      onSuccess: () => navigate("/history", { replace: true, state: { notice: RUN_DELETED_NOTICE } }),
    });
  const cancel = () => {
    setConfirming(false);
    remove.reset();
  };
  return (
    <span className="inline-flex flex-wrap items-center gap-3 text-[17px]" data-testid="delete-confirm">
      {remove.isError ? (
        <span role="alert" className="font-semibold text-pencil">
          {remove.error?.message ?? "The run could not be deleted."}
        </span>
      ) : (
        <>
          <span className="font-semibold">Delete this run?</span>
          <Button variant="danger" disabled={deleting} onClick={deleteRun}>
            {deleting ? "Deleting..." : "Delete"}
          </Button>
        </>
      )}
      <Button disabled={deleting} onClick={cancel}>
        {remove.isError ? "Close" : "Cancel"}
      </Button>
    </span>
  );
}
