import { expect, test } from "@playwright/test";
import { E2E } from "../e2e.env.js";
import { pkt } from "./helpers.js";
import {
  caption, choose, click, confirm, goto, installCursor, nav, pause, register, setValue, signIn, signOut, type,
} from "./human.js";

/**
 * The complete P11 story, recorded as one human-paced browser session.
 * Every step asserts its outcome, so the video doubles as an acceptance test.
 */
test.use({ video: { mode: "on", size: { width: 1280, height: 720 } } });

const SARA = { name: "Sara Khan", email: "sara@e2e.test", division: "B" };
const BILAL = { name: "Bilal Ahmed", email: "bilal@e2e.test", division: "A" };
const row = (page, text) => page.getByRole("row").filter({ hasText: text });
const stat = (page, label) => page.locator(".stat", { hasText: label });
const EMAILS = {
  Administrator: E2E.accounts.admin,
  "Organizer 1": E2E.accounts.organizer1,
  "Organizer 2": E2E.accounts.organizer2,
  Participant: E2E.accounts.participant,
};

/** One-click reviewer sign-in from the Sign In page dropdown. */
async function quickSignIn(page, label, heading) {
  if (await page.getByRole("button", { name: "Sign Out" }).isVisible()) await signOut(page);
  await click(page, page.getByRole("navigation").getByRole("link", { name: "Sign In" }));
  await choose(page, page.getByLabel("Quick sign-in for reviewers"), { label: `${label} — ${EMAILS[label]}` });
  await expect(page.getByRole("heading", { name: heading })).toBeVisible();
  await pause(page, 900);
}

test("University Tech Festival — full registration journey", async ({ page }) => {
  test.setTimeout(25 * 60_000); // human-paced recording runs about 13 minutes
  await installCursor(page);

  await test.step("1. Guests browse events with vacancies and queue sizes", async () => {
    await goto(page, "/");
    await caption(page, "University Technology Festival — CSC336 Task 2 (P11) walkthrough");
    await click(page, page.getByRole("link", { name: "Browse Events" }));
    await caption(page, "Every event shows its free places and waiting-list size");
    await click(page, page.getByRole("link", { name: /WS101/ }));
    await expect(page.getByText("Places free", { exact: true })).toBeVisible();
    await caption(page, "Event details: capacity, places free, waiting list and closing time");
  });

  await test.step("2. Participants register (Sara: division B, Bilal: division A)", async () => {
    await caption(page, "Sara registers as a participant in division B", 2200);
    await register(page, SARA);
    await expect(page.getByText("Remaining allowance", { exact: true })).toBeVisible();
    await caption(page, "Her dashboard shows confirmed entries and the remaining allowance (max 4)");
    await caption(page, "Bilal registers in division A", 2000);
    await register(page, BILAL);
    await pause(page);
  });

  await test.step("3. Organizer 1 creates and publishes a one-place workshop", async () => {
    await caption(page, "Reviewers can sign in with one click from the Sign In page", 2500);
    await quickSignIn(page, "Organizer 1", "Organizer Dashboard");
    await nav(page, "Manage Events");
    await caption(page, "Organizer 1 creates workshop WS301 with a single place", 2500);
    await type(page, page.getByLabel("Event code"), "WS301");
    await type(page, page.getByLabel("Title"), "Intro to Docker");
    await type(page, page.getByLabel("Description"), "Containerise a Node.js app step by step.");
    await type(page, page.getByLabel("Capacity (1–28)"), "1");
    await type(page, page.getByLabel("Entry fee (PKR)"), "800");
    await setValue(page, page.getByLabel("Registration opens"), pkt(0, "12:00"));
    await setValue(page, page.getByLabel("Registration closes"), pkt(1, "18:00"));
    await click(page, page.getByRole("button", { name: "Create Event" }));
    await expect(page.getByText("Draft event created.")).toBeVisible();
    await pause(page, 1000);
    await click(page, page.locator(".owned-item", { hasText: "WS301" }).getByRole("button", { name: "Publish" }));
    await expect(page.getByText("Event published.")).toBeVisible();
    await caption(page, "WS301 is published — registration opens at 12:00 on the festival clock");
  });

  await test.step("4. Admin advances the festival clock so WS301 opens", async () => {
    await quickSignIn(page, "Administrator", "Admin Dashboard");
    await caption(page, "The festival clock governs all activity — only the administrator moves it");
    await expect(stat(page, "Upcoming events")).toContainText("1");
    await expect(stat(page, "Open events")).toContainText("2");
    await setValue(page, page.getByLabel("Advance to (PKT)"), pkt(0, "12:30"));
    await click(page, page.getByRole("button", { name: "Advance clock" }));
    await expect(page.getByText("Clock advanced.")).toBeVisible();
    await expect(stat(page, "Open events")).toContainText("3");
    await caption(page, "Clock moved to 12:30 — WS301 is now open");
  });

  await test.step("5. The first request takes the only place", async () => {
    await quickSignIn(page, "Participant", "Participant Dashboard");
    await nav(page, "Events");
    await click(page, page.getByRole("link", { name: /WS301/ }));
    await caption(page, "The demo participant (division C) requests the only place", 2500);
    await click(page, page.getByRole("button", { name: "Request a place" }));
    await expect(page.getByText("Your request was recorded.")).toBeVisible();
    await expect(page.locator(".detail-list")).toContainText("Confirmed");
    await caption(page, "Confirmed — WS301 is now full");
  });

  await test.step("6. Full event: Sara and Bilal join the waiting list", async () => {
    await signIn(page, SARA.email);
    await nav(page, "Events");
    await click(page, page.getByRole("link", { name: /WS301/ }));
    await caption(page, "WS301 is full, so Sara is offered the waiting list instead", 2500);
    await click(page, page.getByRole("button", { name: "Join the waiting list" }));
    await expect(page.locator(".detail-list")).toContainText("Waiting");
    await pause(page);

    await nav(page, "Events");
    await click(page, page.getByRole("link", { name: /WS101/ }));
    await click(page, page.getByRole("button", { name: "Request a place" }));
    await expect(page.locator(".detail-list")).toContainText("Confirmed");
    await nav(page, "Dashboard");
    await expect(stat(page, "Remaining allowance")).toContainText("3");
    await caption(page, "One confirmation and one waiting entry — waiting uses no allowance");

    await signIn(page, BILAL.email);
    await nav(page, "Events");
    await click(page, page.getByRole("link", { name: /WS301/ }));
    await click(page, page.getByRole("button", { name: "Join the waiting list" }));
    await expect(page.locator(".detail-list")).toContainText("Waiting");
    await caption(page, "Bilal joins the waiting list after Sara");
  });

  await test.step("7. The organizer inspects occupancy and the ordered claims", async () => {
    await quickSignIn(page, "Organizer 1", "Organizer Dashboard");
    await click(page, page.getByRole("link", { name: /WS301/ }));
    await expect(stat(page, "Occupancy")).toContainText("1");
    await expect(stat(page, "Queue size")).toContainText("2");
    const claims = page.locator("table").first().getByRole("row");
    await expect(claims.nth(1)).toContainText("Bilal Ahmed");
    await expect(claims.nth(2)).toContainText("Sara Khan");
    await caption(page, "Capacity, occupancy, vacancies, queue size and every claim in order");
    await caption(page, "Division C ranks first, then A, then B — so Bilal (A) is ahead of Sara (B)", 3800);
  });

  await test.step("8. A confirmed withdrawal promotes the first eligible claim", async () => {
    await quickSignIn(page, "Participant", "Participant Dashboard");
    await caption(page, "The demo participant withdraws from WS301", 2200);
    await confirm(page, row(page, "WS301"), "Withdraw");
    await expect(row(page, "WS301")).toContainText("Withdrawn");
    await caption(page, "Destructive actions ask for confirmation first; the place is released", 2800);

    await signIn(page, BILAL.email);
    await nav(page, /Notifications/);
    await expect(page.getByText("Promoted from waiting list")).toBeVisible();
    await caption(page, "Bilal is promoted automatically and receives a dated notice");
    await click(page, page.getByRole("button", { name: "Mark all as read" }));
    await expect(page.getByText("0 unread")).toBeVisible();
    await nav(page, "Dashboard");
    await expect(row(page, "WS301")).toContainText("Confirmed");
    await caption(page, "Promotion keeps the original entry ID and submission time");
  });

  await test.step("9. A captain forms a team and invites by email", async () => {
    await quickSignIn(page, "Participant", "Participant Dashboard");
    await nav(page, "Events");
    await click(page, page.getByRole("link", { name: /CP201/ }));
    await caption(page, "Competitions are entered as teams — the demo participant forms one", 2800);
    await type(page, page.getByLabel("Team name"), "Null Pointers");
    await click(page, page.getByRole("button", { name: "Form team" }));
    await expect(page.getByRole("heading", { name: "Null Pointers" })).toBeVisible();
    await type(page, page.getByLabel("Invite a registered participant by email"), SARA.email);
    await click(page, page.getByRole("button", { name: "Send invitation" }));
    await expect(page.getByText(`Invitation sent to ${SARA.email}.`)).toBeVisible();
    await caption(page, "Outstanding invitations are listed — an invitation reserves no place");
  });

  await test.step("10. Only the recipient can accept", async () => {
    await signIn(page, SARA.email);
    await nav(page, "Invitations");
    await caption(page, "Sara sees the invitation; received and sent invitations are kept apart", 2800);
    await click(page, row(page, "Null Pointers").getByRole("button", { name: "Accept" }));
    await expect(row(page, "Null Pointers")).toContainText("Accepted");
    await pause(page);
  });

  await test.step("11. The captain enters all accepted members together", async () => {
    await quickSignIn(page, "Participant", "Participant Dashboard");
    await nav(page, "Teams");
    await click(page, page.getByRole("link", { name: /Null Pointers/ }));
    await caption(page, "The captain submits the whole roster (2–4 members) at once", 2500);
    await click(page, page.getByRole("button", { name: "Enter team with all 2 members" }));
    await expect(page.getByText("Team entry submitted.")).toBeVisible();
    await expect(page.getByText("Roster locked")).toBeVisible();
    await caption(page, "Confirmed — the roster and captaincy are now locked");
  });

  await test.step("12. The event owner withdraws an entry with a reason", async () => {
    await quickSignIn(page, "Organizer 2", "Organizer Dashboard");
    await click(page, page.getByRole("link", { name: /CP201/ }));
    await caption(page, "Organizer 2 owns CP201 and sees every roster and status", 2800);
    await click(page, row(page, "Null Pointers").getByRole("button", { name: "Withdraw" }));
    await type(page, page.getByPlaceholder("Reason (required)"), "Duplicate registration");
    await click(page, page.getByRole("button", { name: "Confirm" }));
    await expect(row(page, "Null Pointers")).toContainText("Withdrawn");
    await caption(page, "The owner must give a reason; the team unlocks");

    await signIn(page, SARA.email);
    await nav(page, /Notifications/);
    await expect(page.getByText("Reason: Duplicate registration")).toBeVisible();
    await caption(page, "Every member receives the withdrawal notice with its reason");
  });

  await test.step("13. At closing time waiting entries expire and confirmations stand", async () => {
    await quickSignIn(page, "Administrator", "Admin Dashboard");
    await setValue(page, page.getByLabel("Advance to (PKT)"), pkt(1, "18:30"));
    await click(page, page.getByRole("button", { name: "Advance clock" }));
    await expect(page.getByText("Clock advanced. Closed: WS301.")).toBeVisible();
    await caption(page, "Advancing past 18:00 applies the WS301 closing time");

    await signIn(page, SARA.email);
    await nav(page, "Dashboard");
    await expect(row(page, "WS301")).toContainText("Expired");
    await expect(row(page, "WS101")).toContainText("Confirmed");
    await caption(page, "Sara's waiting entry expired; her WS101 confirmation stands");
  });

  await test.step("14. Mobile navigation", async () => {
    await page.setViewportSize({ width: 390, height: 720 });
    await pause(page, 800);
    await click(page, page.getByRole("button", { name: "Toggle navigation" }));
    await caption(page, "Responsive layout with a mobile menu; every view has its own link", 2800);
    await nav(page, "Teams");
    await expect(page.getByRole("heading", { name: "My Teams" })).toBeVisible();
    await pause(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await caption(page, "All outcomes come from the live API and MongoDB Atlas — end of walkthrough", 4000);
  });
});
