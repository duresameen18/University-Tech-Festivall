import dotenv from "dotenv";

dotenv.config();

/** Typed access to environment variables. Secrets live only in .env / hosting settings. */
export const env = {
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGODB_URI,
  jwtSecret: process.env.JWT_SECRET,
  clientOrigins: (process.env.CLIENT_URL || "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
};

export function assertEnv() {
  const missing = ["MONGODB_URI", "JWT_SECRET"].filter((key) => !process.env[key]);
  if (missing.length) throw new Error(`Missing environment variables: ${missing.join(", ")}`);
}

/**
 * One-click demo sign-in accounts. Active only while DEMO_LOGIN=true; read on every
 * call so it can be switched off in the hosting settings without a code change.
 * Only emails are configured here — passwords are never sent to the browser.
 */
export function demoAccounts() {
  if (process.env.DEMO_LOGIN !== "true") return [];
  return [
    { key: "admin", label: "Administrator", email: process.env.ADMIN_EMAIL },
    { key: "organizer1", label: "Organizer 1", email: process.env.ORGANIZER1_EMAIL },
    { key: "organizer2", label: "Organizer 2", email: process.env.ORGANIZER2_EMAIL },
    { key: "participant", label: "Participant", email: process.env.PARTICIPANT_EMAIL },
  ].filter((account) => account.email);
}
