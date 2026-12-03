import { randomUUID } from "node:crypto";
import { connectDb } from "@/lib/db/connect";
import { UserModel } from "@/lib/db/models/user";
import type { SignInInput, SignUpInput } from "@/lib/domain/auth";
import { isDuplicateKeyError } from "../errors";
import { hashPassword, verifyPassword } from "./passwords";

/** The Auth.js provider of people who sign in with a password; their account id is their email. */
export const PASSWORD_PROVIDER_ID = "password";

/** Matches the person who signs in with this email and a password. */
export const passwordAccount = (email: string) => ({
  accounts: { $elemMatch: { provider: PASSWORD_PROVIDER_ID, providerAccountId: email } },
});

/** Creates an account; false, and creates nothing, when anyone already has the email. */
export async function createAccount({
  name,
  email,
  password,
  birthDate,
  occupationKind,
  occupation,
}: SignUpInput): Promise<boolean> {
  await connectDb();
  if (await UserModel.exists({ email })) return false;
  try {
    await UserModel.create({
      _id: randomUUID(),
      name,
      email,
      accounts: [{ provider: PASSWORD_PROVIDER_ID, providerAccountId: email }],
      passwordHash: await hashPassword(password),
      birthDate,
      occupation: { kind: occupationKind, title: occupation },
    });
    return true;
  } catch (error) {
    // Two sign-ups at once both find the email free; the unique index on accounts stops the second.
    if (isDuplicateKeyError(error)) return false;
    throw error;
  }
}

/** The name behind an email and password, or null when they don't match an account. */
export async function checkPassword({
  email,
  password,
}: SignInInput): Promise<{ name: string | null } | null> {
  await connectDb();
  const user = await UserModel.findOne(passwordAccount(email), { name: 1, passwordHash: 1 }).lean();
  const matches = await verifyPassword(password, user?.passwordHash);
  return user && matches ? { name: user.name } : null;
}
