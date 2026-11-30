import type { ReactNode } from "react";
import { ChatDock } from "@/components/chat/ChatDock";
import { CommandPalette } from "@/components/command/CommandPalette";
import { PushPrompt } from "@/components/notifications/PushPrompt";
import { PushSync } from "@/components/notifications/PushSync";
import { ReminderNotices } from "@/components/notifications/ReminderNotices";
import { SettingsDialog } from "@/components/settings/SettingsDialog";
import { TimeZoneSync } from "@/components/settings/TimeZoneSync";
import { BottomNav } from "@/components/shell/BottomNav";
import { GlobalShortcuts } from "@/components/shell/GlobalShortcuts";
import { MobileTopBar } from "@/components/shell/MobileTopBar";
import { AppBadgeSync } from "@/components/shell/OverdueBadge";
import { NewTaskFab } from "@/components/shell/QuickActions";
import { SessionGuard } from "@/components/shell/SessionGuard";
import { Sidebar } from "@/components/shell/Sidebar";
import { SyncNotices } from "@/components/shell/SyncNotices";
import { TaskDrawer } from "@/components/task/TaskDrawer";
import { Celebrations } from "@/components/ui/Celebrations";
import { Toaster } from "@/components/ui/Toaster";

export default function AppLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <>
      {/* Overlays mark #app-root inert while open; they and toasts render outside it. */}
      <div id="app-root" className="flex min-h-dvh">
        <a
          href="#main"
          className="sr-only z-50 rounded-lg bg-cta px-3 py-2 font-medium text-on-brand focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Skip to content
        </a>
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <MobileTopBar />
          {/* Clips (without scrolling) the views' slide-in, so a view that exactly fits the
              window (Month) never flashes a scrollbar while it enters. */}
          <main id="main" className="flex min-w-0 flex-1 flex-col overflow-clip pb-24 md:pb-0">
            {children}
          </main>
        </div>
        <BottomNav />
        <NewTaskFab />
      </div>
      <ChatDock />
      <SessionGuard />
      <SyncNotices />
      <ReminderNotices />
      <PushSync />
      <TimeZoneSync />
      <AppBadgeSync />
      <GlobalShortcuts />
      <CommandPalette />
      <TaskDrawer />
      <SettingsDialog />
      <PushPrompt />
      <Toaster />
      <Celebrations />
    </>
  );
}
