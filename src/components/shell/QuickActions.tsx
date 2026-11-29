"use client";

import { motion } from "motion/react";
import { Button } from "@/components/ui/Button";
import { PlusIcon, SearchIcon } from "@/components/ui/icons";
import { Kbd } from "@/components/ui/Kbd";
import { springs } from "@/lib/motion";
import { useUi } from "@/lib/stores/ui";

/**
 * Top right of every view, from md (phones have the floating button): the gradient "New task"
 * CTA, teaching its N shortcut.
 */
export function NewTaskButton() {
  const openPalette = useUi((state) => state.openPalette);
  // The wrapper hides it: Button's own inline-flex would clash with a `hidden` class.
  return (
    <div className="hidden shrink-0 md:block">
      <Button
        variant="primary"
        className="group gap-2.5"
        aria-keyshortcuts="N"
        onClick={() => openPalette("create")}
      >
        <PlusIcon className="size-4 transition-transform duration-300 ease-spring group-hover:rotate-90" />
        New task
        <Kbd hint className="border-white/40">
          N
        </Kbd>
      </Button>
    </div>
  );
}

/** Sidebar: a search entry point that teaches ⌘K. */
export function SidebarQuickActions() {
  const openPalette = useUi((state) => state.openPalette);
  return (
    <div className="mb-6 flex flex-col gap-1.5">
      <Button
        variant="navGhost"
        className="group w-full justify-between"
        aria-keyshortcuts="Meta+K Control+K"
        onClick={() => openPalette("search")}
      >
        <span className="flex items-center gap-2">
          <SearchIcon className="size-4 transition-transform duration-300 ease-spring group-hover:scale-115 group-hover:-rotate-12" />
          Search
        </span>
        <Kbd hint className="text-nav-fg-muted">
          ⌘K
        </Kbd>
      </Button>
    </div>
  );
}

/** Mobile: floating terracotta button above the bottom nav. */
export function NewTaskFab() {
  const openPalette = useUi((state) => state.openPalette);
  return (
    <div className="fixed right-5 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 md:hidden">
      <motion.button
        type="button"
        aria-label="New task"
        onClick={() => openPalette("create")}
        whileTap={{ scale: 0.88, rotate: 90 }}
        transition={springs.press}
        className="relative grid size-14 place-items-center rounded-full bg-cta text-on-brand shadow-lift ring-4 ring-canvas"
      >
        <PlusIcon className="size-6" strokeWidth={2.25} />
      </motion.button>
    </div>
  );
}

export function MobileSearchButton() {
  const openPalette = useUi((state) => state.openPalette);
  return (
    <Button
      variant="navGhost"
      size="icon"
      aria-label="Search"
      onClick={() => openPalette("search")}
    >
      <SearchIcon className="size-5" />
    </Button>
  );
}
