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
    type SchemaProps,
    type Service,
} from "@pureform/fsm-core";
import {
    useCallback,
    useEffect,
    useLayoutEffect,
    useRef,
    useSyncExternalStore,
} from "react";

const isReactNative =
    typeof globalThis !== "undefined" &&
    (globalThis as { navigator?: { product?: string } }).navigator?.product ===
        "ReactNative";

const useIsomorphicLayoutEffect =
    typeof document !== "undefined" || isReactNative
        ? useLayoutEffect
        : useEffect;

export interface ReactHostContext {
    /** Schedules `callback` to run once after the next React DOM commit (`useLayoutEffect`). */
    readonly afterCommit: (callback: () => void) => () => void;
}

export interface UseReactMachineOptions<T extends MachineSchema> {
    readonly createHost?:
        | ((
              parts: PartRegistry,
              context: ReactHostContext,
          ) => Partial<SchemaHost<T>>)
        | undefined;
}

interface MachineHolder<T extends MachineSchema> {
    readonly service: Service<T>;
    readonly subscribe: (listener: () => void) => () => void;
    readonly getSnapshot: () => number;
    readonly commitProps: (next: SchemaProps<T>) => void;
    readonly createRenderService: (renderProps: SchemaProps<T>) => Service<T>;
}

function compactProps<P extends Record<string, unknown>>(props: P): Partial<P> {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(props)) {
        if (value !== undefined) result[key] = value;
    }
    return result as Partial<P>;
}

function resolveMachineProps<T extends MachineSchema>(
    machine: Machine<T>,
    rawProps: MachineProps<T>,
): SchemaProps<T> {
    return (
        machine.props?.({
            props: compactProps(
                rawProps as Record<string, unknown>,
            ) as MachineProps<T>,
        }) ?? (rawProps as SchemaProps<T>)
    );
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

    let committedProps = resolveMachineProps(machine, initialProps);
    let activeProps = committedProps;

    const withProps = <R>(props: SchemaProps<T>, fn: () => R): R => {
        const prev = activeProps;
        activeProps = props;
        try {
            return fn();
        } finally {
            activeProps = prev;
        }
    };

    const commitListeners = new Set<() => void>();
    const afterCommit = (callback: () => void): (() => void) => {
        commitListeners.add(callback);
        return () => {
            commitListeners.delete(callback);
        };
    };

    const parts = createPartRegistry<SchemaPart<T>>();
    const host = options?.createHost?.(parts as unknown as PartRegistry, {
        afterCommit,
    });
    const service = createService(machine, {
        props: initialProps,
        getProps: () => activeProps,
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
        commitProps(next) {
            committedProps = next;
            activeProps = next;
            // Drain listeners registered before this commit BEFORE flushing
            // prop watchers so any transition triggered by a watcher waits for
            // its own subsequent React commit.
            if (commitListeners.size > 0) {
                const pending = [...commitListeners];
                commitListeners.clear();
                for (const callback of pending) {
                    callback();
                }
            }
            service.flushWatch();
        },
        createRenderService(renderProps) {
            return {
                state: service.state,
                context: {
                    get(key) {
                        return withProps(renderProps, () =>
                            service.context.get(key),
                        );
                    },
                    set(key, value) {
                        service.context.set(key, value);
                    },
                    initial(key) {
                        return service.context.initial(key);
                    },
                    hash(key) {
                        return withProps(renderProps, () =>
                            service.context.hash(key),
                        );
                    },
                },
                computed(key) {
                    return withProps(renderProps, () => service.computed(key));
                },
                refs: service.refs,
                prop(key) {
                    return renderProps[key];
                },
                host: service.host,
                parts: service.parts,
                send: service.send,
                get event() {
                    return service.event;
                },
                getStatus: () => service.getStatus(),
                start: () => service.start(),
                stop: () => service.stop(),
                updateProps(nextRaw, updateOptions) {
                    committedProps = resolveMachineProps(machine, nextRaw);
                    activeProps = committedProps;
                    if (updateOptions?.flushWatch !== false) {
                        service.flushWatch();
                    }
                },
                flushWatch: () => service.flushWatch(),
            };
        },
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

    useSyncExternalStore(
        holder.subscribe,
        holder.getSnapshot,
        holder.getSnapshot,
    );

    // Keep render-time reads isolated from the committed service so suspended
    // concurrent renders cannot leak pending props to live event handlers.
    const renderProps = resolveMachineProps(machine, props);

    useIsomorphicLayoutEffect(() => {
        holder.commitProps(renderProps);
    });

    useIsomorphicLayoutEffect(() => {
        try {
            holder.service.start();
        } catch (error) {
            try {
                holder.service.stop();
            } catch {
                // Preserve the startup error as the primary failure.
            }
            throw error;
        }
        return () => {
            holder.service.stop();
        };
    }, [holder]);

    return holder.createRenderService(renderProps);
}

/** Returns a stable callback ref that binds/unbinds a semantic part in `service.parts`. */
export function usePartRef<T extends MachineSchema, E = unknown>(
    service: Service<T>,
    part: SchemaPart<T>,
): (node: E | null) => void {
    const lastNodeRef = useRef<E | null>(null);
    const { parts } = service;
    return useCallback(
        (node: E | null) => {
            if (node === null) {
                parts.unbind(part, lastNodeRef.current ?? undefined);
                lastNodeRef.current = null;
            } else {
                lastNodeRef.current = node;
                parts.bind(part, node);
            }
        },
        [parts, part],
    );
}
