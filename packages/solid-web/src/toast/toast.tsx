// The toast: a toaster (Zag's toast store) that the app calls, `toaster.success({ title: "Saved"
// })`, and the region that shows its toasts, stacked at a corner or edge of the screen. Group runs
// Zag's toast group machine over the store and renders each toast through its children; Root runs
// Zag's toast machine for one toast, with its icon, title, description, action and close button;
// the ready-made Toaster renders them all. Outside Material 3; Material's own message is the
// snackbar.

import { toastAnatomy } from "@pureform/anatomy";
import {
    isToastType,
    TOASTER_PROPS,
    toastSelection,
} from "@pureform/binding-core";
import type {
    InteractionSourceProps,
    ToasterOwnProps,
    ToastInstance,
    ToastInstances,
    ToastType,
} from "@pureform/binding-core";
import {
    connectToastGroupWeb,
    connectToastWeb,
    TOAST_STACK_STYLE,
    toastGroupStyle,
    toasterOptions,
    toastSwipeToDismiss,
} from "@pureform/binding-web";
import type { ToasterOptions, ToastWebApi } from "@pureform/binding-web";
import {
    normalizeSolidProps,
    useMachine as useFsmMachine,
} from "@pureform/fsm-solid-web";
import * as toast from "@pureform/machines/toast";
import type { JSX } from "@solidjs/web";
import {
    type Accessor,
    createMemo,
    createUniqueId,
    For,
    merge,
    omit,
    onSettled,
    Show,
} from "solid-js";

import { CloseIcon, ToastIcon } from "../glyphs";
import { useIcon } from "../icons";
import { useMachineButton } from "../interaction";
import { createPartContext } from "../part-context";
import { createSlotProps, Present, useComponent } from "../parts";
import type { ComponentScope, SlotKeyedProps } from "../parts";
import type { PartProps } from "../props";
import { useDirection } from "../provider";

type Anatomy = typeof toastAnatomy;

/** A toaster: the toast store. Call `create`, `success`, `error`, `warning`, `info`, `loading`,
 *  `promise`, `update` and `dismiss` on it. */
export type ToastStore = toast.Store<JSX.Element>;

/** A new toaster, with pureform's defaults (bottom end, at most 3, 5 s each, stacked). */
export const createToaster = (options?: ToasterOptions): ToastStore =>
    toast.createStore(toasterOptions(options));

/** One toast's data, as Group hands it to its children. */
export type ToastData = toast.Props<JSX.Element>;

interface GroupContextValue {
    readonly service: toast.GroupService<JSX.Element>;
    readonly props: ToasterOwnProps;
}

interface ToastContextValue {
    readonly scope: ComponentScope<Anatomy>;
    readonly api: Accessor<ToastWebApi<JSX.Element>>;
}

const groupContext = createPartContext<GroupContextValue>("Toast");
const context = createPartContext<ToastContextValue>("Toast");

/** Group's props: the toaster, the toasts' tokens, `testId` and `unstyled` for every part, the
 *  region's `label`, the element's own props, and a function rendering each toast. */
export interface ToastGroupProps
    extends
        Omit<PartProps, keyof ToasterOwnProps | "children">,
        ToasterOwnProps {
    readonly toaster: ToastStore;
    readonly children: (
        toast: Accessor<ToastData>,
        index: Accessor<number>,
    ) => JSX.Element;
}

/** The region the toasts stack in: Zag places it at the toaster's placement. */
function Group(props: ToastGroupProps): JSX.Element {
    const id = createUniqueId();
    const dir = useDirection();
    const service = useFsmMachine(toast.group.machine, () => ({
        id,
        dir: dir(),
        placement: props.placement,
        store: props.toaster as toast.Store<unknown>,
    })) as unknown as toast.GroupService<JSX.Element>;
    const api = createMemo(() =>
        connectToastGroupWeb(service, normalizeSolidProps),
    );
    const scope = useComponent(toastAnatomy, {
        selection: () => toastSelection(undefined, props),
        testId: () => props.testId,
        unstyled: () => props.unstyled,
        indication: () => props.indication,
    });
    const merged = merge(omit(props, "toaster", "children", ...TOASTER_PROPS), {
        get children() {
            return (
                <For
                    each={api().getToasts() as ToastData[]}
                    keyed={(item: ToastData) => item.id}
                >
                    {/* oxlint-disable-next-line solid/reactivity -- passes the row's accessors on, read where tracked */}
                    {(item, index) => props.children(item, index)}
                </For>
            );
        },
    });
    return (
        <groupContext.Provider value={{ service, props }}>
            {scope.render("group", {
                element: "div",
                machine: () => {
                    const machine = api().getGroupProps({ label: props.label });
                    return {
                        ...machine,
                        style: toastGroupStyle(
                            machine.style as JSX.CSSProperties,
                        ),
                    };
                },
                props: merged,
            })}
        </groupContext.Provider>
    );
}

/** Root's props: the toast's data and its place in the group, and the element's own props. */
export interface ToastRootProps extends PartProps {
    readonly toast: ToastData;
    readonly index: number;
    /** Opts this toast's root out of the registry's styles. */
    readonly unstyled?: boolean | undefined;
}

/** One toast, on Zag's toast machine: it closes after its duration (held while the pointer is
 *  over the group or focus is in it), by its action, its close button, or Escape. */
function Root(props: ToastRootProps): JSX.Element {
    const group = groupContext.use("Root");
    const dir = useDirection();
    const service = useFsmMachine(toast.machine, () => ({
        ...props.toast,
        dir: dir(),
        index: props.index,
        parent: group.service as unknown as toast.GroupService<unknown>,
    })) as unknown as toast.Service<JSX.Element>;
    const api = createMemo(() => connectToastWeb(service, normalizeSolidProps));
    const scope = useComponent(toastAnatomy, {
        selection: () => toastSelection(api().type, group.props),
        testId: () => group.props.testId,
        unstyled: () => group.props.unstyled,
        indication: () => group.props.indication,
    });
    let element: HTMLElement | undefined;
    onSettled(() => {
        if (!element) return;
        return toastSwipeToDismiss(element, {
            closable: () => api().closable,
            dismiss: () => api().dismiss(),
            pause: () => api().pause(),
            resume: () => api().resume(),
        });
    });
    const merged = merge(omit(props, "toast", "index", "unstyled"), {
        get children() {
            return (
                <>
                    <div {...api().getGhostBeforeProps()} />
                    {props.children}
                    <div {...api().getGhostAfterProps()} />
                </>
            );
        },
    });
    return (
        <context.Provider value={{ scope, api }}>
            {scope.render("root", {
                element: "div",
                ref: (el: HTMLElement) => {
                    element = el;
                },
                unstyled: () => props.unstyled,
                machine: () => {
                    const machine = api().getRootProps();
                    return {
                        ...machine,
                        style: {
                            ...(machine.style as JSX.CSSProperties),
                            ...TOAST_STACK_STYLE,
                            "z-index": "var(--z-index)",
                            // Sideways moves are the swipe's (`toastSwipeToDismiss`).
                            "touch-action": "pan-y",
                        },
                    };
                },
                props: merged,
            })}
        </context.Provider>
    );
}

/** A part's props: the element's own, and the part's `unstyled`. */
export interface ToastPartProps extends PartProps {
    readonly unstyled?: boolean | undefined;
}

/** The icon, in the type's color. */
function Icon(props: ToastPartProps): JSX.Element {
    const { scope, api } = context.use("Icon");
    const rest = omit(props, "unstyled");
    return scope.render("icon", {
        element: "span",
        machine: () => api().getIconProps(),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The title, which names the toast. */
function Title(props: ToastPartProps): JSX.Element {
    const { scope, api } = context.use("Title");
    const rest = omit(props, "unstyled");
    return scope.render("title", {
        element: "div",
        machine: () => api().getTitleProps(),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The description, which describes it. */
function Description(props: ToastPartProps): JSX.Element {
    const { scope, api } = context.use("Description");
    const rest = omit(props, "unstyled");
    return scope.render("description", {
        element: "div",
        machine: () => api().getDescriptionProps(),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** A button's props: a part's, and the interaction source its presses are emitted to. */
export interface ToastButtonProps
    extends ToastPartProps, InteractionSourceProps {}

const toastButton = (part: "actionTrigger" | "closeTrigger", name: string) =>
    function ToastButton(props: ToastButtonProps): JSX.Element {
        const { scope, api } = context.use(name);
        return scope.render(
            part,
            useMachineButton(props, () => [
                (part === "actionTrigger"
                    ? api().getActionTriggerProps()
                    : api().getCloseTriggerProps()) as Readonly<
                    Record<string, unknown>
                >,
            ]),
        );
    };

/** The action, a text button: it runs the toast's `action.onClick`, then the toast closes. */
const ActionTrigger = toastButton("actionTrigger", "ActionTrigger");

/** The close button, an icon button. */
const CloseTrigger = toastButton("closeTrigger", "CloseTrigger");

/** The ready-made toaster's props: Group's, with `class`, `style` and `slotProps` keyed by part
 *  (a toast's parts also by toast, `ToastInstance`), and no children. */
export interface ToasterProps
    extends
        Omit<ToastGroupProps, keyof SlotKeyedProps<Anatomy> | "children">,
        SlotKeyedProps<Anatomy, never, ToastInstances> {}

/** The ready-made toaster: each toast with its type's icon, its title, description, action
 *  (when it has one) and close button (unless `closable: false`). */
function Toaster(props: ToasterProps): JSX.Element {
    const slots = createSlotProps<Anatomy, never, ToastInstances>(props);
    const own = omit(props, "class", "style", "slotProps") as Omit<
        ToastGroupProps,
        "children"
    >;
    return (
        <Group {...own} {...(slots("group") as object)}>
            {(item, index) => {
                const type = (): ToastType =>
                    isToastType(item().type)
                        ? (item().type as ToastType)
                        : "info";
                const toast = createMemo((): ToastInstance => ({
                    id: item().id!,
                    type: type(),
                    index: index(),
                }));
                const statusIcon = useIcon("toast", type, () => ({
                    fallback: () => <ToastIcon type={type()} />,
                }));
                const closeIcon = useIcon("toast", "close", {
                    fallback: () => <CloseIcon />,
                });
                return (
                    <Root
                        toast={item()}
                        index={index()}
                        {...(slots("root", toast) as object)}
                    >
                        <Icon {...slots("icon", toast)}>{statusIcon()}</Icon>
                        <Present value={item().title}>
                            {(content) => (
                                <Title {...slots("title", toast)}>
                                    {content()}
                                </Title>
                            )}
                        </Present>
                        <Present value={item().description}>
                            {(content) => (
                                <Description {...slots("description", toast)}>
                                    {content()}
                                </Description>
                            )}
                        </Present>
                        <Show when={item().action}>
                            <ActionTrigger {...slots("actionTrigger", toast)}>
                                {item().action?.label}
                            </ActionTrigger>
                        </Show>
                        <Show when={item().closable !== false}>
                            <CloseTrigger
                                aria-label={props.closeLabel ?? "Dismiss"}
                                {...slots("closeTrigger", toast)}
                            >
                                {closeIcon()}
                            </CloseTrigger>
                        </Show>
                    </Root>
                );
            }}
        </Group>
    );
}

/** A notification outside Material 3: `const toaster = createToaster()`, `<Toaster
 *  toaster={toaster} />`, then `toaster.success({ title: "Saved" })`. Compose its parts under
 *  `Toast.Group`: `Root`, `Icon`, `Title`, `Description`, `ActionTrigger` and `CloseTrigger`. */
export const Toast = Object.assign(Toaster, {
    Group,
    Root,
    Icon,
    Title,
    Description,
    ActionTrigger,
    CloseTrigger,
});

export { Toaster };
