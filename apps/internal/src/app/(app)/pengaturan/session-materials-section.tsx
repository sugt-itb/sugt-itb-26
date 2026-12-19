"use client";

import type {
  DeleteSessionMaterialResult,
  RenameSessionMaterialResult,
  SessionMaterialUsage,
} from "@sugt/db/queries";
import { Alert, AlertDescription } from "@sugt/ui/components/alert";
import { Button } from "@sugt/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@sugt/ui/components/card";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@sugt/ui/components/dialog";
import { Input } from "@sugt/ui/components/input";
import { Label } from "@sugt/ui/components/label";
import { useId, useState, useTransition } from "react";

import { deleteSessionMaterialAction, renameSessionMaterialAction } from "./actions";

/** How many Sessions use a Materi, as its row says it. */
export function usageLabel(sessionCount: number): string {
  return sessionCount === 0 ? "Belum dipakai" : `Dipakai ${sessionCount} Sesi daring`;
}

/** What a refused rename or delete says when another Administrator deleted the Materi first. */
const GONE = "Materi ini sudah dihapus. Muat ulang halaman.";

/** What a refused rename says, beside the field. */
export function renameRefusal(
  result: Exclude<RenameSessionMaterialResult, { outcome: "renamed" }>,
): string {
  switch (result.outcome) {
    case "blank":
      return "Nama Materi tidak boleh kosong.";
    case "duplicate":
      return `Sudah ada Materi bernama "${result.name}". Pilih nama lain.`;
    case "not-found":
      return GONE;
  }
}

/** What a refused delete says, in the confirm dialog. */
export function deleteRefusal(
  result: Exclude<DeleteSessionMaterialResult, { outcome: "deleted" }>,
): string {
  return result.outcome === "in-use"
    ? `Materi ini tidak bisa dihapus: ${usageLabel(result.sessionCount)}.`
    : GONE;
}

/**
 * **Materi Sesi Daring** on `/pengaturan` (#594): every Materi, how many Sessions use it, and
 * **Ubah** and **Hapus**. Daring Editors add Materi from the online Session forms, so this is where
 * an Administrator fixes a typo or removes one nobody used.
 *
 * A rename reaches every Session that uses the Materi, past ones included. **Hapus** is disabled with
 * the reason while any Session uses it; the restrict FK refuses it regardless. The page is
 * Administrator-only, and both Server Actions check again.
 */
export function SessionMaterialsCard({ materials }: { materials: SessionMaterialUsage[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Materi Sesi Daring</CardTitle>
        <CardDescription>
          Daftar Materi yang dipilih pada Sesi daring. Mengubah nama mengubahnya di setiap Sesi yang
          memakainya; Materi hanya bisa dihapus bila tidak dipakai.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {materials.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Belum ada Materi. Materi ditambahkan dari formulir Sesi daring.
          </p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {materials.map((material) => (
              <li
                key={material.id}
                className="flex flex-wrap items-center justify-between gap-3 py-2.5"
              >
                <div className="grid min-w-0 gap-0.5">
                  <span className="font-medium break-words">{material.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {usageLabel(material.sessionCount)}
                    {/* Why Hapus is disabled, said in the row rather than only in a tooltip. */}
                    {material.sessionCount > 0 && " · tidak bisa dihapus"}
                  </span>
                </div>
                <div className="flex gap-2">
                  <RenameDialog material={material} />
                  <DeleteDialog material={material} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function RenameDialog({ material }: { material: SessionMaterialUsage }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(material.name);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const inputId = useId();

  function submit() {
    startSaving(async () => {
      const result = await renameSessionMaterialAction(material.id, name);
      if (result.outcome === "renamed") {
        setOpen(false);
        return;
      }
      setRefusal(renameRefusal(result));
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        // Each opening starts from the current name, not a refused attempt.
        if (next) {
          setName(material.name);
          setRefusal(null);
        }
      }}
    >
      <DialogTrigger
        render={
          <Button
            variant="outline"
            size="sm"
          >
            Ubah
          </Button>
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ubah Materi</DialogTitle>
          <DialogDescription>
            Nama baru tampil di setiap Sesi daring yang memakai Materi ini.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {refusal !== null && (
            <Alert variant="destructive">
              <AlertDescription>{refusal}</AlertDescription>
            </Alert>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor={inputId}>Nama Materi</Label>
            <Input
              id={inputId}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setRefusal(null);
              }}
            />
          </div>
        </DialogBody>
        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => {
              setOpen(false);
            }}
          >
            Batal
          </Button>
          <Button
            disabled={name.trim() === "" || saving}
            onClick={submit}
          >
            {saving ? "Menyimpan…" : "Simpan"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DeleteDialog({ material }: { material: SessionMaterialUsage }) {
  const [open, setOpen] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const inUse = material.sessionCount > 0;

  function submit() {
    startSaving(async () => {
      const result = await deleteSessionMaterialAction(material.id);
      if (result.outcome === "deleted") {
        setOpen(false);
        return;
      }
      setRefusal(deleteRefusal(result));
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setRefusal(null);
      }}
    >
      <DialogTrigger
        // The trigger passes `disabled` on to the Button it renders.
        disabled={inUse}
        render={
          <Button
            variant="outline"
            size="sm"
          >
            Hapus
          </Button>
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Hapus Materi</DialogTitle>
          <DialogDescription>
            &ldquo;{material.name}&rdquo; akan dihapus permanen. Tindakan ini tidak bisa dibatalkan.
          </DialogDescription>
        </DialogHeader>
        {refusal !== null && (
          <DialogBody>
            <Alert variant="destructive">
              <AlertDescription>{refusal}</AlertDescription>
            </Alert>
          </DialogBody>
        )}
        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => {
              setOpen(false);
            }}
          >
            Batal
          </Button>
          <Button
            variant="destructive"
            disabled={saving || refusal !== null}
            onClick={submit}
          >
            {saving ? "Menghapus…" : "Hapus Materi"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
