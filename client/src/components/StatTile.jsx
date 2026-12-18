export default function StatTile({ label, value, hint }) {
  return (
    <div className="stat">
      <span>{label}</span>
      <strong>{value}{hint && <small> {hint}</small>}</strong>
    </div>
  );
}
