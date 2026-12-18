import Invitation from "../models/Invitation.js";
import Team from "../models/Team.js";
import { INVITATION_STATUS, NOTICE, TEAM_SIZE } from "../config/constants.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { notify } from "../services/notificationService.js";
import { badRequest, conflict, forbidden, notFound } from "../utils/httpError.js";
import { isOpen } from "../utils/time.js";
import { runExclusive } from "../utils/transaction.js";
import { invitationView } from "../views/invitationView.js";

const POPULATE = [
  { path: "team", select: "name" },
  { path: "event", select: "code" },
  { path: "sender", select: "name email" },
  { path: "recipient", select: "name email" },
];

/** Loads a pending invitation with its team and event; registration must be open. */
async function loadPending(id, now) {
  const invitation = await Invitation.findById(id).populate("team").populate("event");
  if (!invitation) throw notFound("Invitation not found.");
  if (invitation.status !== INVITATION_STATUS.PENDING) throw conflict(`This invitation is already ${invitation.status.toLowerCase()}.`);
  if (!isOpen(invitation.event, now)) throw badRequest("Registration for this competition is not open.");
  return invitation;
}

function assertRecipient(invitation, user) {
  if (String(invitation.recipient) !== String(user._id)) throw forbidden("Only the recipient can respond to this invitation.");
}

async function respond(req, res, action) {
  await runExclusive(async ({ now }) => {
    const invitation = await loadPending(req.params.id, now);
    await action(invitation, now);
  });
  const invitation = await Invitation.findById(req.params.id).populate(POPULATE);
  res.json({ invitation: invitationView(invitation) });
}

/** GET /api/invitations/mine — received and sent invitations, with outcomes. */
export const myInvitations = asyncHandler(async (req, res) => {
  const [received, sent] = await Promise.all([
    Invitation.find({ recipient: req.user._id }).populate(POPULATE).sort({ createdAt: -1 }),
    Invitation.find({ sender: req.user._id }).populate(POPULATE).sort({ createdAt: -1 }),
  ]);
  res.json({ received: received.map(invitationView), sent: sent.map(invitationView) });
});

/** POST /api/invitations/:id/accept — recipient joins the team; other pending invites expire. */
export const acceptInvitation = asyncHandler((req, res) =>
  respond(req, res, async (invitation, now) => {
    assertRecipient(invitation, req.user);
    const { team, event } = invitation;
    if (team.locked) throw conflict("The team roster is locked.");
    if (team.members.length >= TEAM_SIZE.MAX) throw conflict(`The team already has ${TEAM_SIZE.MAX} members.`);
    if (await Team.exists({ event: event._id, members: req.user._id })) throw conflict(`You already belong to a team in ${event.code}.`);

    await Team.updateOne({ _id: team._id }, { $addToSet: { members: req.user._id } });
    invitation.status = INVITATION_STATUS.ACCEPTED;
    invitation.respondedAt = now;
    await invitation.save();
    await Invitation.expirePendingFor(req.user._id, event._id, now);
    await notify([team.captain], { action: NOTICE.INVITATION_ACCEPTED, event, team, at: now, detail: `${req.user.name} joined the team.` });
  })
);

/** POST /api/invitations/:id/decline */
export const declineInvitation = asyncHandler((req, res) =>
  respond(req, res, async (invitation, now) => {
    assertRecipient(invitation, req.user);
    invitation.status = INVITATION_STATUS.DECLINED;
    invitation.respondedAt = now;
    await invitation.save();
    const { team, event } = invitation;
    await notify([team.captain], { action: NOTICE.INVITATION_DECLINED, event, team, at: now, detail: `${req.user.name} declined.` });
  })
);

/** POST /api/invitations/:id/revoke — only the team's current captain. */
export const revokeInvitation = asyncHandler((req, res) =>
  respond(req, res, async (invitation, now) => {
    const { team, event } = invitation;
    if (String(team.captain) !== String(req.user._id)) throw forbidden("Only the team captain can revoke invitations.");
    invitation.status = INVITATION_STATUS.REVOKED;
    invitation.respondedAt = now;
    await invitation.save();
    await notify([invitation.recipient], { action: NOTICE.INVITATION_REVOKED, event, team, at: now });
  })
);
