import { createTransport } from "nodemailer";
import { RESET_LINK_MINUTES } from "@/lib/domain/auth";
import { env } from "@/lib/env";
import { palette } from "@/lib/theme";
import { createLog } from "../log";

const log = createLog("auth");

/**
 * Emails a password reset link. Without a mail server, in development the link goes to the server
 * console; in production, where logs are kept, it goes nowhere.
 */
export async function sendResetLink(email: string, token: string): Promise<void> {
  // From the environment, never the request: a forged Host header could point it at another site.
  const link = new URL("/reset-password", env.appUrl);
  link.searchParams.set("token", token);

  const { smtp } = env;
  if (smtp) {
    const { host, port, user, password, from } = smtp;
    // Port 465 is encrypted from the start; the others must switch to TLS before signing in.
    const tls = port === 465 ? { secure: true } : { requireTLS: true };
    await createTransport({ host, port, ...tls, auth: { user, pass: password } }).sendMail({
      from: { name: "Pulse", address: from },
      // An object, so the address is used as it is rather than parsed.
      to: { name: "", address: email },
      ...resetEmail(link.href),
    });
  } else if (process.env.NODE_ENV === "production") {
    log("a password reset link was asked for, but SMTP isn't set up to send it");
  } else {
    log(`password reset link for ${email}: ${link}`);
  }
}

/** What the email says, with its styles inline: mail apps ignore most others. */
export function resetEmail(link: string): { subject: string; text: string; html: string } {
  const intro = "Someone, hopefully you, asked to change the password of your Pulse account.";
  const limits = `The link works once, for ${RESET_LINK_MINUTES} minutes.`;
  const ignore = "If it wasn't you, ignore this email: your password stays the same.";

  return {
    subject: "Choose a new Pulse password",
    text: `${intro}\n\nChoose a new password:\n${link}\n\n${limits} ${ignore}\n`,
    html: `<!doctype html>
<html lang="en">
  <body style="margin: 0; padding: 32px 16px; background: ${palette.canvas}; color: ${palette.nav}; font: 16px/1.5 system-ui, sans-serif">
    <div style="max-width: 400px; margin: 0 auto; padding: 32px; background: #ffffff; border-radius: 24px">
      <h1 style="margin: 0 0 16px; font: 28px/1.2 Georgia, serif">Choose a new password</h1>
      <p style="margin: 0 0 24px">${intro}</p>
      <a href="${link}" style="display: inline-block; padding: 12px 20px; background: ${palette.brand}; color: ${palette.onBrand}; border-radius: 12px; font-weight: 600; text-decoration: none">Choose a new password</a>
      <p style="margin: 24px 0 0; font-size: 14px">${limits} ${ignore}</p>
    </div>
  </body>
</html>
`,
  };
}
