// What an app uses, for usage-based pruning: the components it draws and, per component, the
// variant values it selects. The bundler plugin finds it by scanning the app; `generate` narrows
// the components to it and hands adapters the variants, which they narrow their styles to.

import { iconDeclaration, tokenValue } from "@pureform/core";
import type {
    AnyComponentSpec,
    CoreConfig,
    ThemeOverride,
} from "@pureform/core/types";

import type { ComponentShape } from "./adapter";
import { pruneConfigTokens } from "./tokens";
import type { TokenPruning } from "./tokens";

export type { TokenPruning } from "./tokens";
export { countTokens } from "./tokens";

/** Variant values in use, by component and group: `{ button: { variant: ["filled"] } }`. A
 *  component or a group left out keeps every value, and so does a group listed as `["*"]`. A
 *  `"*"` group stands for every group not listed: `{ text: { "*": [] } }` keeps only the
 *  defaults, `{ text: { "*": [], style: ["*"] } }` every style and the others' defaults. */
export type VariantUsage = Readonly<
    Record<string, Readonly<Record<string, readonly string[]>>>
>;

/** What an app uses, as the bundler plugin's scan found it. */
export interface Usage {
    /** The components the app draws. The others are left out of the generated registry; names the
     *  config doesn't have are ignored. */
    readonly components: readonly string[];
    /** The variant values it selects. A component or group left out keeps every value. */
    readonly variants?: VariantUsage;
    /** The named themes the app selects. The others are left out of the stylesheet. Absent keeps
     *  every theme. */
    readonly themes?: TokenPruning["themes"];
    /** Drop the tokens nothing the kept components reach. Off by default. */
    readonly pruneTokens?: TokenPruning["pruneTokens"];
    /** Tokens to keep whatever is reached: globs such as `colors.*`. */
    readonly keepTokens?: TokenPruning["keepTokens"];
    /** Custom properties the app's own code reads, which keep their tokens. */
    readonly appVars?: TokenPruning["appVars"];
}

/** What a usage asks adapters to prune besides components and variants, or `undefined` when it
 *  asks for nothing. */
export const tokenPruning = (
    usage: Usage | undefined,
): TokenPruning | undefined => {
    if (!usage) return undefined;
    const { themes, pruneTokens, keepTokens, appVars } = usage;
    if (!themes && !pruneTokens) return undefined;
    return {
        ...(themes && { themes: [...themes].sort() }),
        ...(pruneTokens && { pruneTokens }),
        ...(pruneTokens &&
            keepTokens && { keepTokens: [...keepTokens].sort() }),
        ...(pruneTokens && appVars && { appVars: [...appVars].sort() }),
    };
};

/** The variant usage `generate` hands adapters: only the given components, only groups and values
 *  the shapes have, each group with its default and in the config's order, and no group that
 *  keeps every value (nor a component left with none). Empty when nothing narrows. */
export const normalizeVariants = (
    variants: VariantUsage | undefined,
    components: readonly string[],
    shape: (name: string) => ComponentShape,
): VariantUsage => {
    const normalized: Record<string, Record<string, readonly string[]>> = {};
    if (!variants) return normalized;
    for (const name of components) {
        const groups = variants[name];
        if (!groups) continue;
        const { variants: values, defaults } = shape(name);
        const narrowed: Record<string, readonly string[]> = {};
        for (const [group, all] of Object.entries(values)) {
            const used = groups[group] ?? groups["*"];
            if (!used || used.includes("*")) continue;
            const kept = all.filter(
                (value) => used.includes(value) || defaults[group] === value,
            );
            if (kept.length < all.length) narrowed[group] = kept;
        }
        if (Object.keys(narrowed).length > 0) normalized[name] = narrowed;
    }
    return normalized;
};

/** Whether a component's variant value is kept under a usage. */
export const keepsValue = (
    variants: VariantUsage | undefined,
    name: string,
    group: string,
    value: string,
): boolean => variants?.[name]?.[group]?.includes(value) ?? true;

const ALL_VALUES = "all" as const;
type VariantValues = Set<string> | typeof ALL_VALUES;

const unionValues = (a: VariantValues, b: VariantValues): VariantValues =>
    a === ALL_VALUES || b === ALL_VALUES ? ALL_VALUES : new Set([...a, ...b]);

const toVariantState = (
    groups: Readonly<Record<string, readonly string[]>> | undefined,
): { listed: Map<string, VariantValues>; rest: VariantValues } => {
    if (!groups) return { listed: new Map(), rest: ALL_VALUES };
    const restRaw = groups["*"];
    const rest: VariantValues =
        restRaw === undefined || restRaw.includes("*")
            ? ALL_VALUES
            : new Set(restRaw);
    const listed = new Map<string, VariantValues>();
    for (const [group, values] of Object.entries(groups)) {
        if (group === "*") continue;
        listed.set(group, values.includes("*") ? ALL_VALUES : new Set(values));
    }
    return { listed, rest };
};

/** Combines multiple `Usage` objects, preserving the widest requirements of each. For any
 *  component present in a usage, omitting it from `variants` means keeping all of its variants
 *  and widens any narrower selection from another usage. */
export const mergeUsage = (...usages: readonly Usage[]): Usage => {
    const components = new Set<string>();
    for (const usage of usages) {
        for (const name of usage.components) components.add(name);
    }
    const sortedComponents = [...components].sort();

    const variants: Record<string, Record<string, readonly string[]>> = {};
    for (const name of sortedComponents) {
        let merged:
            | { listed: Map<string, VariantValues>; rest: VariantValues }
            | undefined;
        for (const usage of usages) {
            if (!usage.components.includes(name)) continue;
            const next = toVariantState(usage.variants?.[name]);
            if (!merged) {
                merged = next;
                continue;
            }
            for (const group of new Set([
                ...merged.listed.keys(),
                ...next.listed.keys(),
            ])) {
                merged.listed.set(
                    group,
                    unionValues(
                        merged.listed.get(group) ?? merged.rest,
                        next.listed.get(group) ?? next.rest,
                    ),
                );
            }
            merged.rest = unionValues(merged.rest, next.rest);
        }
        if (!merged) continue;
        const groups: Record<string, readonly string[]> = {};
        for (const [group, values] of [...merged.listed.entries()].sort(
            ([a], [b]) => a.localeCompare(b),
        )) {
            if (values !== ALL_VALUES) groups[group] = [...values].sort();
            else if (merged.rest !== ALL_VALUES) groups[group] = ["*"];
        }
        if (merged.rest !== ALL_VALUES) groups["*"] = [...merged.rest].sort();
        if (Object.keys(groups).length > 0) variants[name] = groups;
    }

    const allThemes =
        usages.length === 0 || usages.some((u) => u.themes === undefined);
    const themes = allThemes
        ? undefined
        : [...new Set(usages.flatMap((u) => u.themes ?? []))].sort();
    const pruneTokens = usages.some((u) => u.pruneTokens === true)
        ? true
        : undefined;
    const keepTokens = [
        ...new Set(usages.flatMap((u) => u.keepTokens ?? [])),
    ].sort();
    const appVars = [...new Set(usages.flatMap((u) => u.appVars ?? []))].sort();

    return {
        components: sortedComponents,
        ...(Object.keys(variants).length > 0 && { variants }),
        ...(themes !== undefined && { themes }),
        ...(pruneTokens !== undefined && { pruneTokens }),
        ...(keepTokens.length > 0 && { keepTokens }),
        ...(appVars.length > 0 && { appVars }),
    };
};

const narrowSpec = (
    name: string,
    spec: AnyComponentSpec,
    variants: VariantUsage,
): AnyComponentSpec => {
    const groups = variants[name];
    if (!groups) return spec;
    const kept = (group: string, value: string) =>
        keepsValue(variants, name, group, value);
    const recipe = spec.recipe as {
        variants?: Record<string, Record<string, unknown>>;
        compoundVariants?: { match: Record<string, string> }[];
    };
    return {
        ...spec,
        recipe: {
            ...spec.recipe,
            variants: Object.fromEntries(
                Object.entries(recipe.variants ?? {}).map(([group, values]) => [
                    group,
                    Object.fromEntries(
                        Object.entries(values).filter(([value]) =>
                            kept(group, value),
                        ),
                    ),
                ]),
            ),
            ...(recipe.compoundVariants && {
                compoundVariants: recipe.compoundVariants.filter((compound) =>
                    Object.entries(compound.match).every(([group, value]) =>
                        kept(group, value),
                    ),
                ),
            }),
        },
    } as AnyComponentSpec;
};

// Whether a value holds an alias or a token path into a component outside `kept`.
const namesOtherComponent = (
    value: unknown,
    kept: readonly string[],
): boolean => {
    if (typeof value === "string") return false;
    if (Array.isArray(value))
        return value.some((v) => namesOtherComponent(v, kept));
    if (typeof value !== "object" || value === null) return false;
    const node = value as Record<string, unknown>;
    if (
        node["type"] === "alias" &&
        Array.isArray(node["path"]) &&
        node["path"][0] === "components"
    ) {
        return !kept.includes(String(node["path"][1]));
    }
    return Object.entries(node).some(([key, v]) => {
        const [root, name] = key.split(".");
        if (
            root === "components" &&
            name !== undefined &&
            !kept.includes(name)
        ) {
            return true;
        }
        return namesOtherComponent(v, kept);
    });
};

// The names among `names` that `value` mentions anywhere, as text: in an animation node, a raw
// rule, or a token. A substring match, so it errs toward keeping.
const mentioned = (value: unknown, names: readonly string[]): Set<string> => {
    const text = JSON.stringify(value) ?? "";
    return new Set(names.filter((name) => text.includes(name)));
};

// The keyframes to keep: those the left-out components or unselected variant values were the only
// users of go, as the components' own text names them. A keyframe nothing in the config mentions
// (an app's own, or one named by building a string) stays, and so does one the kept components
// still mention, or any other part of the config does.
const keptKeyframes = (
    config: CoreConfig,
    narrowed: CoreConfig,
): CoreConfig["keyframes"] => {
    const all = Object.keys(config.keyframes ?? {});
    if (all.length === 0) return config.keyframes;
    const owned = mentioned(config.components, all);
    const { keyframes: _own, components: _kept, ...rest } = narrowed;
    const used = new Set([
        ...mentioned(narrowed.components, all),
        ...mentioned(rest, all),
    ]);
    return Object.fromEntries(
        Object.entries(config.keyframes!).filter(
            ([name]) => !owned.has(name) || used.has(name),
        ),
    );
};

// Collect semantic icon names transitively referenced by `components` and `themes[*].components`
// through `iconRef` entries in `config.icons` and `themes[*].icons`.
const referencedIcons = (
    components: CoreConfig["components"],
    baseIcons: CoreConfig["icons"],
    themes: CoreConfig["themes"],
    extraRoots?: Iterable<string>,
): Set<string> => {
    const refs = new Set<string>();
    const queue: string[] = [];
    const enqueue = (name: string) => {
        if (refs.has(name)) return;
        refs.add(name);
        queue.push(name);
    };
    const scanComponentIcons = (
        icons: AnyComponentSpec["icons"] | undefined,
    ) => {
        for (const entry of Object.values(icons ?? {})) {
            const decl = iconDeclaration(entry);
            if (decl.value.type === "iconRef") enqueue(decl.value.name);
        }
    };
    for (const spec of Object.values(components)) {
        scanComponentIcons(spec.icons);
    }
    for (const theme of Object.values(themes ?? {})) {
        for (const compOverride of Object.values(theme.components ?? {})) {
            scanComponentIcons(compOverride.icons);
        }
    }
    if (extraRoots) {
        for (const name of extraRoots) enqueue(name);
    }
    while (queue.length > 0) {
        const name = queue.shift()!;
        const baseEntry = baseIcons?.[name];
        if (baseEntry !== undefined) {
            const val = tokenValue(baseEntry);
            if (val.type === "iconRef") enqueue(val.name);
        }
        for (const theme of Object.values(themes ?? {})) {
            const themeEntry = theme.icons?.[name];
            if (themeEntry !== undefined) {
                const val = tokenValue(themeEntry);
                if (val.type === "iconRef") enqueue(val.name);
            }
        }
    }
    return refs;
};

// Drop semantic icons only left-out components used (and theme component overrides for left-out
// components), keeping icons reached by kept components and standalone app icons not owned by any
// component.
const pruneIcons = (
    original: CoreConfig,
    narrowed: CoreConfig,
    keptComponents: ReadonlySet<string>,
): CoreConfig => {
    const hasBaseIcons =
        original.icons !== undefined && Object.keys(original.icons).length > 0;
    const hasThemeOverrides =
        narrowed.themes !== undefined &&
        Object.values(narrowed.themes).some(
            (t) =>
                (t.icons !== undefined && Object.keys(t.icons).length > 0) ||
                (t.components !== undefined &&
                    Object.keys(t.components).length > 0),
        );
    if (!hasBaseIcons && !hasThemeOverrides) return narrowed;

    const narrowedThemes = narrowed.themes
        ? Object.fromEntries(
              Object.entries(narrowed.themes).map(
                  ([name, theme]): [string, ThemeOverride] => [
                      name,
                      theme.components
                          ? {
                                ...theme,
                                components: Object.fromEntries(
                                    Object.entries(theme.components).filter(
                                        ([cmp]) => keptComponents.has(cmp),
                                    ),
                                ),
                            }
                          : theme,
                  ],
              ),
          )
        : undefined;

    const owned = referencedIcons(
        original.components,
        original.icons,
        original.themes,
    );
    const standaloneRoots = new Set<string>();
    for (const name of Object.keys(narrowed.icons ?? {})) {
        if (!owned.has(name)) standaloneRoots.add(name);
    }
    for (const theme of Object.values(narrowedThemes ?? {})) {
        for (const name of Object.keys(theme.icons ?? {})) {
            if (!owned.has(name)) standaloneRoots.add(name);
        }
    }
    const used = referencedIcons(
        narrowed.components,
        narrowed.icons,
        narrowedThemes,
        standaloneRoots,
    );
    const keepIcon = (name: string) => !owned.has(name) || used.has(name);

    return {
        ...narrowed,
        ...(narrowed.icons && {
            icons: Object.fromEntries(
                Object.entries(narrowed.icons).filter(([name]) =>
                    keepIcon(name),
                ),
            ),
        }),
        ...(narrowedThemes && {
            themes: Object.fromEntries(
                Object.entries(narrowedThemes).map(
                    ([name, theme]): [string, ThemeOverride] => [
                        name,
                        theme.icons
                            ? {
                                  ...theme,
                                  icons: Object.fromEntries(
                                      Object.entries(theme.icons).filter(
                                          ([iconName]) => keepIcon(iconName),
                                      ),
                                  ),
                              }
                            : theme,
                    ],
                ),
            ),
        }),
    };
};

/** The config with only these components, each narrowed to the variant values in use: the values
 *  left out lose their styles, and so do the compound variants that match them. Tokens, themes,
 *  and everything else stay. For adapters that compile styles from the config (stylesheets,
 *  precomputed tables). Keyframes go that name a left-out component's tokens, or that only left-out
 *  components or unselected variant values used; one nothing in the config names stays. Semantic
 *  icons only left-out components used go too. Given `pruning`, named themes the app doesn't select
 *  and tokens nothing reaches go too (see `TokenPruning`). The factory modules keep reading the
 *  whole config. */
export const narrowConfig = (
    config: CoreConfig,
    components: readonly string[],
    variants: VariantUsage = {},
    pruning: TokenPruning = {},
): CoreConfig => {
    const keptSet = new Set(components);
    const narrowed: CoreConfig = {
        ...config,
        components: Object.fromEntries(
            components.map((name) => [
                name,
                narrowSpec(name, config.components[name]!, variants),
            ]),
        ),
    };
    const withTokens = config.keyframes
        ? (() => {
              // Keyframes that name a left-out component's tokens go too.
              const named = Object.fromEntries(
                  Object.entries(config.keyframes).filter(
                      ([, stops]) => !namesOtherComponent(stops, components),
                  ),
              );
              const pruned = keptKeyframes(
                  { ...config, keyframes: named },
                  { ...narrowed, keyframes: named },
              );
              return pruneConfigTokens(
                  { ...narrowed, keyframes: pruned! },
                  pruning,
              );
          })()
        : pruneConfigTokens(narrowed, pruning);
    return pruneIcons(config, withTokens, keptSet);
};
