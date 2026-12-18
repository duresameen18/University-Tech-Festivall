/** An entry as it appears in a member's history or an organizer's roster list. */
export const entryView = (entry, { blockingMembers } = {}) => ({
  id: String(entry._id),
  entryId: entry.entryId,
  eventCode: entry.eventCode,
  format: entry.format,
  teamId: entry.team ? String(entry.team._id || entry.team) : null,
  teamName: entry.teamName,
  captainId: String(entry.captain),
  captain: entry.roster.find((m) => String(m.user) === String(entry.captain)) || null,
  division: entry.division,
  roster: entry.roster.map((m) => ({ id: String(m.user), name: m.name, email: m.email })),
  status: entry.status,
  submittedAt: entry.submittedAt,
  confirmedAt: entry.confirmedAt,
  endedAt: entry.endedAt,
  withdrawalReason: entry.withdrawalReason,
  ...(blockingMembers ? { blockingMembers: blockingMembers.map((m) => ({ id: String(m.user), name: m.name, email: m.email })) } : {}),
});
