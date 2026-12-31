// What the plain and the rich tooltip share on React Native: the overlay behind a trigger. It
// renders the trigger in place and shows the surface (the component's own) against it over the
// page, through the portal host: after the pointer rests on the trigger, at once when the keyboard
// focuses it, or on a long press; it hides when the pointer leaves, focus goes, the trigger is
// pressed, Escape or the back button, or a while after a long press ends.

import type { ChangeDetails, OverlayPositioning } from "@pureform/binding-core";
import type { MutableInteractionSource } from "@pureform/binding-core/interaction";
import { useMachine } from "@pureform/fsm-react-native";
import * as hoverCard from "@pureform/machines/hover-card";
import * as tooltip from "@pureform/machines/tooltip";
import { useEffect, useId, useRef, useState } from "react";
import type { ComponentType, ReactNode } from "react";
import { Pressable } from "react-native";

import { Button } from "./button/button";
import { locatedView, useInteractionSource } from "./interaction";
import { Anchored, useAnchor, useDismiss, useMeasuredAnchor } from "./overlay";
import type { Placed } from "./overlay";
import { useStableCallback } from "./parts";
import { Portal } from "./portal";
import { usePresence } from "./presence";
import { useEngine } from "./provider";

/** What a tooltip gives the trigger it renders. */
export interface TooltipTriggerProps {
    /** The trigger's hover, focus, and presses, which show and hide the tooltip and say where
     *  the trigger is: give it to a pureform component's `interactionSource`, or emit to it from
     *  your own `Pressable` (`useIndication`). */
    readonly interactionSource: MutableInteractionSource;
    /** Shows the tooltip: give it to the trigger's `onLongPress`, so that a long press shows it
     *  rather than pressing the trigger. */
    readonly onLongPress: () => void;
    /** While it shows, the tooltip's `nativeID`, which describes the trigger. */
    readonly "aria-describedby"?: string | undefined;
}

/** How long a tooltip shown by a long press stays after the press ends, in milliseconds. */
export const LONG_PRESS_TOOLTIP_MS = 1500;

export interface TooltipBehaviorProps {
    /** What it describes, rendered in place: a label, for a `Button`, or a function rendering
     *  your own trigger with the props it's given (`(trigger) => <IconButton {...trigger} … />`).
     *  Given it, the tooltip shows over the page against the trigger and hides itself; without
     *  it, the tooltip is its surface alone. */
    readonly trigger?:
        | ReactNode
        | ((trigger: TooltipTriggerProps) => ReactNode);
    /** With a trigger, whether it starts shown. */
    readonly defaultOpen?: boolean | undefined;
    /** With a trigger, called when it asks to show or hide. */
    readonly onOpenChange?:
        | ((details: ChangeDetails<"open", boolean>) => void)
        | undefined;
    /** With a trigger, how long the pointer rests on it before the tooltip shows, in
     *  milliseconds. Default 400. */
    readonly openDelay?: number | undefined;
    /** With a trigger, how long the tooltip stays after the pointer leaves, in milliseconds.
     *  Default 150. */
    readonly closeDelay?: number | undefined;
    /** With a trigger, never shows. */
    readonly disabled?: boolean | undefined;
    /** Whether the tooltip takes presses and the pointer, as a rich tooltip's actions need: the
     *  pointer can move onto it, and one shown by a long press stays until a press outside it.
     *  Default false, and true for the rich tooltip. */
    readonly interactive?: boolean | undefined;
    /** Whether Escape and the back button hide it. Default true. */
    readonly closeOnEscape?: boolean | undefined;
    /** Whether pressing the trigger hides it. Default true. */
    readonly closeOnClick?: boolean | undefined;
    /** With a trigger, where it shows against it. Default `{ placement: "bottom", gutter: 8,
     *  flip: true }`. */
    readonly positioning?: OverlayPositioning | undefined;
    /** Whether it shows: it grows in when this turns true and fades out when it turns false,
     *  rendering nothing once it's gone. Without it, the surface is always shown, still. */
    readonly open?: boolean | undefined;
}

// What showed it: the pointer resting, keyboard focus, or a long press.
type Cause = "pointer" | "focus" | "longPress";

interface OverlayMachineAdapter {
    readonly open: boolean;
    readonly setOpen: (next: boolean) => void;
    readonly describeTrigger: boolean;
}

function TooltipOverlayBody<S extends object>({
    surface: Surface,
    interactiveByDefault,
    machine: { open, setOpen, describeTrigger },
    ...props
}: TooltipHostProps<S> & {
    readonly machine: OverlayMachineAdapter;
}): ReactNode {
    const {
        trigger,
        open: _open,
        defaultOpen: _defaultOpen,
        onOpenChange: _onOpenChange,
        openDelay = 400,
        closeDelay = 150,
        disabled = false,
        interactive: _interactive,
        closeOnEscape = true,
        closeOnClick = true,
        positioning,
        ...surfaceProps
    } = props;
    const interactive = props.interactive ?? interactiveByDefault;
    const engine = useEngine();
    const source = useInteractionSource();
    const anchor = useAnchor(source);
    const [cause, setCause] = useState<Cause>();
    const presence = usePresence(open, "popup");
    const measured = useMeasuredAnchor(open, presence.present, source, anchor);

    // One pending change at a time: showing after the open delay, or hiding after the close
    // delay.
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
    const latestOpen = useRef(open);
    // oxlint-disable-next-line react/refs -- the latest value for callbacks and gestures that run after render
    latestOpen.current = open;
    const cancel = () => clearTimeout(timer.current);
    const show = useStableCallback((by: Cause, delay: number = 0) => {
        cancel();
        if (disabled) return;
        const go = () => {
            setCause(by);
            if (!latestOpen.current) setOpen(true);
        };
        if (delay > 0) timer.current = setTimeout(go, delay);
        else go();
    });
    const hide = useStableCallback((delay: number = 0) => {
        cancel();
        const go = () => {
            if (latestOpen.current) setOpen(false);
        };
        if (delay > 0) timer.current = setTimeout(go, delay);
        else go();
    });
    useEffect(() => cancel, []);
    const longPressed = useRef(false);
    useEffect(
        () =>
            source.subscribe((interaction) => {
                switch (interaction.type) {
                    case "hoverEnter":
                        return show("pointer", openDelay);
                    case "hoverExit":
                        return hide(closeDelay);
                    case "focus":
                        return interaction.visible ? show("focus") : undefined;
                    case "blur":
                        return hide();
                    case "press":
                        longPressed.current = false;
                        return closeOnClick ? hide() : cancel();
                    case "release":
                    case "cancel":
                        // A long press ends: a plain tooltip goes a while after; an interactive
                        // one stays for its actions.
                        if (longPressed.current && !interactive) {
                            hide(LONG_PRESS_TOOLTIP_MS);
                        }
                        return undefined;
                }
                return undefined;
            }),
        [source, openDelay, closeDelay, closeOnClick, interactive, show, hide],
    );
    const onLongPress = useStableCallback(() => {
        longPressed.current = true;
        show("longPress");
    });
    useDismiss(open && closeOnEscape, () => hide());
    const id = useId();
    const shown = open && presence.present && measured !== undefined;
    const given: TooltipTriggerProps = {
        interactionSource: source,
        onLongPress,
        ...(describeTrigger && shown ? { "aria-describedby": id } : {}),
    };
    const content = (placed: Placed | undefined) => (
        <engine.View
            {...presence.props}
            nativeID={id}
            style={{
                pointerEvents: open && interactive ? "auto" : "none",
                ...(placed ? { transformOrigin: placed.transformOrigin } : {}),
                ...presence.style,
            }}
        >
            <Surface {...(surfaceProps as unknown as S)} />
        </engine.View>
    );
    return (
        <>
            {typeof trigger === "function" ? (
                trigger(given)
            ) : (
                <Button
                    label={trigger}
                    interactionSource={source}
                    onLongPress={onLongPress}
                    aria-describedby={given["aria-describedby"]}
                />
            )}
            {presence.present && measured ? (
                <Portal layer="tooltip">
                    <Anchored
                        anchor={measured.rect}
                        positioning={positioning}
                        placement="bottom"
                        gutter={8}
                        interactive={interactive}
                        onPressOutside={
                            interactive && cause === "longPress"
                                ? () => hide()
                                : undefined
                        }
                        exclude={() => locatedView(source)}
                    >
                        {(placed) =>
                            interactive ? (
                                // The pointer can move onto it and stay.
                                <Pressable
                                    accessible={false}
                                    focusable={false}
                                    onHoverIn={cancel}
                                    onHoverOut={() => hide(closeDelay)}
                                >
                                    {content(placed)}
                                </Pressable>
                            ) : (
                                content(placed)
                            )
                        }
                    </Anchored>
                </Portal>
            ) : null}
        </>
    );
}

function PlainTooltipOverlay<S extends object>(
    props: TooltipHostProps<S>,
): ReactNode {
    const {
        defaultOpen,
        onOpenChange,
        openDelay = 400,
        closeDelay = 150,
        disabled = false,
        closeOnEscape = true,
        closeOnClick = true,
    } = props;
    const interactive = props.interactive ?? props.interactiveByDefault;
    const machineId = useId();
    const service = useMachine(tooltip.machine, {
        id: machineId,
        open: props.open,
        defaultOpen: defaultOpen ?? false,
        openDelay,
        closeDelay,
        disabled,
        interactive,
        closeOnEscape,
        closeOnClick,
        onOpenChange,
    });
    const api = tooltip.createApi(service);
    const setOpen = useStableCallback((next: boolean) => {
        if (service.getStatus() === "NotStarted") {
            service.start();
        }
        api.setOpen(next);
    });
    const prevDisabled = useRef(disabled);
    useEffect(() => {
        const wasDisabled = prevDisabled.current;
        prevDisabled.current = disabled;
        if (wasDisabled && !disabled && props.open === true && !api.open) {
            if (service.getStatus() === "NotStarted") {
                service.start();
            }
            service.send({ type: "CONTROLLED.OPEN" });
        }
    }, [disabled, props.open, api.open, service]);
    return (
        <TooltipOverlayBody
            {...props}
            machine={{ open: api.open, setOpen, describeTrigger: true }}
        />
    );
}

function HoverCardOverlay<S extends object>(
    props: TooltipHostProps<S>,
): ReactNode {
    const {
        defaultOpen,
        onOpenChange,
        openDelay = 400,
        closeDelay = 150,
        disabled = false,
        closeOnEscape = true,
    } = props;
    const machineId = useId();
    const service = useMachine(hoverCard.machine, {
        id: machineId,
        open: props.open,
        defaultOpen: defaultOpen ?? false,
        openDelay,
        closeDelay,
        disabled,
        closeOnEscape,
        closeOnInteractOutside: true,
        onOpenChange,
    });
    const api = hoverCard.createApi(service);
    const setOpen = useStableCallback((next: boolean) => {
        if (service.getStatus() === "NotStarted") {
            service.start();
        }
        api.setOpen(next);
    });
    const prevDisabled = useRef(disabled);
    useEffect(() => {
        const wasDisabled = prevDisabled.current;
        prevDisabled.current = disabled;
        if (wasDisabled && !disabled && props.open === true && !api.open) {
            if (service.getStatus() === "NotStarted") {
                service.start();
            }
            service.send({ type: "CONTROLLED.OPEN" });
        }
    }, [disabled, props.open, api.open, service]);
    return (
        <TooltipOverlayBody
            {...props}
            machine={{
                open: api.open,
                setOpen,
                describeTrigger: props.interactive === false,
            }}
        />
    );
}

/** What the host takes: the overlay's props, the surface component, and the rest, which it gives
 *  the surface. */
export type TooltipHostProps<S extends object> = TooltipBehaviorProps &
    S & {
        readonly surface: ComponentType<S>;
        readonly interactiveByDefault: boolean;
    };

/** The surface alone without a trigger, else the overlay. */
export function TooltipHost<S extends object>(
    props: TooltipHostProps<S>,
): ReactNode {
    const { surface: Surface, interactiveByDefault: _, ...rest } = props;
    if (props.trigger === undefined) {
        return <Surface {...(rest as unknown as S)} />;
    }
    return props.interactiveByDefault ? (
        <HoverCardOverlay {...props} />
    ) : (
        <PlainTooltipOverlay {...props} />
    );
}
