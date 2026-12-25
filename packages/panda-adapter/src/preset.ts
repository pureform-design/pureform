// Assemble a Panda preset from a CoreConfig.

import type { Preset } from "@pandacss/types";
import { validateConfig } from "@pureform/core";
import type { ValueNode } from "@pureform/core/ast";
import type { CoreConfig, ThemeOverride, Token } from "@pureform/core/types";
import {
    ICON_BASE_RULES,
    REDUCED_MOTION_RULES,
    MOTION_SAFE_RULES,
    MOTION_STYLES,
    compileIconVars,
    compileThemeIconVars,
    componentResetStyles,
    componentTokenVars,
    hasConfigIcons,
    registeredProperties,
    usesColorScheme,
} from "@pureform/css-lowering";

import { pandaContext, themeAttributeOf, tokenCurly } from "./options";
import type { CompileCtx, CompileOptions } from "./options";
import { compileRecipes } from "./recipes";
import {
    compileBreakpoints,
    compileKeyframes,
    compileSemanticTokens,
    compileTextStyles,
    compileThemeTokens,
    compileUtilities,
    pandaCategory,
    springsToPanda,
    tokenEntry,
} from "./tokens";

const compileTokenGroups = (
    groups: Record<string, Record<string, Token<ValueNode>>> | undefined,
    ctx: CompileCtx,
) => {
    if (!groups || Object.keys(groups).length === 0) return undefined;
    // Token definitions use the curly ref form.
    const tctx: CompileCtx = { ...ctx, tokenRef: tokenCurly };
    return Object.fromEntries(
        Object.entries(groups).map(([group, entries]) => [
            pandaCategory(group),
            Object.fromEntries(
                Object.entries(entries).map(([name, entry]) => [
                    name,
                    tokenEntry(entry, tctx),
                ]),
            ),
        ]),
    );
};

// Core's color-scheme conditions follow the system preference, and a `.light` or `.dark` class
// on an ancestor (usually `<html>`) overrides it, so an app can offer a toggle. Panda's own
// `dark` condition only reads a class, so the preset replaces both.
const COLOR_SCHEME_CONDITIONS = {
    dark: {
        "@media (prefers-color-scheme: dark)": {
            ":root:not(.light) &": "@slot",
        },
        ".dark &": "@slot",
    },
    light: {
        "@media (prefers-color-scheme: light)": {
            ":root:not(.dark) &": "@slot",
        },
        ".light &": "@slot",
    },
};

type ConditionRules = { [key: string]: "@slot" | ConditionRules };

// Panda's `motionReduce` reads only the system preference, so the preset replaces it with
// pureform's, which a provider's `data-pf-motion` overrides either way.
const motionCondition = (paths: readonly (readonly string[])[]) =>
    paths.reduce<ConditionRules>((rules, path) => {
        let at = rules;
        path.forEach((key, index) => {
            if (index === path.length - 1) {
                at[key] = "@slot";
            } else {
                at = (at[key] ??= {}) as ConditionRules;
            }
        });
        return rules;
    }, {});

const MOTION_CONDITIONS = {
    motionReduce: motionCondition(REDUCED_MOTION_RULES),
    motionSafe: motionCondition(MOTION_SAFE_RULES),
};

// Tell the browser which schemes the page supports, so its own controls and scrollbars match,
// and emit `:root` icon custom properties when the config declares icons.
const rootCss = (
    config: CoreConfig,
    tokenPrefix: string | undefined,
): Record<string, Record<string, string>> | undefined => {
    const root: Record<string, string> = {
        ...(usesColorScheme(config) ? { colorScheme: "light dark" } : {}),
        ...compileIconVars(config, tokenPrefix),
    };
    const rules: Record<string, Record<string, string>> = {};
    if (Object.keys(root).length > 0) rules[":root"] = root;
    if (usesColorScheme(config)) {
        rules[":root.light"] = { colorScheme: "light" };
        rules[":root.dark"] = { colorScheme: "dark" };
    }
    return Object.keys(rules).length > 0 ? rules : undefined;
};

const compileThemeOverride = (override: ThemeOverride, ctx: CompileCtx) => {
    // Fonts and motion live beside the token groups in core, and among them in Panda.
    const tokenGroups: Record<string, Record<string, Token<ValueNode>>> = {
        ...override.tokens,
        ...(override.fonts ? { fonts: override.fonts } : {}),
        ...(override.durations ? { durations: override.durations } : {}),
        ...(override.easings ? { easings: override.easings } : {}),
    };
    const groups = compileTokenGroups(tokenGroups, ctx);
    const tokens = override.springs
        ? {
              ...groups,
              ...springsToPanda(override.springs, {
                  ...ctx,
                  tokenRef: tokenCurly,
              }),
          }
        : groups;
    const semanticTokens = compileTokenGroups(override.semanticTokens, ctx);
    return {
        ...(tokens ? { tokens } : {}),
        ...(semanticTokens ? { semanticTokens } : {}),
    };
};

// Panda themes carry tokens only, so a theme's component token overrides and icon overrides
// become CSS vars set under the theme's selector, which is where Panda applies the theme.
const themeGlobalVars = (
    config: CoreConfig,
    ctx: CompileCtx,
    options: CompileOptions,
) => {
    const tokenPrefix = options.tokenPrefix ?? options.pandaPrefix;
    const attr = themeAttributeOf(options);
    const rules: Record<string, Record<string, string>> = {};
    for (const [name, override] of Object.entries(config.themes ?? {})) {
        const vars = {
            ...componentTokenVars(override, ctx),
            ...compileThemeIconVars(override, config, tokenPrefix),
        };
        if (Object.keys(vars).length > 0) {
            rules[`[${attr}=${name}]`] = vars;
        }
    }
    return Object.keys(rules).length > 0 ? rules : undefined;
};

const defined = <T extends Record<string, unknown>>(obj: T): Partial<T> =>
    Object.fromEntries(
        Object.entries(obj).filter(([, v]) => v !== undefined),
    ) as Partial<T>;

/** Compile a `CoreConfig` to a Panda `definePreset`-shaped object. Validation runs first so a
 *  bad config fails before any output is produced. */
export const compilePreset = (
    config: CoreConfig,
    options: CompileOptions = {},
): Preset => {
    validateConfig(config);
    const ctx = pandaContext(config, options);

    const { recipes, slotRecipes } = compileRecipes(ctx);
    const themes = config.themes
        ? Object.fromEntries(
              Object.entries(config.themes).map(([name, override]) => [
                  name,
                  compileThemeOverride(override, ctx),
              ]),
          )
        : undefined;

    return defined({
        name: options.name ?? "pureform",
        theme: defined({
            tokens: compileThemeTokens(ctx),
            semanticTokens: compileSemanticTokens(ctx),
            breakpoints: compileBreakpoints(ctx),
            textStyles: compileTextStyles(ctx),
            keyframes: compileKeyframes(ctx),
            recipes,
            slotRecipes,
        }),
        conditions: {
            extend: {
                ...COLOR_SCHEME_CONDITIONS,
                ...MOTION_CONDITIONS,
                ltr: "&:where(:dir(ltr))",
                rtl: "&:where(:dir(rtl))",
            },
        },
        globalCss: (() => {
            const tokenPrefix = options.tokenPrefix ?? options.pandaPrefix;
            const css = {
                ...(options.reset !== false
                    ? componentResetStyles(config)
                    : undefined),
                ...MOTION_STYLES,
                ...(hasConfigIcons(config) ? ICON_BASE_RULES : undefined),
                ...rootCss(config, tokenPrefix),
                ...themeGlobalVars(config, ctx, options),
            };
            return Object.keys(css).length > 0 ? css : undefined;
        })(),
        // Typed component tokens, registered so they transition.
        globalVars: (() => {
            const vars = registeredProperties(config, ctx);
            return vars.length > 0
                ? Object.fromEntries(
                      vars.map(({ name, syntax, initialValue }) => [
                          name,
                          { syntax, inherits: true, initialValue },
                      ]),
                  )
                : undefined;
        })(),
        utilities: compileUtilities(ctx),
        themes,
    }) as unknown as Preset;
};
