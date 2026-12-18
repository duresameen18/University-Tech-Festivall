import { expect, test } from "@playwright/test";
import { E2E } from "../e2e.env.js";
import { navLink, signIn } from "./helpers.js";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test("mobile navigation opens, navigates and closes", async ({ page }) => {
  await signIn(page, E2E.accounts.participant);
  const toggle = page.getByRole("button", { name: "Toggle navigation" });
  await expect(toggle).toBeVisible();
  await expect(navLink(page, "Invitations")).toBeHidden();

  await toggle.click();
  await navLink(page, "Invitations").click();
  await expect(page.getByRole("heading", { name: "Invitations" })).toBeVisible();
  await expect(navLink(page, "Teams")).toBeHidden(); // menu closed after navigating

  // Wide tables scroll inside their container instead of breaking the layout.
  await page.goto("/participant");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
