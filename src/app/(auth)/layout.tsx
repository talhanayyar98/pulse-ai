import type { ReactNode } from "react";
import { AuthCard } from "@/components/auth/AuthCard";

export default function AuthLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <main className="grid min-h-dvh place-items-center px-5 py-10">
      <AuthCard>{children}</AuthCard>
    </main>
  );
}
