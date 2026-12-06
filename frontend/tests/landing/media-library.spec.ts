import { test, expect, type Page, type APIRequestContext } from "@playwright/test";
import { selectEditorSection } from "../support/landing-editor";
import type { LandingMedia } from "../../src/features/content/schemas";

const API = "http://localhost:18100";
const ids = ["18e62276-14a2-4b26-bd09-724db36c926b", "229ea3e9-8902-4bae-98ff-032a7445bd9e", "c701187c-6f46-4f70-a61b-78680e559b1c"];
const meta = { request_id: "b3618469-5e0b-4f70-a61b-78680e559b1c" };
type Media = LandingMedia & { state: "ready" | "deleting" };

test.beforeEach(async ({ request }) => { await request.post(`${API}/__fixture/reset`); });

async function prepare(page: Page, request: APIRequestContext, count = 1, selected = false) {
  const state = {
    items: ids.slice(0, count).map(id => ({ id, mime: "image/webp" as const, width: 640, height: 360, url: `${API}/api/v1/admin/landing-page/media/${id}`, state: "ready" as Media["state"] })),
    mode: "success" as "success" | "in-use" | "network" | "pending",
    deletes: 0,
    gate: null as Promise<void> | null,
  };
  const seed = (await (await request.get(`${API}/__fixture/state`)).json()).data;
  if (selected) seed.content.hero.image = { media_id: ids[0], alt: "Gambar masih dipakai", caption: "" };
  await request.post(`${API}/__fixture/state`, { data: { content: seed.content, media: selected ? state.items.map(({ id, mime, width, height, url }) => ({ id, mime, width, height, url })) : [] } });
  const headers = { "Access-Control-Allow-Origin": "http://localhost:3110", "Access-Control-Allow-Credentials": "true" };
  await page.route(`${API}/api/v1/admin/landing-page/media**`, async route => {
    const req = route.request(), url = new URL(req.url());
    if (req.method() === "OPTIONS") return route.fallback();
    if (url.pathname.endsWith("/media")) {
      const page = Number(url.searchParams.get("page") || 1);
      return route.fulfill({ headers, json: { data: { items: state.items.slice((page - 1) * 2, page * 2), page, last_page: Math.max(1, Math.ceil(state.items.length / 2)) }, meta } });
    }
    if (req.method() !== "DELETE") return route.fulfill({ headers, contentType: "image/png", body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL1kAAAAASUVORK5CYII=", "base64") });
    expect(req.headers()["x-xsrf-token"]).toBe("fixture-csrf");
    state.deletes++;
    if (state.gate) await state.gate;
    const id = url.pathname.split("/").at(-1);
    if (state.mode === "in-use") return route.fulfill({ status: 409, headers, json: { error: { code: "MEDIA_IN_USE", message: "Gambar masih digunakan draft atau revisi yang dipertahankan.", fields: {} }, meta } });
    if (state.mode === "pending") {
      state.items = state.items.map(item => item.id === id ? { ...item, state: "deleting" } : item);
      return route.fulfill({ status: 503, headers, json: { error: { code: "MEDIA_DELETE_PENDING", message: "Penghapusan gambar belum selesai. Coba kembali.", fields: {} }, meta } });
    }
    state.items = state.items.filter(item => item.id !== id);
    if (state.mode === "network") return route.abort();
    return route.fulfill({ status: 204, headers });
  });
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email", exact: true }).fill("landing@example.test");
  await page.getByLabel(/^Password/).fill("Synthetic-browser-password");
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await expect(page).toHaveURL(/\/beranda$/);
  await page.goto("/admin/landing-page");
  await selectEditorSection(page, "media");
  await expect(page.getByRole("region", { name: "Pustaka media", exact: true }).getByRole("button", { name: `Hapus gambar ${ids[0].slice(0, 8)}`, exact: true })).toBeVisible();
  return state;
}

test("media library deletes unused storage only after confirmation and keeps both lists consistent", async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  const state = await prepare(page, request);
  const library = page.getByRole("region", { name: "Pustaka media", exact: true });
  await library.getByRole("button", { name: `Pilih gambar ${ids[0].slice(0, 8)}`, exact: true }).click();
  await selectEditorSection(page, "hero");
  await page.locator("#content-hero-title").fill("Perubahan belum disimpan");
  await selectEditorSection(page, "media");
  const trigger = library.getByRole("button", { name: `Hapus gambar ${ids[0].slice(0, 8)}`, exact: true });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Hapus gambar?", exact: true });
  await expect(dialog.getByRole("button", { name: "Batal", exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  expect(state.deletes).toBe(0);
  await page.setViewportSize({ width: 320, height: 900 });
  await library.scrollIntoViewIfNeeded();
  await page.screenshot({ path: ".next/media-library-320.png" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  let release = () => {};
  state.gate = new Promise<void>(resolve => { release = resolve; });
  try {
    await trigger.click();
    await page.screenshot({ path: ".next/media-delete-dialog-320.png" });
    await dialog.getByRole("button", { name: "Ya, Hapus Gambar", exact: true }).evaluate(button => {
      if (!(button instanceof HTMLButtonElement)) throw new Error("Delete confirmation must be a button.");
      button.click(); button.click();
    });
    await expect(dialog.getByRole("button", { name: "Menghapus gambar…", exact: true })).toBeDisabled();
    await expect(dialog.locator(".spinner")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    release();
    await expect(dialog).toHaveCount(0);
    await expect(library.getByText("Belum ada gambar.", { exact: true })).toBeVisible();
    await expect(page.getByText("Gambar yang tidak digunakan telah dihapus dari pustaka dan penyimpanan.", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Pustaka media", exact: true })).toBeFocused();
    await expect(page.getByRole("button", { name: `Hapus gambar ${ids[0].slice(0, 8)}`, exact: true })).toHaveCount(0);
    expect(state.deletes).toBe(1);
    await expect(page.locator("#content-hero-title")).toHaveValue("Perubahan belum disimpan");
    expect(errors).toEqual([]);
  } finally { release(); }
});

test("media library keeps selected and server-referenced images protected", async ({ page, request }) => {
  const state = await prepare(page, request, 1, true);
  const library = page.getByRole("region", { name: "Pustaka media", exact: true });
  const trigger = library.getByRole("button", { name: `Hapus gambar ${ids[0].slice(0, 8)}`, exact: true });
  await expect(trigger).toBeDisabled();
  await selectEditorSection(page, "hero");
  await page.getByRole("group", { name: "Gambar hero", exact: true }).getByRole("combobox").selectOption("");
  await selectEditorSection(page, "media");
  state.mode = "in-use";
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Hapus gambar?", exact: true });
  await dialog.getByRole("button", { name: "Ya, Hapus Gambar", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("Gambar masih dirujuk draft tersimpan atau revisi publikasi.");
  await dialog.getByRole("button", { name: "Batal", exact: true }).click();
  await expect(trigger).toBeVisible();
  expect(state.items).toHaveLength(1);
  expect(state.deletes).toBe(1);
});

test("media library reports unknown deletion without success or automatic retry", async ({ page, request }) => {
  const state = await prepare(page, request);
  state.mode = "network";
  const library = page.getByRole("region", { name: "Pustaka media", exact: true });
  await library.getByRole("button", { name: `Hapus gambar ${ids[0].slice(0, 8)}`, exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Hapus gambar?", exact: true });
  await dialog.getByRole("button", { name: "Ya, Hapus Gambar", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("Hasil penghapusan belum terkonfirmasi.");
  await dialog.getByRole("button", { name: "Batal", exact: true }).click();
  await library.getByRole("button", { name: "Perbarui pustaka", exact: true }).click();
  await expect(library.getByText("Belum ada gambar.", { exact: true })).toBeVisible();
  await expect(page.getByText("Gambar yang tidak digunakan telah dihapus dari pustaka dan penyimpanan.", { exact: true })).toHaveCount(0);
  expect(state.deletes).toBe(1);
});

test("media library resumes an explicitly pending storage deletion", async ({ page, request }) => {
  const state = await prepare(page, request);
  state.mode = "pending";
  const library = page.getByRole("region", { name: "Pustaka media", exact: true });
  await library.getByRole("button", { name: `Hapus gambar ${ids[0].slice(0, 8)}`, exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Hapus gambar?", exact: true });
  await dialog.getByRole("button", { name: "Ya, Hapus Gambar", exact: true }).click();
  const pending = page.getByRole("dialog", { name: "Lanjutkan penghapusan gambar?", exact: true });
  await expect(pending.getByRole("alert")).toContainText("Penghapusan gambar belum selesai.");
  await pending.getByRole("button", { name: "Batal", exact: true }).click();
  state.mode = "success";
  await library.getByRole("button", { name: `Lanjutkan penghapusan ${ids[0].slice(0, 8)}`, exact: true }).click();
  await page.getByRole("dialog", { name: "Lanjutkan penghapusan gambar?", exact: true }).getByRole("button", { name: "Ya, Hapus Gambar", exact: true }).click();
  await expect(library.getByText("Belum ada gambar.", { exact: true })).toBeVisible();
  expect(state.deletes).toBe(2);
});

test("media library moves back when the last image on a later page is deleted", async ({ page, request }) => {
  const state = await prepare(page, request, 3);
  const library = page.getByRole("region", { name: "Pustaka media", exact: true });
  await library.getByRole("button", { name: "Media berikutnya", exact: true }).click();
  await library.getByRole("button", { name: `Hapus gambar ${ids[2].slice(0, 8)}`, exact: true }).click();
  await page.getByRole("dialog", { name: "Hapus gambar?", exact: true }).getByRole("button", { name: "Ya, Hapus Gambar", exact: true }).click();
  await expect(library.getByRole("button", { name: `Hapus gambar ${ids[0].slice(0, 8)}`, exact: true })).toBeVisible();
  await expect(library.getByRole("button", { name: "Media sebelumnya", exact: true })).toBeDisabled();
  expect(state.items).toHaveLength(2);
});
