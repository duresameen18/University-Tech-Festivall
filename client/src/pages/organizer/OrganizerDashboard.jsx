import { Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { eventApi } from "../../api/endpoints.js";
import EventCard from "../../components/EventCard.jsx";
import Loading from "../../components/Loading.jsx";
import PageHeader from "../../components/PageHeader.jsx";
import StatTile from "../../components/StatTile.jsx";
import { useResource } from "../../hooks/useResource.js";

/** Overview of the organizer's own events; each card opens its inspection view. */
export default function OrganizerDashboard() {
  const { data, error, loading } = useResource(() => eventApi.list({ mine: true }));
  const events = data?.events || [];

  return (
    <section className="page">
      <PageHeader
        eyebrow="ORGANIZER SPACE"
        title="Organizer Dashboard"
        actions={<Link className="btn primary" to="/manage-events"><Plus size={17} /> Manage Events</Link>}
      >
        Your events, including drafts. Open one to inspect claims and rosters.
      </PageHeader>
      <Loading loading={loading && !data} error={error}>
        <div className="stats-grid four">
          {["Draft", "Upcoming", "Open", "Closed"].map((s) => <StatTile key={s} label={`${s} events`} value={events.filter((e) => e.state === s).length} />)}
        </div>
        <div className="event-grid">
          {events.map((e) => <EventCard key={e.code} event={e} to={`/manage-events/${e.code}`} />)}
          {!events.length && <div className="empty">You have not created any events yet.</div>}
        </div>
      </Loading>
    </section>
  );
}
