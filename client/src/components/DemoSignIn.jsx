import { useEffect, useState } from "react";
import { errorMessage } from "../api/client.js";
import { authApi } from "../api/endpoints.js";
import Alert from "./Alert.jsx";

/**
 * One-click demo sign-in. Lists the accounts the server offers (none unless the
 * server's DEMO_LOGIN switch is on) and signs in as soon as one is chosen.
 */
export default function DemoSignIn({ onSession }) {
  const [accounts, setAccounts] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    authApi.demoAccounts().then((d) => setAccounts(d.accounts)).catch(() => setAccounts([]));
  }, []);

  if (!accounts.length) return null;

  const choose = async (e) => {
    const account = e.target.value;
    if (!account) return;
    setBusy(true);
    setError("");
    try {
      onSession(await authApi.demoLogin(account));
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <div className="demo-signin">
      <div className="divider"><span>or</span></div>
      <label className="field">
        <span>Quick sign-in for reviewers</span>
        <select defaultValue="" onChange={choose} disabled={busy}>
          <option value="">{busy ? "Signing in…" : "Choose an account…"}</option>
          {accounts.map((a) => <option key={a.key} value={a.key}>{a.label} — {a.email}</option>)}
        </select>
      </label>
      <Alert>{error}</Alert>
    </div>
  );
}
