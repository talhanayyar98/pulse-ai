"use server";

import { CredentialsSignin } from "next-auth";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { DEV_PROVIDER_ID, signIn, signOut, TooManyTries } from "@/auth";
import {
  type ForgotPasswordInput,
  forgotPasswordSchema,
  type FormErrors,
  formErrors,
  type ResetPasswordInput,
  resetPasswordSchema,
  type SignInInput,
  signInSchema,
  type SignUpInput,
  signUpSchema,
} from "@/lib/domain/auth";
import { createAccount, PASSWORD_PROVIDER_ID } from "@/lib/server/auth/accounts";
import { authLimits } from "@/lib/server/auth/limits";
import { createResetToken, resetPassword } from "@/lib/server/auth/password-reset";
import { sendResetLink } from "@/lib/server/auth/reset-mail";

export async function signInWithGoogle(): Promise<void> {
  await signIn("google", { redirectTo: "/board" });
}

export async function signInAsDevUser(): Promise<void> {
  await signIn(DEV_PROVIDER_ID, { redirectTo: "/board" });
}

/** Signs in and goes to the board, or says what's wrong. */
export async function signInWithPassword(input: SignInInput): Promise<FormErrors> {
  const { data, error } = signInSchema.safeParse(input);
  if (error) return formErrors(error);
  try {
    await signIn(PASSWORD_PROVIDER_ID, { ...data, redirectTo: "/board" });
    return {};
  } catch (failure) {
    if (failure instanceof TooManyTries) {
      return { form: "Too many tries. Wait 15 minutes, or reset your password." };
    }
    if (failure instanceof CredentialsSignin) return { password: "Email or password is incorrect" };
    // Anything else, the redirect to the board included, is Next's to handle.
    throw failure;
  }
}

/** Signs in someone who has just set their password, whatever tries came before it. */
async function signInAfresh(email: string, password: string): Promise<FormErrors> {
  authLimits.signIn.clear(email);
  return signInWithPassword({ email, password });
}

/** Creates an account and signs in to it. */
export async function signUp(input: SignUpInput): Promise<FormErrors> {
  const { data, error } = signUpSchema.safeParse(input);
  if (error) return formErrors(error);
  if (!(await createAccount(data))) return { email: "This email already has an account." };
  return signInAfresh(data.email, data.password);
}

/** Sends a password reset link, if the email has a password to reset; it never says which. */
export async function requestResetLink(input: ForgotPasswordInput): Promise<FormErrors> {
  const { data, error } = forgotPasswordSchema.safeParse(input);
  if (error) return formErrors(error);
  if (!authLimits.resetLink.take(data.email, Date.now())) {
    return { form: "That's a few links already. Try again in an hour." };
  }
  // Once the answer is sent, so it takes no longer for emails that have an account.
  after(async () => {
    const token = await createResetToken(data.email);
    if (token) await sendResetLink(data.email, token);
  });
  return {};
}

/** Sets a new password through a reset link and signs in with it. */
export async function setNewPassword(
  token: string,
  input: ResetPasswordInput,
): Promise<FormErrors> {
  const { data, error } = resetPasswordSchema.safeParse(input);
  if (error) return formErrors(error);
  const email = await resetPassword(token, data.password);
  // Without a token, the page says the link no longer works and offers a new one.
  if (!email) redirect("/reset-password");
  return signInAfresh(email, data.password);
}

/** Ends the session without redirecting: the client reloads into /signin once it has cleaned up. */
export async function signOutUser(): Promise<void> {
  await signOut({ redirect: false });
}
