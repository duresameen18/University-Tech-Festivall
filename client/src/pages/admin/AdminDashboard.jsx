import { Users } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { eventApi, festivalApi, userApi } from "../../api/endpoints.js";
import Alert from "../../components/Alert.jsx";
import Field from "../../components/Field.jsx";
import PageHeader from "../../components/PageHeader.jsx";
import StatTile from "../../components/StatTile.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useAction, useResource } from "../../hooks/useResource.js";
import { dateTime, fromPktInput, toPktInput } from "../../utils/format.js";

/** Festival configuration, clock control and platform totals. */
export default function AdminDashboard() {
  const { festival, refreshFestival } = useAuth();
  const { data: counts, reload: reloadCounts } = useResource(() => userApi.counts());
  const { data: events, reload: reloadEvents } = useResource(() => eventApi.list());
  const config = useAction();
  const clock = useAction();
  const [form, setForm] = useState({ title: "", firstDate: "", clock: "" });
  const [nextClock, setNextClock] = useState("");

  useEffect(() => {
    setForm({ title: festival?.title || "", firstDate: festival?.firstDate || "", clock: toPktInput(festival?.clock) });
    setNextClock(toPktInput(festival?.clock));
  }, [festival]);

  const saveConfig = async (e) => {
    e.preventDefault();
    if (await config.run(() => festivalApi.configure({ ...form, clock: fromPktInput(form.clock) }), "Festival configuration saved.")) refreshFestival();
  };

  const advance = async (e) => {
    e.preventDefault();
    const ok = await clock.run(
      () => festivalApi.advanceClock(fromPktInput(nextClock)),
      ({ closedEvents }) => (closedEvents.length ? `Clock advanced. Closed: ${closedEvents.join(", ")}.` : "Clock advanced.")
    );
    if (ok) {
      refreshFestival();
      reloadEvents();
      reloadCounts();
    }
  };

  const list = events?.events || [];

  return (
    <section className="page">
      <PageHeader eyebrow="ADMINISTRATION" title="Admin Dashboard" actions={<Link className="btn light" to="/users"><Users size={17} /> Manage Users</Link>}>
        Configure the festival, advance the clock and review platform totals.
      </PageHeader>

      <div className="stats-grid four">
        {["Participant", "Organizer", "Judge", "Admin"].map((r) => <StatTile key={r} label={`${r} accounts`} value={counts ? counts.counts[r] || 0 : "—"} />)}
      </div>
      <div className="stats-grid four">
        {["Draft", "Upcoming", "Open", "Closed"].map((s) => <StatTile key={s} label={`${s} events`} value={events ? list.filter((e) => e.state === s).length : "—"} />)}
      </div>

      <div className="manage-layout">
        <form className="panel form-panel" onSubmit={saveConfig}>
          <h2>Festival configuration</h2>
          <Field label="Festival title"><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></Field>
          <Field label="First date"><input type="date" value={form.firstDate} onChange={(e) => setForm({ ...form, firstDate: e.target.value })} required disabled={festival?.datesLocked} /></Field>
          {!festival && (
            <Field label="Initial festival clock (PKT)"><input type="datetime-local" value={form.clock} onChange={(e) => setForm({ ...form, clock: e.target.value })} required /></Field>
          )}
          <Alert type={config.message.type}>{config.message.text}</Alert>
          <button className="btn primary" disabled={config.busy}>Save configuration</button>
          {festival?.datesLocked && <small className="muted block">Dates are locked after the first publication.</small>}
        </form>

        {festival && (
          <form className="panel form-panel" onSubmit={advance}>
            <h2>Festival clock</h2>
            <p>Current: <b>{dateTime(festival.clock)}</b></p>
            <Field label="Advance to (PKT)"><input type="datetime-local" value={nextClock} onChange={(e) => setNextClock(e.target.value)} required /></Field>
            <Alert type={clock.message.type}>{clock.message.text}</Alert>
            <button className="btn primary" disabled={clock.busy}>Advance clock</button>
            <small className="muted block">Every closing time crossed takes effect: waiting entries and invitations expire, confirmations stand.</small>
          </form>
        )}
      </div>
    </section>
  );
}
