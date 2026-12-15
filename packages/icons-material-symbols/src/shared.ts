export type MaterialSymbolVariant = "outlined" | "rounded" | "sharp";

export interface MaterialSymbolAxisOptions {
    readonly filled?: boolean | undefined;
    readonly weight?: number | undefined;
    readonly grade?: number | undefined;
    readonly opticalSize?: number | undefined;
}

/** Builds a CSS `font-variation-settings` string containing only the explicitly provided axes.
 *  Returns `undefined` when no axes are specified so slot-level CSS inheritance stays intact. */
export function buildFontVariationSettings(
    options: MaterialSymbolAxisOptions,
): string | undefined {
    const axes: string[] = [];
    if (options.filled !== undefined) {
        axes.push(`"FILL" ${options.filled ? 1 : 0}`);
    }
    if (options.weight !== undefined) {
        axes.push(`"wght" ${options.weight}`);
    }
    if (options.grade !== undefined) {
        axes.push(`"GRAD" ${options.grade}`);
    }
    if (options.opticalSize !== undefined) {
        axes.push(`"opsz" ${options.opticalSize}`);
    }
    return axes.length > 0 ? axes.join(", ") : undefined;
}

/** Formats the Material Symbols font class name merged with an optional user class. */
export function materialSymbolClassName(
    variant: MaterialSymbolVariant = "outlined",
    userClass?: string,
): string {
    const base = `material-symbols-${variant}`;
    return userClass ? `${base} ${userClass}` : base;
}

/** Formats a CSS size value (numbers become `px`, strings pass through). */
export function formatCssSize(
    size: number | string | undefined,
): string | undefined {
    if (size === undefined) return undefined;
    return typeof size === "number" ? `${size}px` : size;
}
