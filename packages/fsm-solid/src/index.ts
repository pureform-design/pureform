// Solid 2 fine-grained FSM runner and JSX prop normalizer for @pureform/fsm-core.

import {
    compactProps,
    createPartRegistry,
    createService,
    type Bindable,
    type BindableConfig,
    type Machine,
    type MachineProps,
    type MachineSchema,
    type SchemaPorts,
    type SchemaProps,
    type Service,
} from "@pureform/fsm-core";
import { createWebPorts, mergeWebProps } from "@pureform/fsm-web";
import {
    type Accessor,
    createEffect,
    createMemo,
    createSignal,
    getObserver,
    onCleanup,
    onSettled,
    untrack,
} from "solid-js";

const readNow = <T>(read: () => T): T =>
    getObserver() ? read() : untrack(read);

function createSolidBindable<V>(config: () => BindableConfig<V>): Bindable<V> {
    const initial = untrack(() => {
        const cfg = config();
        return (cfg.value !== undefined ? cfg.value : cfg.defaultValue) as V;
    });
    const eq = untrack(() => config().isEqual ?? Object.is);

    const [sig, setSig] = createSignal<{ v: V }>(
        { v: initial },
        { ownedWrite: true },
    );
    let latest: V = initial;
    const controlled = createMemo(() => config().value !== undefined);

    const get = (): V => {
        if (getObserver()) {
            return controlled() ? (config().value as V) : sig().v;
        }
        return untrack(() => (controlled() ? (config().value as V) : latest));
    };

    const set = (nextOrFn: V | ((prev: V) => V)): void => {
        const isControlled = untrack(controlled);
        const prev = isControlled ? untrack(() => config().value as V) : latest;
        const next =
            typeof nextOrFn === "function"
                ? (nextOrFn as (p: V) => V)(prev)
                : nextOrFn;
        if (eq(prev, next)) return;

        if (!isControlled) {
            latest = next;
            setSig({ v: next });
        }
        untrack(() => config().onChange)?.(next, prev);
    };

    const invoke = (next: V, prev: V): void => {
        untrack(() => config().onChange)?.(next, prev);
    };

    const hash = (value: V): string => {
        const h = untrack(() => config().hash);
        if (h) return h(value);
        return typeof value === "string" ? value : String(value);
    };

    return {
        initial,
        get controlled() {
            return readNow(controlled);
        },
        get,
        set,
        invoke,
        hash,
    };
}

/** Runs an `@pureform/fsm-core` machine with Solid 2 per-key signals and `fsm-web` ports. */
export function useMachine<T extends MachineSchema>(
    machine: Machine<T>,
    userProps: MachineProps<T> | Accessor<MachineProps<T>> = {},
): Service<T> {
    const readUserProps = (): MachineProps<T> =>
        typeof userProps === "function"
            ? (userProps as Accessor<MachineProps<T>>)()
            : userProps;

    const propsMemo = createMemo<SchemaProps<T>>(() => {
        const raw = readUserProps();
        return (
            machine.props?.({ props: compactProps(raw) }) ??
            (raw as SchemaProps<T>)
        );
    });

    const parts = createPartRegistry();
    const ports = createWebPorts(parts) as unknown as Partial<SchemaPorts<T>>;

    const service = untrack(() =>
        createService(machine, {
            props: readUserProps(),
            getProps: () => readNow(propsMemo),
            ports,
            parts,
            createBindable: createSolidBindable,
        }),
    );

    // Keep watch/track in sync when reactive props change.
    createEffect(
        () => propsMemo(),
        (next) => {
            service.updateProps(next as MachineProps<T>);
        },
    );

    onSettled(() => {
        untrack(() => service.start());
    });

    onCleanup(() => {
        untrack(() => service.stop());
    });

    return service;
}

/** Normalizes generic web prop names (like `className` -> `class`, `htmlFor` -> `for`) for Solid JSX. */
export function normalizeSolidProps<T extends Record<string, unknown>>(
    props: T,
    consumer?: Record<string, unknown> | undefined,
): Record<string, unknown> {
    const normalized: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(props)) {
        if (value === undefined) continue;
        if (key === "className") {
            normalized.class = value;
        } else if (key === "htmlFor") {
            normalized.for = value;
        } else if (key.startsWith("aria-") && typeof value === "boolean") {
            normalized[key] = String(value);
        } else {
            normalized[key] = value;
        }
    }
    return consumer ? mergeWebProps(normalized, consumer) : normalized;
}

/** Creates a callback ref that binds a Solid DOM element to `service.parts`. */
export function partRef<T extends MachineSchema, E = Element>(
    service: Service<T>,
    part: string,
): (node: E) => void {
    let bound: E | null = null;
    onCleanup(() => {
        if (bound !== null) {
            service.parts.unbind(part, bound);
            bound = null;
        }
    });
    return (node: E) => {
        bound = node;
        service.parts.bind(part, node);
    };
}
