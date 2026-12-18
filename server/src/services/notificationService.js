import Notification from "../models/Notification.js";

/**
 * Creates one dated notice per distinct recipient for a single change.
 * Call inside runExclusive() so a rejected action leaves no notices behind.
 */
export async function notify(recipientIds, { action, event, team = null, entry = null, at, detail = "" }) {
  const unique = [...new Set(recipientIds.map(String))];
  if (!unique.length) return;
  await Notification.insertMany(
    unique.map((recipient) => ({
      recipient,
      action,
      event: event._id,
      eventCode: event.code,
      team: team?._id ?? entry?.team ?? null,
      teamName: team?.name ?? entry?.teamName ?? null,
      entry: entry?._id ?? null,
      entryId: entry?.entryId ?? null,
      detail,
      issuedAt: at,
    }))
  );
}
