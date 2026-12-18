import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { errorMessage } from "../../api/client.js";
import { authApi } from "../../api/endpoints.js";
import Alert from "../../components/Alert.jsx";
import DemoSignIn from "../../components/DemoSignIn.jsx";
import Field from "../../components/Field.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";

const HOME_BY_ROLE = { Participant: "/participant", Organizer: "/organizer", Admin: "/admin", Judge: "/profile" };

export default function Auth({ mode }) {
  const isRegister = mode === "register";
  const { signIn } = useAuth();
  usePageTitle(isRegister ? "Register" : "Sign In");
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ name: "", email: "", password: "", university: "", division: "A" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const startSession = (session) => {
    signIn(session);
    navigate(location.state?.from || HOME_BY_ROLE[session.user.role] || "/", { replace: true });
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const session = isRegister ? await authApi.register(form) : await authApi.login(form);
      startSession(session);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="auth-wrap">
      <form className="auth-card" onSubmit={submit}>
        <span className="eyebrow dark">{isRegister ? "JOIN THE FESTIVAL" : "WELCOME BACK"}</span>
        <h1>{isRegister ? "Register" : "Sign In"}</h1>
        <p>{isRegister ? "Create your participant account." : "Sign in with your registered email and password."}</p>
        {isRegister && (
          <>
            <Field label="Name"><input required value={form.name} onChange={set("name")} /></Field>
            <Field label="University"><input required value={form.university} onChange={set("university")} /></Field>
            <Field label="Academic division">
              <select value={form.division} onChange={set("division")}><option>A</option><option>B</option><option>C</option></select>
            </Field>
          </>
        )}
        <Field label="Email"><input type="email" required autoComplete="email" value={form.email} onChange={set("email")} /></Field>
        <Field label="Password"><input type="password" required minLength={8} autoComplete={isRegister ? "new-password" : "current-password"} value={form.password} onChange={set("password")} /></Field>
        <Alert>{error}</Alert>
        <button className="btn primary full" disabled={busy}>{busy ? "Please wait…" : isRegister ? "Register" : "Sign In"}</button>
        {!isRegister && <DemoSignIn onSession={startSession} />}
        <p className="switch-auth">
          {isRegister ? "Already registered?" : "New participant?"} <Link to={isRegister ? "/signin" : "/register"}>{isRegister ? "Sign In" : "Register"}</Link>
        </p>
      </form>
    </section>
  );
}
