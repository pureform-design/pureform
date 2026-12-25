// The toast on React Native: `createToaster()` is Zag's toast store, as on the web, and
// `<Toaster toaster={…} />` shows its toasts in a column at the toaster's placement, over the page
// (put it last in the app's root, inside the provider). Each toast closes after its duration (held
// while it's pressed or the pointer is over it; a `loading` toast stays), by its action, its close
// button, the store's `dismiss`, or a sideways swipe (as on the web: past half its width or a
// flick, it leaves that way; short of that, it settles back; a toast that can't be closed doesn't
// move), then fades out. Zag's machines need the DOM, so this times the
// toasts itself, from the store's data.

import { toastAnatomy } from "@pureform/anatomy";
import type { TestIdOverride } from "@pureform/anatomy";
import {
    isPresent,
    isToastType,
    TOAST_GLYPHS,
    toasterOptions,
    toastSelection,
    toastSwipeRelease,
} from "@pureform/binding-core";
import type {
    IndicationProps,
    ToasterOptions,
    ToastInstance,
    ToastInstances,
    ToastPart,
    ToastPlacement,
    ToastVariantProps,
} from "@pureform/binding-core";
import * as toast from "@pureform/machines/toast";
import { NATIVE_DRIVER } from "@pureform/rn-adapter/animated";
import { useReducedMotion, useTokens } from "@pureform/rn-adapter/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Animated, Easing, Pressable, StyleSheet } from "react-native";
import type { LayoutChangeEvent } from "react-native";

import { IconSlot, iconSlot } from "../icon-style";
import { useIcon } from "../icons";
import { useHeldTimeout } from "../overlay";
import { testIdOf, withEngine } from "../parts";
import { usePortalHost } from "../portal-host";
import { usePresence } from "../presence";
import { useEngine } from "../provider";
import { useSidewaysPan } from "../sideways-pan";
import { useNativeSlotReader } from "../slot-props";
import type { NativeSlotProps } from "../slot-props";
import { useComponentSlots } from "../styles";
import { SurfaceButton } from "../surface-button";

/** A toaster: Zag's toast store. Call `create`, `success`, `error`, `warning`, `info`, `loading`,
 *  `update` and `dismiss` on it. */
export type ToastStore = toast.Store<ReactNode>;

/** One toast's data, as the store holds it. */
export type ToastData = toast.Props<ReactNode>;

/** A new toaster, with pureform's defaults (bottom end, at most 3, 5 s each). Make it once. */
export const createToaster = (options?: ToasterOptions): ToastStore => {
    const resolved = toasterOptions(options);
    // The shared store's transport is CSS-based; Native never reads its layout projection.
    return toast.createStore({ ...resolved, offsets: `${resolved.offsets}px` });
};

/** What each part renders as, for its keyed `style` and `slotProps`. */
export interface ToasterHosts {
    readonly root: "View";
    readonly icon: "Text";
    readonly title: "Text";
    readonly description: "Text";
    readonly group: "View";
    readonly actionTrigger: "Pressable";
    readonly closeTrigger: "Pressable";
}

/** The toaster's props; a toast's parts are also keyed by toast, `ToastInstance`. */
export interface ToasterProps
    extends
        ToastVariantProps,
        IndicationProps,
        NativeSlotProps<ToasterHosts, ToastInstances> {
    readonly toaster: ToastStore;
    /** Where the toasts stack, overriding the toaster store's default placement. */
    readonly placement?: ToastPlacement | undefined;
    /** The close buttons' name for assistive technology. Default "Dismiss". */
    readonly closeLabel?: string | undefined;
    readonly testId?: TestIdOverride<ToastPart> | undefined;
}

// A toast the store holds, and whether it's on its way out.
type Shown = ToastData & { readonly dismissing?: boolean };

// The store's visible toasts, newest first, each with its latest data.
function useToasts(store: ToastStore): readonly Shown[] {
    const [toasts, setToasts] = useState<readonly Shown[]>(
        () => store.getVisibleToasts() as Shown[],
    );
    useEffect(() => {
        setToasts(store.getVisibleToasts() as Shown[]);
        return store.subscribe(() => {
            setToasts(store.getVisibleToasts() as Shown[]);
        });
    }, [store]);
    return toasts;
}

function ToastButtonImpl(props: {
    readonly toaster: ToasterProps;
    readonly type: string | undefined;
    readonly part: "actionTrigger" | "closeTrigger";
    readonly instance: ToastInstance | undefined;
    readonly label: string | undefined;
    readonly onPress: () => void;
    readonly children: ReactNode;
}): ReactNode {
    const nativeSlots = useNativeSlotReader("toast");
    return (
        <SurfaceButton
            anatomy={toastAnatomy}
            component="toast"
            part={props.part}
            selection={toastSelection(props.type, props.toaster)}
            indication={props.toaster.indication}
            testId={props.toaster.testId}
            slot={nativeSlots(props.toaster)}
            instance={props.instance}
            label={props.label}
            onPress={props.onPress}
        >
            {props.children}
        </SurfaceButton>
    );
}

const ToastButton = withEngine(ToastButtonImpl, "ToastButton");

// Moves shorter than this are a press, not a swipe (the web's toast swipe's).
const SWIPE_SLOP = 8;
// How long a let-go toast takes to settle back or leave, and on what curve (the web's).
const SWIPE_SETTLE_MS = 200;
const SWIPE_EASING = Easing.bezier(0.2, 0, 0, 1);

// A toast's sideways swipe: where it is (`x`), how faded, whether a drag holds it, and the pan
// handlers. `dismiss` runs once a swipe has carried it out.
function useToastSwipe(closable: boolean, dismiss: () => void) {
    const [x] = useState(() => new Animated.Value(0));
    const [width, setWidth] = useState(0);
    const latestWidth = useRef(0);
    // oxlint-disable-next-line react/refs -- the latest value for callbacks and gestures that run after render
    latestWidth.current = width;
    const [held, setHeld] = useState(false);
    const reducedMotion = useReducedMotion();
    const to = (value: number, done?: () => void) => {
        if (reducedMotion) {
            x.setValue(value);
            done?.();
            return;
        }
        Animated.timing(x, {
            toValue: value,
            duration: SWIPE_SETTLE_MS,
            easing: SWIPE_EASING,
            useNativeDriver: NATIVE_DRIVER,
        }).start(({ finished }) => {
            if (finished) done?.();
        });
    };
    const handlers = useSidewaysPan({
        slop: SWIPE_SLOP,
        enabled: () => closable,
        start: () => {
            x.stopAnimation();
            setHeld(true);
        },
        move: (dx) => x.setValue(dx),
        release: (dx, vx) => {
            setHeld(false);
            const away = latestWidth.current;
            if (
                toastSwipeRelease({ offset: dx, velocity: vx, width: away }) ===
                "dismissed"
            ) {
                to((Math.sign(dx) || 1) * away, dismiss);
            } else to(0);
        },
        cancel: () => {
            setHeld(false);
            to(0);
        },
    });
    const away = Math.max(width, 1);
    return {
        held,
        handlers,
        onLayout: (event: LayoutChangeEvent) =>
            setWidth(event.nativeEvent.layout.width),
        style: {
            transform: [{ translateX: x }],
            // Fades as it goes, gone at its own width.
            opacity: x.interpolate({
                inputRange: [-away, 0, away],
                outputRange: [0, 1, 0],
                extrapolate: "clamp",
            }),
        },
    };
}

const TOAST_PARTS = [
    "root",
    "icon",
    "title",
    "description",
    "actionTrigger",
    "closeTrigger",
] as const;

function ToastStatusIcon(props: {
    readonly type: keyof typeof TOAST_GLYPHS;
}): ReactNode {
    return useIcon("toast", props.type, {
        fallback: TOAST_GLYPHS[props.type],
    });
}

function ToastCloseIcon(): ReactNode {
    return useIcon("toast", "close", { fallback: "×" });
}

function ToastItem(props: {
    readonly item: Shown;
    readonly toaster: ToasterProps;
    readonly index: number;
    readonly zIndex: number;
}): ReactNode {
    const nativeSlots = useNativeSlotReader("toast");
    const slot = nativeSlots(props.toaster);
    const { item, toaster } = props;
    const store = toaster.toaster;
    const engine = useEngine();
    const open = !item.dismissing;
    const presence = usePresence(open, "popup");
    const {
        styles: s,
        selected,
        views: v,
    } = useComponentSlots<ToastPart>(
        "toast",
        toastSelection(item.type, toaster),
    );
    const duration =
        item.type === "loading"
            ? Infinity
            : (item.duration ?? store.attrs.duration);
    const dismiss = () => store.dismiss(item.id);
    const swipe = useToastSwipe(open && item.closable !== false, dismiss);
    const { holdProps } = useHeldTimeout(open, duration, dismiss, swipe.held);
    useLayoutEffect(() => {
        if (!presence.present) store.remove(item.id);
    }, [presence.present, store, item.id]);
    const type = isToastType(item.type) ? item.type : "info";
    if (!presence.present) return null;
    const id = (part: ToastPart) =>
        testIdOf(toastAnatomy, part, toaster.testId);
    const toast = TOAST_PARTS.some((part) => slot.each(part))
        ? { id: item.id!, type, index: props.index }
        : undefined;
    return (
        <engine.View
            {...presence.props}
            style={{
                pointerEvents: open ? "auto" : "none",
                zIndex: props.zIndex,
                ...presence.style,
            }}
        >
            <Animated.View
                {...swipe.handlers}
                onLayout={swipe.onLayout}
                style={swipe.style}
            >
                <Pressable {...holdProps}>
                    <v.root.View
                        {...slot.props("root", toast)}
                        role="status"
                        aria-live="polite"
                        style={slot.style(
                            "root",
                            { ...s.root, maxWidth: "100%" },
                            toast,
                        )}
                        testID={id("root")}
                    >
                        <v.icon.View
                            {...slot.props("icon", toast)}
                            aria-hidden
                            style={slot.style("icon", s.icon, toast)}
                            testID={id("icon")}
                        >
                            {(() => {
                                const baseSlot = iconSlot(selected, "icon");
                                const effective = StyleSheet.flatten(
                                    slot.style("icon", s.icon, toast) as never,
                                ) as typeof baseSlot.style;
                                return (
                                    <IconSlot
                                        style={
                                            effective
                                                ? {
                                                      ...baseSlot.style,
                                                      ...effective,
                                                  }
                                                : baseSlot.style
                                        }
                                        iconFill={baseSlot.iconFill}
                                        motion={effective ?? s.icon}
                                    >
                                        <ToastStatusIcon type={type} />
                                    </IconSlot>
                                );
                            })()}
                        </v.icon.View>
                        {isPresent(item.title) ? (
                            <v.title.Text
                                {...slot.props("title", toast)}
                                style={slot.style("title", s.title, toast)}
                                testID={id("title")}
                            >
                                {item.title}
                            </v.title.Text>
                        ) : null}
                        {isPresent(item.description) ? (
                            <v.description.Text
                                {...slot.props("description", toast)}
                                style={slot.style(
                                    "description",
                                    s.description,
                                    toast,
                                )}
                                testID={id("description")}
                            >
                                {item.description}
                            </v.description.Text>
                        ) : null}
                        {item.action ? (
                            <ToastButton
                                toaster={toaster}
                                type={item.type}
                                part="actionTrigger"
                                instance={toast}
                                label={item.action.label}
                                onPress={() => {
                                    item.action?.onClick();
                                    store.dismiss(item.id);
                                }}
                            >
                                {item.action.label}
                            </ToastButton>
                        ) : null}
                        {item.closable !== false ? (
                            <ToastButton
                                toaster={toaster}
                                type={item.type}
                                part="closeTrigger"
                                instance={toast}
                                label={toaster.closeLabel ?? "Dismiss"}
                                onPress={() => store.dismiss(item.id)}
                            >
                                <ToastCloseIcon />
                            </ToastButton>
                        ) : null}
                    </v.root.View>
                </Pressable>
            </Animated.View>
        </engine.View>
    );
}

function ToasterImpl(props: ToasterProps): ReactNode {
    const nativeSlots = useNativeSlotReader("toast");
    const slot = nativeSlots(props);
    const toasts = useToasts(props.toaster);
    const host = usePortalHost();
    const insets = host?.insets ?? { top: 0, right: 0, bottom: 0, left: 0 };
    const margin = Number(useTokens()["spacing.4"] ?? 16) || 16;
    const { styles: s, views: v } = useComponentSlots<ToastPart>(
        "toast",
        toastSelection(undefined, props),
    );
    const placement = props.placement ?? props.toaster.attrs.placement;
    const { gap } = props.toaster.attrs;
    const [side, align = "center"] = placement.split("-");
    const top = side === "top";
    return (
        <v.group.View
            {...slot.props("group")}
            pointerEvents="box-none"
            role="region"
            aria-label="Notifications"
            style={slot.style("group", {
                ...s.group,
                position: "absolute",
                ...(top
                    ? { top: insets.top + margin }
                    : { bottom: insets.bottom + margin }),
                start: insets.left + margin,
                end: insets.right + margin,
                width: undefined,
                flexDirection: top ? "column" : "column-reverse",
                alignItems:
                    align === "start"
                        ? "flex-start"
                        : align === "end"
                          ? "flex-end"
                          : "center",
                gap,
            })}
            testID={testIdOf(toastAnatomy, "group", props.testId)}
        >
            {toasts.map((item, index) => (
                <ToastItem
                    key={item.id}
                    item={item}
                    toaster={props}
                    index={index}
                    zIndex={toasts.length - index}
                />
            ))}
        </v.group.View>
    );
}

/** The toaster's region, which shows a toast store's toasts: `<Toaster toaster={toaster} />`,
 *  then `toaster.success({ title: "Saved" })`. A notification outside Material 3; Material's own
 *  message is the snackbar. */
export const Toaster = withEngine(ToasterImpl, "Toaster");
