import { useState } from "react";
import { userApi } from "../../api/endpoints.js";
import Alert from "../../components/Alert.jsx";
import Field from "../../components/Field.jsx";
import PageHeader from "../../components/PageHeader.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useAction } from "../../hooks/useResource.js";

export default function Profile() {
  const { user, saveUser } = useAuth();
  const [form, setForm] = useState({ name: user.name, university: user.university || "" });
  const { message, busy, run } = useAction();
  const canEdit = user.role === "Participant";

  const save = (e) => {
    e.preventDefault();
    run(async () => saveUser((await userApi.updateProfile(form)).user), "Profile saved.");
  };

  return (
    <section className="page narrow">
      <PageHeader eyebrow="ACCOUNT" title="My Profile">{canEdit ? "Update your name and university." : "Your account details."}</PageHeader>
      <form className="panel form-panel" onSubmit={save}>
        <Field label="Name"><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required disabled={!canEdit} /></Field>
        <Field label="Email"><input value={user.email} disabled /></Field>
        <Field label="University"><input value={form.university} onChange={(e) => setForm({ ...form, university: e.target.value })} required disabled={!canEdit} /></Field>
        <Field label="Academic division"><input value={user.division || "—"} disabled /></Field>
        <Field label="Role"><input value={user.role} disabled /></Field>
        <Alert type={message.type}>{message.text}</Alert>
        {canEdit && <button className="btn primary" disabled={busy}>Save</button>}
      </form>
    </section>
  );
}
