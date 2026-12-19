"use client";

import { createSessionMaterialAction } from "-/app/(app)/sesi-daring/baru/actions";
import type { SessionMaterialOption } from "@sugt/db/queries";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@sugt/ui/components/combobox";
import { useMemo, useState, useTransition } from "react";

import { ADD_MATERIAL_VALUE, materialOptions, withMaterial } from "./material-combobox-options";
import { optionMatchesQuery, type SingleSelectOption } from "./single-select-combobox-filter";

/**
 * **The Materi picker** (#593): an online Session's optional **Session Material**, on the record form
 * and the Ubah Sesi dialog. The same searchable single-select as `SchoolCombobox`, with one addition:
 * when the typed text names no existing Materi, the last item is **Tambah materi "…"**, which creates
 * it through `createSessionMaterial` and selects it at once. An `exists` answer (the name in another
 * case, or a colleague adding it first) selects that Materi instead.
 *
 * A Materi added here exists from that moment, even if the form is then cancelled. Removing unused
 * ones is an Administrator's job on `/pengaturan` (#594). With nothing picked the field reads **Tanpa materi**, and the
 * clear button returns it there.
 *
 * Only a Daring Editor reaches the forms it sits in; the write queries check the Grant again.
 */
function MaterialCombobox({
  materials: loaded,
  value,
  onValueChange,
  id,
}: {
  materials: SessionMaterialOption[];
  value: string | null;
  onValueChange: (materialId: string | null) => void;
  id?: string;
}) {
  // The loaded list, plus any Materi added from here since the page rendered.
  const [materials, setMaterials] = useState(loaded);
  const [query, setQuery] = useState("");
  const [failed, setFailed] = useState(false);
  const [adding, startAdding] = useTransition();

  const options = useMemo(() => materialOptions(materials, query), [materials, query]);
  const byValue = useMemo(
    () => new Map(materials.map((material) => [material.id, material])),
    [materials],
  );
  const picked = value === null ? null : (byValue.get(value) ?? null);
  const selected = picked === null ? null : { value: picked.id, label: picked.name };

  function add(name: string) {
    setFailed(false);
    startAdding(async () => {
      try {
        const result = await createSessionMaterialAction(name);
        if (result.kind === "blank") return;
        setMaterials((current) => withMaterial(current, { id: result.id, name: result.name }));
        onValueChange(result.id);
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <div className="grid gap-1">
      <Combobox
        items={options}
        value={selected}
        onValueChange={(next: SingleSelectOption | null) => {
          if (next?.value === ADD_MATERIAL_VALUE) {
            add(query);
            return;
          }
          setFailed(false);
          onValueChange(next ? next.value : null);
        }}
        onInputValueChange={(next: string) => {
          setQuery(next);
        }}
        isItemEqualToValue={(a: SingleSelectOption, b: SingleSelectOption) => a.value === b.value}
        itemToStringLabel={(option: SingleSelectOption) => option.label}
        // The add item is offered for exactly what was typed, so the text filter never hides it.
        filter={(option: SingleSelectOption, typed: string) =>
          option.value === ADD_MATERIAL_VALUE || optionMatchesQuery(option, typed)
        }
        disabled={adding}
      >
        <ComboboxInput
          id={id}
          aria-label="Materi"
          placeholder="Tanpa materi"
          disabled={adding}
          showClear
        />
        <ComboboxContent>
          <ComboboxEmpty>Belum ada Materi. Ketik untuk menambah.</ComboboxEmpty>
          <ComboboxList>
            {(option: SingleSelectOption) => (
              <ComboboxItem
                key={option.value}
                value={option}
              >
                {option.label}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      {failed && (
        <p className="text-xs text-destructive">Materi belum tersimpan. Coba tambahkan lagi.</p>
      )}
    </div>
  );
}

export { MaterialCombobox };
