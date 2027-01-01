// The rich tooltip: as the tooltip, with a subhead, supporting text, and actions, which stay under
// the pointer (it's interactive unless told otherwise). Root on the `hover-card` machine; the
// trigger; positioner; the surface (`Content`) with `Subhead`, `SupportingText` and
// `Actions`; an optional `Caret`; and the ready-made RichTooltip over them.

import { richTooltipOverlayAnatomy } from "@pureform/anatomy";
import {
    isInteractiveRichTooltip,
    isPresent,
    RICH_TOOLTIP_CONTENT_PROPS,
    RICH_TOOLTIP_ROOT_PROPS,
    richTooltipSelection,
} from "@pureform/binding-core";
import type {
    ReadyMadeActions,
    RichTooltipContentProps,
    RichTooltipRootOwnProps,
} from "@pureform/binding-core";
import {
    connectHoverCardWeb,
    overlayPositionerProps,
    presentProps,
    richTooltipMachineProps,
    WEB_PORTAL_PROPS,
    CARET_STYLE,
} from "@pureform/binding-web";
import type { HoverCardWebApi, WebPortalProps } from "@pureform/binding-web";
import {
    normalizeSolidProps,
    useMachine as useFsmMachine,
} from "@pureform/fsm-solid-web";
import * as hoverCard from "@pureform/machines/hover-card";
import type { JSX, ValidComponent } from "@solidjs/web";
import {
    type Accessor,
    createMemo,
    createUniqueId,
    merge,
    omit,
    Show,
} from "solid-js";

import { useControllable } from "../controllable";
import { createPartContext } from "../part-context";
import { createSlotProps, Present, useComponent } from "../parts";
import type { ComponentScope, SlotKeyedProps } from "../parts";
import { Portal } from "../portal";
import { usePresence } from "../presence";
import type { Presence } from "../presence";
import type { PartProps } from "../props";
import { useDirection } from "../provider";
import { useTooltipLongPress } from "../tooltip/long-press";
import { ReadyMadeTrigger } from "../trigger";

type Anatomy = typeof richTooltipOverlayAnatomy;

/** What Root shares with its parts. */
interface RichTooltipContextValue {
    readonly scope: ComponentScope<Anatomy>;
    readonly api: Accessor<HoverCardWebApi>;
    readonly presence: Presence;
    readonly interactive: Accessor<boolean>;
}

const context = createPartContext<RichTooltipContextValue>("RichTooltip");

/** Root's props: the variant and tokens, the machine's props (`open`, `openDelay`,
 *  `positioning`, …), `testId` and `unstyled` for every part, `as`, and the element's own props. */
export interface RichTooltipRootProps
    extends
        Omit<PartProps, keyof RichTooltipRootOwnProps>,
        RichTooltipRootOwnProps {
    /** Another element or component to render instead of `<div>`. */
    readonly as?: ValidComponent | undefined;
}

/** A part's props: the element's own, and the part's `unstyled`. */
export interface RichTooltipPartProps extends PartProps {
    readonly unstyled?: boolean | undefined;
}

/** The trigger's props: a part's, and `as` to render a component instead of `<button>` (`as={
 *  IconButton}`), which takes the rest of the props. */
export interface RichTooltipTriggerProps extends RichTooltipPartProps {
    readonly as?: ValidComponent | undefined;
    readonly [prop: string]: unknown;
}

/** The tooltip's root, a `<div>` around the trigger and the tooltip. The registry doesn't style
 *  it. */
function Root(props: RichTooltipRootProps): JSX.Element {
    const id = createUniqueId();
    const dir = useDirection();
    const open = useControllable<"open", boolean>("RichTooltip", "open", props);
    const service = useFsmMachine(
        hoverCard.machine,
        () =>
            ({
                id,
                dir: dir(),
                ...richTooltipMachineProps(props),
                ...open.machineProps(),
            }) as hoverCard.HoverCardProps,
    );
    const api = createMemo(() => connectHoverCardWeb(service));
    const presence = usePresence(() => api().open);
    const scope = useComponent(richTooltipOverlayAnatomy, {
        selection: () => richTooltipSelection(props),
        testId: () => props.testId,
        unstyled: () => props.unstyled,
    });
    const rest = omit(props, "as", ...RICH_TOOLTIP_ROOT_PROPS);
    return (
        <context.Provider
            value={{
                scope,
                api,
                presence,
                interactive: () => isInteractiveRichTooltip(props),
            }}
        >
            {scope.render("root", {
                element: "div",
                as: () => props.as,
                props: rest,
            })}
        </context.Provider>
    );
}

/** What the tooltip describes: it opens when the pointer rests on it or keyboard focus reaches
 *  it, and the trigger points `aria-describedby` at it while it's open. */
function Trigger(props: RichTooltipTriggerProps): JSX.Element {
    const { scope, api, interactive } = context.use("Trigger");
    const longPress = useTooltipLongPress(
        (open) => api().setOpen(open),
        interactive,
    );
    const rest = omit(props, "unstyled", "as");
    return scope.render("trigger", {
        element: "button",
        ref: longPress,
        as: () => props.as,
        machine: () => {
            const currentApi = api();
            const triggerProps = currentApi.getTriggerProps();
            return !interactive() && currentApi.open
                ? {
                      ...triggerProps,
                      "aria-describedby": currentApi.getContentProps().id,
                  }
                : triggerProps;
        },
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** Places the tooltip against the trigger; hidden once it's closed and its exit animation is over.
 *  Unless the tooltip is interactive, it lets the pointer through, as the surface does: Zag lays it
 *  out at the corner of its containing block as it opens, before placing it, where it would take
 *  the pointer from a trigger there and close the tooltip. The registry doesn't style it. */
function Positioner(props: RichTooltipPartProps): JSX.Element {
    const { scope, api, presence, interactive } = context.use("Positioner");
    const rest = omit(props, "unstyled");
    return scope.render("positioner", {
        element: "div",
        machine: () => {
            const machine = normalizeSolidProps(
                overlayPositionerProps(
                    api().getPositionerProps(),
                    presence.present(),
                ),
            );
            return interactive()
                ? machine
                : {
                      ...machine,
                      style: {
                          ...(machine.style as JSX.CSSProperties),
                          "pointer-events": "none",
                      },
                  };
        },
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The tooltip's surface, holding its text. It stays while its exit animation runs. */
function Content(props: RichTooltipPartProps): JSX.Element {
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

/** The rich tooltip's title. */
function Subhead(props: RichTooltipPartProps): JSX.Element {
    const { scope } = context.use("Subhead");
    const rest = omit(props, "unstyled");
    return scope.render("subhead", {
        element: "span",
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The rich tooltip's text. */
function SupportingText(props: RichTooltipPartProps): JSX.Element {
    const { scope } = context.use("SupportingText");
    const rest = omit(props, "unstyled");
    return scope.render("supportingText", {
        element: "span",
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The rich tooltip's actions: text buttons. */
function Actions(props: RichTooltipPartProps): JSX.Element {
    const { scope } = context.use("Actions");
    const rest = omit(props, "unstyled");
    return scope.render("actions", {
        element: "div",
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** A caret pointing at the trigger, a child of the content. Placed against the trigger and drawn
 *  in the surface's color so it follows the surface's enter and exit motion. */
function Caret(props: RichTooltipPartProps): JSX.Element {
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

/** The ready-made tooltip's props: Root's, with `class`, `style`, and `slotProps` keyed by part,
 *  the trigger's label, the subhead, text, and actions as content, and `caret`. */
export interface RichTooltipProps
    extends
        Omit<RichTooltipRootProps, keyof SlotKeyedProps<Anatomy> | "children">,
        SlotKeyedProps<Anatomy>,
        RichTooltipContentProps<JSX.Element>,
        WebPortalProps {}

const READY_MADE_PROPS = [
    "class",
    "style",
    "slotProps",
    ...RICH_TOOLTIP_CONTENT_PROPS,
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

/** The ready-made tooltip: the trigger, drawn as a button, when given a label, and the tooltip
 *  with its subhead, text, and actions, each only when given, and, given `caret`, a caret. */
function ReadyMade(props: RichTooltipProps): JSX.Element {
    const slots = createSlotProps(props);
    const own = omit(props, ...READY_MADE_PROPS) as RichTooltipRootProps;
    const root = slots("root") as object;
    const trigger = slots("trigger");
    const positioner = slots("positioner");
    const content = slots("content");
    const caret = slots("caret");
    const subhead = slots("subhead");
    const supportingText = slots("supportingText");
    const actions = slots("actions");
    return (
        <Root {...own} {...root}>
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
                        <Present value={props.subhead}>
                            {(content) => (
                                <Subhead {...subhead}>{content()}</Subhead>
                            )}
                        </Present>
                        <Present value={props.supportingText}>
                            {(content) => (
                                <SupportingText {...supportingText}>
                                    {content()}
                                </SupportingText>
                            )}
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

/** Material's rich tooltip. Use it ready-made, `<RichTooltip trigger="Drafts" subhead="Drafts"
 *  supportingText="…" actions={…} />`, or compose its parts under `RichTooltip.Root`: `Trigger`,
 *  then `Positioner` holding `Content` with `Subhead`, `SupportingText` and `Actions`, and a
 *  `Caret`. */
export const RichTooltip = Object.assign(ReadyMade, {
    Root,
    Trigger,
    Positioner,
    Content,
    Subhead,
    SupportingText,
    Actions,
    Caret,
});
