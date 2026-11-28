"use client";

import { useEffect } from "react";
import { EmptyState } from "@/components/empty/EmptyState";
import { ErrorIllustration } from "@/components/empty/illustrations";
import { Button } from "@/components/ui/Button";

/** Shown in place of a view that crashed; the sidebar and your data stay put. */
export default function ViewError({
  error,
  retry,
}: Readonly<{ error: unknown; retry: () => void }>) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <EmptyState
      heading="h1"
      illustration={<ErrorIllustration />}
      title="Something skipped a beat"
      body="This view hit a snag. Nothing you saved is lost; edits waiting to sync are still on this device."
      action={
        <Button variant="primary" onClick={retry}>
          Try again
        </Button>
      }
    />
  );
}
