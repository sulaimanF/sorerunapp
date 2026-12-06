import { expect, type Page } from "@playwright/test";
import type { EditorTab } from "../../src/features/content/components/landing-editor-tabs";

export async function selectEditorSection(page: Page, section: EditorTab) {
  await expect(page.locator("#landing-editor-section")).toBeAttached();
  const tabs = page.getByRole("tablist", { name: "Section editor", exact: true });
  if (await tabs.isVisible()) await page.locator(`#editor-tab-${section}`).click();
  else await page.getByRole("combobox", { name: "Section editor", exact: true }).selectOption(section);
  await expect(page.locator(`#editor-panel-${section}`)).toBeVisible();
}
