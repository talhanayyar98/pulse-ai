/** Three dots hopping in turn while the assistant is about to reply. Still under reduced motion. */
export function TypingDots() {
  return (
    <span className="flex h-5 items-center gap-1">
      {[0, 160, 320].map((delay) => (
        <span
          key={delay}
          aria-hidden
          className="size-1.5 animate-typing rounded-full bg-fg-muted"
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
      <span className="sr-only">Pulse assistant is typing</span>
    </span>
  );
}
