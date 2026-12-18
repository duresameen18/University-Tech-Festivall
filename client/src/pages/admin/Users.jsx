import { Search } from "lucide-react";
import { useState } from "react";
import { userApi } from "../../api/endpoints.js";
import Alert from "../../components/Alert.jsx";
import Field from "../../components/Field.jsx";
import PageHeader from "../../components/PageHeader.jsx";
import { useAction, useResource } from "../../hooks/useResource.js";

const EMPTY = { name: "", email: "", password: "", role: "Organizer" };

/** Create organizer and judge accounts; search all users. */
export default function Users() {
  const [filters, setFilters] = useState({ q: "", role: "" });
  const { data, reload } = useResource(() => userApi.list(filters), [filters.q, filters.role]);
  const { message, busy, run } = useAction();
  const [form, setForm] = useState(EMPTY);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const create = async (e) => {
    e.preventDefault();
    if (await run(() => userApi.create(form), "User created.")) { setForm(EMPTY); reload(); }
  };

  return (
    <section className="page">
      <PageHeader eyebrow="ACCOUNT MANAGEMENT" title="Users">Create organizer and judge accounts, then search by name or email.</PageHeader>
      <div className="manage-layout">
        <form className="panel form-panel" onSubmit={create}>
          <h2>Create user</h2>
          <Field label="Name"><input value={form.name} onChange={set("name")} required /></Field>
          <Field label="Email"><input type="email" value={form.email} onChange={set("email")} required /></Field>
          <Field label="Password"><input type="password" minLength={8} value={form.password} onChange={set("password")} required /></Field>
          <Field label="Role"><select value={form.role} onChange={set("role")}><option>Organizer</option><option>Judge</option></select></Field>
          <Alert type={message.type}>{message.text}</Alert>
          <button className="btn primary" disabled={busy}>Create user</button>
        </form>
        <div>
          <div className="filters user-filters">
            <label className="search-box"><Search size={18} /><input value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} placeholder="Search name or email" /></label>
            <select value={filters.role} onChange={(e) => setFilters({ ...filters, role: e.target.value })} aria-label="Role">
              <option value="">All roles</option>
              {["Participant", "Organizer", "Admin", "Judge"].map((r) => <option key={r}>{r}</option>)}
            </select>
          </div>
          <div className="owned-list">
            {(data?.users || []).map((u) => (
              <div className="owned-item" key={u.id}><div><b>{u.name}</b><small>{u.email}</small></div><span className="role-pill">{u.role}</span></div>
            ))}
            {data && !data.users.length && <div className="empty">No users match your search.</div>}
          </div>
        </div>
      </div>
    </section>
  );
}
