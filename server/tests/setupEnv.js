/**
 * Imported first by helpers.js so config/env.js reads these values.
 * Keys set here (even to "") are not overridden by server/.env, which keeps
 * tests isolated from local secrets and demo settings.
 */
process.env.JWT_SECRET = "test-secret";
process.env.MONGODB_URI = "mongodb://in-memory"; // replaced by the in-memory replica set
for (const key of ["DEMO_LOGIN", "ADMIN_EMAIL", "ORGANIZER1_EMAIL", "ORGANIZER2_EMAIL", "PARTICIPANT_EMAIL"]) {
  process.env[key] = "";
}
