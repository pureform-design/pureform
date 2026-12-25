// The snackbar's surface: its message, an action, and a close button, each rippling when pressed.
// `useSnackbar` (queue.tsx) shows them over the page one at a time; placed by the app instead, when
// it shows and for how long is the app's, and given `open`, it grows in and fades out.

import { snackbarAnatomy } from "@pureform/anatomy";
import type { TestIdOverride } from "@pureform/anatomy";
import { isPresent, snackbarSelection } from "@pureform/binding-core";
import type {
    ChangeDetails,
    IndicationProps,
    InteractionSourceProps,
    SnackbarPart,
    SnackbarPlacement,
    SnackbarVariantProps,
} from "@pureform/binding-core";
import { useTokens } from "@pureform/rn-adapter/react";
import { useEffect, type ReactNode } from "react";
import { AccessibilityInfo, Platform, Text, View } from "react-native";

import { useIcon } from "../icons";
import { testIdOf, useControllable, withEngine } from "../parts";
import { Portal } from "../portal";
import { usePortalHost } from "../portal-host";
import { useOverlayPresence } from "../presence";
import { useDirection, useEngine } from "../provider";
import { useNativeSlotReader } from "../slot-props";
import type { NativeSlotProps, NativePartProps } from "../slot-props";
import { useComponentSlots } from "../styles";
import { SurfaceButton } from "../surface-button";

/** What each part renders as, for its keyed `style` and `slotProps`. */
export interface SnackbarHosts {
    readonly root: "View";
    readonly supportingText: "Text";
    readonly actions: "View";
    readonly action: "Pressable";
    readonly close: "Pressable";
}

export interface SnackbarProps
    extends
        SnackbarVariantProps,
        IndicationProps,
        Omit<NativeSlotProps<SnackbarHosts>, "slotProps"> {
    readonly slotProps?: Omit<
        NonNullable<NativeSlotProps<SnackbarHosts>["slotProps"]>,
        "action" | "close"
    > & {
        readonly action?: NativePartProps<"Pressable"> & InteractionSourceProps;
        readonly close?: NativePartProps<"Pressable"> & InteractionSourceProps;
    };
    /** The message. */
    readonly supportingText?: ReactNode;
    /** The action's label. */
    readonly action?: ReactNode;
    readonly onAction?: (() => void) | undefined;
    /** The close button's name for assistive technology. Default "Dismiss". */
    readonly closeLabel?: string | undefined;
    /** What the close button shows. Default a multiplication sign. */
    readonly closeIcon?: ReactNode;
    readonly onClose?: (() => void) | undefined;
    /** Whether it shows: it grows in when this turns true and fades out when it turns false,
     *  rendering nothing once it's gone. Without it or `defaultOpen`, the surface is always
     *  shown, still. */
    readonly open?: boolean | undefined;
    /** Whether it starts shown, uncontrolled: its close button, its action and Escape inside it
     *  close it, as the web's. */
    readonly defaultOpen?: boolean | undefined;
    readonly onOpenChange?:
        | ((details: ChangeDetails<"open", boolean>) => void)
        | undefined;
    /** Fixes the snackbar to an edge or corner of the viewport. Omit to place it yourself. */
    readonly placement?: SnackbarPlacement | undefined;
    readonly testId?: TestIdOverride<SnackbarPart> | undefined;
}

function SnackbarButtonImpl(props: {
    readonly snackbar: SnackbarProps;
    readonly part: "action" | "close";
    readonly label: string | undefined;
    readonly onPress: (() => void) | undefined;
    readonly children: ReactNode;
}): ReactNode {
    const nativeSlots = useNativeSlotReader("snackbar");
    return (
        <SurfaceButton
            anatomy={snackbarAnatomy}
            component="snackbar"
            part={props.part}
            selection={snackbarSelection(props.snackbar)}
            indication={props.snackbar.indication}
            testId={props.snackbar.testId}
            slot={nativeSlots(props.snackbar)}
            label={props.label}
            onPress={props.onPress}
        >
            {props.children}
        </SurfaceButton>
    );
}

const SnackbarButton = withEngine(SnackbarButtonImpl, "SnackbarButton");

function SnackbarCloseIcon(): ReactNode {
    return useIcon("snackbar", "close", { fallback: "×" });
}

function SnackbarImpl(props: SnackbarProps): ReactNode {
    const nativeSlots = useNativeSlotReader("snackbar");
    const engine = useEngine();
    const host = usePortalHost();
    const insets = host?.insets ?? { top: 0, right: 0, bottom: 0, left: 0 };
    const margin = Number(useTokens()["spacing.4"] ?? 16) || 16;
    const { styles: s, views: v } = useComponentSlots<SnackbarPart>(
        "snackbar",
        snackbarSelection(props),
    );
    const managed = props.open !== undefined || props.defaultOpen !== undefined;
    const [own, setOwn] = useControllable(
        "Snackbar",
        "open",
        props.open,
        props.defaultOpen,
        props.onOpenChange,
        true,
    );
    const open = managed ? own : undefined;
    const announcement = open === false ? null : props.supportingText;
    useEffect(() => {
        // iOS has no Android-style live region. The queue uses this same surface, so announce
        // here once for both queued and standalone snackbars, never once in each layer.
        if (
            open !== false &&
            Platform.OS === "ios" &&
            typeof props.supportingText === "string"
        ) {
            AccessibilityInfo.announceForAccessibility(props.supportingText);
        }
    }, [open, props.supportingText]);
    const announcer = (
        <Text
            role="status"
            aria-live="polite"
            aria-atomic
            accessibilityLiveRegion="polite"
            style={{
                position: "absolute",
                width: 1,
                height: 1,
                overflow: "hidden",
            }}
        >
            {announcement}
        </Text>
    );
    const presence = useOverlayPresence(open, "popup");
    const close = () => {
        if (managed && own) setOwn(false);
    };
    const id = (part: SnackbarPart) =>
        testIdOf(snackbarAnatomy, part, props.testId);
    const slot = nativeSlots(props);
    if (!presence.present) return announcer;
    // The engine's view where it enters and leaves, the slot's own while it's still.
    const Root = open === undefined ? v.root : engine;
    // Escape inside it closes it, on the web.
    const onKeyDown = (event: { nativeEvent: { key: string } }) => {
        if (event.nativeEvent.key === "Escape") close();
    };
    const surface = (
        <Root.View
            {...slot.props("root")}
            {...slot.with("root", presence.props)}
            {...({ onKeyDown } as object)}
            role="group"
            style={slot.style("root", { ...s.root, ...presence.style })}
            testID={id("root")}
        >
            <v.supportingText.Text
                {...slot.props("supportingText")}
                style={slot.style("supportingText", s.supportingText)}
                testID={id("supportingText")}
            >
                {props.supportingText}
            </v.supportingText.Text>
            <v.actions.View
                {...slot.props("actions")}
                style={slot.style("actions", s.actions)}
                testID={id("actions")}
            >
                {isPresent(props.action) ? (
                    <SnackbarButton
                        snackbar={props}
                        part="action"
                        label={
                            typeof props.action === "string"
                                ? props.action
                                : undefined
                        }
                        onPress={() => {
                            props.onAction?.();
                            close();
                        }}
                    >
                        {props.action}
                    </SnackbarButton>
                ) : null}
                <SnackbarButton
                    snackbar={props}
                    part="close"
                    label={props.closeLabel ?? "Dismiss"}
                    onPress={() => {
                        props.onClose?.();
                        close();
                    }}
                >
                    {isPresent(props.closeIcon) ? (
                        props.closeIcon
                    ) : (
                        <SnackbarCloseIcon />
                    )}
                </SnackbarButton>
            </v.actions.View>
        </Root.View>
    );
    if (!props.placement) {
        return (
            <>
                {announcer}
                {surface}
            </>
        );
    }
    const [side, align = "center"] = props.placement.split("-");
    const top = side === "top";
    const rtl = useDirection() === "rtl";
    return (
        <>
            {announcer}
            <Portal layer="snackbar">
                <View
                    pointerEvents="box-none"
                    style={{
                        position: "absolute",
                        ...(top
                            ? { top: insets.top + margin }
                            : { bottom: insets.bottom + margin }),
                        start: (rtl ? insets.right : insets.left) + margin,
                        end: (rtl ? insets.left : insets.right) + margin,
                        alignItems:
                            align === "start"
                                ? "flex-start"
                                : align === "end"
                                  ? "flex-end"
                                  : "center",
                        zIndex: s.root?.zIndex as number | undefined,
                    }}
                >
                    {surface}
                </View>
            </Portal>
        </>
    );
}

/** Material's snackbar surface: `<Snackbar supportingText="Archived" action="Undo" />`. */
export const Snackbar = withEngine(SnackbarImpl, "Snackbar");
