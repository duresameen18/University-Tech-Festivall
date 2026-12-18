import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { entryApi, eventApi } from "../../api/endpoints.js";
import Alert from "../../components/Alert.jsx";
import Loading from "../../components/Loading.jsx";
import PageHeader from "../../components/PageHeader.jsx";
import StatTile from "../../components/StatTile.jsx";
import StatusBadge from "../../components/StatusBadge.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useAction, useResource } from "../../hooks/useResource.js";
import { dateTime, names } from "../../utils/format.js";

/** Owner withdrawal form — a reason is mandatory. */
function OwnerWithdraw({ entry, onDone }) {
  const [reason, setReason] = useState("");
  const [open, setOpen] = useState(false);
  const { message, busy, run } = useAction();
  if (!open) return <button className="link-button danger" onClick={() => setOpen(true)}>Withdraw</button>;
  const submit = async (e) => {
    e.preventDefault();
    if (await run(() => entryApi.withdraw(entry.id, reason))) onDone();
  };
  return (
    <form className="inline-form" onSubmit={submit}>
      <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (required)" required />
      <button className="link-button danger" disabled={busy}>Confirm</button>
      <button type="button" className="link-button" onClick={() => setOpen(false)}>Cancel</button>
      <Alert type={message.type}>{message.text}</Alert>
    </form>
  );
}

/** Inspection view: capacity, occupancy, ordered claims with blocking members, rosters and statuses. */
export default function EventMonitor() {
  const { code } = useParams();
  const { user } = useAuth();
  const { data, error, loading, reload } = useResource(() => eventApi.monitor(code), [code]);
  const event = data?.event;
  const isOwner = event && user.id === event.organizer.id;
  const canWithdraw = (e) => isOwner && event.state === "Open" && ["Confirmed", "Waiting"].includes(e.status);
  const who = (e) => e.teamName || e.roster[0]?.name;

  return (
    <section className="page">
      <Link to="/manage-events" className="back-link">← Manage Events</Link>
      <Loading loading={loading && !data} error={error}>
        {event && (
          <>
            <PageHeader eyebrow={`ORGANIZER VIEW · ${event.code}`} title={event.title}>
              {event.format} · <StatusBadge status={event.state} /> · closes {dateTime(event.closesAt)}
            </PageHeader>

            <div className="stats-grid four">
              <StatTile label="Capacity" value={event.capacity} />
              <StatTile label="Occupancy" value={event.occupancy} />
              <StatTile label="Vacancies" value={event.vacancies} />
              <StatTile label="Queue size" value={event.queueSize} />
            </div>

            <h2 className="section-title">Waiting claims, in order</h2>
            {data.claims.length ? (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>#</th><th>Entry ID</th><th>Entrant / team</th><th>Division</th><th>Roster</th><th>Submitted</th><th>Blocked by</th><th /></tr></thead>
                  <tbody>
                    {data.claims.map((c) => (
                      <tr key={c.id}>
                        <td>{c.position}</td><td className="mono">{c.entryId}</td><td>{who(c)}</td><td>{c.division}</td>
                        <td>{names(c.roster)}</td><td>{dateTime(c.submittedAt)}</td>
                        <td>{c.blockingMembers.length ? <span className="text-danger">{names(c.blockingMembers)}</span> : "Eligible"}</td>
                        <td>{canWithdraw(c) && <OwnerWithdraw entry={c} onDone={reload} />}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <div className="empty">No waiting claims.</div>}

            <h2 className="section-title">All entries</h2>
            {data.entries.length ? (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Entry ID</th><th>Entrant / team</th><th>Captain</th><th>Roster</th><th>Submitted</th><th>Confirmed</th><th>Status</th><th /></tr></thead>
                  <tbody>
                    {data.entries.map((e) => (
                      <tr key={e.id}>
                        <td className="mono">{e.entryId}</td><td>{who(e)}</td><td>{e.captain?.name}</td><td>{names(e.roster)}</td>
                        <td>{dateTime(e.submittedAt)}</td><td>{dateTime(e.confirmedAt)}</td>
                        <td><StatusBadge status={e.status} />{e.withdrawalReason && <small className="muted block">{e.withdrawalReason}</small>}</td>
                        <td>{e.status === "Confirmed" && canWithdraw(e) && <OwnerWithdraw entry={e} onDone={reload} />}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <div className="empty">No entries yet.</div>}
          </>
        )}
      </Loading>
    </section>
  );
}
