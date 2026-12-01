import { expect, type Page, test } from "@playwright/test";
import { clearChats } from "./chat-db";

/** What the server's stand-in replier ends every reply with. */
const youSaid = (text: string) => `You said: “${text}”`;

test.beforeEach(async () => {
  await clearChats();
});

async function signIn(page: Page) {
  await page.goto("/");
  // A server that has just started can take several seconds to answer its first request.
  await expect(page).toHaveURL(/\/signin$/, { timeout: 15_000 });
  await page.getByRole("button", { name: "Continue as dev user" }).click();
  await expect(page).toHaveURL(/\/board$/);
  await expect(page.getByRole("region", { name: "To Do" })).toBeVisible();
}

function chatParts(page: Page) {
  const dialog = page.getByRole("dialog", { name: "Pulse assistant" });
  return {
    bubble: page.getByRole("button", { name: /^Pulse assistant/ }),
    dialog,
    composer: dialog.getByRole("textbox", { name: "Message Pulse assistant" }),
    send: dialog.getByRole("button", { name: "Send" }),
    stop: dialog.getByRole("button", { name: "Stop" }),
    conversation: dialog.getByRole("list", { name: "Conversation" }),
  };
}

test("desktop: the chat floats beside the board, streams replies, stops and starts over", async ({
  page,
}) => {
  const { bubble, dialog, composer, send, stop, conversation } = chatParts(page);
  const appRoot = page.locator("#app-root");

  await test.step("C opens the chat on its greeting, with the text box focused", async () => {
    await signIn(page);
    // The sync line appears once the app has restored on the client: shortcuts are listening.
    await expect(page.getByRole("group", { name: "Sync status" })).toHaveText("All changes synced");
    await expect(bubble).toHaveAttribute("aria-expanded", "false");
    await page.keyboard.press("c");
    await expect(dialog).toBeVisible();
    await expect(bubble).toHaveAttribute("aria-expanded", "true");
    await expect(dialog.getByRole("heading", { name: "How can I help?" })).toBeVisible();
    await expect(composer).toBeFocused();
    // The socket to the server is up once the header says so.
    await expect(dialog.getByText("Online", { exact: true })).toBeVisible();
    await expect(send).toBeDisabled();
    await expect(dialog.getByRole("button", { name: "New chat" })).toBeDisabled();
    // It doesn't block the page: the board stays usable while you chat.
    await expect(appRoot).not.toHaveAttribute("inert");
  });

  await test.step("typing C in the text box types it", async () => {
    await page.keyboard.type("cc");
    await expect(composer).toHaveValue("cc");
    await expect(dialog).toBeVisible();
    await composer.fill("");
  });

  await test.step("an example question sends itself and the reply streams in", async () => {
    await dialog.getByRole("button", { name: "Plan my day" }).click();
    await expect(conversation.getByText("Plan my day", { exact: true })).toBeVisible();
    await expect(composer).toBeFocused();
    // While the reply is on its way: typing dots, and Stop in place of Send.
    await expect(stop).toBeVisible();
    await expect(dialog.getByText("Pulse assistant is typing")).toBeAttached();
    await expect(conversation).toContainText(youSaid("Plan my day"));
    await expect(send).toBeVisible();
    // Screen readers hear the finished reply once.
    await expect(dialog.getByRole("status")).toContainText(youSaid("Plan my day"));
  });

  await test.step("Shift+Enter starts a new line, Enter sends", async () => {
    await composer.pressSequentially("First line");
    await page.keyboard.press("Shift+Enter");
    await composer.pressSequentially("second line");
    await expect(composer).toHaveValue("First line\nsecond line");
    await page.keyboard.press("Enter");
    await expect(composer).toHaveValue("");
    await expect(conversation).toContainText(youSaid("First line\nsecond line"));
    // The full text is in a moment before the reply ends; until then, Enter won't send.
    await expect(send).toBeVisible();
  });

  await test.step("Stop cuts a reply short and keeps it, marked stopped", async () => {
    await composer.fill("Tell me everything");
    await page.keyboard.press("Enter");
    await stop.click();
    await expect(conversation.getByText(/^Stopped/)).toBeVisible();
    await expect(send).toBeVisible();
    await expect(conversation).not.toContainText(youSaid("Tell me everything"));
    await expect(composer).toBeFocused();
  });

  await test.step("a reload brings the conversation back from the server", async () => {
    await page.reload();
    await expect(page.getByRole("group", { name: "Sync status" })).toHaveText("All changes synced");
    await page.keyboard.press("c");
    await expect(conversation).toContainText(youSaid("Plan my day"));
    await expect(conversation).toContainText(youSaid("First line\nsecond line"));
    await expect(conversation.getByText(/^Stopped/)).toBeVisible();
    await expect(composer).toBeFocused();
  });

  await test.step("New chat empties it, for good", async () => {
    await dialog.getByRole("button", { name: "New chat" }).click();
    await expect(dialog.getByRole("heading", { name: "How can I help?" })).toBeVisible();
    await expect(conversation).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("group", { name: "Sync status" })).toHaveText("All changes synced");
    await page.keyboard.press("c");
    await expect(dialog.getByText("Online", { exact: true })).toBeVisible();
    await expect(dialog.getByRole("heading", { name: "How can I help?" })).toBeVisible();
  });

  await test.step("Esc closes it and hands focus back to the bubble", async () => {
    await composer.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(bubble).toBeFocused();
  });

  await test.step("a reply that finishes while the chat is closed marks the bubble", async () => {
    await bubble.click();
    await composer.fill("Anything new?");
    await page.keyboard.press("Enter");
    await bubble.click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: "Pulse assistant, new reply" })).toBeVisible();

    await bubble.click();
    await expect(conversation).toContainText(youSaid("Anything new?"));
    await expect(page.getByRole("button", { name: "Pulse assistant", exact: true })).toBeVisible();
  });

  await test.step("while quick add is open the chat stays out of the way", async () => {
    await page.getByRole("button", { name: "New task" }).click();
    await expect(page.getByRole("dialog", { name: "Quick add" })).toBeVisible();
    // N's dialog covers the page; C there is just a letter in its title.
    await page.keyboard.type("c");
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Quick add" })).toBeHidden();
  });
});

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("the bubble sits above the + button and opens a full-screen sheet", async ({ page }) => {
    const { bubble, dialog, composer, conversation } = chatParts(page);
    const appRoot = page.locator("#app-root");
    await signIn(page);

    await test.step("stacked over the + button, on the same centre line", async () => {
      const plus = page.getByRole("button", { name: "New task" });
      // Polled: just after navigating, the layout can be swapped in for a moment.
      await expect
        .poll(async () => {
          const [chat, fab] = await Promise.all([bubble.boundingBox(), plus.boundingBox()]);
          if (!chat || !fab) return null;
          return {
            above: chat.y + chat.height < fab.y,
            offCentre: Math.round(chat.x + chat.width / 2 - (fab.x + fab.width / 2)),
          };
        })
        .toEqual({ above: true, offCentre: 0 });
    });

    await test.step("the sheet fills the screen and is modal", async () => {
      await bubble.tap();
      await expect(dialog).toBeVisible();
      await expect
        .poll(async () => dialog.boundingBox())
        .toEqual({
          x: 0,
          y: 0,
          width: 390,
          height: 844,
        });
      await expect(dialog).toHaveAttribute("aria-modal", "true");
      await expect(appRoot).toHaveAttribute("inert", "");
      // Tab keeps cycling inside the sheet.
      for (let press = 0; press < 6; press += 1) await page.keyboard.press("Tab");
      expect(
        await page.evaluate(() => document.activeElement?.closest('[role="dialog"]') !== null),
      ).toBe(true);
    });

    await test.step("a chat works the same", async () => {
      await dialog.getByRole("button", { name: "What's overdue?" }).tap();
      await expect(conversation).toContainText(youSaid("What's overdue?"));
      await composer.fill("Thanks");
      await expect(dialog.getByRole("button", { name: "Send" })).toBeEnabled();
    });

    await test.step("closing gives the page back", async () => {
      await dialog.getByRole("button", { name: "Close chat" }).tap();
      await expect(dialog).toBeHidden();
      await expect(appRoot).not.toHaveAttribute("inert");
    });
  });
});
