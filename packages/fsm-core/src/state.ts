// Hierarchical dot-path state resolution, transition lookup, and exit/enter ordering.

import type {
    Machine,
    MachineSchema,
    SchemaState,
    SchemaTag,
    StateNode,
    Transition,
    TransitionConfig,
} from "./types";

export const INIT_STATE = "__init__";

type RuntimeStateNode<T extends MachineSchema> = {
    readonly initial?: string | undefined;
    readonly tags?: readonly SchemaTag<T>[] | undefined;
    readonly entry?: StateNode<T>["entry"];
    readonly exit?: StateNode<T>["exit"];
    readonly effects?: StateNode<T>["effects"];
    readonly on?: StateNode<T>["on"];
    readonly states?: Record<string, RuntimeStateNode<T>> | undefined;
};

export interface StatePathEntry<T extends MachineSchema> {
    readonly path: string;
    readonly state: RuntimeStateNode<T> | undefined;
}

function getNodeBySegments<T extends MachineSchema>(
    machine: Machine<T>,
    segments: readonly string[],
): RuntimeStateNode<T> | undefined {
    let states = machine.states as
        | Record<string, RuntimeStateNode<T>>
        | undefined;
    let node: RuntimeStateNode<T> | undefined;
    for (const segment of segments) {
        node = states?.[segment];
        if (!node) return undefined;
        states = node.states;
    }
    return node;
}

/** Resolves a state value (possibly relative to `source` or pointing to a parent with `initial`)
 *  into a concrete leaf dot-path. */
export function resolveStateValue<T extends MachineSchema>(
    machine: Machine<T>,
    value: string,
    source?: string,
): SchemaState<T> {
    let candidate = value;
    if (source && value.startsWith(".")) {
        candidate = `${source}${value}`;
    }

    const segments = candidate.split(".").filter(Boolean);
    let node = getNodeBySegments(machine, segments);

    // Drill down into nested `initial` states.
    while (node?.initial && node.states?.[node.initial]) {
        segments.push(node.initial);
        node = node.states[node.initial];
    }

    return (segments.join(".") || value) as SchemaState<T>;
}

/** True when `current` equals `target` or is a descendant of `target` (dot-separated). */
export function matchesState(current: string, target: string): boolean {
    return current === target || current.startsWith(`${target}.`);
}

/** True when any state node along `current`'s ancestor chain carries `tag`. */
export function hasTag<T extends MachineSchema>(
    machine: Machine<T>,
    current: string,
    tag: SchemaTag<T>,
): boolean {
    const segments = current.split(".").filter(Boolean);
    let states = machine.states as
        | Record<string, RuntimeStateNode<T>>
        | undefined;
    for (const segment of segments) {
        const node = states?.[segment];
        if (!node) break;
        if (node.tags?.includes(tag)) return true;
        states = node.states;
    }
    return false;
}

function normalizeTransitions<T extends MachineSchema>(
    config: TransitionConfig<T> | undefined,
): readonly Transition<T>[] {
    if (!config) return [];
    if (typeof config === "string") {
        return [{ target: config as SchemaState<T> }];
    }
    if (Array.isArray(config)) {
        return config as readonly Transition<T>[];
    }
    return [config as Transition<T>];
}

/** Finds all matching transition layers from innermost active state outward to the machine root. */
export function findTransitionLayers<T extends MachineSchema>(
    machine: Machine<T>,
    current: string,
    eventType: string,
): Array<{ transitions: readonly Transition<T>[]; source: string }> {
    const layers: Array<{
        transitions: readonly Transition<T>[];
        source: string;
    }> = [];
    const segments = current.split(".").filter(Boolean);

    // Walk from leaf to root state node.
    for (let len = segments.length; len >= 1; len--) {
        const slice = segments.slice(0, len);
        const node = getNodeBySegments(machine, slice);
        if (!node?.on) continue;
        const matched =
            node.on[eventType as keyof typeof node.on] ?? node.on["*"];
        if (matched !== undefined) {
            layers.push({
                transitions: normalizeTransitions(matched),
                source: slice.join("."),
            });
        }
    }

    // Fallback to machine root `on`.
    if (machine.on) {
        const matched =
            machine.on[eventType as keyof typeof machine.on] ?? machine.on["*"];
        if (matched !== undefined) {
            layers.push({
                transitions: normalizeTransitions(matched),
                source: "",
            });
        }
    }

    return layers;
}

/** Finds matching transitions from innermost active state outward to the machine root. */
export function findTransition<T extends MachineSchema>(
    machine: Machine<T>,
    current: string,
    eventType: string,
): { transitions: readonly Transition<T>[]; source: string } {
    return (
        findTransitionLayers(machine, current, eventType)[0] ?? {
            transitions: [],
            source: "",
        }
    );
}

/** Computes exiting (leaf-to-LCA) and entering (LCA-to-leaf) state entries. */
export function getExitEnterStates<T extends MachineSchema>(
    machine: Machine<T>,
    prevState: string,
    nextState: string,
    reenter = false,
): {
    exiting: StatePathEntry<T>[];
    entering: StatePathEntry<T>[];
} {
    const prevSegments =
        prevState === INIT_STATE ? [] : prevState.split(".").filter(Boolean);
    const nextSegments = nextState.split(".").filter(Boolean);

    let lca = 0;
    if (!reenter) {
        while (
            lca < prevSegments.length &&
            lca < nextSegments.length &&
            prevSegments[lca] === nextSegments[lca]
        ) {
            lca++;
        }
    }

    const exiting: StatePathEntry<T>[] = [];
    for (let i = prevSegments.length; i > lca; i--) {
        const slice = prevSegments.slice(0, i);
        exiting.push({
            path: slice.join("."),
            state: getNodeBySegments(machine, slice),
        });
    }

    const entering: StatePathEntry<T>[] = [];
    for (let i = lca + 1; i <= nextSegments.length; i++) {
        const slice = nextSegments.slice(0, i);
        entering.push({
            path: slice.join("."),
            state: getNodeBySegments(machine, slice),
        });
    }

    return { exiting, entering };
}
