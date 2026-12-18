import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { dateTime, money } from "../utils/format.js";
import StatusBadge from "./StatusBadge.jsx";

export default function EventCard({ event, to = `/events/${event.code}` }) {
  return (
    <Link className="event-card" to={to}>
      <div className="card-top">
        <span className="code">{event.code}</span>
        <StatusBadge status={event.state} />
      </div>
      <h3>{event.title}</h3>
      <p>{event.description}</p>
      {event.vacancies !== undefined && (
        <div className="card-stats">
          <span><b>{event.vacancies}</b> of {event.capacity} places free</span>
          <span><b>{event.queueSize}</b> waiting</span>
          {event.myStatus && <StatusBadge status={event.myStatus} label={`You: ${event.myStatus}`} />}
        </div>
      )}
      <div className="card-meta">
        <span>{event.format}</span>
        <b>{money(event.fee)}</b>
      </div>
      <div className="card-bottom">Closes {dateTime(event.closesAt)} <ArrowRight size={15} /></div>
    </Link>
  );
}
