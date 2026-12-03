import { scryptSync } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  aboutSchema,
  accountSchema,
  formErrors,
  isOldEnough,
  PASSWORD_RULES,
  passwordStrength,
  resetPasswordSchema,
} from "@/lib/domain/auth";
import { hashToken } from "@/lib/server/auth/password-reset";
import { resetEmail } from "@/lib/server/auth/reset-mail";
import { hashPassword, verifyPassword } from "@/lib/server/auth/passwords";
import { RateLimiter } from "@/lib/server/rate-limit";

const ADA = { name: "Ada Lovelace", email: "ada@example.com", password: "engine no. 1" };

/** The fields `schema` refuses `values` for. */
function refused(schema: typeof accountSchema | typeof aboutSchema, values: unknown): string[] {
  const { error } = schema.safeParse(values);
  return error ? Object.keys(formErrors(error)) : [];
}

describe("password rules", () => {
  const met = (password: string) => PASSWORD_RULES.map((rule) => rule.met(password));

  it("wants 8 characters and a special one", () => {
    expect(met("abc")).toEqual([false, false]);
    expect(met("abcdefgh")).toEqual([true, false]);
    expect(met("abc!")).toEqual([false, true]);
    expect(met("abcdefg!")).toEqual([true, true]);
  });

  it("doesn't count letters, digits or spaces of any language as special", () => {
    expect(met("pass word 123")).toEqual([true, false]);
    expect(met("éèüñßøåç")).toEqual([true, false]);
    expect(met("éèüñßøåç".normalize("NFD"))).toEqual([true, false]);
    expect(met("パスワードパスワード")).toEqual([true, false]);
  });

  it("rates longer and more varied passwords as stronger", () => {
    const ratings = ["", "aaaaaaaaaaaaaaaa", "sunshine", "Sunsh1ne!", "Sunsh1ne! over Brighton"];
    const strengths = ratings.map(passwordStrength);
    expect(strengths).toEqual([...strengths].sort((a, b) => a - b));
    expect(strengths[0]).toBe(0);
    expect(strengths.at(-1)).toBe(1);
  });
});

describe("sign-up fields", () => {
  it("trims and lowercases the email", () => {
    expect(accountSchema.parse({ ...ADA, email: "  Ada@Example.COM " }).email).toBe(ADA.email);
  });

  it("says which fields are wrong", () => {
    expect(refused(accountSchema, ADA)).toEqual([]);
    expect(refused(accountSchema, { name: " ", email: "ada@", password: "short" })).toEqual([
      "name",
      "email",
      "password",
    ]);
    expect(refused(accountSchema, { ...ADA, password: `${"a".repeat(128)}!` })).toEqual([
      "password",
    ]);
  });

  it("wants the new password typed the same twice", () => {
    const { error } = resetPasswordSchema.safeParse({ password: "abcdefg!", confirmation: "abc" });
    expect(error && formErrors(error)).toEqual({ confirmation: "The passwords don't match" });
  });
});

describe("age check", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-12-03T12:00:00Z") });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("lets people in from their 13th birthday", () => {
    expect(isOldEnough("2013-12-03", "2026-12-03")).toBe(true);
    expect(isOldEnough("2013-12-04", "2026-12-03")).toBe(false);
    // Born on 29 February: 13 from 1 March in other years.
    expect(isOldEnough("2012-02-29", "2025-02-28")).toBe(false);
    expect(isOldEnough("2012-02-29", "2025-03-01")).toBe(true);
  });

  it("refuses younger people and dates that don't exist", () => {
    const about = { birthDate: "1995-12-10", occupationKind: "work", occupation: "Engineer" };
    expect(refused(aboutSchema, about)).toEqual([]);
    for (const birthDate of ["", "2013-12-04", "2030-01-01", "1995-02-30"]) {
      expect(refused(aboutSchema, { ...about, birthDate })).toEqual(["birthDate"]);
    }
  });
});

describe("password hashing", () => {
  it("recognises the password and no other", async () => {
    const hash = await hashPassword(ADA.password);
    expect(hash).not.toContain(ADA.password);
    expect(await verifyPassword(ADA.password, hash)).toBe(true);
    expect(await verifyPassword("engine no. 2", hash)).toBe(false);
  });

  it("salts every hash", async () => {
    expect(await hashPassword(ADA.password)).not.toBe(await hashPassword(ADA.password));
  });

  it("reads the cost from the hash, so older ones keep working after it's raised", async () => {
    // "abcdefg!" with a lower cost than new hashes get.
    const salt = Buffer.from("0123456789abcdef");
    const key = scryptSync("abcdefg!", salt, 32, { N: 1024, r: 8, p: 1 });
    const hash = `scrypt$1024$8$1$${salt.toString("base64url")}$${key.toString("base64url")}`;
    expect(await verifyPassword("abcdefg!", hash)).toBe(true);
    expect(await verifyPassword("abcdefg?", hash)).toBe(false);
  });

  it("takes accented characters however the keyboard sends them", async () => {
    const hash = await hashPassword("café au lait!".normalize("NFC"));
    expect(await verifyPassword("café au lait!".normalize("NFD"), hash)).toBe(true);
  });

  it("says no when there's nothing to check against", async () => {
    expect(await verifyPassword(ADA.password, undefined)).toBe(false);
    expect(await verifyPassword(ADA.password, "nonsense")).toBe(false);
  });
});

describe("reset tokens", () => {
  it("are stored as a SHA-256 hash", () => {
    expect(hashToken("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});

describe("reset email", () => {
  it("carries the link, as text and as a button", () => {
    const link = "https://pulse.example.com/reset-password?token=abc";
    const { text, html } = resetEmail(link);
    expect(text).toContain(`\n${link}\n`);
    expect(html).toContain(`href="${link}"`);
  });
});

describe("RateLimiter.clear", () => {
  it("gives a key its allowance back", () => {
    const limiter = new RateLimiter(1, 60_000);
    expect(limiter.take("ada", 0)).toBe(true);
    expect(limiter.take("ada", 1)).toBe(false);
    limiter.clear("ada");
    expect(limiter.take("ada", 2)).toBe(true);
  });
});
