import type { Metadata } from "next";
import { AuthFooter } from "@/components/auth/AuthFooter";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
import { TextLink } from "@/components/ui/TextLink";

export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
  return (
    <>
      <ForgotPasswordForm />
      <AuthFooter>
        <TextLink href="/signin">Back to sign in</TextLink>
      </AuthFooter>
    </>
  );
}
