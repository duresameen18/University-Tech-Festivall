import { useState } from "react";

/**
 * Two-step button for destructive actions (error prevention):
 * the first click asks for confirmation inline, the second performs the action.
 */
export default function ConfirmButton({ label, prompt = "Are you sure?", confirmLabel = "Yes, continue", onConfirm, disabled, className = "link-button danger" }) {
  const [asking, setAsking] = useState(false);

  if (!asking) {
    return <button type="button" className={className} disabled={disabled} onClick={() => setAsking(true)}>{label}</button>;
  }
  return (
    <span className="confirm-inline" role="group" aria-label={prompt}>
      <span>{prompt}</span>
      <button type="button" className="link-button danger" disabled={disabled} onClick={async () => { await onConfirm(); setAsking(false); }}>{confirmLabel}</button>
      <button type="button" className="link-button" onClick={() => setAsking(false)}>Cancel</button>
    </span>
  );
}
