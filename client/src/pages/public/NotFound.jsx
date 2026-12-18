import { Link } from "react-router-dom";
import { usePageTitle } from "../../hooks/usePageTitle.js";

export default function NotFound() {
  usePageTitle("Page not found");
  return (
    <section className="page">
      <div className="empty"><h2>Page not found</h2><Link to="/">Return home</Link></div>
    </section>
  );
}
