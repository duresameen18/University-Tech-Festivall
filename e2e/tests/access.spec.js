import { expect, test } from "@playwright/test";
import { E2E } from "../e2e.env.js";
import { navLink, signIn } from "./helpers.js";

test.describe("access, direct links and refresh", () => {
  test("guests are sent to sign in and returned to the page they wanted", async ({ page }) => {
    await page.goto("/participant");
    await expect(page).toHaveURL(/\/signin$/);
    await page.getByLabel("Email").fill(E2E.accounts.participant);
    await page.getByLabel("Password").fill(E2E.password);
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/participant$/);
    await expect(page.getByRole("heading", { name: "Participant Dashboard" })).toBeVisible();
  });

  test("wrong credentials show a clear error", async ({ page }) => {
    await page.goto("/signin");
    await page.getByLabel("Email").fill(E2E.accounts.participant);
    await page.getByLabel("Password").fill("wrong-password");
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page.getByRole("alert")).toHaveText("Email or password is incorrect.");
  });

  test("quick sign-in dropdown signs in as each demo account in one step", async ({ page }) => {
    const cases = [
      ["Administrator", E2E.accounts.admin, "Admin Dashboard"],
      ["Organizer 1", E2E.accounts.organizer1, "Organizer Dashboard"],
      ["Organizer 2", E2E.accounts.organizer2, "Organizer Dashboard"],
      ["Participant", E2E.accounts.participant, "Participant Dashboard"],
    ];
    for (const [label, email, heading] of cases) {
      await page.goto("/signin");
      const signOut = page.getByRole("button", { name: "Sign Out" });
      if (await signOut.isVisible()) { await signOut.click(); await page.goto("/signin"); }
      await page.getByLabel("Quick sign-in for reviewers").selectOption({ label: `${label} — ${email}` });
      await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    }
  });

  test("each role sees only its own navigation and pages", async ({ page }) => {
    await signIn(page, E2E.accounts.participant);
    await expect(navLink(page, "Teams")).toBeVisible();
    await page.goto("/admin");
    await expect(page.getByText("Your account does not have access to this page.")).toBeVisible();

    await signIn(page, E2E.accounts.organizer1);
    await expect(navLink(page, "Manage Events")).toBeVisible();
    await expect(navLink(page, "Teams")).toHaveCount(0);
    await page.goto("/manage-events/CP201"); // owned by organizer 2
    await expect(page.getByRole("alert")).toHaveText("Only the event owner can manage this event.");

    await signIn(page, E2E.accounts.admin);
    await expect(navLink(page, "Users")).toBeVisible();
  });

  test("direct links survive a page refresh and show the right tab title", async ({ page }) => {
    await page.goto("/events/WS101");
    await expect(page.getByRole("heading", { name: "Hands-on Web APIs" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Hands-on Web APIs" })).toBeVisible();
    await expect(page).toHaveTitle(/WS101/);

    await signIn(page, E2E.accounts.participant);
    await page.goto("/notifications");
    await page.reload();
    await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible();
  });

  test("unknown pages show a friendly not-found view", async ({ page }) => {
    await page.goto("/does-not-exist");
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  });

  test("the events catalog searches and filters", async ({ page }) => {
    await page.goto("/events");
    await expect(page.getByText("2 matching events")).toBeVisible();
    await page.getByPlaceholder("Search event title or code").fill("sprint");
    await expect(page.getByText("1 matching events")).toBeVisible();
    await expect(page.getByRole("link", { name: /CP201/ })).toBeVisible();
    await page.getByPlaceholder("Search event title or code").fill("");
    await page.getByLabel("Format").selectOption("Workshop");
    await expect(page.getByRole("link", { name: /WS101/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /CP201/ })).toHaveCount(0);
  });
});
