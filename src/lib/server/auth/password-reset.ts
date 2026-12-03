import { createHash, randomBytes } from "node:crypto";
import { connectDb } from "@/lib/db/connect";
import { PasswordResetModel } from "@/lib/db/models/password-reset";
import { UserModel } from "@/lib/db/models/user";
import { RESET_LINK_MINUTES } from "@/lib/domain/auth";
import { MINUTE_MS } from "@/lib/domain/duration";
import { passwordAccount } from "./accounts";
import { hashPassword } from "./passwords";

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

const liveLink = (token: string, now: Date) => ({
  tokenHash: hashToken(token),
  expiresAt: { $gt: now },
});

/**
 * The token of a new reset link, which cancels the person's last one. Null when nobody signs in
 * with this email and a password.
 */
export async function createResetToken(email: string, now = new Date()): Promise<string | null> {
  await connectDb();
  const user = await UserModel.findOne(passwordAccount(email), { _id: 1 }).lean();
  if (!user) return null;
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + RESET_LINK_MINUTES * MINUTE_MS);
  await PasswordResetModel.updateOne(
    { _id: user._id },
    { $set: { tokenHash: hashToken(token), expiresAt } },
    { upsert: true },
  );
  return token;
}

/** Whether a reset link still works, without using it up. */
export async function isResetTokenLive(token: string, now = new Date()): Promise<boolean> {
  await connectDb();
  return (await PasswordResetModel.exists(liveLink(token, now))) !== null;
}

/** Uses up a reset link to set a new password. The person's email, or null for a dead link. */
export async function resetPassword(
  token: string,
  password: string,
  now = new Date(),
): Promise<string | null> {
  await connectDb();
  // Taking the link out first means that of two tries at once, only one gets through.
  const reset = await PasswordResetModel.findOneAndDelete(liveLink(token, now)).lean();
  if (!reset) return null;
  const user = await UserModel.findByIdAndUpdate(
    reset._id,
    { $set: { passwordHash: await hashPassword(password) } },
    { projection: { email: 1 }, lean: true },
  );
  return user?.email ?? null;
}
