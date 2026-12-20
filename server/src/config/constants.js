/** Business constants from the CSC336 specification. Change rules here, not in code. */

export const ROLES = Object.freeze({
  ADMIN: "Admin",
  ORGANIZER: "Organizer",
  PARTICIPANT: "Participant",
  JUDGE: "Judge",
});

export const FORMATS = Object.freeze({ WORKSHOP: "Workshop", COMPETITION: "Competition" });

export const DIVISIONS = ["A", "B", "C"];
/** Waiting-list rank within an event: division C, then A, then B. */
export const DIVISION_RANK = Object.freeze({ C: 0, A: 1, B: 2 });

/** Maximum confirmed entries per participant across the festival. */
export const ENTRY_ALLOWANCE = 4;
export const TEAM_SIZE = Object.freeze({ MIN: 2, MAX: 4 });

export const ENTRY_STATUS = Object.freeze({
  CONFIRMED: "Confirmed",
  WAITING: "Waiting",
  WITHDRAWN: "Withdrawn",
  EXPIRED: "Expired",
});
export const ACTIVE_STATUSES = [ENTRY_STATUS.CONFIRMED, ENTRY_STATUS.WAITING];

export const INVITATION_STATUS = Object.freeze({
  PENDING: "Pending",
  ACCEPTED: "Accepted",
  DECLINED: "Declined",
  REVOKED: "Revoked",
  EXPIRED: "Expired",
});

export const NOTICE = Object.freeze({
  INVITATION_RECEIVED: "Invitation received",
  INVITATION_REVOKED: "Invitation revoked",
  INVITATION_ACCEPTED: "Invitation accepted",
  INVITATION_DECLINED: "Invitation declined",
  ENTRY_CONFIRMED: "Entry confirmed",
  ENTRY_WAITING: "Added to waiting list",
  ENTRY_PROMOTED: "Promoted from waiting list",
  ENTRY_WITHDRAWN: "Entry withdrawn",
  WAITING_EXPIRED: "Waiting list expired",
  SESSION_ASSIGNED: "Session assigned",
  EVENT_CANCELED: "Event canceled",
  RANKING_PUBLISHED: "Results published",
  RANKING_CHANGED: "Ranking changed",
  APPEAL_ACCEPTED: "Appeal accepted",
  APPEAL_REJECTED: "Appeal rejected",
});

export const EVENT_RULES = Object.freeze({
  CAPACITY_MIN: 1,
  CAPACITY_MAX: 28,
  FEE_MAX: 4500,
  FESTIVAL_DAYS: 3,
  MAX_SAME_FEE_WORKSHOPS: 2,
});

export const TIMEZONE_OFFSET = "+05:00"; // Pakistan Standard Time
