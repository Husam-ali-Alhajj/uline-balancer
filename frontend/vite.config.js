import { rmSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// Production build without the mock API: the MSW worker (public/mockServiceWorker.js, needed by `npm run dev` with
// VITE_USE_MOCKS=true) is removed from dist/, so a deployed site cannot register it.
function dropMockWorker(enabled) {
  let outDir;
  return {
    name: "drop-mock-worker",
    apply: "build",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      if (enabled) rmSync(resolve(outDir, "mockServiceWorker.js"), { force: true });
    },
  };
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const mocks = env.VITE_USE_MOCKS === "true";
  // A build that talks to the real API must know where it is: fail here rather than ship a site that cannot connect.
  if (command === "build" && !mocks && !env.VITE_API_URL) {
    throw new Error("VITE_API_URL is not set: set it to the backend URL (see .env.example) before building.");
  }
  return {
    plugins: [react(), dropMockWorker(!mocks)],
    server: {
      port: 5173,
      // allow importing the example JSON from ../contracts (used by the mock API)
      fs: { allow: [".."] },
    },
  };
});
