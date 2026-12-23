// Pure, synchronous FSM runtime with re-entrant FIFO queuing, controllable bindables,
// reactive watch/track, and pluggable storage for framework runners.

import { createPartRegistry } from "./part-registry";
import {
    findTransitionLayers,
    getExitEnterStates,
    hasTag,
    INIT_STATE,
    matchesState,
    resolveStateValue,
} from "./state";
import type {
    ActionKey,
    ActionsOrFn,
    Bindable,
    BindableConfig,
    BindableContext,
    BindableFactory,
    ComputedFn,
    Dict,
    EffectKey,
    EffectsOrFn,
    GuardKey,
    Machine,
    MachineDefinition,
    MachineProps,
    MachineSchema,
    MachineStatusValue,
    Params,
    PartRegistry,
    PropFn,
    Refs,
    SchemaComputed,
    SchemaContext,
    SchemaEvent,
    SchemaHost,
    SchemaProps,
    SchemaRefs,
    SchemaState,
    StateApi,
    Transition,
    VoidFn,
} from "./types";
import { MachineStatus } from "./types";

/** Defines a typed finite state machine. */
export function createMachine<T extends MachineSchema>(
    definition: MachineDefinition<T>,
): Machine<T> {
    return definition;
}

/** Creates a controllable or uncontrolled bindable value.
 *  - Controlled when `config().value !== undefined`.
 *  - `onChange` fires only on `set()` when the next value differs from the current value.
 *  - Reference-preserving: uses `Object.is` unless `isEqual` is provided. */
export function createBindable<V>(
    config: () => BindableConfig<V>,
    onMutate?: VoidFn,
): Bindable<V> {
    const initialConfig = config();
    const initial = (
        initialConfig.value !== undefined
            ? initialConfig.value
            : initialConfig.defaultValue
    ) as V;
    let internalValue: V = initial;

    const get = (): V => {
        const cfg = config();
        return cfg.value !== undefined ? cfg.value : internalValue;
    };

    const set = (nextOrFn: V | ((prev: V) => V)): void => {
        const cfg = config();
        const prev = cfg.value !== undefined ? cfg.value : internalValue;
        const next =
            typeof nextOrFn === "function"
                ? (nextOrFn as (p: V) => V)(prev)
                : nextOrFn;
        const equal = cfg.isEqual
            ? cfg.isEqual(prev, next)
            : Object.is(prev, next);
        if (equal) return;

        if (cfg.value === undefined) {
            internalValue = next;
            onMutate?.();
        }
        cfg.onChange?.(next, prev);
    };

    const invoke = (next: V, prev: V): void => {
        config().onChange?.(next, prev);
    };

    const hash = (value: V): string => {
        const cfg = config();
        if (cfg.hash) return cfg.hash(value);
        return typeof value === "string" ? value : String(value);
    };

    return {
        initial,
        get controlled() {
            return config().value !== undefined;
        },
        get,
        set,
        invoke,
        hash,
    };
}

/** Creates imperative non-reactive storage for a machine's `refs`. */
export function createRefs<R extends Dict>(initial: R): Refs<R> {
    const store: Dict = { ...initial };
    return {
        get<K extends keyof R>(key: K): R[K] {
            return store[key as string] as R[K];
        },
        set<K extends keyof R>(key: K, value: R[K]): void {
            store[key as string] = value;
        },
    };
}

export interface WatchTracker {
    track(deps: () => readonly unknown[], effect: VoidFn): void;
    check(): void;
}

/** Tracks `watch` dependencies and runs effects synchronously when values change. */
export function createTracker(isStopped: () => boolean): WatchTracker {
    const entries: Array<{
        deps: () => readonly unknown[];
        effect: VoidFn;
        prev: readonly unknown[] | undefined;
    }> = [];

    let checking = false;
    let pending = false;

    const check = () => {
        if (isStopped()) return;
        if (checking) {
            pending = true;
            return;
        }
        checking = true;
        try {
            do {
                pending = false;
                for (const entry of entries) {
                    const next = entry.deps();
                    if (entry.prev === undefined) {
                        entry.prev = next;
                        continue;
                    }
                    let changed = next.length !== entry.prev.length;
                    if (!changed) {
                        for (let i = 0; i < next.length; i++) {
                            if (!Object.is(next[i], entry.prev[i])) {
                                changed = true;
                                break;
                            }
                        }
                    }
                    if (changed) {
                        entry.prev = next;
                        if (!isStopped()) {
                            entry.effect();
                        }
                    }
                }
            } while (pending && !isStopped());
        } finally {
            checking = false;
            pending = false;
        }
    };

    return {
        track(deps, effect) {
            entries.push({
                deps,
                effect,
                prev: deps(),
            });
        },
        check,
    };
}

function runCleanups(cleanups: Iterable<VoidFn>): void {
    let firstError: unknown;
    let hasError = false;
    for (const cleanup of cleanups) {
        try {
            cleanup();
        } catch (error) {
            if (!hasError) {
                firstError = error;
                hasError = true;
            }
        }
    }
    if (hasError) throw firstError;
}

export interface ServiceOptions<T extends MachineSchema> {
    readonly props?: MachineProps<T> | undefined;
    readonly getProps?: (() => SchemaProps<T>) | undefined;
    readonly host?: Partial<SchemaHost<T>> | undefined;
    readonly parts?: PartRegistry | undefined;
    readonly createBindable?: BindableFactory | undefined;
    readonly onChange?: VoidFn | undefined;
}

/** Strips `undefined` keys without cloning nested object references. */
export function compactProps<P extends Dict>(props: Partial<P>): Partial<P> {
    const result: Dict = {};
    for (const key of Object.keys(props)) {
        const value = props[key];
        if (value !== undefined) {
            result[key] = value;
        }
    }
    return result as Partial<P>;
}

/** Creates a synchronous, platform-neutral FSM service. */
export function createService<T extends MachineSchema>(
    machine: Machine<T>,
    options: ServiceOptions<T> = {},
) {
    let rawProps: MachineProps<T> = options.props ?? {};
    let normalizedProps: SchemaProps<T> =
        machine.props?.({ props: compactProps(rawProps) }) ??
        (rawProps as SchemaProps<T>);

    const host = (options.host ?? {}) as SchemaHost<T>;
    const parts = options.parts ?? createPartRegistry();
    const bindableFactory: BindableFactory =
        options.createBindable ??
        ((config) => createBindable(config, options.onChange));

    const prop: PropFn<SchemaProps<T>> = options.getProps
        ? (key) => options.getProps!()[key]
        : (key) => normalizedProps[key];

    let status: MachineStatusValue = MachineStatus.NotStarted;
    let currentEvent = { type: "" } as SchemaEvent<T>;
    let previousEvent: SchemaEvent<T> | null = null;
    let activeTransition: Transition<T> | null = null;
    const effectCleanups = new Map<string, VoidFn>();

    const getEvent = () =>
        Object.assign({}, currentEvent, {
            current: () => currentEvent,
            previous: () => previousEvent,
        });

    const tracker = createTracker(() => status === MachineStatus.Stopped);

    const contextBindables = machine.context?.({
        prop,
        bindable: bindableFactory,
        getContext: () => ctx,
        getComputed: () => computed,
        getRefs: () => refs,
        getEvent,
        host,
        parts,
    });

    const ctx: BindableContext<SchemaContext<T>> = {
        get(key) {
            return contextBindables?.[
                key
            ].get() as SchemaContext<T>[typeof key];
        },
        set(key, value) {
            contextBindables?.[key].set(value);
            if (status === MachineStatus.Started) {
                tracker.check();
            }
        },
        initial(key) {
            return contextBindables?.[key]
                .initial as SchemaContext<T>[typeof key];
        },
        hash(key) {
            const b = contextBindables?.[key];
            return b ? b.hash(b.get()) : "";
        },
    };

    const refs = createRefs<SchemaRefs<T>>(
        machine.refs?.({ prop, context: ctx, host, parts }) ??
            ({} as SchemaRefs<T>),
    );

    const computed: ComputedFn<SchemaComputed<T>> = (key) => {
        const fn = machine.computed?.[key];
        if (!fn) {
            throw new Error(
                `[fsm-core] No computed definition for "${String(key)}"`,
            );
        }
        return fn({
            context: ctx,
            prop,
            refs,
            computed,
            event: currentEvent,
            host,
            parts,
        });
    };

    const keepEffect = (path: string, cleanup: VoidFn | undefined) => {
        if (!cleanup) return;
        if (status !== MachineStatus.Started) {
            cleanup();
            return;
        }
        const existing = effectCleanups.get(path);
        effectCleanups.set(
            path,
            existing ? () => runCleanups([existing, cleanup]) : cleanup,
        );
    };

    const stateBindable = bindableFactory<SchemaState<T>>(() => ({
        defaultValue: resolveStateValue(
            machine,
            machine.initialState({ prop }),
        ),
        onChange(nextState, prevState) {
            const { exiting, entering } = getExitEnterStates(
                machine,
                prevState,
                nextState,
                activeTransition?.reenter,
            );
            const exitingCleanups: VoidFn[] = [];
            for (const item of exiting) {
                const cleanup = effectCleanups.get(item.path);
                if (cleanup) {
                    effectCleanups.delete(item.path);
                    exitingCleanups.push(cleanup);
                }
            }
            runCleanups(exitingCleanups);
            for (const item of exiting) {
                if (status !== MachineStatus.Started) return;
                runActions(item.state?.exit);
            }
            if (status !== MachineStatus.Started) return;
            runActions(activeTransition?.actions);
            for (const item of entering) {
                if (status !== MachineStatus.Started) return;
                keepEffect(item.path, runEffects(item.state?.effects));
            }
            if (prevState === INIT_STATE) {
                if (status !== MachineStatus.Started) return;
                runActions(machine.entry);
                if (status !== MachineStatus.Started) return;
                keepEffect(INIT_STATE, runEffects(machine.effects));
            }
            for (const item of entering) {
                if (status !== MachineStatus.Started) return;
                runActions(item.state?.entry);
            }
        },
    }));

    const stateApi: StateApi<T> = {
        get: () => stateBindable.get(),
        matches(...values) {
            const current = stateBindable.get();
            return values.some((v) => matchesState(current, v));
        },
        hasTag(tag) {
            return hasTag(machine, stateBindable.get(), tag);
        },
    };

    const getParams = (): Params<T> => ({
        state: stateApi,
        context: ctx,
        prop,
        refs,
        computed,
        event: getEvent(),
        send,
        action: runActions,
        guard: evalGuard,
        track: tracker.track,
        choose,
        host,
        parts,
    });

    const runActions = (keys: ActionsOrFn<T> | undefined): void => {
        const list = typeof keys === "function" ? keys(getParams()) : keys;
        if (!list) return;
        for (const item of list as readonly ActionKey<T>[]) {
            if (typeof item === "function") {
                item(getParams());
            } else {
                const fn = machine.implementations?.actions?.[item];
                fn?.(getParams());
            }
        }
    };

    const evalGuard = (key: GuardKey<T>): boolean => {
        if (typeof key === "function") return key(getParams());
        const fn = machine.implementations?.guards?.[key];
        return fn ? fn(getParams()) : false;
    };

    const runEffects = (
        keys: EffectsOrFn<T> | undefined,
    ): VoidFn | undefined => {
        if (status !== MachineStatus.Started) return undefined;
        const list = typeof keys === "function" ? keys(getParams()) : keys;
        if (!list || list.length === 0) return undefined;
        const cleanups: VoidFn[] = [];
        try {
            for (const item of list as readonly EffectKey<T>[]) {
                if (status !== MachineStatus.Started) break;
                const cleanup =
                    typeof item === "function"
                        ? item(getParams())
                        : machine.implementations?.effects?.[item]?.(
                              getParams(),
                          );
                if (typeof cleanup === "function") {
                    cleanups.push(cleanup);
                }
            }
        } catch (error) {
            try {
                runCleanups(cleanups);
            } catch {
                // Preserve the setup error as the primary failure.
            }
            throw error;
        }
        if (status !== MachineStatus.Started) {
            runCleanups(cleanups);
            return undefined;
        }
        if (cleanups.length === 0) return undefined;
        return () => runCleanups(cleanups);
    };

    const choose = (
        transitions: readonly Transition<T>[],
    ): Transition<T> | undefined => {
        for (const t of transitions) {
            if (!t.guard) return t;
            if (evalGuard(t.guard)) return t;
        }
        return undefined;
    };

    // Synchronous dispatch with FIFO queue for re-entrant sends during a transition.
    const queue: SchemaEvent<T>[] = [];
    let processing = false;

    const processEvent = (sent: SchemaEvent<T>) => {
        if (status !== MachineStatus.Started) return;
        previousEvent = currentEvent;
        currentEvent = sent;

        const current = stateBindable.get();
        let chosen: Transition<T> | undefined;
        let source = "";
        for (const layer of findTransitionLayers(machine, current, sent.type)) {
            const candidate = choose(layer.transitions);
            if (candidate) {
                chosen = candidate;
                source = layer.source;
                break;
            }
        }
        if (!chosen) return;

        activeTransition = chosen;
        const target = resolveStateValue(
            machine,
            chosen.target ?? current,
            source,
        );

        if (target !== current) {
            stateBindable.set(target);
        } else if (chosen.reenter) {
            stateBindable.invoke(current, current);
        } else {
            runActions(chosen.actions);
        }
        activeTransition = null;
        tracker.check();
    };

    const drainQueue = () => {
        while (queue.length > 0 && status === MachineStatus.Started) {
            const next = queue.shift()!;
            processEvent(next);
        }
    };

    const send = (sent: SchemaEvent<T>): void => {
        if (status !== MachineStatus.Started) return;
        if (processing) {
            queue.push(sent);
            return;
        }
        processing = true;
        try {
            processEvent(sent);
            drainQueue();
        } catch (error) {
            queue.length = 0;
            activeTransition = null;
            throw error;
        } finally {
            processing = false;
        }
    };

    const start = () => {
        if (status === MachineStatus.Started) return;
        status = MachineStatus.Started;
        activeTransition = null;
        processing = true;
        try {
            stateBindable.invoke(
                stateBindable.get(),
                INIT_STATE as SchemaState<T>,
            );
            tracker.check();
            drainQueue();
        } catch (error) {
            queue.length = 0;
            activeTransition = null;
            throw error;
        } finally {
            processing = false;
        }
    };

    const stop = () => {
        if (status !== MachineStatus.Started) return;
        status = MachineStatus.Stopped;
        queue.length = 0;
        const cleanups = [...effectCleanups.values()];
        effectCleanups.clear();
        activeTransition = null;
        let firstError: unknown;
        let hasError = false;
        try {
            runCleanups(cleanups);
        } catch (error) {
            firstError = error;
            hasError = true;
        }
        try {
            runActions(machine.exit);
        } catch (error) {
            if (!hasError) {
                firstError = error;
                hasError = true;
            }
        }
        if (hasError) throw firstError;
    };

    const flushWatch = () => {
        if (status === MachineStatus.Started) {
            tracker.check();
        }
    };

    const updateProps = (
        nextProps: MachineProps<T>,
        options?: { readonly flushWatch?: boolean | undefined },
    ) => {
        rawProps = nextProps;
        normalizedProps =
            machine.props?.({ props: compactProps(rawProps) }) ??
            (rawProps as SchemaProps<T>);
        if (options?.flushWatch !== false) {
            flushWatch();
        }
    };

    machine.watch?.(getParams());

    return {
        state: stateApi,
        context: ctx,
        computed,
        refs,
        prop,
        host,
        parts,
        send,
        get event() {
            return getEvent();
        },
        getStatus: () => status,
        start,
        stop,
        updateProps,
        flushWatch,
    };
}
