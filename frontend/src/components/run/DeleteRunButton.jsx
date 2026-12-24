import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDeleteRun, useHasHistory } from "../../hooks/useRunList.js";
import DeleteConfirm from "../DeleteConfirm.jsx";

export const RUN_DELETED_NOTICE = "Run deleted";

// Delete in the result header (docs/design/Result.dc.html): a red text button, then the same inline confirm as a
// History row. The run response has no owner field, so it shows whenever the user is signed in (hidden for guests,
// whose runs cannot be deleted); someone else's run answers 404, shown next to the button like a 409.
// After a delete: History, with a one-line notice.
export default function DeleteRunButton({ runId }) {
  const hasHistory = useHasHistory();
  const navigate = useNavigate();
  const remove = useDeleteRun();
  const [confirming, setConfirming] = useState(false);
  if (!hasHistory) return null;

  if (confirming || remove.isError) {
    return (
      <DeleteConfirm
        deleting={remove.isPending || remove.isSuccess}
        error={remove.isError ? remove.error : null}
        onDelete={() =>
          remove.mutate(runId, {
            onSuccess: () => navigate("/history", { replace: true, state: { notice: RUN_DELETED_NOTICE } }),
          })
        }
        onCancel={() => {
          setConfirming(false);
          remove.reset();
        }}
      />
    );
  }
  return (
    <button
      type="button"
      onClick={() => setConfirming(true)}
      className="btn inline-flex h-10 items-center rounded border border-transparent px-3.5 text-sm font-medium text-bad-text hover:border-[#E9C9C6]"
    >
      Delete
    </button>
  );
}
