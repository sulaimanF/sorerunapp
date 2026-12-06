import { expect, test, type Page } from "@playwright/test";
import { selectEditorSection } from "../support/landing-editor";

const API = "http://localhost:18100";
test.beforeEach(async ({ request }) => { await request.post(`${API}/__fixture/reset`); });
async function openEditor(page: Page) {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email", exact: true }).fill("landing@example.test");
  await page.getByLabel(/^Password/).fill("Synthetic-browser-password");
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await expect(page).toHaveURL(/\/beranda$/);
  await page.goto("/admin/landing-page");
  await expect(page.getByRole("tabpanel", { name: "Header & Hero", exact: true })).toBeVisible();
}

test("editor tabs preserve all changes, save across sections and support keyboard and 320px", async ({ page, request }) => {
  const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
  let writes = 0;
  page.on("request", req => { if (req.method() === "PUT" && req.url().endsWith("/draft")) writes++; });
  await openEditor(page);
  await expect(page.getByRole("tab")).toHaveCount(10);
  await expect(page.getByRole("tabpanel")).toHaveCount(1);
  const first = page.getByRole("tab", { name: "Header & Hero", exact: true });
  await first.focus(); await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("tab", { name: "Tentang Komunitas", exact: true })).toBeFocused();
  await expect(page.getByRole("tabpanel")).toHaveAttribute("id", "editor-panel-about");
  await page.keyboard.press("End");
  await expect(page.getByRole("tab", { name: "Riwayat Publikasi", exact: true })).toBeFocused();
  await page.keyboard.press("Home"); await expect(first).toBeFocused();
  await page.locator("#content-hero-title").fill("Headline lintas tab");
  await selectEditorSection(page, "faq");
  await page.getByRole("button", { name: "Tambah FAQ", exact: true }).click();
  await page.locator("#content-faq-items-1-question").fill("Pertanyaan tambahan?");
  await page.locator("#content-faq-items-1-answer").fill("Jawaban sintetis.");
  await selectEditorSection(page, "hero");
  await expect(page.locator("#content-hero-title")).toHaveValue("Headline lintas tab");
  expect(writes).toBe(0);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.screenshot({ path: ".next/editor-tabs-desktop.png" });
  await page.setViewportSize({ width: 320, height: 900 });
  await expect(page.getByRole("tablist")).toBeHidden();
  await expect(page.getByRole("combobox", { name: "Section editor", exact: true })).toBeVisible();
  for (const section of ["hero", "gallery", "contact", "faq", "media", "revisions"] as const) {
    await selectEditorSection(page, section);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(page.getByRole("tabpanel")).toHaveCount(1);
  }
  await selectEditorSection(page, "faq");
  await expect(page.locator("#content-faq-items-1-question")).toHaveValue("Pertanyaan tambahan?");
  await selectEditorSection(page, "media");
  await page.screenshot({ path: ".next/editor-tabs-320.png" });
  await page.getByRole("button", { name: "Simpan Draft", exact: true }).click();
  await expect(page.getByText("Draft versi 1 berhasil disimpan.", { exact: true })).toBeVisible();
  const saved = (await (await request.get(`${API}/__fixture/state`)).json()).data;
  expect(saved.content.hero.title).toBe("Headline lintas tab");
  expect(saved.content.faq.items[1]).toEqual({ question: "Pertanyaan tambahan?", answer: "Jawaban sintetis." });
  expect(saved.publication).toBeNull(); expect(writes).toBe(1); expect(errors).toEqual([]);
});

test("client validation opens hidden section, marks its tab and focuses its first invalid input", async ({ page }) => {
  await openEditor(page);
  await selectEditorSection(page, "seo");
  await page.locator("#content-seo-title").fill("<script>Tidak valid</script>");
  await selectEditorSection(page, "contact");
  await page.getByRole("button", { name: "Simpan Draft", exact: true }).click();
  await expect(page.getByRole("tabpanel")).toHaveAttribute("id", "editor-panel-seo");
  await expect(page.locator("#content-seo-title")).toBeFocused();
  await expect(page.getByRole("tab", { name: /SEO.*Perlu diperiksa/ })).toHaveAttribute("aria-selected", "true");
  await page.locator("#content-seo-title").fill("SEO diperbaiki");
  await page.getByRole("button", { name: "Simpan Draft", exact: true }).click();
  await expect(page.getByText("Draft versi 1 berhasil disimpan.", { exact: true })).toBeVisible();
});

test("server validation opens another tab after save and after closing publish result", async ({ page }) => {
  await openEditor(page);
  await page.route(`${API}/api/v1/admin/landing-page/draft`, route => route.fulfill({ status: 422, headers: { "Access-Control-Allow-Origin": "http://localhost:3110", "Access-Control-Allow-Credentials": "true" }, json: {
    error: { code: "VALIDATION_FAILED", message: "Periksa data.", fields: { "content.header.nav_labels.about": ["Perbaiki label menu."] } }, meta: { request_id: "b3618469-5e0b-4f70-a61b-78680e559b1c" },
  } }));
  await page.getByRole("button", { name: "Simpan Draft", exact: true }).click();
  await expect(page.getByRole("tabpanel")).toHaveAttribute("id", "editor-panel-layout");
  await expect(page.locator("#content-header-nav_labels-about")).toBeFocused();
  await expect(page.getByRole("tab", { name: /Susunan Halaman.*Perlu diperiksa/ })).toBeVisible();
  await page.reload();
  await page.route(`${API}/api/v1/admin/landing-page/publish`, route => route.fulfill({ status: 422, headers: { "Access-Control-Allow-Origin": "http://localhost:3110", "Access-Control-Allow-Credentials": "true" }, json: {
    error: { code: "VALIDATION_FAILED", message: "Lengkapi SEO.", fields: { "content.seo.title": ["Lengkapi judul SEO."] } }, meta: { request_id: "b3618469-5e0b-4f70-a61b-78680e559b1c" },
  } }));
  await page.getByRole("button", { name: "Publikasikan", exact: true }).click();
  await page.getByRole("button", { name: "Ya, Publikasikan", exact: true }).click();
  const result = page.getByRole("dialog", { name: "Publikasi gagal", exact: true });
  await expect(result).toBeVisible();
  await result.getByRole("button", { name: "Tutup", exact: true }).click();
  await expect(page.getByRole("tabpanel")).toHaveAttribute("id", "editor-panel-seo");
  await expect(page.locator("#content-seo-title")).toBeFocused();
});

test("collection validation opens and focuses its panel instead of a hidden input", async ({ page }) => {
  await openEditor(page);
  await page.route(`${API}/api/v1/admin/landing-page/draft`, route => route.fulfill({ status: 422, headers: { "Access-Control-Allow-Origin": "http://localhost:3110", "Access-Control-Allow-Credentials": "true" }, json: {
    error: { code: "VALIDATION_FAILED", message: "Periksa galeri.", fields: { "content.gallery.items": ["Periksa daftar foto."] } }, meta: { request_id: "b3618469-5e0b-4f70-a61b-78680e559b1c" },
  } }));
  await page.getByRole("button", { name: "Simpan Draft", exact: true }).click();
  await expect(page.getByRole("tabpanel")).toHaveAttribute("id", "editor-panel-gallery");
  await expect(page.getByRole("tabpanel")).toBeFocused();
  await expect(page.getByRole("tab", { name: /Galeri.*Perlu diperiksa/ })).toHaveAttribute("aria-selected", "true");
});

test("sticky action bar stays opaque above the form while scrolling desktop and mobile", async ({ page }) => {
  await openEditor(page);
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.locator("#content-hero-description").evaluate(node => node.scrollIntoView({ block: "start", behavior: "instant" }));
    const toolbar = page.locator(".src-content-toolbar");
    await expect(toolbar.getByRole("button", { name: "Simpan Draft", exact: true })).toBeVisible();
    const state = await toolbar.evaluate(node => {
      const style = getComputedStyle(node), bounds = node.getBoundingClientRect();
      const canvas = document.createElement("canvas"); canvas.width = 1; canvas.height = 1;
      const drawing = canvas.getContext("2d");
      if (!drawing) throw new Error("Cannot inspect toolbar opacity.");
      drawing.fillStyle = style.backgroundColor; drawing.fillRect(0, 0, 1, 1);
      const front = document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + 12);
      return { alpha: drawing.getImageData(0, 0, 1, 1).data[3], opacity: style.opacity, top: bounds.top, aboveForm: !!front && node.contains(front) };
    });
    expect(state).toEqual({ alpha: 255, opacity: "1", top: 0, aboveForm: true });
    await page.screenshot({ path: `.next/editor-toolbar-solid-${width}.png` });
  }
});
