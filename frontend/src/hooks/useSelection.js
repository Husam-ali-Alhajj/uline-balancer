import { useCallback, useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { selectionFromParams, selectionToParams, toggle } from "../lib/selection.js";

// The one selection of the run page, kept in the URL, so a reload or a shared link shows it again. It replaces the
// history entry: Back leaves the page. Esc clears it.
export function useSelection(model) {
  const [params, setParams] = useSearchParams();
  const selection = useMemo(() => selectionFromParams(params, model), [params, model]);
  const onSelect = useCallback(
    (next) => setParams(selectionToParams(params, toggle(selection, next)), { replace: true }),
    [params, setParams, selection],
  );
  useEffect(() => {
    if (!selection) return undefined;
    const onKey = (e) => e.key === "Escape" && onSelect(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selection, onSelect]);
  return { selection, onSelect };
}
