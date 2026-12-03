"use client";

import { motion } from "motion/react";
import { usePathname } from "next/navigation";
import { type ReactNode, useCallback, useState } from "react";
import { Logo } from "@/components/shell/Logo";
import { slideFrom, useDirection } from "@/lib/hooks/use-direction";
import { springs } from "@/lib/motion";

/** How far into the sign-in pages each one is, so moving between them slides the right way. */
const DEPTH: Record<string, number> = {
  "/signin": 0,
  "/signup": 1,
  "/forgot-password": 1,
  "/reset-password": 2,
};

/** The card around every sign-in page: it stays put while the pages slide through it. */
export function AuthCard({ children }: Readonly<{ children: ReactNode }>) {
  const pathname = usePathname();
  const direction = useDirection(DEPTH[pathname] ?? 0);

  return (
    <div className="w-full max-w-sm animate-view-in overflow-hidden rounded-3xl border border-line bg-surface shadow-lift">
      {/* The board's four column hues, as a cap along the top of the card. */}
      <div aria-hidden className="flex h-1.5">
        <span className="flex-1 bg-slate" />
        <span className="flex-1 bg-info" />
        <span className="flex-1 bg-progress" />
        <span className="flex-1 bg-success" />
      </div>
      <SmoothHeight>
        <div className="p-8">
          <Logo className="text-fg" />
          <div key={pathname} {...slideFrom(direction)}>
            {children}
          </div>
        </div>
      </SmoothHeight>
    </div>
  );
}

/** Springs to the height of its content whenever that changes. */
function SmoothHeight({ children }: Readonly<{ children: ReactNode }>) {
  const [height, setHeight] = useState<number | "auto">("auto");
  const measure = useCallback((content: HTMLDivElement | null) => {
    if (!content) return;
    const observer = new ResizeObserver(() => setHeight(content.offsetHeight));
    observer.observe(content);
    return () => observer.disconnect();
  }, []);

  return (
    <motion.div initial={false} animate={{ height }} transition={springs.drawer}>
      <div ref={measure}>{children}</div>
    </motion.div>
  );
}
