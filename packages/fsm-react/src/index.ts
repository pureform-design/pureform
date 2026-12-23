// Zero-DOM shared React 19 StrictMode-safe FSM runner.
// Used by both @pureform/fsm-react (Web) and @pureform/fsm-react-native (Native).

import {
    createPartRegistry,
    createService,
    type Machine,
    type MachineProps,
    type MachineSchema,
    type PartRegistry,
    type SchemaHost,
    type SchemaPart,
    type Service,
} from "@pureform/fsm-core";
import {
    useCallback,
    useEffect,
    useLayoutEffect,
    useRef,
    useSyncExternalStore,
} from "react";

const useIsomorphicLayoutEffect =
    typeof document !== "undefined" ? useLayoutEffect : useEffect;

export interface UseReactMachineOptions<T extends MachineSchema> {
    readonly createHost?:
        | ((parts: PartRegistry) => Partial<SchemaHost<T>>)
        | undefined;
}

interface MachineHolder<T extends MachineSchema> {
    readonly service: Service<T>;
    readonly subscribe: (listener: () => void) => () => void;
    readonly getSnapshot: () => number;
}

function createHolder<T extends MachineSchema>(
    machine: Machine<T>,
    initialProps: MachineProps<T>,
    options?: UseReactMachineOptions<T>,
): MachineHolder<T> {
    let version = 0;
    const listeners = new Set<() => void>();

    const notify = () => {
        version += 1;
        for (const listener of [...listeners]) {
            listener();
        }
    };

    const parts = createPartRegistry<SchemaPart<T>>();
    const host = options?.createHost?.(parts as unknown as PartRegistry);
    const service = createService(machine, {
        props: initialProps,
        host,
        parts,
        onChange: notify,
    });

    return {
        service,
        subscribe(listener) {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
        getSnapshot: () => version,
    };
}

/** Runs an `@pureform/fsm-core` machine inside React 19 with StrictMode double-effect safety. */
export function useBaseMachine<T extends MachineSchema>(
    machine: Machine<T>,
    props: MachineProps<T> = {},
    options?: UseReactMachineOptions<T>,
): Service<T> {
    const holderRef = useRef<MachineHolder<T> | null>(null);
    if (holderRef.current === null) {
        holderRef.current = createHolder(machine, props, options);
    }

    const holder = holderRef.current;

    // Sync latest props synchronously before render reads `service.prop(...)`,
    // deferring `watch` side effects until after commit so render stays pure.
    holder.service.updateProps(props, { flushWatch: false });

    useSyncExternalStore(
        holder.subscribe,
        holder.getSnapshot,
        holder.getSnapshot,
    );

    useIsomorphicLayoutEffect(() => {
        holder.service.flushWatch();
    });

    useEffect(() => {
        holder.service.start();
        return () => {
            holder.service.stop();
        };
    }, [holder]);

    return holder.service;
}

/** Returns a stable callback ref that binds/unbinds a semantic part in `service.parts`. */
export function usePartRef<T extends MachineSchema, E = unknown>(
    service: Service<T>,
    part: SchemaPart<T>,
): (node: E | null) => void {
    const lastNodeRef = useRef<E | null>(null);
    return useCallback(
        (node: E | null) => {
            if (node === null) {
                service.parts.unbind(part, lastNodeRef.current ?? undefined);
                lastNodeRef.current = null;
            } else {
                lastNodeRef.current = node;
                service.parts.bind(part, node);
            }
        },
        [service, part],
    );
}
