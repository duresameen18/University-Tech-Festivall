import mongoose from "mongoose";

const versionSchema = new mongoose.Schema({
  Design: { type: Number, required: true, min: 0, max: 100 },
  Execution: { type: Number, required: true, min: 0, max: 100 },
  Impact: { type: Number, required: true, min: 0, max: 100 },
  at: { type: Date, required: true },
}, { _id: false });

const evaluationSchema = new mongoose.Schema({
  event: { type: mongoose.Schema.Types.ObjectId, ref: "Event", required: true },
  entry: { type: mongoose.Schema.Types.ObjectId, ref: "Entry", required: true },
  judge: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  draft: { type: Object, default: null },
  submitted: { type: Object, default: null },
  versions: { type: [versionSchema], default: [] },
}, { timestamps: true });

evaluationSchema.index({ event: 1, entry: 1, judge: 1 }, { unique: true });
export default mongoose.model("Evaluation", evaluationSchema);
