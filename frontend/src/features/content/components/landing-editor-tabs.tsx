"use client";

import { useRef, type ReactNode } from "react";

export const editorTabs = [
  { id: "hero", label: "Header & Hero" },
  { id: "about", label: "Tentang Komunitas" },
  { id: "activities", label: "Kegiatan" },
  { id: "gallery", label: "Galeri" },
  { id: "faq", label: "FAQ" },
  { id: "contact", label: "Kontak & Footer" },
  { id: "seo", label: "SEO" },
  { id: "layout", label: "Susunan Halaman" },
  { id: "media", label: "Pustaka Media" },
  { id: "revisions", label: "Riwayat Publikasi" },
] as const;
export type EditorTab = typeof editorTabs[number]["id"];

export function tabForField(path: string): EditorTab {
  if (path.startsWith("header.nav_labels") || path.startsWith("sections")) return "layout";
  const root = path.split(".")[0];
  if (root === "footer") return "contact";
  return editorTabs.find(tab => tab.id === root)?.id ?? "hero";
}

export function editorErrorPaths(errors: unknown, prefix = ""): string[] {
  if (!errors || typeof errors !== "object") return [];
  if ("message" in errors && typeof errors.message === "string") return [prefix];
  return Object.entries(errors).filter(([key]) => key !== "ref" && key !== "types")
    .flatMap(([key, value]) => editorErrorPaths(value, prefix ? `${prefix}.${key}` : key));
}

export function LandingEditorTabs({ active, onSelect, errors, disabled }: {
  active: EditorTab; onSelect: (tab: EditorTab) => void; errors: ReadonlySet<EditorTab>; disabled: boolean;
}) {
  const buttons = useRef(new Map<EditorTab, HTMLButtonElement>());
  return <aside className="src-content-tabs">
    <div className="src-content-tab-picker stack-small">
      <label htmlFor="landing-editor-section">Section editor</label>
      <select id="landing-editor-section" className="input" value={active} disabled={disabled} onChange={event => {
        const tab = editorTabs.find(item => item.id === event.target.value);
        if (tab) onSelect(tab.id);
      }}>{editorTabs.map(tab => <option key={tab.id} value={tab.id}>{tab.label}{errors.has(tab.id) ? " · Perlu diperiksa" : ""}</option>)}</select>
    </div>
    <div className="src-content-tab-list" role="tablist" aria-label="Section editor" aria-orientation="vertical">
      {editorTabs.map((tab, index) => <button key={tab.id} ref={node => { if (node) buttons.current.set(tab.id, node); else buttons.current.delete(tab.id); }}
        type="button" role="tab" className="src-content-tab" id={`editor-tab-${tab.id}`} aria-controls={`editor-panel-${tab.id}`}
        aria-selected={active === tab.id} tabIndex={active === tab.id ? 0 : -1} disabled={disabled}
        onClick={() => onSelect(tab.id)} onKeyDown={event => {
          const next = event.key === "ArrowDown" ? (index + 1) % editorTabs.length : event.key === "ArrowUp" ? (index - 1 + editorTabs.length) % editorTabs.length
            : event.key === "Home" ? 0 : event.key === "End" ? editorTabs.length - 1 : null;
          if (next === null) return;
          event.preventDefault(); onSelect(editorTabs[next].id); buttons.current.get(editorTabs[next].id)?.focus();
        }}>
        {tab.label}{errors.has(tab.id) && <span className="src-content-tab-error">Perlu diperiksa</span>}
      </button>)}
    </div>
  </aside>;
}

export function LandingEditorPanel({ id, active, disabled, children }: {
  id: EditorTab; active: EditorTab; disabled: boolean; children: ReactNode;
}) {
  return <div role="tabpanel" id={`editor-panel-${id}`} aria-labelledby={`editor-tab-${id}`} tabIndex={0} hidden={active !== id} className="src-content-tab-panel">
    <fieldset disabled={disabled} className="src-content-panel-fields"><legend className="sr-only">{editorTabs.find(tab => tab.id === id)?.label}</legend>{children}</fieldset>
  </div>;
}
