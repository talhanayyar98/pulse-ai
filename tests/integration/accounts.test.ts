import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { connectDb } from "@/lib/db/connect";
import { PasswordResetModel } from "@/lib/db/models/password-reset";
import { UserModel } from "@/lib/db/models/user";
import { RESET_LINK_MINUTES, type SignUpInput } from "@/lib/domain/auth";
import { MINUTE_MS } from "@/lib/domain/duration";
import { checkPassword, createAccount, PASSWORD_PROVIDER_ID } from "@/lib/server/auth/accounts";
import {
  createResetToken,
  isResetTokenLive,
  resetPassword,
} from "@/lib/server/auth/password-reset";
import { upsertUserForAccount } from "@/lib/server/users";

const ADA: SignUpInput = {
  name: "Ada Lovelace",
  email: "ada@example.com",
  password: "engine no. 1",
  birthDate: "1995-12-10",
  occupationKind: "work",
  occupation: "Mathematician",
};
const GOOGLE = { provider: "google", providerAccountId: "123", name: "Ada", image: null };

beforeAll(async () => {
  await connectDb();
  // The unique indexes are what settle the races.
  await Promise.all([UserModel.init(), PasswordResetModel.init()]);
});

beforeEach(async () => {
  await Promise.all([UserModel.deleteMany({}), PasswordResetModel.deleteMany({})]);
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

describe("createAccount", () => {
  it("saves the person, with their password hashed", async () => {
    expect(await createAccount(ADA)).toBe(true);
    const user = await UserModel.findOne({ email: ADA.email }).lean();
    expect(user).toMatchObject({
      name: ADA.name,
      birthDate: ADA.birthDate,
      occupation: { kind: "work", title: "Mathematician" },
    });
    expect(JSON.stringify(user)).not.toContain(ADA.password);
  });

  it("gives an email to only one of several sign-ups at once", async () => {
    const created = await Promise.all(Array.from({ length: 4 }, () => createAccount(ADA)));
    expect(created.filter(Boolean)).toHaveLength(1);
    expect(await UserModel.countDocuments()).toBe(1);
  });

  it("lets different people sign up", async () => {
    expect(await createAccount(ADA)).toBe(true);
    expect(await createAccount({ ...ADA, email: "grace@example.com" })).toBe(true);
  });

  it("refuses the email of someone who signs in with Google", async () => {
    await upsertUserForAccount({ ...GOOGLE, email: "Ada@Example.com" });
    expect(await createAccount(ADA)).toBe(false);
  });
});

describe("checkPassword", () => {
  it("accepts only the right email and password", async () => {
    await createAccount(ADA);
    const { email, password } = ADA;
    expect(await checkPassword({ email, password })).toEqual({ name: ADA.name });
    expect(await checkPassword({ email, password: "engine no. 2" })).toBeNull();
    expect(await checkPassword({ email: "grace@example.com", password })).toBeNull();
  });

  it("signs in to the account that signed up", async () => {
    await createAccount(ADA);
    const user = await UserModel.findOne({ email: ADA.email }).lean();
    // What the sign-in callback does with a password sign-in.
    const id = await upsertUserForAccount({
      provider: PASSWORD_PROVIDER_ID,
      providerAccountId: ADA.email,
      email: ADA.email,
      name: ADA.name,
      image: null,
    });
    expect(id).toBe(user?._id);
  });
});

describe("password reset links", () => {
  const { email } = ADA;
  // The real time: MongoDB clears out links that have expired by its own clock.
  const now = new Date();
  const minutesLater = (minutes: number) => new Date(now.getTime() + minutes * MINUTE_MS);

  async function newToken(): Promise<string> {
    const token = await createResetToken(email, now);
    if (!token) throw new Error("No reset token");
    return token;
  }

  it("changes the password, once", async () => {
    await createAccount(ADA);
    const token = await newToken();
    expect(await isResetTokenLive(token, now)).toBe(true);
    const results = await Promise.all([
      resetPassword(token, "a new engine!", now),
      resetPassword(token, "a new engine!", now),
    ]);
    expect(results.filter(Boolean)).toEqual([email]);
    expect(await isResetTokenLive(token, now)).toBe(false);
    expect(await checkPassword({ email, password: "a new engine!" })).not.toBeNull();
    expect(await checkPassword({ email, password: ADA.password })).toBeNull();
  });

  it("expires", async () => {
    await createAccount(ADA);
    const token = await newToken();
    expect(await isResetTokenLive(token, minutesLater(RESET_LINK_MINUTES - 1))).toBe(true);
    expect(await resetPassword(token, "a new engine!", minutesLater(RESET_LINK_MINUTES))).toBe(
      null,
    );
    expect(await checkPassword({ email, password: ADA.password })).not.toBeNull();
  });

  it("is cancelled by a newer one", async () => {
    await createAccount(ADA);
    const first = await newToken();
    const second = await newToken();
    expect(await isResetTokenLive(first, now)).toBe(false);
    expect(await isResetTokenLive(second, now)).toBe(true);
  });

  it("stores no token that could be used", async () => {
    await createAccount(ADA);
    const token = await newToken();
    const stored = await PasswordResetModel.findOne().lean();
    expect(JSON.stringify(stored)).not.toContain(token);
    expect(await isResetTokenLive(stored?.tokenHash ?? "", now)).toBe(false);
  });

  it("isn't made for people without a password", async () => {
    expect(await createResetToken(email)).toBeNull();
    await upsertUserForAccount({ ...GOOGLE, email });
    expect(await createResetToken(email)).toBeNull();
  });
});
