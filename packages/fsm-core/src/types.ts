// Core types for @pureform/fsm-core. Zero DOM or runtime globals.

export type Dict<T = unknown> = Record<string, T>;

export type EmptyRecord = Record<never, never>;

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
}

export interface MachineSchema {
    props?: Dict;
    context?: Dict;
    computed?: Dict;
    refs?: Dict;
    state?: string;
    tag?: string;
    part?: string;
    event?: EventObject;
    action?: string;
    guard?: string;
    effect?: string;
    host?: Dict;
}

export type SchemaProps<T extends MachineSchema> = T["props"] extends Dict
    ? T["props"]
    : EmptyRecord;

export type SchemaContext<T extends MachineSchema> = T["context"] extends Dict
    ? T["context"]
    : EmptyRecord;

export type SchemaComputed<T extends MachineSchema> = T["computed"] extends Dict
    ? T["computed"]
    : EmptyRecord;

export type SchemaRefs<T extends MachineSchema> = T["refs"] extends Dict
    ? T["refs"]
    : EmptyRecord;

export type SchemaState<T extends MachineSchema> = T["state"] extends string
    ? T["state"]
    : string;

export type SchemaTag<T extends MachineSchema> = T["tag"] extends string
    ? T["tag"]
    : never;

export type SchemaPart<T extends MachineSchema> = T["part"] extends string
    ? T["part"]
    : string;

export type SchemaEvent<T extends MachineSchema> =
    T["event"] extends EventObject ? T["event"] : EventObject;

export type SchemaAction<T extends MachineSchema> = T["action"] extends string
    ? T["action"]
    : never;

export type SchemaGuard<T extends MachineSchema> = T["guard"] extends string
    ? T["guard"]
    : never;

export type SchemaEffect<T extends MachineSchema> = T["effect"] extends string
    ? T["effect"]
    : never;

export type SchemaHost<T extends MachineSchema> = T["host"] extends Dict
    ? T["host"]
    : EmptyRecord;

/** Extracts top-level state segment names from a dot-delimited state union. */
export type TopLevelState<S extends string> =
    S extends `${infer Parent}.${string}` ? Parent : S;

/** Extracts child state paths under a given `Parent` segment. */
export type ChildState<
    S extends string,
    Parent extends string,
> = string extends S
    ? string
    : S extends `${Parent}.${infer Child}`
      ? Child
      : never;

/** Narrows event union `E` to the variant matching event type `K`. */
export type EventForType<
    E extends EventObject,
    K extends string,
> = string extends K
    ? E
    : Extract<E, { readonly type: K }> extends never
      ? E
      : Extract<E, { readonly type: K }>;

type StateParentPrefix<S extends string> =
    S extends `${infer Head}.${infer Rest}`
        ? Head | `${Head}.${StateParentPrefix<Rest>}`
        : never;

/** All valid state names including parent prefixes (e.g. `"open"` and `"open.menu"` for `"open.menu.idle"`). */
export type StateMatchValue<S extends string> = string extends S
    ? string
    : S | StateParentPrefix<S>;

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
    matches(...values: StateMatchValue<SchemaState<T>>[]): boolean;
    hasTag(tag: SchemaTag<T>): boolean;
}

export interface PartHandle {
    readonly target: unknown;
}

export interface PartRegistry<P extends string = string> {
    bind(part: P, target: unknown): void;
    unbind(part: P, target?: unknown): void;
    get<E = unknown>(part: P): E | null;
    has(part: P): boolean;
    subscribe(part: P, listener: (target: unknown) => void): VoidFn;
}

export type TrackFn = (deps: () => readonly unknown[], effect: VoidFn) => void;

export type SendFn<E extends EventObject> = (event: E) => void;

export interface EventContext<E extends EventObject> {
    readonly current: () => E;
    readonly previous: () => E | null;
}

export type ActionKey<
    T extends MachineSchema,
    E extends EventObject = SchemaEvent<T>,
> = SchemaAction<T> | ((params: Params<T, E>) => void);

export type ActionsOrFn<
    T extends MachineSchema,
    E extends EventObject = SchemaEvent<T>,
> =
    | readonly ActionKey<T, E>[]
    | ((params: Params<T, E>) => readonly ActionKey<T, E>[] | undefined);

export type GuardKey<
    T extends MachineSchema,
    E extends EventObject = SchemaEvent<T>,
> = SchemaGuard<T> | ((params: Params<T, E>) => boolean);

export type EffectKey<T extends MachineSchema> =
    | SchemaEffect<T>
    | ((params: Params<T>) => VoidFn | void);

export type EffectsOrFn<T extends MachineSchema> =
    | readonly EffectKey<T>[]
    | ((params: Params<T>) => readonly EffectKey<T>[] | undefined);

export interface Transition<
    T extends MachineSchema,
    E extends EventObject = SchemaEvent<T>,
> {
    readonly target?: StateMatchValue<SchemaState<T>> | undefined;
    readonly actions?: readonly ActionKey<T, E>[] | undefined;
    readonly guard?: GuardKey<T, E> | undefined;
    readonly reenter?: boolean | undefined;
}

export type TransitionConfig<
    T extends MachineSchema,
    E extends EventObject = SchemaEvent<T>,
> =
    | StateMatchValue<SchemaState<T>>
    | Transition<T, E>
    | readonly Transition<T, E>[];

export type TransitionRecord<T extends MachineSchema> = {
    readonly [K in SchemaEvent<T>["type"]]?: TransitionConfig<
        T,
        EventForType<SchemaEvent<T>, K>
    >;
} & {
    readonly "*"?: TransitionConfig<T, SchemaEvent<T>>;
};

export type StateNodeMap<
    T extends MachineSchema,
    S extends string = SchemaState<T>,
> = {
    readonly [K in TopLevelState<S>]?: StateNode<T, ChildState<S, K>>;
};

export interface StateNode<
    T extends MachineSchema,
    Child extends string = never,
> {
    readonly initial?: [Child] extends [never]
        ? undefined
        : TopLevelState<Child> | undefined;
    readonly tags?: readonly SchemaTag<T>[] | undefined;
    readonly entry?: ActionsOrFn<T> | undefined;
    readonly exit?: ActionsOrFn<T> | undefined;
    readonly effects?: EffectsOrFn<T> | undefined;
    readonly on?: TransitionRecord<T> | undefined;
    readonly states?: [Child] extends [never]
        ? undefined
        : StateNodeMap<T, Child> | undefined;
}

export interface ContextInitParams<T extends MachineSchema> {
    readonly prop: PropFn<SchemaProps<T>>;
    readonly bindable: BindableFactory;
    readonly getContext: () => BindableContext<SchemaContext<T>>;
    readonly getComputed: () => ComputedFn<SchemaComputed<T>>;
    readonly getRefs: () => Refs<SchemaRefs<T>>;
    readonly getEvent: () => SchemaEvent<T> & EventContext<SchemaEvent<T>>;
    readonly host: SchemaHost<T>;
    readonly parts: PartRegistry<SchemaPart<T>>;
}

export interface ComputedParams<T extends MachineSchema> {
    readonly context: BindableContext<SchemaContext<T>>;
    readonly prop: PropFn<SchemaProps<T>>;
    readonly refs: Refs<SchemaRefs<T>>;
    readonly computed: ComputedFn<SchemaComputed<T>>;
    readonly event: SchemaEvent<T>;
    readonly host: SchemaHost<T>;
    readonly parts: PartRegistry<SchemaPart<T>>;
}

export interface Params<
    T extends MachineSchema,
    E extends EventObject = SchemaEvent<T>,
> {
    readonly state: StateApi<T>;
    readonly context: BindableContext<SchemaContext<T>>;
    readonly prop: PropFn<SchemaProps<T>>;
    readonly refs: Refs<SchemaRefs<T>>;
    readonly computed: ComputedFn<SchemaComputed<T>>;
    readonly event: E & EventContext<SchemaEvent<T>>;
    readonly send: SendFn<SchemaEvent<T>>;
    readonly action: (keys: ActionsOrFn<T, E> | undefined) => void;
    readonly guard: (key: GuardKey<T, E>) => boolean;
    readonly track: TrackFn;
    readonly choose: (
        transitions: readonly Transition<T, E>[],
    ) => Transition<T, E> | undefined;
    readonly host: SchemaHost<T>;
    readonly parts: PartRegistry<SchemaPart<T>>;
}

export type MachineImplementations<T extends MachineSchema> = ([
    SchemaAction<T>,
] extends [never]
    ? { readonly actions?: undefined }
    : {
          readonly actions: Readonly<
              Record<SchemaAction<T>, (params: Params<T>) => void>
          >;
      }) &
    ([SchemaGuard<T>] extends [never]
        ? { readonly guards?: undefined }
        : {
              readonly guards: Readonly<
                  Record<SchemaGuard<T>, (params: Params<T>) => boolean>
              >;
          }) &
    ([SchemaEffect<T>] extends [never]
        ? { readonly effects?: undefined }
        : {
              readonly effects: Readonly<
                  Record<SchemaEffect<T>, (params: Params<T>) => VoidFn | void>
              >;
          });

type HasImplementations<T extends MachineSchema> = [
    SchemaAction<T> | SchemaGuard<T> | SchemaEffect<T>,
] extends [never]
    ? false
    : true;

export type MachineDefinition<T extends MachineSchema> = {
    readonly id?: string | undefined;
    readonly props?: (params: {
        props: Partial<SchemaProps<T>>;
    }) => SchemaProps<T>;
    readonly initialState: (params: {
        prop: PropFn<SchemaProps<T>>;
    }) => StateMatchValue<SchemaState<T>>;
    readonly context?: (params: ContextInitParams<T>) => {
        [K in keyof SchemaContext<T>]: Bindable<SchemaContext<T>[K]>;
    };
    readonly refs?: (params: {
        prop: PropFn<SchemaProps<T>>;
        context: BindableContext<SchemaContext<T>>;
        host: SchemaHost<T>;
        parts: PartRegistry<SchemaPart<T>>;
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
    readonly states?: StateNodeMap<T> | undefined;
    readonly watch?: ((params: Params<T>) => void) | undefined;
} & (HasImplementations<T> extends true
    ? { readonly implementations: MachineImplementations<T> }
    : { readonly implementations?: MachineImplementations<T> | undefined });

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
    readonly host: SchemaHost<T>;
    readonly parts: PartRegistry<SchemaPart<T>>;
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
