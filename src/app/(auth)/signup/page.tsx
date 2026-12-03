import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AuthFooter } from "@/components/auth/AuthFooter";
import { SignUpForm } from "@/components/auth/SignUpForm";
import { TextLink } from "@/components/ui/TextLink";

export const metadata: Metadata = { title: "Create an account" };

export default async function SignUpPage() {
  const session = await auth();
  if (session?.user?.id) redirect("/board");

  return (
    <>
      <SignUpForm />
      <AuthFooter>
        Already have an account? <TextLink href="/signin">Sign in</TextLink>
      </AuthFooter>
    </>
  );
}
