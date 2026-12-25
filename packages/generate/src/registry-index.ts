// The files `generate` writes itself, around the adapter's modules: the registry index the app
// hands to `PureformProvider`, and the declarations that type it.

import type {
    CodegenVars,
    ComponentShape,
    CssIconManifest,
    Platform,
} from "./adapter";

/** The registry index's file, relative to `outDir`. */
export const INDEX_FILE = "index.ts";
/** The declarations' file, relative to `outDir`. */
export const DECLARATIONS_FILE = "registry.d.ts";

/** A component as the index and the declarations see it. */
export interface GeneratedEntry {
    readonly name: string;
    /** The module, relative to `outDir`. */
    readonly path: string;
    readonly exportName: string;
    readonly lazy: boolean;
    readonly shape: ComponentShape;
}

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

/** Whether a name can be a JavaScript binding and export. */
export const isIdentifier = (name: string): boolean => IDENTIFIER.test(name);

const key = (name: string): string =>
    isIdentifier(name) ? name : JSON.stringify(name);

/** A module's import specifier from the index: `"web/button.ts"` → `"./web/button"`. */
export const moduleSpecifier = (path: string): string =>
    `./${path.replace(/\.(?:tsx?|m?js)$/, "")}`;

const serializeCssIconManifest = (manifest: CssIconManifest): string => {
    const parts: string[] = [];
    if (manifest.semantic !== undefined) {
        parts.push(`"semantic":${JSON.stringify(manifest.semantic)}`);
    }
    if (manifest.components !== undefined) {
        const entries = Object.entries(manifest.components).map(
            ([name, roles]) =>
                `${name === "__proto__" ? '["__proto__"]' : JSON.stringify(name)}:${JSON.stringify(roles)}`,
        );
        parts.push(`"components":{${entries.join(",")}}`);
    }
    return `{${parts.join(",")}}`;
};

// The registry's options: the version, then the theme attribute, var prefixes, and cssIcons when
// the target has them.
const registryOptions = (
    themeAttribute: string | undefined,
    vars: CodegenVars | undefined,
    cssIcons: boolean | CssIconManifest | undefined,
): string => {
    const options = ["version"];
    if (themeAttribute !== undefined) {
        options.push(`themeAttribute: ${JSON.stringify(themeAttribute)}`);
    }
    const named = Object.entries(vars ?? {})
        .filter(([, value]) => value !== undefined)
        .map(([key, value]) => `${key}: ${JSON.stringify(value)}`);
    if (named.length > 0) options.push(`vars: { ${named.join(", ")} }`);
    if (cssIcons === true) {
        options.push("cssIcons: true");
    } else if (cssIcons) {
        options.push(`cssIcons: ${serializeCssIconManifest(cssIcons)}`);
    }
    return `{ ${options.join(", ")} }`;
};

// Each platform's registry: the neutral one for native targets, the web one (with the target's
// theme attribute and var prefixes) for web targets.
const REGISTRY_IMPORT: Readonly<
    Record<Platform, [name: string, from: string]>
> = {
    native: ["createRegistry", "@pureform/styling"],
    web: ["createWebRegistry", "@pureform/styling-web"],
};

/** The registry index: every entry, static by default, the core's version and, on the web, the
 *  target's theme attribute and var prefixes, the theme names, and the component names as a
 *  type. A native target's index makes the neutral registry and takes neither. */
export const registryIndex = (
    entries: readonly GeneratedEntry[],
    themes: readonly string[],
    version: string,
    platform: Platform,
    themeAttribute?: string,
    vars?: CodegenVars,
    cssIcons?: boolean | CssIconManifest,
    iconsModule?: string,
): string => {
    const [create, from] = REGISTRY_IMPORT[platform];
    const usedBindings = new Set<string>([
        create,
        "version",
        "registry",
        "themes",
        ...entries.filter((entry) => !entry.lazy).map((entry) => entry.name),
    ]);
    let iconsBinding = "_pfIcons";
    let suffix = 1;
    while (usedBindings.has(iconsBinding)) {
        iconsBinding = `_pfIcons_${suffix++}`;
    }
    const imports = [
        ...entries
            .filter((entry) => !entry.lazy)
            .map(
                (entry) =>
                    `import { ${entry.exportName === entry.name ? entry.name : `${entry.exportName} as ${entry.name}`} } from ${JSON.stringify(moduleSpecifier(entry.path))};`,
            ),
        ...(platform === "native" && iconsModule
            ? [
                  `import { icons as ${iconsBinding} } from ${JSON.stringify(moduleSpecifier(iconsModule))};`,
              ]
            : []),
    ];
    const registry = entries.map((entry) => {
        if (!entry.lazy) return `        ${entry.name},`;
        const load = `import(${JSON.stringify(moduleSpecifier(entry.path))})`;
        return entry.exportName === entry.name
            ? `        ${entry.name}: { lazy: () => ${load} },`
            : `        ${entry.name}: { lazy: () => ${load}.then((module) => module.${entry.exportName}) },`;
    });
    const names = entries.map((entry) => JSON.stringify(entry.name));
    const nativeOptions = iconsModule
        ? `{ version, icons: ${iconsBinding} }`
        : "{ version }";
    return [
        `import { ${create} } from ${JSON.stringify(from)};`,
        ...(imports.length > 0 ? ["", ...imports] : []),
        "",
        "/** The core's version this registry was made with. */",
        `export const version = ${JSON.stringify(version)};`,
        "",
        `export const registry = ${create}(`,
        ...(registry.length > 0
            ? ["    {", ...registry, "    },"]
            : ["    {},"]),
        `    ${platform === "web" ? registryOptions(themeAttribute, vars, cssIcons) : nativeOptions},`,
        ");",
        "",
        `export const themes = [${themes.map((theme) => JSON.stringify(theme)).join(", ")}] as const;`,
        "",
        `export type Components = ${names.length > 0 ? names.join(" | ") : "never"};`,
        "",
    ].join("\n");
};

const union = (values: readonly string[]): string =>
    values.length > 0
        ? values.map((value) => JSON.stringify(value)).join(" | ")
        : "never";

/** The declarations augmenting `@pureform/styling`'s `ComponentRegistry` with each entry's
 *  shape, its `SpringRoleRegistry` with the spring roles, and its `TokenRegistry` with the
 *  overridable tokens. */
export const registryDeclarations = (
    entries: readonly GeneratedEntry[],
    springRoles: readonly string[] = [],
    tokens: readonly { ref: string; category: string }[] = [],
    icons: readonly string[] = [],
): string => {
    const components = entries.flatMap((entry) => {
        const { shape } = entry;
        const groups = Object.entries(shape.variants);
        return [
            `        ${key(entry.name)}: {`,
            ...(groups.length > 0
                ? [
                      "            variants: {",
                      ...groups.map(
                          ([group, values]) =>
                              `                ${key(group)}: ${union(values)};`,
                      ),
                      "            };",
                  ]
                : []),
            `            slots: ${union(shape.slots)};`,
            ...(shape.states
                ? [`            states: ${union(shape.states)};`]
                : []),
            ...(shape.tokens.length > 0
                ? [`            tokens: ${union(shape.tokens)};`]
                : []),
            ...(shape.springs && shape.springs.length > 0
                ? [`            springs: ${union(shape.springs)};`]
                : []),
            ...(shape.icons && shape.icons.length > 0
                ? [`            icons: ${union(shape.icons)};`]
                : []),
            ...(entry.lazy ? ["            lazy: true;"] : []),
            "        };",
        ];
    });
    return [
        'declare module "@pureform/styling" {',
        "    interface ComponentRegistry {",
        ...components,
        "    }",
        ...(springRoles.length > 0
            ? [
                  "    interface SpringRoleRegistry {",
                  ...springRoles.map((role) => `        ${key(role)}: true;`),
                  "    }",
              ]
            : []),
        ...(tokens.length > 0
            ? [
                  "    interface TokenRegistry {",
                  ...tokens.map(
                      ({ ref, category }) =>
                          `        ${key(ref)}: ${JSON.stringify(category)};`,
                  ),
                  "    }",
              ]
            : []),
        ...(icons.length > 0
            ? [
                  "    interface IconRegistry {",
                  ...icons.map((name) => `        ${key(name)}: true;`),
                  "    }",
              ]
            : []),
        "}",
        "",
        "export {};",
        "",
    ].join("\n");
};
