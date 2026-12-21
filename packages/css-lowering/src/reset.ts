// Component-scoped reset: the component-critical rules from `reset.css` (border-box sizing,
// borders drawn by width alone, form controls inheriting font and color, list/link/media resets),
// scoped strictly to pureform's generated component and slot classes via `:is(...)`.
//
// Shared by `@pureform/css-adapter` (into `@layer pureform.reset`), `@pureform/tailwind-adapter`
// (via `compileCss` inside `@layer components`), and `@pureform/panda-adapter` (into `globalCss`,
// `@layer base`, ahead of `@layer recipes` and `@layer utilities`).

import type { AnyComponentSpec, CoreConfig } from "@pureform/core/types";

export interface ComponentResetOptions {
    /** Prefix added to every class name (e.g. `"pf"` → `.pf-button__root`). */
    classPrefix?: string;
    /** Derive a component's base class name before prefixing (defaults to `spec.name`). */
    classNameOf?: (spec: AnyComponentSpec) => string;
}

const COMPONENT_RESET_BODY: Record<string, unknown> = {
    boxSizing: "border-box",
    margin: "0",
    padding: "0",
    border: "0 solid",
    "&::before, &::after, &::backdrop, &::file-selector-button": {
        boxSizing: "border-box",
        margin: "0",
        padding: "0",
        border: "0 solid",
    },
    "&:is(h1, h2, h3, h4, h5, h6)": {
        fontSize: "inherit",
        fontWeight: "inherit",
        textWrap: "balance",
        overflowWrap: "break-word",
    },
    "&:is(ol, ul, menu)": {
        listStyle: "none",
    },
    "&:is(a)": {
        color: "inherit",
        textDecoration: "inherit",
    },
    "&:is(img, picture, svg, video, canvas, audio, iframe, embed, object)": {
        display: "block",
        verticalAlign: "middle",
    },
    "&:is(img, picture, video)": {
        maxWidth: "100%",
        height: "auto",
    },
    "&:is(button, input, optgroup, select, textarea), &::file-selector-button":
        {
            font: "inherit",
            letterSpacing: "inherit",
            color: "inherit",
            background: "transparent",
        },
    '&:is(button, input:where([type="button"], [type="reset"], [type="submit"])), &::file-selector-button':
        {
            appearance: "button",
        },
    "&:is(textarea)": {
        resize: "vertical",
    },
    "&::placeholder": {
        opacity: "1",
        color: "color-mix(in oklab, currentcolor 50%, transparent)",
    },
    "&:is(table)": {
        borderCollapse: "collapse",
        borderColor: "inherit",
        textIndent: "0",
    },
    "&:is(hr)": {
        height: "0",
        color: "inherit",
        borderTopWidth: "1px",
    },
    "&:is(dialog)": {
        padding: "0",
    },
    "&:is(summary)": {
        display: "list-item",
    },
    "&::-webkit-inner-spin-button, &::-webkit-outer-spin-button": {
        height: "auto",
    },
    "&::-webkit-search-decoration": {
        appearance: "none",
    },
    '&[hidden]:where(:not([hidden="until-found"]))': {
        display: "none !important",
    },
};

/** Every base component and slot class selector in `config.components`, in config order. */
export const componentResetSelectors = (
    config: Pick<CoreConfig, "components">,
    options: ComponentResetOptions = {},
): string[] => {
    const { classPrefix, classNameOf = (spec) => spec.name } = options;
    const selectors: string[] = [];
    for (const spec of Object.values(config.components)) {
        const raw = classNameOf(spec);
        const base = classPrefix ? `${classPrefix}-${raw}` : raw;
        if (spec.kind === "slotComponent") {
            for (const slot of spec.slots) {
                selectors.push(`.${base}__${slot}`);
            }
        } else {
            selectors.push(`.${base}`);
        }
    }
    return selectors;
};

/** Nested CSS style object scoping component-critical reset rules to `config.components`. */
export const componentResetStyles = (
    config: Pick<CoreConfig, "components">,
    options: ComponentResetOptions = {},
): Record<string, Record<string, unknown>> => {
    const selectors = componentResetSelectors(config, options);
    if (selectors.length === 0) return {};
    return {
        [`:is(${selectors.join(", ")})`]: COMPONENT_RESET_BODY,
    };
};
