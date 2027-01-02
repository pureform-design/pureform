// Shared, zero-Zag DOM overlay helpers for dialog, popover, and tooltip connectors.

import type { PartRegistry } from "@pureform/fsm-core";
import {
    createWebDismissLayer,
    isInsideDismissableBranch,
    isNodeInDismissableBranch,
    isTopDismissLayer,
    registerDismissableBranch,
} from "@pureform/fsm-web";
import type { PopoverPositioningOptions } from "@pureform/machines/popover";

export {
    isInsideDismissableBranch,
    isNodeInDismissableBranch,
    registerDismissableBranch,
};

export type OverlayPlacement = NonNullable<
    PopoverPositioningOptions["placement"]
>;
type Placement = OverlayPlacement;

export interface OverlayDismissEvent {
    preventDefault(): void;
    readonly defaultPrevented: boolean;
}

export function createOverlayDismissEvent(): OverlayDismissEvent {
    let prevented = false;
    return {
        get defaultPrevented() {
            return prevented;
        },
        preventDefault() {
            prevented = true;
        },
    };
}

// ---------------------------------------------------------------------------
// Reference-counted body scroll lock
// ---------------------------------------------------------------------------

const scrollLocks = new WeakMap<
    Document,
    { count: number; prevHtmlOverflow: string; prevBodyOverflow: string }
>();

export function lockBodyScroll(doc: Document): () => void {
    let entry = scrollLocks.get(doc);
    if (!entry) {
        entry = {
            count: 0,
            prevHtmlOverflow: doc.documentElement.style.overflow,
            prevBodyOverflow: doc.body.style.overflow,
        };
        scrollLocks.set(doc, entry);
    }
    entry.count++;
    if (entry.count === 1) {
        doc.documentElement.style.overflow = "hidden";
        doc.body.style.overflow = "hidden";
    }
    let released = false;
    return () => {
        if (released) return;
        released = true;
        const current = scrollLocks.get(doc);
        if (!current) return;
        current.count--;
        if (current.count <= 0) {
            doc.documentElement.style.overflow = current.prevHtmlOverflow;
            doc.body.style.overflow = current.prevBodyOverflow;
            scrollLocks.delete(doc);
        }
    };
}

// ---------------------------------------------------------------------------
// Stack-aware aria-hidden for background siblings (modal overlays)
// ---------------------------------------------------------------------------

const modalHideStacks = new WeakMap<Document, Element[]>();
const managedAriaHidden = new WeakMap<Document, Map<Element, string | null>>();
const SKIP_HIDE_TAGS = new Set(["SCRIPT", "STYLE", "TEMPLATE", "LINK", "META"]);

function syncAriaHidden(doc: Document): void {
    const stack = modalHideStacks.get(doc) ?? [];
    const managed =
        managedAriaHidden.get(doc) ?? new Map<Element, string | null>();
    if (!managedAriaHidden.has(doc)) {
        managedAriaHidden.set(doc, managed);
    }

    const desiredHidden = new Set<Element>();
    const active = stack[stack.length - 1];
    if (active) {
        let current: Element | null = active;
        while (
            current &&
            current !== doc.body &&
            current !== doc.documentElement
        ) {
            const parent: Element | null = current.parentElement;
            if (!parent) break;
            for (const sibling of Array.from(parent.children)) {
                if (sibling === current) continue;
                if (SKIP_HIDE_TAGS.has(sibling.tagName)) continue;
                if (sibling.hasAttribute("aria-live")) continue;
                desiredHidden.add(sibling);
            }
            current = parent;
        }
    }

    for (const [el, prev] of Array.from(managed.entries())) {
        if (!desiredHidden.has(el)) {
            if (prev === null) {
                el.removeAttribute("aria-hidden");
            } else {
                el.setAttribute("aria-hidden", prev);
            }
            managed.delete(el);
        }
    }

    for (const el of desiredHidden) {
        if (managed.has(el)) continue;
        const prev = el.getAttribute("aria-hidden");
        if (prev === "true") continue;
        managed.set(el, prev);
        el.setAttribute("aria-hidden", "true");
    }

    if (stack.length === 0 && managed.size === 0) {
        modalHideStacks.delete(doc);
        managedAriaHidden.delete(doc);
    }
}

export function hideBackgroundElements(keepVisible: Element): () => void {
    const doc = keepVisible.ownerDocument;
    let stack = modalHideStacks.get(doc);
    if (!stack) {
        stack = [];
        modalHideStacks.set(doc, stack);
    }
    stack.push(keepVisible);
    syncAriaHidden(doc);

    let released = false;
    return () => {
        if (released) return;
        released = true;
        const currentStack = modalHideStacks.get(doc);
        if (currentStack) {
            const idx = currentStack.lastIndexOf(keepVisible);
            if (idx !== -1) currentStack.splice(idx, 1);
        }
        syncAriaHidden(doc);
    };
}

/** Recomputes modal `aria-hidden` isolation after a portalled modal moves between containers. */
export function refreshModalIsolation(doc: Document): void {
    if (modalHideStacks.has(doc)) {
        syncAriaHidden(doc);
    }
}

// ---------------------------------------------------------------------------
// LIFO dismissable layer stack (shared with @pureform/fsm-web dismissLayer)
// ---------------------------------------------------------------------------

export interface OverlayLayerConfig {
    readonly getContent: () => Element | null;
    readonly getExcludeElements?: () => readonly (Element | null)[];
    readonly getPersistentElements?:
        | (() => readonly (() => unknown)[] | undefined)
        | undefined;
    readonly closeOnEscape: () => boolean;
    readonly closeOnInteractOutside: () => boolean;
    readonly blockOutsidePointer?: () => boolean;
    readonly onEscapeKeyDown?:
        | ((event: OverlayDismissEvent) => void)
        | undefined;
    readonly onPointerDownOutside?:
        | ((event: OverlayDismissEvent) => void)
        | undefined;
    readonly onFocusOutside?:
        | ((event: OverlayDismissEvent) => void)
        | undefined;
    readonly onInteractOutside?: (event: OverlayDismissEvent) => void;
    readonly onRequestDismiss?:
        | ((event: OverlayDismissEvent) => void)
        | undefined;
    readonly onDismiss: (
        reason?: "escape" | "pointer-outside" | "focus-outside",
    ) => void;
}

const overlayLayerStacks = new WeakMap<Document, OverlayLayerConfig[]>();
interface PointerDismissGuard {
    inPress: boolean;
    timer: ReturnType<typeof setTimeout> | null;
    cleanupListeners: (() => void) | null;
}

const docPointerDismissGuards = new WeakMap<Document, PointerDismissGuard>();

function clearPointerDismissGuard(doc: Document): void {
    const guard = docPointerDismissGuards.get(doc);
    if (!guard) return;
    if (guard.timer !== null) clearTimeout(guard.timer);
    guard.cleanupListeners?.();
    docPointerDismissGuards.delete(doc);
}

function beginPointerDismissGuard(doc: Document): void {
    clearPointerDismissGuard(doc);
    const guard: PointerDismissGuard = {
        inPress: true,
        timer: null,
        cleanupListeners: null,
    };

    const scheduleClear = () => {
        guard.inPress = false;
        guard.cleanupListeners?.();
        guard.cleanupListeners = null;
        if (guard.timer !== null) clearTimeout(guard.timer);
        guard.timer = setTimeout(() => {
            if (docPointerDismissGuards.get(doc) === guard) {
                docPointerDismissGuards.delete(doc);
            }
        }, 0);
    };

    const onKeyDown = () => {
        clearPointerDismissGuard(doc);
    };

    const endEvents = [
        "pointerup",
        "pointercancel",
        "touchend",
        "touchcancel",
    ] as const;
    for (const type of endEvents) {
        doc.addEventListener(type, scheduleClear, true);
    }
    doc.addEventListener("keydown", onKeyDown, true);
    const win = doc.defaultView;
    const onWindowBlur = () => {
        clearPointerDismissGuard(doc);
    };
    win?.addEventListener("blur", onWindowBlur);

    guard.cleanupListeners = () => {
        for (const type of endEvents) {
            doc.removeEventListener(type, scheduleClear, true);
        }
        doc.removeEventListener("keydown", onKeyDown, true);
        win?.removeEventListener("blur", onWindowBlur);
    };

    docPointerDismissGuards.set(doc, guard);
}

function isElementInDocument(value: unknown, doc: Document): value is Element {
    if (!value || typeof value !== "object") return false;
    const docElemCtor = doc.defaultView?.Element;
    if (docElemCtor && value instanceof docElemCtor) return true;
    if (typeof Element !== "undefined" && value instanceof Element) return true;
    const ownerElemCtor = (value as { ownerDocument?: Document }).ownerDocument
        ?.defaultView?.Element;
    return Boolean(ownerElemCtor && value instanceof ownerElemCtor);
}

export function isTargetInPersistentElements(
    doc: Document,
    target: Node | null,
    persistentFns: readonly (() => unknown)[] | undefined,
): boolean {
    if (!target || !persistentFns || persistentFns.length === 0) return false;
    for (const fn of persistentFns) {
        try {
            const el = fn();
            if (isElementInDocument(el, doc) && el.contains(target)) {
                return true;
            }
        } catch {
            // ignore faulty persistent element getter
        }
    }
    return false;
}

function getAllExcludedElements(
    doc: Document,
    config: OverlayLayerConfig,
): readonly (Element | null)[] {
    const base = config.getExcludeElements?.() ?? [];
    const persistentFns = config.getPersistentElements?.();
    if (!persistentFns || persistentFns.length === 0) return base;
    const out: (Element | null)[] = [...base];
    for (const fn of persistentFns) {
        try {
            const el = fn();
            if (isElementInDocument(el, doc)) {
                out.push(el);
            }
        } catch {
            // ignore faulty persistent element getter
        }
    }
    return out;
}

function eventHitsElement(el: Element | null, event: Event): boolean {
    if (!el) return false;
    const path = event.composedPath?.() ?? [];
    if (path.length > 0) return path.includes(el);
    return event.target instanceof Node ? el.contains(event.target) : false;
}

function isInsideConfig(
    doc: Document,
    config: OverlayLayerConfig,
    event: Event,
): boolean {
    if (isInsideDismissableBranch(doc, event)) return true;
    if (eventHitsElement(config.getContent(), event)) return true;
    const excludes = getAllExcludedElements(doc, config);
    for (const el of excludes) {
        if (eventHitsElement(el, event)) return true;
    }
    return false;
}

function createDynamicPartRegistry(
    doc: Document,
    config: OverlayLayerConfig,
): PartRegistry {
    return {
        bind() {},
        unbind() {},
        get<E = unknown>(part: string): E | null {
            if (part === "content") {
                return (config.getContent() as E | null) ?? null;
            }
            if (part.startsWith("exclude:")) {
                const idx = Number(part.slice(8));
                const excludes = getAllExcludedElements(doc, config);
                return (excludes[idx] as E | null | undefined) ?? null;
            }
            return null;
        },
        has(part: string): boolean {
            return this.get(part) !== null;
        },
        subscribe() {
            return () => {};
        },
    };
}

export function registerOverlayLayer(
    doc: Document,
    config: OverlayLayerConfig,
): () => void {
    let active = true;
    let stack = overlayLayerStacks.get(doc);
    if (!stack) {
        stack = [];
        overlayLayerStacks.set(doc, stack);
    }
    stack.push(config);

    const parts = createDynamicPartRegistry(doc, config);
    const dismiss = createWebDismissLayer(parts, () => doc);

    const isTopLayer = () => {
        const current = overlayLayerStacks.get(doc);
        return (
            current !== undefined &&
            current[current.length - 1] === config &&
            isTopDismissLayer(doc, parts)
        );
    };

    const unregister = dismiss.register({
        part: "content",
        closeOnEscape: true,
        shouldCloseOnEscape: () =>
            config.closeOnEscape() || config.onEscapeKeyDown !== undefined,
        closeOnInteractOutside: true,
        isInside: (event) => isInsideConfig(doc, config, event),
        onEscape() {
            const dismissEvent = createOverlayDismissEvent();
            config.onEscapeKeyDown?.(dismissEvent);
            if (dismissEvent.defaultPrevented) return;
            if (!config.closeOnEscape()) return;
            config.onRequestDismiss?.(dismissEvent);
            if (dismissEvent.defaultPrevented) return;
            config.onDismiss("escape");
        },
        onInteractOutside() {
            beginPointerDismissGuard(doc);
            const dismissEvent = createOverlayDismissEvent();
            config.onPointerDownOutside?.(dismissEvent);
            if (dismissEvent.defaultPrevented) return;
            config.onInteractOutside?.(dismissEvent);
            if (dismissEvent.defaultPrevented) return;
            if (!config.closeOnInteractOutside()) return;
            config.onRequestDismiss?.(dismissEvent);
            if (dismissEvent.defaultPrevented) return;
            config.onDismiss("pointer-outside");
        },
    });

    const onFocusIn = (event: FocusEvent) => {
        if (!active || docPointerDismissGuards.has(doc) || !isTopLayer()) {
            return;
        }
        const content = config.getContent();
        if (!content || !content.isConnected) return;
        if (isInsideConfig(doc, config, event)) return;
        const dismissEvent = createOverlayDismissEvent();
        config.onFocusOutside?.(dismissEvent);
        if (dismissEvent.defaultPrevented) return;
        config.onInteractOutside?.(dismissEvent);
        if (dismissEvent.defaultPrevented) return;
        if (!config.closeOnInteractOutside()) return;
        config.onRequestDismiss?.(dismissEvent);
        if (dismissEvent.defaultPrevented) return;
        config.onDismiss("focus-outside");
    };
    const trackFocusOutside =
        config.onFocusOutside !== undefined ||
        config.onRequestDismiss !== undefined;
    if (trackFocusOutside) {
        doc.addEventListener("focusin", onFocusIn, true);
    }

    const blockPointer = (event: Event) => {
        if (!active || !config.blockOutsidePointer?.()) return;
        if (isInsideConfig(doc, config, event)) return;
        event.preventDefault();
        event.stopPropagation();
    };

    const blockedEvents = [
        "pointerdown",
        "pointerup",
        "mousedown",
        "mouseup",
        "click",
    ] as const;
    if (config.blockOutsidePointer) {
        for (const type of blockedEvents) {
            doc.addEventListener(type, blockPointer, true);
        }
    }

    return () => {
        active = false;
        const current = overlayLayerStacks.get(doc);
        if (current) {
            const idx = current.lastIndexOf(config);
            if (idx !== -1) current.splice(idx, 1);
            if (current.length === 0) overlayLayerStacks.delete(doc);
        }
        unregister();
        if (trackFocusOutside) {
            doc.removeEventListener("focusin", onFocusIn, true);
        }
        if (config.blockOutsidePointer) {
            for (const type of blockedEvents) {
                doc.removeEventListener(type, blockPointer, true);
            }
        }
    };
}

// ---------------------------------------------------------------------------
// Focus management & trapping (Shadow DOM safe)
// ---------------------------------------------------------------------------

const FOCUSABLE_SELECTOR = [
    "a[href]",
    "area[href]",
    "button:not([disabled])",
    "input:not([disabled]):not([type='hidden'])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    "iframe",
    "[tabindex]:not([tabindex='-1'])",
    "[contenteditable='true']",
].join(",");

function getDeepActiveElement(
    root: Document | ShadowRoot | null | undefined,
): Element | null {
    let active = root?.activeElement ?? null;
    while (active?.shadowRoot?.activeElement) {
        active = active.shadowRoot.activeElement;
    }
    return active;
}

function isComposedDescendant(container: Node, target: Node | null): boolean {
    let current: Node | null = target;
    while (current) {
        if (current === container) return true;
        current =
            current.parentNode ??
            (current instanceof ShadowRoot ? current.host : null);
    }
    return false;
}

function isHiddenOrInert(el: HTMLElement): boolean {
    if (el.hidden || el.hasAttribute("inert")) return true;
    const win = el.ownerDocument?.defaultView;
    if (win && typeof win.getComputedStyle === "function") {
        const style = win.getComputedStyle(el);
        if (style.display === "none" || style.visibility === "hidden") {
            return true;
        }
    }
    return false;
}

function collectFocusable(root: ParentNode, out: HTMLElement[]): void {
    for (const child of root.children) {
        if (child instanceof HTMLElement) {
            if (isHiddenOrInert(child)) continue;
            if (
                child.matches(FOCUSABLE_SELECTOR) &&
                child.tabIndex >= 0 &&
                !child.closest("fieldset:disabled")
            ) {
                out.push(child);
            }
            if (child.shadowRoot) {
                collectFocusable(child.shadowRoot, out);
            }
            collectFocusable(child, out);
        }
    }
}

function getFocusableElements(container: Element): HTMLElement[] {
    const out: HTMLElement[] = [];
    if (container.shadowRoot) collectFocusable(container.shadowRoot, out);
    collectFocusable(container, out);
    return out;
}

export interface OverlayFocusOptions {
    readonly trap: boolean;
    readonly autoFocus: boolean;
    readonly scopeContainer?: HTMLElement | null | undefined;
    readonly initialFocusEl?: (() => unknown) | undefined;
    readonly finalFocusEl?: (() => unknown) | undefined;
    readonly shouldRestoreFocus: () => boolean;
    readonly fallbackRestoreEl?: (() => HTMLElement | null) | undefined;
}

interface FocusTrapEntry {
    readonly container: HTMLElement;
    readonly doc: Document;
}

const focusTrapStacks = new WeakMap<Document, FocusTrapEntry[]>();

function topFocusTrap(doc: Document): FocusTrapEntry | undefined {
    const stack = focusTrapStacks.get(doc);
    return stack && stack.length > 0 ? stack[stack.length - 1] : undefined;
}

export function manageOverlayFocus(
    container: HTMLElement,
    options: OverlayFocusOptions,
): () => void {
    const doc = container.ownerDocument;
    const scope = options.scopeContainer ?? container;
    const previouslyFocused = getDeepActiveElement(doc) as HTMLElement | null;
    const initialFallback = options.fallbackRestoreEl?.() ?? null;
    const trapEntry: FocusTrapEntry | null = options.trap
        ? { container: scope, doc }
        : null;

    if (trapEntry) {
        let stack = focusTrapStacks.get(doc);
        if (!stack) {
            stack = [];
            focusTrapStacks.set(doc, stack);
        }
        stack.push(trapEntry);
    }

    let rafId: number | undefined;
    const focusInitial = () => {
        if (!options.autoFocus) return;
        if (options.initialFocusEl) {
            const target = options.initialFocusEl();
            if (target === false) return;
            if (target instanceof HTMLElement) {
                target.focus({ preventScroll: true });
                return;
            }
        }
        const focusables = getFocusableElements(container);
        (focusables[0] ?? container).focus({ preventScroll: true });
    };

    if (typeof requestAnimationFrame === "function") {
        rafId = requestAnimationFrame(focusInitial);
    } else {
        focusInitial();
    }

    const onKeyDown = (event: KeyboardEvent) => {
        if (!options.trap || event.key !== "Tab") return;
        if (topFocusTrap(doc) !== trapEntry) return;
        const focusables = getFocusableElements(scope);
        if (focusables.length === 0) {
            event.preventDefault();
            container.focus({ preventScroll: true });
            return;
        }
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        const active = getDeepActiveElement(doc);

        if (event.shiftKey) {
            if (active === first || !isComposedDescendant(scope, active)) {
                event.preventDefault();
                last.focus();
            }
        } else {
            if (active === last || !isComposedDescendant(scope, active)) {
                event.preventDefault();
                first.focus();
            }
        }
    };

    const onFocusIn = (event: FocusEvent) => {
        if (!options.trap || topFocusTrap(doc) !== trapEntry) return;
        const target = event.target;
        if (target instanceof Node && !isComposedDescendant(scope, target)) {
            const focusables = getFocusableElements(container);
            (focusables[0] ?? container).focus({ preventScroll: true });
        }
    };

    if (options.trap) {
        doc.addEventListener("keydown", onKeyDown, true);
        doc.addEventListener("focusin", onFocusIn, true);
    }

    return () => {
        if (rafId !== undefined && typeof cancelAnimationFrame === "function") {
            cancelAnimationFrame(rafId);
        }
        if (trapEntry) {
            doc.removeEventListener("keydown", onKeyDown, true);
            doc.removeEventListener("focusin", onFocusIn, true);
            const stack = focusTrapStacks.get(doc);
            if (stack) {
                const idx = stack.lastIndexOf(trapEntry);
                if (idx !== -1) stack.splice(idx, 1);
                if (stack.length === 0) focusTrapStacks.delete(doc);
            }
        }
        if (!options.shouldRestoreFocus()) return;
        const surviving = topFocusTrap(doc);
        const canRestoreTo = (
            el: HTMLElement | null | undefined,
        ): el is HTMLElement =>
            Boolean(
                el &&
                el.isConnected &&
                (!surviving || isComposedDescendant(surviving.container, el)),
            );

        const finalTarget = options.finalFocusEl?.();
        if (finalTarget instanceof HTMLElement && canRestoreTo(finalTarget)) {
            finalTarget.focus({ preventScroll: true });
            return;
        }
        const fallback = options.fallbackRestoreEl?.();
        const switchedTrigger = Boolean(
            fallback && fallback !== initialFallback,
        );
        if (switchedTrigger && canRestoreTo(fallback)) {
            fallback.focus({ preventScroll: true });
        } else if (
            previouslyFocused &&
            previouslyFocused !== doc.body &&
            canRestoreTo(previouslyFocused)
        ) {
            previouslyFocused.focus({ preventScroll: true });
        } else if (canRestoreTo(fallback)) {
            fallback.focus({ preventScroll: true });
        }
    };
}

// ---------------------------------------------------------------------------
// Floating positioning & arrow calculation (RTL-aware)
// ---------------------------------------------------------------------------

export interface FloatingPositionOptions {
    readonly placement?: Placement | undefined;
    readonly dir?: "ltr" | "rtl" | undefined;
    readonly strategy?: "absolute" | "fixed" | undefined;
    readonly gutter?: number | undefined;
    readonly offset?:
        | { readonly mainAxis?: number; readonly crossAxis?: number }
        | undefined;
    readonly flip?: boolean | readonly Placement[] | undefined;
    readonly shift?: number | boolean | undefined;
    readonly sameWidth?: boolean | undefined;
    readonly fitViewport?: boolean | undefined;
    readonly overflowPadding?: number | undefined;
}

export interface FloatingPositionTargets {
    readonly getAnchor: () => HTMLElement | null;
    readonly getPositioner: () => HTMLElement | null;
    readonly getContent?: () => HTMLElement | null;
    readonly getArrow?: () => HTMLElement | null;
    readonly onPlacementChange?: (placement: Placement) => void;
}

const stackedPositioners = new WeakMap<HTMLElement, string>();

function resolveLogicalPlacement(
    placement: Placement,
    dir: "ltr" | "rtl",
): Placement {
    if (dir !== "rtl") return placement;
    if (placement.endsWith("-start")) {
        return placement.replace("-start", "-end") as Placement;
    }
    if (placement.endsWith("-end")) {
        return placement.replace("-end", "-start") as Placement;
    }
    return placement;
}

export function trackFloatingPosition(
    targets: FloatingPositionTargets,
    options: FloatingPositionOptions,
): () => void {
    let listenedWin: Window | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let lastPlacement: Placement | undefined;
    let sizedPositioner: HTMLElement | null = null;
    let savedWidth = "";
    let savedSameWidth = "";

    const restoreSizing = () => {
        if (!sizedPositioner) return;
        sizedPositioner.style.width = savedWidth;
        if (savedSameWidth) {
            sizedPositioner.style.setProperty(
                "--pf-same-width",
                savedSameWidth,
            );
        } else {
            sizedPositioner.style.removeProperty("--pf-same-width");
        }
        sizedPositioner = null;
    };

    const update = () => {
        const anchor = targets.getAnchor();
        const positioner = targets.getPositioner();
        const win =
            anchor?.ownerDocument.defaultView ??
            (typeof window !== "undefined" ? window : null);

        if (win !== listenedWin) {
            if (listenedWin) {
                listenedWin.removeEventListener("resize", update);
                listenedWin.removeEventListener("scroll", update, {
                    capture: true,
                });
            }
            listenedWin = win;
            if (listenedWin) {
                listenedWin.addEventListener("resize", update, {
                    passive: true,
                });
                listenedWin.addEventListener("scroll", update, {
                    capture: true,
                    passive: true,
                });
            }
        }

        if (!anchor || !positioner || !win) return;

        const anchorRect = anchor.getBoundingClientRect();
        if (options.sameWidth) {
            if (sizedPositioner !== positioner) {
                restoreSizing();
                sizedPositioner = positioner;
                savedWidth = positioner.style.width;
                savedSameWidth =
                    positioner.style.getPropertyValue("--pf-same-width");
            }
            positioner.style.width = `${anchorRect.width}px`;
            positioner.style.setProperty(
                "--pf-same-width",
                `${anchorRect.width}px`,
            );
        } else {
            restoreSizing();
            positioner.style.removeProperty("--pf-same-width");
        }
        const floatingRect = positioner.getBoundingClientRect();
        const floatingWidth = options.sameWidth
            ? Math.max(floatingRect.width, anchorRect.width)
            : floatingRect.width;
        const mainOffset = options.offset?.mainAxis ?? options.gutter ?? 8;
        const crossOffset = options.offset?.crossAxis ?? 0;
        const viewportW = win.innerWidth;
        const viewportH = win.innerHeight;
        const padding = options.overflowPadding ?? 8;
        const rawPlacement = options.placement ?? "bottom-start";
        const resolved = resolveLogicalPlacement(
            rawPlacement,
            options.dir ?? "ltr",
        );

        const availableFor = (p: Placement) => {
            const side = p.split("-")[0]!;
            const maxViewportW = Math.max(0, viewportW - 2 * padding);
            const maxViewportH = Math.max(0, viewportH - 2 * padding);
            if (side === "bottom") {
                return {
                    availableWidth: maxViewportW,
                    availableHeight: Math.min(
                        maxViewportH,
                        Math.max(
                            0,
                            viewportH -
                                (anchorRect.bottom + mainOffset) -
                                padding,
                        ),
                    ),
                };
            }
            if (side === "top") {
                return {
                    availableWidth: maxViewportW,
                    availableHeight: Math.min(
                        maxViewportH,
                        Math.max(0, anchorRect.top - mainOffset - padding),
                    ),
                };
            }
            if (side === "right") {
                return {
                    availableWidth: Math.min(
                        maxViewportW,
                        Math.max(
                            0,
                            viewportW -
                                (anchorRect.right + mainOffset) -
                                padding,
                        ),
                    ),
                    availableHeight: maxViewportH,
                };
            }
            return {
                availableWidth: Math.min(
                    maxViewportW,
                    Math.max(0, anchorRect.left - mainOffset - padding),
                ),
                availableHeight: maxViewportH,
            };
        };

        const computeFor = (p: Placement) => {
            const [side, align] = p.split("-") as [string, string | undefined];
            let x = anchorRect.left;
            let y = anchorRect.bottom + mainOffset;

            if (side === "top") {
                y = anchorRect.top - floatingRect.height - mainOffset;
            } else if (side === "bottom") {
                y = anchorRect.bottom + mainOffset;
            } else if (side === "left") {
                x = anchorRect.left - floatingWidth - mainOffset;
                y = anchorRect.top;
            } else if (side === "right") {
                x = anchorRect.right + mainOffset;
                y = anchorRect.top;
            }

            if (side === "top" || side === "bottom") {
                if (align === "end") {
                    x = anchorRect.right - floatingWidth;
                } else if (!align) {
                    x =
                        anchorRect.left +
                        (anchorRect.width - floatingWidth) / 2;
                }
                x += crossOffset;
            } else {
                if (align === "end") {
                    y = anchorRect.bottom - floatingRect.height;
                } else if (!align) {
                    y =
                        anchorRect.top +
                        (anchorRect.height - floatingRect.height) / 2;
                }
                y += crossOffset;
            }

            return { x, y, placement: p };
        };

        let pos = computeFor(resolved);

        const fitsViewport = (candidate: { x: number; y: number }) =>
            candidate.x >= padding &&
            candidate.x + floatingWidth <= viewportW - padding &&
            candidate.y >= padding &&
            candidate.y + floatingRect.height <= viewportH - padding;

        if (Array.isArray(options.flip)) {
            if (!fitsViewport(pos)) {
                for (const candidate of options.flip) {
                    const resolvedCandidate = resolveLogicalPlacement(
                        candidate,
                        options.dir ?? "ltr",
                    );
                    const next = computeFor(resolvedCandidate);
                    if (fitsViewport(next)) {
                        pos = next;
                        break;
                    }
                }
            }
        } else if (options.flip !== false) {
            const [side, align] = resolved.split("-") as [
                string,
                string | undefined,
            ];
            const suffix = align ? `-${align}` : "";
            if (
                side === "bottom" &&
                pos.y + floatingRect.height > viewportH - padding
            ) {
                const flipped = computeFor(`top${suffix}` as Placement);
                if (
                    flipped.y >= padding ||
                    (options.fitViewport &&
                        availableFor(flipped.placement).availableHeight >
                            availableFor(pos.placement).availableHeight)
                ) {
                    pos = flipped;
                }
            } else if (side === "top" && pos.y < padding) {
                const flipped = computeFor(`bottom${suffix}` as Placement);
                if (
                    flipped.y + floatingRect.height <= viewportH - padding ||
                    (options.fitViewport &&
                        availableFor(flipped.placement).availableHeight >
                            availableFor(pos.placement).availableHeight)
                ) {
                    pos = flipped;
                }
            } else if (
                side === "right" &&
                pos.x + floatingWidth > viewportW - padding
            ) {
                const flipped = computeFor(`left${suffix}` as Placement);
                if (
                    flipped.x >= padding ||
                    (options.fitViewport &&
                        availableFor(flipped.placement).availableWidth >
                            availableFor(pos.placement).availableWidth)
                ) {
                    pos = flipped;
                }
            } else if (side === "left" && pos.x < padding) {
                const flipped = computeFor(`right${suffix}` as Placement);
                if (
                    flipped.x + floatingWidth <= viewportW - padding ||
                    (options.fitViewport &&
                        availableFor(flipped.placement).availableWidth >
                            availableFor(pos.placement).availableWidth)
                ) {
                    pos = flipped;
                }
            }
        }

        const { availableWidth, availableHeight } = availableFor(pos.placement);
        const effectiveWidth = options.fitViewport
            ? Math.min(floatingWidth, availableWidth)
            : floatingWidth;
        const effectiveHeight = options.fitViewport
            ? Math.min(floatingRect.height, availableHeight)
            : floatingRect.height;

        let x = pos.x;
        let y = pos.y;
        if (options.fitViewport) {
            const finalSide = pos.placement.split("-")[0]!;
            if (finalSide === "top" && floatingRect.height > availableHeight) {
                y = anchorRect.top - mainOffset - effectiveHeight;
            } else if (finalSide === "left" && floatingWidth > availableWidth) {
                x = anchorRect.left - mainOffset - effectiveWidth;
            }
        }
        if (options.shift !== false) {
            if (effectiveWidth <= viewportW - 2 * padding) {
                x = Math.max(
                    padding,
                    Math.min(x, viewportW - effectiveWidth - padding),
                );
            } else {
                const minX = Math.min(0, viewportW - effectiveWidth);
                const maxX = Math.max(0, viewportW - effectiveWidth);
                x = Math.max(minX, Math.min(x, maxX));
            }
            if (effectiveHeight <= viewportH - 2 * padding) {
                y = Math.max(
                    padding,
                    Math.min(y, viewportH - effectiveHeight - padding),
                );
            } else {
                const minY = Math.min(0, viewportH - effectiveHeight);
                const maxY = Math.max(0, viewportH - effectiveHeight);
                y = Math.max(minY, Math.min(y, maxY));
            }
        }

        const strategy = options.strategy ?? "absolute";
        let finalX = x;
        let finalY = y;
        if (strategy === "absolute") {
            const offsetParent = positioner.offsetParent as HTMLElement | null;
            if (offsetParent) {
                const parentRect = offsetParent.getBoundingClientRect();
                finalX =
                    x -
                    parentRect.left -
                    offsetParent.clientLeft +
                    offsetParent.scrollLeft;
                finalY =
                    y -
                    parentRect.top -
                    offsetParent.clientTop +
                    offsetParent.scrollTop;
            } else {
                finalX = x + win.scrollX;
                finalY = y + win.scrollY;
            }
        }

        positioner.style.position = strategy;
        positioner.style.left = "0px";
        positioner.style.top = "0px";
        positioner.style.transform = `translate3d(${finalX}px, ${finalY}px, 0)`;
        positioner.style.setProperty(
            "--reference-width",
            `${anchorRect.width}px`,
        );
        if (options.sameWidth) {
            const sameW = options.fitViewport
                ? Math.min(anchorRect.width, availableWidth)
                : anchorRect.width;
            positioner.style.width = `${sameW}px`;
            positioner.style.setProperty("--pf-same-width", `${sameW}px`);
        }
        if (options.fitViewport) {
            positioner.style.setProperty(
                "--available-width",
                `${availableWidth}px`,
            );
            positioner.style.setProperty(
                "--available-height",
                `${availableHeight}px`,
            );
        } else {
            positioner.style.removeProperty("--available-width");
            positioner.style.removeProperty("--available-height");
        }
        const surface =
            targets.getContent?.() ??
            (positioner.firstElementChild as HTMLElement | null);
        if (surface) {
            const own = positioner.style.zIndex;
            if (!own || own === stackedPositioners.get(positioner)) {
                const { zIndex } = win.getComputedStyle(surface);
                if (zIndex === "auto") {
                    positioner.style.removeProperty("z-index");
                    stackedPositioners.delete(positioner);
                } else {
                    positioner.style.zIndex = zIndex;
                    stackedPositioners.set(positioner, positioner.style.zIndex);
                }
            }
        }
        positioner.dataset.placement = pos.placement;

        const arrow = targets.getArrow?.();
        if (arrow) {
            const side = pos.placement.split("-")[0]!;
            const halfArrow = "calc(var(--arrow-size, 8px) / -2)";
            arrow.dataset.placement = pos.placement;
            arrow.style.position = "absolute";
            if (side === "top" || side === "bottom") {
                const anchorCenter = anchorRect.left + anchorRect.width / 2;
                const arrowX = Math.max(
                    8,
                    Math.min(
                        anchorCenter - x - arrow.offsetWidth / 2,
                        Math.max(8, floatingRect.width - arrow.offsetWidth - 8),
                    ),
                );
                arrow.style.left = `${arrowX}px`;
                arrow.style.top = side === "bottom" ? halfArrow : "";
                arrow.style.bottom = side === "top" ? halfArrow : "";
                arrow.style.right = "";
            } else {
                const anchorCenter = anchorRect.top + anchorRect.height / 2;
                const arrowY = Math.max(
                    8,
                    Math.min(
                        anchorCenter - y - arrow.offsetHeight / 2,
                        Math.max(
                            8,
                            floatingRect.height - arrow.offsetHeight - 8,
                        ),
                    ),
                );
                arrow.style.top = `${arrowY}px`;
                arrow.style.left = side === "right" ? halfArrow : "";
                arrow.style.right = side === "left" ? halfArrow : "";
                arrow.style.bottom = "";
            }
        }

        if (pos.placement !== lastPlacement) {
            lastPlacement = pos.placement;
            targets.onPlacementChange?.(pos.placement);
        }
    };

    if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver(update);
        const anchor = targets.getAnchor();
        const positioner = targets.getPositioner();
        if (anchor) resizeObserver.observe(anchor);
        if (positioner) resizeObserver.observe(positioner);
    }

    update();
    const rafId =
        typeof requestAnimationFrame === "function"
            ? requestAnimationFrame(update)
            : undefined;

    return () => {
        if (rafId !== undefined && typeof cancelAnimationFrame === "function") {
            cancelAnimationFrame(rafId);
        }
        resizeObserver?.disconnect();
        if (listenedWin) {
            listenedWin.removeEventListener("resize", update);
            listenedWin.removeEventListener("scroll", update, {
                capture: true,
            });
            listenedWin = null;
        }
        restoreSizing();
    };
}

export function getArrowTipStyle(): Record<string, string> {
    return {
        transform: "rotate(45deg)",
        background: "var(--arrow-background)",
        width: "var(--arrow-size, 8px)",
        height: "var(--arrow-size, 8px)",
        zIndex: "-1",
    };
}

// ---------------------------------------------------------------------------
// Portalled Tab order proxy (Popover, RichTooltip / HoverCard)
// ---------------------------------------------------------------------------

const PORTALLED_TABBABLE_SELECTOR = [
    "a[href]",
    "area[href]",
    "button:not([disabled])",
    "input:not([disabled]):not([type='hidden'])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    "iframe",
    "[tabindex]:not([tabindex='-1'])",
    "[contenteditable='true']",
].join(",");

function isRenderedVisible(el: HTMLElement, win: Window | null): boolean {
    let current: HTMLElement | null = el;
    while (current) {
        if (current.hidden || current.hasAttribute("inert")) return false;
        if (win) {
            const style = win.getComputedStyle(current);
            if (style.display === "none") return false;
            if (
                current === el &&
                (style.visibility === "hidden" ||
                    style.visibility === "collapse")
            ) {
                return false;
            }
        }
        current = current.parentElement;
    }
    return true;
}

function getTabbableElements(root: ParentNode): HTMLElement[] {
    const candidates: HTMLElement[] = [];
    const doc =
        root instanceof Document ? root : (root.ownerDocument ?? undefined);
    const win = doc?.defaultView ?? null;
    for (const el of root.querySelectorAll<HTMLElement>(
        PORTALLED_TABBABLE_SELECTOR,
    )) {
        if (
            el.tabIndex < 0 ||
            el.matches(":disabled") ||
            el.closest("[hidden], [inert], fieldset:disabled") ||
            !isRenderedVisible(el, win)
        ) {
            continue;
        }
        candidates.push(el);
    }
    const radioTabStop = new Map<string, HTMLInputElement>();
    const scopeIds = new WeakMap<object, number>();
    let nextScopeId = 1;
    const radioGroupKey = (radio: HTMLInputElement): string => {
        const scope: object = radio.form ?? root;
        let id = scopeIds.get(scope);
        if (id === undefined) {
            id = nextScopeId++;
            scopeIds.set(scope, id);
        }
        return `${id}:${radio.name}`;
    };
    const activeEl = doc?.activeElement ?? null;
    for (const el of candidates) {
        if (
            typeof HTMLInputElement !== "undefined" &&
            el instanceof HTMLInputElement &&
            el.type === "radio" &&
            el.name
        ) {
            const key = radioGroupKey(el);
            const prev = radioTabStop.get(key);
            if (!prev || el.checked || (el === activeEl && !prev.checked)) {
                radioTabStop.set(key, el);
            }
        }
    }
    return candidates.filter((el) => {
        if (
            typeof HTMLInputElement !== "undefined" &&
            el instanceof HTMLInputElement &&
            el.type === "radio" &&
            el.name
        ) {
            return radioTabStop.get(radioGroupKey(el)) === el;
        }
        return true;
    });
}

interface PortalledTabProxyEntry {
    readonly getTrigger: () => HTMLElement | null;
    readonly getContent: () => HTMLElement | null;
}

const portalledTabProxyStacks = new WeakMap<
    Document,
    PortalledTabProxyEntry[]
>();

export interface PortalledTabProxyOptions {
    /** When true, Tab from the trigger focuses `content` itself if no tabbable children exist.
     *  @default true */
    readonly focusContentFallback?: boolean | undefined;
}

export function attachPortalledTabProxy(
    doc: Document,
    getTrigger: () => HTMLElement | null,
    getContent: () => HTMLElement | null,
    onCloseWithoutRestore: () => void,
    options?: PortalledTabProxyOptions,
): () => void {
    const focusContentFallback = options?.focusContentFallback ?? true;
    const entry: PortalledTabProxyEntry = { getTrigger, getContent };
    let stack = portalledTabProxyStacks.get(doc);
    if (!stack) {
        stack = [];
        portalledTabProxyStacks.set(doc, stack);
    }
    stack.push(entry);

    const isInnermostOwner = (active: HTMLElement | null): boolean => {
        if (!active) return false;
        const current = portalledTabProxyStacks.get(doc);
        if (!current) return true;
        for (let i = current.length - 1; i >= 0; i--) {
            const candidate = current[i]!;
            if (active === candidate.getTrigger()) {
                return candidate === entry;
            }
        }
        let owner: PortalledTabProxyEntry | null = null;
        let ownerContent: HTMLElement | null = null;
        for (let i = current.length - 1; i >= 0; i--) {
            const candidate = current[i]!;
            const c = candidate.getContent();
            if (!c || !c.contains(active)) continue;
            if (!owner || (ownerContent && ownerContent.contains(c))) {
                owner = candidate;
                ownerContent = c;
            }
        }
        return owner === entry;
    };

    const onKeyDown = (event: KeyboardEvent) => {
        if (
            event.defaultPrevented ||
            event.key !== "Tab" ||
            event.altKey ||
            event.ctrlKey ||
            event.metaKey
        ) {
            return;
        }
        const trigger = getTrigger();
        const content = getContent();
        if (!trigger || !content) return;
        const active = doc.activeElement as HTMLElement | null;
        if (!isInnermostOwner(active)) return;

        if (active === trigger && !event.shiftKey) {
            const inside = getTabbableElements(content);
            const target =
                inside[0] ?? (focusContentFallback ? content : undefined);
            if (!target) return;
            event.preventDefault();
            target.focus();
            return;
        }

        if (active && content.contains(active)) {
            const inside = getTabbableElements(content);
            if (event.shiftKey) {
                if (
                    active === content ||
                    inside.length === 0 ||
                    active === inside[0]
                ) {
                    event.preventDefault();
                    trigger.focus();
                }
            } else if (
                inside.length === 0 ||
                active === inside[inside.length - 1]
            ) {
                const all = getTabbableElements(doc.body).filter(
                    (el) => !content.contains(el),
                );
                const triggerIdx = all.indexOf(trigger);
                const next = triggerIdx >= 0 ? all[triggerIdx + 1] : undefined;
                if (next) {
                    event.preventDefault();
                    onCloseWithoutRestore();
                    next.focus();
                }
            }
        }
    };

    doc.addEventListener("keydown", onKeyDown, true);
    return () => {
        doc.removeEventListener("keydown", onKeyDown, true);
        const current = portalledTabProxyStacks.get(doc);
        if (current) {
            const idx = current.indexOf(entry);
            if (idx !== -1) current.splice(idx, 1);
            if (current.length === 0) portalledTabProxyStacks.delete(doc);
        }
    };
}
