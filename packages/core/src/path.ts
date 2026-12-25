// Path resolution and config validation.
//
// `getByPath` resolves an `alias`/`dynamic`-style path against a `CoreConfig`, returning the
// token entry (bare node or `meta(...)` envelope) or throwing a path-not-found error that
// names the nearest existing ancestor. `validateConfig` runs the hard-error pass that
// `defineConfig` performs at author time: every alias path must resolve, the alias graph must
// be acyclic, and every `apply` must name a defined utility (and, for a scaled dynamic
// utility, a key the scale tier contains). The adapter reuses the same guarded traversal
// defensively.

import type {
    AliasNode,
    IconNode,
    IconRefNode,
    IconValue,
    LinearEasingPoint,
    SpringNode,
    ValueNode,
} from "./ast";
import { linearPointsProblem, springProblem } from "./spring";
import type {
    AnyComponentSpec,
    ComponentIconEntry,
    CoreConfig,
    IconDeclaration,
    Token,
    UtilityDef,
} from "./types";

/** Thrown when a path does not resolve to a config entry. */
export class ConfigPathError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "ConfigPathError";
    }
}

/** Thrown when the alias graph contains a cycle. */
export class AliasCycleError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "AliasCycleError";
    }
}

/** Thrown when an `apply` entry names an unknown utility or an unknown scale key. */
export class UtilityRefError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "UtilityRefError";
    }
}

/** Thrown when a slot condition names an unknown slot, or a slot it cannot read: one that is
 *  neither its ancestor nor its descendant in the component's `structure`. */
export class SlotConditionError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "SlotConditionError";
    }
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
    v !== null && typeof v === "object" && !Array.isArray(v);

/** Unwrap a token entry to its value node, whether bare or `meta(...)`-wrapped. Kept local so
 *  `path.ts` stays free of a dependency on `define.ts` (which re-exports this as
 *  `tokenValue`). */
const unwrap = (entry: unknown): unknown =>
    isRecord(entry) && "$value" in entry ? entry.$value : entry;

/** Resolve a path to the container that holds its final key, applying the `components`
 *  namespace rule: `["components", <cmp>, <key>]` reads the component's own `tokens` map, so a
 *  `tokens` segment is spliced in. Every other namespace is a direct property of the config. */
const containerFor = (
    config: CoreConfig,
    path: string[],
): { container: unknown; keys: string[]; base: string } => {
    const [ns, ...rest] = path;
    if (ns === "components") {
        const [cmp, ...keys] = rest;
        const comp = config.components?.[cmp as string];
        if (comp === undefined) {
            throw new ConfigPathError(
                `${path.join(".")} not found, nearest: components (no component "${cmp}")`,
            );
        }
        return {
            container: comp.tokens,
            keys,
            base: `components.${cmp}.tokens`,
        };
    }
    return {
        container: (config as unknown as Record<string, unknown>)[ns as string],
        keys: rest,
        base: ns as string,
    };
};

/** Resolve a path to the token entry it names (a bare node or a `meta(...)` envelope), or
 *  throw naming the full path and the nearest existing ancestor. */
export const getByPath = (
    config: CoreConfig,
    path: string[],
): Token<ValueNode> => {
    const { container, keys, base } = containerFor(config, path);
    let current: unknown = container;
    let reached = base;
    if (current === undefined) {
        throw new ConfigPathError(
            `${path.join(".")} not found, nearest: (root)`,
        );
    }
    for (const key of keys) {
        if (!isRecord(current) || !(key in current)) {
            throw new ConfigPathError(
                `${path.join(".")} not found, nearest: ${reached}`,
            );
        }
        current = current[key];
        reached = `${reached}.${key}`;
    }
    return current as Token<ValueNode>;
};

/** Follow an alias chain, unwrapping metadata and detecting cycles. Returns the first
 *  non-alias node the chain resolves to. The resolution stack is keyed by canonical path, so
 *  revisiting a path already on the stack throws with the chain. This runs even when the
 *  adapter emits `token(...)` refs, since a cyclic ref would break the target too. */
export const resolveAlias = (
    config: CoreConfig,
    alias: AliasNode,
    stack: string[] = [],
): ValueNode => {
    const key = alias.path.join(".");
    if (stack.includes(key)) {
        throw new AliasCycleError(
            `alias cycle: ${[...stack, key].join(" -> ")}`,
        );
    }
    const node = unwrap(getByPath(config, alias.path)) as ValueNode;
    if (isRecord(node) && node.type === "alias") {
        return resolveAlias(config, node as AliasNode, [...stack, key]);
    }
    return node;
};

/** Follow an `IconRefNode` into `CoreConfig.icons` (with optional theme icon overrides layered
 *  on top), unwrapping `meta(...)` and detecting cycles. Returns the concrete `IconNode`. */
export const resolveIconRef = (
    config: CoreConfig,
    ref: IconRefNode,
    themeIcons?: Record<string, Token<IconValue>>,
    stack: string[] = [],
): IconNode => {
    const { name } = ref;
    if (stack.includes(name)) {
        throw new AliasCycleError(
            `icon cycle: ${[...stack, name].join(" -> ")}`,
        );
    }
    const entry =
        themeIcons && Object.hasOwn(themeIcons, name)
            ? themeIcons[name]
            : config.icons && Object.hasOwn(config.icons, name)
              ? config.icons[name]
              : undefined;
    if (entry === undefined) {
        const nearest =
            config.icons !== undefined || themeIcons !== undefined
                ? "icons"
                : "(root)";
        throw new ConfigPathError(
            `icons.${name} not found, nearest: ${nearest}`,
        );
    }
    const node = unwrap(entry) as IconValue;
    if (isRecord(node) && node.type === "iconRef") {
        return resolveIconRef(config, node as IconRefNode, themeIcons, [
            ...stack,
            name,
        ]);
    }
    return node as IconNode;
};

/** Resolve an `IconValue` (literal `IconNode` or `IconRefNode`) to its concrete `IconNode`. */
export const resolveIcon = (
    config: CoreConfig,
    value: IconValue,
    themeIcons?: Record<string, Token<IconValue>>,
): IconNode =>
    value.type === "iconRef"
        ? resolveIconRef(config, value, themeIcons)
        : value;

/** Walk every value in the config, invoking `onNode` for each AST node (an object with a
 *  `type` discriminant) and `onApply` for each `StyleMap.apply` block. Skips `$meta`
 *  envelopes, whose `extensions` and `platformHints` are opaque foreign data. */
const walk = (
    value: unknown,
    onNode: (node: Record<string, unknown>) => void,
    onApply: (apply: Record<string, unknown>) => void,
): void => {
    if (Array.isArray(value)) {
        for (const item of value) walk(item, onNode, onApply);
        return;
    }
    if (!isRecord(value)) return;
    if (typeof value.type === "string") onNode(value);
    for (const [k, v] of Object.entries(value)) {
        if (k === "$meta") continue;
        if (k === "apply" && isRecord(v)) onApply(v);
        walk(v, onNode, onApply);
    }
};

const validateApply = (
    config: CoreConfig,
    apply: Record<string, unknown>,
): void => {
    const utilities: Record<string, UtilityDef> = config.utilities ?? {};
    for (const [name, value] of Object.entries(apply)) {
        const util = utilities[name];
        if (!util) {
            throw new UtilityRefError(
                `apply references unknown utility: ${name}`,
            );
        }
        if (typeof value !== "string") continue;
        if (util.kind === "static") {
            if (!(value in util.values)) {
                throw new UtilityRefError(
                    `apply.${name} = "${value}" is not a defined step; expected one of ${Object.keys(util.values).join(", ")}`,
                );
            }
        } else if (util.scale) {
            // A string arg is a key into the scale tier; it must resolve there.
            getByPath(config, [...util.scale, value]);
        }
    }
};

// Each slot's ancestors in a component's structure, nearest first.
const ancestorsOf = (
    structure: Record<string, string[]>,
): Map<string, string[]> => {
    const parent = new Map<string, string>();
    for (const [outer, inner] of Object.entries(structure)) {
        for (const child of inner) parent.set(child, outer);
    }
    const out = new Map<string, string[]>();
    for (const child of parent.keys()) {
        const chain: string[] = [];
        for (let p = parent.get(child); p !== undefined; p = parent.get(p)) {
            if (chain.includes(p)) break;
            chain.push(p);
        }
        out.set(child, chain);
    }
    return out;
};

// Check every slot condition: in a slotted component, naming a declared slot that is the
// styled slot itself, one of its ancestors, or one of its descendants.
const validateSlotConditions = (config: CoreConfig): void => {
    const checked = new Set<unknown>();
    for (const [name, spec] of Object.entries(config.components)) {
        if (spec.kind !== "slotComponent") continue;
        const slots = new Set(spec.slots);
        const structure = spec.structure ?? {};
        for (const [outer, inner] of Object.entries(structure)) {
            for (const slot of [outer, ...inner]) {
                if (!slots.has(slot)) {
                    throw new SlotConditionError(
                        `${name} structure names unknown slot "${slot}"; expected one of ${spec.slots.join(", ")}`,
                    );
                }
            }
        }
        const ancestors = ancestorsOf(structure);
        const check = (styled: string, style: unknown) =>
            walk(
                style,
                (node) => {
                    if (node.type !== "slot") return;
                    checked.add(node);
                    const target = node.slot as string;
                    if (!slots.has(target)) {
                        throw new SlotConditionError(
                            `${name} slot "${styled}" reads unknown slot "${target}"; expected one of ${spec.slots.join(", ")}`,
                        );
                    }
                    if (target === styled) return;
                    if (!spec.structure) {
                        throw new SlotConditionError(
                            `${name} slot "${styled}" reads slot "${target}"; declare structure to read another slot's state`,
                        );
                    }
                    if (
                        !ancestors.get(styled)?.includes(target) &&
                        !ancestors.get(target)?.includes(styled)
                    ) {
                        throw new SlotConditionError(
                            `${name} slot "${styled}" reads slot("${target}", …), which is neither its ancestor nor its descendant in structure`,
                        );
                    }
                },
                () => {},
            );
        const { base, variants, compoundVariants } = spec.recipe;
        const bySlot = [
            base,
            ...Object.values(variants ?? {}).flatMap((group) =>
                Object.values(group),
            ),
            ...(compoundVariants ?? []).map((c) => c.style),
        ];
        for (const styles of bySlot) {
            for (const [styled, style] of Object.entries(styles)) {
                check(styled, style);
            }
        }
    }
    walk(
        config,
        (node) => {
            if (node.type === "slot" && !checked.has(node)) {
                throw new SlotConditionError(
                    `slot("${String(node.slot)}", "${String(node.state)}") is only valid inside a slotted component's recipe`,
                );
            }
        },
        () => {},
    );
};

/** Every `providedTokens` key must name a token of its component, as an alias would, when the
 *  config has that component: one left out (or pruned) has nothing inside to provide to. */
const validateProvided = (config: CoreConfig, value: unknown): void => {
    if (Array.isArray(value)) {
        for (const item of value) validateProvided(config, item);
        return;
    }
    if (!isRecord(value)) return;
    for (const [k, v] of Object.entries(value)) {
        if (k === "$meta") continue;
        if (k === "providedTokens" && isRecord(v)) {
            for (const path of Object.keys(v)) {
                const [, component] = path.split(".");
                if (config.components?.[component as string] === undefined)
                    continue;
                getByPath(config, path.split("."));
            }
        }
        validateProvided(config, v);
    }
};

/** A motion value that can't run: a spring with stiffness or mass not above 0 or a negative
 *  damping, a `linear()` easing with too few points or inputs out of order, or a transition or
 *  animation timed by a spring that also gives a duration or an easing. */
export class MotionConfigError extends Error {
    override name = "MotionConfigError";
}

// A spring sets a motion's duration and curve, so a part with one can't have either.
const checkTiming = (timing: Record<string, unknown>, where: string) => {
    if (timing.spring === undefined) {
        if (timing.duration === undefined)
            throw new MotionConfigError(`${where} has no duration or spring`);
        return;
    }
    for (const key of ["duration", "easing"]) {
        if (timing[key] !== undefined) {
            throw new MotionConfigError(
                `${where} has a spring and a ${key}; a spring sets both`,
            );
        }
    }
};

const validateMotion = (node: Record<string, unknown>): void => {
    if (node.type === "spring") {
        const problem = springProblem(node as unknown as SpringNode);
        if (problem) throw new MotionConfigError(`spring: ${problem}`);
    } else if (node.type === "easing" && node.kind === "linear") {
        const problem = linearPointsProblem(node.points as LinearEasingPoint[]);
        if (problem) throw new MotionConfigError(problem);
    } else if (node.type === "transition" && Array.isArray(node.parts)) {
        for (const part of node.parts as Record<string, unknown>[]) {
            checkTiming(part, `transition of ${JSON.stringify(part.property)}`);
        }
    } else if (node.type === "animation") {
        checkTiming(node, `animation "${String(node.name)}"`);
    }
};

const unwrapIconDecl = (entry: ComponentIconEntry): IconDeclaration => {
    const raw = unwrap(entry) as IconValue | IconDeclaration;
    return isRecord(raw) && typeof raw.type === "string"
        ? { value: raw as unknown as IconValue }
        : (raw as IconDeclaration);
};

const validateIconSlot = (
    componentName: string,
    role: string,
    slot: string,
    spec: AnyComponentSpec,
): void => {
    const allowed = spec.kind === "slotComponent" ? spec.slots : ["root"];
    if (!allowed.includes(slot)) {
        throw new SlotConditionError(
            `${componentName} icon "${role}" references unknown slot "${slot}"; expected one of ${allowed.join(", ")}`,
        );
    }
};

const validateIcons = (config: CoreConfig): void => {
    for (const entry of Object.values(config.icons ?? {})) {
        const node = unwrap(entry) as IconValue;
        if (isRecord(node) && node.type === "iconRef") {
            resolveIconRef(config, node as IconRefNode);
        }
    }
    for (const [name, spec] of Object.entries(config.components)) {
        for (const [role, entry] of Object.entries(spec.icons ?? {})) {
            const decl = unwrapIconDecl(entry);
            if (decl.slot !== undefined) {
                validateIconSlot(name, role, decl.slot, spec);
            }
            resolveIcon(config, decl.value);
        }
    }
    for (const theme of Object.values(config.themes ?? {})) {
        for (const entry of Object.values(theme.icons ?? {})) {
            const node = unwrap(entry) as IconValue;
            if (isRecord(node) && node.type === "iconRef") {
                resolveIconRef(config, node as IconRefNode, theme.icons);
            }
        }
        for (const [name, compOverride] of Object.entries(
            theme.components ?? {},
        )) {
            const spec = config.components[name];
            for (const [role, entry] of Object.entries(
                compOverride.icons ?? {},
            )) {
                const decl = unwrapIconDecl(entry);
                if (decl.slot !== undefined && spec !== undefined) {
                    validateIconSlot(name, role, decl.slot, spec);
                }
                resolveIcon(config, decl.value, theme.icons);
            }
        }
    }
};

/** Run the hard-error pass. Throws on the first problem; returns normally when the config is
 *  valid. */
export const validateConfig = (config: CoreConfig): void => {
    validateProvided(config, config.components);
    walk(
        config,
        (node) => {
            if (node.type === "alias" && Array.isArray(node.path)) {
                resolveAlias(config, node as unknown as AliasNode);
            }
            validateMotion(node);
        },
        (apply) => validateApply(config, apply),
    );
    validateSlotConditions(config);
    validateIcons(config);
};

/** The value node of the token at `path` (unwrapping `meta(...)`), or `undefined` when the path
 *  names nothing: `getByPath` for a caller that only asks. */
export const tokenAt = (
    config: CoreConfig,
    path: string[],
): ValueNode | undefined => {
    try {
        return unwrap(getByPath(config, path)) as ValueNode;
    } catch (error) {
        if (error instanceof ConfigPathError) return undefined;
        throw error;
    }
};

/** Where `isSpringToken` looks: the config, to follow an alias to another token, and the
 *  target a platform's choice is made for. */
export interface SpringTokenOptions {
    readonly config?: CoreConfig | undefined;
    readonly target?: string | undefined;
}

/** Whether a token's value is a spring: a literal one, an alias to a spring role, or (with the
 *  config) an alias to another token holding one, also through a `dynamic` default or a
 *  platform's choice. With a `target`, the choice is that target's value (else the default);
 *  without, every choice has to be one. */
export const isSpringToken = (
    node: ValueNode | undefined,
    options: SpringTokenOptions = {},
    seen: ReadonlySet<string> = new Set(),
): boolean => {
    if (!node) return false;
    switch (node.type) {
        case "spring":
            return true;
        case "alias": {
            if (node.path[0] === "springs") return true;
            const key = node.path.join(".");
            if (!options.config || seen.has(key)) return false;
            return isSpringToken(
                tokenAt(options.config, node.path),
                options,
                new Set([...seen, key]),
            );
        }
        case "dynamic":
            return isSpringToken(node.default, options, seen);
        case "platform":
            return options.target !== undefined
                ? isSpringToken(
                      node.values[options.target] ?? node.default,
                      options,
                      seen,
                  )
                : isSpringToken(node.default, options, seen) &&
                      Object.values(node.values).every((value) =>
                          isSpringToken(value, options, seen),
                      );
        default:
            return false;
    }
};
