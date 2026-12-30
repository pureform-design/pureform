import {
    chmodSync,
    mkdirSync,
    mkdtempSync,
    symlinkSync,
    writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { describe, expect, it } from "vitest";

import { findUsage } from "./index";
import { scanTokenUse, scanUsage } from "./scan";

const app = (files: Record<string, string>): string => {
    const root = mkdtempSync(join(tmpdir(), "pureform-scan-"));
    for (const [path, contents] of Object.entries(files)) {
        const file = join(root, path);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, contents);
    }
    return root;
};

const scan = (files: Record<string, string>, include?: string[]) => {
    const root = app(files);
    return scanUsage({
        root,
        outDir: join(root, ".pureform"),
        ...(include ? { include } : {}),
    });
};

describe("scanUsage", () => {
    it("reads the components imported and the variant values their JSX sets", () => {
        const result = scan({
            "src/app.tsx": `
                import { Button } from "@pureform/solid-web/button";
                import { Checkbox } from "@pureform/solid-web/checkbox";
                import * as Chip from "@pureform/react-web/chip";
                export const App = () => (
                    <>
                        <Button variant="filled" size={wide ? "large" : "small"} />
                        <Button.Root variant="text" color={props.color}><Button.Label /></Button.Root>
                        <Checkbox />
                        <Chip.Chip variant={\`assist\`} density={undefined} />
                    </>
                );
            `,
        });
        expect(result.warnings).toEqual([]);
        expect(result.usage).toEqual({
            components: ["button", "checkbox", "chip", "ripple"],
            variants: {
                button: {
                    variant: ["filled", "text"],
                    size: ["large", "small"],
                    density: [],
                    secondaryIconPosition: [],
                },
                checkbox: { color: [], density: [] },
                chip: {
                    variant: ["assist"],
                    selectedColor: [],
                    density: [],
                    corner: [],
                },
            },
        });
    });

    it("keeps every value of a component rendered with props it can't see", () => {
        const result = scan({
            "src/app.tsx": `
                import { Button } from "@pureform/solid-web/button";
                import { Fab } from "@pureform/solid-web/fab";
                import { IconButton } from "@pureform/solid-web/icon-button";
                import { Dialog } from "@pureform/solid-web/dialog";
                import { Dynamic } from "@solidjs/web";
                export const App = (props) => (
                    <>
                        <Fab {...props} />
                        <Dynamic component={IconButton} />
                        <Dialog.Trigger as={Button} variant="text" />
                    </>
                );
            `,
        });
        expect(result.usage).toEqual({
            components: [
                "button",
                "dialog",
                "fab",
                "iconButton",
                "ripple",
                "scrim",
            ],
            variants: {},
        });
    });

    it("maps a prop to the group it sets, and draws every entry a component draws", () => {
        const result = scan({
            "src/app.tsx": `
                import { Text } from "@pureform/solid-web/text";
                import { Select } from "@pureform/solid-web/select";
                export const App = () => (
                    <>
                        <Text textStyle="bodyMedium" />
                        <Select focusColor="secondary" variant="filled" leadingIcon={<i />} />
                    </>
                );
            `,
        });
        expect(result.usage).toEqual({
            components: ["menu", "ripple", "select", "separator", "text"],
            variants: {
                menu: { selectedColor: ["secondary"], density: [] },
                select: {
                    variant: ["filled"],
                    focusColor: ["secondary"],
                    density: [],
                },
                text: { style: ["bodyMedium"] },
            },
        });
    });

    it("reads the registry hooks' names and selections", () => {
        const result = scan({
            "src/app.tsx": `
                import { useClasses, useClassFactory } from "@pureform/solid-web";
                import * as pf from "@pureform/react-web";
                import { useComponent } from "@pureform/solid-web";
                import { avatarAnatomy } from "@pureform/anatomy";
                const a = useClasses("card", () => ({ variant: "elevated", tokens: {} }));
                const b = pf.useClasses("text", { style: props.style });
                const c = useClassFactory("fab");
                const d = useClasses("media", () => {
                    return { aspect: "landscape" } as const;
                });
                const e = useClasses("switchControl", () => ({ ...rest }));
                const f = useComponent(avatarAnatomy, { selection: () => ({ size: "large" }) });
            `,
        });
        expect(result.usage).toEqual({
            components: [
                "avatar",
                "card",
                "fab",
                "media",
                "switchControl",
                "text",
            ],
            variants: {
                avatar: { size: ["large"], "*": [] },
                card: { variant: ["elevated"], "*": [] },
                media: { aspect: ["landscape"], "*": [] },
                text: { style: ["*"], "*": [] },
            },
        });
    });

    it("adds the values the provider's defaults set, and keeps every value when it can't read them", () => {
        const files = (defaults: string) => ({
            "src/app.tsx": `
                import { PureformProvider } from "@pureform/solid-web";
                import { Button } from "@pureform/solid-web/button";
                export const App = () => (
                    <PureformProvider registry={registry} defaults={${defaults}}>
                        <Button />
                    </PureformProvider>
                );
            `,
        });
        expect(
            scan(
                files(
                    `{ button: { variant: "tonal" }, chip: { variant: "x" } }`,
                ),
            ).usage,
        ).toEqual({
            components: ["button", "ripple"],
            variants: {
                button: {
                    variant: ["tonal"],
                    color: [],
                    size: [],
                    density: [],
                    secondaryIconPosition: [],
                },
            },
        });
        expect(scan(files("defaults")).usage).toEqual({
            components: ["button", "ripple"],
            variants: {},
        });
    });

    it("drops the ripple only when every provider and component passes an indication with no layer", () => {
        const files = (provider: string, button = "") => ({
            "src/app.tsx": `
                import { PureformProvider, noIndication, materialIndication, defineIndication, useIndication } from "@pureform/solid-web";
                import { Button } from "@pureform/solid-web/button";
                export const App = () => (
                    <PureformProvider registry={registry} ${provider}>
                        <Button ${button} />
                    </PureformProvider>
                );
            `,
        });
        const components = (provider: string, button?: string) =>
            scan(files(provider, button)).usage?.components;
        expect(components("indication={noIndication}")).toEqual(["button"]);
        expect(
            components("indication={materialIndication({ ripple: false })}"),
        ).toEqual(["button"]);
        expect(
            components(
                'indication={defineIndication({ name: "flat", tokens: {} })}',
            ),
        ).toEqual(["button"]);
        expect(
            components('indication={{ name: "flat", layer: false }}'),
        ).toEqual(["button"]);
        expect(components("")).toEqual(["button", "ripple"]);
        expect(components("indication={materialIndication()}")).toEqual([
            "button",
            "ripple",
        ]);
        expect(
            components(
                'indication={defineIndication({ name: "ink", layer: true })}',
            ),
        ).toEqual(["button", "ripple"]);
        expect(components("indication={props.indication}")).toEqual([
            "button",
            "ripple",
        ]);
        expect(
            components(
                "indication={noIndication}",
                "indication={materialIndication()}",
            ),
        ).toEqual(["button", "ripple"]);
        expect(
            components(
                "indication={noIndication}",
                "indication={noIndication}",
            ),
        ).toEqual(["button"]);
    });

    it("keeps the ripple for an app's own surface or anatomy that shows indication", () => {
        expect(
            scan({
                "src/app.tsx": `
                    import { useIndication } from "@pureform/react-web";
                    const surface = useIndication(source);
                `,
            }).usage?.components,
        ).toEqual(["ripple"]);
        expect(
            scan({
                "src/app.tsx": `
                    import { useComponent } from "@pureform/solid-web";
                    import { chipAnatomy } from "@pureform/anatomy";
                    const scope = useComponent(chipAnatomy, { selection: () => ({}) });
                `,
            }).usage?.components,
        ).toEqual(["chip", "ripple"]);
    });

    it("reads the registry imported from the output folder", () => {
        const result = scan({
            "src/app.tsx": `
                import { registry } from "../.pureform";
                import { registry as again } from "virtual:pureform/registry";
                registry.entry("ripple");
                again.preload("scrim");
                export const names = registry.names;
            `,
            "src/direct.ts": `import { snackbar } from "../.pureform/web/snackbar";`,
        });
        expect(result.usage).toEqual({
            components: ["ripple", "scrim", "snackbar"],
            variants: {},
        });
    });

    it("follows relative imports out of the folders it scans, and skips tests, the generated registry, and dependencies", () => {
        const result = scan(
            {
                "src/app.tsx": `import "../shared/ui"; import "./missing";`,
                "src/app.spec.tsx": `import { Button } from "@pureform/solid-web/button";`,
                "shared/ui.tsx": `import { Chip } from "@pureform/solid-web/chip"; <Chip />;`,
                "other/unused.tsx": `import { Fab } from "@pureform/solid-web/fab";`,
                "src/node_modules/x/index.ts": `import { Tabs } from "@pureform/solid-web/tabs";`,
                ".pureform/index.ts": `import { Text } from "@pureform/solid-web/text";`,
            },
            ["src"],
        );
        expect(result.usage?.components).toEqual(["chip", "ripple"]);
        expect(
            result.files
                .map((file) => file.split("/").slice(-2).join("/"))
                .sort(),
        ).toEqual(["shared/ui.tsx", "src/app.tsx"]);
    });

    it("ignores type-only imports and the bindings' internals", () => {
        const result = scan({
            "src/app.ts": `
                import type { ButtonProps } from "@pureform/solid-web/button";
                import { type ChipProps } from "@pureform/solid-web/chip";
                import { normalizeSolidProps } from "@pureform/solid-web/internal/props";
                const a: typeof Fab = 1;
            `,
        });
        expect(result.usage).toEqual({ components: [], variants: {} });
    });

    it.each([
        [
            "a hook's name it can't read",
            `import { useClasses } from "@pureform/solid-web"; useClasses(name);`,
            "calls useClasses with a component name the scan can't read",
        ],
        [
            "a factory hook's name it can't read",
            `import { useClassFactory } from "@pureform/react-web"; useClassFactory(\`\${x}\`);`,
            "calls useClassFactory with a component name",
        ],
        [
            "the registry read by a name it can't read",
            `import { registry } from "../.pureform"; registry.names.map((n) => registry.entry(n));`,
            "reads the registry with a component name the scan can't read",
        ],
        [
            "the registry hooks re-exported",
            `export { useClasses } from "@pureform/solid-web";`,
            "re-exports @pureform/solid-web's registry hooks",
        ],
        [
            "a component it doesn't know",
            `import { Hologram } from "@pureform/solid-web/hologram";`,
            "imports @pureform/solid-web/hologram, which pruning doesn't know",
        ],
        [
            "an anatomy it can't name",
            `import { useComponent } from "@pureform/solid-web"; useComponent(mine, {});`,
            "calls useComponent with an anatomy the scan can't name",
        ],
        ["a file that doesn't parse", `const = ;`, "doesn't parse"],
    ])("keeps everything on %s", (_, source, warning) => {
        const result = scan({ "src/app.tsx": source });
        expect(result.usage).toBeUndefined();
        expect(result.warnings.join("\n")).toContain(warning);
    });
});

describe("conditional built-in component usage", () => {
    it("gates table checkbox on selectionMode or SelectionCell while keeping ripple", () => {
        const plain = scan({
            "src/app.tsx": `
                import { Table } from "@pureform/solid-web/table";
                export const App = () => <Table columns={[]} data={[]} />;
            `,
        });
        expect(plain.usage?.components).toEqual(["dataTable", "ripple"]);

        const none = scan({
            "src/app.tsx": `
                import { Table } from "@pureform/solid-web/table";
                export const App = () => <Table columns={[]} data={[]} selectionMode="none" />;
            `,
        });
        expect(none.usage?.components).toEqual(["dataTable", "ripple"]);

        const multi = scan({
            "src/app.tsx": `
                import { Table } from "@pureform/solid-web/table";
                export const App = () => <Table columns={[]} data={[]} selectionMode="multiple" />;
            `,
        });
        expect(multi.usage?.components).toEqual([
            "checkbox",
            "dataTable",
            "ripple",
        ]);

        const compound = scan({
            "src/app.tsx": `
                import { Table } from "@pureform/react-web/table";
                export const App = () => <Table.Root><Table.SelectionCell /></Table.Root>;
            `,
        });
        expect(compound.usage?.components).toEqual([
            "checkbox",
            "dataTable",
            "ripple",
        ]);
    });

    it("gates app-bar searchBar on searchBarProps", () => {
        const plain = scan({
            "src/app.tsx": `
                import { AppBar } from "@pureform/solid-web/app-bar";
                export const App = () => <AppBar title="Home" />;
            `,
        });
        expect(plain.usage?.components).toEqual(["appBar"]);

        const withSearch = scan({
            "src/app.tsx": `
                import { AppBar } from "@pureform/react-native/app-bar";
                export const App = () => <AppBar title="Home" searchBarProps={{ placeholder: "Search" }} />;
            `,
        });
        expect(withSearch.usage?.components).toEqual(["appBar", "searchBar"]);
    });

    it("gates bottom-sheet scrim on modal !== false on root without sibling parts falsely triggering it", () => {
        const nonModal = scan({
            "src/app.tsx": `
                import { BottomSheet } from "@pureform/solid-web/bottom-sheet";
                export const App = () => (
                    <BottomSheet.Root modal={false}>
                        <BottomSheet.Content>Body</BottomSheet.Content>
                    </BottomSheet.Root>
                );
            `,
        });
        expect(nonModal.usage?.components).toEqual([
            "bottomSheet",
            "dragHandle",
        ]);

        const defaultModal = scan({
            "src/app.tsx": `
                import { BottomSheet } from "@pureform/solid-web/bottom-sheet";
                export const App = () => <BottomSheet>Body</BottomSheet>;
            `,
        });
        expect(defaultModal.usage?.components).toEqual([
            "bottomSheet",
            "dragHandle",
            "scrim",
        ]);

        const withBackdropAndTrigger = scan({
            "src/app.tsx": `
                import { BottomSheet } from "@pureform/react-web/bottom-sheet";
                export const App = () => (
                    <BottomSheet.Root modal={false} trigger={<span />}>
                        <BottomSheet.Backdrop />
                    </BottomSheet.Root>
                );
            `,
        });
        expect(withBackdropAndTrigger.usage?.components).toEqual([
            "bottomSheet",
            "button",
            "dragHandle",
            "ripple",
            "scrim",
        ]);

        const ternaryUndefinedModal = scan({
            "src/app.tsx": `
                import { BottomSheet } from "@pureform/solid-web/bottom-sheet";
                export const App = (props: { inline: boolean }) => (
                    <BottomSheet modal={props.inline ? false : undefined}>Body</BottomSheet>
                );
            `,
        });
        expect(ternaryUndefinedModal.usage?.components).toEqual([
            "bottomSheet",
            "dragHandle",
            "scrim",
        ]);

        // String literal `"false"` is truthy and !== false, so it must NOT prune scrim.
        const stringFalseModal = scan({
            "src/app.tsx": `
                import { BottomSheet } from "@pureform/solid-web/bottom-sheet";
                export const App = () => (
                    <BottomSheet modal={"false" as any}>Body</BottomSheet>
                );
            `,
        });
        expect(stringFalseModal.usage?.components).toEqual([
            "bottomSheet",
            "dragHandle",
            "scrim",
        ]);
    });

    it("gates tabs transitions and dialog trigger across web and react-native", () => {
        const tabsPlain = scan({
            "src/app.tsx": `
                import { Tabs } from "@pureform/react-native/tabs";
                export const App = () => <Tabs items={[]} />;
            `,
        });
        expect(tabsPlain.usage?.components).toEqual([
            "badge",
            "ripple",
            "tabs",
        ]);

        const tabsWithTransition = scan({
            "src/app.tsx": `
                import { Tabs } from "@pureform/solid-web/tabs";
                export const App = () => <Tabs items={[]} transition="sharedAxis" />;
            `,
        });
        expect(tabsWithTransition.usage?.components).toEqual([
            "badge",
            "horizontalSharedAxis",
            "ripple",
            "tabs",
        ]);

        const dialogPlain = scan({
            "src/app.tsx": `
                import { Dialog } from "@pureform/solid-web/dialog";
                export const App = () => <Dialog open title="Hi">Body</Dialog>;
            `,
        });
        expect(dialogPlain.usage?.components).toEqual(["dialog", "scrim"]);

        const dialogWithTrigger = scan({
            "src/app.tsx": `
                import { Dialog } from "@pureform/solid-web/dialog";
                export const App = () => <Dialog trigger="Open" title="Hi">Body</Dialog>;
            `,
        });
        expect(dialogWithTrigger.usage?.components).toEqual([
            "button",
            "dialog",
            "ripple",
            "scrim",
        ]);
    });

    it("widens to all conditional entries on spread, dynamic prop, or non-JSX value reference", () => {
        const spread = scan({
            "src/app.tsx": `
                import { Table } from "@pureform/solid-web/table";
                export const App = (props: any) => <Table {...props} />;
            `,
        });
        expect(spread.usage?.components).toEqual([
            "checkbox",
            "dataTable",
            "ripple",
        ]);

        const dynamicProp = scan({
            "src/app.tsx": `
                import { Table } from "@pureform/solid-web/table";
                export const App = (props: { mode: "none" | "multiple" }) => (
                    <Table selectionMode={props.mode} />
                );
            `,
        });
        expect(dynamicProp.usage?.components).toEqual([
            "checkbox",
            "dataTable",
            "ripple",
        ]);

        const valueRef = scan({
            "src/app.tsx": `
                import { Table } from "@pureform/solid-web/table";
                export const App = () => [Table];
            `,
        });
        expect(valueRef.usage?.components).toEqual([
            "checkbox",
            "dataTable",
            "ripple",
        ]);
    });

    it("tracks usePureform().registry and Solid useRegistry() accessors without bailing on non-registry fields", () => {
        const reactLiteral = scan({
            "src/app.tsx": `
                import { usePureform } from "@pureform/react-web";
                export const App = () => {
                    const { registry, dir } = usePureform();
                    registry.entry("docsLayout");
                    return <div>{dir}</div>;
                };
            `,
        });
        expect(reactLiteral.warnings).toEqual([]);
        expect(reactLiteral.usage?.components).toEqual(["docsLayout"]);

        const solidLiteral = scan({
            "src/app.tsx": `
                import { usePureform, useRegistry } from "@pureform/solid-web";
                export const App = () => {
                    const state = usePureform();
                    state().registry.entry("docsSidebar");
                    const reg = useRegistry();
                    reg().preload("docsToc");
                    return <div>{state().theme}</div>;
                };
            `,
        });
        expect(solidLiteral.warnings).toEqual([]);
        expect(solidLiteral.usage?.components).toEqual([
            "docsSidebar",
            "docsToc",
        ]);

        const nonRegistryOnly = scan({
            "src/app.tsx": `
                import { usePureform } from "@pureform/react-web";
                import { usePureform as useSolidPureform } from "@pureform/solid-web";
                export const ReactView = () => {
                    const { theme, dir, motion, defaults } = usePureform();
                    return <div>{theme}{dir}{motion}{String(defaults)}</div>;
                };
                export const SolidView = () => {
                    const state = useSolidPureform();
                    return <div>{state().dir}{state().motion}</div>;
                };
                export const OtherComponent = (state: { value: number }) => {
                    const [count] = [state.value];
                    return <span>{count}</span>;
                };
                export const AnotherComponent = () => {
                    const state = () => 42;
                    return <span>{state()}</span>;
                };
                export const ShadowedInsideBlock = (items: number[]) => {
                    const state = usePureform();
                    const theme = state.theme;
                    if (theme === "dark") {
                        const state = { count: 1 };
                        const copy = state;
                        console.log(copy);
                    }
                    for (const state of items) {
                        console.log(state);
                    }
                    try {
                        throw new Error();
                    } catch (state) {
                        console.log(state);
                    }
                    class Store {
                        state = 1;
                    }
                    return <div>{theme}{new Store().state}</div>;
                };
            `,
        });
        expect(nonRegistryOnly.warnings).toEqual([]);
        expect(nonRegistryOnly.usage?.components).toEqual([]);
    });

    it.each([
        [
            "React usePureform().registry passed to a helper",
            `
                import { usePureform } from "@pureform/react-web";
                declare function lookupStaticEntry(r: unknown, n: string): unknown;
                export const useDocs = (name: string) => {
                    const { registry } = usePureform();
                    return lookupStaticEntry(registry, name);
                };
            `,
            "passes or reads the registry",
        ],
        [
            "Solid state().registry passed to a helper",
            `
                import { usePureform } from "@pureform/solid-web";
                declare function lookupStaticEntry(r: unknown, n: string): unknown;
                export const useDocs = (name: string) => {
                    const state = usePureform();
                    return lookupStaticEntry(state().registry, name);
                };
            `,
            "passes or reads the registry",
        ],
        [
            "Solid destructured { registry } = state() passed to a helper",
            `
                import { usePureform } from "@pureform/solid-web";
                declare function lookupStaticEntry(r: unknown, n: string): unknown;
                export const useDocs = (name: string) => {
                    const state = usePureform();
                    const { registry } = state();
                    return lookupStaticEntry(registry, name);
                };
            `,
            "passes or reads the registry",
        ],
        [
            "inline usePureform().registry.entry(dynamic)",
            `
                import { usePureform } from "@pureform/react-web";
                export const useDocs = (name: string) => usePureform().registry.entry(name);
            `,
            "reads the registry with a component name the scan can't read",
        ],
        [
            "usePureform() state escaping to a helper",
            `
                import { usePureform } from "@pureform/solid-web";
                declare function helper(s: unknown): unknown;
                export const App = () => {
                    const state = usePureform();
                    return helper(state());
                };
            `,
            "usePureform()",
        ],
        [
            "usePureform() rest destructuring capturing registry",
            `
                import { usePureform } from "@pureform/react-web";
                export const App = () => {
                    const { dir, ...rest } = usePureform();
                    return [dir, rest];
                };
            `,
            "usePureform()",
        ],
        [
            "useRegistry() passed to a helper",
            `
                import { useRegistry } from "@pureform/react-web";
                declare function lookup(r: unknown, n: string): unknown;
                export const App = (n: string) => lookup(useRegistry(), n);
            `,
            "passes or reads the registry",
        ],
        [
            "Solid useRegistry() accessor result passed to a helper",
            `
                import { useRegistry } from "@pureform/solid-web";
                declare function lookup(r: unknown, n: string): unknown;
                export const App = (n: string) => {
                    const reg = useRegistry();
                    return lookup(reg(), n);
                };
            `,
            "passes or reads the registry",
        ],
        [
            "imported registry passed to a helper",
            `
                import { registry } from "../.pureform";
                declare function lookup(r: unknown, n: string): unknown;
                export const read = (n: string) => lookup(registry, n);
            `,
            "passes or reads the registry",
        ],
        [
            "registry.entry detached as a function value",
            `
                import { registry } from "../.pureform";
                const fn = registry.entry;
                export const read = (n: string) => fn(n);
            `,
            "passes or reads the registry",
        ],
        [
            "re-exporting registry from the generated output",
            `export { registry } from "../.pureform";`,
            "re-exports the generated registry",
        ],
        [
            "re-exporting usePureform or useRegistry",
            `export { usePureform } from "@pureform/react-web";`,
            "re-exports @pureform/react-web's registry hooks",
        ],
        [
            "passing useClasses as a value instead of calling it",
            `
                import { useClasses } from "@pureform/react-web";
                declare function run(fn: unknown): unknown;
                export const App = () => run(useClasses);
            `,
            "passes or reads a registry hook",
        ],
        [
            "exporting a local const alias of registry",
            `
                import { registry } from "../.pureform";
                export const r = registry;
            `,
            "passes or reads the registry",
        ],
        [
            "a function declared before a const registry alias reading it dynamically",
            `
                import { registry } from "../.pureform";
                export function lookup(name: string) {
                    return reg.entry(name);
                }
                const reg = registry;
            `,
            "reads the registry with a component name the scan can't read",
        ],
        [
            "a registry alias inside a switch case read dynamically",
            `
                import { registry } from "../.pureform";
                export function pick(mode: number, name: string) {
                    switch (mode) {
                        case 1:
                            const reg = registry;
                            return reg.entry(name);
                    }
                }
            `,
            "reads the registry with a component name the scan can't read",
        ],
        [
            "a var alias of registry inside a nested block",
            `
                import { registry } from "../.pureform";
                export function pick(cond: boolean, name: string) {
                    if (cond) {
                        var reg = registry;
                    }
                    return reg!.entry(name);
                }
            `,
            "passes or reads the registry",
        ],
    ])("bails when %s", (_label, source, message) => {
        const result = scan({ "src/app.tsx": source });
        expect(result.usage).toBeUndefined();
        expect(result.warnings.join("\n")).toContain(message);
    });

    it("guards Object.prototype names on external symbol lookups", () => {
        const root = app({
            "node_modules/@acme/ui/package.json": JSON.stringify({
                name: "@acme/ui",
                exports: {
                    ".": "./index.js",
                    "./pureform.usage.json": "./pureform.usage.json",
                },
            }),
            "node_modules/@acme/ui/index.js": "export {};",
            "node_modules/@acme/ui/pureform.usage.json": JSON.stringify({
                schemaVersion: 1,
                exports: {
                    ".": {
                        components: ["badge", "text"],
                        symbols: {
                            Card: {
                                always: { components: ["text"] },
                                full: { components: ["text"] },
                            },
                        },
                    },
                },
            }),
            "src/app.tsx": `
                import { toString } from "@acme/ui";
                import * as UI from "@acme/ui";
                export const App = () => (
                    <>
                        <toString />
                        <UI.constructor />
                    </>
                );
            `,
        });
        const result = findUsage(root, join(root, ".pureform"), {});
        expect([...result.usage!.components].sort()).toEqual(["badge", "text"]);
    });

    it("treats nested JSX children as call-site children prop for external symbols", () => {
        const manifest = JSON.stringify({
            schemaVersion: 1,
            exports: {
                ".": {
                    components: ["icon", "text"],
                    symbols: {
                        Panel: {
                            always: { components: ["text"] },
                            when: [
                                {
                                    when: { kind: "truthy", prop: "children" },
                                    use: { components: ["icon"] },
                                },
                            ],
                            full: { components: ["icon", "text"] },
                        },
                    },
                },
            },
        });
        const pkg = JSON.stringify({
            name: "@acme/ui",
            exports: {
                ".": "./index.js",
                "./pureform.usage.json": "./pureform.usage.json",
            },
        });

        const withTextRoot = app({
            "node_modules/@acme/ui/package.json": pkg,
            "node_modules/@acme/ui/index.js": "export {};",
            "node_modules/@acme/ui/pureform.usage.json": manifest,
            "src/app.tsx": `
                import { Panel } from "@acme/ui";
                export const App = () => <Panel children={false}>hello</Panel>;
            `,
        });
        const withTextChild = findUsage(
            withTextRoot,
            join(withTextRoot, ".pureform"),
            {},
        );
        expect([...withTextChild.usage!.components].sort()).toEqual([
            "icon",
            "text",
        ]);

        const inlineSpacesRoot = app({
            "node_modules/@acme/ui/package.json": pkg,
            "node_modules/@acme/ui/index.js": "export {};",
            "node_modules/@acme/ui/pureform.usage.json": manifest,
            "src/app.tsx": `
                import { Panel } from "@acme/ui";
                export const App = () => <Panel>   </Panel>;
            `,
        });
        const inlineSpaces = findUsage(
            inlineSpacesRoot,
            join(inlineSpacesRoot, ".pureform"),
            {},
        );
        expect([...inlineSpaces.usage!.components].sort()).toEqual([
            "icon",
            "text",
        ]);

        const multilineWhitespaceRoot = app({
            "node_modules/@acme/ui/package.json": pkg,
            "node_modules/@acme/ui/index.js": "export {};",
            "node_modules/@acme/ui/pureform.usage.json": manifest,
            "src/app.tsx": `
                import { Panel } from "@acme/ui";
                export const App = () => (
                    <Panel>
                        
                    </Panel>
                );
            `,
        });
        const multilineWhitespace = findUsage(
            multilineWhitespaceRoot,
            join(multilineWhitespaceRoot, ".pureform"),
            {},
        );
        expect([...multilineWhitespace.usage!.components].sort()).toEqual([
            "text",
        ]);

        // Multiline JSX text normalizes to "hello" for equals(children, ["hello"])
        const eqManifest = JSON.stringify({
            schemaVersion: 1,
            exports: {
                ".": {
                    components: ["icon", "text"],
                    symbols: {
                        Panel: {
                            always: { components: ["text"] },
                            when: [
                                {
                                    when: {
                                        kind: "equals",
                                        prop: "children",
                                        values: ["hello"],
                                    },
                                    use: { components: ["icon"] },
                                },
                            ],
                            full: { components: ["icon", "text"] },
                        },
                    },
                },
            },
        });
        const multilineTextRoot = app({
            "node_modules/@acme/ui/package.json": pkg,
            "node_modules/@acme/ui/index.js": "export {};",
            "node_modules/@acme/ui/pureform.usage.json": eqManifest,
            "src/app.tsx": `
                import { Panel } from "@acme/ui";
                export const App = () => (
                    <Panel>
                        hello
                    </Panel>
                );
            `,
        });
        const multilineText = findUsage(
            multilineTextRoot,
            join(multilineTextRoot, ".pureform"),
            {},
        );
        expect([...multilineText.usage!.components].sort()).toEqual([
            "icon",
            "text",
        ]);
    });

    it("resets exactFalse and exactFalsy when duplicate JSX attributes override earlier ones", () => {
        const builtin = scan({
            "src/app.tsx": `
                import { BottomSheet } from "@pureform/solid-web/bottom-sheet";
                export const App = () => <BottomSheet modal={false} modal />;
            `,
        });
        expect(builtin.usage!.components).toContain("scrim");

        const externalRoot = app({
            "node_modules/@acme/ui/package.json": JSON.stringify({
                name: "@acme/ui",
                exports: {
                    ".": "./index.js",
                    "./pureform.usage.json": "./pureform.usage.json",
                },
            }),
            "node_modules/@acme/ui/index.js": "export {};",
            "node_modules/@acme/ui/pureform.usage.json": JSON.stringify({
                schemaVersion: 1,
                exports: {
                    ".": {
                        components: ["icon", "text"],
                        symbols: {
                            Notice: {
                                always: { components: ["text"] },
                                when: [
                                    {
                                        when: {
                                            kind: "notFalse",
                                            prop: "confirm",
                                        },
                                        use: { components: ["icon"] },
                                    },
                                ],
                                full: { components: ["icon", "text"] },
                            },
                        },
                    },
                },
            }),
            "src/app.tsx": `
                import { Notice } from "@acme/ui";
                export const App = () => <Notice confirm={false} confirm />;
            `,
        });
        const external = findUsage(
            externalRoot,
            join(externalRoot, ".pureform"),
            {},
        );
        expect([...external.usage!.components].sort()).toEqual([
            "icon",
            "text",
        ]);
    });
});

describe("scanTokenUse", () => {
    const use = (files: Record<string, string>) => {
        const root = app(files);
        const outDir = join(root, ".pureform");
        return scanTokenUse({ root, outDir }, [
            ...scanUsage({ root, outDir }).files,
        ]);
    };

    it("reads the custom properties scripts, styles, and markup use", () => {
        const found = use({
            "src/app.tsx": `export const a = { color: "var(--colors-brand)" };`,
            "src/app.css": `.x { margin: var(--spacing-4); --local: 1; }`,
            "index.html": `<div class="bg-[--colors-surface]"></div>`,
        });
        expect(found.vars).toEqual(
            expect.arrayContaining([
                "colors-brand",
                "spacing-4",
                "colors-surface",
            ]),
        );
        expect(found.runtimeTheme).toBe(false);
    });

    it("reads styles and markup outside the script include", () => {
        const root = app({
            "src/app.ts": `export {};`,
            "index.html": `<div style="color: var(--colors-brand)"></div>`,
        });
        const outDir = join(root, ".pureform");
        const found = scanTokenUse({ root, outDir, include: ["src"] }, []);
        expect(found.vars).toContain("colors-brand");
    });

    it("walks a symlink back to the root once", () => {
        const root = app({ "src/app.ts": `export {};`, "a.css": `a{}` });
        symlinkSync(root, join(root, "loop1"));
        symlinkSync(root, join(root, "loop2"));
        const found = scanTokenUse(
            { root, outDir: join(root, ".pureform"), include: ["src"] },
            [],
        );
        expect(found.unreadable).toBeUndefined();
    });

    it("still reads a folder a skipped path linked to first", () => {
        const root = app({
            "src/app.css": `a { color: var(--colors-brand); }`,
        });
        mkdirSync(join(root, "__tests__"));
        symlinkSync(join(root, "src"), join(root, "__tests__/alias"));
        const found = scanTokenUse(
            { root, outDir: join(root, ".pureform") },
            [],
        );
        expect(found.vars).toContain("colors-brand");
    });

    it("reports an unreadable folder instead of throwing", () => {
        const root = app({ "src/app.ts": `export {};`, "locked/a.css": `a{}` });
        chmodSync(join(root, "locked"), 0o000);
        try {
            const found = scanTokenUse(
                { root, outDir: join(root, ".pureform"), include: ["src"] },
                [],
            );
            // Skipped when the tests run as a user who can read anything.
            expect(found.unreadable ?? "locked").toContain("locked");
        } finally {
            chmodSync(join(root, "locked"), 0o755);
        }
    });

    it("flags custom properties built at runtime", () => {
        for (const source of [
            "el.style.getPropertyValue(`--${name}`)",
            "el.style.getPropertyValue(`--spacing-${name}`)",
            `getComputedStyle(el).getPropertyValue("--" + name)`,
        ]) {
            expect(use({ "src/a.ts": source }).dynamic, source).toBe(true);
        }
        expect(
            use({ "src/a.ts": `const x = "var(--colors-a)";` }).dynamic,
        ).toBe(false);
    });

    it("sees an app that uses runtime themes", () => {
        expect(
            use({
                "src/app.ts": `import { themeScope } from "@pureform/styling-web";`,
            }).runtimeTheme,
        ).toBe(true);
    });
});
