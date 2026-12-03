import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

/** A link within a line of text. */
export function TextLink({ href, children }: Readonly<{ href: Route; children: ReactNode }>) {
  return (
    <Link
      href={href}
      className="font-medium text-brand-text underline-offset-4 transition-colors hover:text-fg hover:underline"
    >
      {children}
    </Link>
  );
}
