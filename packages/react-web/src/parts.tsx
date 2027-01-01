// What a component's parts are built from. `useComponent` ties an anatomy to the registry: one
// `useClasses` call for every slot. Each part's props then merge, in order: the machine's part
// props, `data-scope`/`data-pf-part`/`data-testid`, the `data-pf-*` state attributes, the
// registry's class and token style, the provider's `slotProps`, and the user's props. Classes join
// (registry first), styles merge, handlers all run, and other keys take the last defined value.

import type {
    ComponentAnatomy,
    IndicationAnatomy,
    PartName,
    TestIdOverride,
} from "@pureform/anatomy";
import {
    hasSlotAs,
    isIconPart,
    isPerInstance,
    isUnstyled,
    warnOnce,
    withProvidedTokens,
} from "@pureform/binding-core";
import type {
    InnerProps,
    MenuScopeInstances,
    PartInstances,
    PartStates,
    SlotKeyedEach,
    Unstyled,
} from "@pureform/binding-core";
import type { InteractionSource } from "@pureform/binding-core/interaction";
import {
    appearanceMessage,
    FORWARDED_SLOT_PROPS,
    isForwardedSlotProps,
    partSources,
    providerPartAs,
    withoutAppearance,
} from "@pureform/binding-web";
import type { ClassValue } from "@pureform/binding-web";
import { resolveWebSlotCustomization } from "@pureform/binding-web";
import { componentIndicationTokens } from "@pureform/binding-web/indication";
import type { Indication } from "@pureform/binding-web/indication";
import { holdsLayer, indicationRoles } from "@pureform/binding-web/indication";
import type {
    ComponentName,
    InstanceTokens,
    Selection,
} from "@pureform/styling";
import type { ClassSlots, SlotClasses } from "@pureform/styling-web";
import {
    createElement,
    type CSSProperties,
    type ElementType,
    type ReactElement,
    type ReactNode,
    type Ref,
    type RefCallback,
    useCallback,
    useContext,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from "react";

import { useClasses } from "./classes";
import { isDev, isServer } from "./env";
import { IconPartContext } from "./icon-style";
import {
    usePartIndication,
    useIndicationScope,
    withForwarded,
} from "./indication";
import type { IndicationScope, PartIndication } from "./indication";
import { PortalTokenStyleContext } from "./portal";
import { combinePartProps } from "./props";
import type { PartProps } from "./props";
import { useProvidedTokens } from "./provided-tokens";
import { useComponentState } from "./provider";

/** The registry name an anatomy's component is registered under. */
export type ComponentOf<A extends ComponentAnatomy> = A["name"] & ComponentName;

/** What `useComponent` takes, from Root's props. */
export interface ComponentOptions<A extends ComponentAnatomy> {
    /** The variants and instance tokens, over the provider's defaults. A new object every render
     *  is fine: the classes are memoized on its value. */
    readonly selection: Selection<ComponentOf<A>>;
    /** Root's `testId`: a prefix for every part's test id, or ids by part. */
    readonly testId?: TestIdOverride<PartName<A>> | undefined;
    /** Root's `unstyled`: every part, or some, without the registry's styles. */
    readonly unstyled?: Unstyled<PartName<A>> | undefined;
    /** Root's `indication` prop, over the provider's. Its tokens go on Root, as instance tokens
     *  do, for a component whose anatomy has an indication entry. */
    readonly indication?: Indication | undefined;
    /** The source the component's machine emits to, which the parts its anatomy's indication
     *  entry names draw from. A composite's item parts pass their own to `render`. */
    readonly interactionSource?: InteractionSource | undefined;
    /** Whether the component shows indication now: a card or a list item only with an action.
     *  Always, by default. */
    readonly interactive?: boolean | undefined;
    /** Whether one of its anatomy's indication entries shows now, while it's interactive: a
     *  card's root entry while Root acts, its action area's otherwise. Every entry, by default. */
    readonly entryActive?: ((entry: IndicationAnatomy) => boolean) | undefined;
}

/** What a part merges besides its anatomy's attributes and the registry's classes. */
export interface PartOptions {
    /** The machine's props for the part (`api.getRootProps()`), spread first. */
    readonly machine?: object | undefined;
    /** The states the part marks with `data-pf-*` attributes (`{ pressed: api.pressed }`). */
    readonly states?: PartStates | undefined;
    /** The user's props for the part, spread last; `className` and `style` merge. `children`
     *  and `ref` aren't spread: `render` places them. */
    readonly props?: object | undefined;
    /** The part's own `unstyled`. */
    readonly unstyled?: boolean | undefined;
    /** The component whose provider key (`datePicker.cell`) also reaches the part: a picker's
     *  calendar cells, which are another component's. */
    readonly owner?:
        | { readonly component: string; readonly part: string }
        | undefined;
}

/** What `render` takes on top of `PartOptions`. */
export interface RenderOptions extends PartOptions {
    /** The element the part renders by default: `"button"`, `"span"`. */
    readonly element: ElementType;
    /** The user's `as`: another element or a component (`as={Link}`) to render instead. */
    readonly as?: ElementType | undefined;
    /** A direct render callback `(props) => ReactNode`, called without changing element identity. */
    readonly render?:
        | ((props: Record<string, unknown>) => ReactNode)
        | undefined;
    /** A ref of the component's own, alongside the user's. */
    readonly ref?: Ref<HTMLElement> | undefined;
    /** The source of the item this part belongs to, for a composite's parts that show an item's
     *  indication; others draw from the component's. */
    readonly interactionSource?: InteractionSource | undefined;
}

/** The means to build a component's parts. */
export interface PartScope<A extends ComponentAnatomy> {
    readonly anatomy: A;
    /** A part's merged props, to spread: `<span {...scope.part("label", …)} />`. */
    part(part: PartName<A>, options?: PartOptions): PartProps;
    /** A part rendered: its element (or `as`), merged props, the user's `ref` and `children`. An
     *  icon part also provides its element to `useIconStyle()`. */
    render(part: PartName<A>, options: RenderOptions): ReactElement;
}

/** A component's classes and the means to build its parts. */
export interface ComponentScope<
    A extends ComponentAnatomy,
> extends PartScope<A> {
    /** Every slot's classes, from one `useClasses` call. */
    readonly classes: ClassSlots<ComponentOf<A>>;
}

/** What `useUnstyledComponent` takes: `useComponent`'s options without a selection. */
export type UnstyledComponentOptions<A extends ComponentAnatomy> = Omit<
    ComponentOptions<A>,
    "selection" | "unstyled"
>;

type RefCleanup = () => void;

const assign = <T,>(
    ref: Ref<T> | undefined,
    value: T | null,
): RefCleanup | undefined => {
    if (typeof ref === "function") {
        const cleanup = ref(value);
        return typeof cleanup === "function" ? cleanup : () => ref(null);
    }
    if (ref) {
        ref.current = value;
        return () => {
            ref.current = null;
        };
    }
    return undefined;
};

/** One callback ref that sets every ref given, and clears them (or runs their cleanups) on
 *  detach. */
export const mergeRefs =
    <T,>(...refs: readonly (Ref<T> | undefined)[]): RefCallback<T> =>
    (value) => {
        const cleanups = refs.map((ref) => assign(ref, value));
        return () => {
            for (const cleanup of cleanups) cleanup?.();
        };
    };

interface PartElementProps {
    readonly tag: ElementType;
    readonly render?:
        | ((props: Record<string, unknown>) => ReactNode)
        | undefined;
    readonly props: PartProps;
    readonly icon: boolean;
    readonly ownRef: Ref<HTMLElement> | undefined;
    readonly machineRef: Ref<HTMLElement> | undefined;
    readonly userRef: Ref<HTMLElement> | undefined;
    readonly children: ReactNode;
}

function applyRef<T>(
    ref: Ref<T> | undefined,
    value: T | null,
): (() => void) | void {
    if (!ref) return;
    if (typeof ref === "function") return ref(value) ?? undefined;
    (ref as { current: T | null }).current = value;
}

const useIsomorphicLayoutEffect = isServer ? () => {} : useLayoutEffect;

export function useStableMergedRefs<T>(
    ...refs: readonly (Ref<T> | undefined)[]
): RefCallback<T> {
    const latestRefs = useRef(refs);
    // oxlint-disable-next-line react/refs -- latest refs are read in the commit ref callback and layout effect
    latestRefs.current = refs;

    const stateRef = useRef<{
        node: T | null;
        refs: (Ref<T> | undefined)[];
        cleanups: ((() => void) | void)[];
    }>({ node: null, refs: [], cleanups: [] });

    useIsomorphicLayoutEffect(() => {
        const state = stateRef.current;
        const nextRefs = latestRefs.current;
        if (state.node !== null) {
            const len = Math.max(state.refs.length, nextRefs.length);
            for (let i = 0; i < len; i++) {
                const prev = state.refs[i];
                const next = nextRefs[i];
                if (prev === next) continue;
                if (state.cleanups[i]) {
                    state.cleanups[i]!();
                    state.cleanups[i] = undefined;
                } else if (prev) {
                    applyRef(prev, null);
                }
                if (next) {
                    state.cleanups[i] = applyRef(next, state.node);
                }
            }
        }
        state.refs = [...nextRefs];
    });

    return useCallback((node: T | null) => {
        const s = stateRef.current;
        if (s.node === node) return;
        if (s.node !== null) {
            for (let i = 0; i < s.refs.length; i++) {
                if (s.cleanups[i]) {
                    s.cleanups[i]!();
                    s.cleanups[i] = undefined;
                } else if (s.refs[i]) {
                    applyRef(s.refs[i], null);
                }
            }
        }
        s.node = node;
        s.refs = [...latestRefs.current];
        if (node !== null) {
            s.cleanups = s.refs.map((r) => applyRef(r, node));
        }
    }, []);
}

function PartElement({
    tag,
    render,
    props,
    icon,
    ownRef,
    machineRef,
    userRef,
    children,
}: PartElementProps): ReactNode {
    const [element, setElement] = useState<HTMLElement | null>(null);
    const ref = useStableMergedRefs<HTMLElement>(
        icon ? setElement : undefined,
        machineRef,
        ownRef,
        userRef,
    );
    const node = render
        ? render({ ...props, ref })
        : createElement(tag, { ...props, ref }, children);
    if (!icon) return node;
    return <IconPartContext value={element}>{node}</IconPartContext>;
}

interface IndicatedPartElementProps extends PartElementProps {
    readonly indication: PartIndication;
}

// A part its component's indication names: its layer first inside it when it's a surface, and a
// hover or press forwarded from another origin marked on it.
function IndicatedPartElement({
    tag,
    render,
    props,
    icon,
    ownRef,
    machineRef,
    userRef,
    children,
    indication,
}: IndicatedPartElementProps): ReactNode {
    // The element, in state, only for an icon part's context.
    const [element, setElement] = useState<HTMLElement | null>(null);
    const { ref: attach, forwarded, layer } = usePartIndication(indication);
    const ref = useStableMergedRefs<HTMLElement>(
        icon ? setElement : undefined,
        attach,
        machineRef,
        ownRef,
        userRef,
    );
    const merged = { ...withForwarded(props, forwarded), ref };
    // Only a part holding the layer (a surface, or the part an entry names) renders it, in the
    // same place while it comes and goes: a trigger may be a void element (an input).
    const holds = indication.roles.some(({ entry, role }) =>
        holdsLayer(indication.scope.entries[entry], role),
    );
    const node = render
        ? render(merged)
        : holds
          ? createElement(tag, merged, layer, children)
          : createElement(tag, merged, children);
    if (!icon) return node;
    return <IconPartContext value={element}>{node}</IconPartContext>;
}

const createPartScope = <A extends ComponentAnatomy>(
    anatomy: A,
    options: UnstyledComponentOptions<A> & {
        readonly unstyled?: ComponentOptions<A>["unstyled"];
    },
    classes: Readonly<Record<string, SlotClasses>> | undefined,
    slotProps: object | undefined,
    indication?: IndicationScope,
): PartScope<A> => {
    const scope: PartScope<A> = {
        anatomy,
        part(part, partOptions = {}) {
            return combinePartProps(
                partSources({
                    anatomy,
                    part,
                    machine: partOptions.machine,
                    states: partOptions.states,
                    testId: options.testId,
                    unstyled: options.unstyled,
                    partUnstyled: partOptions.unstyled,
                    owner: partOptions.owner,
                    classes,
                    slotProps,
                    props: partOptions.props,
                    warn: isDev ? warnOnce : undefined,
                }),
            ) as PartProps;
        },
        render(part, renderOptions) {
            const user = renderOptions.props as
                | {
                      children?: ReactNode;
                      ref?: Ref<HTMLElement>;
                      as?: ElementType;
                      render?: (props: Record<string, unknown>) => ReactNode;
                  }
                | undefined;
            const renderFn = renderOptions.render ?? user?.render;
            const cleanProps =
                user?.render && user
                    ? Object.fromEntries(
                          Object.entries(user).filter(([k]) => k !== "render"),
                      )
                    : renderOptions.props;
            const cleanOptions = user?.render
                ? { ...renderOptions, props: cleanProps }
                : renderOptions;
            const providerAs = providerPartAs(
                anatomy,
                part,
                slotProps,
                renderOptions.owner,
            ) as ElementType | undefined;
            const tag =
                renderOptions.as ??
                user?.as ??
                providerAs ??
                renderOptions.element;
            const roles = indication
                ? indicationRoles(indication.entries, part)
                : [];
            const machineRef = (
                renderOptions.machine as
                    | { ref?: Ref<HTMLElement> | undefined }
                    | undefined
            )?.ref;
            const element =
                indication && roles.length > 0 ? (
                    <IndicatedPartElement
                        tag={tag}
                        render={renderFn}
                        props={scope.part(part, cleanOptions)}
                        icon={isIconPart(anatomy, part)}
                        ownRef={renderOptions.ref}
                        machineRef={machineRef}
                        userRef={user?.ref}
                        indication={{
                            scope: indication,
                            roles,
                            source:
                                renderOptions.interactionSource ??
                                indication.source,
                            unstyled:
                                isUnstyled(options.unstyled, part) ||
                                !!renderOptions.unstyled,
                        }}
                    >
                        {user?.children}
                    </IndicatedPartElement>
                ) : (
                    <PartElement
                        tag={tag}
                        render={renderFn}
                        props={scope.part(part, cleanOptions)}
                        icon={isIconPart(anatomy, part)}
                        ownRef={renderOptions.ref}
                        machineRef={machineRef}
                        userRef={user?.ref}
                    >
                        {user?.children}
                    </PartElement>
                );
            if (part === "root") {
                return (
                    <RootTokenScope style={classes?.root?.style}>
                        {element}
                    </RootTokenScope>
                );
            }
            return element;
        },
    };
    return scope;
};

function RootTokenScope({
    style,
    children,
}: {
    style: Readonly<Record<string, string>> | undefined;
    children: ReactNode;
}): ReactNode {
    const parent = useContext(PortalTokenStyleContext);
    const merged = useMemo(
        () => (!style ? parent : parent ? { ...parent, ...style } : style),
        [parent, style],
    );
    return (
        <PortalTokenStyleContext value={merged}>
            {children}
        </PortalTokenStyleContext>
    );
}

/** Ties a component's anatomy to the registry, for Root to call once and share with its parts
 *  through context. */
export function useComponent<A extends ComponentAnatomy>(
    anatomy: A,
    options: ComponentOptions<A>,
): ComponentScope<A> {
    const state = useComponentState();
    const entries = anatomy.indication;
    // What the `ProvidedTokens` providers around give this component, under its own tokens.
    const selection = withProvidedTokens(
        options.selection,
        useProvidedTokens(anatomy.name),
    );
    // Hooks run in the same order every render: an anatomy's entries never change.
    const indication = entries?.length
        ? useIndicationScope(entries, {
              indication: options.indication,
              interactive: options.interactive,
              entryActive: options.entryActive,
              source: options.interactionSource,
          })
        : undefined;
    // The indication prop's tokens, and the providers' focus indicator color, go on Root under
    // the component's own tokens.
    const tokens =
        indication?.interactive === true
            ? componentIndicationTokens(
                  options.indication,
                  state.focusIndicatorColor,
              )
            : undefined;
    const classes = useClasses(
        anatomy.name as ComponentOf<A>,
        tokens
            ? ({
                  ...selection,
                  tokens: { ...tokens, ...selection.tokens },
              } as Selection<ComponentOf<A>>)
            : selection,
    );
    return {
        ...createPartScope(
            anatomy,
            options,
            classes,
            state.slotProps,
            indication,
        ),
        classes,
    };
}

/** Builds the parts of an anatomy the registry doesn't style, such as the radio group around its
 *  radios: the same attributes, test ids, and merging as `useComponent`, with no classes. */
export function useUnstyledComponent<A extends ComponentAnatomy>(
    anatomy: A,
    options: UnstyledComponentOptions<A> = {},
): PartScope<A> {
    const state = useComponentState();
    return createPartScope(anatomy, options, undefined, state.slotProps);
}

/** What an instance's `slotProps` set for one part: its element's props and handlers. Its classes
 *  and style are the keyed `className` and `style`, so they aren't taken here. */
export type SlotPartProps = Omit<PartProps, "className" | "style">;

/** The props of a ready-made component that address each part by name:
 *  `className={{ root: "wide", label: "caps" }}`, `testId="save"`. */
export interface SlotKeyedProps<
    A extends ComponentAnatomy,
    Extra extends string = never,
    I = {},
> {
    readonly className?:
        | SlotKeyedEach<PartName<A> | Extra, ClassValue, I>
        | undefined;
    readonly style?:
        | SlotKeyedEach<PartName<A> | Extra, CSSProperties, I>
        | undefined;
    readonly testId?: TestIdOverride<PartName<A>> | undefined;
    readonly slotProps?:
        | SlotKeyedEach<PartName<A> | Extra, SlotPartProps, I>
        | undefined;
    readonly unstyled?: Unstyled<PartName<A>, I> | undefined;
}

/** Everything that customizes a component's parts without choosing its variants: the slot-keyed
 *  props and its instance tokens. */
export interface CustomizeProps<
    A extends ComponentAnatomy,
> extends SlotKeyedProps<A> {
    readonly tokens?: InstanceTokens<ComponentOf<A>> | undefined;
}

/** What a ready-made takes to customize a component it draws (`listItemProps`, `chipProps`):
 *  that component's `CustomizeProps`, each optional. */
export type InnerPropsOf<A extends ComponentAnatomy> = InnerProps<
    CustomizeProps<A>
>;

/** What a ready-made takes to customize the menu it draws (`menuProps`): that menu's
 *  `InnerPropsOf`, with its slot-keyed props also taking a function of each option
 *  (`MenuScopeInstances`), so one option's parts can differ from the rest. */
export type MenuScopeProps<A extends ComponentAnatomy, Item> = Omit<
    InnerPropsOf<A>,
    keyof SlotKeyedProps<A>
> &
    InnerProps<SlotKeyedProps<A, never, MenuScopeInstances<Item>>>;

/** One part's props from a ready-made component's slot-keyed props: its `slotProps` entry with
 *  its `className` and `style` merged in. `testId` and `unstyled` go to Root whole. */
export const slotPartProps = <A extends ComponentAnatomy>(
    props: SlotKeyedProps<A, never, PartInstances>,
    part: PartName<A>,
    instance?: unknown,
): PartProps => {
    const resolved = resolveWebSlotCustomization(
        {
            slotProps: props.slotProps,
            class: props.className,
            style: props.style,
            unstyled: props.unstyled,
        },
        part,
        () => instance,
    );
    const { source: attributes, dropped } = isForwardedSlotProps(
        props.slotProps,
    )
        ? { source: resolved.props, dropped: [] }
        : withoutAppearance(resolved.props);
    if (isDev && dropped.length > 0) warnOnce(appearanceMessage(part, dropped));
    return combinePartProps([
        attributes,
        {
            className: resolved.class,
            style: resolved.style,
            // Only a copy's own `unstyled` (Root reads the rest).
            unstyled: resolved.unstyled,
        },
    ]) as PartProps;
};

/** A part drawn as a `Button` or `IconButton` (`as={Button}`): its `className` and `style` are
 *  plain values for the part, but the button keys them by its own parts, so they go to its root
 *  (`slotProps.root`, marked as forwarded), which the button's own `className` and `style` keys
 *  then join. */
export const asRoot = (props: PartProps): PartProps => {
    const { className, style, slotProps, ...rest } = props as {
        className?: unknown;
        style?: unknown;
        slotProps?: Readonly<Record<string, Record<string, unknown>>>;
    };
    if (className == null && style == null) return props;
    return {
        ...rest,
        slotProps: {
            ...slotProps,
            root: combinePartProps([slotProps?.root, { className, style }]),
            [FORWARDED_SLOT_PROPS]: true,
        },
    } as PartProps;
};

/** A polymorphic control slot (a close button, confirm button, paginator button, …) that defaults
 *  to `fallback` (e.g. `Button` or `IconButton`) with `asRoot` forwarding, unless `slotProps.<part>`
 *  already provides its own `as`. */
export const asControl = <C extends ElementType>(
    props: PartProps,
    fallback: C,
): PartProps & { readonly as: ElementType } => {
    if (hasSlotAs(props)) {
        return props as PartProps & { readonly as: ElementType };
    }
    return { ...asRoot(props), as: fallback } as PartProps & {
        readonly as: ElementType;
    };
};

const NO_PROPS: PartProps = Object.freeze({});

/** A ready-made's parts' slot-keyed props: `slot("label")` to spread on a part; a repeated part's
 *  copy passes what it is, `slot("cell", cell)`, which a function of the copy is called with. Build
 *  the copy only when `slot.each("cell")` says a function was passed. */
export interface SlotPropsOf<P extends string, I = {}> {
    <K extends P>(
        part: K,
        ...instance: K extends keyof I ? [instance?: I[K]] : []
    ): PartProps;
    /** Whether a function of the copy was passed for this repeated part, so the copy is needed. */
    readonly each: (part: keyof I & P) => boolean;
}

const never = () => false;
const NO_SLOTS = Object.assign(() => NO_PROPS, { each: never });

/** A ready-made component's slot-keyed props for each of its parts, computed together, once per
 *  change of `className`, `style`, `slotProps`, or a keyed `unstyled`: `slot("label")` is what
 *  `slotPartProps(props, "label")` gives, and a part none of them names gets the same empty
 *  object. A repeated part given a function of the copy is resolved per call, `slot("cell",
 *  cell)`; any other part is computed once. */
export function useSlotProps<
    A extends ComponentAnatomy,
    Extra extends string = never,
    I = {},
>(
    // `unstyled` loosely: Root's (every part's copy unknown) passes through too.
    props: Omit<SlotKeyedProps<A, Extra, I>, "unstyled"> & {
        readonly unstyled?: unknown;
    },
): SlotPropsOf<PartName<A> | Extra, I> {
    const { slotProps, className, style } = props;
    const unstyled =
        typeof props.unstyled === "object" ? props.unstyled : undefined;
    return useMemo(() => {
        if (!slotProps && !className && !style && !unstyled)
            return NO_SLOTS as SlotPropsOf<PartName<A> | Extra, I>;
        const keyed = {
            slotProps,
            className,
            style,
            unstyled,
        } as SlotKeyedProps<A, never, PartInstances>;
        const named = [slotProps, className, style, unstyled];
        const parts: Record<string, PartProps> = {};
        const each = new Set<string>();
        for (const values of [slotProps, className, style]) {
            if (!values || typeof values !== "object") continue;
            for (const part of Object.keys(values)) {
                if (Object.hasOwn(parts, part) || each.has(part)) continue;
                if (isPerInstance(named, part)) each.add(part);
                else parts[part] = slotPartProps(keyed, part as PartName<A>);
            }
        }
        if (unstyled) {
            for (const part of Object.keys(unstyled)) {
                if (isPerInstance([unstyled], part)) {
                    each.add(part);
                    delete parts[part];
                }
            }
        }
        const slot = (part: string, instance?: unknown) =>
            each.has(part)
                ? slotPartProps(keyed, part as PartName<A>, instance)
                : (parts[part] ?? NO_PROPS);
        return Object.assign(slot, {
            each: each.size === 0 ? never : (part: string) => each.has(part),
        }) as SlotPropsOf<PartName<A> | Extra, I>;
    }, [slotProps, className, style, unstyled]);
}

/** A plain part's props: the element's own, and the part's `unstyled`. */
export interface PlainPartProps extends PartProps {
    readonly unstyled?: boolean | undefined;
}

/** Builds a component's plain parts: each renders `element` from Root's `scope` with only the
 *  user's props, such as a card's sections or the pieces the preset draws a progress indicator
 *  with. `use` reads Root's context, naming the part. */
export const plainParts =
    <A extends ComponentAnatomy>(
        use: (name: string) => { readonly scope: PartScope<A> },
        element: "div" | "span",
    ) =>
    <P extends PlainPartProps = PlainPartProps>(
        part: PartName<A>,
        label: string,
    ) =>
        function Part({ unstyled, ...props }: P): ReactElement {
            const { scope } = use(label);
            return scope.render(part, { element, unstyled, props });
        };

/** Builds a component's machine parts: as `plainParts`, but each also spreads the props
 *  `machine` reads from Root's context (`use`), such as a time picker's selectors, on any element (a table's `<thead>`). */
export const machinePart =
    <A extends ComponentAnatomy, C>(
        use: (name: string) => C & { readonly scope: PartScope<A> },
        element: ElementType,
    ) =>
    (part: PartName<A>, label: string, machine: (context: C) => object) =>
        function Part({ unstyled, ...props }: PlainPartProps): ReactElement {
            const value = use(label);
            return value.scope.render(part, {
                element,
                machine: machine(value),
                unstyled,
                props,
            });
        };
