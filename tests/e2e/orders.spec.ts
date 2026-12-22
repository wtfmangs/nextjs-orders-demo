import { expect, test, type Page } from "@playwright/test";

const email = process.env.DEMO_EMAIL ?? "demo@orders.dev";
const password = process.env.DEMO_PASSWORD ?? "";

/** Saves a picture of the page for review (uploaded by CI). Waits for the chart animation to end first. */
async function shot(page: Page, name: string) {
  await page.waitForTimeout(1_500);
  await page.screenshot({ path: `screenshots/${name}.png`, fullPage: true });
}

async function signIn(page: Page) {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/); // Not signed in yet, so the proxy sends us to /login.
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

test("shows an error for a wrong password", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("not-the-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  // getByText, not getByRole("alert"): Next.js also has an (empty) alert region for route announcements.
  await expect(page.getByText("Email or password is wrong.")).toBeVisible();
});

test("signs in, creates an order, moves it to paid, signs out", async ({ page }) => {
  await signIn(page);
  await expect(page.getByText("Revenue").first()).toBeVisible();
  await expect(page.getByText("Recent orders")).toBeVisible();
  await expect(page.getByText("Live", { exact: true })).toBeVisible(); // The live-updates stream is connected.
  await shot(page, "dashboard");

  await page.getByRole("link", { name: "Orders" }).click();
  await page.getByRole("button", { name: "New order" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Customer").selectOption({ index: 1 });
  await dialog.getByLabel("Product 1", { exact: true }).selectOption({ index: 1 });
  await dialog.getByLabel("Quantity 1", { exact: true }).fill("2");
  await dialog.getByRole("button", { name: "Create order" }).click();

  const created = page.getByText(/^Order #\d+ created\.$/);
  await expect(created).toBeVisible();
  const number = (await created.textContent())!.match(/#(\d+)/)![1];

  await page.getByLabel("Search orders").fill(`#${number}`);
  await page.getByRole("button", { name: "Apply" }).click();
  const row = page.getByRole("row").filter({ hasText: `#${number}` });
  await expect(row.getByText("pending")).toBeVisible();
  await row.getByLabel(`Change status of order ${number}`).selectOption("paid");
  await expect(row.getByText("paid", { exact: true })).toBeVisible();
  await page.getByLabel("Search orders").fill("");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText(/orders · page 1 of/)).toBeVisible();
  await shot(page, "orders");

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("reports page switches range and exports CSV", async ({ page }) => {
  await signIn(page);
  await page.getByRole("link", { name: "Reports" }).click();
  await page.getByRole("link", { name: "7 days" }).click();
  await expect(page).toHaveURL(/range=7/);
  await expect(page.getByText("Top products")).toBeVisible();
  await shot(page, "reports");
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Export CSV" }).click();
  expect((await download).suggestedFilename()).toBe("revenue-last-7-days.csv");
});
