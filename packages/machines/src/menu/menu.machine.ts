// Pure, platform-agnostic menu state machine on @pureform/fsm-core.
// Supports controlled/uncontrolled open & highlight, toggleable items, context menus,
// parent/child submenu trees, and per-item hover interaction sources.

import { createMachine } from "@pureform/fsm-core";
import type { Params } from "@pureform/fsm-core";
import type { Placement } from "@pureform/fsm-host";

import type {
    MenuMachine,
    MenuPoint,
    MenuSchema,
    MenuService,
} from "./menu.types";

function syncHover(
    nextValue: string | null,
    params: Pick<Params<MenuSchema>, "prop" | "refs">,
): void {
    const prevValue = params.refs.get("hoveredItemValue");
    if (prevValue === nextValue) return;
    const getSource = params.prop("itemInteractionSource");
    if (prevValue !== null) {
        getSource?.(prevValue)?.emit({ type: "hoverExit" });
    }
    params.refs.set("hoveredItemValue", nextValue);
    if (nextValue !== null) {
        getSource?.(nextValue)?.emit({ type: "hoverEnter" });
    }
}

function closeMenuTree(service: MenuService): void {
    let root: MenuService = service;
    let parent = root.refs.get("parent");
    while (parent) {
        root = parent;
        parent = root.refs.get("parent");
    }
    root.send({ type: "CLOSE" });
}

export const machine: MenuMachine = createMachine<MenuSchema>({
    id: "menu",

    props({ props }) {
        return {
            ...props,
            id: props.id ?? "menu",
            dir: props.dir ?? "ltr",
            defaultOpen: props.defaultOpen ?? false,
            closeOnSelect: props.closeOnSelect ?? true,
            loopFocus: props.loopFocus ?? false,
            typeahead: props.typeahead ?? true,
            composite: props.composite ?? true,
            positioning: {
                placement: "bottom-start",
                ...props.positioning,
            },
        };
    },

    initialState({ prop }) {
        return (prop("open") ?? prop("defaultOpen")) ? "open" : "closed";
    },

    context({ bindable, prop }) {
        return {
            highlightedValue: bindable<string | null>(() => ({
                defaultValue: prop("defaultHighlightedValue") ?? null,
                value: prop("highlightedValue"),
                onChange(value) {
                    prop("onHighlightChange")?.({ highlightedValue: value });
                },
            })),
            anchorPoint: bindable<MenuPoint | null>(() => ({
                defaultValue: null,
                value: prop("anchorPoint"),
                onChange(point) {
                    prop("onAnchorPointChange")?.({ point });
                },
            })),
            triggerValue: bindable<string | null>(() => ({
                defaultValue: prop("defaultTriggerValue") ?? null,
                value: prop("triggerValue"),
                onChange(value) {
                    prop("onTriggerValueChange")?.({ value });
                },
            })),
            currentPlacement: bindable<Placement>(() => ({
                defaultValue: prop("positioning").placement ?? "bottom-start",
            })),
            skipRestoreFocus: bindable<boolean>(() => ({
                defaultValue: false,
            })),
            openHighlight: bindable<"first" | "last" | null>(() => ({
                defaultValue: null,
            })),
            isSubmenu: bindable<boolean>(() => ({
                defaultValue: false,
            })),
            hasChildren: bindable<boolean>(() => ({
                defaultValue: false,
            })),
        };
    },

    refs() {
        return {
            parent: null,
            children: new Set<MenuService>(),
            hoveredItemValue: null,
            itemListeners: new Map<string, Set<() => void>>(),
        };
    },

    watch({ track, action, prop, context, state, refs }) {
        track(
            () => [prop("open")],
            () => {
                action(["toggleVisibility"]);
            },
        );
        track(
            () => [state.hasTag("open"), context.get("highlightedValue")],
            () => {
                const isOpen = state.hasTag("open");
                const next = isOpen ? context.get("highlightedValue") : null;
                syncHover(next, { prop, refs });
            },
        );
    },

    exit: ["clearHighlight"],

    on: {
        "TRIGGER_VALUE.SET": { actions: ["setTriggerValue"] },
        "POSITIONING.SET": { actions: ["setCurrentPlacement"] },
    },

    states: {
        closed: {
            on: {
                OPEN: [
                    {
                        guard: "isOpenControlled",
                        actions: [
                            "setTriggerValue",
                            "clearSkipRestoreFocus",
                            "clearAnchorPoint",
                            "setOpenHighlight",
                            "invokeOnOpen",
                        ],
                    },
                    {
                        target: "open",
                        actions: [
                            "setTriggerValue",
                            "clearSkipRestoreFocus",
                            "clearAnchorPoint",
                            "setOpenHighlight",
                            "invokeOnOpen",
                        ],
                    },
                ],
                TOGGLE: [
                    {
                        guard: "isOpenControlled",
                        actions: [
                            "setTriggerValue",
                            "clearSkipRestoreFocus",
                            "clearAnchorPoint",
                            "invokeOnOpen",
                        ],
                    },
                    {
                        target: "open",
                        actions: [
                            "setTriggerValue",
                            "clearSkipRestoreFocus",
                            "clearAnchorPoint",
                            "invokeOnOpen",
                        ],
                    },
                ],
                CONTEXT_MENU: [
                    {
                        guard: "isOpenControlled",
                        actions: [
                            "setTriggerValue",
                            "clearSkipRestoreFocus",
                            "setAnchorPoint",
                            "invokeOnOpen",
                        ],
                    },
                    {
                        target: "open",
                        actions: [
                            "setTriggerValue",
                            "clearSkipRestoreFocus",
                            "setAnchorPoint",
                            "invokeOnOpen",
                        ],
                    },
                ],
                "CONTROLLED.OPEN": {
                    target: "open",
                    actions: ["clearSkipRestoreFocus"],
                },
                "HIGHLIGHTED_VALUE.SET": { actions: ["setHighlightedValue"] },
                "PARENT.SET": { actions: ["setParent"] },
                "CHILD.ADD": { actions: ["addChild"] },
                "CHILD.REMOVE": { actions: ["removeChild"] },
            },
        },
        open: {
            tags: ["open"],
            exit: ["clearHighlight", "closeChildren"],
            on: {
                OPEN: {
                    guard: "isDifferentTriggerValue",
                    actions: [
                        "setTriggerValue",
                        "clearAnchorPoint",
                        "setOpenHighlight",
                    ],
                },
                CLOSE: [
                    {
                        guard: "isOpenControlled",
                        actions: ["setSkipRestoreFocus", "invokeOnClose"],
                    },
                    {
                        target: "closed",
                        actions: ["setSkipRestoreFocus", "invokeOnClose"],
                    },
                ],
                TOGGLE: [
                    {
                        guard: "isDifferentTriggerValue",
                        actions: ["setTriggerValue", "clearAnchorPoint"],
                    },
                    {
                        guard: "isOpenControlled",
                        actions: ["clearSkipRestoreFocus", "invokeOnClose"],
                    },
                    {
                        target: "closed",
                        actions: ["clearSkipRestoreFocus", "invokeOnClose"],
                    },
                ],
                CONTEXT_MENU: {
                    actions: ["setTriggerValue", "setAnchorPoint"],
                },
                "CONTROLLED.CLOSE": {
                    target: "closed",
                    actions: ["setSkipRestoreFocus"],
                },
                "HIGHLIGHTED_VALUE.SET": { actions: ["setHighlightedValue"] },
                "ITEM.SELECT": { actions: ["selectItem"] },
                "POSITIONING.SET": { actions: ["setCurrentPlacement"] },
                "PARENT.SET": { actions: ["setParent"] },
                "CHILD.ADD": { actions: ["addChild"] },
                "CHILD.REMOVE": { actions: ["removeChild"] },
            },
        },
    },

    implementations: {
        guards: {
            isOpenControlled({ prop }) {
                return prop("open") !== undefined;
            },
            isDifferentTriggerValue({ context, event }) {
                if (
                    (event.type !== "TOGGLE" && event.type !== "OPEN") ||
                    event.value === undefined
                ) {
                    return false;
                }
                return context.get("triggerValue") !== event.value;
            },
        },
        actions: {
            invokeOnOpen({ prop }) {
                prop("onOpenChange")?.({ open: true });
            },
            invokeOnClose({ prop }) {
                prop("onOpenChange")?.({ open: false });
            },
            clearSkipRestoreFocus({ context }) {
                context.set("skipRestoreFocus", false);
            },
            setSkipRestoreFocus({ context, event }) {
                if (
                    event.type === "CONTROLLED.CLOSE" &&
                    event.restoreFocus === undefined
                ) {
                    return;
                }
                const restoreFocus =
                    event.type === "CLOSE" || event.type === "CONTROLLED.CLOSE"
                        ? event.restoreFocus
                        : undefined;
                context.set("skipRestoreFocus", restoreFocus === false);
            },
            setOpenHighlight({ context, event }) {
                if (event.type === "OPEN") {
                    context.set("openHighlight", event.highlight ?? null);
                }
            },
            clearHighlight({ context, prop, refs }) {
                context.set("highlightedValue", null);
                context.set("openHighlight", null);
                syncHover(null, { prop, refs });
            },
            setHighlightedValue({ context, event }) {
                if (event.type === "HIGHLIGHTED_VALUE.SET") {
                    context.set("highlightedValue", event.value);
                }
            },
            setTriggerValue({ context, event }) {
                if (event.type === "TRIGGER_VALUE.SET") {
                    context.set("triggerValue", event.value);
                } else if (
                    (event.type === "OPEN" ||
                        event.type === "TOGGLE" ||
                        event.type === "CONTEXT_MENU") &&
                    event.value !== undefined
                ) {
                    context.set("triggerValue", event.value);
                }
            },
            setAnchorPoint({ context, event }) {
                if (event.type === "CONTEXT_MENU") {
                    context.set("anchorPoint", event.point);
                }
            },
            clearAnchorPoint({ context }) {
                context.set("anchorPoint", null);
            },
            setCurrentPlacement({ context, event }) {
                if (event.type === "POSITIONING.SET") {
                    context.set("currentPlacement", event.placement);
                }
            },
            selectItem({ prop, refs, send, event }) {
                if (event.type !== "ITEM.SELECT") return;
                if (event.optionType === "checkbox") {
                    event.onCheckedChange?.(!event.checked);
                } else if (event.optionType === "radio") {
                    event.onCheckedChange?.(true);
                }
                const id = prop("id");
                const ids = prop("ids");
                const resolvedItemId =
                    ids?.item?.(event.value) ?? `menu:${id}:${event.value}`;
                const listenersMap = refs.get("itemListeners");
                const byResolvedId = listenersMap.get(resolvedItemId);
                if (byResolvedId) {
                    for (const fn of [...byResolvedId]) fn();
                }
                if (event.value !== resolvedItemId) {
                    const byValue = listenersMap.get(event.value);
                    if (byValue) {
                        for (const fn of [...byValue]) fn();
                    }
                }
                prop("onSelect")?.(
                    event.modifiers !== undefined
                        ? { value: event.value, modifiers: event.modifiers }
                        : { value: event.value },
                );
                const shouldClose =
                    event.closeOnSelect ?? prop("closeOnSelect");
                if (shouldClose) {
                    const parent = refs.get("parent");
                    if (parent) {
                        closeMenuTree(parent);
                    } else {
                        send({ type: "CLOSE" });
                    }
                }
            },
            closeChildren({ refs }) {
                for (const child of refs.get("children")) {
                    if (child.state.hasTag("open")) {
                        child.send({ type: "CLOSE", restoreFocus: false });
                    }
                }
            },
            setParent({ refs, context, event }) {
                if (event.type === "PARENT.SET") {
                    refs.set("parent", event.parent);
                    const next = event.parent !== null;
                    if (context.get("isSubmenu") !== next) {
                        context.set("isSubmenu", next);
                    }
                }
            },
            addChild({ refs, context, event }) {
                if (event.type === "CHILD.ADD") {
                    const children = refs.get("children");
                    children.add(event.child);
                    const next = children.size > 0;
                    if (context.get("hasChildren") !== next) {
                        context.set("hasChildren", next);
                    }
                }
            },
            removeChild({ refs, context, event }) {
                if (event.type === "CHILD.REMOVE") {
                    const children = refs.get("children");
                    children.delete(event.child);
                    const next = children.size > 0;
                    if (context.get("hasChildren") !== next) {
                        context.set("hasChildren", next);
                    }
                }
            },
            toggleVisibility({ prop, state, send }) {
                const open = prop("open");
                if (open === undefined) return;
                const isOpen = state.hasTag("open");
                if (open && !isOpen) {
                    send({ type: "CONTROLLED.OPEN" });
                } else if (!open && isOpen) {
                    send({ type: "CONTROLLED.CLOSE" });
                }
            },
        },
    },
});
