// Icon node constructors: portable vector glyphs (`icon`) and references into `CoreConfig.icons`
// (`iconRef`). Neither is a `ValueNode`, so they cannot appear inside a `StyleMap`.

import type { IconNode, IconRefNode } from "../nodes";

/** Build a portable `IconNode` from SVG path `d` data and optional metadata (`viewBox`,
 *  `filledPath`, `fallback`). */
export const icon = (
    path: string | readonly string[],
    opts?: Omit<IconNode, "type" | "path">,
): IconNode => ({
    type: "icon",
    path,
    ...(opts?.viewBox !== undefined ? { viewBox: opts.viewBox } : {}),
    ...(opts?.filledPath !== undefined ? { filledPath: opts.filledPath } : {}),
    ...(opts?.fallback !== undefined ? { fallback: opts.fallback } : {}),
});

/** Reference a semantic icon in `CoreConfig.icons` by name. */
export const iconRef = (name: string): IconRefNode => ({
    type: "iconRef",
    name,
});
