// Component-scoped reset: the component-critical rules from `reset.css` (border-box sizing,
// borders drawn by width alone, form controls inheriting font and color, list/link/media resets),
// scoped strictly to pureform component parts via `:where([data-pf-part])`.
//
// Shared by `@pureform/css-adapter` (into `@layer pureform.reset`), `@pureform/tailwind-adapter`
// (via `compileCss` inside `@layer components`), and `@pureform/panda-adapter` (into `globalCss`,
// `@layer base`, ahead of `@layer recipes` and `@layer utilities`).

import type { AnyComponentSpec, CoreConfig } from "@pureform/core/types";
import { PART_ATTRIBUTE } from "@pureform/web-contracts";

/** Default selector scoping the component reset to pureform component parts with zero specificity. */
export const COMPONENT_RESET_SELECTOR = `:where([${PART_ATTRIBUTE}])`;

export interface ComponentResetOptions {
    /** Prefix added to every class name by `componentResetSelectors` (e.g. `"pf"` → `.pf-button__root`). */
    classPrefix?: string;
    /** Derive a component's base class name before prefixing in `componentResetSelectors` (defaults to `spec.name`). */
    classNameOf?: (spec: AnyComponentSpec) => string;
    /** Override the selector scoping the reset rules (defaults to `:where([data-pf-part])`). */
    selector?: string;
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
    "&:where(h1, h2, h3, h4, h5, h6)": {
        fontSize: "inherit",
        fontWeight: "inherit",
        textWrap: "balance",
        overflowWrap: "break-word",
    },
    "&:where(ol, ul, menu)": {
        listStyle: "none",
    },
    "&:where(a)": {
        color: "inherit",
        textDecoration: "inherit",
    },
    "&:where(img, picture, svg, video, canvas, audio, iframe, embed, object)": {
        display: "block",
        verticalAlign: "middle",
    },
    "&:where(img, picture, video)": {
        maxWidth: "100%",
        height: "auto",
    },
    "&:where(button, input, optgroup, select, textarea), &::file-selector-button":
        {
            font: "inherit",
            letterSpacing: "inherit",
            color: "inherit",
            background: "transparent",
        },
    '&:where(button, input:where([type="button"], [type="reset"], [type="submit"])), &::file-selector-button':
        {
            appearance: "button",
        },
    "&:where(textarea)": {
        resize: "vertical",
    },
    "&::placeholder": {
        opacity: "1",
        color: "color-mix(in oklab, currentcolor 50%, transparent)",
    },
    "&:where(table)": {
        borderCollapse: "collapse",
        borderColor: "inherit",
        textIndent: "0",
    },
    "&:where(hr)": {
        height: "0",
        color: "inherit",
        borderTopWidth: "1px",
    },
    "&:where(dialog)": {
        padding: "0",
    },
    "&:where(summary)": {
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

/** Nested CSS style object scoping component-critical reset rules to pureform component parts. */
export const componentResetStyles = (
    config: Pick<CoreConfig, "components">,
    options: ComponentResetOptions = {},
): Record<string, Record<string, unknown>> => {
    if (Object.keys(config.components).length === 0) return {};
    const selector = options.selector ?? COMPONENT_RESET_SELECTOR;
    return {
        [selector]: COMPONENT_RESET_BODY,
    };
};
