import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { eventApi } from "../../api/endpoints.js";
import EventCard from "../../components/EventCard.jsx";
import Loading from "../../components/Loading.jsx";
import PageHeader from "../../components/PageHeader.jsx";
import { useResource } from "../../hooks/useResource.js";

const PAGE_SIZE = 6;
const STATE_RANK = { Open: 0, Upcoming: 1, Closed: 2, Draft: 3 };
const byCode = (a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0);
const SORTS = {
  default: (a, b) => STATE_RANK[a.state] - STATE_RANK[b.state] || new Date(a.closesAt) - new Date(b.closesAt) || byCode(a, b),
  "fee-asc": (a, b) => a.fee - b.fee || byCode(a, b),
  "fee-desc": (a, b) => b.fee - a.fee || byCode(a, b),
  "close-asc": (a, b) => new Date(a.closesAt) - new Date(b.closesAt) || byCode(a, b),
  "close-desc": (a, b) => new Date(b.closesAt) - new Date(a.closesAt) || byCode(a, b),
};

export default function Events() {
  const { data, error, loading } = useResource(() => eventApi.list());
  const [filters, setFilters] = useState({ q: "", format: "", state: "", sort: "default" });
  const [page, setPage] = useState(1);

  const setFilter = (key) => (e) => {
    setFilters((f) => ({ ...f, [key]: e.target.value }));
    setPage(1);
  };

  const filtered = useMemo(() => {
    const q = filters.q.trim().toLowerCase();
    return (data?.events || [])
      .filter((e) => `${e.title} ${e.code}`.toLowerCase().includes(q))
      .filter((e) => !filters.format || e.format === filters.format)
      .filter((e) => !filters.state || e.state === filters.state)
      .sort(SORTS[filters.sort]);
  }, [data, filters]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const shown = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <section className="page">
      <PageHeader eyebrow="EXPLORE THE PROGRAM" title="Events">
        See vacancies and queue sizes, then request a place or join a waiting list.
      </PageHeader>

      <div className="filters">
        <label className="search-box"><Search size={18} /><input value={filters.q} onChange={setFilter("q")} placeholder="Search event title or code" /></label>
        <select value={filters.format} onChange={setFilter("format")} aria-label="Format">
          <option value="">All formats</option><option>Workshop</option><option>Competition</option>
        </select>
        <select value={filters.state} onChange={setFilter("state")} aria-label="State">
          <option value="">All states</option><option>Open</option><option>Upcoming</option><option>Closed</option>
        </select>
        <select value={filters.sort} onChange={setFilter("sort")} aria-label="Sort">
          <option value="default">Default order</option>
          <option value="fee-asc">Fee: low to high</option>
          <option value="fee-desc">Fee: high to low</option>
          <option value="close-asc">Closing: earliest</option>
          <option value="close-desc">Closing: latest</option>
        </select>
      </div>

      <Loading loading={loading} error={error}>
        <div className="results-line"><b>{filtered.length} matching events</b><span>Page {page} of {pages}</span></div>
        <div className="event-grid">
          {shown.map((e) => <EventCard key={e.code} event={e} />)}
          {!filtered.length && <div className="empty">No events match your filters.</div>}
        </div>
        <div className="pagination">
          <button disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {page} of {pages}</span>
          <button disabled={page === pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      </Loading>
    </section>
  );
}
