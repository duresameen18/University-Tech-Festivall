import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { entryApi, invitationApi, teamApi } from "../../api/endpoints.js";
import Alert from "../../components/Alert.jsx";
import ConfirmButton from "../../components/ConfirmButton.jsx";
import Field from "../../components/Field.jsx";
import Loading from "../../components/Loading.jsx";
import PageHeader from "../../components/PageHeader.jsx";
import StatusBadge from "../../components/StatusBadge.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useAction, useResource } from "../../hooks/useResource.js";
import { dateTime, names } from "../../utils/format.js";

/** Captain, roster, outstanding invitations, registration status and team actions. */
export default function TeamDetails() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data, error, loading, reload } = useResource(() => teamApi.get(id), [id]);
  const { message, busy, run } = useAction();
  const [email, setEmail] = useState("");
  const [newCaptain, setNewCaptain] = useState("");

  const team = data?.team;
  const isCaptain = team?.captain.id === user.id;
  const active = team?.currentEntry && ["Confirmed", "Waiting"].includes(team.currentEntry.status);
  const act = async (action, text) => { if (await run(action, text)) reload(); };

  const invite = async (e) => {
    e.preventDefault();
    if (await run(() => teamApi.invite(id, email), `Invitation sent to ${email}.`)) { setEmail(""); reload(); }
  };
  const leave = async () => { if (await run(() => teamApi.leave(id))) navigate("/teams"); };

  return (
    <section className="page">
      <Link to="/teams" className="back-link">← My Teams</Link>
      <Loading loading={loading && !team} error={error}>
        {team && (
          <>
            <PageHeader eyebrow={`TEAM · ${team.eventCode}`} title={team.name}>
              {team.eventTitle} · Registration status: <StatusBadge status={team.registrationStatus} />
              {team.locked && " · Roster locked"}
            </PageHeader>
            <Alert type={message.type}>{message.text}</Alert>

            <div className="manage-layout">
              <div className="panel">
                <h2>Roster ({team.members.length} / 4)</h2>
                <ul className="plain-list">
                  {team.members.map((m) => (
                    <li key={m.id}><b>{m.name}</b> <small className="muted">{m.email}</small> {m.id === team.captain.id && <span className="role-pill">Captain</span>}</li>
                  ))}
                </ul>

                <h2>Outstanding invitations</h2>
                {team.outstandingInvitations.length ? (
                  <ul className="plain-list">
                    {team.outstandingInvitations.map((inv) => (
                      <li key={inv.id}>
                        {inv.recipient.name} <small className="muted">{inv.recipient.email} · sent {dateTime(inv.sentAt)}</small>
                        {isCaptain && <ConfirmButton label="Revoke" prompt="Revoke this invitation?" disabled={busy} onConfirm={() => act(() => invitationApi.revoke(inv.id), "Invitation revoked.")} />}
                      </li>
                    ))}
                  </ul>
                ) : <p className="muted">None.</p>}
              </div>

              <div className="panel stack">
                <h2>Actions</h2>
                {isCaptain && !team.locked && (
                  <>
                    <form onSubmit={invite}>
                      <Field label="Invite a registered participant by email"><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
                      <button className="btn light" disabled={busy}>Send invitation</button>
                    </form>
                    <button className="btn primary" disabled={busy} onClick={() => act(() => teamApi.enter(id), "Team entry submitted.")}>
                      Enter team with all {team.members.length} members
                    </button>
                    {team.members.length > 1 && (
                      <form onSubmit={(e) => { e.preventDefault(); act(() => teamApi.transfer(id, newCaptain), "Leadership transferred."); }}>
                        <Field label="Transfer leadership to">
                          <select value={newCaptain} onChange={(e) => setNewCaptain(e.target.value)} required>
                            <option value="">Choose a member</option>
                            {team.members.filter((m) => m.id !== user.id).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                          </select>
                        </Field>
                        <button className="btn light" disabled={busy}>Transfer</button>
                      </form>
                    )}
                  </>
                )}
                {active && team.currentEntry.captainId === user.id && (
                  <ConfirmButton
                    className="btn light danger"
                    label={`Withdraw entry ${team.currentEntry.entryId}`}
                    prompt="Withdraw the whole team?"
                    disabled={busy}
                    onConfirm={() => act(() => entryApi.withdraw(team.currentEntry.id), "Entry withdrawn.")}
                  />
                )}
                {!isCaptain && !team.locked && <ConfirmButton className="btn light danger" label="Leave team" prompt="Leave this team?" disabled={busy} onConfirm={leave} />}
                {team.locked && <p className="muted">The roster and captaincy are locked while the entry is active.</p>}
              </div>
            </div>

            <h2 className="section-title">Entry history</h2>
            {team.entries.length ? (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Entry ID</th><th>Roster</th><th>Captain</th><th>Submitted</th><th>Confirmed</th><th>Status</th></tr></thead>
                  <tbody>
                    {team.entries.map((e) => (
                      <tr key={e.id}>
                        <td className="mono">{e.entryId}</td><td>{names(e.roster)}</td><td>{e.captain?.name}</td>
                        <td>{dateTime(e.submittedAt)}</td><td>{dateTime(e.confirmedAt)}</td><td><StatusBadge status={e.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <div className="empty">This team has not entered yet.</div>}
          </>
        )}
      </Loading>
    </section>
  );
}
