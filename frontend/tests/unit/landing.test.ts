import test from "node:test";
import assert from "node:assert/strict";
import { landingDocumentSchema, landingPublicationSchema, visibleSections } from "../../src/features/content/schemas";
import { landingFixtureContent } from "../support/landing-content";
import { editorImage, landingEditorSchema, toLandingDocument, toLandingEditorValues } from "../../src/features/content/editor-form";

test("optional empty and hidden sections have no navigation", () => {
  const content = landingFixtureContent();
  assert.deepEqual(visibleSections(content).map(item => item.key), ["about", "faq"]);
  content.sections[0].visible = false;
  assert.deepEqual(visibleSections(content).map(item => item.key), ["faq"]);
});
test("content cannot change login destination or contain script markup", () => {
  const content = landingFixtureContent();
  assert.equal(landingDocumentSchema.safeParse({ ...content, header: { ...content.header, login_url: "https://external.example" } }).success, false);
  assert.equal(landingDocumentSchema.safeParse({ ...content, hero: { ...content.hero, title: "<script>alert(1)</script>" } }).success, false);
});
test("dangerous URLs, URL credentials and duplicate sections are invalid", () => {
  for (const url of ["bukan-url", "javascript:alert(1)", "data:text/html,test", "https://user:pass@example.test/"]) {
    const content = landingFixtureContent(); content.contact.socials.push({ label: "Test", url });
    assert.equal(landingDocumentSchema.safeParse(content).success, false);
  }
  const content = landingFixtureContent(); content.sections[1] = { ...content.sections[0] };
  assert.equal(landingDocumentSchema.safeParse(content).success, false);
});
test("no-publication receipt is distinct from corrupt or draft payload", () => {
  assert.deepEqual(landingPublicationSchema.parse({ publication: null }), { publication: null });
  assert.equal(landingPublicationSchema.safeParse({ draft: landingFixtureContent() }).success, false);
  assert.equal(landingPublicationSchema.safeParse({ publication: { content: landingFixtureContent() } }).success, false);
});

test("editor round-trips empty and selected images without changing the API contract", () => {
  const content = landingFixtureContent();
  const editor = toLandingEditorValues(content);
  assert.notEqual(editor.hero.image, null);
  assert.notEqual(editor.seo.image, null);
  assert.equal(landingEditorSchema.safeParse(editor).success, true);
  assert.deepEqual(toLandingDocument(editor), content);
  assert.equal(landingDocumentSchema.safeParse(editor).success, false);

  const selected = { media_id: "18e62276-14a2-4b26-bd09-724db36c926b", alt: "Gambar uji", caption: "Caption uji" };
  editor.hero.image = editorImage(selected);
  editor.seo.image = editorImage(selected);
  assert.deepEqual(toLandingDocument(editor).hero.image, selected);
  editor.hero.image = editorImage(null);
  const request = toLandingDocument(editor);
  assert.equal(request.hero.image, null);
  assert.deepEqual(request.seo.image, selected);
  assert.equal(landingDocumentSchema.safeParse(request).success, true);
  assert.equal(content.hero.image, null);
});

test("editor keeps image UUID and text validation when changing image selection", () => {
  for (const media_id of ["not-a-uuid", "../private", "javascript:alert(1)"]) {
    const editor = toLandingEditorValues(landingFixtureContent());
    editor.hero.image.media_id = media_id;
    assert.equal(landingEditorSchema.safeParse(editor).success, false);
  }
  const editor = toLandingEditorValues(landingFixtureContent());
  editor.seo.image.alt = "<script>unsafe</script>";
  assert.equal(landingEditorSchema.safeParse(editor).success, false);
  editor.seo.image = editorImage(null);
  editor.gallery.items.push(editorImage(null));
  assert.equal(landingEditorSchema.safeParse(editor).success, false);
});
