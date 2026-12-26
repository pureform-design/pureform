// What the overlays that open over the page share: where one goes against its trigger (the side
// and alignment, flipped where there's no room and shifted to stay on screen), the trigger's box
// from its interactions, and dismissing the topmost with Android's back button or Escape on the
// web.

import type {
    ChangeDetails,
    OverlayPlacement,
    OverlayPositioning,
} from "@pureform/binding-core";
import type {
    InteractionSource,
    MutableInteractionSource,
} from "@pureform/binding-core/interaction";
import { useMachine } from "@pureform/fsm-react-native";
import * as menu from "@pureform/machines/menu";
import * as popover from "@pureform/machines/popover";
import {
    createContext,
    useContext,
    useEffect,
    useId,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import type { ComponentRef, ComponentType, ReactNode } from "react";
import {
    BackHandler,
    Platform,
    Pressable,
    StyleSheet,
    View,
} from "react-native";
import type {
    LayoutChangeEvent,
    StyleProp,
    ViewProps,
    ViewStyle,
} from "react-native";

import { useExclusiveDropdown } from "./exclusive-dropdown";
import {
    locatedView,
    subscribeLocated,
    useInteractionSource,
} from "./interaction";
import { useStableCallback } from "./parts";
import { usePortalKey } from "./portal";
import { useHostBounds, usePortalHost } from "./portal-host";
import type { EdgeInsets, PortalKey, WindowRect } from "./portal-host";
import { usePresence } from "./presence";
import type { OverlayDelay, OverlayMotionName, Presence } from "./presence";
import { useDirection } from "./provider";

/** The caret diamond's side length, matching the web's `--arrow-size: 8px`. */
export const CARET_SIZE = 8;
const CARET_HALF = CARET_SIZE / 2;
const CARET_INSET = 8;

/** Where an overlay went: its top left corner in the host's layer, the side of the trigger it
 *  opened on, the point it grows from, and the caret's offset along the facing edge. */
export interface Placed {
    readonly left: number;
    readonly top: number;
    readonly side: "top" | "bottom" | "left" | "right";
    readonly transformOrigin: string;
    readonly caretOffset: number;
}

/** What `placeOverlay` takes. Boxes are in the window. */
export interface PlaceOptions {
    /** The trigger's box. */
    readonly anchor: WindowRect;
    /** The overlay's size. */
    readonly size: { readonly width: number; readonly height: number };
    /** The host's layer, which the overlay stays inside. */
    readonly bounds: WindowRect;
    /** What it keeps clear of at each edge, inside `bounds`. */
    readonly insets?: EdgeInsets | undefined;
    readonly placement: OverlayPlacement;
    /** The gap between the trigger and the overlay. */
    readonly gutter: number;
    /** Open on the other side when there's no room. */
    readonly flip: boolean;
    /** Right to left: `start` and `end` swap sides. */
    readonly rtl: boolean;
    /** How close it comes to an edge. */
    readonly padding: number;
}

const OPPOSITE = {
    top: "bottom",
    bottom: "top",
    left: "right",
    right: "left",
} as const;

const clamp = (value: number, min: number, max: number): number =>
    Math.max(min, Math.min(value, Math.max(min, max)));

/** Where an overlay goes against its trigger, as Zag's positioner places it on the web: on the
 *  placement's side, `gutter` away, aligned to the trigger's start, center, or end; on the
 *  other side when it doesn't fit and the other has more room; and shifted to stay inside the
 *  bounds. */
export function placeOverlay(options: PlaceOptions): Placed {
    const { anchor, size, gutter, padding } = options;
    const insets = options.insets ?? { top: 0, right: 0, bottom: 0, left: 0 };
    const area = {
        left: options.bounds.x + insets.left + padding,
        top: options.bounds.y + insets.top + padding,
        right: options.bounds.x + options.bounds.width - insets.right - padding,
        bottom:
            options.bounds.y + options.bounds.height - insets.bottom - padding,
    };
    const [given, alignment = "center"] = options.placement.split("-") as [
        Placed["side"],
        ("start" | "end")?,
    ];
    const room = {
        top: anchor.y - gutter - area.top,
        bottom: area.bottom - (anchor.y + anchor.height + gutter),
        left: anchor.x - gutter - area.left,
        right: area.right - (anchor.x + anchor.width + gutter),
    };
    const needs =
        given === "top" || given === "bottom" ? size.height : size.width;
    const side =
        options.flip &&
        room[given] < needs &&
        room[OPPOSITE[given]] > room[given]
            ? OPPOSITE[given]
            : given;
    const vertical = side === "top" || side === "bottom";
    // `start` is the reading direction's start along a top or bottom side.
    const align =
        vertical && options.rtl && alignment !== "center"
            ? alignment === "start"
                ? "end"
                : "start"
            : alignment;
    const along = (start: number, length: number, own: number) =>
        align === "start"
            ? start
            : align === "end"
              ? start + length - own
              : start + (length - own) / 2;
    let x: number;
    let y: number;
    if (vertical) {
        x = along(anchor.x, anchor.width, size.width);
        y =
            side === "bottom"
                ? anchor.y + anchor.height + gutter
                : anchor.y - gutter - size.height;
        x = clamp(x, area.left, area.right - size.width);
    } else {
        y = along(anchor.y, anchor.height, size.height);
        x =
            side === "right"
                ? anchor.x + anchor.width + gutter
                : anchor.x - gutter - size.width;
        y = clamp(y, area.top, area.bottom - size.height);
    }
    // It grows from the trigger: the middle of the side that faces it, as near the trigger's
    // center as its box allows.
    const originX = vertical
        ? clamp(anchor.x + anchor.width / 2 - x, 0, size.width)
        : side === "right"
          ? 0
          : size.width;
    const originY = vertical
        ? side === "bottom"
            ? 0
            : size.height
        : clamp(anchor.y + anchor.height / 2 - y, 0, size.height);
    const edgeLength = vertical ? size.width : size.height;
    const maxCaretOffset = Math.max(0, edgeLength - CARET_SIZE);
    const caretInset = Math.min(CARET_INSET, maxCaretOffset / 2);
    const caretOffset = clamp(
        (vertical ? originX : originY) - CARET_HALF,
        caretInset,
        maxCaretOffset - caretInset,
    );
    return {
        left: x - options.bounds.x,
        top: y - options.bounds.y,
        side,
        transformOrigin: `${Math.round(originX)}px ${Math.round(originY)}px`,
        caretOffset,
    };
}

// A view a trigger's interaction happened on: React Native's (and React Native Web's, which adds
// the method to its elements) measures itself in the window.
interface Measurable {
    measureInWindow(
        done: (x: number, y: number, width: number, height: number) => void,
    ): void;
}

const isMeasurable = (value: unknown): value is Measurable =>
    typeof (value as Partial<Measurable> | null)?.measureInWindow ===
    "function";

/** A trigger, from its interactions. */
export interface TriggerAnchor {
    /** Calls back with the trigger's box in the window: the view it was last pressed, hovered,
     *  or focused on, else the point it was last pressed at, else the view it was laid out on
     *  (an overlay open from the start), else `undefined`. */
    measure(done: (anchor: WindowRect | undefined) => void): void;
    /** Focuses the trigger's view, where it can take focus (the web). */
    focus(): void;
}

/** The trigger whose interactions `source` carries. */
export function useAnchor(source: InteractionSource): TriggerAnchor {
    const last = useRef<{
        view?: Measurable;
        point?: { readonly x: number; readonly y: number };
    }>({});
    useEffect(
        () =>
            source.subscribe((interaction, _state, origin) => {
                if (isMeasurable(origin)) last.current.view = origin;
                if (
                    interaction.type === "press" &&
                    interaction.origin !== "center"
                ) {
                    last.current.point = interaction.origin;
                }
            }),
        [source],
    );
    return useMemo(
        () => ({
            measure(done) {
                const { view, point } = last.current;
                const laid = locatedView(source);
                const measurable =
                    view ??
                    (point === undefined && isMeasurable(laid)
                        ? laid
                        : undefined);
                if (measurable) {
                    measurable.measureInWindow((x, y, width, height) =>
                        done({ x, y, width, height }),
                    );
                } else {
                    done(point ? { ...point, width: 0, height: 0 } : undefined);
                }
            },
            focus() {
                const view = last.current.view as
                    | Partial<{ focus(): void }>
                    | undefined;
                view?.focus?.();
            },
        }),
        [source],
    );
}

/** The trigger's box while an overlay is `open` (pending while it's measured; `undefined` once
 *  closed and gone, by `present`): measured as it opens, and again once the trigger is laid out
 *  if it wasn't found then (an overlay open from the start, before its trigger's first layout). */
export function useMeasuredAnchor(
    open: boolean,
    present: boolean,
    source: InteractionSource,
    anchor: TriggerAnchor,
): { readonly rect: WindowRect | undefined } | undefined {
    const [measured, setMeasured] = useState<
        { readonly rect: WindowRect | undefined } | undefined
    >();
    useLayoutEffect(() => {
        if (!open) return;
        let current = true;
        anchor.measure((rect) => current && setMeasured({ rect }));
        return () => {
            current = false;
        };
    }, [open, anchor]);
    const lost = open && measured !== undefined && measured.rect === undefined;
    useEffect(() => {
        if (!lost) return undefined;
        let current = true;
        const remeasure = () =>
            anchor.measure((rect) => current && rect && setMeasured({ rect }));
        const stop = subscribeLocated(source, remeasure);
        // It may have been laid out since it was measured.
        remeasure();
        return () => {
            current = false;
            stop();
        };
    }, [lost, source, anchor]);
    if (!present && measured) setMeasured(undefined);
    return measured;
}

// The overlays Android's back button or Escape would close, the topmost last.
const dismissers: (() => void)[] = [];
let detach: (() => void) | undefined;

const onKey = (event: KeyboardEvent): void => {
    if (event.key !== "Escape" || event.repeat || dismissers.length === 0)
        return;
    // Mark prevented so a `Modal`'s own Escape (React Native Web's, on the document's keydown,
    // which skips `!e.defaultPrevented`) doesn't fire a second time, while still letting focused
    // descendants such as a `Snackbar` observe the keydown.
    event.preventDefault();
    dismissTopOverlay();
};

const attach = (): (() => void) => {
    if (Platform.OS === "web") {
        const target = globalThis.window;
        if (!target) return () => {};
        target.addEventListener("keydown", onKey, true);
        return () => target.removeEventListener("keydown", onKey, true);
    }
    const subscription = BackHandler.addEventListener(
        "hardwareBackPress",
        dismissTopOverlay,
    );
    return () => subscription.remove();
};

/** Closes the topmost overlay that Android's back button or Escape closes, if one is open.
 *  Returns whether one was. A `Modal`'s `onRequestClose` calls it, since the `Modal` takes the
 *  back button while it shows. */
export function dismissTopOverlay(): boolean {
    const top = dismissers.at(-1);
    if (!top) return false;
    top();
    return true;
}

/** While `active`, Android's back button and Escape (on the web) call `dismiss`, if it's the
 *  topmost overlay so registered. */
export function useDismiss(active: boolean, dismiss: () => void): void {
    const latest = useStableCallback(dismiss);
    useEffect(() => {
        if (!active) return undefined;
        const entry = () => latest();
        dismissers.push(entry);
        detach ??= attach();
        return () => {
            dismissers.splice(dismissers.indexOf(entry), 1);
            if (dismissers.length === 0) {
                detach?.();
                detach = undefined;
            }
        };
    }, [active, latest]);
}

/** What `Anchored` takes. */
export interface AnchoredProps {
    /** The trigger's box in the window; `undefined` places it at the layer's center. */
    readonly anchor: WindowRect | undefined;
    readonly positioning: OverlayPositioning | undefined;
    readonly placement: OverlayPlacement;
    readonly gutter: number;
    /** A press outside closes it: a layer under it takes the press on native; on the web a
     *  document pointerdown listener handles it so clicks outside the portal host also dismiss. */
    readonly onPressOutside?: (() => void) | undefined;
    /** On the web, returns an element (such as the trigger or field) whose presses don't count as
     *  outside, so clicking it toggles or focuses normally instead of dismissing first. */
    readonly exclude?: (() => unknown) | undefined;
    /** It takes presses itself. Default true. */
    readonly interactive?: boolean | undefined;
    /** Called when placement becomes ready (or resets on unmount). */
    readonly onPlaced?: ((placed: boolean) => void) | undefined;
    /** Renders it with its placement: its position, and the point it grows from. */
    readonly children: (placed: Placed | undefined) => ReactNode;
}

const OUTSIDE = StyleSheet.absoluteFill;

interface OverlaySurface {
    readonly key: PortalKey;
    readonly isModal: boolean;
    readonly element: () => unknown;
}

// Active overlay surfaces on the web, keyed by their enclosing `PortalKey` so an outside-press
// listener treats presses inside descendant portals (e.g. a submenu) or modal windows opened from
// it (e.g. a Dialog inside a Popover) as inside, without letting unrelated sibling overlays block
// dismissal.
const overlaySurfaces: OverlaySurface[] = [];

const hasPortalKeyPrefix = (key: PortalKey, prefix: PortalKey): boolean => {
    if (prefix.length === 0 || key.length < prefix.length) return false;
    for (let i = 0; i < prefix.length; i++) {
        if (key[i]![0] !== prefix[i]![0] || key[i]![1] !== prefix[i]![1]) {
            return false;
        }
    }
    return true;
};

const isDescendantSurface = (
    surface: OverlaySurface,
    ownerKey: PortalKey,
): boolean => {
    if (!hasPortalKeyPrefix(surface.key, ownerKey)) return false;
    return surface.isModal
        ? surface.key.length >= ownerKey.length
        : surface.key.length > ownerKey.length;
};

/** Registers an overlay surface's DOM element on the web while `active` so ancestor `Anchored`
 *  overlays don't treat presses inside it as outside presses. */
export function useOverlaySurface(
    key: PortalKey,
    isModal: boolean,
    element: () => unknown,
    active = true,
): void {
    const readElement = useStableCallback(element);
    useEffect(() => {
        if (Platform.OS !== "web" || !active) return undefined;
        const entry: OverlaySurface = { key, isModal, element: readElement };
        overlaySurfaces.push(entry);
        return () => {
            const index = overlaySurfaces.indexOf(entry);
            if (index !== -1) overlaySurfaces.splice(index, 1);
        };
    }, [key, isModal, readElement, active]);
}

const containsNode = (
    container: unknown,
    target: EventTarget | null,
): boolean =>
    typeof Node !== "undefined" &&
    container instanceof Node &&
    target instanceof Node &&
    container.contains(target);

/** An overlay in the host's layer, against its trigger: hidden until it knows its size and the
 *  layer's box, then placed. */
export function Anchored(props: AnchoredProps): ReactNode {
    const host = usePortalHost();
    const portalKey = usePortalKey();
    const bounds = useHostBounds(host);
    const rtl = useDirection() === "rtl";
    const [size, setSize] = useState<{ width: number; height: number }>();
    const contentRef = useRef<ComponentRef<typeof View>>(null);
    const positioning = props.positioning;
    const anchor =
        props.anchor ??
        (bounds && {
            x: bounds.x + bounds.width / 2,
            y: bounds.y + bounds.height / 2,
            width: 0,
            height: 0,
        });
    const placed =
        bounds && size && anchor
            ? placeOverlay({
                  anchor,
                  size,
                  bounds,
                  insets: host?.insets,
                  placement: positioning?.placement ?? props.placement,
                  gutter: positioning?.gutter ?? props.gutter,
                  flip: positioning?.flip ?? true,
                  rtl,
                  padding: 8,
              })
            : undefined;
    const isPlaced = placed !== undefined;
    const notifyPlaced = useStableCallback(props.onPlaced ?? (() => {}));
    useLayoutEffect(() => {
        notifyPlaced(isPlaced);
    }, [isPlaced, notifyPlaced]);
    useLayoutEffect(() => () => notifyPlaced(false), [notifyPlaced]);
    useOverlaySurface(portalKey, false, () => contentRef.current);
    const onPressOutside = useStableCallback(
        props.onPressOutside ?? (() => {}),
    );
    const hasPressOutside = props.onPressOutside !== undefined;
    const exclude = useStableCallback(props.exclude ?? (() => undefined));
    useEffect(() => {
        if (Platform.OS !== "web" || !hasPressOutside) return undefined;
        const doc = globalThis.document;
        if (!doc) return undefined;
        const onPointerDown = (event: PointerEvent) => {
            const target = event.target;
            if (containsNode(contentRef.current, target)) return;
            if (containsNode(exclude(), target)) return;
            for (const surface of overlaySurfaces) {
                if (
                    isDescendantSurface(surface, portalKey) &&
                    containsNode(surface.element(), target)
                ) {
                    return;
                }
            }
            onPressOutside();
        };
        doc.addEventListener("pointerdown", onPointerDown, true);
        return () =>
            doc.removeEventListener("pointerdown", onPointerDown, true);
    }, [hasPressOutside, onPressOutside, exclude, portalKey]);
    const onLayout = (event: LayoutChangeEvent) => {
        const { width, height } = event.nativeEvent.layout;
        if (size?.width !== width || size.height !== height) {
            setSize({ width, height });
        }
    };
    const interactive = props.interactive ?? true;
    return (
        <>
            {Platform.OS !== "web" && props.onPressOutside ? (
                <Pressable
                    accessible={false}
                    focusable={false}
                    style={OUTSIDE}
                    onPress={props.onPressOutside}
                />
            ) : null}
            <View
                ref={contentRef}
                pointerEvents={interactive ? "box-none" : "none"}
                onLayout={onLayout}
                style={{
                    position: "absolute",
                    left: placed?.left ?? 0,
                    top: placed?.top ?? 0,
                    ...(positioning?.sameWidth && props.anchor
                        ? { width: props.anchor.width }
                        : {}),
                    // Unseen until it's placed.
                    ...(placed ? {} : { opacity: 0 }),
                }}
            >
                <PlacedContext.Provider value={placed}>
                    {props.children(placed)}
                </PlacedContext.Provider>
            </View>
        </>
    );
}

const PlacedContext = createContext<Placed | undefined>(undefined);

/** The nearest enclosing `Anchored` overlay's placement, or `undefined` outside one. */
export function usePlaced(): Placed | undefined {
    return useContext(PlacedContext);
}

export interface OverlayCaretProps {
    readonly view: ComponentType<ViewProps>;
    readonly color?: unknown;
    readonly fallbackColor?: unknown;
    readonly slotProps?: ViewProps | undefined;
    readonly mergeStyle: (base: ViewStyle) => StyleProp<ViewStyle>;
    readonly testID?: string | undefined;
}

/** A caret pointing at the enclosing `Anchored` overlay's trigger, drawn inside the surface so it
 *  follows the surface's enter and exit motion. Renders nothing without an anchor placement. */
export function OverlayCaret({
    view: CaretView,
    color,
    fallbackColor,
    slotProps,
    mergeStyle,
    testID,
}: OverlayCaretProps): ReactNode {
    const placed = usePlaced();
    if (!placed) return null;
    const backgroundColor =
        typeof color === "string"
            ? color
            : typeof fallbackColor === "string"
              ? fallbackColor
              : undefined;
    const edge: ViewStyle =
        placed.side === "bottom"
            ? { top: -CARET_HALF, left: placed.caretOffset }
            : placed.side === "top"
              ? { bottom: -CARET_HALF, left: placed.caretOffset }
              : placed.side === "right"
                ? { left: -CARET_HALF, top: placed.caretOffset }
                : { right: -CARET_HALF, top: placed.caretOffset };
    const base: ViewStyle = {
        position: "absolute",
        width: CARET_SIZE,
        height: CARET_SIZE,
        transform: [{ rotate: "45deg" }],
        pointerEvents: "none",
        ...(backgroundColor === undefined ? {} : { backgroundColor }),
        ...edge,
    };
    return (
        <CaretView
            {...slotProps}
            aria-hidden
            importantForAccessibility="no"
            style={mergeStyle(base)}
            testID={testID}
        />
    );
}

/** The open state a trigger's overlay takes: controlled when `open` is defined. */
export interface AnchoredOverlayProps {
    readonly open?: boolean | undefined;
    readonly defaultOpen?: boolean | undefined;
    readonly onOpenChange?:
        | ((details: ChangeDetails<"open", boolean>) => void)
        | undefined;
}

/** A trigger's overlay (a menu, the FAB menu's items): whether it's open, the trigger's
 *  interaction source, its box when the overlay last opened (pending while it's measured), the
 *  overlay's presence, and `close` (which returns focus to the trigger on the web) and `toggle`
 *  for the trigger. The back button or Escape closes it. Render the overlay while
 *  `presence.present && measured`. */
export function useAnchoredOverlay(
    _component: string,
    props: AnchoredOverlayProps,
    motion: OverlayMotionName = "popup",
    delay?: OverlayDelay,
): {
    readonly open: boolean;
    readonly source: MutableInteractionSource;
    readonly measured: { readonly rect: WindowRect | undefined } | undefined;
    readonly presence: Presence;
    readonly close: () => void;
    readonly toggle: () => void;
    readonly dropdownId: symbol;
} {
    const machineId = useId();
    const service = useMachine(popover.machine, {
        id: machineId,
        open: props.open,
        defaultOpen: props.defaultOpen ?? false,
        onOpenChange: props.onOpenChange,
    });
    const api = popover.createApi(service);
    const open = api.open;
    const setOpen = useStableCallback((next: boolean) => {
        if (service.getStatus() === "NotStarted") {
            service.start();
        }
        api.setOpen(next);
    });
    const source = useInteractionSource();
    const anchor = useAnchor(source);
    const presence = usePresence(open, motion, delay);
    const measured = useMeasuredAnchor(open, presence.present, source, anchor);
    const close = useStableCallback(() => {
        if (!open) return;
        setOpen(false);
        // Focus goes back to the trigger, as the web's menu returns it.
        if (Platform.OS === "web") anchor.focus();
    });
    const closeWithoutFocus = useStableCallback(() => {
        if (open) setOpen(false);
    });
    const toggle = useStableCallback(() => {
        if (open) close();
        else setOpen(true);
    });
    useDismiss(open, close);
    const dropdownId = useExclusiveDropdown(open, closeWithoutFocus);
    return { open, source, measured, presence, close, toggle, dropdownId };
}

/** Props for a menu overlay backed by `@pureform/machines/menu`. */
export interface MenuOverlayProps extends AnchoredOverlayProps {
    readonly closeOnSelect?: boolean | undefined;
    readonly onSelect?:
        | ((details: { readonly value: string }) => void)
        | undefined;
}

/** A trigger's menu overlay (menu, FAB menu), backed by `@pureform/machines/menu`: open state,
 *  trigger interaction source, measured anchor rect, presence, `close`, `toggle`, `openContext`,
 *  and `selectItem`. */
export function useMenuOverlay(
    props: MenuOverlayProps,
    motion: OverlayMotionName = "popup",
    delay?: OverlayDelay,
): {
    readonly open: boolean;
    readonly source: MutableInteractionSource;
    readonly measured: { readonly rect: WindowRect | undefined } | undefined;
    readonly presence: Presence;
    readonly close: () => void;
    readonly toggle: () => void;
    readonly openContext: (point: {
        readonly x: number;
        readonly y: number;
    }) => void;
    readonly selectItem: (value: string, closeOnSelect?: boolean) => void;
    readonly dropdownId: symbol;
} {
    const machineId = useId();
    const service = useMachine(menu.machine, {
        id: machineId,
        open: props.open,
        defaultOpen: props.defaultOpen ?? false,
        closeOnSelect: props.closeOnSelect ?? true,
        onOpenChange: (details) => props.onOpenChange?.({ open: details.open }),
        onSelect: props.onSelect,
    });
    const api = menu.createApi(service);
    const open = api.open;
    const ensureStarted = () => {
        if (service.getStatus() === "NotStarted") {
            service.start();
        }
    };
    const source = useInteractionSource();
    const anchor = useAnchor(source);
    const presence = usePresence(open, motion, delay);
    const measured = useMeasuredAnchor(open, presence.present, source, anchor);
    const close = useStableCallback(() => {
        if (!open) return;
        ensureStarted();
        service.send({ type: "CLOSE", restoreFocus: true });
        // Focus goes back to the trigger, as the web's menu returns it.
        if (Platform.OS === "web") anchor.focus();
    });
    const closeWithoutFocus = useStableCallback(() => {
        if (!open) return;
        ensureStarted();
        service.send({ type: "CLOSE", restoreFocus: false });
    });
    const toggle = useStableCallback(() => {
        if (open) {
            close();
        } else {
            ensureStarted();
            service.send({ type: "OPEN" });
        }
    });
    const openContext = useStableCallback(
        (point: { readonly x: number; readonly y: number }) => {
            if (open) return;
            ensureStarted();
            service.send({ type: "CONTEXT_MENU", point });
        },
    );
    const selectItem = useStableCallback(
        (value: string, itemCloseOnSelect?: boolean) => {
            ensureStarted();
            const shouldClose =
                itemCloseOnSelect ?? props.closeOnSelect ?? true;
            service.send({
                type: "ITEM.SELECT",
                value,
                closeOnSelect: itemCloseOnSelect,
            });
            if (shouldClose && open && Platform.OS === "web") {
                anchor.focus();
            }
        },
    );
    useDismiss(open, close);
    const dropdownId = useExclusiveDropdown(open, closeWithoutFocus);
    return {
        open,
        source,
        measured,
        presence,
        close,
        toggle,
        openContext,
        selectItem,
        dropdownId,
    };
}

/** A text field's popup opened by a button over its trailing icon (the autocomplete's
 *  suggestions, the docked date picker's calendar): the popup's presence, the `container` ref
 *  for the field (`Field`'s `container`), the field's box when the popup last opened, `show`
 *  (which measures it, then opens) and `close`, and the button's `onLayout` and `style`, which
 *  cover the trailing icon at the field's height. The back button or Escape closes it. Render
 *  the popup while `presence.present && anchor`. */
export function useFieldPopup(open: boolean, setOpen: (open: boolean) => void) {
    const [placed, setPlaced] = useState(false);
    const presence = usePresence(open, "popup", undefined, placed);
    const container = useRef<Measurable>(null);
    const [anchor, setAnchor] = useState<WindowRect>();
    const [height, setHeight] = useState(0);
    const show = () =>
        container.current?.measureInWindow((x, y, width, h) => {
            setAnchor({ x, y, width, height: h });
            if (!open) setOpen(true);
        });
    const close = useStableCallback(() => {
        if (open) setOpen(false);
    });
    const onPlaced = useStableCallback((next: boolean) => {
        setPlaced((prev) => (prev === next ? prev : next));
    });
    useDismiss(open, close);
    useExclusiveDropdown(open, close);
    // Open without `show` (from the start, or by its owner): placed once it's measured.
    useEffect(() => {
        if (!open || anchor) return;
        container.current?.measureInWindow((x, y, width, h) =>
            setAnchor({ x, y, width, height: h }),
        );
    }, [open, anchor]);
    return {
        presence,
        container,
        anchor,
        onPlaced,
        show,
        close,
        trigger: {
            onLayout: () =>
                container.current?.measureInWindow((_x, _y, _w, h) =>
                    setHeight(h),
                ),
            style: {
                position: "absolute",
                top: 0,
                end: 0,
                width: 48,
                height: height || 56,
            },
        },
    } as const;
}

/** A notification's timer (the snackbar's, a toast's): while `open`, `onTimeout` runs once
 *  `duration` ms pass, unless the pointer hovers it or a press holds it, which starts the time
 *  over. An infinite or `null` duration never runs out. Spread `holdProps` on a `Pressable` around
 *  the notification. */
export function useHeldTimeout(
    open: boolean,
    duration: number | null,
    onTimeout: () => void,
    alsoHeld = false,
) {
    const [hovered, setHovered] = useState(false);
    const [pressed, setPressed] = useState(false);
    const held = hovered || pressed || alsoHeld;
    const timeout = useStableCallback(onTimeout);
    useEffect(() => {
        if (!open || held || duration === null || !Number.isFinite(duration)) {
            return undefined;
        }
        const timer = setTimeout(timeout, duration);
        return () => clearTimeout(timer);
    }, [open, held, duration, timeout]);
    return {
        holdProps: {
            accessible: false,
            focusable: false,
            onHoverIn: () => setHovered(true),
            onHoverOut: () => setHovered(false),
            onPressIn: () => setPressed(true),
            onPressOut: () => setPressed(false),
        },
    } as const;
}
