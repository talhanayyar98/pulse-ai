import type { Metadata } from "next";
import { EmptyState } from "@/components/empty/EmptyState";
import { OfflineIllustration } from "@/components/empty/illustrations";
import { LinkButton } from "@/components/ui/LinkButton";

export const metadata: Metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <main className="grid min-h-dvh place-items-center">
      <EmptyState
        heading="h1"
        illustration={<OfflineIllustration />}
        title="You're offline"
        body="This page isn't saved on this device yet. Your board, week and month views still work."
        action={<LinkButton href="/board">Back to the board</LinkButton>}
      />
    </main>
  );
}
