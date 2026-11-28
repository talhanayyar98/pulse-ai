import type { Metadata } from "next";
import { EmptyState } from "@/components/empty/EmptyState";
import { LostIllustration } from "@/components/empty/illustrations";
import { LinkButton } from "@/components/ui/LinkButton";

export const metadata: Metadata = { title: "Not found" };

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center">
      <EmptyState
        heading="h1"
        illustration={<LostIllustration />}
        title="This page wandered off"
        body="There's nothing at this address. Your tasks are safe on the board."
        action={<LinkButton href="/board">Back to the board</LinkButton>}
      />
    </main>
  );
}
