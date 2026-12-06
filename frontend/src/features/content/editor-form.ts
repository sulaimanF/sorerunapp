import { z } from "zod";
import { landingDocumentSchema, type LandingDocument, type LandingImage } from "./schemas";

const editorImageSchema = landingDocumentSchema.shape.hero.shape.image.unwrap().extend({
  media_id: z.union([z.literal(""), z.string().uuid()]),
});

// Keep nested objects stable for React Hook Form's dirty-field comparison.
// Only the editor accepts an empty media ID; the API continues to use null.
export const landingEditorSchema = landingDocumentSchema.extend({
  hero: landingDocumentSchema.shape.hero.extend({ image: editorImageSchema }),
  seo: landingDocumentSchema.shape.seo.extend({ image: editorImageSchema }),
});
export type LandingEditorValues = z.infer<typeof landingEditorSchema>;

export function editorImage(image: LandingImage | null): LandingImage {
  return image ? { ...image } : { media_id: "", alt: "", caption: "" };
}

export function toLandingEditorValues(content: LandingDocument): LandingEditorValues {
  return {
    ...content,
    hero: { ...content.hero, image: editorImage(content.hero.image) },
    seo: { ...content.seo, image: editorImage(content.seo.image) },
  };
}

export function toLandingDocument(values: LandingEditorValues): LandingDocument {
  return {
    ...values,
    hero: { ...values.hero, image: values.hero.image.media_id ? { ...values.hero.image } : null },
    seo: { ...values.seo, image: values.seo.image.media_id ? { ...values.seo.image } : null },
  };
}
