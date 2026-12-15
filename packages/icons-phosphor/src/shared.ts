export type PhosphorWeight =
    | "thin"
    | "light"
    | "regular"
    | "bold"
    | "fill"
    | "duotone";

/** Resolves the effective Phosphor weight from explicit overrides and Pureform slot fill state. */
export function resolvePhosphorWeight(options: {
    readonly weight?: PhosphorWeight | undefined;
    readonly filled: boolean;
    readonly defaultWeight?: PhosphorWeight | undefined;
    readonly filledWeight?: PhosphorWeight | undefined;
}): PhosphorWeight {
    if (options.weight !== undefined) return options.weight;
    return options.filled
        ? (options.filledWeight ?? "fill")
        : (options.defaultWeight ?? "regular");
}
