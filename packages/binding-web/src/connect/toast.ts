// Web DOM connectors for the pure toast group and toast item machines.
// Zero Zag imports.

import { dataAttr } from "@pureform/fsm-web";
import { createToastApi, createToastGroupApi } from "@pureform/machines/toast";
import type {
    ToastGroupApi,
    ToastGroupService,
    ToastItemApi,
    ToastItemService,
    ToastPlacement,
} from "@pureform/machines/toast";

import type { WebNormalizeProps } from "./button";
import { registerDismissableBranch } from "./overlay-dom";

type Direction = "ltr" | "rtl";

export interface ToastGroupWebApi<T = unknown> extends ToastGroupApi<T> {
    getGroupProps(props?: {
        readonly label?: string | undefined;
    }): Record<string, unknown>;
}

export interface ToastWebApi<T = unknown> extends ToastItemApi<T> {
    getRootProps(): Record<string, unknown>;
    getGhostBeforeProps(): Record<string, unknown>;
    getGhostAfterProps(): Record<string, unknown>;
    getIconProps(): Record<string, unknown>;
    getTitleProps(): Record<string, unknown>;
    getDescriptionProps(): Record<string, unknown>;
    getActionTriggerProps(): Record<string, unknown>;
    getCloseTriggerProps(): Record<string, unknown>;
}

function groupPlacementStyle(
    placement: ToastPlacement,
    dir: Direction,
    offsets: {
        readonly left: string;
        readonly right: string;
        readonly top: string;
        readonly bottom: string;
    },
    gap: number,
): Record<string, string | number> {
    const isTop = placement.startsWith("top");
    const isStart = placement.endsWith("start");
    const isEnd = placement.endsWith("end");
    const isCenter = !isStart && !isEnd;

    const style: Record<string, string | number> = {
        position: "fixed",
        display: "flex",
        flexDirection: isTop ? "column" : "column-reverse",
        gap: `${gap}px`,
        pointerEvents: "none",
    };

    if (isTop) {
        style["top"] = offsets.top;
    } else {
        style["bottom"] = offsets.bottom;
    }

    if (isCenter) {
        style["left"] = "50%";
        style["transform"] = "translateX(-50%)";
        style["alignItems"] = "center";
    } else {
        const physicalLeft =
            (isStart && dir === "ltr") || (isEnd && dir === "rtl");
        if (physicalLeft) {
            style["left"] = offsets.left;
            style["alignItems"] = "flex-start";
        } else {
            style["right"] = offsets.right;
            style["alignItems"] = "flex-end";
        }
    }

    return style;
}

interface ToastGroupController<T = unknown> {
    service: ToastGroupService<T>;
    element: HTMLElement | null;
    lastFocusedEl: HTMLElement | null;
    cleanup: (() => void) | null;
    readonly groupRef: (el: HTMLElement | null) => void;
    moveFocusOnDismiss: () => void;
}

const groupControllers = new WeakMap<object, ToastGroupController<unknown>>();

function matchesHotkey(
    event: KeyboardEvent,
    hotkey: readonly string[],
): boolean {
    if (hotkey.length === 0) return false;
    return hotkey.every((key) => {
        if (key === "altKey") return event.altKey;
        if (key === "ctrlKey") return event.ctrlKey;
        if (key === "metaKey") return event.metaKey;
        if (key === "shiftKey") return event.shiftKey;
        return event.code === key || event.key === key;
    });
}

function getGroupController<T>(
    service: ToastGroupService<T>,
): ToastGroupController<unknown> {
    const key = (service as { readonly refs?: object }).refs ?? service;
    const existing = groupControllers.get(key);
    if (existing) {
        existing.service = service as ToastGroupService<unknown>;
        return existing;
    }

    const entry: ToastGroupController<unknown> = {
        service: service as ToastGroupService<unknown>,
        element: null,
        lastFocusedEl: null,
        cleanup: null,
        moveFocusOnDismiss() {
            const el = entry.element;
            if (!el) return;
            const doc = el.ownerDocument;
            if (doc.activeElement && el.contains(doc.activeElement)) {
                const remaining = entry.service
                    .prop("store")
                    .getVisibleToasts()
                    .filter((t) => !t.dismissing);
                if (
                    remaining.length === 0 &&
                    entry.lastFocusedEl?.isConnected
                ) {
                    entry.lastFocusedEl.focus();
                    entry.lastFocusedEl = null;
                }
            }
        },
        groupRef(el: HTMLElement | null) {
            if (entry.element === el) return;
            entry.cleanup?.();
            entry.cleanup = null;
            entry.element = el;
            if (!el) return;

            const doc = el.ownerDocument;
            const unregisterBranch = registerDismissableBranch(el);

            const onKeyDown = (event: KeyboardEvent) => {
                if (event.defaultPrevented) return;
                const hotkey = entry.service.prop("hotkey");
                if (!matchesHotkey(event, hotkey)) return;
                const hasVisibleToast = entry.service.context
                    .get("toasts")
                    .some((t) => !t.dismissing);
                if (!hasVisibleToast) return;
                event.preventDefault();
                if (
                    doc.activeElement instanceof HTMLElement &&
                    !el.contains(doc.activeElement)
                ) {
                    entry.lastFocusedEl = doc.activeElement;
                }
                el.focus();
            };

            const unsubscribeStore = entry.service
                .prop("store")
                .subscribe(() => {
                    entry.moveFocusOnDismiss();
                });

            doc.addEventListener("keydown", onKeyDown);
            entry.cleanup = () => {
                unregisterBranch();
                unsubscribeStore();
                doc.removeEventListener("keydown", onKeyDown);
            };
        },
    };

    groupControllers.set(key, entry);
    return entry;
}

export function connectToastGroupWeb<T = unknown>(
    service: ToastGroupService<T>,
    normalize: WebNormalizeProps = (props) => props,
): ToastGroupWebApi<T> {
    const api = createToastGroupApi(service);
    const groupCtrl = getGroupController(service);

    return {
        ...api,

        getGroupProps(props?: { readonly label?: string | undefined }) {
            const label = props?.label
                ? `Notifications ${props.label}`
                : "Notifications";
            return normalize({
                ref: groupCtrl.groupRef,
                id: `toast-group:${service.prop("id")}`,
                role: "region",
                tabIndex: -1,
                dir: api.dir,
                "aria-label": label,
                "aria-live": "polite",
                "data-scope": "toast",
                "data-part": "group",
                "data-placement": api.placement,
                style: groupPlacementStyle(
                    api.placement,
                    api.dir,
                    api.store.attrs.offsets,
                    api.store.attrs.gap,
                ),
                onPointerEnter() {
                    service.send({ type: "GROUP.POINTER_ENTER" });
                },
                onPointerLeave() {
                    service.send({ type: "GROUP.POINTER_LEAVE" });
                },
                onFocus() {
                    service.send({ type: "GROUP.FOCUS" });
                },
                onBlur(event: FocusEvent) {
                    const current = event.currentTarget as HTMLElement | null;
                    const related = event.relatedTarget as Node | null;
                    if (related && current?.contains(related)) return;
                    service.send({ type: "GROUP.BLUR" });
                },
                onKeyDown(event: KeyboardEvent) {
                    if (event.key === "Escape") {
                        const front = api.getToasts()[0];
                        if (front && front.closable) {
                            event.preventDefault();
                            service.send({ type: "DISMISS", id: front.id });
                            groupCtrl.moveFocusOnDismiss();
                        }
                    }
                },
            });
        },
    };
}

interface ToastHeightObserver {
    element: HTMLElement | null;
    observer: ResizeObserver | undefined;
    cancelMountReplay: (() => void) | undefined;
    setHeight: (height: number) => void;
    readonly rootRef: (el: HTMLElement | null) => void;
}

const observersByService = new WeakMap<object, ToastHeightObserver>();

function scheduleMountReplay(callback: () => void): () => void {
    if (typeof requestAnimationFrame === "function") {
        const id = requestAnimationFrame(callback);
        return () => cancelAnimationFrame(id);
    }
    const id = setTimeout(callback, 0);
    return () => clearTimeout(id);
}

function getObserver<T>(
    service: ToastItemService<T>,
    setHeight: (height: number) => void,
): ToastHeightObserver {
    const key = (service as { readonly refs?: object }).refs ?? service;
    let entry = observersByService.get(key);
    if (!entry) {
        const obs: ToastHeightObserver = {
            element: null,
            observer: undefined,
            cancelMountReplay: undefined,
            setHeight,
            rootRef(el: HTMLElement | null) {
                if (obs.element === el) return;
                obs.observer?.disconnect();
                obs.observer = undefined;
                obs.cancelMountReplay?.();
                obs.cancelMountReplay = undefined;
                obs.element = el;
                if (!el) return;

                service.send({ type: "MOUNT" });
                // React runs ref callbacks during commit, before useEffect starts the
                // service, so replay MOUNT on the next frame if it was dropped pre-start.
                if (!service.context.get("mounted")) {
                    obs.cancelMountReplay = scheduleMountReplay(() => {
                        obs.cancelMountReplay = undefined;
                        if (obs.element && !service.context.get("mounted")) {
                            service.send({ type: "MOUNT" });
                        }
                    });
                }
                const measure = () => {
                    const h = el.getBoundingClientRect().height;
                    if (h > 0) obs.setHeight(h);
                };
                measure();
                if (typeof ResizeObserver === "function") {
                    const ro = new ResizeObserver(measure);
                    ro.observe(el);
                    obs.observer = ro;
                }
            },
        };
        entry = obs;
        observersByService.set(key, entry);
    } else {
        entry.setHeight = setHeight;
    }
    return entry;
}

export function connectToastWeb<T = unknown>(
    service: ToastItemService<T>,
    normalize: WebNormalizeProps = (props) => props,
): ToastWebApi<T> {
    const api = createToastApi(service);
    const heightEntry = getObserver(service, (h) => api.setHeight(h));

    const isTop = api.placement.startsWith("top");
    const sign = isTop ? 1 : -1;
    // Non-overlapping toasts are laid out by the flex column + gap on the group, so translating
    // by `api.offset` as well would double the vertical spacing.
    const y = api.stacked ? sign * api.index * 8 : 0;
    const scale = api.stacked ? Math.max(0.85, 1 - api.index * 0.05) : 1;
    const opacity = api.open ? 1 : 0;

    return {
        ...api,

        getRootProps() {
            return normalize({
                ref: heightEntry.rootRef,
                id: api.ids.root,
                role: "status",
                tabIndex: 0,
                dir: api.dir,
                "aria-atomic": "true",
                "aria-labelledby":
                    api.title !== undefined ? api.ids.title : undefined,
                "aria-describedby":
                    api.description !== undefined
                        ? api.ids.description
                        : undefined,
                "data-scope": "toast",
                "data-part": "root",
                "data-type": api.type,
                "data-state": api.open ? "open" : "closed",
                "data-placement": api.placement,
                "data-mounted": dataAttr(api.mounted),
                "data-front": dataAttr(api.frontmost),
                "data-stacked": dataAttr(api.stacked),
                "data-first": dataAttr(api.frontmost),
                "data-paused": dataAttr(api.paused),
                style: {
                    position: "relative",
                    pointerEvents: "auto",
                    "--index": api.index,
                    "--z-index": api.zIndex,
                    "--offset": `${api.offset}px`,
                    "--x": "0px",
                    "--y": `${y}px`,
                    "--scale": scale,
                    "--opacity": opacity,
                    "--height": api.height > 0 ? `${api.height}px` : "auto",
                },
            });
        },

        getGhostBeforeProps() {
            return normalize({
                "data-ghost": "before",
                "aria-hidden": "true",
                style: {
                    position: "absolute",
                    inset: "0",
                    pointerEvents: "none",
                },
            });
        },

        getGhostAfterProps() {
            return normalize({
                "data-ghost": "after",
                "aria-hidden": "true",
                style: {
                    position: "absolute",
                    inset: "0",
                    pointerEvents: "none",
                },
            });
        },

        getIconProps() {
            return normalize({
                "data-scope": "toast",
                "data-part": "icon",
                "data-type": api.type,
                "aria-hidden": "true",
            });
        },

        getTitleProps() {
            return normalize({
                id: api.ids.title,
                "data-scope": "toast",
                "data-part": "title",
            });
        },

        getDescriptionProps() {
            return normalize({
                id: api.ids.description,
                "data-scope": "toast",
                "data-part": "description",
            });
        },

        getActionTriggerProps() {
            return normalize({
                id: api.ids.actionTrigger,
                type: "button",
                "data-scope": "toast",
                "data-part": "action-trigger",
                onClick() {
                    api.action?.onClick();
                    api.dismiss();
                },
            });
        },

        getCloseTriggerProps() {
            const closeLabel =
                service.prop("translations")?.closeTriggerLabel ??
                service.prop("parent").prop("translations")?.closeTriggerLabel;
            return normalize({
                id: api.ids.closeTrigger,
                type: "button",
                "aria-label": closeLabel,
                "data-scope": "toast",
                "data-part": "close-trigger",
                onClick() {
                    api.dismiss();
                    getGroupController(
                        service.prop("parent"),
                    ).moveFocusOnDismiss();
                },
            });
        },
    };
}
