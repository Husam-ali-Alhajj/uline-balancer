import { useQuery } from "@tanstack/react-query";
import { getHealth } from "../api/runs.js";
import Message from "./ui/Message.jsx";

// Shows nothing while the backend answers. When it does not, shows a warning and keeps checking /health.
const CHECK_EVERY_MS = 15000;

export default function BackendStatus() {
  const health = useQuery({
    queryKey: ["health"],
    queryFn: getHealth,
    retry: false,
    refetchInterval: CHECK_EVERY_MS, // also while connected, so a stopped backend is noticed
    refetchIntervalInBackground: true,
  });

  if (!health.isError) return null;
  return (
    <Message tone="warning" title="Can't connect to the server" className="mb-6" data-testid="cannot-connect">
      Check your connection. This page keeps trying, and your input is safe.
    </Message>
  );
}
