import mongoose from "mongoose";
import { INVITATION_STATUS } from "../config/constants.js";

/** A captain's invitation to join a team. Times use the festival clock. */
const invitationSchema = new mongoose.Schema(
  {
    team: { type: mongoose.Schema.Types.ObjectId, ref: "Team", required: true },
    event: { type: mongoose.Schema.Types.ObjectId, ref: "Event", required: true },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    status: { type: String, enum: Object.values(INVITATION_STATUS), default: INVITATION_STATUS.PENDING },
    sentAt: { type: Date, required: true },
    respondedAt: { type: Date, default: null }, // when it was accepted, declined, revoked or expired
  },
  { timestamps: true }
);

/** Expires a participant's pending invitations for one competition (on joining or forming a team). */
invitationSchema.statics.expirePendingFor = function expirePendingFor(recipientId, eventId, at) {
  return this.updateMany(
    { recipient: recipientId, event: eventId, status: INVITATION_STATUS.PENDING },
    { status: INVITATION_STATUS.EXPIRED, respondedAt: at }
  );
};

invitationSchema.index({ recipient: 1, event: 1, status: 1 });
invitationSchema.index({ team: 1, status: 1 });

export default mongoose.model("Invitation", invitationSchema);
