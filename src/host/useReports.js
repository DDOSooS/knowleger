import { useEffect, useState } from "react";
import { request } from "../lib/api.js";

// The reports index (newest first). Reloads when `refreshKey` changes, for example
// when a game ends and adds a report.
export function useReports(token, refreshKey) {
  const [state, setState] = useState({ reports: null, error: "" });
  useEffect(() => {
    let cancelled = false;
    request("host/reports", { token })
      .then(({ reports }) => !cancelled && setState({ reports, error: "" }))
      .catch((err) => !cancelled && setState((s) => ({ ...s, error: err.message })));
    return () => {
      cancelled = true;
    };
  }, [token, refreshKey]);
  return [state, setState];
}
