/** Coloured pill: the colour comes from `status`, the text from `label` (defaults to the status). */
export default function StatusBadge({ status, label = status }) {
  if (!status) return null;
  return <span className={`state ${String(status).toLowerCase().replace(/\s+/g, "-")}`}>{label}</span>;
}
