import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { OPTIONAL_FIELDS, initialForm, reserveRowIds } from "../lib/taskForm.js";

// App-level state of the Balance page, mirrored to sessionStorage (this tab only, gone when it closes):
// - form and touched: going to a run and back to /balance shows the same form;
// - runInputs: run_id -> the request body that started it (Edit input and Try again on the run page).
const STORAGE_KEY = "uline.balance";
const MAX_RUN_INPUTS = 30; // the newest ones are kept; sessionStorage is small

function load() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY));
    if (saved?.form?.tasks) {
      reserveRowIds(saved.form);
      const form = { ...OPTIONAL_FIELDS, ...saved.form }; // a form saved before workers and GA settings existed
      return { form, touched: saved.touched === true, runInputs: saved.runInputs ?? {} };
    }
  } catch {
    // unreadable: start fresh
  }
  return { form: initialForm(), touched: false, runInputs: {} };
}

const BalanceStoreContext = createContext(null);

export function BalanceStoreProvider({ children }) {
  const [state, setState] = useState(load);

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // storage full or blocked: the page still works, it just forgets on reload
    }
  }, [state]);

  // Any change marks the form as touched, so errors show from the first change on.
  const setForm = useCallback(
    (update) =>
      setState((s) => ({ ...s, touched: true, form: typeof update === "function" ? update(s.form) : update })),
    [],
  );

  const saveRunInput = useCallback(
    (runId, body) =>
      setState((s) => {
        const ids = Object.keys(s.runInputs).filter((id) => id !== runId);
        const kept = ids.slice(-(MAX_RUN_INPUTS - 1)).map((id) => [id, s.runInputs[id]]);
        return { ...s, runInputs: Object.fromEntries([...kept, [runId, body]]) };
      }),
    [],
  );

  const value = useMemo(
    () => ({ form: state.form, touched: state.touched, runInputs: state.runInputs, setForm, saveRunInput }),
    [state, setForm, saveRunInput],
  );
  return <BalanceStoreContext.Provider value={value}>{children}</BalanceStoreContext.Provider>;
}

export function useBalanceStore() {
  const store = useContext(BalanceStoreContext);
  if (!store) throw new Error("useBalanceStore must be used inside BalanceStoreProvider");
  return store;
}
