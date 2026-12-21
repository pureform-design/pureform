// Assemble a Panda preset from a CoreConfig.

import type { Preset } from "@pandacss/types";
import { validateConfig } from "@pureform/core";
import type { ValueNode } from "@pureform/core/ast";
import type { CoreConfig, ThemeOverride, Token } from "@pureform/core/types";
import {
    REDUCED_MOTION_RULES,
    MOTION_SAFE_RULES,
    MOTION_STYLES,
    componentResetStyles,
    componentTokenVars,
    registeredProperties,
    usesColorScheme,
} from "@pureform/css-lowering";

import { THEME_ATTRIBUTE, pandaContext, tokenCurly } from "./options";
import type { CompileCtx, CompileOptions } from "./options";
import { compileRecipes, recipeClassName } from "./recipes";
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

// Tell the browser which schemes the page supports, so its own controls and scrollbars match.
// Only emitted when some semantic token actually varies by scheme.
const colorSchemeCss = (config: CoreConfig) =>
    usesColorScheme(config)
        ? {
              ":root": { colorScheme: "light dark" },
              ":root.light": { colorScheme: "light" },
              ":root.dark": { colorScheme: "dark" },
          }
        : undefined;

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

// Panda themes carry tokens only, so a theme's component token overrides become the
// components' vars, set under the theme's selector, which is where Panda applies the theme.
const themeComponentVars = (config: CoreConfig, ctx: CompileCtx) => {
    const rules: Record<string, Record<string, string>> = {};
    for (const [name, override] of Object.entries(config.themes ?? {})) {
        const vars = componentTokenVars(override, ctx);
        if (Object.keys(vars).length > 0) {
            rules[`[${THEME_ATTRIBUTE}=${name}]`] = vars;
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
            const css = {
                ...(options.reset === "components"
                    ? componentResetStyles(config, {
                          ...(options.pandaPrefix
                              ? { classPrefix: options.pandaPrefix }
                              : {}),
                          classNameOf: recipeClassName,
                      })
                    : undefined),
                ...MOTION_STYLES,
                ...colorSchemeCss(config),
                ...themeComponentVars(config, ctx),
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
