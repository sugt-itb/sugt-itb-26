import type { SessionMaterialOption } from "@sugt/db/queries";

import type { SingleSelectOption } from "./single-select-combobox-filter";

/**
 * **The Materi picker's pure seam** (#593): which options it offers for what has been typed, kept
 * DOM-free so it can be unit-tested, as `single-select-combobox-filter.ts` is for the School picker.
 */

/** The value of the **Tambah materi "…"** item. A UUID never takes this form, so it cannot collide. */
export const ADD_MATERIAL_VALUE = "tambah-materi";

/** How two Materi names are compared: ignoring case and surrounding spaces, as the database does. */
function sameName(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/**
 * Every Materi as an option, in name order regardless of case. When the typed text names no
 * existing Materi, a last **Tambah materi "…"** item follows. Nothing is offered for an empty query.
 */
export function materialOptions(
  materials: SessionMaterialOption[],
  query: string,
): SingleSelectOption[] {
  const options = materials.map((material) => ({ value: material.id, label: material.name }));
  const typed = query.trim();
  if (typed === "" || materials.some((material) => sameName(material.name, typed))) return options;
  return [...options, { value: ADD_MATERIAL_VALUE, label: `Tambah materi "${typed}"` }];
}

/**
 * The list once a Materi has been added or picked from `createSessionMaterial`'s answer: unchanged
 * when it is already there (an `exists`), otherwise with it inserted in name order.
 */
export function withMaterial(
  materials: SessionMaterialOption[],
  material: SessionMaterialOption,
): SessionMaterialOption[] {
  if (materials.some((existing) => existing.id === material.id)) return materials;
  return [...materials, material].sort((a, b) =>
    a.name.toLowerCase().localeCompare(b.name.toLowerCase()),
  );
}
