import mongoose, { type Model, Schema, model } from "mongoose";

/** A password reset link that still works. One per person, so a new link replaces the last. */
export interface PasswordResetDoc {
  /** The user's id. */
  _id: string;
  /** SHA-256 of the token in the link; the token itself is never stored. */
  tokenHash: string;
  expiresAt: Date;
}

const passwordResetSchema = new Schema<PasswordResetDoc>(
  {
    _id: { type: String, required: true },
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
  },
  { versionKey: false, timestamps: false, collection: "password_resets" },
);

passwordResetSchema.index({ tokenHash: 1 }, { unique: true });
// MongoDB clears out expired links by itself.
passwordResetSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const PasswordResetModel: Model<PasswordResetDoc> =
  (mongoose.models.PasswordReset as Model<PasswordResetDoc> | undefined) ??
  model<PasswordResetDoc>("PasswordReset", passwordResetSchema);
