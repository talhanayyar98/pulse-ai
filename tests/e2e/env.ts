/** Environment for the e2e server. A dedicated database, dropped before every run. */
export const E2E_MONGODB_URI = process.env.MONGODB_URI_E2E ?? "mongodb://127.0.0.1:27017/pulse_e2e";

/** Lets the test run the reminder jobs (GET /api/cron/tick) instead of waiting for a worker. */
export const E2E_CRON_SECRET = "e2e-cron-secret";

export const e2eServerEnv = {
  MONGODB_URI: E2E_MONGODB_URI,
  AUTH_SECRET: "e2e-only-secret-never-use-in-production-000",
  AUTH_TRUST_HOST: "true",
  AUTH_DEV_LOGIN: "true",
  CRON_SECRET: E2E_CRON_SECRET,
  // The chat answers with its stand-in and no email is sent, even when .env.local has the keys
  // (Next doesn't override a variable that's already set, even to "").
  GEMINI_API_KEY: "",
  SMTP_HOST: "",
};
