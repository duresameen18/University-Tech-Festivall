import mongoose from "mongoose";

const idempotencySchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  operation: { type: String, required: true },
  response: { type: mongoose.Schema.Types.Mixed, required: true },
}, { timestamps: true });

export default mongoose.model("Idempotency", idempotencySchema);
