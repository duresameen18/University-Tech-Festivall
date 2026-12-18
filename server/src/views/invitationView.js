import { personView } from "./userView.js";

/** Requires team (name), event (code), sender and recipient to be populated. */
export const invitationView = (invitation) => ({
  id: String(invitation._id),
  teamId: String(invitation.team._id),
  teamName: invitation.team.name,
  eventCode: invitation.event.code,
  sender: personView(invitation.sender),
  recipient: personView(invitation.recipient),
  status: invitation.status,
  sentAt: invitation.sentAt,
  respondedAt: invitation.respondedAt,
});
