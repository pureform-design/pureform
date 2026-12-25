// Material Design default semantic icons: 24px outlines filled with `currentColor`, with text
// fallbacks for targets without SVG rendering (such as React Native with a non-SVG engine).

import type { IconNode } from "@pureform/core/ast";
import { icon } from "@pureform/core/ast";

/** Material's default semantic icons, keyed by semantic role. */
export const materialIcons = {
    close: icon(
        "M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z",
        { fallback: "×" },
    ),
    info: icon(
        "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20m1 15h-2v-6h2zm0-8h-2V7h2z",
        { fallback: "ⓘ" },
    ),
    success: icon("M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z", {
        fallback: "✓",
    }),
    warning: icon("M1 21h22L12 2zm12-3h-2v-2h2zm0-4h-2v-4h2z", {
        fallback: "⚠",
    }),
    error: icon(
        "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20m1 15h-2v-2h2zm0-4h-2V7h2z",
        { fallback: "⊗" },
    ),
    loading: icon("M12 4a8 8 0 1 0 8 8h-2a6 6 0 1 1-6-6z", {
        fallback: "◌",
    }),
    upload: icon("M9 16h6v-6h4l-7-7-7 7h4zm-4 2h14v2H5z", { fallback: "↑" }),
    file: icon(
        "M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8zm2 16H8v-2h8zm0-4H8v-2h8zm-3-5V3.5L18.5 9z",
        { fallback: "📄" },
    ),
    back: icon("M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z", {
        fallback: "←",
    }),
    dropDown: icon("M7 10l5 5 5-5z", { fallback: "▾" }),
    expand: icon("M16.59 8.59 12 13.17 7.41 8.59 6 10l6 6 6-6z", {
        fallback: "▾",
    }),
    remove: icon("M19 13H5v-2h14v2z", { fallback: "−" }),
    add: icon("M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z", { fallback: "+" }),
    more: icon(
        "M12 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4m0 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4m0 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4",
        { fallback: "⋮" },
    ),
    chevronStart: icon("M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z", {
        fallback: "‹",
    }),
    chevronEnd: icon("M8.59 16.59 10 18l6-6-6-6-1.41 1.41L13.17 12z", {
        fallback: "›",
    }),
    firstPage: icon(
        "M18.41 16.59 13.82 12l4.59-4.59L17 6l-6 6 6 6zM6 6h2v12H6z",
        { fallback: "«" },
    ),
    lastPage: icon(
        "M5.59 7.41 10.18 12l-4.59 4.59L7 18l6-6-6-6zM16 6h2v12h-2z",
        { fallback: "»" },
    ),
    calendar: icon(
        "M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2m0 16H5V10h14zm0-12H5V6h14z",
        { fallback: "📅" },
    ),
    edit: icon(
        "M3 17.25V21h3.75L17.81 9.94l-3.75-3.75zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75z",
        { fallback: "✎" },
    ),
    arrowUpward: icon(
        "M4 12l1.41 1.41L11 7.83V20h2V7.83l5.58 5.59L20 12l-8-8z",
        { fallback: "↑" },
    ),
    arrowDownward: icon(
        "M20 12l-1.41-1.41L13 16.17V4h-2v12.17l-5.58-5.59L4 12l8 8z",
        { fallback: "↓" },
    ),
    colorize: icon(
        "M20.71 5.63 18.37 3.29a1 1 0 0 0-1.41 0l-3.12 3.12-1.93-1.91-1.41 1.41 1.42 1.42L3 16.25V21h4.75l8.92-8.92 1.42 1.42 1.41-1.41-1.92-1.92 3.12-3.12a1 1 0 0 0 0-1.42M6.92 19 5 17.08l8.06-8.06 1.92 1.92z",
        { fallback: "◉" },
    ),
    copy: icon(
        "M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2m0 16H8V7h11z",
        { fallback: "⧉" },
    ),
    check: icon("M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z", {
        fallback: "✓",
    }),
    star: icon(
        "m12 17.27 4.15 2.51c.76.46 1.69-.22 1.49-1.08l-1.1-4.72 3.67-3.18c.67-.58.31-1.68-.57-1.75l-4.83-.41-1.89-4.46c-.34-.81-1.5-.81-1.84 0L9.19 8.63l-4.83.41c-.88.07-1.24 1.17-.57 1.75l3.67 3.18-1.1 4.72c-.2.86.73 1.54 1.49 1.08z",
        { fallback: "★" },
    ),
} as const satisfies Record<string, IconNode>;

export type MaterialIconName = keyof typeof materialIcons;
