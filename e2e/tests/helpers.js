import { expect } from "@playwright/test";
import { E2E } from "../e2e.env.js";

/** A link in the main navigation bar (avoids matching page links with the same text). */
export const navLink = (page, name) => page.getByRole("navigation").getByRole("link", { name, exact: typeof name === "string" });

/** Signs in through the UI, signing out first when someone is already signed in. */
export async function signIn(page, email, password = E2E.password) {
  const signOut = page.getByRole("button", { name: "Sign Out" });
  if (await signOut.isVisible()) await signOut.click();
  else await page.evaluate(() => localStorage.clear()).catch(() => {});
  await page.goto("/signin");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(page).not.toHaveURL(/\/signin$/);
}

export async function signOut(page) {
  await page.getByRole("button", { name: "Sign Out" }).click();
  await expect(page.getByRole("link", { name: "Sign In" })).toBeVisible();
}

/** Registers a participant through the UI; lands on the dashboard. */
export async function register(page, { name, email, division, university = "COMSATS University" }) {
  await page.goto("/register");
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("University").fill(university);
  await page.getByLabel("Academic division").selectOption(division);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(E2E.password);
  await page.getByRole("button", { name: "Register" }).click();
  await expect(page.getByRole("heading", { name: "Participant Dashboard" })).toBeVisible();
}

/** Clicks a two-step (confirm) button. */
export async function confirmClick(scope, label) {
  await scope.getByRole("button", { name: label }).click();
  await scope.getByRole("button", { name: "Yes, continue" }).click();
}

/** Shows a caption banner in the recording (test-only overlay, not part of the app). */
export async function caption(page, text) {
  await page.evaluate((message) => {
    let banner = document.getElementById("e2e-caption");
    if (!banner) {
      banner = document.createElement("div");
      banner.id = "e2e-caption";
      banner.style.cssText =
        "position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:9999;max-width:90%;" +
        "background:rgba(16,43,70,.94);color:#fff;font:600 15px system-ui;padding:10px 18px;border-radius:10px;" +
        "box-shadow:0 8px 24px rgba(0,0,0,.25);pointer-events:none;text-align:center";
      document.body.appendChild(banner);
    }
    banner.textContent = message;
  }, text);
  await page.waitForTimeout(3500); // long enough to read
}

export const pkt = (day, time) => {
  const d = new Date(`${E2E.firstDate}T${time}:00+05:00`);
  const shifted = new Date(d.getTime() + day * 86_400_000 + 5 * 3_600_000);
  return shifted.toISOString().slice(0, 16); // value for <input type="datetime-local"> in PKT
};
