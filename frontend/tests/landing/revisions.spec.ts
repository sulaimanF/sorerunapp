import { expect, test, type Page } from "@playwright/test";
import { selectEditorSection } from "../support/landing-editor";

const API = "http://localhost:18100";
const headers = { "Access-Control-Allow-Origin": "http://localhost:3110", "Access-Control-Allow-Credentials": "true" };
const meta = { request_id: "b3618469-5e0b-4f70-a61b-78680e559b1c" };

async function prepare(page: Page) {
  const state = {
    items: [{ id: 22, version: 2, published_at: "2026-12-06T10:00:00Z", active: true }, { id: 11, version: 1, published_at: "2026-12-05T10:00:00Z", active: false }],
    mode: "success" as "success" | "protected" | "network", deletes: 0, gate: null as Promise<void> | null,
  };
  await page.route(`${API}/api/v1/admin/landing-page/revisions**`, async route => {
    if (route.request().method() === "OPTIONS") return route.fallback();
    if (route.request().method() === "GET") return route.fulfill({ headers, json: { data: { items: state.items, page: 1, last_page: 1 }, meta } });
    expect(route.request().headers()["x-xsrf-token"]).toBe("fixture-csrf");
    state.deletes++;
    if (state.gate) await state.gate;
    if (state.mode === "protected") return route.fulfill({ status: 409, headers, json: { error: { code: "ACTIVE_PUBLICATION_PROTECTED", message: "Publikasi aktif tidak dapat dihapus.", fields: {} }, meta } });
    if (state.mode === "network") return route.abort();
    state.items = state.items.filter(item => item.id !== 11);
    return route.fulfill({ status: 204, headers });
  });
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email", exact: true }).fill("landing@example.test");
  await page.getByLabel(/^Password/).fill("Synthetic-browser-password");
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await expect(page).toHaveURL(/\/beranda$/);
  await page.goto("/admin/landing-page");
  await selectEditorSection(page, "revisions");
  await expect(page.getByRole("button", { name: "Hapus revisi versi 1", exact: true })).toBeVisible();
  return state;
}

test.beforeEach(async ({ request }) => { await request.post(`${API}/__fixture/reset`); });

test("old revision deletion requires confirmation, keeps edits and protects active publication at 320px", async ({ page }) => {
  const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
  const state = await prepare(page);
  await expect(page.getByRole("button", { name: "Hapus revisi versi 2", exact: true })).toBeDisabled();
  await selectEditorSection(page, "hero");
  await page.locator("#content-hero-title").fill("Perubahan belum disimpan");
  await selectEditorSection(page, "revisions");
  const trigger = page.getByRole("button", { name: "Hapus revisi versi 1", exact: true });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Hapus revisi publikasi?" });
  await expect(dialog.getByRole("button", { name: "Batal", exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  expect(state.deletes).toBe(0);
  await expect(page.getByRole("heading", { name: "Riwayat publikasi", exact: true })).toBeFocused();
  await page.setViewportSize({ width: 320, height: 900 });
  await trigger.click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: ".next/revision-dialog-320.png" });
  let release = () => {}; state.gate = new Promise<void>(resolve => { release = resolve; });
  try {
    await dialog.getByRole("button", { name: "Ya, Hapus Revisi", exact: true }).evaluate(button => {
      if (!(button instanceof HTMLButtonElement)) throw new Error("Expected a button");
      button.click(); button.click();
    });
    await expect(dialog.getByRole("button", { name: "Menghapus revisi…", exact: true })).toBeDisabled();
    await page.keyboard.press("Escape"); await expect(dialog).toBeVisible();
    release(); await expect(dialog).toHaveCount(0);
    await expect(trigger).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Hapus revisi versi 2", exact: true })).toBeDisabled();
    await expect(page.locator("#content-hero-title")).toHaveValue("Perubahan belum disimpan");
    expect(state.deletes).toBe(1); expect(errors).toEqual([]);
  } finally { release(); }
});

for (const mode of ["protected", "network"] as const) test(`revision deletion handles ${mode} without false success or retry`, async ({ page }) => {
  const state = await prepare(page); state.mode = mode;
  await page.getByRole("button", { name: "Hapus revisi versi 1", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Hapus revisi publikasi?" });
  await dialog.getByRole("button", { name: "Ya, Hapus Revisi", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText(mode === "protected" ? "Publikasi aktif tidak dapat dihapus" : "Hasil penghapusan belum terkonfirmasi");
  await dialog.getByRole("button", { name: "Batal", exact: true }).click();
  await expect(page.getByRole("button", { name: "Hapus revisi versi 1", exact: true })).toBeVisible();
  expect(state.deletes).toBe(1); expect(state.items).toHaveLength(2);
});
