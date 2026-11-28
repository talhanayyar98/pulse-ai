import { type BrowserContext, expect, type Locator, type Page, test } from "@playwright/test";
import mongoose from "mongoose";
import { OFFLINE_DB } from "@/lib/client/offline/idb";
import { notificationsResponseSchema } from "@/lib/domain/notifications";
import type { PushMessage } from "@/lib/domain/push";
import { tasksResponseSchema } from "@/lib/domain/sync";
import { E2E_CRON_SECRET, E2E_MONGODB_URI } from "./env";

test("sign in, capture and edit a task, plan the week and month, get reminded, work offline", async ({
  page,
  context,
}) => {
  // One long journey through the whole app: well past the default 30 seconds.
  test.setTimeout(120_000);
  const column = (name: string) => page.getByRole("region", { name });
  const syncStatus = page.getByRole("group", { name: "Sync status" });
  /** What a person checks before closing the tab: the sidebar says the server has everything. */
  const synced = async () => {
    await expect(syncStatus).toHaveText("All changes synced");
    await expect.poll(() => outboxSize(page)).toBe(0);
  };
  /** Months past this one that the month calendar steps through to the library books. */
  let booksMonthsAhead = 0;

  await test.step("signed-out visitors are sent to sign in", async () => {
    await page.goto("/");
    // The guard waits for the session check, and a server that has just started can take
    // several seconds to answer its first request.
    await expect(page).toHaveURL(/\/signin$/, { timeout: 15_000 });
  });

  await test.step("dev sign-in opens the board with all four columns", async () => {
    await page.getByRole("button", { name: "Continue as dev user" }).click();
    await expect(page).toHaveURL(/\/board$/);
    for (const name of ["Backlog", "To Do", "In Progress", "Done"]) {
      await expect(column(name)).toBeVisible();
    }
    await expect(column("To Do")).toContainText("Nothing queued");
  });

  await test.step("Backlog starts folded and opens with a click, like a drawer", async () => {
    const backlog = column("Backlog");
    const open = backlog.getByRole("button", { name: "Open Backlog, 0 tasks" });
    await expect(open).toHaveAttribute("aria-expanded", "false");
    await expect(backlog).not.toContainText("Ideas wait here");

    await open.click();
    await expect(backlog).toContainText("Ideas wait here");
    const fold = backlog.getByRole("button", { name: "Fold Backlog away" });
    await expect(fold).toHaveAttribute("aria-expanded", "true");
    await fold.click();
    await expect(open).toBeVisible();
  });

  await test.step("N opens quick add; #label and !priority are parsed", async () => {
    await page.keyboard.press("n");
    const quickAdd = page.getByRole("dialog", { name: "Quick add" });
    await expect(quickAdd).toBeVisible();
    await page.keyboard.type("Buy oat milk #errands !high");
    // A finished #label becomes a chip; the !priority still being typed already sets it.
    await expect(quickAdd.getByRole("list", { name: "Labels" })).toHaveText("errands");
    await expect(quickAdd.getByRole("textbox", { name: "New task" })).toHaveValue(
      "Buy oat milk !high",
    );
    await expect(quickAdd.getByRole("radio", { name: "High" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await page.keyboard.press("Enter");
    await expect(quickAdd).toBeHidden();

    const card = column("To Do").getByRole("button", { name: /Buy oat milk/ });
    await expect(card).toBeVisible();
    await expect(card).toContainText("errands");
    await expect(card.getByRole("img", { name: "High priority" })).toBeVisible();
  });

  await test.step("back-to-back quick adds never lose or merge keystrokes", async () => {
    for (const title of ["Call the bank", "Water the plants"]) {
      await page.keyboard.press("n");
      await page.keyboard.type(title);
      await page.keyboard.press("Enter");
    }
    const todo = column("To Do");
    await expect(todo.getByText("Call the bank", { exact: true })).toBeVisible();
    await expect(todo.getByText("Water the plants", { exact: true })).toBeVisible();
    await expect(todo.getByRole("listitem")).toHaveCount(3);
  });

  await test.step("the task survives a reload", async () => {
    await synced();
    await page.reload();
    await expect(column("To Do").getByRole("button", { name: /Buy oat milk/ })).toBeVisible();
  });

  await test.step("filters narrow the board, persist across reloads and clear", async () => {
    const filtersGroup = page.getByRole("group", { name: "Filter tasks" });
    await filtersGroup.getByRole("button", { name: "High" }).click();
    await expect(column("To Do").getByRole("listitem")).toHaveCount(1);
    await expect(filtersGroup).toContainText("1 of 3");

    await page.reload();
    await expect(column("To Do").getByRole("listitem")).toHaveCount(1);
    await expect(filtersGroup.getByRole("button", { name: "High" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await filtersGroup.getByRole("button", { name: "Clear" }).click();
    await expect(column("To Do").getByRole("listitem")).toHaveCount(3);
  });

  await test.step("the drawer edits status and subtasks", async () => {
    await column("To Do")
      .getByRole("button", { name: /Buy oat milk/ })
      .click();
    const drawer = page.getByRole("dialog", { name: "Task details" });
    await expect(drawer).toBeVisible();

    await drawer.getByRole("combobox", { name: "Status" }).selectOption("in_progress");

    // Rapid edits in a row must all survive (none may overwrite another).
    const inThreeWeeks = new Date(Date.now() + 21 * 86_400_000).toISOString().slice(0, 10);
    await drawer.getByLabel("Due date").fill(inThreeWeeks);
    await drawer.getByRole("button", { name: "Add time" }).click();
    const dueTime = drawer.getByRole("group", { name: "Due time" });
    await dueTime.getByRole("combobox", { name: "Hour" }).selectOption("9");
    await dueTime.getByRole("combobox", { name: "Minute" }).selectOption("15");
    await dueTime.getByRole("combobox", { name: "AM or PM" }).selectOption("AM");
    const addSubtask = drawer.getByRole("textbox", { name: "Add subtask" });
    await addSubtask.fill("Check the fridge first");
    await addSubtask.press("Enter");
    await addSubtask.fill("Bring a bag");
    await addSubtask.press("Enter");
    await expect(
      drawer.getByRole("region", { name: "Subtasks" }).getByRole("checkbox"),
    ).toHaveCount(2);
    await expect(dueTime.getByRole("combobox", { name: "Hour" })).toHaveValue("9");
    await expect(dueTime.getByRole("combobox", { name: "Minute" })).toHaveValue("15");

    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();

    const moved = column("In Progress").getByRole("button", { name: /Buy oat milk/ });
    await expect(moved).toBeVisible();
    await expect(moved).toContainText("0/2");
    await expect(moved).toContainText("9:15 AM");
  });

  await test.step("mouse drag reorders within a column and moves across columns", async () => {
    const cardIn = (columnName: string, title: string) =>
      column(columnName).getByRole("button", { name: new RegExp(title) });
    const titlesIn = (columnName: string) =>
      column(columnName).getByRole("listitem").allInnerTexts();

    // Newest first: "Water the plants" sits above "Call the bank". Drag "Call" to the top.
    expect((await titlesIn("To Do"))[0]).toContain("Water the plants");
    await dragWithMouse(
      page,
      cardIn("To Do", "Call the bank"),
      cardIn("To Do", "Water the plants"),
      "top",
    );
    await expect.poll(async () => (await titlesIn("To Do"))[0]).toContain("Call the bank");

    // Then drag "Water the plants" into the empty Done column.
    await dragWithMouse(page, cardIn("To Do", "Water the plants"), column("Done"), "center");
    await expect(cardIn("Done", "Water the plants")).toBeVisible();
  });

  await test.step("keyboard drag: Space to lift, arrows to move, Space to drop", async () => {
    // Wait for each state a sighted keyboard user would see before pressing the next key.
    const card = column("To Do").getByRole("button", { name: /Call the bank/ });
    await card.focus();
    await page.keyboard.press("Space");
    await expect(card).toHaveAttribute("aria-pressed", "true");
    // dnd-kit measures drop targets just after the lift; an arrow pressed within those few
    // milliseconds is ignored (no person is that fast), so retry until the card moves.
    const moved = column("In Progress").getByRole("button", { name: /Call the bank/ });
    await expect(async () => {
      await page.keyboard.press("ArrowRight");
      await expect(moved).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 5_000 });
    await page.keyboard.press("Space");
    await expect(moved).not.toHaveAttribute("aria-pressed", "true");
  });

  await test.step("every move survives a reload", async () => {
    await synced();
    await page.reload();
    await expect(
      column("In Progress").getByRole("button", { name: /Call the bank/ }),
    ).toBeVisible();
    await expect(column("Done").getByRole("button", { name: /Water the plants/ })).toBeVisible();
    await expect(column("To Do").getByRole("listitem")).toHaveCount(0);
  });

  await test.step("arrow keys move focus between cards; 1, 2 and 3 switch views", async () => {
    const inProgress = column("In Progress").getByRole("listitem");
    const card = (index: number) => inProgress.nth(index).getByRole("button");
    await expect(inProgress).toHaveCount(2);

    await card(0).focus();
    await page.keyboard.press("ArrowDown");
    await expect(card(1)).toBeFocused();
    // The last card of a column: down goes nowhere.
    await page.keyboard.press("ArrowDown");
    await expect(card(1)).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(column("Done").getByRole("button", { name: /Water the plants/ })).toBeFocused();
    // Back at the same position (the top): To Do is empty, so left stops in In Progress.
    await page.keyboard.press("ArrowLeft");
    await expect(card(0)).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(card(0)).toBeFocused();

    await page.keyboard.press("2");
    await expect(page).toHaveURL(/\/week$/);
    await page.keyboard.press("3");
    await expect(page).toHaveURL(/\/month$/);
    await page.keyboard.press("1");
    await expect(page).toHaveURL(/\/board$/);
    await expect(inProgress).toHaveCount(2);
  });

  await test.step("Done collapses tasks completed more than a week ago", async () => {
    const tenDaysAgo = new Date(Date.now() - 10 * 86_400_000).toISOString();
    const response = await page.request.post("/api/sync", {
      data: {
        ops: [
          {
            opId: crypto.randomUUID(),
            type: "task.put",
            task: {
              id: crypto.randomUUID(),
              title: "File last year's taxes",
              description: "",
              status: "done",
              priority: "medium",
              labels: [],
              order: "a0",
              dueAt: null,
              allDay: false,
              horizon: "none",
              subtasks: [],
              statusChangedAt: tenDaysAgo,
              completedAt: tenDaysAgo,
              createdAt: tenDaysAgo,
              updatedAt: new Date().toISOString(),
              deletedAt: null,
            },
          },
        ],
      },
    });
    expect(response.ok()).toBe(true);

    await page.reload();
    const done = column("Done");
    await expect(done.getByRole("button", { name: /Water the plants/ })).toBeVisible();
    await expect(done.getByText("File last year's taxes")).toBeHidden();
    const toggle = done.getByRole("button", { name: /done over 7 days ago/ });
    await toggle.click();
    await expect(done.getByText("File last year's taxes")).toBeVisible();
    await expect(done.getByRole("button", { name: /Hide 1 older task/ })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  await test.step("overdue tasks pulse and are counted in the header and navigation", async () => {
    await page.keyboard.press("n");
    await page.keyboard.type("Pay the electricity bill");
    await page.keyboard.press("Enter");
    await column("To Do")
      .getByRole("button", { name: /Pay the electricity bill/ })
      .click();

    const drawer = page.getByRole("dialog", { name: "Task details" });
    await drawer.getByLabel("Due date").fill(dateInput(inDays(-1)));
    await page.keyboard.press("Escape");

    const card = column("To Do").getByRole("button", { name: /Pay the electricity bill/ });
    await expect(card).toContainText("Overdue · Yesterday");
    await expect(page.getByRole("main").getByText("1 overdue", { exact: true })).toBeVisible();
    await expect(
      page
        .getByRole("navigation", { name: "Views" })
        .getByRole("link", { name: /Board \(1 overdue\)/ }),
    ).toBeVisible();
  });

  await test.step("the bell counts new notifications; opening one marks it read", async () => {
    const bell = page.getByRole("button", { name: /^Notifications/ });
    await expect(bell).toHaveAccessibleName(/^Notifications, \d+ new$/);

    await bell.click();
    const panel = page.getByRole("dialog", { name: "Notifications" });
    await expect(panel).toBeVisible();
    await expect(bell).toHaveAccessibleName("Notifications");
    await panel
      .getByRole("button", { name: /^Unread: Pay the electricity bill is overdue/ })
      .click();
    await expect(panel).toBeHidden();

    const drawer = page.getByRole("dialog", { name: "Task details" });
    await expect(drawer.getByRole("textbox", { name: "Title" })).toHaveValue(
      "Pay the electricity bill",
    );
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(bell).toBeFocused();

    await bell.click();
    await expect(
      panel.getByRole("button", { name: /^Pay the electricity bill is overdue/ }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
  });

  await test.step("week planner: drag an unscheduled task onto today, add one on a day", async () => {
    await page
      .getByRole("navigation", { name: "Views" })
      .getByRole("link", { name: "Week" })
      .click();
    const tray = page.getByRole("region", { name: "Unscheduled" });
    const today = page.getByRole("region", { name: `${dayName(inDays(0))}, today` });
    const callTheBank = (where: Locator) => where.getByRole("button", { name: /Call the bank/ });

    await dragWithMouse(page, callTheBank(tray), today, "center");
    await expect(callTheBank(today)).toBeVisible();
    await expect(callTheBank(tray)).toBeHidden();

    // Days gone by take no new tasks. (Weeks start on Monday here, so yesterday is on screen
    // unless today is a Monday.)
    if (inDays(0).getDay() !== 1) {
      await expect(
        page
          .getByRole("region", { name: dayName(inDays(-1)) })
          .getByRole("button", { name: /^Add a task on/ }),
      ).toHaveCount(0);
    }
    await today.getByRole("button", { name: /^Add a task on/ }).click();
    // Typed before quick add has focus, the "n" of "cleaning" would open a fresh, undated one.
    await expect(page.getByRole("textbox", { name: "New task" })).toHaveAttribute(
      "placeholder",
      `What needs doing on ${dayName(inDays(0))}?`,
    );
    await page.keyboard.type("Pick up the dry cleaning");
    await page.keyboard.press("Enter");
    await expect(today.getByRole("button", { name: /Pick up the dry cleaning/ })).toBeVisible();
  });

  await test.step("a weekly repeat shows what's coming; completing it schedules the next", async () => {
    const today = page.getByRole("region", { name: `${dayName(inDays(0))}, today` });
    const inAWeek = page.getByRole("region", { name: dayName(inDays(7)) });
    const dryCleaning = (where: Locator) =>
      where.getByRole("button", { name: /Pick up the dry cleaning/ });
    const drawer = page.getByRole("dialog", { name: "Task details" });
    const status = drawer.getByRole("combobox", { name: "Status" });
    const complete = drawer.getByRole("checkbox", { name: "Complete" });
    const nextWeek = page.getByRole("button", { name: "Next week" });
    const thisWeek = page.getByRole("button", { name: "Today" });

    await dryCleaning(today).click();
    await drawer.getByRole("radio", { name: "Weekly" }).click();
    await expect(drawer.getByRole("button", { name: weekdayOf(inDays(0)) })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(drawer).toContainText(`Next one: ${shortDay(inDays(7))}`);
    await page.keyboard.press("Escape");

    // Next week shows a projected occurrence, not a real task yet.
    await nextWeek.click();
    await expect(dryCleaning(inAWeek)).toHaveAccessibleName(/^Upcoming: /);
    await thisWeek.click();

    await dryCleaning(today).click();
    await expect(complete).toHaveAttribute("aria-checked", "false");
    await complete.click();
    await expect(complete).toHaveAttribute("aria-checked", "true");
    await expect(status).toHaveValue("done");
    await expect(page.getByRole("status").filter({ hasText: "Next one:" })).toBeVisible();
    await page.keyboard.press("Escape");
    await nextWeek.click();
    await expect(dryCleaning(inAWeek)).toHaveAttribute("aria-roledescription", "draggable task");
    await thisWeek.click();

    // Reopening (unticking Complete) takes the untouched next occurrence back.
    await dryCleaning(today).click();
    await complete.click();
    await expect(status).toHaveValue("todo");
    await page.keyboard.press("Escape");
    await nextWeek.click();
    await expect(dryCleaning(inAWeek)).toHaveAccessibleName(/^Upcoming: /);
    await thisWeek.click();
  });

  await test.step("month calendar: click a day to add a task, drag it to reschedule", async () => {
    await page
      .getByRole("navigation", { name: "Views" })
      .getByRole("link", { name: "Month" })
      .click();
    // Two days to come, on one month's page, and neither today nor a week on (where the weekly
    // repeat would sit): tomorrow and the day after, or the 1st and 2nd of next month.
    const [first, second] =
      inDays(1).getMonth() === inDays(2).getMonth()
        ? [inDays(1), inDays(2)]
        : [inDays(2), inDays(3)];
    booksMonthsAhead = first.getMonth() === new Date().getMonth() ? 0 : 1;
    const nextMonth = page.getByRole("button", { name: "Next month" });
    const showBooksMonth = async () => {
      for (let step = 0; step < booksMonthsAhead; step += 1) await nextMonth.click();
    };
    const dayOfMonth = (date: Date) =>
      page.getByRole("group", { name: dayName(date), exact: true });
    const from = dayOfMonth(first);
    const to = dayOfMonth(second);
    const books = (where: Locator) =>
      where.getByRole("button", { name: /Return the library books/ });

    // A day gone by can't take a new task (yesterday, when it's on this month's page).
    const yesterday = page.getByRole("group", { name: dayName(inDays(-1)), exact: true });
    if (inDays(-1).getMonth() === new Date().getMonth()) {
      await expect(yesterday).toBeVisible();
      await expect(yesterday.getByRole("button", { name: /^Add a task on/ })).toHaveCount(0);
    }

    await showBooksMonth();
    const box = await from.boundingBox();
    if (!box) throw new Error("Day is not visible");
    await from.click({ position: { x: box.width / 2, y: box.height - 8 } });
    await expect(page.getByRole("textbox", { name: "New task" })).toHaveAttribute(
      "placeholder",
      `What needs doing on ${dayName(first)}?`,
    );
    await page.keyboard.type("Return the library books");
    await page.keyboard.press("Enter");
    await expect(books(from)).toBeVisible();

    await dragWithMouse(page, books(from), to, "center");
    await expect(books(to)).toBeVisible();
    await synced();
    await page.reload();
    await showBooksMonth();
    await expect(books(to)).toBeVisible();
    await expect(books(from)).toBeHidden();
  });

  await test.step("the whole month fits the window: its last week is on screen", async () => {
    const weeks = page.getByRole("main").getByRole("group");
    const lastDay = weeks.last();
    await expect(lastDay).toBeInViewport({ ratio: 1 });
    // Not even while the view slides in.
    expect(
      await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight),
    ).toBe(false);
  });

  await test.step("the week can start on Sunday, on every device", async () => {
    await page.getByRole("button", { name: "Settings" }).click();
    const dialog = page.getByRole("dialog", { name: "Settings" });
    const saved = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/settings") && response.request().method() === "PUT",
    );
    await dialog.getByRole("radio", { name: "Sunday" }).click();
    await saved;
    await page.keyboard.press("Escape");

    await page
      .getByRole("navigation", { name: "Views" })
      .getByRole("link", { name: "Week" })
      .click();
    const firstDay = page.getByRole("main").getByRole("region").nth(1);
    await expect(firstDay).toHaveAccessibleName(/^Sunday /);
    await page.reload();
    await expect(firstDay).toHaveAccessibleName(/^Sunday /);

    await page
      .getByRole("navigation", { name: "Views" })
      .getByRole("link", { name: "Board" })
      .click();
    await expect(page).toHaveURL(/\/board$/);
  });

  await test.step("quick add: due date, time and priority by click, never in the past", async () => {
    await page.keyboard.press("n");
    const quickAdd = page.getByRole("dialog", { name: "Quick add" });
    await page.keyboard.type("Book the dentist");
    const addTask = quickAdd.getByRole("button", { name: /^Add task/ });

    const dueDate = quickAdd.getByLabel("Due date", { exact: true });
    await expect(dueDate).toHaveAttribute("min", dateInput(inDays(0)));
    await dueDate.fill(dateInput(inDays(-1)));
    await expect(quickAdd.getByRole("alert")).toContainText("a day that has passed");
    await expect(addTask).toBeDisabled();

    await quickAdd.getByRole("button", { name: "Tomorrow" }).click();
    await expect(quickAdd.getByRole("alert")).toBeHidden();
    await quickAdd.getByRole("button", { name: "Add time" }).click();
    const time = quickAdd.getByRole("group", { name: "Due time" });
    await time.getByRole("combobox", { name: "Hour" }).selectOption("3");
    await time.getByRole("combobox", { name: "Minute" }).selectOption("30");
    await time.getByRole("combobox", { name: "AM or PM" }).selectOption("PM");
    await quickAdd.getByRole("radio", { name: "Urgent" }).click();
    await expect(quickAdd).toContainText("Due Tomorrow 3:30 PM · Urgent priority");
    await addTask.click();
    await expect(quickAdd).toBeHidden();

    const card = column("To Do").getByRole("button", { name: /Book the dentist/ });
    await expect(card).toContainText("Tomorrow 3:30 PM");
    await expect(card.getByRole("img", { name: "Urgent priority" })).toBeVisible();
  });

  await test.step("manifest is linked and served", async () => {
    const href = await page.locator('link[rel="manifest"]').getAttribute("href");
    expect(href).toBeTruthy();
    const response = await page.request.get(href ?? "");
    expect(response.ok()).toBe(true);
    expect(await response.json()).toMatchObject({ display: "standalone", start_url: "/board" });
  });

  await test.step("an unknown address shows the not-found page, with a way back", async () => {
    const response = await page.goto("/no-such-page");
    expect(response?.status()).toBe(404);
    await expect(
      page.getByRole("heading", { level: 1, name: "This page wandered off" }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Back to the board" }).click();
    await expect(page).toHaveURL(/\/board$/);
  });

  await test.step("service worker installs and controls the page", async () => {
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await expect
      .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
      .toBe(true);
  });

  await test.step("a task's reminders: the default, plus one more, scheduled on the server", async () => {
    await column("In Progress")
      .getByRole("button", { name: /Buy oat milk/ })
      .click();
    const drawer = page.getByRole("dialog", { name: "Task details" });
    const before = drawer.getByRole("group", { name: "Remind me before it's due" });
    await expect(before.getByRole("button", { name: "1 hour before" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(drawer).toContainText("Your default reminders");
    await before.getByRole("button", { name: "1 day before" }).click();
    await expect(before.getByRole("button", { name: "1 day before" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(drawer).toContainText(/Next reminder: .+ and 1 more/);
    await expect(drawer.getByRole("button", { name: "Use my defaults" })).toBeVisible();
    // No VAPID keys in this environment: reminders reach the app only.
    await expect(drawer).toContainText("This server doesn't send notifications");
    await page.keyboard.press("Escape");
    await synced();

    const taskId = await taskIdOf(page, "Buy oat milk");
    await expect.poll(() => pendingReminders(taskId)).toBe(2);
  });

  await test.step("a due reminder arrives: push, toast, and the bell", async () => {
    await context.grantPermissions(["notifications"]);
    // Another device adds a reminder two seconds from now (minutes are the UI's finest step).
    const taskId = await taskIdOf(page, "Buy oat milk");
    const { tasks } = tasksResponseSchema.parse(
      await (await page.request.get("/api/tasks")).json(),
    );
    const task = tasks.find((candidate) => candidate.id === taskId);
    if (!task?.reminders) throw new Error("Buy oat milk should have its own reminders by now");
    const soon = {
      id: crypto.randomUUID(),
      kind: "absolute",
      at: new Date(Date.now() + 2_000).toISOString(),
    } as const;
    const put = await page.request.post("/api/sync", {
      data: {
        ops: [
          {
            opId: crypto.randomUUID(),
            type: "task.put",
            task: {
              ...task,
              reminders: [...task.reminders, soon],
              updatedAt: new Date().toISOString(),
            },
          },
        ],
      },
    });
    expect(put.ok()).toBe(true);

    // What the worker does every 20 seconds.
    const tick = async () => {
      const response = await page.request.get("/api/cron/tick", {
        headers: { Authorization: `Bearer ${E2E_CRON_SECRET}` },
      });
      return ((await response.json()) as { reminders: { sent: number } }).reminders.sent;
    };
    await expect.poll(tick, { timeout: 10_000 }).toBe(1);
    const { notifications } = notificationsResponseSchema.parse(
      await (await page.request.get("/api/notifications")).json(),
    );
    const [sent] = notifications;
    expect(sent).toMatchObject({ taskId, title: "Buy oat milk" });
    if (!sent) throw new Error("The reminder should be in the notification history");

    await deliverPush(context, page, {
      kind: "reminder",
      notificationId: sent.id,
      taskId,
      title: sent.title,
      body: sent.body,
      url: `/board?task=${taskId}`,
    });
    const toast = page.getByRole("status").filter({ hasText: "Reminder: Buy oat milk" });
    await expect(toast).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const registration = await navigator.serviceWorker.ready;
          return (await registration.getNotifications()).map(({ title, tag }) => ({ title, tag }));
        }),
      )
      .toEqual([{ title: "Buy oat milk", tag: sent.id }]);

    await toast.getByRole("button", { name: "Open" }).click();
    const drawer = page.getByRole("dialog", { name: "Task details" });
    await expect(drawer.getByRole("textbox", { name: "Title" })).toHaveValue("Buy oat milk");
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: /^Notifications/ }).click();
    const panel = page.getByRole("dialog", { name: "Notifications" });
    await expect(panel.getByRole("button", { name: /Reminder: Buy oat milk/ })).toBeVisible();
    await page.keyboard.press("Escape");
  });

  await test.step("a notification's link opens its task", async () => {
    const taskId = await taskIdOf(page, "Buy oat milk");
    await page.goto(`/board?task=${encodeURIComponent(taskId)}`);
    const drawer = page.getByRole("dialog", { name: "Task details" });
    await expect(drawer.getByRole("textbox", { name: "Title" })).toHaveValue("Buy oat milk");
    await expect(page).toHaveURL(/\/board$/);
    await page.keyboard.press("Escape");
  });

  await test.step("offline, the board shows the last-synced tasks", async () => {
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Board" })).toBeVisible();
    await expect(
      column("In Progress").getByRole("button", { name: /Call the bank/ }),
    ).toBeVisible();
    await expect(column("Done").getByRole("button", { name: /Water the plants/ })).toBeVisible();
    await expect(syncStatus).toContainText("Offline");
  });

  await test.step("edits made offline wait on the device, even across a reload", async () => {
    await page.keyboard.press("n");
    await page.keyboard.type("Renew the passport #admin");
    await page.keyboard.press("Enter");
    const passport = (where: Locator) => where.getByRole("button", { name: /Renew the passport/ });
    await expect(passport(column("To Do"))).toBeVisible();

    await column("To Do")
      .getByRole("button", { name: /Pay the electricity bill/ })
      .click();
    const drawer = page.getByRole("dialog", { name: "Task details" });
    await drawer.getByRole("combobox", { name: "Status" }).selectOption("done");
    await page.keyboard.press("Escape");
    const bill = (where: Locator) =>
      where.getByRole("button", { name: /Pay the electricity bill/ });
    await expect(bill(column("Done"))).toBeVisible();

    await expect(syncStatus).toContainText("2 tasks to sync");
    await expect.poll(() => outboxSize(page)).toBe(2);
    await page.reload();
    await expect(passport(column("To Do"))).toBeVisible();
    await expect(bill(column("Done"))).toBeVisible();
    await expect(syncStatus).toContainText("2 tasks to sync");
  });

  await test.step("the other views open offline too", async () => {
    await page
      .getByRole("navigation", { name: "Views" })
      .getByRole("link", { name: "Month" })
      .click();
    await expect(page.getByRole("heading", { level: 1, name: "Month" })).toBeVisible();
    for (let step = 0; step < booksMonthsAhead; step += 1) {
      await page.getByRole("button", { name: "Next month" }).click();
    }
    await expect(page.getByRole("button", { name: /Return the library books/ })).toBeVisible();
    await page
      .getByRole("navigation", { name: "Views" })
      .getByRole("link", { name: "Board" })
      .click();
  });

  await test.step("back online, the waiting edits sync without a reload", async () => {
    await context.setOffline(false);
    await expect(
      page.getByRole("status").filter({ hasText: "Synced your edits to 2 tasks." }),
    ).toBeVisible();
    await synced();

    const response = await page.request.get("/api/tasks");
    const { tasks } = (await response.json()) as { tasks: { title: string; status: string }[] };
    expect(tasks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ title: "Renew the passport", status: "todo" }),
        expect.objectContaining({ title: "Pay the electricity bill", status: "done" }),
      ]),
    );
  });

  await test.step("a page that was never cached shows the offline page", async () => {
    await context.setOffline(true);
    await page.goto("/not-cached-anywhere");
    await expect(page.getByRole("heading", { name: "You're offline" })).toBeVisible();
    await context.setOffline(false);
  });
});

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** Local midnight, `days` from today (calendar arithmetic, so daylight saving can't shift it). */
function inDays(days: number): Date {
  const today = new Date();
  return new Date(today.getFullYear(), today.getMonth(), today.getDate() + days);
}

/** "2026-11-28": what a date input holds (local time). */
function dateInput(date: Date): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function weekdayOf(date: Date): string {
  return WEEKDAYS[date.getDay()] ?? "";
}

/** "Saturday 28 November": how the calendars name a day. */
function dayName(date: Date): string {
  return `${weekdayOf(date)} ${date.getDate()} ${MONTHS[date.getMonth()] ?? ""}`;
}

/** "Sat 5 Dec": how the repeat preview writes a date. */
function shortDay(date: Date): string {
  return `${weekdayOf(date).slice(0, 3)} ${date.getDate()} ${(MONTHS[date.getMonth()] ?? "").slice(0, 3)}`;
}

/** Drags like a person: press, nudge past the activation distance, glide, release. */
async function dragWithMouse(
  page: Page,
  source: Locator,
  target: Locator,
  position: "top" | "center",
): Promise<void> {
  const from = await source.boundingBox();
  const to = await target.boundingBox();
  if (!from || !to) throw new Error("Drag source or target is not visible");
  const startX = from.x + from.width / 2;
  const startY = from.y + from.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 8, startY + 8, { steps: 4 });
  const endY = position === "top" ? to.y + 4 : to.y + to.height / 2;
  await page.mouse.move(to.x + to.width / 2, endY, { steps: 20 });
  await page.mouse.up();
}

/** The id of the signed-in user's task with this title, as the server has it. */
async function taskIdOf(page: Page, title: string): Promise<string> {
  const { tasks } = tasksResponseSchema.parse(await (await page.request.get("/api/tasks")).json());
  const task = tasks.find((candidate) => candidate.title === title);
  if (!task) throw new Error(`No task called “${title}”`);
  return task.id;
}

/** Reminders the server has scheduled for the task and not sent yet. */
async function pendingReminders(taskId: string): Promise<number> {
  const connection = await mongoose.createConnection(E2E_MONGODB_URI).asPromise();
  try {
    return await connection.collection("reminders").countDocuments({ taskId, state: "pending" });
  } finally {
    await connection.close();
  }
}

/** Hands the service worker a push message, as a push service would (Chrome DevTools Protocol). */
async function deliverPush(
  context: BrowserContext,
  page: Page,
  message: PushMessage,
): Promise<void> {
  const cdp = await context.newCDPSession(page);
  const registrationId = new Promise<string>((resolve) => {
    cdp.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => {
      const live = registrations.find((registration) => !registration.isDeleted);
      if (live) resolve(live.registrationId);
    });
  });
  await cdp.send("ServiceWorker.enable");
  await cdp.send("ServiceWorker.deliverPushMessage", {
    origin: new URL(page.url()).origin,
    registrationId: await registrationId,
    data: JSON.stringify(message),
  });
  await cdp.detach();
}

/** Task snapshots waiting in the app's IndexedDB outbox for the server to confirm them. */
function outboxSize(page: Page): Promise<number> {
  return page.evaluate(async (name) => {
    // Opening a database that doesn't exist would create it empty; leave that to the app.
    if (!(await indexedDB.databases()).some((db) => db.name === name)) return -1;
    return new Promise<number>((resolve, reject) => {
      const open = indexedDB.open(name);
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const count = db.transaction("outbox").objectStore("outbox").count();
        count.onsuccess = () => {
          db.close();
          resolve(count.result);
        };
        count.onerror = () => {
          db.close();
          reject(count.error);
        };
      };
    });
  }, OFFLINE_DB.name);
}
