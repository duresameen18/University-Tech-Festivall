import client from "./client.js";

/** One function per API call, grouped by resource. Each resolves to the response body. */
const data = (request) => request.then((response) => response.data);

export const authApi = {
  login: (body) => data(client.post("/auth/login", body)),
  register: (body) => data(client.post("/auth/register", body)),
  me: () => data(client.get("/auth/me")),
  demoAccounts: () => data(client.get("/auth/demo")),
  demoLogin: (account) => data(client.post("/auth/demo", { account })),
};

export const festivalApi = {
  get: () => data(client.get("/festival")),
  configure: (body) => data(client.put("/festival", body)),
  advanceClock: (clock) => data(client.patch("/festival/clock", { clock })),
};

export const eventApi = {
  list: (params) => data(client.get("/events", { params })),
  get: (code) => data(client.get(`/events/${code}`)),
  monitor: (code) => data(client.get(`/events/${code}/monitor`)),
  create: (body) => data(client.post("/events", body)),
  update: (code, body) => data(client.put(`/events/${code}`, body)),
  setPublished: (code, published) => data(client.patch(`/events/${code}/publish`, { published })),
};

export const entryApi = {
  mine: () => data(client.get("/entries/mine")),
  enterWorkshop: (eventCode) => data(client.post("/entries", { eventCode })),
  withdraw: (id, reason) => data(client.post(`/entries/${id}/withdraw`, { reason })),
};

export const teamApi = {
  mine: () => data(client.get("/teams/mine")),
  get: (id) => data(client.get(`/teams/${id}`)),
  create: (eventCode, name) => data(client.post("/teams", { eventCode, name })),
  invite: (id, email) => data(client.post(`/teams/${id}/invitations`, { email })),
  leave: (id) => data(client.post(`/teams/${id}/leave`)),
  transfer: (id, memberId) => data(client.post(`/teams/${id}/transfer`, { memberId })),
  enter: (id) => data(client.post(`/teams/${id}/entry`)),
};

export const invitationApi = {
  mine: () => data(client.get("/invitations/mine")),
  accept: (id) => data(client.post(`/invitations/${id}/accept`)),
  decline: (id) => data(client.post(`/invitations/${id}/decline`)),
  revoke: (id) => data(client.post(`/invitations/${id}/revoke`)),
};

export const notificationApi = {
  list: () => data(client.get("/notifications")),
  unreadCount: () => data(client.get("/notifications/unread-count")),
  markRead: (id) => data(client.patch(`/notifications/${id}/read`)),
  markAllRead: () => data(client.patch("/notifications/read-all")),
};

export const userApi = {
  list: (params) => data(client.get("/users", { params })),
  create: (body) => data(client.post("/users", body)),
  counts: () => data(client.get("/users/counts")),
  updateProfile: (body) => data(client.put("/users/profile", body)),
};

export const task3Api = {
  venues: {
    list: () => data(client.get("/venues")),
    create: (body) => data(client.post("/venues", body)),
    update: (code, body) => data(client.put(`/venues/${code}`, body)),
  },
  allocate: (code, body) => data(client.patch(`/events/${code}/allocate`, body)),
  assignJudges: (code, judgeIds) => data(client.patch(`/events/${code}/judges`, { judgeIds })),
  cancel: (code) => data(client.post(`/events/${code}/cancel`)),
  attendance: {
    open: (code) => data(client.post(`/events/${code}/attendance/open`)),
    setMember: (code, body) => data(client.post(`/events/${code}/attendance/member`, body)),
    finalize: (code) => data(client.post(`/events/${code}/attendance/finalize`)),
  },
  submitPayment: (entryId, body) => data(client.post(`/entries/${entryId}/payments`, body)),
  reviewPayment: (paymentId, body) => data(client.patch(`/payments/${paymentId}/review`, body)),
  settleRefund: (entryId, body) => data(client.post(`/entries/${entryId}/refunds`, body)),
  entryHistory: (entryId) => data(client.get(`/entries/${entryId}/history`)),
  paymentHistory: (reference) => data(client.get(`/payments/${encodeURIComponent(reference)}/history`)),
  financialReport: (params) => data(client.get("/reports/financial", { params })),
  judgeAssignments: () => data(client.get("/judges/assignments")),
  saveEvaluation: (code, entryId, body) => data(client.post(`/events/${code}/entries/${entryId}/evaluations`, body)),
  publishRanking: (code) => data(client.post(`/events/${code}/publish-ranking`)),
  ranking: (code, version) => data(client.get(`/events/${code}/ranking`, { params: version ? { version } : {} })),
  appeal: (code, entryId, body) => data(client.post(`/events/${code}/entries/${entryId}/appeals`, body)),
  ruleAppeal: (appealId, body) => data(client.patch(`/appeals/${appealId}/rule`, body)),
  audit: (code) => data(client.get(code ? `/audit/${code}` : "/audit")),
};
