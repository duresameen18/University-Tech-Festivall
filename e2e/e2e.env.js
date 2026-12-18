import dotenv from "dotenv";
import { fileURLToPath } from "node:url";

/**
 * E2E settings. The Atlas connection comes from server/.env; the database name
 * is always replaced with "<name>_e2e" so tests never touch real data.
 */
const { parsed = {} } = dotenv.config({ path: fileURLToPath(new URL("../server/.env", import.meta.url)) });
const baseUri = process.env.MONGODB_URI || parsed.MONGODB_URI;
if (!baseUri) throw new Error("Set MONGODB_URI in server/.env before running e2e tests.");

const [credentials, rest] = [baseUri.slice(0, baseUri.lastIndexOf("@") + 1), baseUri.slice(baseUri.lastIndexOf("@") + 1)];
const [hostAndDb, query = ""] = rest.split("?");
const host = hostAndDb.split("/")[0];
const dbName = `${hostAndDb.split("/")[1] || "techfest"}_e2e`;

const apiPort = 5099;
const clientPort = 5199;

export const E2E = {
  mongoUri: `${credentials}${host}/${dbName}${query ? `?${query}` : ""}`,
  dbName,
  apiPort,
  clientPort,
  apiUrl: `http://localhost:${apiPort}/api`,
  clientUrl: `http://localhost:${clientPort}`,
  firstDate: "2027-03-01",
  // Throwaway accounts that exist only in the reset e2e database.
  password: "E2e-Demo-Pass-27",
  accounts: {
    admin: "admin@e2e.test",
    organizer1: "organizer1@e2e.test",
    organizer2: "organizer2@e2e.test",
    participant: "participant@e2e.test",
  },
};
