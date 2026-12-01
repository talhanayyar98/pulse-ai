"use client";

import { Button } from "@/components/ui/Button";
import { NewChatIcon, XIcon } from "@/components/ui/icons";
import { isEmpty } from "@/lib/client/chat/thread";
import { cn } from "@/lib/cn";
import { useOnline } from "@/lib/hooks/use-online";
import { useChat } from "@/lib/stores/chat";
import { AssistantAvatar } from "./AssistantAvatar";

function useConnectionLine(): { label: string; dot: string } {
  const link = useChat((state) => state.link);
  const online = useOnline();
  if (!online) return { label: "Offline", dot: "bg-nav-fg-muted" };
  if (link === "connecting") return { label: "Connecting…", dot: "bg-nav-accent animate-pulse" };
  if (link === "reconnecting") {
    return { label: "Reconnecting…", dot: "bg-nav-accent animate-pulse" };
  }
  return { label: "Online", dot: "bg-success-soft" };
}

/** Navy, like the app's other chrome: who you're talking to, its connection, New chat, close. */
export function ChatHeader({ titleId }: Readonly<{ titleId: string }>) {
  const empty = useChat(isEmpty);
  const connected = useChat((state) => state.link === "connected");
  const clear = useChat((state) => state.clear);
  const closeChat = useChat((state) => state.closeChat);
  const { label, dot } = useConnectionLine();

  return (
    <header className="flex items-center gap-3 bg-nav px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-3 text-nav-fg md:pt-3">
      <AssistantAvatar size="md" onNavy />
      <div className="min-w-0 flex-1 leading-tight">
        <h2 id={titleId} className="truncate text-base">
          Pulse assistant
        </h2>
        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-nav-fg-muted">
          <span aria-hidden className={cn("size-1.5 rounded-full", dot)} />
          {label}
        </p>
      </div>
      <Button
        variant="navGhost"
        size="icon"
        aria-label="New chat"
        title="New chat"
        disabled={empty || !connected}
        onClick={clear}
      >
        <NewChatIcon className="size-4.5" />
      </Button>
      <Button
        variant="navGhost"
        size="icon"
        aria-label="Close chat"
        aria-keyshortcuts="Escape"
        onClick={closeChat}
      >
        <XIcon className="size-4.5" />
      </Button>
    </header>
  );
}
