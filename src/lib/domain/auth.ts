import { z } from "zod";
import { type DayKey, dayKey } from "./calendar";

export const PASSWORD_MAX = 128;

/** Anything other than a letter (accents included), a digit or a space. */
const SPECIAL = /[^\p{L}\p{M}\p{N}\s]/u;

/** What a new password needs, ticked off as it's typed. */
export const PASSWORD_RULES = [
  { label: "8+ characters", met: (password: string) => password.length >= 8 },
  { label: "A special character", met: (password: string) => SPECIAL.test(password) },
] as const;

/** Roughly how hard a password is to guess, 0 to 1: many different characters of many kinds. */
export function passwordStrength(password: string): number {
  const kinds = [/\p{Ll}/u, /\p{Lu}/u, /\p{N}/u, SPECIAL].filter((kind) => kind.test(password));
  return Math.min(1, (new Set(password).size / 14) * 0.7 + (kinds.length / 4) * 0.3);
}

export const MIN_AGE = 13;

/** Whether someone born on `birthDate` has had their 13th birthday by `today`. */
export function isOldEnough(birthDate: DayKey, today: DayKey): boolean {
  const year = Number(birthDate.slice(0, 4)) + MIN_AGE;
  return `${year}${birthDate.slice(4)}` <= today;
}

/** Emails are compared and stored in lowercase. */
const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, "That email is too long")
  .pipe(z.email("Enter an email like ada@example.com"));

const newPasswordSchema = z
  .string()
  .max(PASSWORD_MAX, `Use at most ${PASSWORD_MAX} characters`)
  .refine(
    (password) => PASSWORD_RULES.every((rule) => rule.met(password)),
    "Use 8+ characters, with at least one special character",
  );

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password").max(PASSWORD_MAX, "That's too long"),
});
export type SignInInput = z.infer<typeof signInSchema>;

/** Sign-up's first step. */
export const accountSchema = z.object({
  name: z.string().trim().min(1, "Enter your name").max(80, "Use at most 80 characters"),
  email: emailSchema,
  password: newPasswordSchema,
});
export type AccountInput = z.infer<typeof accountSchema>;

export const OCCUPATION_KINDS = ["study", "work"] as const;
export type OccupationKind = (typeof OCCUPATION_KINDS)[number];

/** Sign-up's second step. */
export const aboutSchema = z.object({
  birthDate: z.iso
    .date("Pick your date of birth")
    .refine(
      (birthDate) => isOldEnough(birthDate, dayKey(new Date())),
      `You need to be ${MIN_AGE} or older to use Pulse`,
    ),
  occupationKind: z.enum(OCCUPATION_KINDS),
  occupation: z.string().trim().min(1, "Fill this in").max(80, "Use at most 80 characters"),
});

export const signUpSchema = accountSchema.extend(aboutSchema.shape);
export type SignUpInput = z.infer<typeof signUpSchema>;

/** How long a password reset link works. */
export const RESET_LINK_MINUTES = 30;

export const forgotPasswordSchema = z.object({ email: emailSchema });
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({ password: newPasswordSchema, confirmation: z.string() })
  .refine(({ password, confirmation }) => password === confirmation, {
    path: ["confirmation"],
    message: "The passwords don't match",
  });
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

/** What's wrong with a form, by field; `form` is about the whole of it. Empty when all is well. */
export type FormErrors = Readonly<Record<string, string>>;

/** The first problem of each field. */
export function formErrors(error: z.ZodError): FormErrors {
  const errors: Record<string, string> = {};
  for (const { path, message } of error.issues) errors[String(path[0] ?? "form")] ??= message;
  return errors;
}
