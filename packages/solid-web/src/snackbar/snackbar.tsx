// The snackbar: Root on pureform's snackbar machine, the snackbar itself (a `role="status"` region
// hidden once closed and its exit animation over, which closes itself after `duration` unless the pointer or focus is in
// it); its supporting text, action, and close button; and the ready-made Snackbar over them.
// Placing it, fixed to the bottom of the screen, is the app's.

import { snackbarAnatomy } from "@pureform/anatomy";
import {
    isPresent,
    SNACKBAR_CONTENT_PROPS,
    SNACKBAR_ROOT_PROPS,
    snackbarSelection,
} from "@pureform/binding-core";
import type {
    InteractionSourceProps,
    SnackbarContentProps,
    SnackbarOpenChangeDetails,
    SnackbarRootOwnProps,
} from "@pureform/binding-core";
import {
    connectSnackbarWeb,
    presentProps,
    snackbarMachineProps,
    snackbarPlacementStyle,
    SNACKBAR_ANNOUNCEMENT_STYLE,
} from "@pureform/binding-web";
import type { SnackbarWebApi } from "@pureform/binding-web";
import { normalizeSolidProps, useMachine } from "@pureform/fsm-solid-web";
import * as snackbar from "@pureform/machines/snackbar";
import type { JSX, ValidComponent } from "@solidjs/web";
import {
    type Accessor,
    createEffect,
    createMemo,
    createUniqueId,
    createSignal,
    omit,
    Show,
    untrack,
} from "solid-js";

import { useControllable } from "../controllable";
import { CloseIcon } from "../glyphs";
import { useIcon } from "../icons";
import { useMachineButton } from "../interaction";
import { createPartContext } from "../part-context";
import { createSlotProps, Present, useComponent } from "../parts";
import type { ComponentScope, SlotKeyedProps } from "../parts";
import { usePresence } from "../presence";
import type { PartProps } from "../props";
import { useDirection } from "../provider";

type Anatomy = typeof snackbarAnatomy;

/** What Root shares with its parts. */
interface SnackbarContextValue {
    readonly scope: ComponentScope<Anatomy>;
    readonly api: Accessor<SnackbarWebApi>;
    readonly announce: (message: string) => void;
}

const context = createPartContext<SnackbarContextValue>("Snackbar");

/** Root's props: the tokens, the machine's props (`open`, `duration`, `onAction`, …), `testId`
 *  and `unstyled` for every part, `as`, and the element's own props. */
export interface SnackbarRootProps
    extends Omit<PartProps, keyof SnackbarRootOwnProps>, SnackbarRootOwnProps {
    /** Another element or component to render instead of `<div>`. */
    readonly as?: ValidComponent | undefined;
}

/** A part's props: the element's own, and the part's `unstyled`. */
export interface SnackbarPartProps extends PartProps {
    readonly unstyled?: boolean | undefined;
}

/** The snackbar: a `role="status"` region, hidden once closed and its exit animation over. */
function Root(props: SnackbarRootProps): JSX.Element {
    const id = createUniqueId();
    const dir = useDirection();
    const open = useControllable<"open", boolean, SnackbarOpenChangeDetails>(
        "Snackbar",
        "open",
        props,
    );
    const service = useMachine(snackbar.machine, () => ({
        id,
        dir: dir(),
        ...snackbarMachineProps(props),
        ...open.machineProps(),
    }));
    const api = createMemo(() =>
        connectSnackbarWeb(service, normalizeSolidProps),
    );
    const [announcement, announce] = createSignal("");
    createEffect(
        () => api().open,
        (shown) => {
            if (!shown) announce("");
        },
    );
    const presence = usePresence(() => api().open);
    // Once it has shown and gone again, its exit is over.
    let shown = false;
    createEffect(
        () => presence.present(),
        (present) => {
            if (present) shown = true;
            else if (shown) {
                shown = false;
                // The app's callback reads what it likes; none of it is this effect's.
                untrack(() => props.onExitComplete?.());
            }
        },
    );
    const scope = useComponent(snackbarAnatomy, {
        selection: () => snackbarSelection(props),
        testId: () => props.testId,
        unstyled: () => props.unstyled,
        indication: () => props.indication,
    });
    const rest = omit(props, "as", ...SNACKBAR_ROOT_PROPS);
    return (
        <context.Provider value={{ scope, api, announce }}>
            {scope.render("root", {
                element: "div",
                as: () => props.as,
                ref: presence.ref,
                machine: () => {
                    const root = presentProps(
                        api().getRootProps(),
                        presence.present(),
                    ) as Record<string, unknown>;
                    const placement = snackbarPlacementStyle(
                        props.placement,
                        dir(),
                    );
                    if (!placement) return root;
                    const normalizedPlacement = (
                        normalizeSolidProps({ style: placement }) as {
                            readonly style?: Record<string, unknown>;
                        }
                    ).style;
                    return {
                        ...root,
                        "data-placement": props.placement,
                        style: {
                            ...(root.style as
                                | Record<string, unknown>
                                | undefined),
                            ...normalizedPlacement,
                        },
                    };
                },
                props: rest,
            })}
            <output
                aria-live="polite"
                aria-atomic="true"
                style={SNACKBAR_ANNOUNCEMENT_STYLE}
            >
                {announcement()}
            </output>
        </context.Provider>
    );
}

/** The message. */
function SupportingText(props: SnackbarPartProps): JSX.Element {
    const { scope, api, announce } = context.use("SupportingText");
    let element: HTMLElement | undefined;
    createEffect(
        () => api().open,
        (shown) => {
            if (!shown || !element) return;
            const text = element;
            const update = () => announce(text.textContent ?? "");
            update();
            const observer = new MutationObserver(update);
            observer.observe(text, {
                subtree: true,
                childList: true,
                characterData: true,
            });
            return () => observer.disconnect();
        },
    );
    const rest = omit(props, "unstyled");
    return scope.render("supportingText", {
        element: "span",
        ref: (node) => {
            element = node;
        },
        machine: () => api().getSupportingTextProps(),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The wrapper of the action and the close button, which `layout="longAction"` moves below the
 *  text. */
function Actions(props: SnackbarPartProps): JSX.Element {
    const { scope, api } = context.use("Actions");
    const rest = omit(props, "unstyled");
    return scope.render("actions", {
        element: "span",
        machine: () => api().getActionsProps(),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** A button's props: a part's, and the interaction source its presses are emitted to. */
export interface SnackbarButtonProps
    extends SnackbarPartProps, InteractionSourceProps {}

// The action and the close button, each a surface with its own source.
const snackbarButton = (part: "action" | "close", name: string) =>
    function SnackbarButton(props: SnackbarButtonProps): JSX.Element {
        const { scope, api } = context.use(name);
        return scope.render(
            part,
            useMachineButton(props, () => [
                (part === "action"
                    ? api().getActionProps()
                    : api().getCloseProps()) as Readonly<
                    Record<string, unknown>
                >,
            ]),
        );
    };

/** The action, a text button: it calls `onAction`, then the snackbar asks to close. */
const Action = snackbarButton("action", "Action");

/** The close button, an icon button: name it with `aria-label`. */
const Close = snackbarButton("close", "Close");

/** The ready-made snackbar's props: Root's, with `class`, `style`, and `slotProps` keyed by part,
 *  and the message, action, and close button as content. */
export interface SnackbarProps
    extends
        Omit<SnackbarRootProps, keyof SlotKeyedProps<Anatomy> | "children">,
        Omit<SlotKeyedProps<Anatomy>, "slotProps">,
        SnackbarContentProps<JSX.Element> {
    readonly slotProps?: Omit<
        NonNullable<SlotKeyedProps<Anatomy>["slotProps"]>,
        "action" | "close"
    > & {
        readonly action?: SnackbarButtonProps;
        readonly close?: SnackbarButtonProps;
    };
}

const READY_MADE_PROPS = [
    "class",
    "style",
    "slotProps",
    ...SNACKBAR_CONTENT_PROPS,
] as const;

function SnackbarCloseIcon(): JSX.Element {
    const icon = useIcon("snackbar", "close", {
        fallback: () => <CloseIcon />,
    });
    return <>{icon()}</>;
}

/** The ready-made snackbar: the message, the action when given a label, and the close button when
 *  given a name. */
function ReadyMade(props: SnackbarProps): JSX.Element {
    const slots = createSlotProps(props);
    const own = omit(props, ...READY_MADE_PROPS) as SnackbarRootProps;
    const root = slots("root") as object;
    const supportingText = slots("supportingText");
    const actions = slots("actions");
    const action = slots("action");
    const close = slots("close");
    const actionContent = createMemo(() => props.action);
    return (
        <Root {...own} {...root}>
            <SupportingText {...supportingText}>
                {props.supportingText}
            </SupportingText>
            <Show when={isPresent(actionContent()) || props.closeLabel}>
                <Actions {...actions}>
                    <Show when={isPresent(actionContent())}>
                        <Action {...action}>{actionContent()}</Action>
                    </Show>
                    <Show when={props.closeLabel}>
                        <Close aria-label={props.closeLabel} {...close}>
                            <Present
                                value={props.closeIcon}
                                fallback={<SnackbarCloseIcon />}
                            />
                        </Close>
                    </Show>
                </Actions>
            </Show>
        </Root>
    );
}

/** Material's snackbar. Use it ready-made, `<Snackbar open={saved()} onOpenChange={…}
 *  supportingText="Message archived" action="Undo" closeLabel="Dismiss" />`, or compose its parts
 *  under `Snackbar.Root`: `SupportingText`, `Actions`, `Action`, and `Close`. */
export const Snackbar = Object.assign(ReadyMade, {
    Root,
    SupportingText,
    Actions,
    Action,
    Close,
});
