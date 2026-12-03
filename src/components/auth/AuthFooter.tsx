import type { ReactNode } from "react";

/** The way to another sign-in page, below a form. */
export function AuthFooter({ children }: Readonly<{ children: ReactNode }>) {
  return <p className="mt-6 text-center text-sm text-fg-secondary">{children}</p>;
}
