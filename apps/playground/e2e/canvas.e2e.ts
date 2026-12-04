/* The canvas in a real browser: drag, live warnings, refused drops, the card
   tray, the tour and the phone layout. Every test also fails on a console
   error or a Content Security Policy violation. */
import { expect, test, type Page } from "@playwright/test";

const problems: string[] = [];

test.beforeEach(async ({ page }) => {
  problems.length = 0;
  page.on("console", m => { if (m.type() === "error") problems.push(m.text()); });
  page.on("pageerror", e => problems.push(e.message));
});

test.afterEach(() => {
  expect(problems, "console errors or blocked resources").toEqual([]);
});

/** Open the playground fresh, with the tour already seen unless asked otherwise. */
async function open(page: Page, { tour = false } = {}) {
  await page.addInitScript(t => {
    try { localStorage.removeItem("bricklaw:session"); if (!t) localStorage.setItem("bricklaw:tour-done", "1"); else localStorage.removeItem("bricklaw:tour-done"); } catch { /* storage blocked */ }
  }, tour);
  await page.goto("/");
  await expect(page.locator('#board [data-id="balance"]')).toBeVisible();
}

const centre = async (page: Page, id: string) => {
  const b = (await page.locator(`#board [data-id="${id}"]`).boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};

/** A real mouse drag in small steps, optionally pausing before release. */
async function drag(page: Page, id: string, dx: number, dy: number, beforeRelease?: () => Promise<void>) {
  const c = await centre(page, id);
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.mouse.move(c.x + dx, c.y + dy, { steps: 12 });
  if (beforeRelease) await beforeRelease();
  await page.mouse.up();
}

const note = (page: Page) => page.locator("#note");

test("a card dragged off the phone lands there, and every rule still passes", async ({ page }) => {
  await open(page);
  await drag(page, "balance", 420, 0);
  await expect(note(page)).toContainText("Moved balance card");
  await expect(note(page)).toContainText("active rules pass");
  const style = await page.locator('#board [data-id="balance"]').getAttribute("style");
  expect(style).not.toMatch(/left:\s*16px/);
});

test("a drop that breaks a rule warns before release, then springs back", async ({ page }) => {
  await open(page);
  await drag(page, "spending", 0, -90, async () => {
    await expect(page.locator("#board .bl-el--warn")).toHaveCount(2);
    await expect(page.locator("#board .bl-sel__chip")).toHaveText(/Breaks No overlaps/);
  });
  await expect(note(page)).toContainText("Move reverted");
  await expect(page.locator("#board .bl-el--warn")).toHaveCount(0);
  expect(await page.locator('#board [data-id="spending"]').getAttribute("style")).toMatch(/top:\s*320px/);
});

test("a card added from the tray parks beside the phone, and Delete removes it", async ({ page }) => {
  await open(page);
  await page.locator('[data-add="0"]').click();
  const goal = page.locator('#board [data-id="savings-goal-2"]');
  await expect(goal).toBeVisible();
  await expect(note(page)).toContainText("Added savings goal");
  await page.locator("#board").focus();
  await page.keyboard.press("Delete");
  await expect(goal).toHaveCount(0);
  await expect(note(page)).toContainText("Removed savings goal");
});

test("a second actions row is refused by the one-primary-action rule", async ({ page }) => {
  await open(page);
  await page.locator('[data-add="3"]').click();
  await expect(note(page)).toContainText("Add reverted");
  await expect(page.locator('#board [data-id="quick-actions-2"]')).toHaveCount(0);
});

test("zoom buttons change the zoom, and the percentage fits the phone again", async ({ page }) => {
  await open(page);
  const pct = page.locator("#zoom-fit");
  const fitted = await pct.textContent();
  await page.locator("#zoom-out").click();
  await expect(pct).not.toHaveText(fitted!);
  await pct.click();
  await expect(pct).toHaveText(fitted!);
});

test("the tour opens on a first visit and moves on when you do each step", async ({ page }) => {
  await open(page, { tour: true });
  const tour = page.locator(".bl-coach");
  await expect(tour).toContainText("1 of 4");
  await drag(page, "balance", 420, 0);
  await expect(tour).toContainText("2 of 4");
  await tour.getByRole("button", { name: "Skip tour" }).click();
  await expect(tour).toHaveCount(0);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 375, height: 812 } });
  test("the phone screen is centred and nothing scrolls sideways", async ({ page }) => {
    await open(page);
    const phone = (await page.locator("#board .fd").boundingBox())!;
    expect(Math.abs(phone.x + phone.width / 2 - 375 / 2)).toBeLessThan(12);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    expect(await page.evaluate(() => { const a = document.querySelector<HTMLElement>(".bl-canvas")!; return a.scrollWidth - a.clientWidth; })).toBeLessThanOrEqual(1);
  });
});

test("Copy link puts the layout in a link that opens it again", async ({ page, context }) => {
  // Headless Linux browsers (the GitHub check) return an empty system clipboard, so capture what the app writes.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t: string) => { (window as unknown as { __copied: string }).__copied = t; } } });
  });
  await open(page);
  await drag(page, "balance", 420, 0);
  await expect(note(page)).toContainText("Moved balance card");
  await page.locator("#share").click();
  await expect(page.locator(".bl-toasts")).toContainText("Link copied");
  const link = await page.evaluate(() => (window as unknown as { __copied: string }).__copied);
  expect(link).toMatch(/#s=[A-Za-z0-9_-]+$/);
  const other = await context.newPage();
  await other.addInitScript(() => { localStorage.removeItem("bricklaw:session"); localStorage.setItem("bricklaw:tour-done", "1"); });
  await other.goto(link);
  await expect(other.locator("#note")).toContainText("Opened a shared layout");
  expect(await other.locator('#board [data-id="balance"]').getAttribute("style")).not.toMatch(/left:\s*16px/);
  expect(other.url()).not.toContain("#s=");        // the fragment is cleared once loaded
});

test("Shift-click selects two cards, and they move together", async ({ page }) => {
  await open(page);
  await page.locator('#board [data-id="insight"]').click();
  await page.locator('#board [data-id="activity"]').click({ modifiers: ["Shift"] });
  await expect(page.locator("#board .bl-sel--group")).toHaveCount(1);
  await drag(page, "insight", 420, 0);
  await expect(note(page)).toContainText("Moved 2 cards");
  for (const id of ["insight", "activity"]) expect(await page.locator(`#board [data-id="${id}"]`).getAttribute("style")).not.toMatch(/left:\s*16px/);
});

test("Ctrl+D duplicates the selected card beside the phone", async ({ page }) => {
  await open(page);
  await page.locator('#board [data-id="insight"]').click();
  await page.locator("#board").focus();
  await page.keyboard.press("Control+d");
  await expect(page.locator('#board [data-id="insight-2"]')).toBeVisible();
  await expect(note(page)).toContainText("Duplicated insight card");
});

test("a placement rule's cards can be chosen in its editor", async ({ page }) => {
  await open(page);
  const row = page.locator('[data-rule="header-on-top"] .pg-rule-open');
  await row.click();
  const ed = page.locator("#ed-header-on-top");
  const nav = ed.locator('[data-kinds="other"] .bl-chip--toggle', { hasText: "nav bar" });
  await expect(nav).toHaveAttribute("aria-pressed", "true");
  await nav.click();
  await expect(nav).toHaveAttribute("aria-pressed", "false");
  await ed.getByRole("button", { name: "Apply" }).click();
  await row.click();
  await expect(page.locator('#ed-header-on-top [data-kinds="other"] .bl-chip--toggle', { hasText: "nav bar" })).toHaveAttribute("aria-pressed", "false");
});
