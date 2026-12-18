/** Inline success / error message. Renders nothing when there is no text. */
export default function Alert({ type = "error", children }) {
  if (!children) return null;
  return <div className={type === "success" ? "success" : "error"} role={type === "error" ? "alert" : "status"}>{children}</div>;
}
