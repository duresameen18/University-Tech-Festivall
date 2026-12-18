 # University Technology Festival

A full-stack University Technology Festival management platform built
with the **MERN stack**. The application supports festival
administration, event publishing and management, participant
registration, and role-based dashboards.

## Live Application

-   **Frontend:** https://university-tech-festivall-aiwm.vercel.app/
-   **Backend API:** https://university-tech-festivall.vercel.app/
-   **API health check:**
    https://university-tech-festivall.vercel.app/api/health

> The frontend and backend are deployed as separate Vercel projects. The
> frontend is the link to share with users. The backend URL is provided
> for API testing.

## Source Code

-   **GitHub repository:**
    https://github.com/duresameen18/University-Tech-Festivall
-   **Branch:** `main`

## Features

-   Role-based access for administrators, organizers, judges, and
    participants.
-   User registration and sign-in.
-   Festival configuration, including festival title, first date, and
    festival clock.
-   Event creation, publishing, and management.
-   Event browsing and event details.
-   Participant event registration and dashboard.
-   User and account management.
-   Festival event states: Upcoming, Open, and Closed.

## Technology Stack

  Layer            Technologies
  ---------------- -------------------------
  Frontend         React, Vite, Axios
  Backend          Node.js, Express.js
  Database         MongoDB Atlas, Mongoose
  Authentication   JSON Web Tokens (JWT)
  Deployment       Vercel

## Test Accounts

Use these accounts to test the application. Replace each password
placeholder with the **actual password** for the corresponding account
before sharing this README with your instructor.

  Role            Email                       Password
  --------------- --------------------------- -------------------------------
  Administrator   admin@utf.edu.pk            AdminPassword123!
  Organizer 1     organizer1@utf.edu.pk      12345678
  Organizer 2     organizer2@utf.edu.pk      12345678
  Judge           judge@utf.edu.pk            12345678
  Participant     ahmed@utf.edu.pk             Ahmed@12345

**Important:** Confirm that each listed account has been created and can
sign in before submitting the credentials. Do not guess passwords or
list accounts that do not exist.

## Getting Started Locally

### Prerequisites

-   Node.js and npm
-   A MongoDB Atlas database or local MongoDB instance
-   Git

### 1. Clone the repository

``` bash
git clone https://github.com/duresameen18/University-Tech-Festivall.git
cd University-Tech-Festival
```

### 2. Install backend dependencies

``` bash
cd server
npm install
```

### 3. Configure backend environment variables

Create a `server/.env` file. Use your own private values:

``` env
PORT=5000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_long_random_secret
CLIENT_URL=http://localhost:5173
ADMIN_EMAIL=admin@utf.edu.pk
ADMIN_PASSWORD=your_admin_password
```

Do not commit `.env` or share its secret values publicly.

### 4. Start the backend

From the `server` directory:

``` bash
npm run dev
```

The backend runs locally at `http://localhost:5000`.

### 5. Install frontend dependencies

Open a second terminal at the project root:

``` bash
cd client
npm install
```

### 6. Configure the frontend API URL

Create `client/.env` with:

``` env
VITE_API_URL=http://localhost:5000/api
```

`VITE_` variables are included in the browser bundle. Only put
non-secret values such as the public API URL in them. Never put database
credentials or JWT secrets in frontend variables.

### 7. Start the frontend

From the `client` directory:

``` bash
npm run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`.

## API Health Check

When the backend is running, visit:

``` text
http://localhost:5000/api/health
```

A successful response is:

``` json
{
  "ok": true,
  "message": "Festival API is running"
}
```

## Environment Variable Security

-   Keep `server/.env` private and excluded from Git.
-   Never commit MongoDB connection strings, database passwords, JWT
    secrets, or other private keys.
-   Set production environment variables in the backend hosting
    project's environment-variable settings.
-   The frontend `VITE_API_URL` is public by design and should contain
    only the API base URL.

## Developer

**Dur e Sameen**\
BS Software Engineering\
COMSATS University Islamabad, Abbottabad Campus

