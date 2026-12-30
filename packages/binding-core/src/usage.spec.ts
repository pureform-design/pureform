import * as anatomy from "@pureform/anatomy";
import { describe, expect, it } from "vitest";

import * as core from ".";
import { COMPONENT_USAGE } from "./usage";
import type { ComponentSubpath, ComponentUsage } from "./usage";

/** All entry names a component usage can draw (unconditional + conditional). */
const allEntryNames = (usage: ComponentUsage): string[] => [
    ...new Set([
        ...Object.keys(usage.entries),
        ...(usage.conditional ?? []).flatMap((rule) =>
            Object.keys(rule.entries),
        ),
    ]),
];

/** All entry maps (unconditional + conditional) for prop-to-group checks. */
const allEntryMaps = (
    usage: ComponentUsage,
): Readonly<Record<string, Readonly<Record<string, string>>>>[] => [
    usage.entries,
    ...(usage.conditional ?? []).map((rule) => rule.entries),
];

// The bindings' component sources, by path from this folder.
const SOURCES = import.meta.glob<string>(
    [
        "../../{solid-web,react-web,react-native}/src/*/*.{ts,tsx}",
        "../../{solid-web,react-web,react-native}/src/{navigation,text-input,single-part,progress,calendar-parts,calendar,trigger}.tsx",
        "!../../{solid-web,react-web,react-native}/src/*/*.spec.*",
    ],
    { query: "?raw", import: "default", eager: true },
);

const PACKAGES = import.meta.glob<{ exports: Record<string, unknown> }>(
    "../../{solid-web,react-web,react-native}/package.json",
    { import: "default", eager: true },
);

type Binding = "solid-web" | "react-web" | "react-native";

// The registry selection each entry of each component gets from its props.
const select = (
    subpath: ComponentSubpath,
    entry: string,
    props: Record<string, unknown>,
): Record<string, unknown> => {
    const p = props as never;
    switch (`${subpath}:${entry}`) {
        case "app-bar:appBar":
            return core.appBarSelection(p, core.APP_BAR_AT_REST);
        case "card:card":
            return core.cardSelection(p, false);
        case "list-item:listItem":
        case "list:listItem":
        case "selection-list:listItem":
            return core.listItemSelection(p, false);
        case "circular-progress:circularProgress":
        case "linear-progress:linearProgress":
            return core.progressSelection(p);
        case "navigation-bar:navigationBar":
        case "navigation-rail:navigationRail":
            return core.navigationSelection(p);
        case "radio-group:radio":
            return core.radioSelection(p, {});
        case "radio-group:radioGroup":
            // The bindings select the group's preset orientation inline.
            return { orientation: props.orientation };
        case "autocomplete:menu":
            return core.autocompleteMenuSelection(p);
        case "select:menu":
            return core.selectMenuSelection(p);
        case "slider:slider":
            return core.sliderSelection(p, 0);
        case "switch:switchControl":
            return core.switchSelection(p);
        case "table:dataTable":
            return core.tableSelection(p);
        case "text-area:textArea":
            return core.textAreaSelection(p);
        default: {
            const name = `${entry}Selection` as keyof typeof core;
            return (core[name] as (props: never) => Record<string, unknown>)(p);
        }
    }
};

const sources = (binding: Binding, subpath: string): string[] =>
    Object.entries(SOURCES)
        .filter(([path]) => path.startsWith(`../../${binding}/src/${subpath}/`))
        .map(([, text]) => text);

// Files several components share, and the components that use them.
const SHARED: Readonly<Record<string, readonly string[]>> = {
    "navigation.tsx": ["navigation-bar", "navigation-rail"],
    "trigger.tsx": [
        "bottom-sheet",
        "date-picker",
        "dialog",
        "fullscreen-dialog",
        "menu",
        "popover",
        "rich-tooltip",
        "side-sheet",
        "tooltip",
    ],
    "text-input.tsx": ["text-field", "text-area"],
    "single-part.tsx": [
        "avatar",
        "badge",
        "icon",
        "media",
        "scrim",
        "separator",
        "supporting-text",
        "text",
        "touch-target",
    ],
    "calendar-parts.tsx": ["date-picker", "docked-date-picker"],
};

// React Native's shared files: its tabs share the navigation's, its progress indicators share one,
// and the select is a text input there.
const NATIVE_SHARED: Readonly<Record<string, readonly string[]>> = {
    ...SHARED,
    "navigation.tsx": ["tabs", "navigation-bar", "navigation-rail"],
    "text-input.tsx": ["text-field", "text-area", "select"],
    "progress.tsx": ["linear-progress", "circular-progress"],
    "calendar.tsx": ["date-picker", "docked-date-picker"],
    "single-part.tsx": [
        "avatar",
        "badge",
        "icon",
        "media",
        "scrim",
        "separator",
        "supporting-text",
        "text",
    ],
};

// Entries only React Native's component draws: the native select opens the Material menu (and its
// items' ripple) where the
// platform's isn't installed. The web bindings don't draw them, but the list keeps them for React
// Native's pruning.
const NATIVE_ONLY: Readonly<Record<string, readonly string[]>> = {
    "native-select": ["menu", "ripple"],
};

const sharedFiles = (binding: Binding) =>
    binding === "react-native" ? NATIVE_SHARED : SHARED;

const sharedSources = (binding: Binding, subpath: string) =>
    Object.entries(sharedFiles(binding))
        .filter(([, users]) => users.includes(subpath))
        .map(([file]) => SOURCES[`../../${binding}/src/${file}`]!);

// Components whose indication is a state layer and a focus ring, no ripple: a `<select>` has no
// layer to hold one.
const STATE_LAYER_ONLY: ReadonlySet<string> = new Set(["nativeSelect"]);

// The entries a component's sources draw by the anatomies they name.
const anatomiesIn = (text: string): Set<string> => {
    const drawn = new Set<string>();
    for (const [, key] of text.matchAll(/\b(\w+Anatomy)\b/g)) {
        const found = anatomyNames.get(key!);
        if (found?.styled) drawn.add(found.name);
        // A surface that shows indication holds the ripple's layer, unless it shows only a state
        // layer.
        if (found?.indicated && !STATE_LAYER_ONLY.has(found.name))
            drawn.add("ripple");
    }
    return drawn;
};

// The entries a component's sources draw: by the anatomies they name, a trigger drawn as a button,
// and the components they render (`import { ListItem } from "../list-item/list-item"`), by those
// components' anatomies.
const drawnBy = (binding: Binding, text: string): Set<string> => {
    const drawn = anatomiesIn(text);
    if (/\bas=\{Button\}/.test(text)) drawn.add("button").add("ripple");
    for (const [, subpath, file] of text.matchAll(
        /^(?:import|export) \{[^}]*\} from "\.\.?\/([a-z-]+)(?:\/([a-z-]+))?";$/gm,
    )) {
        // A named module draws only its own; a folder draws all of its sources.
        const module = file
            ? [
                  SOURCES[`../../${binding}/src/${subpath}/${file}.tsx`] ??
                      SOURCES[`../../${binding}/src/${subpath}/${file}.ts`],
              ].filter((source) => source !== undefined)
            : [];
        for (const entry of anatomiesIn(
            (module.length ? module : sources(binding, subpath!)).join("\n"),
        ))
            drawn.add(entry);
    }
    return drawn;
};

const anatomyNames = new Map(
    Object.entries(anatomy).flatMap(([key, value]) =>
        value && typeof value === "object" && "partNames" in value
            ? [
                  [
                      key,
                      {
                          name: (value as { name: string }).name,
                          indicated:
                              ((value as { indication?: readonly unknown[] })
                                  .indication?.length ?? 0) > 0,
                          // Drawn when any part is styled.
                          styled: Object.values(
                              (
                                  value as {
                                      parts: Record<
                                          string,
                                          { styled: boolean }
                                      >;
                                  }
                              ).parts,
                          ).some((part) => part.styled),
                      },
                  ],
              ]
            : [],
    ),
);

describe("COMPONENT_USAGE", () => {
    it("names every component subpath both bindings export", () => {
        for (const binding of ["solid-web", "react-web"]) {
            const exports = Object.keys(
                PACKAGES[`../../${binding}/package.json`]!.exports,
            )
                .map((key) => key.replace(/^\.\/?/, ""))
                .filter(
                    (key) =>
                        key &&
                        !key.startsWith("internal/") &&
                        key !== "storybook",
                );
            expect(exports.sort()).toEqual(Object.keys(COMPONENT_USAGE).sort());
        }
    });

    it("passes each listed group to the registry from its prop, as given", () => {
        for (const [subpath, usage] of Object.entries(COMPONENT_USAGE)) {
            for (const entries of allEntryMaps(usage)) {
                for (const [entry, groups] of Object.entries(entries)) {
                    for (const [group, prop] of Object.entries(
                        groups as Record<string, string>,
                    )) {
                        const at = `${subpath}: ${entry}.${group}`;
                        expect(
                            select(subpath as ComponentSubpath, entry, {
                                [prop]: "given",
                            })[group],
                            at,
                        ).toBe("given");
                        expect(
                            select(subpath as ComponentSubpath, entry, {})[
                                group
                            ],
                            at,
                        ).toBeUndefined();
                    }
                }
            }
        }
    });

    it("names only component subpaths for react-native, besides its engines", () => {
        const exports = Object.keys(
            PACKAGES["../../react-native/package.json"]!.exports,
        )
            .map((key) => key.replace(/^\.\/?/, ""))
            .filter(
                (key) =>
                    key &&
                    ![
                        "svg",
                        "reanimated",
                        "reanimated-svg",
                        "storybook",
                    ].includes(key),
            );
        expect(exports.length).toBeGreaterThan(0);
        for (const subpath of exports) {
            expect(Object.keys(COMPONENT_USAGE), subpath).toContain(subpath);
        }
    });

    it("lists every entry the react-native components draw", () => {
        const exports = Object.keys(
            PACKAGES["../../react-native/package.json"]!.exports,
        ).map((key) => key.replace(/^\.\/?/, ""));
        for (const [subpath, usage] of Object.entries(COMPONENT_USAGE)) {
            if (!exports.includes(subpath)) continue;
            // A file several components share draws each of theirs.
            const users = new Set([
                subpath,
                ...Object.values(NATIVE_SHARED)
                    .filter((list) => list.includes(subpath))
                    .flat(),
            ]);
            const listed = new Set(
                [...users].flatMap((user) =>
                    allEntryNames(COMPONENT_USAGE[user as ComponentSubpath]),
                ),
            );
            const drawn = drawnBy(
                "react-native",
                [
                    ...sources("react-native", subpath),
                    ...sharedSources("react-native", subpath),
                ].join("\n"),
            );
            expect(allEntryNames(usage).length + drawn.size).toBeGreaterThan(0);
            for (const entry of drawn) expect(listed, subpath).toContain(entry);
        }
    });

    for (const binding of ["solid-web", "react-web"] as const) {
        it(`lists every entry the ${binding} components draw`, () => {
            for (const [subpath, usage] of Object.entries(COMPONENT_USAGE)) {
                const drawn = drawnBy(
                    binding,
                    [
                        ...sources(binding, subpath),
                        // The calendar's parts draw each picker's cells.
                        ...(SHARED["calendar-parts.tsx"]!.includes(subpath)
                            ? [
                                  SOURCES[
                                      `../../${binding}/src/calendar-parts.tsx`
                                  ]!,
                              ]
                            : []),
                        // The shared navigation factory draws badges (and separators on the rail).
                        ...(SHARED["navigation.tsx"]!.includes(subpath)
                            ? [SOURCES[`../../${binding}/src/navigation.tsx`]!]
                            : []),
                        // The shared ready-made trigger helper draws a default Button.
                        ...(SHARED["trigger.tsx"]!.includes(subpath)
                            ? [SOURCES[`../../${binding}/src/trigger.tsx`]!]
                            : []),
                    ].join("\n"),
                );
                if (subpath === "navigation-bar") {
                    drawn.delete("navigationRail");
                    drawn.delete("scrim");
                    drawn.delete("separator");
                }
                if (subpath === "navigation-rail") {
                    drawn.delete("navigationBar");
                }
                const own = allEntryNames(usage).filter(
                    (entry) => !NATIVE_ONLY[subpath]?.includes(entry),
                );
                expect(own.sort(), subpath).toEqual([...drawn].sort());
            }
        });
    }

    for (const binding of ["solid-web", "react-web", "react-native"] as const) {
        it(`sets no listed group from anything but its own prop in the ${binding} components`, () => {
            for (const [subpath, usage] of Object.entries(COMPONENT_USAGE)) {
                const props = new Set(
                    allEntryMaps(usage).flatMap((entries) =>
                        Object.values(entries).flatMap((groups) =>
                            Object.values(groups as Record<string, string>),
                        ),
                    ),
                );
                const text = [
                    ...sources(binding, subpath),
                    ...sharedSources(binding, subpath),
                ].join("\n");
                for (const [, prop, value] of text.matchAll(
                    /\s(\w+)=\{([^}]*)\}/g,
                )) {
                    if (!props.has(prop!)) continue;
                    expect(
                        value!.trim(),
                        `${binding}/${subpath}: ${prop}={${value}}`,
                    ).toMatch(new RegExp(`^(?:props\\.|local\\.)?${prop}$`));
                }
            }
        });
    }
});
