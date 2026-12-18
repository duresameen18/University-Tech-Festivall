import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "../api/client.js";

/**
 * Loads data on mount (and when `deps` change) and exposes reload().
 * Every view fetches fresh data, so outcomes are current on refresh.
 */
export function useResource(loader, deps = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(loader, deps);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setData(await load());
      setError("");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [load]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, error, loading, reload };
}

/**
 * Runs an action, reporting success or failure messages; returns true on success.
 * `successText` may be a string or a function of the action's result.
 */
export function useAction() {
  const [message, setMessage] = useState({ type: "", text: "" });
  const [busy, setBusy] = useState(false);

  const run = useCallback(async (action, successText) => {
    setBusy(true);
    setMessage({ type: "", text: "" });
    try {
      const result = await action();
      const text = typeof successText === "function" ? successText(result) : successText;
      if (text) setMessage({ type: "success", text });
      return true;
    } catch (err) {
      setMessage({ type: "error", text: errorMessage(err) });
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  return { message, busy, run, clear: () => setMessage({ type: "", text: "" }) };
}
