"use client";

import {
    type CSSProperties,
    type HTMLAttributes,
    type ReactElement,
    createElement,
} from "react";

import {
    type MaterialSymbolVariant,
    buildFontVariationSettings,
    materialSymbolClassName,
} from "./shared";

export type { MaterialSymbolVariant };

export interface MaterialSymbolProps extends Omit<
    HTMLAttributes<HTMLSpanElement>,
    "children" | "color"
> {
    /** Material Symbols ligature name (for example, `"home"`, `"favorite"`, `"search"`). */
    readonly name: string;
    /** Font family variant. Defaults to `"outlined"`. */
    readonly variant?: MaterialSymbolVariant | undefined;
    /** Explicit font size. Defaults to `"1em"` to inherit the Pureform icon slot size. */
    readonly size?: number | string | undefined;
    /** Explicit icon color. Defaults to `"currentColor"` to inherit the slot color. */
    readonly color?: string | undefined;
    /** Explicit `FILL` axis override (`true` → `1`, `false` → `0`). Omit to inherit the slot's CSS `FILL` axis. */
    readonly filled?: boolean | undefined;
    /** Explicit `wght` axis override (100–700). */
    readonly weight?: number | undefined;
    /** Explicit `GRAD` axis override (-25–200). */
    readonly grade?: number | undefined;
    /** Explicit `opsz` axis override (20–48). */
    readonly opticalSize?: number | undefined;
}

/** Renders a Material Symbols variable-font glyph sized and colored for Pureform icon slots. */
export function MaterialSymbol(props: MaterialSymbolProps): ReactElement {
    const {
        name,
        variant = "outlined",
        size = "1em",
        color = "currentColor",
        filled,
        weight,
        grade,
        opticalSize,
        className,
        style,
        ...rest
    } = props;

    const fontVariationSettings = buildFontVariationSettings({
        filled,
        weight,
        grade,
        opticalSize,
    });

    const mergedStyle: CSSProperties = {
        fontSize: size,
        lineHeight: 1,
        color,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        userSelect: "none",
        ...(fontVariationSettings !== undefined
            ? { fontVariationSettings }
            : {}),
        ...style,
    };

    return createElement(
        "span",
        {
            ...rest,
            className: materialSymbolClassName(variant, className),
            style: mergedStyle,
        },
        name,
    );
}

/** Creates a reusable React icon component pre-bound to a Material Symbols glyph name. */
export function adaptMaterialSymbol(
    name: string,
    defaults?: Omit<MaterialSymbolProps, "name">,
): (props: Omit<MaterialSymbolProps, "name">) => ReactElement {
    const Adapted = (
        props: Omit<MaterialSymbolProps, "name">,
    ): ReactElement => {
        const mergedClassName =
            defaults?.className && props.className
                ? `${defaults.className} ${props.className}`
                : (props.className ?? defaults?.className);
        const mergedStyle =
            defaults?.style || props.style
                ? { ...defaults?.style, ...props.style }
                : undefined;

        return createElement(MaterialSymbol, {
            ...defaults,
            ...props,
            name,
            ...(mergedClassName !== undefined
                ? { className: mergedClassName }
                : {}),
            ...(mergedStyle !== undefined ? { style: mergedStyle } : {}),
        });
    };
    Adapted.displayName = `MaterialSymbol(${name})`;
    return Adapted;
}
