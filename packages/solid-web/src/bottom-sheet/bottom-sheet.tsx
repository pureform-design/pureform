// The bottom sheet: Root on Zag's dialog machine, an unstyled element around the trigger and the
// sheet; the trigger, a `<button>` or any component (`as={Button}`); a modal sheet's backdrop,
// drawn by the scrim; Zag's positioner, fixed to the bottom of the viewport; the sheet's surface
// (`Content`) with its drag handle and body; and the ready-made BottomSheet over them. Everything
// renders in place, inside Root: while a modal sheet is open, Zag keeps focus inside it, hides the
// rest of the page from assistive technology, and stops the page scrolling. A standard sheet
// (`modal={false}`) leaves the page usable. Touch vertical drags anywhere on the surface
// (or any primary pointer on the drag handle) move the sheet, and a press on the drag handle
// closes it; a sheet taller than half the screen rests partly open (unless
// `partiallyExpandable={false}`) and moves between partly and fully open instead. The body is
// in the tab order only while it overflows.

import {
    bottomSheetBackdropAnatomy,
    bottomSheetOverlayAnatomy,
} from "@pureform/anatomy";
import type { TestIdOverride } from "@pureform/anatomy";
import {
    BOTTOM_SHEET_CONTENT_PROPS,
    BOTTOM_SHEET_ROOT_PROPS,
    bottomSheetSelection,
    sheetContentDraggable,
    sheetDragHandleLabel,
    sheetModal,
    sheetOpeningRest,
    sheetPartiallyExpandable,
} from "@pureform/binding-core";
import type {
    BottomSheetContentProps,
    BottomSheetPart,
    BottomSheetRootOwnProps,
    SheetRest,
    Unstyled,
} from "@pureform/binding-core";
import {
    bottomSheetBodyLayout,
    bottomSheetPositionerLayout,
    closeTriggerProps,
    sheetContentLayout,
    sheetDragHandleLayout,
    sheetMachineProps,
    WEB_PORTAL_PROPS,
} from "@pureform/binding-web";
import type { DialogFocusProps, WebPortalProps } from "@pureform/binding-web";
import {
    dragToDismiss,
    springRoleVar,
    focusableWhileOverflowing,
} from "@pureform/binding-web";
import type { SheetDrag } from "@pureform/binding-web";
import { normalizeSolidProps } from "@pureform/fsm-solid-web";
import { mergeWebProps } from "@pureform/fsm-web";
import type { JSX, ValidComponent } from "@solidjs/web";
import {
    createContext,
    createEffect,
    createSignal,
    merge,
    omit,
    onCleanup,
    onSettled,
    Show,
    untrack,
    useContext,
} from "solid-js";

import { dialogParts } from "../dialog-parts";
import { DragHandle as DragHandleComponent } from "../drag-handle";
import { createSlotProps, Present } from "../parts";
import type { SlotKeyedProps } from "../parts";
import { Portal } from "../portal";
import type { PartProps } from "../props";
import { usePureform } from "../provider";
import { ReadyMadeTrigger } from "../trigger";

type Anatomy = typeof bottomSheetOverlayAnatomy;

/** Root's props: `modal` and the tokens, the machine's props (`open`, `closeOnEscape`, …),
 *  `testId` and `unstyled` for every part, `as`, and the element's own props. */
export interface BottomSheetRootProps
    extends
        Omit<PartProps, keyof BottomSheetRootOwnProps>,
        BottomSheetRootOwnProps,
        DialogFocusProps {
    /** Another element or component to render instead of `<div>`. */
    readonly as?: ValidComponent | undefined;
}

/** A part's props: the element's own, and the part's `unstyled`. */
export interface BottomSheetPartProps extends PartProps {
    readonly unstyled?: boolean | undefined;
}

/** A trigger's props: a part's, and `as` to render a component instead of `<button>` (`as={
 *  Button}`), which takes the rest of the props. */
export interface BottomSheetTriggerProps extends BottomSheetPartProps {
    readonly as?: ValidComponent | undefined;
    readonly [prop: string]: unknown;
}

const chrome = dialogParts({
    name: "BottomSheet",
    anatomy: bottomSheetOverlayAnatomy,
    backdropAnatomy: bottomSheetBackdropAnatomy,
    rootProps: BOTTOM_SHEET_ROOT_PROPS,
    selection: (props: BottomSheetRootProps) => bottomSheetSelection(props),
    machineProps: sheetMachineProps,
    modal: sheetModal,
    positionerLayout: (present, props) =>
        bottomSheetPositionerLayout(present, sheetModal(props)),
    contentLayout: sheetContentLayout,
    // oxlint-disable-next-line solid/reactivity -- a callback the shared part calls where it tracks, not a component
    onClose: (props) => props.onClose,
});

const { context } = chrome;

/** The sheet's root, a `<div>` around the trigger and the sheet. The registry doesn't style
 *  it. */
const Root: (props: BottomSheetRootProps) => JSX.Element = chrome.Root;

/** The button that opens the sheet. */
const Trigger: (props: BottomSheetTriggerProps) => JSX.Element = chrome.Trigger;

/** Dims the page behind a modal sheet, drawn by the scrim; hidden once it's closed and its exit
 *  animation is over. A standard sheet's stays hidden. */
const Backdrop: (props: BottomSheetPartProps) => JSX.Element = chrome.Backdrop;

/** Holds the sheet at the bottom of the viewport, stacked at its surface's layer; hidden once
 *  it's closed and its exit animation is over. The registry doesn't style it. */
const Positioner: (props: BottomSheetPartProps) => JSX.Element =
    chrome.Positioner;

const Surface: (props: BottomSheetPartProps) => JSX.Element = chrome.Content;

interface SheetDragContextValue {
    readonly rest: () => {
        readonly rest: SheetRest;
        readonly movable: boolean;
    };
    readonly setHandle: (element: HTMLElement | undefined) => void;
    readonly toggle: () => boolean;
}

const SheetDragContext = createContext<SheetDragContextValue>({
    rest: () => ({ rest: "expanded", movable: false }),
    setHandle: () => {},
    toggle: () => false,
});

/** The sheet's surface. It stays while its exit animation runs. Touch vertical drags
 *  anywhere on the surface (and any primary pointer on the drag handle) move the sheet, and it
 *  settles back, moves between partly and fully open, or closes once let go (asking `onClose`
 *  first), as Compose's bottom sheet. */
function Content(props: BottomSheetPartProps): JSX.Element {
    const {
        surface,
        api,
        asker,
        onClose,
        props: root,
    } = context.use("Content");
    // Where it rests, and whether it can move between partly and fully open.
    const [rest, setRest] = createSignal<{
        readonly rest: SheetRest;
        readonly movable: boolean;
    }>({ rest: "expanded", movable: false });
    let lastRest: SheetRest = "expanded";
    let stop: SheetDrag | undefined;
    let handleEl: HTMLElement | undefined;
    const state = usePureform();
    // A controlled `expanded`: the sheet rests where it says (it moves when the prop changes,
    // and goes back when a drag's change wasn't taken).
    createEffect(
        () => [root.expanded, rest().rest] as const,
        ([expanded]) => {
            if (expanded === undefined) return;
            lastRest = expanded ? "expanded" : "partial";
            stop?.rest(lastRest);
        },
    );
    onSettled(() => {
        const element = surface();
        if (!element) return;
        stop = dragToDismiss(
            element,
            () => element,
            (kept) => {
                api().setOpen(false);
                // Solid has rendered the close by now; a sheet still open was kept.
                queueMicrotask(() => {
                    if (api().open) kept();
                });
            },
            () => onClose()?.() ?? true,
            asker,
            {
                handle: () => handleEl,
                surface: () => sheetContentDraggable(root),
                partial: () => sheetPartiallyExpandable(root),
                opening: () => sheetOpeningRest(root),
                spring: untrack(() =>
                    springRoleVar(state().registry, "spatialDefault"),
                ),
                onRest: (next, movable, byUser) => {
                    // Only the user's drag or press reports, not an opening at another
                    // rest (an uncontrolled sheet reopening partly open).
                    if (byUser && next !== lastRest)
                        root.onExpandedChange?.({
                            expanded: next === "expanded",
                        });
                    lastRest = next;
                    setRest({ rest: next, movable });
                },
            },
        );
        return () => {
            stop?.();
            stop = undefined;
        };
    });
    const dragContext: SheetDragContextValue = {
        rest,
        setHandle: (element) => {
            handleEl = element;
        },
        toggle: () => stop?.toggle() ?? false,
    };
    return (
        <SheetDragContext value={dragContext}>
            <Surface {...props} />
        </SheetDragContext>
    );
}

/** The drag handle at the top edge: a press closes the sheet, and so does a drag down (as
 *  Compose's: 56px past where it rested, or a flick). On a sheet that rests partly open (taller
 *  than half the screen, unless `partiallyExpandable={false}`), a drag or a press moves it
 *  between partly and fully open (`expanded`, `onExpandedChange`), and a drag down from partly
 *  open closes it. Without `aria-label`, it's named for what a press does. It renders the drag handle
 *  component; give `as` to render another. */
function DragHandle(props: BottomSheetTriggerProps): JSX.Element {
    const { scope, api, requestClose, onClose } = context.use("DragHandle");
    const drag = useContext(SheetDragContext);
    onCleanup(() => drag.setHandle(undefined));
    const merged = merge(
        {
            get "aria-label"() {
                const current = drag.rest();
                return sheetDragHandleLabel(current.rest, current.movable);
            },
        },
        omit(props, "unstyled", "as"),
    );
    return scope.render("dragHandle", {
        element: "button",
        as: () => props.as ?? DragHandleComponent,
        ref: (element: HTMLElement) => {
            drag.setHandle(element);
        },
        machine: () => {
            const close = closeTriggerProps(
                api().getCloseTriggerProps(),
                onClose(),
                requestClose,
            );
            const closeClick = (
                close as {
                    readonly onClick?: ((event: unknown) => void) | undefined;
                }
            ).onClick;
            return mergeWebProps(
                // A press toggles partly/fully open when movable, else asks `onClose` before closing.
                {
                    ...close,
                    onClick: (event: unknown) => {
                        if (drag.toggle()) return;
                        closeClick?.(event);
                    },
                },
                normalizeSolidProps(sheetDragHandleLayout),
            );
        },
        unstyled: () => props.unstyled,
        props: merged,
    });
}

/** The content, which describes the sheet. It scrolls natively when it's taller than the
 *  sheet, and is in the tab order only then, so a keyboard can scroll it. */
function Body(props: BottomSheetPartProps): JSX.Element {
    const { scope, api } = context.use("Body");
    let stop: (() => void) | undefined;
    let gone = false;
    onCleanup(() => {
        gone = true;
        stop?.();
    });
    const rest = omit(props, "unstyled");
    return scope.render("body", {
        element: "div",
        ref: (element: HTMLElement) => {
            stop?.();
            // Once the app's props are on it, so a `tabindex` it gave stays.
            queueMicrotask(() => {
                if (!gone) stop = focusableWhileOverflowing(element);
            });
        },
        machine: () =>
            mergeWebProps(
                api().getDescriptionProps(),
                normalizeSolidProps(bottomSheetBodyLayout),
            ),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The ready-made sheet's props: Root's, with `class`, `style`, and `slotProps` keyed by part,
 *  the trigger's label, the drag handle and its name, and the body as content. */
export interface BottomSheetProps
    extends
        Omit<
            BottomSheetRootProps,
            keyof SlotKeyedProps<Anatomy, "backdrop"> | "children"
        >,
        SlotKeyedProps<Anatomy, "backdrop">,
        BottomSheetContentProps<JSX.Element>,
        WebPortalProps {
    readonly testId?: TestIdOverride<BottomSheetPart>;
    readonly unstyled?: Unstyled<BottomSheetPart>;
}

const READY_MADE_PROPS = [
    "class",
    "style",
    "slotProps",
    ...BOTTOM_SHEET_CONTENT_PROPS,
    ...WEB_PORTAL_PROPS,
] as const;

/** The ready-made sheet: the trigger, drawn as a button, when given a label, a modal sheet's
 *  backdrop, and the sheet with its drag handle (unless `dragHandle={false}`) and body. */
function ReadyMade(props: BottomSheetProps): JSX.Element {
    const slots = createSlotProps(props);
    const backdrop = slots("backdrop");
    const own = omit(props, ...READY_MADE_PROPS) as BottomSheetRootProps;
    const root = slots("root") as object;
    const trigger = slots("trigger");
    const positioner = slots("positioner");
    const content = slots("content");
    const dragHandle = slots("dragHandle") as object;
    const body = slots("body");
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
                <Backdrop {...backdrop} />
                <Positioner {...positioner}>
                    <Content {...content}>
                        <Show when={props.dragHandle !== false}>
                            <DragHandle
                                {...(props.dragHandleLabel === undefined
                                    ? {}
                                    : { "aria-label": props.dragHandleLabel })}
                                {...dragHandle}
                            />
                        </Show>
                        <Present value={props.body}>
                            {(content) => <Body {...body}>{content()}</Body>}
                        </Present>
                    </Content>
                </Positioner>
            </Portal>
        </Root>
    );
}

/** Material's bottom sheet. Use it ready-made, `<BottomSheet trigger="Share" body={…} />` (a
 *  standard sheet with `modal={false}`), or compose its parts under `BottomSheet.Root`:
 *  `Trigger` (`as={Button}` draws it as a button), `Backdrop`, then `Positioner` holding
 *  `Content`, which holds `DragHandle` and `Body`. */
export const BottomSheet = Object.assign(ReadyMade, {
    Root,
    Trigger,
    Backdrop,
    Positioner,
    Content,
    DragHandle,
    Body,
});
