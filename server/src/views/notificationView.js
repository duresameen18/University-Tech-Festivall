export const notificationView = (notice) => ({
  id: String(notice._id),
  action: notice.action,
  eventCode: notice.eventCode,
  teamName: notice.teamName,
  entryId: notice.entryId,
  detail: notice.detail,
  issuedAt: notice.issuedAt,
  read: notice.read,
});
