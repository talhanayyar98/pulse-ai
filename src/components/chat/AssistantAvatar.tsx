import { SparkleIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";

const SIZE = {
  sm: { box: "size-7", icon: "size-4" },
  md: { box: "size-9", icon: "size-5" },
  lg: { box: "size-14", icon: "size-7" },
} as const;

/** The assistant's mark: a brass spark on navy (on the raised navy when it sits on the header). */
export function AssistantAvatar({
  size,
  onNavy = false,
}: Readonly<{ size: keyof typeof SIZE; onNavy?: boolean }>) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center rounded-full text-nav-accent",
        onNavy ? "bg-nav-raised" : "bg-nav shadow-card",
        SIZE[size].box,
      )}
    >
      <SparkleIcon className={SIZE[size].icon} />
    </span>
  );
}
