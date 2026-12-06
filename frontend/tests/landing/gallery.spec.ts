import { expect, test } from "@playwright/test";

const API = "http://localhost:18100";
const ids = ["18e62276-14a2-4b26-bd09-724db36c926b", "229ea3e9-8902-4bae-98ff-032a7445bd9e", "91f828fb-6f46-4f70-a61b-78680e559b1c", "b3618469-5e0b-4f70-a61b-78680e559b1c"];

test("gallery crops mixed photo sizes into equal cards with contained zoom, readable captions and private preview", async ({ page, request }) => {
  await request.post(`${API}/__fixture/reset`);
  await page.goto("/login");
  const sizes = [[960, 320], [320, 960], [500, 500], [800, 450]];
  const images = await page.evaluate(sizes => sizes.map(([width, height], index) => {
    const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Cannot create synthetic gallery image.");
    context.fillStyle = ["orange", "gold", "brown", "beige"][index]; context.fillRect(0, 0, width, height);
    context.fillStyle = "white"; context.fillRect(width / 4, height / 4, width / 2, height / 2);
    return canvas.toDataURL("image/webp").split(",")[1];
  }), sizes);
  for (const [index, id] of ids.entries()) {
    const body = Buffer.from(images[index], "base64");
    await page.route(`${API}/gallery-${id}.webp`, route => route.fulfill({ contentType: "image/webp", body }));
    await page.route(`${API}/api/v1/admin/landing-page/media/${id}`, route => route.request().method() === "OPTIONS" ? route.fallback() : route.fulfill({ headers: { "Access-Control-Allow-Origin": "http://localhost:3110", "Access-Control-Allow-Credentials": "true" }, contentType: "image/webp", body }));
  }
  const state = (await (await request.get(`${API}/__fixture/state`)).json()).data;
  state.content.gallery = { title: "Galeri sintetis", items: ids.map((id, index) => ({ media_id: id, alt: `Foto sintetis ${index + 1}`, caption: index === 1 ? "Caption lebih panjang untuk menguji ukuran kartu yang konsisten tanpa memotong informasi." : index === 2 ? "" : `Caption foto ${index + 1}` })) };
  const media = ids.map((id, index) => ({ id, mime: "image/webp", width: sizes[index][0], height: sizes[index][1], url: `${API}/gallery-${id}.webp` }));
  await request.post(`${API}/__fixture/state`, { data: { content: state.content, media, publication: { version: 1, content: state.content, media, published_at: "2026-12-06T10:00:00Z" } } });
  await page.goto("/");
  const gallery = page.getByRole("region", { name: "Galeri sintetis", exact: true });
  const cards = gallery.locator("figure"), frames = gallery.locator(".src-landing-gallery-frame");
  for (const width of [1280, 768, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.mouse.move(0, 0);
    await gallery.scrollIntoViewIfNeeded();
    await expect(cards).toHaveCount(4);
    const bounds = await frames.evaluateAll(nodes => nodes.map(node => ({ width: node.getBoundingClientRect().width, height: node.getBoundingClientRect().height })));
    for (const box of bounds) { expect(box.width / box.height).toBeCloseTo(4 / 3, 1); expect(box.height).toBeCloseTo(bounds[0].height, 0); }
    const photoBounds = await frames.locator("img").evaluateAll(nodes => nodes.map(node => ({ width: node.getBoundingClientRect().width, height: node.getBoundingClientRect().height })));
    for (const [index, box] of photoBounds.entries()) { expect(box.width).toBeCloseTo(bounds[index].width, 0); expect(box.height).toBeCloseTo(bounds[index].height, 0); }
    const heights = await cards.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().height));
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1);
    await expect(gallery.getByAltText("Foto sintetis 1")).toHaveCSS("object-fit", "cover");
    await expect(gallery.getByText(/Caption lebih panjang/)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (width !== 768) await page.screenshot({ path: `.next/gallery-cards-${width}.png` });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await cards.first().scrollIntoViewIfNeeded();
  const frame = frames.first(); const before = await frame.boundingBox();
  await cards.first().hover();
  await expect(gallery.getByAltText("Foto sintetis 1")).not.toHaveCSS("transform", "none");
  expect(await frame.boundingBox()).toEqual(before);
  await expect(frame).toHaveCSS("overflow", "hidden");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(gallery.getByAltText("Foto sintetis 1")).toHaveCSS("transform", "none");

  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email", exact: true }).fill("landing@example.test");
  await page.getByLabel(/^Password/).fill("Synthetic-browser-password");
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await expect(page).toHaveURL(/\/beranda$/);
  await page.goto("/admin/landing-page/preview");
  await gallery.scrollIntoViewIfNeeded();
  await expect(gallery.getByAltText("Foto sintetis 2")).toHaveAttribute("src", /^blob:/);
  await expect(gallery.getByAltText("Foto sintetis 2")).toHaveCSS("object-fit", "cover");
  await expect(frames.first()).toHaveCSS("aspect-ratio", "4 / 3");
});
