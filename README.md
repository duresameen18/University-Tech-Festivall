# University Technology Festival

Full-stack festival registration platform for **CSC336 Web Technologies — Task 2 (P11)**.
Participants enter workshops individually and competitions as teams, join waiting lists,
manage invitations and receive notices. Organizers inspect their own events and administrators
run the festival clock.

Built with the **MERN stack** and an **MVC** architecture.

| | |
|---|---|
| **Live app** | https://techfest-p11.vercel.app |
| **API** | https://techfest-p11-api.vercel.app/api/health |
| **Repository** | https://github.com/duresameen18/University-Tech-Festivall (branch `main`) |

---

## Contents

1. [Features by role](#features-by-role)
2. [Technology stack](#technology-stack)
3. [Architecture](#architecture)
4. [Folder structure](#folder-structure)
5. [Business rules and where they live](#business-rules-and-where-they-live)
6. [API reference](#api-reference)
7. [Getting started](#getting-started)
8. [Testing](#testing)
9. [Deployment](#deployment)
10. [Security](#security)

---

## Features by role

**Participant**
- Browse events with **vacancies, queue size and personal status** for each event.
- Request a workshop place, or join its waiting list when it is full.
- Form a named competition team, invite registered participants by email, transfer captaincy and leave a team.
- Captains enter the whole team (2–4 accepted members) in one submission.
- Dashboard with **confirmations, remaining allowance (max 4)** and full entry history (entry ID, original roster, captain, submission and confirmation times, status).
- Invitations page with **received** and **sent** invitations, each showing its outcome (accepted, declined, revoked, expired).
- Notifications with persistent read/unread state and an unread badge in the navigation bar.

**Organizer**
- Create, edit, publish and unpublish events (Task 1 rules kept).
- **Inspection view** for each owned event: capacity, occupancy, vacancies, queue size, ordered claims, rosters, entry statuses and the members blocking each claim.
- Withdraw an entry from an owned event (a reason is required).

**Administrator**
- Configure the festival and **advance the festival clock**. Every closing time the advance crosses takes effect.
- Create organizer and judge accounts, search users and view totals.

Every view has its own URL, so direct links and page refreshes work. The navigation collapses into a menu on mobile.

---

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | React 18, React Router 6, Vite, Axios, lucide-react |
| Backend | Node.js, Express 4 |
| Database | MongoDB Atlas (replica set), Mongoose 8 |
| Auth | JSON Web Tokens, bcrypt |
| Tests | `node:test`, Supertest, mongodb-memory-server |
| Hosting | Vercel (two projects: `client/` and `server/`) over HTTPS |

---

## Architecture

The backend follows **Model–View–Controller**:

```
HTTP request
   │
   ▼
routes/        maps URL + verb → controller, applies auth/role middleware
   │
   ▼
controllers/   validates input, checks permissions, runs the use-case
   │      └──► services/   rules shared by several controllers (allocation, closing, notices)
   ▼
models/        Mongoose schemas = the data and its constraints
   │
   ▼
views/         shape documents into JSON responses (never leak password hashes)
```

The **React client** is the presentation layer. It renders those JSON views.

`services/` is the only folder outside plain MVC. It holds rules that several controllers need, such as
"settle the waiting lists after a withdrawal", so that each rule is written exactly once.

### Concurrency and atomicity

The specification requires that simultaneous requests follow the same rules and that invalid actions
leave every record unchanged. Every state-changing action runs through
[`runExclusive()`](server/src/utils/transaction.js):

1. It opens a MongoDB transaction and increments `Festival.revision`.
2. Concurrent transactions therefore conflict on that one document, so MongoDB retries them **one after another**.
3. Any thrown error aborts the transaction, so records **and notices** are rolled back together.
4. The new revision doubles as the entry `sequence`. This orders waiting requests strictly, even when the festival clock shows the same minute.

The test suite fires parallel requests to check this: six people racing for one seat, five duplicate submissions and parallel requests that would exceed the allowance.

---

## Folder structure

```
.
├── package.json                 Root scripts that drive both apps
├── e2e/                         Playwright browser tests + the recorded demo video
├── server/                      Express API
│   ├── server.js                Local entry point: connect DB, listen
│   ├── api/index.js             Vercel serverless entry point (exports the app)
│   ├── vercel.json              Routes every request to api/index.js
│   ├── .env.example             Every environment variable, documented
│   ├── scripts/seed.js          Idempotent demo data (accounts from env, open events)
│   ├── tests/                   Business-rule tests on an in-memory replica set
│   └── src/
│       ├── app.js               Express app: CORS, JSON, /api routes, errors
│       ├── config/
│       │   ├── env.js           Reads and validates environment variables
│       │   ├── db.js            Cached Mongoose connection
│       │   └── constants.js     Roles, statuses, limits, division ranking
│       ├── models/              User, Festival, Event, Team, Invitation, Entry, Notification
│       ├── views/               JSON presenters, one per resource
│       ├── controllers/         auth, user, festival, event, entry, team, invitation, notification
│       ├── services/
│       │   ├── allocationService.js   Submit, withdraw, settle waiting claims
│       │   ├── closingService.js      Apply closing times crossed by a clock advance
│       │   └── notificationService.js Create one dated notice per recipient
│       ├── routes/              One router per resource + index.js
│       ├── middleware/          auth (protect / optionalAuth / allow), asyncHandler, ensureDb, errorHandler
│       └── utils/               httpError, time (event state), transaction (runExclusive)
│
└── client/                      React single-page app
    ├── vercel.json              SPA rewrite so direct links work
    ├── .env.example
    └── src/
        ├── main.jsx             Bootstraps router + auth provider
        ├── App.jsx              Route table (one URL per view, role guards)
        ├── api/                 Axios client and one function per endpoint
        ├── context/             AuthContext: session, festival, unread count
        ├── hooks/               useResource (load / reload), useAction (submit + messages)
        ├── components/          Layout, RequireRole, EventCard, StatusBadge, Field, Alert, ...
        ├── pages/
        │   ├── public/          Home, Events, EventDetails, Auth, NotFound
        │   ├── participant/     Dashboard, Teams, TeamDetails, Invitations, Notifications, Profile
        │   ├── organizer/       Dashboard, ManageEvents, EventMonitor
        │   └── admin/           AdminDashboard, Users
        ├── utils/format.js      Money and Pakistan-time formatting
        └── styles/global.css    Stylesheet
```

---

## Business rules and where they live

| Rule (P11) | Implementation |
|---|---|
| Max **4 confirmed entries** per participant, including closed events; team confirmations count for every member | `ENTRY_ALLOWANCE`, `confirmedCounts()` in `allocationService.js` |
| Free place + someone at the limit → **declined**; full event → may **wait** even at the limit; waiting uses no allowance | `submitEntry()` |
| No duplicate active entry; nobody in two active entries for one event | `submitEntry()` duplicate check inside `runExclusive` |
| Queue order: division **C → A → B**, then earliest request (same minute included); a blocked entry keeps its place | `byQueuePriority`, `settleWaitingClaims()` |
| After a confirmed withdrawal, settle every open event; earliest closing first, ties by event code **as text**; never displace confirmations | `settleWaitingClaims()` |
| Promotion keeps the original entry ID and submission time | `settleWaitingClaims()` only changes status and `confirmedAt` |
| Withdrawal by entrant, recorded captain or event owner (owner must give a reason), before closing; repeats have no effect; only confirmed entries release a place | `withdrawEntry()` |
| Teams: one per person per competition, max 4 including captain; only the captain invites, revokes and enters (with 2–4 members) | `teamController.js` |
| No second outstanding invitation for the same person; invitations reserve no place; only the recipient accepts or declines | `teamController.inviteMember`, `invitationController.js` |
| Joining or forming a team expires the person's other pending invitations for that competition | `Invitation.expirePendingFor()` |
| Confirmation or waiting **locks** roster and captaincy and expires outstanding invitations; withdrawal unlocks | `lockTeam()` in `submitEntry`, `withdrawEntry()` |
| Leave or transfer only while unlocked and registration is open; the captain must transfer before leaving | `teamController.leaveTeam` / `transferCaptaincy` |
| At closing: waiting entries and invitations expire, waiting teams unlock, confirmations stand; **every** crossed closing applies | `closingService.processClosings()` |
| One dated notice per recipient per change; none for rejected or repeated actions; read state persists | `notificationService.notify()` inside the same transaction |
| Organizers inspect only their own events | `eventController.monitorEvent` (owner or admin) |
| The festival clock governs all activity | Every timestamp uses `festival.clock`; the clock moves only via **Advance clock** |

---

## API reference

All routes are prefixed with `/api`. Auth uses `Authorization: Bearer <token>`.

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/health` | public | Health check |
| POST | `/auth/register` · `/auth/login` | public | Participant sign-up, sign-in |
| GET | `/auth/me` | signed in | Current user |
| GET | `/festival` | public | Festival settings and clock |
| PUT | `/festival` | admin | Configure title / first date (initial clock on creation) |
| PATCH | `/festival/clock` | admin | Advance clock; returns events closed |
| GET | `/events` · `/events/:code` | public | Events with vacancies, queue size, `myStatus` |
| POST · PUT | `/events` · `/events/:code` | organizer / owner | Create / edit event |
| PATCH | `/events/:code/publish` | owner | Publish or unpublish before opening |
| GET | `/events/:code/monitor` | owner, admin | Claims, rosters, blocking members |
| GET | `/entries/mine` | participant | History + allowance |
| POST | `/entries` | participant | Workshop request `{ eventCode }` |
| POST | `/entries/:id/withdraw` | entrant, captain, owner | Withdraw `{ reason }` |
| GET · POST | `/teams/mine` · `/teams` | participant | My teams / form team `{ eventCode, name }` |
| GET | `/teams/:id` | member | Team details |
| POST | `/teams/:id/invitations` | captain | Invite `{ email }` |
| POST | `/teams/:id/entry` | captain | Enter the team |
| POST | `/teams/:id/transfer` · `/teams/:id/leave` | captain · member | Transfer captaincy `{ memberId }` / leave |
| GET | `/invitations/mine` | participant | Received and sent |
| POST | `/invitations/:id/accept` · `decline` · `revoke` | recipient · recipient · captain | Respond / revoke |
| GET | `/notifications` · `/notifications/unread-count` | signed in | Notices |
| PATCH | `/notifications/:id/read` · `/notifications/read-all` | signed in | Mark read |
| GET · POST | `/users` · `/users/counts` | admin | Search / create organizer or judge, role totals |
| PUT | `/users/profile` | participant | Edit name and university |

Errors always return `{ "message": "..." }` with a 4xx/5xx status.

### Task 3 scheduling, finance and judging operations

All Task 3 operations use the routes below under `/api`. Mutations require the role shown and use the
festival clock for Pakistan-time decisions. Allocation, payment, cancellation and publishing operations
are serialized with MongoDB transactions.

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET · POST · PUT | `/venues` · `/venues/:code` | Admin | List or create/update a venue |
| PATCH | `/events/:code/allocate` | Owner/Admin | Allocate or move a venue/session; send `venueId`, `sessionDay`, `sessionStart`, `sessionEnd`, optional `expectedVersion` |
| PATCH | `/events/:code/judges` | Owner/Admin | Set exactly three judge IDs in `judgeIds` |
| POST | `/events/:code/cancel` | Admin | Cancel a published event before attendance |
| POST | `/events/:code/attendance/open` | Owner/Admin | Freeze venue, session and roster for attendance |
| POST | `/events/:code/attendance/member` | Owner/Admin | Set `memberId` and `decision` (`Present` or `Absent`) |
| POST | `/events/:code/attendance/finalize` | Owner/Admin | Finalize attendance |
| POST | `/entries/:id/payments` | Participant | Submit an exact outstanding simulated payment with `reference` and `amount` |
| PATCH | `/payments/:id/review` | Admin | Verify or reject a payment; rejection requires `reason` |
| POST | `/entries/:id/refunds` | Admin | Pay one refund installment with `transactionId` and `amount` |
| GET | `/entries/:entryId/history` · `/payments/:reference/history` | Admin | Inspect invoice, payment and refund history |
| GET | `/reports/financial` | Admin | Joint organizer/event financial counts and totals |
| GET | `/events/:code/ranking?version=N` | Public | Inspect a published or historical ranking |
| POST | `/events/:code/publish-ranking` | Owner/Admin | Publish the first ranking or a later appeal ranking |
| POST · PATCH | `/events/:code/entries/:entryId/evaluations` | Judge | Save drafts or submit/revise scores; submit a body with `submit:true` and Design/Execution/Impact |
| POST | `/events/:code/entries/:entryId/appeals` | Captain | File a criterion appeal with `criterion` and `grounds` |
| PATCH | `/appeals/:id/rule` | Admin | Accept with `certifiedScore` or reject with `reason` |
| GET | `/judges/assignments` | Judge | List assigned competitions |
| GET | `/audit/:code` · `/audit` | Admin | Trace allocation, payment, cancellation and ruling actions |

---

## Getting started

**Prerequisites:** Node.js 20+, and a MongoDB **replica set**. A free MongoDB Atlas cluster works;
a standalone local `mongod` does not, because transactions need a replica set.

```bash
# 1. Install both apps
npm run install:all

# 2. Configure the API
cp server/.env.example server/.env     # then fill in real values

# 3. Configure the client
cp client/.env.example client/.env     # VITE_API_URL=http://localhost:5000/api

# 4. Create demo accounts and two open events (safe to re-run)
npm run seed

# 5. Run (two terminals)
npm run dev:server                     # http://localhost:5000
npm run dev:client                     # http://localhost:5173
```

### Environment variables (`server/.env`)

| Variable | Purpose |
|---|---|
| `MONGODB_URI` | MongoDB Atlas connection string |
| `JWT_SECRET` | Long random string used to sign sessions |
| `CLIENT_URL` | Allowed browser origin(s), comma-separated |
| `PORT` | Local port (default 5000) |
| `ADMIN_*`, `ORGANIZER1_*`, `ORGANIZER2_*`, `PARTICIPANT_*` | Emails and passwords for the seeded accounts |
| `FESTIVAL_FIRST_DATE` | First festival day used by the seed (the clock is set to day 1, 10:00 PKT) |
| `DEMO_LOGIN` | `true` shows a **quick sign-in** dropdown on the Sign In page for the seeded accounts. Only emails reach the browser, never passwords. Turn it off after grading. |

`client/.env` holds only `VITE_API_URL`. Anything with the `VITE_` prefix is public, so never put secrets there.

The seed leaves **WS101** (workshop) and **CP201** (competition) open for registration.

---

## Testing

```bash
npm test                 # API: 44 tests on an in-memory MongoDB replica set
cd e2e && npm install && npx playwright install chromium
npm test                 # Browser: 9 end-to-end tests (real API + real client + Atlas)
npm run demo             # Records the full walkthrough and saves TechFest-P11-Demo.mp4 to the Desktop


testing demo credentials 

ADMIN_EMAIL=admin@techfest.pk
ADMIN_PASSWORD=iJfvKz1EEk2F#7a

ORGANIZER1_EMAIL=organizer1@techfest.pk
ORGANIZER1_PASSWORD=W27-u13YvZMo#7a

ORGANIZER2_EMAIL=organizer2@techfest.pk
ORGANIZER2_PASSWORD=0PqXPEEA74o7#7a

PARTICIPANT_EMAIL=participant@techfest.pk
PARTICIPANT_PASSWORD=AVvuPTLXqVtc#7a

FESTIVAL_FIRST_DATE=2027-03-01

# Dedicated judge assessment accounts
JUDGE1_EMAIL=judge1@techfest.pk
JUDGE1_PASSWORD=Judge1-Demo-2026!
JUDGE2_EMAIL=judge2@techfest.pk
JUDGE2_PASSWORD=Judge2-Demo-2026!
JUDGE3_EMAIL=judge3@techfest.pk
JUDGE3_PASSWORD=Judge3-Demo-2026!

 
```

**API tests** (`server/tests/`) go through the real HTTP API:
- `rules.test.js` covers the P11 rules: allowance, the decline at the limit, the waiting list, the C → A → B queue order,
  FIFO within the same minute, blocked claims keeping their place, cross-event settlement (including `W10` < `W9` as text),
  withdrawals, multi-closing clock advances, parallel requests and rollback.
- `api.test.js` covers every endpoint's validation, permissions and edge cases.

**Browser tests** (`e2e/`) run against a dedicated `<db>_e2e` database on the same Atlas cluster.
It is emptied and re-seeded before each run, and real data is never touched.
- `access.spec.js`: role access, quick sign-in, direct links and refresh, not-found page, catalog search and filters
- `mobile.spec.js`: mobile menu and layout
- `demo.spec.js`: the complete P11 journey across admin, both organizers and three participants, asserted at every step and recorded as a video

The first API test run downloads a MongoDB binary (about 600 MB) into `server/node_modules/.cache`.

---

## Deployment

Both apps deploy to Vercel as **separate projects** from the same repository:

| Project | Root directory | Settings |
|---|---|---|
| API | `server` | Env vars: `MONGODB_URI`, `JWT_SECRET`, `CLIENT_URL` (the frontend URL), optional `DEMO_LOGIN` + seed account emails |
| Frontend | `client` | Framework: Vite · Env var: `VITE_API_URL=https://<api-domain>/api` |

1. In MongoDB Atlas, allow access from Vercel (Network Access → `0.0.0.0/0`, or Vercel's IP ranges).
2. Run `npm run seed` locally with `MONGODB_URI` pointing at the production database.
3. Push to `main`; Vercel redeploys both projects. Make sure the deployed commit matches `main`.
4. Submit the live URL, repository URL, commit ID (`git rev-parse HEAD`) and the account credentials **privately**.

---

## Security

- Passwords are hashed with bcrypt. Password hashes are never returned by the API.
- Every protected route checks the session **and** the role on the server. The client-side guards are only for convenience.
- All `.env` files are git-ignored. The seed reads every credential from the environment, so **no credentials are in the repository**.
- User search input is escaped before it is used in a regular expression.

---

**Developer:** Dur e Sameen · BS Software Engineering · COMSATS University Islamabad, Abbottabad Campus
