import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

/** A link that looks like the primary button, for pages that render without JavaScript. */
export function LinkButton({ href, children }: Readonly<{ href: Route; children: ReactNode }>) {
  return (
    <Link
      href={href}
      className="inline-flex items-center rounded-xl bg-cta px-4 py-2.5 text-sm font-semibold text-on-brand shadow-cta transition-[box-shadow,background-position,translate] duration-300 hover:-translate-y-px hover:shadow-cta-hover"
    >
      {children}
    </Link>
  );
}
