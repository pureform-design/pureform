// Core types for @pureform/fsm-core. Zero DOM or runtime globals.

export type Dict<T = unknown> = Record<string, T>;

export type MaybeFn<T, P> = T | ((params: P) => T);

export type VoidFn = () => void;

export const MachineStatus = {
    NotStarted: "NotStarted",
    Started: "Started",
    Stopped: "Stopped",
} as const;

export type MachineStatusValue =
    (typeof MachineStatus)[keyof typeof MachineStatus];

export interface EventObject {
    readonly type: string;
    readonly [key: string]: unknown;
}

export interface MachineSchema {
    props?: Dict;
    context?: Dict;
    computed?: Dict;
    refs?: Dict;
    state?: string;
    tag?: string;
    event?: EventObject;
    action?: string;
    guard?: string;
    effect?: string;
    ports?: Dict;
}

export type SchemaProps<T extends MachineSchema> = T["props"] extends Dict
    ? T["props"]
    : Dict;

export type SchemaContext<T extends MachineSchema> = T["context"] extends Dict
    ? T["context"]
    : Dict;

export type SchemaComputed<T extends MachineSchema> = T["computed"] extends Dict
    ? T["computed"]
    : Dict;

export type SchemaRefs<T extends MachineSchema> = T["refs"] extends Dict
    ? T["refs"]
    : Dict;

export type SchemaState<T extends MachineSchema> = T["state"] extends string
    ? T["state"]
    : string;

export type SchemaTag<T extends MachineSchema> = T["tag"] extends string
    ? T["tag"]
    : string;

export type SchemaEvent<T extends MachineSchema> =
    T["event"] extends EventObject ? T["event"] : EventObject;

export type SchemaAction<T extends MachineSchema> = T["action"] extends string
    ? T["action"]
    : string;

export type SchemaGuard<T extends MachineSchema> = T["guard"] extends string
    ? T["guard"]
    : string;

export type SchemaEffect<T extends MachineSchema> = T["effect"] extends string
    ? T["effect"]
    : string;

export type SchemaPorts<T extends MachineSchema> = T["ports"] extends Dict
    ? T["ports"]
    : Dict;

export type PropFn<P extends Dict> = <K extends keyof P>(key: K) => P[K];

export interface BindableConfig<V> {
    readonly value?: V | undefined;
    readonly defaultValue?: V | undefined;
    readonly onChange?: ((value: V, prev: V) => void) | undefined;
    readonly isEqual?: ((a: V, b: V) => boolean) | undefined;
    readonly hash?: ((value: V) => string) | undefined;
}

export interface Bindable<V> {
    readonly initial: V;
    readonly controlled: boolean;
    get(): V;
    set(value: V | ((prev: V) => V)): void;
    invoke(next: V, prev: V): void;
    hash(value: V): string;
}

export type BindableFactory = <V>(
    config: () => BindableConfig<V>,
) => Bindable<V>;

export interface BindableContext<C extends Dict> {
    get<K extends keyof C>(key: K): C[K];
    set<K extends keyof C>(key: K, value: C[K] | ((prev: C[K]) => C[K])): void;
    initial<K extends keyof C>(key: K): C[K];
    hash<K extends keyof C>(key: K): string;
}

export interface Refs<R extends Dict> {
    get<K extends keyof R>(key: K): R[K];
    set<K extends keyof R>(key: K, value: R[K]): void;
}

export type ComputedFn<C extends Dict> = <K extends keyof C>(key: K) => C[K];

export interface StateApi<T extends MachineSchema> {
    get(): SchemaState<T>;
    matches(...values: SchemaState<T>[]): boolean;
    hasTag(tag: SchemaTag<T>): boolean;
}

export interface PartHandle {
    readonly target: unknown;
}

export interface PartRegistry {
    bind(part: string, target: unknown): void;
    unbind(part: string, target?: unknown): void;
    get<E = unknown>(part: string): E | null;
    has(part: string): boolean;
    subscribe(part: string, listener: (target: unknown | null) => void): VoidFn;
}

export type TrackFn = (deps: () => readonly unknown[], effect: VoidFn) => void;

export type SendFn<E extends EventObject> = (event: E) => void;

export interface EventContext<E extends EventObject> {
    readonly current: () => E;
    readonly previous: () => E | null;
}

export type ActionKey<T extends MachineSchema> =
    | SchemaAction<T>
    | ((params: Params<T>) => void);

export type ActionsOrFn<T extends MachineSchema> =
    | readonly ActionKey<T>[]
    | ((params: Params<T>) => readonly ActionKey<T>[] | undefined);

export type GuardKey<T extends MachineSchema> =
    | SchemaGuard<T>
    | ((params: Params<T>) => boolean);

export type EffectKey<T extends MachineSchema> =
    | SchemaEffect<T>
    | ((params: Params<T>) => VoidFn | void);

export type EffectsOrFn<T extends MachineSchema> =
    | readonly EffectKey<T>[]
    | ((params: Params<T>) => readonly EffectKey<T>[] | undefined);

export interface Transition<T extends MachineSchema> {
    readonly target?: SchemaState<T> | undefined;
    readonly actions?: readonly ActionKey<T>[] | undefined;
    readonly guard?: GuardKey<T> | undefined;
    readonly reenter?: boolean | undefined;
}

export type TransitionConfig<T extends MachineSchema> =
    | SchemaState<T>
    | Transition<T>
    | readonly Transition<T>[];

export type TransitionRecord<T extends MachineSchema> = Partial<
    Record<SchemaEvent<T>["type"] | "*", TransitionConfig<T>>
>;

export interface StateNode<T extends MachineSchema> {
    readonly initial?: string | undefined;
    readonly tags?: readonly SchemaTag<T>[] | undefined;
    readonly entry?: ActionsOrFn<T> | undefined;
    readonly exit?: ActionsOrFn<T> | undefined;
    readonly effects?: EffectsOrFn<T> | undefined;
    readonly on?: TransitionRecord<T> | undefined;
    readonly states?: Record<string, StateNode<T>> | undefined;
}

export interface ContextInitParams<T extends MachineSchema> {
    readonly prop: PropFn<SchemaProps<T>>;
    readonly bindable: BindableFactory;
    readonly getContext: () => BindableContext<SchemaContext<T>>;
    readonly getComputed: () => ComputedFn<SchemaComputed<T>>;
    readonly getRefs: () => Refs<SchemaRefs<T>>;
    readonly getEvent: () => SchemaEvent<T> & EventContext<SchemaEvent<T>>;
    readonly ports: SchemaPorts<T>;
    readonly parts: PartRegistry;
}

export interface ComputedParams<T extends MachineSchema> {
    readonly context: BindableContext<SchemaContext<T>>;
    readonly prop: PropFn<SchemaProps<T>>;
    readonly refs: Refs<SchemaRefs<T>>;
    readonly computed: ComputedFn<SchemaComputed<T>>;
    readonly event: SchemaEvent<T>;
    readonly ports: SchemaPorts<T>;
    readonly parts: PartRegistry;
}

export interface Params<T extends MachineSchema> {
    readonly state: StateApi<T>;
    readonly context: BindableContext<SchemaContext<T>>;
    readonly prop: PropFn<SchemaProps<T>>;
    readonly refs: Refs<SchemaRefs<T>>;
    readonly computed: ComputedFn<SchemaComputed<T>>;
    readonly event: SchemaEvent<T> & EventContext<SchemaEvent<T>>;
    readonly send: SendFn<SchemaEvent<T>>;
    readonly action: (keys: ActionsOrFn<T> | undefined) => void;
    readonly guard: (key: GuardKey<T>) => boolean;
    readonly track: TrackFn;
    readonly choose: (
        transitions: readonly Transition<T>[],
    ) => Transition<T> | undefined;
    readonly ports: SchemaPorts<T>;
    readonly parts: PartRegistry;
}

export interface MachineImplementations<T extends MachineSchema> {
    readonly actions?: Partial<
        Record<SchemaAction<T>, (params: Params<T>) => void>
    >;
    readonly guards?: Partial<
        Record<SchemaGuard<T>, (params: Params<T>) => boolean>
    >;
    readonly effects?: Partial<
        Record<SchemaEffect<T>, (params: Params<T>) => VoidFn | void>
    >;
}

export interface MachineDefinition<T extends MachineSchema> {
    readonly id?: string | undefined;
    readonly props?: (params: {
        props: Partial<SchemaProps<T>>;
    }) => SchemaProps<T>;
    readonly initialState: (params: {
        prop: PropFn<SchemaProps<T>>;
    }) => SchemaState<T>;
    readonly context?: (params: ContextInitParams<T>) => {
        [K in keyof SchemaContext<T>]: Bindable<SchemaContext<T>[K]>;
    };
    readonly refs?: (params: {
        prop: PropFn<SchemaProps<T>>;
        context: BindableContext<SchemaContext<T>>;
        ports: SchemaPorts<T>;
        parts: PartRegistry;
    }) => SchemaRefs<T>;
    readonly computed?: {
        [K in keyof SchemaComputed<T>]: (
            params: ComputedParams<T>,
        ) => SchemaComputed<T>[K];
    };
    readonly entry?: ActionsOrFn<T> | undefined;
    readonly exit?: ActionsOrFn<T> | undefined;
    readonly effects?: EffectsOrFn<T> | undefined;
    readonly on?: TransitionRecord<T> | undefined;
    readonly states?: Record<string, StateNode<T>> | undefined;
    readonly watch?: ((params: Params<T>) => void) | undefined;
    readonly implementations?: MachineImplementations<T> | undefined;
}

export type Machine<T extends MachineSchema> = MachineDefinition<T>;

export type MachineProps<T extends MachineSchema> = {
    [K in keyof SchemaProps<T>]?: SchemaProps<T>[K] | undefined;
};

export interface Service<T extends MachineSchema> {
    readonly state: StateApi<T>;
    readonly context: BindableContext<SchemaContext<T>>;
    readonly computed: ComputedFn<SchemaComputed<T>>;
    readonly refs: Refs<SchemaRefs<T>>;
    readonly prop: PropFn<SchemaProps<T>>;
    readonly ports: SchemaPorts<T>;
    readonly parts: PartRegistry;
    readonly send: SendFn<SchemaEvent<T>>;
    readonly event: SchemaEvent<T> & EventContext<SchemaEvent<T>>;
    getStatus(): MachineStatusValue;
    start(): void;
    stop(): void;
    updateProps(
        props: MachineProps<T>,
        options?: { readonly flushWatch?: boolean | undefined },
    ): void;
    flushWatch(): void;
}
