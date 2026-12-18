/**
 * Human-like interaction helpers for the recorded demo.
 * Headless recordings show no mouse, so a cursor overlay (test-only, never part of
 * the app) follows the real mouse events; the mouse glides to each target,
 * clicks show a ripple, and text is typed key by key.
 */
import { expect } from "@playwright/test";
import { E2E } from "../e2e.env.js";

const CURSOR_SCRIPT = () => {
  const install = () => {
    if (document.getElementById("demo-cursor")) return;
    const cursor = document.createElement("div");
    cursor.id = "demo-cursor";
    cursor.innerHTML =
      '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M4 2l15 11-6.5 1.2L16 21l-3 1.4-3.4-6.9L4 20z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    const saved = JSON.parse(sessionStorage.getItem("demo-cursor") || '{"x":640,"y":360}');
    cursor.style.cssText = `position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;transform:translate(${saved.x}px,${saved.y}px);filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))`;
    document.body.appendChild(cursor);

    document.addEventListener("mousemove", (e) => {
      cursor.style.transform = `translate(${e.clientX}px,${e.clientY}px)`;
      sessionStorage.setItem("demo-cursor", JSON.stringify({ x: e.clientX, y: e.clientY }));
    }, true);
    document.addEventListener("mousedown", (e) => {
      const ripple = document.createElement("div");
      ripple.style.cssText = `position:fixed;left:${e.clientX - 18}px;top:${e.clientY - 18}px;width:36px;height:36px;border-radius:50%;` +
        "background:rgba(22,123,120,.35);border:2px solid rgba(22,123,120,.8);z-index:2147483646;pointer-events:none;" +
        "transition:transform .45s ease-out,opacity .45s ease-out;transform:scale(.3);opacity:1";
      document.body.appendChild(ripple);
      requestAnimationFrame(() => { ripple.style.transform = "scale(1.4)"; ripple.style.opacity = "0"; });
      setTimeout(() => ripple.remove(), 500);
    }, true);
  };
  if (document.body) install();
  else document.addEventListener("DOMContentLoaded", install);
};

export const installCursor = (page) => page.addInitScript(CURSOR_SCRIPT);

let lastPosition = { x: 640, y: 360 };

/** Glides the mouse to the centre of `locator` at a natural speed. */
async function moveTo(page, locator) {
  await locator.scrollIntoViewIfNeeded();
  await page.waitForTimeout(150);
  const box = await locator.boundingBox();
  const target = { x: box.x + box.width / 2, y: box.y + Math.min(box.height / 2, 20) };
  const distance = Math.hypot(target.x - lastPosition.x, target.y - lastPosition.y);
  await page.mouse.move(target.x, target.y, { steps: Math.max(12, Math.round(distance / 14)) });
  lastPosition = target;
  await page.waitForTimeout(250);
  return target;
}

export async function click(page, locator) {
  await expect(locator).toBeVisible();
  const { x, y } = await moveTo(page, locator);
  await page.mouse.click(x, y);
  await page.waitForTimeout(500);
}

/** Clicks a field and types into it key by key. */
export async function type(page, locator, text) {
  await click(page, locator);
  await locator.fill("");
  await locator.pressSequentially(text, { delay: 55 });
  await page.waitForTimeout(250);
}

/** Date/time pickers: click the field, then set the value. */
export async function setValue(page, locator, value) {
  await click(page, locator);
  await locator.fill(value);
  await page.waitForTimeout(350);
}

export async function choose(page, locator, option) {
  await click(page, locator);
  await locator.selectOption(option);
  await page.waitForTimeout(400);
}

export async function goto(page, path) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(600);
}

/** Lets the viewer read the result of the last action. */
export const pause = (page, ms = 1500) => page.waitForTimeout(ms);

/** Caption banner explaining the current step (test-only overlay). */
export async function caption(page, text, ms = 3200) {
  await page.evaluate((message) => {
    let banner = document.getElementById("e2e-caption");
    if (!banner) {
      banner = document.createElement("div");
      banner.id = "e2e-caption";
      banner.style.cssText =
        "position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2147483645;max-width:90%;" +
        "background:rgba(16,43,70,.94);color:#fff;font:600 16px system-ui;padding:11px 20px;border-radius:10px;" +
        "box-shadow:0 8px 24px rgba(0,0,0,.25);pointer-events:none;text-align:center;transition:opacity .3s";
      document.body.appendChild(banner);
    }
    banner.textContent = message;
  }, text);
  await page.waitForTimeout(ms);
}

const navLink = (page, name) => page.getByRole("navigation").getByRole("link", { name, exact: typeof name === "string" });
export const nav = (page, name) => click(page, navLink(page, name));

export async function signOut(page) {
  await click(page, page.getByRole("button", { name: "Sign Out" }));
  await expect(page.getByRole("navigation").getByRole("link", { name: "Sign In" })).toBeVisible();
}

export async function signIn(page, email, password = E2E.password) {
  if (await page.getByRole("button", { name: "Sign Out" }).isVisible()) await signOut(page);
  await click(page, page.getByRole("navigation").getByRole("link", { name: "Sign In" }));
  await type(page, page.getByLabel("Email"), email);
  await type(page, page.getByLabel("Password"), password);
  await click(page, page.getByRole("button", { name: "Sign In" }));
  await expect(page.getByRole("button", { name: "Sign Out" })).toBeVisible();
  await pause(page, 800);
}

export async function register(page, { name, email, division, university = "COMSATS University" }) {
  if (await page.getByRole("button", { name: "Sign Out" }).isVisible()) await signOut(page);
  await click(page, page.getByRole("navigation").getByRole("link", { name: "Register" }));
  await type(page, page.getByLabel("Name"), name);
  await type(page, page.getByLabel("University"), university);
  await choose(page, page.getByLabel("Academic division"), division);
  await type(page, page.getByLabel("Email"), email);
  await type(page, page.getByLabel("Password"), E2E.password);
  await click(page, page.getByRole("button", { name: "Register" }));
  await expect(page.getByRole("heading", { name: "Participant Dashboard" })).toBeVisible();
}

/** Two-step destructive button: click it, then confirm. */
export async function confirm(page, scope, label) {
  await click(page, scope.getByRole("button", { name: label }));
  await click(page, scope.getByRole("button", { name: "Yes, continue" }));
}
