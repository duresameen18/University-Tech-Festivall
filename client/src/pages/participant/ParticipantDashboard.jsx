import { Link } from "react-router-dom";
import { entryApi } from "../../api/endpoints.js";
import Alert from "../../components/Alert.jsx";
import ConfirmButton from "../../components/ConfirmButton.jsx";
import Loading from "../../components/Loading.jsx";
import PageHeader from "../../components/PageHeader.jsx";
import StatTile from "../../components/StatTile.jsx";
import StatusBadge from "../../components/StatusBadge.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useAction, useResource } from "../../hooks/useResource.js";
import { dateTime, names } from "../../utils/format.js";

/** Confirmations, remaining allowance and full entry history. */
export default function ParticipantDashboard() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useResource(() => entryApi.mine());
  const { message, busy, run } = useAction();
  const entries = data?.entries || [];
  const active = (e) => e.status === "Confirmed" || e.status === "Waiting";

  const withdraw = async (entry) => {
    if (await run(() => entryApi.withdraw(entry.id), `${entry.entryId} withdrawn.`)) reload();
  };

  return (
    <section className="page">
      <PageHeader eyebrow="YOUR FESTIVAL SPACE" title="Participant Dashboard">
        Your confirmations, waiting entries and remaining allowance.
      </PageHeader>

      <Loading loading={loading && !data} error={error}>
        <div className="stats-grid">
          <StatTile label="Confirmed entries" value={data?.allowance.confirmed} hint={`of ${data?.allowance.limit}`} />
          <StatTile label="Remaining allowance" value={data?.allowance.remaining} />
          <StatTile label="On waiting lists" value={entries.filter((e) => e.status === "Waiting").length} />
        </div>

        <Alert type={message.type}>{message.text}</Alert>
        <h2 className="section-title">Entry history</h2>
        {entries.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Entry ID</th><th>Event</th><th>Team</th><th>Original roster</th><th>Captain</th><th>Submitted</th><th>Confirmed</th><th>Status</th><th /></tr>
              </thead>
              <tbody>
                {entries.map((e) => (
                  <tr key={e.id}>
                    <td className="mono">{e.entryId}</td>
                    <td><Link to={`/events/${e.eventCode}`}>{e.eventCode}</Link></td>
                    <td>{e.teamId ? <Link to={`/teams/${e.teamId}`}>{e.teamName}</Link> : "—"}</td>
                    <td>{names(e.roster)}</td>
                    <td>{e.captain?.name}</td>
                    <td>{dateTime(e.submittedAt)}</td>
                    <td>{dateTime(e.confirmedAt)}</td>
                    <td><StatusBadge status={e.status} />{e.withdrawalReason && <small className="muted block">{e.withdrawalReason}</small>}</td>
                    <td>{active(e) && e.captainId === user.id && <ConfirmButton label="Withdraw" prompt={`Withdraw ${e.entryId}?`} disabled={busy} onConfirm={() => withdraw(e)} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">No entries yet. <Link to="/events">Browse open events</Link>.</div>
        )}
      </Loading>
    </section>
  );
}
