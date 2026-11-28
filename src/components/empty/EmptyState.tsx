import type { ReactNode } from "react";

export function EmptyState({
  illustration,
  title,
  body,
  action,
  heading: Heading = "h2",
}: Readonly<{
  illustration: ReactNode;
  title: string;
  body: string;
  action?: ReactNode;
  /** h1 when the empty state is the whole page (offline, not found, a crashed view). */
  heading?: "h1" | "h2";
}>) {
  return (
    <div className="mx-auto flex max-w-sm animate-fade-up flex-col items-center px-6 py-16 text-center">
      <div className="relative mb-6">
        <div
          aria-hidden
          className="absolute inset-0 -z-10 scale-125 rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--color-brand)_12%,transparent),transparent_65%)] blur-xl"
        />
        <div className="animate-float">{illustration}</div>
      </div>
      <Heading className="text-3xl text-fg">{title}</Heading>
      <p className="mt-2 text-sm text-fg-secondary">{body}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
