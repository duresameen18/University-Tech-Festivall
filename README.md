# University Technology Festival — MERN Application

A starter implementation for CSC336 Task 1 (P11). Built with React + Vite, Express, MongoDB/Mongoose and JWT authentication.

## Requirements
- Node.js 20+ and npm
- MongoDB Atlas connection string or local MongoDB
- VS Code

## 1. Install
Open this folder in VS Code. Open a terminal in the project root:

```bash
npm run install:all
```

## 2. Configure backend
Copy `server/.env.example` to `server/.env` and fill in:
- `MONGO_URI`: MongoDB connection string
- `JWT_SECRET`: long random secret
- `CLIENT_URL`: `http://localhost:5173`
- `PORT`: `5000`

## 3. Start
Use two terminals:

Terminal 1:
```bash
npm run dev:server
```

Terminal 2:
```bash
npm run dev:client
```

Open http://localhost:5173

## 4. First administrator
For security, public registration creates participants only. Create the first administrator directly in MongoDB using the seed script:

```bash
npm run seed:admin
```

Set `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` in `server/.env` before running it. Then sign in.

## Important implementation notes
- All stored festival timestamps use Pakistan time (`Asia/Karachi`) and minute precision.
- The administrator advances the stored festival clock manually; it does not run from the server's real clock.
- Event state is calculated from the stored festival clock.
- Workshop publication checks all published workshop windows at the same fee. It rejects a third simultaneous window, including future overlaps. Windows that touch at a closing/opening boundary do not overlap.
- Event codes are immutable and unique; only uppercase A–Z and digits are accepted.
- Only the owner or administrator can manage an event. After a published event opens, only title and description can be edited.
- This project is a strong working foundation, but you must test it with your own MongoDB account, deploy it over HTTPS, and verify every rubric item before submission. Do not commit `.env`.

## Suggested test plan
1. Create admin with seed script.
2. Sign in as admin and configure festival title, first date and initial clock.
3. Create two organizer accounts from Admin > Users.
4. Sign out and sign in as each organizer; create events.
5. Publish at least seven events across Workshop and Competition and Upcoming/Open/Closed states.
6. Test same-fee workshop overlap validation with two and then three overlapping windows.
7. Test filters, sorting, pagination, refresh, direct URL access and role restrictions.
8. Test on a fresh browser and mobile viewport.
