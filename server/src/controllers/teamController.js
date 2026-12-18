import Entry from "../models/Entry.js";
import Event from "../models/Event.js";
import Invitation from "../models/Invitation.js";
import Team from "../models/Team.js";
import User from "../models/User.js";
import { FORMATS, INVITATION_STATUS, NOTICE, ROLES, TEAM_SIZE } from "../config/constants.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { submitEntry } from "../services/allocationService.js";
import { notify } from "../services/notificationService.js";
import { badRequest, conflict, forbidden, notFound } from "../utils/httpError.js";
import { isOpen } from "../utils/time.js";
import { runExclusive } from "../utils/transaction.js";
import { entryView } from "../views/entryView.js";
import { teamView } from "../views/teamView.js";

// ── Helpers ──────────────────────────────────────────────────────────────

const POPULATE_TEAM = [
  { path: "event", select: "code title format opensAt closesAt published organizer" },
  { path: "captain", select: "name email" },
  { path: "members", select: "name email" },
];
const POPULATE_INVITATION = [
  { path: "team", select: "name" },
  { path: "event", select: "code" },
  { path: "sender", select: "name email" },
  { path: "recipient", select: "name email" },
];

const sameId = (a, b) => String(a?._id || a) === String(b?._id || b);
const isMember = (team, userId) => team.members.some((m) => sameId(m, userId));

async function presentTeam(team) {
  const invitations = await Invitation.find({ team: team._id, status: INVITATION_STATUS.PENDING }).populate(POPULATE_INVITATION).sort({ sentAt: 1 });
  const entries = await Entry.find({ team: team._id }).sort({ sequence: -1 });
  return teamView(team, { invitations, entries });
}

/** Loads a team for a membership change: registration must be open and the roster unlocked. */
async function loadChangeableTeam(teamId, now) {
  const team = await Team.findById(teamId).populate("event");
  if (!team) throw notFound("Team not found.");
  if (!isOpen(team.event, now)) throw badRequest("Team changes are allowed only while registration is open.");
  if (team.locked) throw conflict("The roster is locked while the team has an active entry.");
  return team;
}

function assertCaptain(team, user) {
  if (!sameId(team.captain, user._id)) throw forbidden("Only the team captain can do this.");
}

// ── Handlers ─────────────────────────────────────────────────────────────

/** GET /api/teams/mine — every team the participant belongs to. */
export const myTeams = asyncHandler(async (req, res) => {
  const teams = await Team.find({ members: req.user._id }).populate(POPULATE_TEAM).sort({ createdAt: -1 });
  res.json({ teams: await Promise.all(teams.map(presentTeam)) });
});

/** GET /api/teams/:id — members only. */
export const getTeam = asyncHandler(async (req, res) => {
  const team = await Team.findById(req.params.id).populate(POPULATE_TEAM);
  if (!team || !isMember(team, req.user._id)) throw notFound("Team not found.");
  res.json({ team: await presentTeam(team) });
});

/** POST /api/teams { eventCode, name } — form a team and become its captain. */
export const createTeam = asyncHandler(async (req, res) => {
  const name = String(req.body.name || "").trim();
  if (!name) throw badRequest("Give your team a name.");

  const teamId = await runExclusive(async ({ now }) => {
    const event = await Event.findOne({ code: String(req.body.eventCode || "").toUpperCase(), published: true });
    if (!event || event.format !== FORMATS.COMPETITION) throw notFound("Competition not found.");
    if (!isOpen(event, now)) throw badRequest(`${event.code} is not open for registration.`);
    if (await Team.exists({ event: event._id, members: req.user._id })) throw conflict(`You already belong to a team in ${event.code}.`);
    const nameTaken = await Team.findOne({ event: event._id, name }).collation({ locale: "en", strength: 2 });
    if (nameTaken) throw conflict(`A team named “${name}” already exists in ${event.code}.`);

    const [team] = await Team.create([{ name, event: event._id, captain: req.user._id, members: [req.user._id] }]);
    await Invitation.expirePendingFor(req.user._id, event._id, now);
    return team._id;
  });

  const team = await Team.findById(teamId).populate(POPULATE_TEAM);
  res.status(201).json({ team: await presentTeam(team) });
});

/** POST /api/teams/:id/invitations { email } — captain invites a registered participant. */
export const inviteMember = asyncHandler(async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  await runExclusive(async ({ now }) => {
    const team = await loadChangeableTeam(req.params.id, now);
    assertCaptain(team, req.user);
    if (team.members.length >= TEAM_SIZE.MAX) throw conflict(`A team can have at most ${TEAM_SIZE.MAX} members, captain included.`);

    const recipient = await User.findOne({ email, role: ROLES.PARTICIPANT });
    if (!recipient) throw notFound("No registered participant uses that email.");
    if (isMember(team, recipient._id)) throw conflict(`${recipient.name} is already on this team.`);
    if (await Team.exists({ event: team.event._id, members: recipient._id })) throw conflict(`${recipient.name} already belongs to a team in ${team.event.code}.`);
    if (await Invitation.exists({ team: team._id, recipient: recipient._id, status: INVITATION_STATUS.PENDING })) {
      throw conflict(`${recipient.name} already has an outstanding invitation from this team.`);
    }

    await Invitation.create([{ team: team._id, event: team.event._id, sender: req.user._id, recipient: recipient._id, sentAt: now }]);
    await notify([recipient._id], { action: NOTICE.INVITATION_RECEIVED, event: team.event, team, at: now, detail: `From ${req.user.name}` });
  });
  const team = await Team.findById(req.params.id).populate(POPULATE_TEAM);
  res.status(201).json({ team: await presentTeam(team) });
});

/** POST /api/teams/:id/leave — non-captain members leave while the roster is unlocked. */
export const leaveTeam = asyncHandler(async (req, res) => {
  await runExclusive(async ({ now }) => {
    const team = await loadChangeableTeam(req.params.id, now);
    if (!isMember(team, req.user._id)) throw notFound("Team not found.");
    if (sameId(team.captain, req.user._id)) throw conflict("Transfer leadership to another member before leaving.");
    await Team.updateOne({ _id: team._id }, { $pull: { members: req.user._id } });
  });
  res.json({ message: "You left the team." });
});

/** POST /api/teams/:id/transfer { memberId } — captain hands leadership to an accepted member. */
export const transferCaptaincy = asyncHandler(async (req, res) => {
  await runExclusive(async ({ now }) => {
    const team = await loadChangeableTeam(req.params.id, now);
    assertCaptain(team, req.user);
    if (sameId(req.body.memberId, req.user._id) || !isMember(team, req.body.memberId)) throw badRequest("Choose another accepted member of this team.");
    await Team.updateOne({ _id: team._id }, { captain: req.body.memberId });
  });
  const team = await Team.findById(req.params.id).populate(POPULATE_TEAM);
  res.json({ team: await presentTeam(team) });
});

/** POST /api/teams/:id/entry — captain enters the team with all 2–4 accepted members. */
export const enterTeam = asyncHandler(async (req, res) => {
  const entry = await runExclusive(async ({ now, sequence }) => {
    const team = await Team.findById(req.params.id).populate("event");
    if (!team || !isMember(team, req.user._id)) throw notFound("Team not found.");
    assertCaptain(team, req.user);
    if (team.locked) throw conflict("This team already has an active entry.");
    if (team.members.length < TEAM_SIZE.MIN || team.members.length > TEAM_SIZE.MAX) {
      throw badRequest(`A team entry needs ${TEAM_SIZE.MIN} to ${TEAM_SIZE.MAX} accepted members.`);
    }
    const members = await User.find({ _id: { $in: team.members } });
    const captain = members.find((m) => sameId(m, team.captain));
    return submitEntry({ event: team.event, team, captain, members, now, sequence });
  });
  res.status(201).json({ entry: entryView(entry) });
});
