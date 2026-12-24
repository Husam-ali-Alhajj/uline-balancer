// The inline delete confirmation (no browser dialog), used by a History row and the result header:
// "Delete this run?" Delete / Cancel, or the server's message (404, 409) with Close.
export default function DeleteConfirm({ deleting, error, onDelete, onCancel }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-3 text-[14px]" data-testid="delete-confirm">
      {error ? (
        <span role="alert" className="text-bad-text">
          {error.message ?? "The run could not be deleted."}
        </span>
      ) : (
        <span className="font-medium">Delete this run?</span>
      )}
      {!error && (
        <button
          type="button"
          disabled={deleting}
          onClick={onDelete}
          className="btn h-[34px] rounded-[5px] border border-bad bg-bad px-3 text-[14px] font-medium text-white disabled:opacity-50"
        >
          {deleting ? "Deleting..." : "Delete"}
        </button>
      )}
      <button
        type="button"
        disabled={deleting}
        onClick={onCancel}
        className="btn h-[34px] rounded-[5px] border border-[#BFCBD1] bg-white px-3 text-[14px] font-medium disabled:opacity-50"
      >
        {error ? "Close" : "Cancel"}
      </button>
    </span>
  );
}
