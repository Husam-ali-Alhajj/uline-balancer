import { useQuery } from "@tanstack/react-query";
import { getHealth } from "../api/runs.js";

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
    <div role="status" className="flex items-center gap-2 px-2.5 text-[13px] font-medium text-white">
      {/* Icon from docs/design/design/States.dc.html, "Cannot reach the server". */}
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="flex-none"
      >
        <path d="M3 9a13 13 0 0 1 18 0M6 13a8 8 0 0 1 12 0M9.5 16.5a3 3 0 0 1 5 0M12 20v.5" />
        <path d="M4 4l16 16" />
      </svg>
      Backend not reachable
    </div>
  );
}
