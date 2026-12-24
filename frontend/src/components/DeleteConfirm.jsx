import Button from "./ui/Button.jsx";
import Grow from "./ui/Grow.jsx";

// The inline delete confirmation (no browser dialog), on a History row and on the result page:
// "Delete this run?" Delete / Cancel, or the server's message (404, 409) with Close.
// origin: where the Delete button was, seen from here.
export default function DeleteConfirm({ deleting, error, onDelete, onCancel, origin = "0 0" }) {
  return (
    <Grow as="span" origin={origin} className="inline-flex flex-wrap items-center gap-3 font-serif text-[17px] leading-6" data-testid="delete-confirm">
      {error ? (
        <span role="alert" className="font-semibold text-pencil">
          {error.message ?? "The run could not be deleted."}
        </span>
      ) : (
        <>
          <span className="font-semibold">Delete this run?</span>
          <Button variant="danger" disabled={deleting} onClick={onDelete}>
            {deleting ? "Deleting..." : "Delete"}
          </Button>
        </>
      )}
      <Button disabled={deleting} onClick={onCancel}>
        {error ? "Close" : "Cancel"}
      </Button>
    </Grow>
  );
}
