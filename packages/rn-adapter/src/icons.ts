// Build-time pre-resolved icon tables for React Native: flattens `CoreConfig.icons`,
// `BaseComponentSpec.icons`, and `ThemeOverride.icons` into O(1) lookup tables keyed by theme
// name (`"base"` plus each named theme) so React Native does zero alias resolution or path
// normalization at runtime.

import { iconDeclaration, resolveIcon, tokenValue } from "@pureform/core";
import type { IconNode } from "@pureform/core/ast";
import type { CoreConfig, ThemeOverride } from "@pureform/core/types";
import type { NativeIconTable, ResolvedIcon } from "@pureform/styling";

const DEFAULT_VIEW_BOX = "0 0 24 24";

const toPaths = (path: string | readonly string[]): readonly string[] =>
    typeof path === "string" ? [path] : [...path];

const toResolvedIcon = (node: IconNode): ResolvedIcon => ({
    viewBox: node.viewBox ?? DEFAULT_VIEW_BOX,
    paths: toPaths(node.path),
    ...(node.filledPath !== undefined
        ? { filledPaths: toPaths(node.filledPath) }
        : {}),
    ...(node.fallback !== undefined ? { fallback: node.fallback } : {}),
});

/** Whether a config declares any semantic icons or component icon roles (in base or named themes). */
export const hasNativeIcons = (config: CoreConfig): boolean =>
    (config.icons !== undefined && Object.keys(config.icons).length > 0) ||
    Object.values(config.components).some(
        (spec) =>
            spec.icons !== undefined && Object.keys(spec.icons).length > 0,
    ) ||
    Object.values(config.themes ?? {}).some(
        (theme) =>
            (theme.icons !== undefined &&
                Object.keys(theme.icons).length > 0) ||
            Object.values(theme.components ?? {}).some(
                (compOverride) =>
                    compOverride.icons !== undefined &&
                    Object.keys(compOverride.icons).length > 0,
            ),
    );

const resolveThemeTable = (
    config: CoreConfig,
    override?: ThemeOverride,
): NativeIconTable => {
    const mergedSemanticEntries = {
        ...config.icons,
        ...override?.icons,
    };
    const semantic: Record<string, ResolvedIcon> = Object.create(null);
    for (const [name, entry] of Object.entries(mergedSemanticEntries)) {
        const node = resolveIcon(config, tokenValue(entry), override?.icons);
        semantic[name] = toResolvedIcon(node);
    }

    const components: Record<
        string,
        Record<string, ResolvedIcon>
    > = Object.create(null);
    for (const [cmp, spec] of Object.entries(config.components)) {
        const mergedRoles = {
            ...spec.icons,
            ...override?.components?.[cmp]?.icons,
        };
        const entries = Object.entries(mergedRoles);
        if (entries.length === 0) continue;
        const resolved: Record<string, ResolvedIcon> = Object.create(null);
        for (const [role, entry] of entries) {
            const decl = iconDeclaration(entry);
            const node = resolveIcon(config, decl.value, override?.icons);
            resolved[role] = toResolvedIcon(node);
        }
        components[cmp] = resolved;
    }

    return { semantic, components };
};

/** Pre-resolve every icon in `config` (base + each named theme) into flat `NativeIconTable`s. */
export const precomputeIcons = (
    config: CoreConfig,
): Record<string, NativeIconTable> => {
    const tables: Record<string, NativeIconTable> = Object.assign(
        Object.create(null),
        { base: resolveThemeTable(config) },
    );
    for (const [themeName, override] of Object.entries(config.themes ?? {})) {
        tables[themeName] = resolveThemeTable(config, override);
    }
    return tables;
};
