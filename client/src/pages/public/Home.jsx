import { ArrowRight, CalendarDays, Clock3 } from "lucide-react";
import { Link } from "react-router-dom";
import { eventApi } from "../../api/endpoints.js";
import EventCard from "../../components/EventCard.jsx";
import StatTile from "../../components/StatTile.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useResource } from "../../hooks/useResource.js";
import { dateTime } from "../../utils/format.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";

export default function Home() {
  const { festival, user } = useAuth();
  usePageTitle("");
  const { data } = useResource(() => eventApi.list());
  const events = data?.events || [];
  const upcomingDeadlines = events
    .filter((e) => e.state === "Open" || e.state === "Upcoming")
    .slice(0, 3);

  return (
    <>
      <section className="hero">
        <div className="eyebrow"><span className="pulse" /> THREE DAYS · ONE BIG IDEA</div>
        <h1>{festival?.title || "University Technology Festival"}</h1>
        <p>Join hands-on workshops, form a team for the competitions and track every place, queue and notice in one place.</p>
        <div className="hero-buttons">
          <Link className="btn primary" to="/events">Browse Events <ArrowRight size={17} /></Link>
          {!user && <Link className="btn ghost" to="/register">Register</Link>}
          {!user && <Link className="text-link" to="/signin">Sign In</Link>}
        </div>
        <div className="hero-meta">
          <span><CalendarDays /> {festival?.firstDate || "Festival dates to be announced"}</span>
          <span><Clock3 /> Festival clock: {dateTime(festival?.clock)}</span>
        </div>
      </section>

      <section className="stats-grid">
        <StatTile label="Published events" value={events.length} />
        <StatTile label="Open for registration" value={events.filter((e) => e.state === "Open").length} />
        <StatTile label="Entries per participant" value="04" hint="max" />
      </section>

      <section className="section">
        <div className="section-heading">
          <div>
            <span className="eyebrow dark">DON'T MISS OUT</span>
            <h2>Next registration deadlines</h2>
          </div>
          <Link to="/events" className="text-link">View all events <ArrowRight size={16} /></Link>
        </div>
        <div className="event-grid">
          {upcomingDeadlines.length
            ? upcomingDeadlines.map((e) => <EventCard key={e.code} event={e} />)
            : <div className="empty">No upcoming registration deadlines have been published yet.</div>}
        </div>
      </section>
    </>
  );
}
