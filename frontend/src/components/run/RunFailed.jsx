import { useLocation } from "react-router-dom";
import { useCountdown } from "../../hooks/useCountdown.js";
import { useRunInput } from "../../hooks/useRunInput.js";
import { BUSY_PAUSE_S, useStartRun } from "../../hooks/useStartRun.js";
import { errorText } from "../../lib/messages.js";
import EmptyLine from "../line/EmptyLine.jsx";
import StartProblem from "../StartProblem.jsx";
import Button from "../ui/Button.jsx";
import Message from "../ui/Message.jsx";
import { WaitingLine } from "./RunProgress.jsx";

// "The run failed" (docs/design-v2/screens/06-states): the reason in plain words, its code only under Details, then Edit and
// Try again with the run's saved input. The page is the one of the running run: the empty floor stays, the message comes
// where the progress was. title: the run's title with its state.
export default function RunFailed({ run, title }) {
  const { body, unit, edit } = useRunInput(run);
  const { search } = useLocation(); // "from" of a recommendation run is kept for the next try
  const [waitSeconds, startWait] = useCountdown();
  const [busySeconds, startBusy] = useCountdown(); // 429 too_many_active_runs: a short pause, no countdown
  const retry = useStartRun({ onRateLimited: startWait, onBusy: () => startBusy(BUSY_PAUSE_S) });

  return (
    <WaitingLine title={title} line={<EmptyLine />}>
      <div className="flex flex-col gap-4">
      <Message
        tone="error"
        title="The run failed"
        data-testid="run-failed"
        details={
          run?.error?.code && (
            <>
              Code: <span className="font-bold">{run.error.code}</span>
            </>
          )
        }
        actions={
          body ? (
            <>
              <Button
                variant="primary"
                disabled={retry.isPending || waitSeconds > 0 || busySeconds > 0}
                onClick={() => retry.mutate({ body, unit, search })}
              >
                {retry.isPending ? "Starting..." : waitSeconds > 0 ? `Try again in ${waitSeconds} s` : "Try again"}
              </Button>
              <Button onClick={edit}>Edit</Button>
            </>
          ) : (
            <Button to="/balance">Balance a line</Button>
          )
        }
      >
        {errorText(run?.error)}
        {body ? " Your input is saved with this run." : ""}
      </Message>
      <StartProblem waitSeconds={waitSeconds} error={retry.isError ? retry.error : null} tasks={body?.tasks} />
      </div>
    </WaitingLine>
  );
}
