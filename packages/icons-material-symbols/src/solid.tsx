import type { JSX } from "@solidjs/web";
import { merge, omit } from "solid-js";

import {
    type MaterialSymbolVariant,
    buildFontVariationSettings,
    formatCssSize,
    materialSymbolClassName,
} from "./shared";

export type { MaterialSymbolVariant };

export interface MaterialSymbolProps extends Omit<
    JSX.HTMLAttributes<HTMLSpanElement>,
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
export function MaterialSymbol(props: MaterialSymbolProps): JSX.Element {
    const rest = omit(
        props,
        "name",
        "variant",
        "size",
        "color",
        "filled",
        "weight",
        "grade",
        "opticalSize",
        "class",
        "style",
    );

    const className = () => [
        materialSymbolClassName(props.variant ?? "outlined"),
        props.class,
    ];

    const mergedStyle = (): JSX.CSSProperties | string => {
        const variation = buildFontVariationSettings({
            filled: props.filled,
            weight: props.weight,
            grade: props.grade,
            opticalSize: props.opticalSize,
        });
        const fontSize = formatCssSize(props.size) ?? "1em";
        const color = props.color ?? "currentColor";
        if (typeof props.style === "string") {
            const parts = [
                `font-size: ${fontSize}`,
                "line-height: 1",
                `color: ${color}`,
                "display: inline-flex",
                "align-items: center",
                "justify-content: center",
                "user-select: none",
                ...(variation !== undefined
                    ? [`font-variation-settings: ${variation}`]
                    : []),
            ];
            const trimmed = props.style.trim();
            return trimmed
                ? `${parts.join("; ")}; ${trimmed}`
                : parts.join("; ");
        }
        const base: JSX.CSSProperties = {
            "font-size": fontSize,
            "line-height": 1,
            color,
            display: "inline-flex",
            "align-items": "center",
            "justify-content": "center",
            "user-select": "none",
            ...(variation !== undefined
                ? { "font-variation-settings": variation }
                : {}),
        };
        if (props.style && typeof props.style === "object") {
            return { ...base, ...props.style };
        }
        return base;
    };

    return (
        <span {...rest} class={className()} style={mergedStyle()}>
            {props.name}
        </span>
    );
}

/** Creates a reusable Solid icon component pre-bound to a Material Symbols glyph name. */
export function adaptMaterialSymbol(
    name: string,
    defaults?: Omit<MaterialSymbolProps, "name">,
): (props: Omit<MaterialSymbolProps, "name">) => JSX.Element {
    return (props: Omit<MaterialSymbolProps, "name">): JSX.Element => {
        const merged = (
            defaults !== undefined
                ? merge(defaults, props, { name })
                : merge(props, { name })
        ) as MaterialSymbolProps;
        return <MaterialSymbol {...merged} />;
    };
}
