import { useIconStyle } from "@pureform/react-native";
import {
    type ReactElement,
    type ReactNode,
    createContext,
    createElement,
    useContext,
} from "react";
import { Text, type TextProps, type TextStyle } from "react-native";

import type { MaterialSymbolVariant } from "./shared";

export type { MaterialSymbolVariant };

export interface MaterialSymbolConfig {
    /** Bundled React Native font family names per Material Symbols variant. */
    readonly fontFamilies?:
        | Partial<Record<MaterialSymbolVariant, string>>
        | undefined;
    /** Optional filled font family names per variant, used when the slot or prop requests `filled`. */
    readonly filledFontFamilies?:
        | Partial<Record<MaterialSymbolVariant, string>>
        | undefined;
    /** Optional codepoint map (`name -> char | codepoint`) for non-ligature icon fonts. */
    readonly glyphMap?: Readonly<Record<string, string | number>> | undefined;
    /** Default variant when a symbol omits `variant`. Defaults to `"outlined"`. */
    readonly defaultVariant?: MaterialSymbolVariant | undefined;
}

const DEFAULT_CONFIG: MaterialSymbolConfig = {};

const MaterialSymbolContext =
    createContext<MaterialSymbolConfig>(DEFAULT_CONFIG);

export interface MaterialSymbolProviderProps {
    readonly value: MaterialSymbolConfig;
    readonly children?: ReactNode;
}

/** Registers bundled Material Symbols font families and optional glyph mappings for React Native. */
export function MaterialSymbolProvider(
    props: MaterialSymbolProviderProps,
): ReactElement {
    return createElement(
        MaterialSymbolContext.Provider,
        { value: props.value },
        props.children,
    );
}

/** Returns the active `MaterialSymbolConfig` from the nearest `MaterialSymbolProvider`. */
export function useMaterialSymbolConfig(): MaterialSymbolConfig {
    return useContext(MaterialSymbolContext);
}

export interface MaterialSymbolProps extends Omit<TextProps, "children"> {
    /** Material Symbols glyph name (ligature name or key in `config.glyphMap`). */
    readonly name: string;
    /** Font family variant. Defaults to `config.defaultVariant ?? "outlined"`. */
    readonly variant?: MaterialSymbolVariant | undefined;
    /** Explicit icon size in logical pixels. Defaults to `useIconStyle().size ?? 24`. */
    readonly size?: number | undefined;
    /** Explicit icon color. Defaults to `useIconStyle().color`. */
    readonly color?: string | undefined;
    /** Explicit fill state override. Defaults to `useIconStyle().filled`. */
    readonly filled?: boolean | undefined;
    /** Explicit font family override (takes precedence over `MaterialSymbolProvider`). */
    readonly fontFamily?: string | undefined;
}

function resolveGlyph(
    name: string,
    glyphMap: MaterialSymbolConfig["glyphMap"],
): string {
    if (!glyphMap || !(name in glyphMap)) return name;
    const mapped = glyphMap[name];
    if (typeof mapped === "number") return String.fromCodePoint(mapped);
    return mapped ?? name;
}

/** Renders a Material Symbols glyph on React Native using `useIconStyle()` and `MaterialSymbolProvider`. */
export function MaterialSymbol(props: MaterialSymbolProps): ReactElement {
    const { name, variant, size, color, filled, fontFamily, style, ...rest } =
        props;

    const slot = useIconStyle();
    const config = useMaterialSymbolConfig();

    const resolvedVariant = variant ?? config.defaultVariant ?? "outlined";
    const isFilled = filled ?? slot.filled;
    const resolvedSize = size ?? slot.size ?? 24;
    const resolvedColor = color ?? slot.color;
    const resolvedFontFamily =
        fontFamily ??
        (isFilled ? config.filledFontFamilies?.[resolvedVariant] : undefined) ??
        config.fontFamilies?.[resolvedVariant];

    const baseStyle: TextStyle = {
        fontSize: resolvedSize,
        lineHeight: resolvedSize,
        ...(resolvedFontFamily !== undefined
            ? { fontFamily: resolvedFontFamily }
            : {}),
        ...(resolvedColor !== undefined ? { color: resolvedColor } : {}),
    };

    const glyph = resolveGlyph(name, config.glyphMap);

    return createElement(
        Text,
        {
            selectable: false,
            ...rest,
            style: style !== undefined ? [baseStyle, style] : baseStyle,
        },
        glyph,
    );
}

/** Creates a reusable React Native icon component pre-bound to a Material Symbols glyph name. */
export function adaptMaterialSymbol(
    name: string,
    defaults?: Omit<MaterialSymbolProps, "name">,
): (props: Omit<MaterialSymbolProps, "name">) => ReactElement {
    const Adapted = (
        props: Omit<MaterialSymbolProps, "name">,
    ): ReactElement => {
        const mergedStyle =
            defaults?.style !== undefined && props.style !== undefined
                ? [defaults.style, props.style]
                : (props.style ?? defaults?.style);

        return createElement(MaterialSymbol, {
            ...defaults,
            ...props,
            name,
            ...(mergedStyle !== undefined ? { style: mergedStyle } : {}),
        });
    };
    Adapted.displayName = `MaterialSymbol(${name})`;
    return Adapted;
}
