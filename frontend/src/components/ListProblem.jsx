import { GENERIC_ERROR } from "../lib/messages.js";
import Button from "./ui/Button.jsx";
import Message from "./ui/Message.jsx";

// GET /runs failed (History and Dashboard). query: useRunList().
export default function ListProblem({ query }) {
  return (
    <Message
      tone="error"
      title="Can't load your runs"
      className="max-w-2xl"
      data-testid="list-problem"
      actions={
        <Button variant="primary" disabled={query.isFetching} onClick={() => query.refetch()}>
          {query.isFetching ? "Loading..." : "Try again"}
        </Button>
      }
    >
      {query.error?.message ?? GENERIC_ERROR}
    </Message>
  );
}
