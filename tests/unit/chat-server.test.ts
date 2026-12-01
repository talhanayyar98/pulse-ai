import { encode } from "next-auth/jwt";
import { describe, expect, it } from "vitest";
import { userMessage } from "@/lib/domain/chat";
import { RateLimiter } from "@/lib/server/chat/rate-limit";
import { chunksOf, standInReply, standInResponder } from "@/lib/server/chat/responder";
import { isSameSite, sessionUser } from "@/lib/server/chat/socket-auth";

const FAST = { thinkMs: 1, chunkMs: 0 };
const SECRET = "unit-test-secret";

describe("standInReply / chunksOf", () => {
  it("says no model is connected and quotes the message, shortened when long", () => {
    expect(standInReply("What's due?")).toMatch(/^No AI model is connected yet.*“What's due\?”$/);
    const long = standInReply("word ".repeat(100).trim());
    expect(long).toMatch(/…”$/);
    expect(long.length).toBeLessThan(400);
  });

  it("splits into words that join back to the same text", () => {
    const text = "Plan my\nday  please";
    expect(chunksOf(text)).toEqual(["Plan ", "my\n", "day  ", "please"]);
    expect(chunksOf(text).join("")).toBe(text);
  });
});

describe("standInResponder", () => {
  const request = {
    userId: "ada",
    conversation: [userMessage(crypto.randomUUID(), "Plan my day")],
  };

  it("streams the note for the last message a word at a time", async () => {
    const chunks: string[] = [];
    for await (const chunk of standInResponder(FAST)(request, AbortSignal.timeout(5_000))) {
      chunks.push(chunk);
    }
    expect(chunks).toEqual(chunksOf(standInReply("Plan my day")));
  });

  it("stops as soon as its signal aborts", async () => {
    const controller = new AbortController();
    const chunks: string[] = [];
    const reading = (async () => {
      for await (const chunk of standInResponder(FAST)(request, controller.signal)) {
        chunks.push(chunk);
        controller.abort();
      }
    })();
    await expect(reading).rejects.toMatchObject({ name: "AbortError" });
    expect(chunks).toHaveLength(1);
  });
});

describe("RateLimiter", () => {
  it("allows each key so many events in any window", () => {
    const limiter = new RateLimiter(3, 60_000);
    expect([0, 1, 2, 3].map((at) => limiter.take("ada", at))).toEqual([true, true, true, false]);
    // Others have their own allowance.
    expect(limiter.take("grace", 3)).toBe(true);
    // Refused events don't count; the first one leaves the window a minute later.
    expect(limiter.take("ada", 59_999)).toBe(false);
    expect(limiter.take("ada", 60_000)).toBe(true);
    expect(limiter.take("ada", 60_000)).toBe(false);
  });
});

describe("isSameSite", () => {
  it("accepts a page on the host the socket was opened on", () => {
    expect(isSameSite({ origin: "http://localhost:3000", host: "localhost:3000" })).toBe(true);
    expect(isSameSite({ origin: "https://pulse.example", host: "pulse.example" })).toBe(true);
  });

  it("refuses other sites, other ports, and requests that don't say", () => {
    expect(isSameSite({ origin: "https://evil.example", host: "pulse.example" })).toBe(false);
    expect(isSameSite({ origin: "http://localhost:4000", host: "localhost:3000" })).toBe(false);
    expect(isSameSite({ host: "pulse.example" })).toBe(false);
    expect(isSameSite({ origin: "null", host: "pulse.example" })).toBe(false);
  });

  it("behind a proxy, compares with the host the browser asked for", () => {
    const headers = { host: "10.0.0.5:8080", "x-forwarded-host": "pulse.example, 10.0.0.1" };
    expect(isSameSite({ ...headers, origin: "https://pulse.example" })).toBe(true);
    expect(isSameSite({ ...headers, origin: "http://10.0.0.5:8080" })).toBe(false);
  });
});

describe("sessionUser", () => {
  async function cookie(name: string, token: Record<string, unknown>, secret = SECRET) {
    return `other=1; ${name}=${await encode({ token, secret, salt: name })}`;
  }

  it("reads the person from the session cookie, on http and https sites", async () => {
    for (const name of ["authjs.session-token", "__Secure-authjs.session-token"]) {
      const user = await sessionUser({ cookie: await cookie(name, { uid: "u-1" }) }, SECRET);
      expect(user?.id).toBe("u-1");
      // Auth.js sessions last 30 days.
      expect(user?.expiresAt).toBeGreaterThan(Date.now() + 29 * 24 * 3600_000);
    }
  });

  it("is null without a cookie, with a forged one, or without our user id", async () => {
    await expect(sessionUser({}, SECRET)).resolves.toBeNull();
    const forged = await cookie("authjs.session-token", { uid: "u-1" }, "another-secret");
    await expect(sessionUser({ cookie: forged }, SECRET)).resolves.toBeNull();
    const anonymous = await cookie("authjs.session-token", { name: "Ada" });
    await expect(sessionUser({ cookie: anonymous }, SECRET)).resolves.toBeNull();
  });
});
