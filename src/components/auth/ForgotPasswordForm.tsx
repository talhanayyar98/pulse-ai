"use client";

import { useEffect, useState } from "react";
import { MailIcon } from "@/components/ui/icons";
import { requestResetLink } from "@/lib/auth-actions";
import { forgotPasswordSchema, RESET_LINK_MINUTES } from "@/lib/domain/auth";
import { slideFrom } from "@/lib/hooks/use-direction";
import { AuthForm, useAuthForm } from "./AuthForm";
import { AuthHeader } from "./AuthHeader";
import { TextField } from "./Field";
import { SubmitButton } from "./SubmitButton";

const RESEND_SECONDS = 60;

export function ForgotPasswordForm() {
  /** Where the last link went, and how many have gone. */
  const [sent, setSent] = useState<{ email: string; count: number } | null>(null);
  const form = useAuthForm(forgotPasswordSchema, async ({ email }) => {
    const errors = await requestResetLink({ email });
    if (Object.keys(errors).length === 0) {
      setSent((last) => ({ email, count: (last?.count ?? 0) + 1 }));
    }
    return errors;
  });

  if (!sent) {
    return (
      <>
        <AuthHeader title="Forgot your password?">
          Enter your email and we&apos;ll send you a link to choose a new one.
        </AuthHeader>
        <AuthForm form={form}>
          <TextField
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            icon={<MailIcon className="size-4" />}
          />
          <SubmitButton>Send the link</SubmitButton>
        </AuthForm>
      </>
    );
  }

  return (
    <div {...slideFrom(1)}>
      <SentMark />
      <div role="status">
        <AuthHeader title="Check your inbox">
          If <strong className="font-medium break-words text-fg">{sent.email}</strong> has a Pulse
          password, a link to change it is on its way. It works for {RESET_LINK_MINUTES} minutes.
        </AuthHeader>
      </div>
      <AuthForm form={form}>
        <input type="hidden" name="email" value={sent.email} />
        <ResendButton key={sent.count} />
      </AuthForm>
    </div>
  );
}

/** Waits a minute after each link before offering another. */
function ResendButton() {
  const [seconds, setSeconds] = useState(RESEND_SECONDS);
  useEffect(() => {
    if (seconds === 0) return;
    const timer = setTimeout(() => setSeconds(seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  return (
    <SubmitButton variant="secondary" disabled={seconds > 0}>
      {seconds > 0 ? `Send again in ${seconds}s` : "Send again"}
    </SubmitButton>
  );
}

/** A circle and tick that draw themselves. */
function SentMark() {
  const line = { pathLength: 1, strokeDasharray: 1, className: "animate-draw" };
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className="mt-8 -mb-3 size-12 text-success"
    >
      <circle cx="24" cy="24" r="21" {...line} />
      <path d="M15 24.5l6.5 6.5L33.5 18" {...line} style={{ animationDelay: "350ms" }} />
    </svg>
  );
}
