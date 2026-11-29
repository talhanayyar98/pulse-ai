import type { ReactNode } from "react";
import { NewTaskButton } from "./QuickActions";

export function ViewHeader({
  title,
  tagline,
  aside,
}: Readonly<{ title: string; tagline: string; aside?: ReactNode }>) {
  return (
    <header className="flex items-start justify-between gap-4 px-5 pt-8 pb-6 md:px-8 md:pt-10">
      <div className="min-w-0">
        <div className="flex items-center gap-3">
          <h1 className="text-4xl leading-none text-fg md:text-5xl">{title}</h1>
          {aside}
        </div>
        <p className="mt-1.5 animate-fade-up text-sm text-fg-secondary [animation-delay:80ms]">
          {tagline}
        </p>
      </div>
      <NewTaskButton />
    </header>
  );
}
