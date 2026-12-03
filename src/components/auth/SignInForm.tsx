"use client";

import { MailIcon } from "@/components/ui/icons";
import { TextLink } from "@/components/ui/TextLink";
import { signInWithPassword } from "@/lib/auth-actions";
import { signInSchema } from "@/lib/domain/auth";
import { AuthForm, useAuthForm } from "./AuthForm";
import { TextField } from "./Field";
import { PasswordField } from "./PasswordField";
import { SubmitButton } from "./SubmitButton";

export function SignInForm() {
  const form = useAuthForm(signInSchema, signInWithPassword);
  return (
    <AuthForm form={form}>
      <TextField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        icon={<MailIcon className="size-4" />}
      />
      <PasswordField />
      <p className="-mt-1 text-right text-sm">
        <TextLink href="/forgot-password">Forgot password?</TextLink>
      </p>
      <SubmitButton>Sign in</SubmitButton>
    </AuthForm>
  );
}
