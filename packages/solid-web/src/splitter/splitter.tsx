// The splitter: Root on Zag's splitter machine, its `Panel`s and a `ResizeTrigger` (Material's
// vertical drag handle) between each pair, and the ready-made Splitter over them. A drag or the
// arrow keys resize the panes; when a drag lets go, the divider snaps to the nearest anchor (or
// the next one the way it was flung), as Compose's pane expansion does, settling
// there on its spring from the drag's speed.

import { splitterAnatomy } from "@pureform/anatomy";
import {
    createDragVelocity,
    SPLITTER_ROOT_PROPS,
    splitterOrientation,
    splitterSelection,
    splitterTriggerId,
} from "@pureform/binding-core";
import type {
    SplitterContentProps,
    SplitterPane,
    SplitterRootOwnProps,
    SplitterSize,
    SplitterSizeDetails,
} from "@pureform/binding-core";
import {
    connectSplitterWeb,
    endSplitterInteractions,
    splitterMachineProps,
    splitterRelease,
    splitterRoom,
    splitterSizeProps,
    splitterTriggerProps,
} from "@pureform/binding-web";
import type { SplitterWebApi } from "@pureform/binding-web";
import { normalizeSolidProps, useMachine } from "@pureform/fsm-solid-web";
import * as splitter from "@pureform/machines/splitter";
import type { JSX, ValidComponent } from "@solidjs/web";
import {
    type Accessor,
    createEffect,
    createMemo,
    createSignal,
    createUniqueId,
    For,
    merge,
    omit,
    onCleanup,
    Show,
} from "solid-js";

import { useControllable } from "../controllable";
import { createPartContext } from "../part-context";
import { createSlotProps, useComponent } from "../parts";
import type { ComponentScope, SlotKeyedProps } from "../parts";
import { combinePartProps } from "../props";
import type { PartProps } from "../props";
import { useDirection } from "../provider";

type Anatomy = typeof splitterAnatomy;

/** A drag under way: its divider and its speed. */
interface Drag {
    trigger: string | null;
    readonly velocity: ReturnType<typeof createDragVelocity>;
    stopSettle: () => void;
}

/** What Root shares with its parts. */
interface SplitterContextValue {
    readonly scope: ComponentScope<Anatomy>;
    readonly api: Accessor<SplitterWebApi>;
    readonly drag: Drag;
    readonly along: (event: { clientX: number; clientY: number }) => number;
}

const context = createPartContext<SplitterContextValue>("Splitter");

/** Root's props: the panes, their sizes and anchors, the variants and tokens, `testId` and
 *  `unstyled` for every part, `as`, and the element's own props. */
export interface SplitterRootProps
    extends Omit<PartProps, keyof SplitterRootOwnProps>, SplitterRootOwnProps {
    /** Another element or component to render instead of `<div>`. */
    readonly as?: ValidComponent | undefined;
}

/** A pane's props: its `id` (one of Root's `panels`), the element's own, and `unstyled`. */
export interface SplitterPanelProps extends Omit<PartProps, "id"> {
    readonly id: string;
    readonly unstyled?: boolean | undefined;
}

/** A divider's props: the panes it sits between (`"list:detail"`), its name, and `unstyled`. */
export interface SplitterResizeTriggerProps extends Omit<PartProps, "id"> {
    readonly id: `${string}:${string}`;
    /** Its name, for assistive technology. @default "Resize panes" */
    readonly label?: string | undefined;
    readonly disabled?: boolean | undefined;
    readonly unstyled?: boolean | undefined;
    /** The props of the handle's pill, the element the trigger draws inside it. */
    readonly indicatorProps?:
        | (PartProps & { readonly unstyled?: boolean | undefined })
        | undefined;
}

/** The splitter's root: it runs the machine that sizes the panes. */
function Root(props: SplitterRootProps): JSX.Element {
    const generated = createUniqueId();
    const dir = useDirection();
    const [root, setRoot] = createSignal<HTMLElement | undefined>(undefined);
    const drag: Drag = {
        trigger: null,
        velocity: createDragVelocity(),
        stopSettle: () => {},
    };
    const horizontal = () => splitterOrientation(props) === "horizontal";
    const size = useControllable<
        "size",
        readonly SplitterSize[],
        SplitterSizeDetails
    >("Splitter", "size", props);
    const service = useMachine(splitter.machine, () => ({
        dir: dir(),
        ...splitterMachineProps({
            id: props.id ?? generated,
            orientation: props.orientation,
            panels: props.panels,
            keyboardResizeBy: props.keyboardResizeBy,
        }),
        ...splitterSizeProps(size.machineProps(), props.panels),
        onResizeEnd: (details: { size: number[] }) => {
            const trigger = drag.trigger;
            drag.trigger = null;
            if (trigger === null) return;
            const released = splitterRelease({
                root: root(),
                horizontal: horizontal(),
                trigger,
                sizes: details.size,
                panels: service.computed("orderedPanels"),
                anchors: props.anchors,
                velocity: drag.velocity.velocity(),
            });
            if (released) {
                drag.stopSettle = released.stopSettle;
                service.send({ type: "SIZE.SET", size: released.sizes });
            }
        },
    }));
    onCleanup(() => endSplitterInteractions(service));
    createEffect(
        () => [root(), horizontal()] as const,
        ([el, isHorizontal]) => {
            if (!el) return;
            const measure = () => {
                const room = splitterRoom(el, isHorizontal);
                if (room > 0) service.send({ type: "ROOM.SET", room });
            };
            measure();
            if (typeof ResizeObserver === "undefined") return;
            const observer = new ResizeObserver(measure);
            observer.observe(el);
            return () => observer.disconnect();
        },
    );
    const api = createMemo(() =>
        connectSplitterWeb(service, normalizeSolidProps),
    );
    const scope = useComponent(splitterAnatomy, {
        selection: () => splitterSelection(props),
        testId: () => props.testId,
        unstyled: () => props.unstyled,
    });
    const along = (event: { clientX: number; clientY: number }) =>
        horizontal()
            ? dir() === "rtl"
                ? -event.clientX
                : event.clientX
            : event.clientY;
    const rest = omit(props, "as", ...SPLITTER_ROOT_PROPS);
    return (
        <context.Provider value={{ scope, api, drag, along }}>
            {scope.render("root", {
                element: "div",
                as: () => props.as,
                ref: (element) => {
                    setRoot(element);
                },
                machine: () => api().getRootProps(),
                props: rest,
            })}
        </context.Provider>
    );
}

/** A pane. Its content scrolls natively when it overflows. */
function Panel(props: SplitterPanelProps): JSX.Element {
    const { scope, api } = context.use("Panel");
    const rest = omit(props, "id", "unstyled");
    return scope.render("panel", {
        element: "div",
        machine: () => api().getPanelProps({ id: props.id }),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The divider between two panes, holding Material's drag handle pill. */
function ResizeTrigger(props: SplitterResizeTriggerProps): JSX.Element {
    const { scope, api, drag, along } = context.use("ResizeTrigger");
    const trigger = () => ({ id: props.id, disabled: props.disabled });
    const merged = merge(
        omit(props, "id", "label", "disabled", "unstyled", "indicatorProps"),
        {
            get children() {
                const indicator = omit(props.indicatorProps ?? {}, "unstyled");
                return scope.render("resizeTriggerIndicator", {
                    element: "div",
                    machine: () => ({
                        ...api().getResizeTriggerIndicator(trigger()),
                        "aria-hidden": "true",
                    }),
                    unstyled: () => props.indicatorProps?.unstyled,
                    props: indicator,
                });
            },
        },
    );
    return scope.render("resizeTrigger", {
        element: "div",
        machine: () =>
            combinePartProps([
                api().getResizeTriggerProps(trigger()),
                splitterTriggerProps({
                    label: props.label,
                    dragging: api().getResizeTriggerState(trigger()).dragging,
                }),
                {
                    onPointerDown: (event: PointerEvent) => {
                        if (event.button !== 0 || props.disabled) return;
                        drag.stopSettle();
                        drag.trigger = props.id;
                        drag.velocity.reset();
                        drag.velocity.add(along(event), event.timeStamp);
                    },
                    onPointerMove: (event: PointerEvent) => {
                        if (drag.trigger === props.id)
                            drag.velocity.add(along(event), event.timeStamp);
                    },
                },
            ]),
        unstyled: () => props.unstyled,
        props: merged,
    });
}

/** The ready-made splitter's props: Root's (less `panels`, which `panes` gives), with `class`,
 *  `style`, and `slotProps` keyed by part, and its panes. */
export interface SplitterProps
    extends
        Omit<
            SplitterRootProps,
            keyof SlotKeyedProps<Anatomy> | "children" | "panels"
        >,
        SlotKeyedProps<Anatomy>,
        SplitterContentProps<JSX.Element> {}

const READY_MADE_PROPS = [
    "class",
    "style",
    "slotProps",
    "panes",
    "resizeLabel",
] as const;

/** The ready-made splitter: each pane, with a divider between each pair. */
function ReadyMade(props: SplitterProps): JSX.Element {
    const slots = createSlotProps(props);
    const own = omit(props, ...READY_MADE_PROPS) as Omit<
        SplitterRootProps,
        "panels"
    >;
    const panes = createMemo(() => props.panes);
    const panels = createMemo(() =>
        panes().map((pane) => ({
            id: pane.id,
            minSize: pane.minSize,
            maxSize: pane.maxSize,
            collapsible: pane.collapsible,
            collapsedSize: pane.collapsedSize,
            order: pane.order,
        })),
    );
    const orderedPanes = createMemo(() =>
        panes()
            .map((pane, idx) => ({ pane, idx }))
            .sort((a, b) => (a.pane.order ?? a.idx) - (b.pane.order ?? b.idx))
            .map((entry) => entry.pane),
    );
    return (
        <Root {...own} {...(slots("root") as object)} panels={panels()}>
            <For each={orderedPanes()} keyed={false}>
                {(pane: Accessor<SplitterPane<JSX.Element>>, index) => (
                    <>
                        <Panel {...(slots("panel") as object)} id={pane().id}>
                            {pane().content}
                        </Panel>
                        <Show when={orderedPanes()[index + 1]}>
                            {(next: Accessor<SplitterPane<JSX.Element>>) => (
                                <ResizeTrigger
                                    {...(slots("resizeTrigger") as object)}
                                    indicatorProps={slots(
                                        "resizeTriggerIndicator",
                                    )}
                                    id={splitterTriggerId(pane().id, next().id)}
                                    label={props.resizeLabel}
                                />
                            )}
                        </Show>
                    </>
                )}
            </For>
        </Root>
    );
}

/** Material's resizable panes: `<Splitter panes={[{ id: "list", content: list, minSize:
 *  "240px" }, { id: "detail", content: detail }]} />`, or compose its parts under
 *  `Splitter.Root`: `Panel` and `ResizeTrigger`. */
export const Splitter = Object.assign(ReadyMade, {
    Root,
    Panel,
    ResizeTrigger,
});
