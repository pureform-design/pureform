// Zero-DOM Solid 2 fine-grained FSM runner for @pureform/fsm-core.

import {
    compactProps,
    createPartRegistry,
    createService,
    type Bindable,
    type BindableConfig,
    type Machine,
    type MachineProps,
    type MachineSchema,
    type PartRegistry,
    type SchemaHost,
    type SchemaPart,
    type SchemaProps,
    type Service,
} from "@pureform/fsm-core";
import {
    type Accessor,
    createEffect,
    createMemo,
    createSignal,
    getObserver,
    onCleanup,
    onSettled,
    runWithOwner,
    untrack,
} from "solid-js";

export interface UseSolidMachineOptions<T extends MachineSchema> {
    readonly createHost?:
        | ((parts: PartRegistry) => Partial<SchemaHost<T>>)
        | undefined;
}

const readNow = <T>(read: () => T): T =>
    getObserver() ? read() : untrack(read);

function createSolidBindable<V>(
    config: () => BindableConfig<V>,
    syncProps?: () => void,
): Bindable<V> {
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
        syncProps?.();
        if (getObserver()) {
            return controlled() ? (config().value as V) : sig().v;
        }
        return untrack(() => {
            const value = config().value;
            return value !== undefined ? value : latest;
        });
    };

    const set = (nextOrFn: V | ((prev: V) => V)): void => {
        const controlledValue = untrack(() => config().value);
        const isControlled = controlledValue !== undefined;
        const prev = isControlled ? controlledValue : latest;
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
            return getObserver()
                ? controlled()
                : untrack(() => config().value !== undefined);
        },
        get,
        set,
        invoke,
        hash,
    };
}

/** Runs an `@pureform/fsm-core` machine with Solid 2 per-key signals (zero DOM). */
export function useBaseMachine<T extends MachineSchema>(
    machine: Machine<T>,
    userProps: MachineProps<T> | Accessor<MachineProps<T>> = {},
    options?: UseSolidMachineOptions<T>,
): Service<T> {
    const readUserProps = (): MachineProps<T> =>
        typeof userProps === "function"
            ? (userProps as Accessor<MachineProps<T>>)()
            : userProps;

    let latestProps: SchemaProps<T> | undefined;
    let inPropsMemo = false;
    let serviceRef: Service<T> | undefined;

    const propsMemo = createMemo<SchemaProps<T>>(() => {
        const raw = readUserProps();
        const compacted = compactProps(raw);
        const next =
            machine.props?.({ props: compacted }) ??
            (compacted as SchemaProps<T>);
        latestProps = next;
        if (serviceRef) {
            inPropsMemo = true;
            try {
                runWithOwner(null, () =>
                    untrack(() => serviceRef!.flushWatch()),
                );
            } finally {
                inPropsMemo = false;
            }
        }
        return next;
    });

    const syncProps = () => {
        if (!inPropsMemo) {
            untrack(propsMemo);
        }
    };

    const parts = createPartRegistry<SchemaPart<T>>();
    const host = options?.createHost?.(parts as unknown as PartRegistry) ?? {};

    const service = untrack(() =>
        createService(machine, {
            props: readUserProps(),
            getProps: () => {
                if (inPropsMemo) return latestProps as SchemaProps<T>;
                if (getObserver()) return propsMemo();
                const value = untrack(propsMemo);
                return (latestProps ?? value) as SchemaProps<T>;
            },
            host,
            parts,
            createBindable: (config) => createSolidBindable(config, syncProps),
        }),
    );
    serviceRef = service;

    const baseSend = service.send;
    const baseUpdateProps = service.updateProps;
    const wrappedService: Service<T> = {
        ...service,
        get event() {
            return service.event;
        },
        send: (event) =>
            runWithOwner(null, () =>
                untrack(() => {
                    syncProps();
                    baseSend(event);
                }),
            ),
        updateProps: (next, opts) => untrack(() => baseUpdateProps(next, opts)),
    };

    // Keep propsMemo observed so machine `watch` runs on prop changes even when
    // no reactive reader subscribes to `service.prop(...)`.
    createEffect(propsMemo, () => {});

    onSettled(() => {
        untrack(() => {
            propsMemo();
            service.start();
        });
    });

    onCleanup(() => {
        untrack(() => service.stop());
    });

    return wrappedService;
}

/** Creates a callback ref that binds a Solid element/node to `service.parts`. */
export function partRef<T extends MachineSchema, E = unknown>(
    service: Service<T>,
    part: SchemaPart<T>,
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
