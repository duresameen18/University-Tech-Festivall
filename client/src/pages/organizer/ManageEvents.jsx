import { Search } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { eventApi } from "../../api/endpoints.js";
import Alert from "../../components/Alert.jsx";
import Field from "../../components/Field.jsx";
import PageHeader from "../../components/PageHeader.jsx";
import StatusBadge from "../../components/StatusBadge.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useAction, useResource } from "../../hooks/useResource.js";
import { fromPktInput, money, toPktInput } from "../../utils/format.js";

const EMPTY = { code: "", title: "", description: "", format: "Workshop", capacity: 1, fee: 0, opensAt: "", closesAt: "" };

/** Create, edit, publish and unpublish events (admins see every event). */
export default function ManageEvents() {
  const { user } = useAuth();
  const { data, reload } = useResource(() => eventApi.list({ mine: true }));
  const { message, busy, run } = useAction();
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState("");
  const set = (key, cast = (v) => v) => (e) => setForm((f) => ({ ...f, [key]: cast(e.target.value) }));

  const startEdit = (event) => {
    setForm({ ...event, opensAt: toPktInput(event.opensAt), closesAt: toPktInput(event.closesAt) });
    setEditing(true);
  };
  const reset = () => { setForm(EMPTY); setEditing(false); };

  const save = async (e) => {
    e.preventDefault();
    const payload = { ...form, opensAt: fromPktInput(form.opensAt), closesAt: fromPktInput(form.closesAt) };
    const ok = await run(() => (editing ? eventApi.update(form.code, payload) : eventApi.create(payload)), editing ? "Event saved." : "Draft event created.");
    if (ok) { reset(); reload(); }
  };

  const togglePublish = async (event) => {
    if (await run(() => eventApi.setPublished(event.code, !event.published), event.published ? "Event unpublished." : "Event published.")) reload();
  };

  const shown = (data?.events || []).filter((e) => `${e.title} ${e.code}`.toLowerCase().includes(query.toLowerCase()));

  return (
    <section className="page">
      <PageHeader eyebrow="EVENT CONTROL" title="Manage Events">
        Times are Pakistan Standard Time. Once registration opens, only the title and description can change.
      </PageHeader>
      <div className="manage-layout">
        {user.role === "Organizer" || editing ? (
          <form className="panel form-panel" onSubmit={save}>
            <h2>{editing ? `Edit ${form.code}` : "Create Event"}</h2>
            <Field label="Event code"><input value={form.code} disabled={editing} onChange={set("code", (v) => v.toUpperCase())} required pattern="[A-Z0-9]+" /></Field>
            <Field label="Title"><input value={form.title} onChange={set("title")} required /></Field>
            <Field label="Description"><textarea value={form.description} onChange={set("description")} required rows={3} /></Field>
            <Field label="Format"><select value={form.format} onChange={set("format")}><option>Workshop</option><option>Competition</option></select></Field>
            <div className="two-fields">
              <Field label="Capacity (1–28)"><input type="number" min="1" max="28" value={form.capacity} onChange={set("capacity", Number)} required /></Field>
              <Field label="Entry fee (PKR)"><input type="number" min="0" max="4500" value={form.fee} onChange={set("fee", Number)} required /></Field>
            </div>
            <Field label="Registration opens"><input type="datetime-local" value={form.opensAt} onChange={set("opensAt")} required /></Field>
            <Field label="Registration closes"><input type="datetime-local" value={form.closesAt} onChange={set("closesAt")} required /></Field>
            <Alert type={message.type}>{message.text}</Alert>
            <div className="button-row">
              <button className="btn primary" disabled={busy}>{editing ? "Save" : "Create Event"}</button>
              {editing && <button type="button" className="btn light" onClick={reset}>Cancel</button>}
            </div>
          </form>
        ) : (
          <div className="panel"><p className="muted">Select an event to edit it. Organizers create events.</p><Alert type={message.type}>{message.text}</Alert></div>
        )}

        <div>
          <label className="search-box list-search"><Search size={18} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search title or code" /></label>
          <div className="owned-list">
            {shown.map((e) => (
              <div className="owned-item" key={e.code}>
                <div>
                  <b>{e.code} · {e.title}</b>
                  <small>{e.format} · {money(e.fee)} · {e.vacancies} free · {e.queueSize} waiting</small>
                  <StatusBadge status={e.state} />
                </div>
                <div className="mini-actions">
                  <Link to={`/manage-events/${e.code}`}>Inspect</Link>
                  <button onClick={() => startEdit(e)}>Edit</button>
                  <button onClick={() => togglePublish(e)}>{e.published ? "Unpublish" : "Publish"}</button>
                </div>
              </div>
            ))}
            {!shown.length && <div className="empty">No events found.</div>}
          </div>
        </div>
      </div>
    </section>
  );
}
