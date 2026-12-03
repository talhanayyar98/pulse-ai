import type { ReactNode } from "react";

export function AuthHeader({
  title,
  children,
}: Readonly<{ title: ReactNode; children: ReactNode }>) {
  return (
    <header className="mt-8 mb-6">
      <h1 className="text-4xl leading-none text-fg">{title}</h1>
      <p className="mt-4 text-sm text-fg-secondary">{children}</p>
    </header>
  );
}
