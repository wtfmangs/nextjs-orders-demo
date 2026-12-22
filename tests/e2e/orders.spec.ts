import { expect, test, type Page } from "@playwright/test";

const email = process.env.DEMO_EMAIL ?? "demo@orders.dev";
const password = process.env.DEMO_PASSWORD ?? "";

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
  await expect(page.getByRole("alert")).toHaveText("Email or password is wrong.");
});

test("signs in, creates an order, moves it to paid, signs out", async ({ page }) => {
  await signIn(page);
  await expect(page.getByText("Revenue").first()).toBeVisible();
  await expect(page.getByText("Live")).toBeVisible(); // The live-updates stream is connected.

  await page.getByRole("link", { name: "Orders" }).click();
  await page.getByRole("button", { name: "New order" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Customer").selectOption({ index: 1 });
  await dialog.getByLabel("Product 1").selectOption({ index: 1 });
  await dialog.getByLabel("Quantity 1").fill("2");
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

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("reports page switches range and exports CSV", async ({ page }) => {
  await signIn(page);
  await page.getByRole("link", { name: "Reports" }).click();
  await page.getByRole("link", { name: "7 days" }).click();
  await expect(page).toHaveURL(/range=7/);
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Export CSV" }).click();
  expect((await download).suggestedFilename()).toBe("revenue-last-7-days.csv");
});
