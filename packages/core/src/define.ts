// Spec and config builders, exported from the `@pureform/core` root.
//
// Component specs are the only AST construct you would otherwise hand-write with a literal
// `kind`. These builders inject it and return the typed discriminated spec. They are named for
// what they build, a component (name plus tokens plus recipe) rather than just the `recipe`
// sub-field, and the Panda adapter lowers them to `defineRecipe` / `defineSlotRecipe`.

import { unitless } from "./ast";
import type { NumericScalarNode, StyleMap } from "./ast";
import type { IconValue } from "./ast";
import { validateConfig } from "./path";
import type {
    ComponentIconEntry,
    ComponentSpec,
    CoreConfig,
    DynamicUtilityDef,
    IconDeclaration,
    Metadata,
    SlottedComponentSpec,
    StaticUtilityDef,
    Token,
    WithMeta,
} from "./types";

/** Single-slot component (name plus tokens plus recipe); the Panda adapter emits a
 *  `defineRecipe`. Injects `kind: "component"`. */
export const defineComponent = (
    spec: Omit<ComponentSpec, "kind">,
): ComponentSpec => ({ kind: "component", ...spec });

/** Multi-slot component; the Panda adapter emits a `defineSlotRecipe`. Injects
 *  `kind: "slotComponent"`. */
export const defineSlotComponent = <const S extends string>(
    spec: Omit<
        SlottedComponentSpec,
        "kind" | "slots" | "structure" | "icons"
    > & {
        slots: S[];
        /** How the slots nest; keys and children must be declared slots. */
        structure?: { [K in NoInfer<S>]?: NoInfer<S>[] };
        /** Icons this component renders by role name; optional `slot` must be a declared slot. */
        icons?: Record<string, ComponentIconEntry<NoInfer<S>>>;
    },
): SlottedComponentSpec =>
    ({ kind: "slotComponent", ...spec }) as SlottedComponentSpec;

/** Fixed named-step utility (lowering to a Panda enum `utilities`). Injects `kind: "static"`. */
export const defineStaticUtility = <
    const V extends Record<string, StyleMap> = Record<string, StyleMap>,
>(
    def: Omit<StaticUtilityDef, "kind" | "values"> & { values: V },
): Omit<StaticUtilityDef, "values"> & { values: V } => ({
    kind: "static",
    ...def,
});

/** Value-parameterized utility (lowering to a Panda function `utilities`). Injects
 *  `kind: "dynamic"`. Reference the call-site value in `template` through `arg()` or
 *  `arg(key)`. */
export const defineDynamicUtility = (
    def: Omit<DynamicUtilityDef, "kind">,
): DynamicUtilityDef => ({ kind: "dynamic", ...def });

/** Identity and validation entry point for a whole config. Runs a hard-error pass: every
 *  `alias` path must resolve (else a path-not-found error naming the nearest ancestor), the
 *  alias graph must be acyclic (else a cycle error listing the chain), and every `apply` must
 *  name a defined utility (and a valid scale key for a scaled dynamic utility). It fails fast
 *  at author time and returns the config unchanged when valid. */
export const defineConfig = (config: CoreConfig): CoreConfig => {
    validateConfig(config);
    return config;
};

/** Deep-merge a base config with overrides, later wins. Plain record tiers (`tokens`,
 *  `semanticTokens`, `components`) merge by key. A value node, a `meta(...)` envelope, and an
 *  array all replace wholesale, since a node is atomic: merging a `dynamic` over an `alias`
 *  field by field would produce a malformed node, so the later one wins outright. */
export const mergeConfigs = (
    base: CoreConfig,
    ...overrides: Partial<CoreConfig>[]
): CoreConfig =>
    overrides.reduce<CoreConfig>(
        (acc, o) =>
            mergeRecords(
                acc as unknown as Record<string, unknown>,
                o as Record<string, unknown>,
            ) as unknown as CoreConfig,
        base,
    );

const isPlainRecord = (v: unknown): v is Record<string, unknown> =>
    v !== null && typeof v === "object" && !Array.isArray(v);

// A node is atomic for merge purposes if it carries a `type` discriminant (a ValueNode or
// IconValue), a `$value` sentinel (a metadata envelope), or a `kind` discriminant (a component
// spec). Inside an `icons` dictionary, individual `IconDeclaration` entries (`{ value, ... }`)
// are also atomic, whereas the dictionary itself merges by key even if it contains an icon named
// `value`.
const isIconValueObject = (v: unknown): boolean =>
    isPlainRecord(v) && (v.type === "icon" || v.type === "iconRef");

const isAtomic = (v: Record<string, unknown>, inIconsDict: boolean): boolean =>
    typeof v.type === "string" ||
    "$value" in v ||
    typeof v.kind === "string" ||
    (inIconsDict && Object.hasOwn(v, "value") && isIconValueObject(v.value));

const mergeValue = (a: unknown, b: unknown, inIconsDict = false): unknown => {
    if (b === undefined) return a;
    if (
        isPlainRecord(a) &&
        isPlainRecord(b) &&
        !isAtomic(a, inIconsDict) &&
        !isAtomic(b, inIconsDict)
    ) {
        return mergeRecords(a, b, inIconsDict);
    }
    // Arrays, nodes, envelopes, specs, and scalars: the later value replaces.
    return b;
};

const mergeRecords = (
    a: Record<string, unknown>,
    b: Record<string, unknown>,
    inIconsDict = false,
): Record<string, unknown> => {
    const out: Record<string, unknown> = { ...a };
    for (const [key, value] of Object.entries(b)) {
        if (
            !inIconsDict &&
            key === "icons" &&
            Object.hasOwn(out, key) &&
            isPlainRecord(out[key]) &&
            isPlainRecord(value)
        ) {
            out[key] = mergeRecords(out[key], value, true);
        } else {
            out[key] = Object.hasOwn(out, key)
                ? mergeValue(out[key], value, inIconsDict)
                : value;
        }
    }
    return out;
};

/** Annotate a token value with metadata, for example
 *  `meta(oklch(...), { description: "Brand", deprecated: "use brand" })`. Produces a `WithMeta`
 *  envelope (`{ $value, $meta }`); leaving a value bare is the un-annotated shorthand. */
export const meta = <T>(value: T, m: Metadata): WithMeta<T> => ({
    $value: value,
    $meta: m,
});

/** Read a token entry's value node, whether bare or metadata-wrapped. The adapter resolver and
 *  `getByPath` call this so metadata is transparent to value resolution. */
export const tokenValue = <T>(t: Token<T>): T =>
    t !== null && typeof t === "object" && "$value" in t
        ? (t as WithMeta<T>).$value
        : (t as T);

/** Normalize a component icon entry (bare `IconValue`, `IconDeclaration`, or either wrapped in
 *  `meta(...)`) into an `IconDeclaration`. */
export const iconDeclaration = <S extends string = string>(
    entry: ComponentIconEntry<S>,
): IconDeclaration<S> => {
    const raw = tokenValue(entry);
    return "type" in raw ? { value: raw as IconValue } : raw;
};

/** Build an ordered stacking scale for `CoreConfig.zIndices`: an array of layer names in
 *  ascending order becomes `{ name: unitless(z) }`, spaced by `step` (default 100) from `base`
 *  (default 0). Authors declare relative order, never magic numbers; spread or override
 *  individual entries afterward for one-offs. Referenced through `alias("zIndices", <name>)`.
 *  For example `stack(["base", "dropdown", "overlay", "modal", "popover", "toast", "tooltip"])`. */
export const stack = (
    names: string[],
    opts: { base?: number; step?: number } = {},
): Record<string, NumericScalarNode> => {
    const { base = 0, step = 100 } = opts;
    return Object.fromEntries(
        names.map((name, i) => [name, unitless(base + i * step)]),
    );
};
