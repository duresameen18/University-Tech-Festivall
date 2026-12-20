import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { entryApi, eventApi, task3Api, teamApi } from "../../api/endpoints.js";
import Alert from "../../components/Alert.jsx";
import Field from "../../components/Field.jsx";
import Loading from "../../components/Loading.jsx";
import StatusBadge from "../../components/StatusBadge.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useAction, useResource } from "../../hooks/useResource.js";
import { dateTime, money } from "../../utils/format.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";

/** Workshop: request a place / join the waiting list. */
function WorkshopActions({ event, onChange }) {
  const { message, busy, run } = useAction();
  const label = event.vacancies > 0 ? "Request a place" : "Join the waiting list";
  const enter = () => run(() => entryApi.enterWorkshop(event.code), "Your request was recorded.").then((ok) => ok && onChange());
  return (
    <div className="panel action-panel">
      <h2>Registration</h2>
      {event.myStatus
        ? <p>Your entry is <StatusBadge status={event.myStatus} />. Manage it from your <Link to="/participant">dashboard</Link>.</p>
        : <button className="btn primary" disabled={busy} onClick={enter}>{busy ? "Please wait…" : label}</button>}
      <Alert type={message.type}>{message.text}</Alert>
    </div>
  );
}

/** Competition: go to your team, or form one and become its captain. */
function CompetitionActions({ event }) {
  const navigate = useNavigate();
  const { data } = useResource(() => teamApi.mine());
  const [name, setName] = useState("");
  const { message, busy, run } = useAction();
  const myTeam = data?.teams.find((t) => t.eventCode === event.code);

  const create = async (e) => {
    e.preventDefault();
    let teamId;
    const ok = await run(async () => { teamId = (await teamApi.create(event.code, name)).team.id; });
    if (ok) navigate(`/teams/${teamId}`);
  };

  return (
    <div className="panel action-panel">
      <h2>Team registration</h2>
      {myTeam ? (
        <p>You are on team <b>{myTeam.name}</b> ({myTeam.registrationStatus}). <Link to={`/teams/${myTeam.id}`}>Open team page →</Link></p>
      ) : (
        <form onSubmit={create}>
          <p className="helper">Form a team, invite 1–3 registered participants by email, then enter as captain.</p>
          <Field label="Team name"><input value={name} onChange={(e) => setName(e.target.value)} required /></Field>
          <button className="btn primary" disabled={busy}>Form team</button>
        </form>
      )}
      <Alert type={message.type}>{message.text}</Alert>
    </div>
  );
}

export default function EventDetails() {
  const { code } = useParams();
  const { user } = useAuth();
  const { data, error, loading, reload } = useResource(() => eventApi.get(code), [code]);
  const event = data?.event;
  const rankingResource = useResource(
    () => event?.format === "Competition" ? task3Api.ranking(code) : Promise.resolve({ ranking: null }),
    [code, event?.format, event?.publicationVersion]
  );
  usePageTitle(event ? `${event.code} · ${event.title}` : "Event");
  const canManage = user && (user.role === "Admin" || user.id === event?.organizer?.id);

  return (
    <section className="page narrow">
      <Link to="/events" className="back-link">← Back to Events</Link>
      <Loading loading={loading && !event} error={error}>
        {event && (
          <>
            <span className="eyebrow dark">EVENT DETAILS · {event.code}</span>
            <h1>{event.title}</h1>
            <div className="detail-tags"><span>{event.format}</span><StatusBadge status={event.state} /></div>
            <p className="lead">{event.description}</p>

            <div className="detail-list">
              {[
                ["Entry fee", money(event.fee)],
                ["Capacity", `${event.capacity} entries`],
                ["Places free", event.vacancies],
                ["Waiting list", `${event.queueSize} waiting`],
                ["Your status", event.myStatus || (user?.role === "Participant" ? "No active entry" : "—")],
                ["Opens", dateTime(event.opensAt)],
                ["Closes", dateTime(event.closesAt)],
                ["Organizer", event.organizer?.name || "—"],
              ].map(([k, v]) => <div key={k}><span>{k}</span><b>{v}</b></div>)}
            </div>

            {rankingResource.data?.ranking && (
              <div className="panel" style={{ marginTop: 18 }}>
                <h2>Published ranking · version {rankingResource.data.ranking.version}</h2>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Rank</th><th>Team</th><th>Design</th><th>Execution</th><th>Impact</th><th>Total</th></tr></thead>
                    <tbody>
                      {rankingResource.data.ranking.rankings.map((row) => (
                        <tr key={String(row.entry)}>
                          <td>{row.rank || "—"}</td>
                          <td>{row.teamName || "Excluded team"}</td>
                          <td>{row.qualified ? (row.designDisplay || Number(row.design).toFixed(2)) : "—"}</td>
                          <td>{row.qualified ? (row.executionDisplay || Number(row.execution).toFixed(2)) : "—"}</td>
                          <td>{row.qualified ? (row.impactDisplay || Number(row.impact).toFixed(2)) : "—"}</td>
                          <td>{row.qualified ? (row.totalDisplay || Number(row.total).toFixed(2)) : row.reason || "Excluded"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {user?.role === "Participant" && event.state === "Open" && (
              event.format === "Workshop" ? <WorkshopActions event={event} onChange={reload} /> : <CompetitionActions event={event} />
            )}
            {!user && event.state === "Open" && <p className="helper"><Link to="/signin">Sign in</Link> as a participant to register.</p>}
            {canManage && <Link className="btn light" to={`/manage-events/${event.code}`}>Open organizer view</Link>}
          </>
        )}
      </Loading>
    </section>
  );
}
