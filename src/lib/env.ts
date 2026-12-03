/** The model that writes the chat's replies unless GEMINI_MODEL names another. */
const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

/**
 * The model that embeds tasks for the chat's search unless GEMINI_EMBEDDING_MODEL names another.
 * The search words its texts the way this one asks.
 */
const DEFAULT_EMBEDDING_MODEL = "gemini-embedding-2";

/** A variable the server can't run without; throws a hint when it's missing. */
function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set. Copy .env.example to .env.local.`);
  return value;
}

/**
 * Server environment, read lazily so `next build` works without a database configured.
 * Auth.js reads AUTH_SECRET, AUTH_URL, AUTH_TRUST_HOST and AUTH_GOOGLE_* itself.
 */
export const env = {
  get mongodbUri(): string {
    return required("MONGODB_URI");
  },
  /** Session cookies are encrypted with it. Auth.js reads it itself; the chat socket needs it too. */
  get authSecret(): string {
    return required("AUTH_SECRET");
  },
  /** Where people reach Pulse, for links sent outside it. Auth.js reads AUTH_URL itself too. */
  get appUrl(): string {
    return process.env.AUTH_URL || `http://localhost:${process.env.PORT || 3000}`;
  },
  get googleAuthConfigured(): boolean {
    return Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);
  },
  /** One-click "dev user" sign-in for local work and e2e tests. Never enable in production. */
  get devLoginEnabled(): boolean {
    return process.env.AUTH_DEV_LOGIN === "true";
  },
  /** The mail server that sends password reset links; null when it's not set up, so none is sent. */
  get smtp(): { host: string; port: number; user: string; password: string; from: string } | null {
    const host = process.env.SMTP_HOST;
    const user = process.env.SMTP_USER;
    const password = process.env.SMTP_PASSWORD;
    if (!host || !user || !password) return null;
    const port = Number(process.env.SMTP_PORT) || 465;
    return { host, port, user, password, from: process.env.SMTP_FROM || user };
  },
  /** Web Push (VAPID) keys and contact; null when push is not set up, so none is sent. */
  get vapid(): { publicKey: string; privateKey: string; subject: string } | null {
    const publicKey = process.env.VAPID_PUBLIC_KEY;
    const privateKey = process.env.VAPID_PRIVATE_KEY;
    const subject = process.env.VAPID_SUBJECT;
    return publicKey && privateKey && subject ? { publicKey, privateKey, subject } : null;
  },
  /** Shared secret of /api/cron/tick; the route doesn't exist without one. */
  get cronSecret(): string | null {
    return process.env.CRON_SECRET || null;
  },
  /**
   * Google Gemini writes the chat's replies and embeds tasks for its search; null without a key,
   * and a stand-in answers.
   */
  get gemini(): { apiKey: string; model: string; embeddingModel: string } | null {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return null;
    return {
      apiKey,
      model: process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
      embeddingModel: process.env.GEMINI_EMBEDDING_MODEL || DEFAULT_EMBEDDING_MODEL,
    };
  },
};
