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
    untrack,
} from "solid-js";

export interface UseSolidMachineOptions<T extends MachineSchema> {
    readonly createHost?:
        | ((parts: PartRegistry) => Partial<SchemaHost<T>>)
        | undefined;
}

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

    const propsMemo = createMemo<SchemaProps<T>>(() => {
        const raw = readUserProps();
        const compacted = compactProps(raw);
        return (
            machine.props?.({ props: compacted }) ??
            (compacted as SchemaProps<T>)
        );
    });

    const parts = createPartRegistry<SchemaPart<T>>();
    const host = options?.createHost?.(parts as unknown as PartRegistry) ?? {};

    const service = untrack(() =>
        createService(machine, {
            props: readUserProps(),
            getProps: () => readNow(propsMemo),
            host,
            parts,
            createBindable: createSolidBindable,
        }),
    );

    const baseSend = service.send;
    const baseUpdateProps = service.updateProps;
    const wrappedService: Service<T> = {
        ...service,
        get event() {
            return service.event;
        },
        send: (event) => untrack(() => baseSend(event)),
        updateProps: (next, opts) =>
            untrack(() => baseUpdateProps(next, opts)),
    };

    createEffect(
        () => propsMemo(),
        (next) => {
            wrappedService.updateProps(next as MachineProps<T>);
        },
    );

    onSettled(() => {
        untrack(() => service.start());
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
