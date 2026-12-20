import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { entryApi, eventApi, task3Api } from "../../api/endpoints.js";
import Field from "../../components/Field.jsx";
import Alert from "../../components/Alert.jsx";
import Loading from "../../components/Loading.jsx";
import PageHeader from "../../components/PageHeader.jsx";
import StatTile from "../../components/StatTile.jsx";
import StatusBadge from "../../components/StatusBadge.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useAction, useResource } from "../../hooks/useResource.js";
import { dateTime, fromPktInput, names } from "../../utils/format.js";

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

function AttendanceControls({ code, task, reload, entries }) {
  const [memberId, setMemberId] = useState("");
  const [decision, setDecision] = useState("Present");
  const members = [...new Map(entries.flatMap((entry) => entry.roster.map((member) => [member.id, { id: member.id, name: member.name }]))).values()];
  return (
    <div>
      <Field label="Confirmed member">
        <select value={memberId} onChange={(e) => setMemberId(e.target.value)}>
          <option value="">Select member</option>
          {members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
        </select>
      </Field>
      <Field label="Attendance decision"><select value={decision} onChange={(e) => setDecision(e.target.value)}><option>Present</option><option>Absent</option></select></Field>
      <button className="btn light" disabled={task.busy || !memberId} onClick={async () => {
        if (await task.run(() => task3Api.attendance.setMember(code, { memberId, decision }), "Attendance decision recorded.")) reload();
      }}>Save decision</button>
    </div>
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
  const venuesResource = useResource(() => task3Api.venues.list(), []);
  const task = useAction();
  const [allocation, setAllocation] = useState({ venueId: "", sessionDay: 1, sessionStart: "", sessionEnd: "", judgeIds: "" });

  const allocate = async (e) => {
    e.preventDefault();
    if (await task.run(() => task3Api.allocate(code, {
      ...allocation,
      sessionDay: Number(allocation.sessionDay),
      sessionStart: fromPktInput(allocation.sessionStart),
      sessionEnd: fromPktInput(allocation.sessionEnd),
      venueId: allocation.venueId,
      expectedVersion: event.sessionVersion,
    }), "Session allocation saved.")) reload();
  };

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

            <div className="manage-layout">
              <form className="panel form-panel" onSubmit={allocate}>
                <h2>Schedule and venue</h2>
                <Field label="Venue"><select value={allocation.venueId} onChange={(e) => setAllocation({ ...allocation, venueId: e.target.value })} required>
                  <option value="">Select venue</option>
                  {(venuesResource.data?.venues || []).map((venue) => <option key={venue._id} value={venue._id}>{venue.code} · {venue.name} ({venue.seats} seats)</option>)}
                </select></Field>
                <Field label="Festival day"><select value={allocation.sessionDay} onChange={(e) => setAllocation({ ...allocation, sessionDay: e.target.value })}><option value="1">Day 1</option><option value="2">Day 2</option><option value="3">Day 3</option></select></Field>
                <Field label="Session starts (PKT)"><input type="datetime-local" value={allocation.sessionStart} onChange={(e) => setAllocation({ ...allocation, sessionStart: e.target.value })} required /></Field>
                <Field label="Session ends (PKT)"><input type="datetime-local" value={allocation.sessionEnd} onChange={(e) => setAllocation({ ...allocation, sessionEnd: e.target.value })} required /></Field>
                {event.format === "Competition" && (
                  <Field label="Judge user IDs (three, comma-separated)">
                    <input value={allocation.judgeIds} onChange={(e) => setAllocation({ ...allocation, judgeIds: e.target.value })} placeholder="id1,id2,id3" />
                  </Field>
                )}
                <Alert type={task.message.type}>{task.message.text}</Alert>
                <div className="button-row">
                  <button className="btn primary" disabled={task.busy}>Save allocation</button>
                  {event.format === "Competition" && allocation.judgeIds && (
                    <button type="button" className="btn light" disabled={task.busy} onClick={async () => {
                      const ids = allocation.judgeIds.split(",").map((v) => v.trim()).filter(Boolean);
                      if (await task.run(() => task3Api.assignJudges(code, ids), "Judge assignments saved.")) reload();
                    }}>Assign judges</button>
                  )}
                </div>
              </form>
              <div className="panel form-panel">
                <h2>Attendance and results</h2>
                <AttendanceControls code={code} task={task} reload={reload} entries={data.entries || []} />
                <div className="button-row">
                  <button className="btn light" disabled={task.busy} onClick={async () => {
                    if (await task.run(() => task3Api.attendance.open(code), "Attendance is open.")) reload();
                  }}>Open attendance</button>
                  <button className="btn primary" disabled={task.busy} onClick={async () => {
                    if (await task.run(() => task3Api.attendance.finalize(code), "Attendance finalized.")) reload();
                  }}>Finalize attendance</button>
                  {event.format === "Competition" && (
                    <button className="btn primary" disabled={task.busy} onClick={async () => {
                      if (await task.run(() => task3Api.publishRanking(code), "Ranking published.")) reload();
                    }}>Publish ranking</button>
                  )}
                </div>
                <small className="muted block">Set Present/Absent decisions with the API or add entry decisions through the existing organizer view when integrated.</small>
                {event.venueId && <p className="helper">Current venue and version: {event.venueId} · v{event.sessionVersion}</p>}
              </div>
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
