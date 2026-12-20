import mongoose from "mongoose";

const auditSchema = new mongoose.Schema({
  event: { type: mongoose.Schema.Types.ObjectId, ref: "Event", default: null },
  action: { type: String, required: true },
  actor: { type: mongoose.Schema.Types.Mixed, required: true },
  at: { type: Date, required: true },
  before: { type: mongoose.Schema.Types.Mixed, default: null },
  after: { type: mongoose.Schema.Types.Mixed, default: null },
  details: { type: mongoose.Schema.Types.Mixed, default: null },
  idempotencyKey: { type: String, default: null },
  outcome: { type: String, default: "completed" },
}, { timestamps: true });

auditSchema.index({ event: 1, action: 1, at: 1 });
export default mongoose.model("Audit", auditSchema);
