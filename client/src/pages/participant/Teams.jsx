import { Link } from "react-router-dom";
import { teamApi } from "../../api/endpoints.js";
import Loading from "../../components/Loading.jsx";
import PageHeader from "../../components/PageHeader.jsx";
import StatusBadge from "../../components/StatusBadge.jsx";
import { useResource } from "../../hooks/useResource.js";
import { names } from "../../utils/format.js";

/** Every team the participant belongs to, identified by competition code. */
export default function Teams() {
  const { data, error, loading } = useResource(() => teamApi.mine());
  const teams = data?.teams || [];

  return (
    <section className="page">
      <PageHeader eyebrow="COMPETITIONS" title="My Teams">
        To form a new team, open a competition from the <Link to="/events">events page</Link>.
      </PageHeader>
      <Loading loading={loading && !data} error={error}>
        <div className="event-grid">
          {teams.map((team) => (
            <Link key={team.id} className="event-card" to={`/teams/${team.id}`}>
              <div className="card-top"><span className="code">{team.eventCode}</span><StatusBadge status={team.registrationStatus} /></div>
              <h3>{team.name}</h3>
              <p>Captain: {team.captain.name}<br />Roster: {names(team.members)}</p>
              <div className="card-meta">
                <span>{team.members.length} / 4 members</span>
                <b>{team.outstandingInvitations.length} pending invites</b>
              </div>
            </Link>
          ))}
          {!teams.length && <div className="empty">You are not on any team yet.</div>}
        </div>
      </Loading>
    </section>
  );
}
