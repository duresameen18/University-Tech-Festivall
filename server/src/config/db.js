import mongoose from "mongoose";
import { env, assertEnv } from "./env.js";

// Every query inside runExclusive() automatically joins its transaction.
mongoose.set("transactionAsyncLocalStorage", true);
mongoose.set("strictQuery", true);

let connecting = null;

/** Connects once and reuses the connection (important for serverless cold starts). */
export function connectDB(uri = env.mongoUri) {
  if (mongoose.connection.readyState === 1) return Promise.resolve(mongoose.connection);
  if (!connecting) {
    if (uri === env.mongoUri) assertEnv();
    connecting = mongoose.connect(uri).catch((error) => {
      connecting = null;
      throw error;
    });
  }
  return connecting;
}

export function disconnectDB() {
  connecting = null;
  return mongoose.disconnect();
}
