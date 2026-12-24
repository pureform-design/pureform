// Shared, zero-Zag DOM overlay helpers for dialog, popover, and tooltip connectors.

import type { PopoverPositioningOptions } from "@pureform/machines/popover";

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
// Reference-counted aria-hidden for background siblings (modal overlays)
// ---------------------------------------------------------------------------

const ariaHiddenCounts = new WeakMap<Element, number>();
const SKIP_HIDE_TAGS = new Set(["SCRIPT", "STYLE", "TEMPLATE", "LINK", "META"]);

export function hideBackgroundElements(keepVisible: Element): () => void {
    const doc = keepVisible.ownerDocument;
    const hiddenByThis: Element[] = [];

    let current: Element | null = keepVisible;
    while (current && current !== doc.body && current !== doc.documentElement) {
        const parent: Element | null = current.parentElement;
        if (!parent) break;
        for (const sibling of Array.from(parent.children)) {
            if (sibling === current) continue;
            if (SKIP_HIDE_TAGS.has(sibling.tagName)) continue;
            if (sibling.hasAttribute("aria-live")) continue;
            const prevCount = ariaHiddenCounts.get(sibling) ?? 0;
            if (
                prevCount === 0 &&
                sibling.getAttribute("aria-hidden") === "true"
            ) {
                continue;
            }
            ariaHiddenCounts.set(sibling, prevCount + 1);
            if (prevCount === 0) {
                sibling.setAttribute("aria-hidden", "true");
            }
            hiddenByThis.push(sibling);
        }
        current = parent;
    }

    let released = false;
    return () => {
        if (released) return;
        released = true;
        for (const el of hiddenByThis) {
            const next = (ariaHiddenCounts.get(el) ?? 1) - 1;
            if (next <= 0) {
                ariaHiddenCounts.delete(el);
                el.removeAttribute("aria-hidden");
            } else {
                ariaHiddenCounts.set(el, next);
            }
        }
    };
}

// ---------------------------------------------------------------------------
// LIFO dismissable layer stack (no getComputedStyle, no body pointer-events)
// ---------------------------------------------------------------------------

export interface OverlayLayerConfig {
    readonly getContent: () => Element | null;
    readonly getExcludeElements?: () => readonly (Element | null)[];
    readonly closeOnEscape: () => boolean;
    readonly closeOnInteractOutside: () => boolean;
    readonly onEscapeKeyDown?: (event: OverlayDismissEvent) => void;
    readonly onInteractOutside?: (event: OverlayDismissEvent) => void;
    readonly onDismiss: () => void;
}

interface ActiveLayer {
    readonly doc: Document;
    readonly config: OverlayLayerConfig;
}

const activeLayers: ActiveLayer[] = [];
const docLayerCleanups = new WeakMap<Document, () => void>();

function eventHitsElement(el: Element | null, event: Event): boolean {
    if (!el) return false;
    const path = event.composedPath?.() ?? [];
    if (path.length > 0) return path.includes(el);
    return event.target instanceof Node ? el.contains(event.target) : false;
}

function isInsideLayer(layer: ActiveLayer, event: Event): boolean {
    if (eventHitsElement(layer.config.getContent(), event)) return true;
    const excludes = layer.config.getExcludeElements?.() ?? [];
    for (const el of excludes) {
        if (eventHitsElement(el, event)) return true;
    }
    return false;
}

function topLayerForDoc(doc: Document): ActiveLayer | undefined {
    for (let i = activeLayers.length - 1; i >= 0; i--) {
        if (activeLayers[i]!.doc === doc) return activeLayers[i];
    }
    return undefined;
}

function ensureDocLayerListeners(doc: Document): void {
    if (docLayerCleanups.has(doc)) return;

    const onKeyDown = (event: KeyboardEvent) => {
        if (event.key !== "Escape" || event.defaultPrevented) return;
        const top = topLayerForDoc(doc);
        if (!top) return;
        const dismissEvent = createOverlayDismissEvent();
        top.config.onEscapeKeyDown?.(dismissEvent);
        if (dismissEvent.defaultPrevented) return;
        if (!top.config.closeOnEscape()) return;
        event.preventDefault();
        top.config.onDismiss();
    };

    const onPointerDown = (event: PointerEvent) => {
        const top = topLayerForDoc(doc);
        if (!top) return;
        if (isInsideLayer(top, event)) return;
        const dismissEvent = createOverlayDismissEvent();
        top.config.onInteractOutside?.(dismissEvent);
        if (dismissEvent.defaultPrevented) return;
        if (!top.config.closeOnInteractOutside()) return;
        top.config.onDismiss();
    };

    doc.addEventListener("keydown", onKeyDown, true);
    doc.addEventListener("pointerdown", onPointerDown, true);

    docLayerCleanups.set(doc, () => {
        doc.removeEventListener("keydown", onKeyDown, true);
        doc.removeEventListener("pointerdown", onPointerDown, true);
        docLayerCleanups.delete(doc);
    });
}

export function registerOverlayLayer(
    doc: Document,
    config: OverlayLayerConfig,
): () => void {
    const entry: ActiveLayer = { doc, config };
    activeLayers.push(entry);
    ensureDocLayerListeners(doc);
    return () => {
        const idx = activeLayers.indexOf(entry);
        if (idx !== -1) activeLayers.splice(idx, 1);
        if (!activeLayers.some((l) => l.doc === doc)) {
            docLayerCleanups.get(doc)?.();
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
    readonly initialFocusEl?: (() => unknown) | undefined;
    readonly finalFocusEl?: (() => unknown) | undefined;
    readonly shouldRestoreFocus: () => boolean;
    readonly fallbackRestoreEl?: (() => HTMLElement | null) | undefined;
}

export function manageOverlayFocus(
    container: HTMLElement,
    options: OverlayFocusOptions,
): () => void {
    const doc = container.ownerDocument;
    const previouslyFocused = getDeepActiveElement(doc) as HTMLElement | null;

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
        const focusables = getFocusableElements(container);
        if (focusables.length === 0) {
            event.preventDefault();
            container.focus({ preventScroll: true });
            return;
        }
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        const active = getDeepActiveElement(doc);

        if (event.shiftKey) {
            if (active === first || !isComposedDescendant(container, active)) {
                event.preventDefault();
                last.focus();
            }
        } else {
            if (active === last || !isComposedDescendant(container, active)) {
                event.preventDefault();
                first.focus();
            }
        }
    };

    if (options.trap) {
        doc.addEventListener("keydown", onKeyDown, true);
    }

    return () => {
        if (rafId !== undefined && typeof cancelAnimationFrame === "function") {
            cancelAnimationFrame(rafId);
        }
        if (options.trap) {
            doc.removeEventListener("keydown", onKeyDown, true);
        }
        if (!options.shouldRestoreFocus()) return;
        const finalTarget = options.finalFocusEl?.();
        if (finalTarget instanceof HTMLElement && finalTarget.isConnected) {
            finalTarget.focus({ preventScroll: true });
            return;
        }
        const fallback = options.fallbackRestoreEl?.();
        if (
            previouslyFocused &&
            previouslyFocused.isConnected &&
            previouslyFocused !== doc.body
        ) {
            previouslyFocused.focus({ preventScroll: true });
        } else if (fallback && fallback.isConnected) {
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
    if (placement.startsWith("left")) {
        return placement.replace("left", "right") as Placement;
    }
    if (placement.startsWith("right")) {
        return placement.replace("right", "left") as Placement;
    }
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
        const floatingRect = positioner.getBoundingClientRect();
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

        const computeFor = (p: Placement) => {
            const [side, align] = p.split("-") as [string, string | undefined];
            let x = anchorRect.left;
            let y = anchorRect.bottom + mainOffset;

            if (side === "top") {
                y = anchorRect.top - floatingRect.height - mainOffset;
            } else if (side === "bottom") {
                y = anchorRect.bottom + mainOffset;
            } else if (side === "left") {
                x = anchorRect.left - floatingRect.width - mainOffset;
                y = anchorRect.top;
            } else if (side === "right") {
                x = anchorRect.right + mainOffset;
                y = anchorRect.top;
            }

            if (side === "top" || side === "bottom") {
                if (align === "end") {
                    x = anchorRect.right - floatingRect.width;
                } else if (!align) {
                    x =
                        anchorRect.left +
                        (anchorRect.width - floatingRect.width) / 2;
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

        if (options.flip !== false) {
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
                if (flipped.y >= padding) pos = flipped;
            } else if (side === "top" && pos.y < padding) {
                const flipped = computeFor(`bottom${suffix}` as Placement);
                if (flipped.y + floatingRect.height <= viewportH - padding) {
                    pos = flipped;
                }
            } else if (
                side === "right" &&
                pos.x + floatingRect.width > viewportW - padding
            ) {
                const flipped = computeFor(`left${suffix}` as Placement);
                if (flipped.x >= padding) pos = flipped;
            } else if (side === "left" && pos.x < padding) {
                const flipped = computeFor(`right${suffix}` as Placement);
                if (flipped.x + floatingRect.width <= viewportW - padding) {
                    pos = flipped;
                }
            }
        }

        let x = pos.x;
        let y = pos.y;
        if (options.shift !== false) {
            x = Math.max(
                padding,
                Math.min(
                    x,
                    Math.max(padding, viewportW - floatingRect.width - padding),
                ),
            );
            y = Math.max(
                padding,
                Math.min(
                    y,
                    Math.max(
                        padding,
                        viewportH - floatingRect.height - padding,
                    ),
                ),
            );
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
        positioner.style.transform = `translate3d(${Math.round(finalX)}px, ${Math.round(finalY)}px, 0)`;
        positioner.style.setProperty(
            "--reference-width",
            `${anchorRect.width}px`,
        );
        if (options.sameWidth) {
            positioner.style.minWidth = `${anchorRect.width}px`;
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
                arrow.style.left = `${Math.round(arrowX)}px`;
                arrow.style.top = side === "top" ? "100%" : "";
                arrow.style.bottom = side === "bottom" ? "100%" : "";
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
                arrow.style.top = `${Math.round(arrowY)}px`;
                arrow.style.left = side === "left" ? "100%" : "";
                arrow.style.right = side === "right" ? "100%" : "";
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
