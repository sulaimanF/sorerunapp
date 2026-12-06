"use client";

import { useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, LoadingPanel } from "@/components/shared/feedback";
import { Button } from "@/components/ui/button";
import { normalizeApiError } from "@/lib/errors";
import { getLandingRevisions, type LandingRevision } from "../services";
import type { MediaDeletionResult } from "./delete-landing-media-dialog";

export function LandingRevisionHistory({ actor, disabled, onDelete }: {
  actor: number; disabled: boolean; onDelete: (id: number) => Promise<MediaDeletionResult>;
}) {
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<LandingRevision | null>(null);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState("");
  const running = useRef(false);
  const cancel = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const query = useQuery({ queryKey: ["content", "revisions", actor, page], queryFn: ({ signal }) => getLandingRevisions(page, signal), meta: { requiresSession: true } });

  async function remove() {
    if (!selected || selected.active || disabled || running.current) return;
    running.current = true; setPending(true); setProblem("");
    try {
      const lastItem = query.data?.items.length === 1;
      const result = await onDelete(selected.id);
      if (result.deleted) {
        setSelected(null);
        if (lastItem && page > 1) setPage(value => value - 1);
        await client.invalidateQueries({ queryKey: ["content", "revisions", actor] });
      } else setProblem(result.message);
    } finally { running.current = false; setPending(false); }
  }

  return <section className="card stack-medium" aria-labelledby="landing-revisions-title">
    <h2 ref={heading} tabIndex={-1} id="landing-revisions-title" className="text-heading-2">Riwayat publikasi</h2>
    <p>Revisi lama tetap melindungi gambar yang pernah digunakan. Hapus revisi lama yang tidak diperlukan sebelum menghapus gambarnya dari pustaka. Publikasi aktif dan draft tidak berubah.</p>
    <Button type="button" variant="outline" disabled={disabled || query.isFetching || pending} loading={query.isFetching} onClick={() => void query.refetch()}>Perbarui riwayat</Button>
    {query.isPending && <LoadingPanel compact>Memuat riwayat publikasi…</LoadingPanel>}
    {query.error && <Alert>{normalizeApiError(query.error).message}</Alert>}
    {query.data?.items.length === 0 && <p>Belum ada riwayat publikasi.</p>}
    {query.data?.items.map(revision => <div className="src-content-media-row" key={revision.id}>
      <span>Versi {revision.version} · {new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(revision.published_at))} WIB · {revision.active ? "Publikasi aktif" : "Revisi lama"}</span>
      <Button type="button" variant="destructive" disabled={disabled || pending || revision.active} aria-label={`Hapus revisi versi ${revision.version}`} onClick={() => { setProblem(""); setSelected(revision); }}>Hapus revisi</Button>
    </div>)}
    <div className="src-landing-actions">
      <Button type="button" variant="outline" disabled={disabled || pending || query.isFetching || page === 1} onClick={() => setPage(value => value - 1)}>Revisi sebelumnya</Button>
      <Button type="button" variant="outline" disabled={disabled || pending || query.isFetching || !query.data || page >= query.data.last_page} onClick={() => setPage(value => value + 1)}>Revisi berikutnya</Button>
    </div>
    <Dialog.Root open={selected !== null} onOpenChange={open => { if (!open && !running.current) { setSelected(null); setProblem(""); } }}>
      <Dialog.Portal><Dialog.Overlay className="dialog-overlay" /><Dialog.Content className="dialog-panel"
        onOpenAutoFocus={event => { event.preventDefault(); cancel.current?.focus(); }}
        onCloseAutoFocus={event => { event.preventDefault(); heading.current?.focus(); }}
        onEscapeKeyDown={event => { if (running.current) event.preventDefault(); }}
        onInteractOutside={event => { if (running.current) event.preventDefault(); }}>
        <Dialog.Title className="text-heading-3">Hapus revisi publikasi?</Dialog.Title>
        <Dialog.Description>Revisi versi {selected?.version} akan dihapus permanen. Tindakan ini tidak dapat dibatalkan. Gambar tidak otomatis dihapus; gambar yang masih dipakai draft atau revisi lain tetap dilindungi.</Dialog.Description>
        {problem && <Alert>{problem}</Alert>}
        <div className="src-landing-actions"><Dialog.Close asChild><Button ref={cancel} type="button" variant="outline" disabled={pending}>Batal</Button></Dialog.Close>
          <Button type="button" variant="destructive" loading={pending} disabled={disabled || pending} onClick={() => void remove()}>{pending ? "Menghapus revisi…" : "Ya, Hapus Revisi"}</Button>
        </div>
      </Dialog.Content></Dialog.Portal>
    </Dialog.Root>
  </section>;
}
