import Alert from "./Alert.jsx";

/** Standard loading / error / empty states for a page section. */
export default function Loading({ loading, error, children }) {
  if (error) return <Alert>{error}</Alert>;
  if (loading) return <div className="empty">Loading…</div>;
  return children;
}
