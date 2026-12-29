// Shared contracts for ready-made overlay triggers and action slots across all frameworks.

/** A ready-made overlay's `trigger` prop: either a label/node rendered inside the default
 *  trigger control (`Button` or `SearchBar`), or a render function receiving the merged trigger
 *  props (machine handlers, ARIA attributes, ref, and slot props). */
export type ReadyMadeTrigger<Node, TriggerProps = Record<string, unknown>> =
    | Node
    | ((props: TriggerProps) => Node);

/** The handle passed to a ready-made overlay's `actions` render function. */
export interface ReadyMadeOverlayActions {
    /** Closes the overlay. */
    readonly close: () => void;
}

/** A ready-made overlay's `actions` prop: static nodes or a render function receiving `{ close }`. */
export type ReadyMadeActions<Node, Context = ReadyMadeOverlayActions> =
    | Node
    | ((context: Context) => Node);

/** Whether a slot's `slotProps` entry specifies a custom `as` component (so a ready-made trigger
 *  mounts even when the `trigger` prop itself is omitted). */
export const hasSlotAs = (slot: unknown): boolean =>
    typeof slot === "object" &&
    slot !== null &&
    "as" in slot &&
    (slot as { readonly as?: unknown }).as !== undefined;
