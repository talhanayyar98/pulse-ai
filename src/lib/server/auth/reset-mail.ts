import { env } from "@/lib/env";
import { createLog } from "../log";

const log = createLog("auth");

/**
 * Sends a password reset link. No email provider is set up yet, so in development the link goes
 * to the server console; in production, where logs are kept, it goes nowhere.
 */
export function sendResetLink(email: string, token: string): void {
  if (process.env.NODE_ENV === "production") {
    log("a password reset link was asked for, but no email provider is set up to send it");
    return;
  }
  // From the environment, never the request: a forged Host header could point it at another site.
  const link = new URL("/reset-password", env.appUrl);
  link.searchParams.set("token", token);
  log(`password reset link for ${email}: ${link}`);
}
