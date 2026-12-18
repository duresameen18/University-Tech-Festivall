import { connectDB } from "../config/db.js";

/** Makes sure the database is connected before any API request is handled. */
export async function ensureDb(_req, _res, next) {
  try {
    await connectDB();
    next();
  } catch (error) {
    next(error);
  }
}
