import type { Metadata } from "next";
import { MonthView } from "@/components/month/MonthView";
import { ViewHeader } from "@/components/shell/ViewHeader";

export const metadata: Metadata = { title: "Month" };

export default function MonthPage() {
  // Wide screens fit the whole month in the window (the grid stretches to fill it); a very
  // short window scrolls instead of squeezing the days.
  return (
    <div className="flex flex-1 flex-col lg:h-dvh lg:min-h-168 lg:flex-none">
      <ViewHeader title="Month" tagline="The long view, a month at a time." />
      <MonthView />
    </div>
  );
}
