"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Alert } from "@/components/shared/feedback";
import { Button } from "@/components/ui/button";
import type { LandingMedia } from "../schemas";

export type MediaDeletionResult = { deleted: boolean; message: string };

export function DeleteLandingMediaDialog({ media, disabled, fallbackFocus, onDelete, resume = false, label }: {
  media: LandingMedia;
  disabled: boolean;
  fallbackFocus: RefObject<HTMLElement | null>;
  onDelete: (id: string) => Promise<MediaDeletionResult>;
  resume?: boolean;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState("");
  const running = useRef(false);
  const mounted = useRef(true);
  const cancel = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  async function remove() {
    if (running.current || disabled) return;
    running.current = true;
    setPending(true); setProblem("");
    try {
      const result = await onDelete(media.id);
      if (!mounted.current) return;
      if (result.deleted) setOpen(false);
      else setProblem(result.message);
    } finally {
      running.current = false;
      if (mounted.current) setPending(false);
    }
  }

  return <Dialog.Root open={open} onOpenChange={value => {
    if (running.current) return;
    setOpen(value); setProblem("");
  }}>
    <Dialog.Trigger asChild><Button ref={trigger} type="button" variant="destructive" disabled={disabled}
      aria-label={`${resume ? "Lanjutkan penghapusan" : "Hapus gambar"} ${media.id.slice(0, 8)}`}>
      {label ?? (resume ? "Lanjutkan penghapusan" : "Hapus gambar")}
    </Button></Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="dialog-overlay" />
      <Dialog.Content className="dialog-panel"
        onOpenAutoFocus={event => { event.preventDefault(); cancel.current?.focus(); }}
        onCloseAutoFocus={event => { if (!trigger.current?.isConnected) { event.preventDefault(); fallbackFocus.current?.focus(); } }}
        onEscapeKeyDown={event => { if (running.current) event.preventDefault(); }}
        onInteractOutside={event => { if (running.current) event.preventDefault(); }}>
        <Dialog.Title className="text-heading-3">{resume ? "Lanjutkan penghapusan gambar?" : "Hapus gambar?"}</Dialog.Title>
        <Dialog.Description>
          Gambar {media.id.slice(0, 8)} ({media.width} × {media.height}) akan dihapus dari pustaka dan penyimpanan. Tindakan ini tidak dapat dibatalkan. Server akan menolak jika gambar masih dirujuk draft atau revisi publikasi yang dipertahankan.
        </Dialog.Description>
        {problem && <Alert>{problem}</Alert>}
        <div className="src-landing-actions">
          <Dialog.Close asChild><Button ref={cancel} type="button" variant="outline" disabled={pending}>Batal</Button></Dialog.Close>
          <Button type="button" variant="destructive" loading={pending} disabled={pending || disabled} onClick={() => void remove()}>{pending ? "Menghapus gambar…" : "Ya, Hapus Gambar"}</Button>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
