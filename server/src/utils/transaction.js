import mongoose from "mongoose";
import Festival from "../models/Festival.js";
import { badRequest } from "./httpError.js";

/**
 * Runs `work` as one atomic, serialized unit.
 *
 * Every call first increments Festival.revision inside a transaction, so concurrent
 * calls write-conflict on that document and MongoDB retries them one after another.
 * Simultaneous requests therefore behave exactly like sequential ones, and any thrown
 * error rolls back every record and notice written by `work`.
 *
 * `work` receives { festival, now, sequence }: `now` is the festival clock and
 * `sequence` is a unique, increasing number used to order same-minute requests.
 */
export async function runExclusive(work) {
  return mongoose.connection.transaction(async () => {
    const festival = await Festival.findOneAndUpdate({}, { $inc: { revision: 1 } }, { new: true });
    if (!festival) throw badRequest("The administrator must configure the festival first.");
    return work({ festival, now: festival.clock, sequence: festival.revision });
  });
}
