"use client";

import { setNewPassword } from "@/lib/auth-actions";
import { resetPasswordSchema } from "@/lib/domain/auth";
import { AuthForm, useAuthForm } from "./AuthForm";
import { PasswordField } from "./PasswordField";
import { SubmitButton } from "./SubmitButton";

export function ResetPasswordForm({ token }: Readonly<{ token: string }>) {
  const form = useAuthForm(resetPasswordSchema, (values) => setNewPassword(token, values));
  return (
    <AuthForm form={form}>
      <PasswordField label="New password" isNew checklist />
      <PasswordField label="Same password again" name="confirmation" isNew />
      <SubmitButton>Save and sign in</SubmitButton>
    </AuthForm>
  );
}
