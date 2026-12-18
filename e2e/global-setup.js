import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { E2E } from "./e2e.env.js";

/** Empties the dedicated e2e database and seeds it with known demo accounts. */
export default async function globalSetup() {
  if (!E2E.dbName.endsWith("_e2e")) throw new Error(`Refusing to reset non-e2e database "${E2E.dbName}".`);

  const require = createRequire(new URL("../server/package.json", import.meta.url));
  const mongoose = require("mongoose");
  const connection = await mongoose.createConnection(E2E.mongoUri).asPromise();
  for (const { name } of await connection.db.listCollections().toArray()) {
    await connection.db.collection(name).deleteMany({});
  }
  await connection.close();

  const { accounts, password } = E2E;
  execFileSync("node", ["scripts/seed.js"], {
    cwd: new URL("../server/", import.meta.url),
    stdio: "inherit",
    env: {
      ...process.env,
      MONGODB_URI: E2E.mongoUri,
      FESTIVAL_FIRST_DATE: E2E.firstDate,
      ADMIN_EMAIL: accounts.admin, ADMIN_PASSWORD: password,
      ORGANIZER1_EMAIL: accounts.organizer1, ORGANIZER1_PASSWORD: password,
      ORGANIZER2_EMAIL: accounts.organizer2, ORGANIZER2_PASSWORD: password,
      PARTICIPANT_EMAIL: accounts.participant, PARTICIPANT_PASSWORD: password,
    },
  });
}
