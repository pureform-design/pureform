// The popover: an anchored panel for filters and small forms, opened by a press. Root on Zag's
// popover machine; the trigger; Zag's positioner; the surface (`Content`) with `Title`, `Body` and
// `Actions` and a `CloseTrigger`; an optional `Caret`; and the ready-made Popover over them.
// Everything renders in place, inside Root. It closes on a press outside or Escape and returns
// focus to its trigger; with `modal`, focus stays inside and the rest of the page is out of reach.

import { popoverOverlayAnatomy } from "@pureform/anatomy";
import {
    isPresent,
    POPOVER_CONTENT_PROPS,
    popoverSelection,
} from "@pureform/binding-core";
import type {
    PopoverContentProps,
    ReadyMadeActions,
} from "@pureform/binding-core";
import {
    connectPopoverWeb,
    overlayPositionerProps,
    presentProps,
    WEB_PORTAL_PROPS,
    CARET_STYLE,
} from "@pureform/binding-web";
import type { WebPortalProps } from "@pureform/binding-web";
import {
    POPOVER_DOM_ROOT_PROPS,
    popoverDomMachineProps,
} from "@pureform/binding-web";
import type {
    PopoverDomRootOwnProps,
    PopoverWebApi,
} from "@pureform/binding-web";
import {
    normalizeSolidProps,
    useMachine as useFsmMachine,
} from "@pureform/fsm-solid-web";
import * as popover from "@pureform/machines/popover";
import type { JSX, ValidComponent } from "@solidjs/web";
import {
    type Accessor,
    createMemo,
    createUniqueId,
    merge,
    omit,
    Show,
    untrack,
} from "solid-js";

import { useControllable } from "../controllable";
import {
    DropdownParentProvider,
    useExclusiveDropdown,
} from "../exclusive-dropdown";
import { createPartContext } from "../part-context";
import { createSlotProps, Present, useComponent } from "../parts";
import type { ComponentScope, SlotKeyedProps } from "../parts";
import { Portal } from "../portal";
import { usePresence } from "../presence";
import type { Presence } from "../presence";
import type { PartProps } from "../props";
import { useDirection } from "../provider";
import { ReadyMadeTrigger } from "../trigger";

type Anatomy = typeof popoverOverlayAnatomy;

/** What Root shares with its parts. */
interface PopoverContextValue {
    readonly scope: ComponentScope<Anatomy>;
    readonly api: Accessor<PopoverWebApi>;
    readonly presence: Presence;
}

const context = createPartContext<PopoverContextValue>("Popover");

/** Root's props: the tokens, the machine's props (`open`, `modal`,
 *  `positioning`, …), `testId` and `unstyled` for every part, `as`, and the element's own props. */
export interface PopoverRootProps
    extends
        Omit<PartProps, keyof PopoverDomRootOwnProps>,
        PopoverDomRootOwnProps {
    /** Another element or component to render instead of `<div>`. */
    readonly as?: ValidComponent | undefined;
}

/** A part's props: the element's own, and the part's `unstyled`. */
export interface PopoverPartProps extends PartProps {
    readonly unstyled?: boolean | undefined;
}

/** The trigger's props: a part's, and `as` to render a component instead of `<button>` (`as={
 *  IconButton}`), which takes the rest of the props. */
export interface PopoverTriggerProps extends PopoverPartProps {
    readonly as?: ValidComponent | undefined;
    readonly [prop: string]: unknown;
}

/** The popover's root, a `<div>` around the trigger and the popover. The registry doesn't style
 *  it. */
function Root(props: PopoverRootProps): JSX.Element {
    const id = createUniqueId();
    const dir = useDirection();
    const open = useControllable<"open", boolean>("Popover", "open", props);
    const service = useFsmMachine(
        popover.machine,
        () =>
            ({
                id,
                dir: dir(),
                ...popoverDomMachineProps(props),
                ...open.machineProps(),
            }) as popover.PopoverProps,
    );
    const api = createMemo(() => connectPopoverWeb(service));
    const dropdownId = useExclusiveDropdown(
        () => api().open,
        () =>
            untrack(() => {
                if (service.getStatus() === "NotStarted") service.start();
                api().setOpen(false, { restoreFocus: false });
            }),
    );
    const presence = usePresence(() => api().open);
    const scope = useComponent(popoverOverlayAnatomy, {
        selection: () => popoverSelection(props),
        testId: () => props.testId,
        unstyled: () => props.unstyled,
    });
    const rest = omit(props, "as", ...POPOVER_DOM_ROOT_PROPS);
    return (
        <DropdownParentProvider id={dropdownId}>
            <context.Provider value={{ scope, api, presence }}>
                {scope.render("root", {
                    element: "div",
                    as: () => props.as,
                    props: rest,
                })}
            </context.Provider>
        </DropdownParentProvider>
    );
}

/** The button that opens the popover, or closes it while it's open. */
function Trigger(props: PopoverTriggerProps): JSX.Element {
    const { scope, api } = context.use("Trigger");
    const rest = omit(props, "unstyled", "as");
    return scope.render("trigger", {
        element: "button",
        as: () => props.as,
        machine: () => api().getTriggerProps(),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** Places the popover against the trigger; hidden once it's closed and its exit animation is
 *  over. The registry doesn't style it. */
function Positioner(props: PopoverPartProps): JSX.Element {
    const { scope, api, presence } = context.use("Positioner");
    const rest = omit(props, "unstyled");
    return scope.render("positioner", {
        element: "div",
        machine: () =>
            normalizeSolidProps(
                overlayPositionerProps(
                    api().getPositionerProps(),
                    presence.present(),
                ),
            ),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The popover's surface. It stays while its exit animation runs. */
function Content(props: PopoverPartProps): JSX.Element {
    const { scope, api, presence } = context.use("Content");
    const rest = omit(props, "unstyled");
    return scope.render("content", {
        element: "div",
        ref: presence.ref,
        machine: () =>
            presentProps(api().getContentProps(), presence.present()),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The heading, which names the popover. */
function Title(props: PopoverPartProps): JSX.Element {
    const { scope, api } = context.use("Title");
    const rest = omit(props, "unstyled");
    return scope.render("title", {
        element: "h2",
        machine: () => api().getTitleProps(),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** What the popover holds, which describes it. */
function Body(props: PopoverPartProps): JSX.Element {
    const { scope, api } = context.use("Body");
    const rest = omit(props, "unstyled");
    return scope.render("body", {
        element: "div",
        machine: () => api().getDescriptionProps(),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The buttons at the end. */
function Actions(props: PopoverPartProps): JSX.Element {
    const { scope } = context.use("Actions");
    const rest = omit(props, "unstyled");
    return scope.render("actions", {
        element: "div",
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** A button that closes the popover, such as Cancel: `as={Button}` draws it as one. The registry
 *  doesn't style it. */
function CloseTrigger(props: PopoverTriggerProps): JSX.Element {
    const { scope, api } = context.use("CloseTrigger");
    const rest = omit(props, "unstyled", "as");
    return scope.render("closeTrigger", {
        element: "button",
        as: () => props.as,
        machine: () => api().getCloseTriggerProps(),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** A caret pointing at the trigger, a child of the content. Placed against the trigger and drawn
 *  in the surface's color so it follows the surface's enter and exit motion. */
function Caret(props: PopoverPartProps): JSX.Element {
    const { scope, api } = context.use("Caret");
    const merged = merge(omit(props, "unstyled"), {
        get children() {
            return <div {...normalizeSolidProps(api().getArrowTipProps())} />;
        },
    });
    return scope.render("caret", {
        element: "div",
        machine: () => {
            const machine = normalizeSolidProps(api().getArrowProps());
            return {
                ...machine,
                style: {
                    ...(machine.style as JSX.CSSProperties),
                    ...CARET_STYLE,
                },
            };
        },
        unstyled: () => props.unstyled,
        props: merged,
    });
}

/** The ready-made popover's props: Root's, with `class`, `style`, and `slotProps` keyed by part,
 *  the trigger's label, the heading, body, and actions as content, and `caret`. */
export interface PopoverProps
    extends
        Omit<PopoverRootProps, keyof SlotKeyedProps<Anatomy> | "children">,
        SlotKeyedProps<Anatomy>,
        PopoverContentProps<JSX.Element>,
        WebPortalProps {}

const READY_MADE_PROPS = [
    "class",
    "style",
    "slotProps",
    ...POPOVER_CONTENT_PROPS,
    ...WEB_PORTAL_PROPS,
] as const;

function ReadyMadeActions(props: {
    readonly actions: () => ReadyMadeActions<JSX.Element>;
    readonly slot: PartProps;
}): JSX.Element {
    const { api } = context.use("Actions");
    return (
        <Actions {...props.slot}>
            {(() => {
                const value = props.actions();
                return typeof value === "function"
                    ? value({ close: () => api().setOpen(false) })
                    : value;
            })()}
        </Actions>
    );
}

/** The ready-made popover: the trigger, drawn as a button, when given a label, and the popover
 *  with its heading, body, and actions, each only when given, and, given `caret`, a caret. */
function ReadyMade(props: PopoverProps): JSX.Element {
    const slots = createSlotProps(props);
    const own = omit(props, ...READY_MADE_PROPS) as PopoverRootProps;
    const root = slots("root") as object;
    const trigger = slots("trigger");
    const positioner = slots("positioner");
    const content = slots("content");
    const caret = slots("caret");
    const title = slots("title");
    const body = slots("body");
    const actions = slots("actions");
    return (
        <Root {...own} {...root} portalled={props.portalled ?? true}>
            <ReadyMadeTrigger
                trigger={props.trigger}
                slot={trigger}
                part={Trigger}
            />
            <Portal
                disabled={props.portalled === false}
                container={props.portalContainer}
            >
                <Positioner {...positioner}>
                    <Content {...content}>
                        <Present value={props.heading}>
                            {(content) => <Title {...title}>{content()}</Title>}
                        </Present>
                        <Present value={props.body}>
                            {(content) => <Body {...body}>{content()}</Body>}
                        </Present>
                        <Present value={props.actions}>
                            {(content) => (
                                <ReadyMadeActions
                                    actions={content}
                                    slot={actions}
                                />
                            )}
                        </Present>
                        <Show when={props.caret}>
                            <Caret {...caret} />
                        </Show>
                    </Content>
                </Positioner>
            </Portal>
        </Root>
    );
}

/** An anchored, non-modal panel for filters and small forms. Use it ready-made, `<Popover
 *  trigger="Filters" heading="Filters" body={…} actions={…} />`, or compose its parts under
 *  `Popover.Root`: `Trigger`, then `Positioner` holding `Content` with `Title`, `Body`,
 *  `Actions` (with a `CloseTrigger`, say), and a `Caret`. */
export const Popover = Object.assign(ReadyMade, {
    Root,
    Trigger,
    Positioner,
    Content,
    Title,
    Body,
    Actions,
    CloseTrigger,
    Caret,
});
