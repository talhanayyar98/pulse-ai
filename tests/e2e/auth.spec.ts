import { expect, type Page, test } from "@playwright/test";
import mongoose from "mongoose";
import { createResetToken } from "@/lib/server/auth/password-reset";
import { E2E_MONGODB_URI } from "./env";

const EMAIL = "grace@example.com";
const PASSWORD = "first bug!";
const NEW_PASSWORD = "second bug!";

/** The address a reset email would carry, made straight in the server's database. */
async function resetLink(): Promise<string> {
  process.env.MONGODB_URI = E2E_MONGODB_URI;
  const token = await createResetToken(EMAIL);
  await mongoose.disconnect();
  return `/reset-password?token=${token}`;
}

async function signOut(page: Page) {
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/signin$/);
}

async function signIn(page: Page, password: string) {
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

test("sign up, sign out and in again, then reset the password", async ({ page }) => {
  await test.step("sign-up takes two steps and opens the board", async () => {
    await page.goto("/signin");
    await page.getByRole("link", { name: "Create an account" }).click();
    await page.getByLabel("Full name").fill("Grace Hopper");
    await page.getByLabel("Email").fill(EMAIL);
    await page.getByLabel("Password", { exact: true }).fill("too short");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText("with at least one special character")).toBeVisible();
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Continue" }).click();

    await page.getByLabel("Day").selectOption("9");
    await page.getByLabel("Month").selectOption("December");
    await page.getByLabel("Year").selectOption("1990");
    await page.getByRole("radio", { name: "Work" }).click();
    await page.getByLabel("What do you do?").fill("Computer scientist");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/board$/);
    await expect(page.getByText("Grace Hopper")).toBeVisible();
  });

  await test.step("only the right password signs back in", async () => {
    await signOut(page);
    await signIn(page, "wrong bug!");
    await expect(page.getByText("Email or password is incorrect")).toBeVisible();
    await signIn(page, PASSWORD);
    await expect(page).toHaveURL(/\/board$/);
    await signOut(page);
  });

  await test.step("asking for a reset link doesn't say who has an account", async () => {
    await page.getByRole("link", { name: "Forgot password?" }).click();
    await page.getByLabel("Email").fill("nobody@example.com");
    await page.getByRole("button", { name: "Send the link" }).click();
    await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Send again in \d+s/ })).toBeDisabled();
  });

  await test.step("a reset link sets a new password, once", async () => {
    const link = await resetLink();
    await page.goto(link);
    await page.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD);
    await page.getByLabel("Same password again", { exact: true }).fill(NEW_PASSWORD);
    await page.getByRole("button", { name: "Save and sign in" }).click();
    await expect(page).toHaveURL(/\/board$/);

    await page.goto(link);
    await expect(page.getByRole("heading", { name: "This link has expired" })).toBeVisible();
    await page.goto("/board");
    await signOut(page);
    await signIn(page, NEW_PASSWORD);
    await expect(page).toHaveURL(/\/board$/);
  });
});
