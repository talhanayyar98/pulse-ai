import type { Metadata } from "next";
import { AuthHeader } from "@/components/auth/AuthHeader";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
import { LinkButton } from "@/components/ui/LinkButton";
import { RESET_LINK_MINUTES } from "@/lib/domain/auth";
import { isResetTokenLive } from "@/lib/server/auth/password-reset";

export const metadata: Metadata = { title: "New password" };

export default async function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  const { token } = await searchParams;

  if (typeof token !== "string" || !(await isResetTokenLive(token))) {
    return (
      <>
        <AuthHeader title="This link has expired">
          Reset links work once, for {RESET_LINK_MINUTES} minutes, and only the newest one counts.
        </AuthHeader>
        <LinkButton href="/forgot-password">Send a new link</LinkButton>
      </>
    );
  }
  return (
    <>
      <AuthHeader title="Choose a new password">You&apos;ll be signed in with it.</AuthHeader>
      <ResetPasswordForm token={token} />
    </>
  );
}
