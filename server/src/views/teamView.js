import { personView } from "./userView.js";
import { invitationView } from "./invitationView.js";
import { entryView } from "./entryView.js";

/**
 * Team with captain, accepted roster, outstanding invitations and registration status.
 * Requires event, captain and members to be populated.
 */
export function teamView(team, { invitations = [], entries = [] } = {}) {
  const latest = entries[0] || null; // newest first
  return {
    id: String(team._id),
    name: team.name,
    eventCode: team.event.code,
    eventTitle: team.event.title,
    captain: personView(team.captain),
    members: team.members.map(personView),
    locked: team.locked,
    outstandingInvitations: invitations.map(invitationView),
    registrationStatus: latest ? latest.status : "Not entered",
    currentEntry: latest ? entryView(latest) : null,
    entries: entries.map((entry) => entryView(entry)),
  };
}
