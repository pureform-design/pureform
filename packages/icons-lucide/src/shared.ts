export type LucideFilledBehavior = "none" | "fill" | "bold";

export type LucideIconNode = readonly (readonly [
    tag: string,
    attrs: Readonly<Record<string, string | number>>,
])[];

export function isLucideIconNode(icon: unknown): icon is LucideIconNode {
    return Array.isArray(icon);
}

export interface LucideFillResolution {
    readonly fill: string | undefined;
    readonly strokeWidth: number | string | undefined;
}

/** Resolves effective `fill` and `strokeWidth` for a Lucide icon given slot fill state and behavior. */
export function resolveLucideFill(options: {
    readonly filled: boolean;
    readonly filledBehavior: LucideFilledBehavior;
    readonly hasFilledIcon: boolean;
    readonly fill?: string | undefined;
    readonly strokeWidth?: number | string | undefined;
}): LucideFillResolution {
    if (
        !options.filled ||
        options.hasFilledIcon ||
        options.filledBehavior === "none"
    ) {
        return {
            fill: options.fill,
            strokeWidth: options.strokeWidth,
        };
    }
    if (options.filledBehavior === "fill") {
        return {
            fill: options.fill ?? "currentColor",
            strokeWidth: options.strokeWidth,
        };
    }
    // "bold"
    return {
        fill: options.fill,
        strokeWidth: options.strokeWidth ?? 2.5,
    };
}
