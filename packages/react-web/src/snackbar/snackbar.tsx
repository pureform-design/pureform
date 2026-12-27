// The snackbar: Root on pureform's snackbar machine, the snackbar itself (a `role="status"` region
// hidden once closed and its exit animation over, which closes itself after `duration` unless the pointer or focus is in
// it); its supporting text, action, and close button; and the ready-made Snackbar over them.
// Placing it, fixed to the bottom of the screen, is the app's.

import { snackbarAnatomy } from "@pureform/anatomy";
import {
    isPresent,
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
import { normalizeReactProps, useMachine } from "@pureform/fsm-react-web";
import * as snackbar from "@pureform/machines/snackbar";
import {
    type ElementType,
    type ReactNode,
    useEffect,
    useId,
    useRef,
    useState,
} from "react";

import { useControllable } from "../controllable";
import { CloseIcon } from "../glyphs";
import { useIcon } from "../icons";
import { useMachineButton } from "../interaction";
import { createPartContext } from "../part-context";
import { useComponent, useSlotProps } from "../parts";
import type { ComponentScope, SlotKeyedProps } from "../parts";
import { usePresence } from "../presence";
import { omitProps } from "../props";
import type { PartProps } from "../props";
import { useDirection } from "../provider";

type Anatomy = typeof snackbarAnatomy;

/** What Root shares with its parts. */
interface SnackbarContextValue {
    readonly scope: ComponentScope<Anatomy>;
    readonly api: SnackbarWebApi;
    readonly announce: (message: string) => void;
}

const context = createPartContext<SnackbarContextValue>("Snackbar");

/** Root's props: the tokens, the machine's props (`open`, `duration`, `onAction`, …), `testId`
 *  and `unstyled` for every part, `as`, and the element's own props. */
export interface SnackbarRootProps
    extends Omit<PartProps, keyof SnackbarRootOwnProps>, SnackbarRootOwnProps {
    /** Another element or component to render instead of `<div>`. */
    readonly as?: ElementType | undefined;
}

/** A part's props: the element's own, and the part's `unstyled`. */
export interface SnackbarPartProps extends PartProps {
    readonly unstyled?: boolean | undefined;
}

/** The snackbar: a `role="status"` region, hidden once closed and its exit animation over. */
function Root(props: SnackbarRootProps): ReactNode {
    const id = useId();
    const dir = useDirection();
    const open = useControllable<"open", boolean, SnackbarOpenChangeDetails>(
        "Snackbar",
        "open",
        props,
    );
    const service = useMachine(snackbar.machine, {
        id,
        dir,
        ...snackbarMachineProps(props),
        ...open.machineProps,
    });
    const api = connectSnackbarWeb(service, normalizeReactProps);
    const [announcement, announce] = useState("");
    const presence = usePresence(api.open);
    // Once it has shown and gone again, its exit is over.
    const shown = useRef(false);
    const onExitComplete = useRef(props.onExitComplete);
    // oxlint-disable-next-line react/refs -- the latest value for callbacks that run after render, not read while rendering
    onExitComplete.current = props.onExitComplete;
    useEffect(() => {
        if (presence.present) shown.current = true;
        else if (shown.current) {
            shown.current = false;
            onExitComplete.current?.();
        }
    }, [presence.present]);
    const scope = useComponent(snackbarAnatomy, {
        selection: snackbarSelection(props),
        testId: props.testId,
        unstyled: props.unstyled,
        indication: props.indication,
    });
    const { as, ...rest } = omitProps(props, SNACKBAR_ROOT_PROPS);
    const rootMachine = presentProps(
        api.getRootProps(),
        presence.present,
    ) as Record<string, unknown>;
    const placement = snackbarPlacementStyle(props.placement, dir);
    const machine = placement
        ? {
              ...rootMachine,
              "data-placement": props.placement,
              style: {
                  ...(rootMachine.style as Record<string, unknown> | undefined),
                  ...placement,
              },
          }
        : rootMachine;
    return (
        <context.Provider value={{ scope, api, announce }}>
            {scope.render("root", {
                element: "div",
                as,
                ref: presence.ref,
                machine,
                props: rest,
            })}
            <output
                aria-live="polite"
                aria-atomic="true"
                style={SNACKBAR_ANNOUNCEMENT_STYLE}
            >
                {api.open ? announcement : ""}
            </output>
        </context.Provider>
    );
}

/** The message. */
function SupportingText({ unstyled, ...props }: SnackbarPartProps): ReactNode {
    const { scope, api, announce } = context.use("SupportingText");
    const [element, setElement] = useState<HTMLElement | null>(null);
    useEffect(() => {
        if (!api.open || !element) return;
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
    }, [api.open, element, announce, props.children]);
    return scope.render("supportingText", {
        element: "span",
        ref: setElement,
        machine: api.getSupportingTextProps(),
        unstyled,
        props,
    });
}

/** The wrapper of the action and the close button, which `layout="longAction"` moves below the
 *  text. */
function Actions({ unstyled, ...props }: SnackbarPartProps): ReactNode {
    const { scope, api } = context.use("Actions");
    return scope.render("actions", {
        element: "span",
        machine: api.getActionsProps(),
        unstyled,
        props,
    });
}

/** A button's props: a part's, and the interaction source its presses are emitted to. */
export interface SnackbarButtonProps
    extends SnackbarPartProps, InteractionSourceProps {}

// The action and the close button, each a surface with its own source.
const snackbarButton = (part: "action" | "close", name: string) =>
    function SnackbarButton(props: SnackbarButtonProps): ReactNode {
        const { scope, api } = context.use(name);
        return scope.render(
            part,
            useMachineButton(props, [
                (part === "action"
                    ? api.getActionProps()
                    : api.getCloseProps()) as Readonly<Record<string, unknown>>,
            ]),
        );
    };

/** The action, a text button: it calls `onAction`, then the snackbar asks to close. */
const Action = snackbarButton("action", "Action");

/** The close button, an icon button: name it with `aria-label`. */
const Close = snackbarButton("close", "Close");

/** The ready-made snackbar's props: Root's, with `className`, `style`, and `slotProps` keyed by
 *  part, and the message, action, and close button as content. */
export interface SnackbarProps
    extends
        Omit<SnackbarRootProps, keyof SlotKeyedProps<Anatomy> | "children">,
        Omit<SlotKeyedProps<Anatomy>, "slotProps">,
        SnackbarContentProps<ReactNode> {
    readonly slotProps?: Omit<
        NonNullable<SlotKeyedProps<Anatomy>["slotProps"]>,
        "action" | "close"
    > & {
        readonly action?: SnackbarButtonProps;
        readonly close?: SnackbarButtonProps;
    };
}

function SnackbarCloseIcon(): ReactNode {
    return useIcon("snackbar", "close", { fallback: <CloseIcon /> });
}

/** The ready-made snackbar: the message, the action when given a label, and the close button when
 *  given a name. */
function ReadyMade(props: SnackbarProps): ReactNode {
    const {
        className: _className,
        style: _style,
        slotProps: _slotProps,
        supportingText,
        action,
        closeLabel,
        closeIcon,
        ...rootProps
    } = props;
    const slot = useSlotProps(props);
    return (
        <Root {...rootProps} {...(slot("root") as object)}>
            <SupportingText {...slot("supportingText")}>
                {supportingText}
            </SupportingText>
            {isPresent(action) || closeLabel ? (
                <Actions {...slot("actions")}>
                    {isPresent(action) ? (
                        <Action {...slot("action")}>{action}</Action>
                    ) : null}
                    {closeLabel ? (
                        <Close aria-label={closeLabel} {...slot("close")}>
                            {isPresent(closeIcon) ? (
                                closeIcon
                            ) : (
                                <SnackbarCloseIcon />
                            )}
                        </Close>
                    ) : null}
                </Actions>
            ) : null}
        </Root>
    );
}

/** Material's snackbar. Use it ready-made, `<Snackbar open={saved} onOpenChange={…}
 *  supportingText="Message archived" action="Undo" closeLabel="Dismiss" />`, or compose its parts
 *  under `Snackbar.Root`: `SupportingText`, `Actions`, `Action`, and `Close`. */
export const Snackbar = Object.assign(ReadyMade, {
    Root,
    SupportingText,
    Actions,
    Action,
    Close,
});
