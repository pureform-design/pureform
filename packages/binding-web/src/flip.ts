// Shared web FLIP & container-transform lifecycle helpers for React Web and Solid Web.
// Reads the active theme's spring role from CSS custom properties (`springFromVars`) and drives
// GPU-composited `transform`/`opacity` animations through `@pureform/animate-web`.

import {
    measureRect,
    runContainerTransform,
    runFlip,
} from "@pureform/animate-web";
import type { FlipAnchor, FlipHandle, Rect } from "@pureform/animate-web";
import type { SpringNode } from "@pureform/core/ast";
import type { WebRegistry } from "@pureform/styling-web";

import { springFromVars, springRoleVar } from "./settle";

/** M3 Expressive default spring parameters used as fallback when no CSS var is bound yet. */
const FALLBACK_SPRINGS: Record<string, SpringNode> = {
    spatialFast: { type: "spring", stiffness: 1400, damping: 0.9, mass: 1 },
    spatialDefault: { type: "spring", stiffness: 700, damping: 0.9, mass: 1 },
    spatialSlow: { type: "spring", stiffness: 300, damping: 0.9, mass: 1 },
    effectsFast: { type: "spring", stiffness: 3800, damping: 1, mass: 1 },
    effectsDefault: { type: "spring", stiffness: 1600, damping: 1, mass: 1 },
    effectsSlow: { type: "spring", stiffness: 800, damping: 1, mass: 1 },
};

export type SpringRoleName =
    | "spatialFast"
    | "spatialDefault"
    | "spatialSlow"
    | "effectsFast"
    | "effectsDefault"
    | "effectsSlow";

/** Resolve a theme spring role from CSS custom properties on `element`, falling back to M3
 *  Expressive defaults when the registry or custom property is absent. */
export const resolveThemeSpring = (
    element: Element,
    registry: Pick<WebRegistry, "vars"> | undefined,
    role: SpringRoleName = "spatialDefault",
): SpringNode => {
    const varName = springRoleVar(registry, role);
    const fromCss = varName ? springFromVars(element, varName) : undefined;
    return (
        fromCss ?? FALLBACK_SPRINGS[role] ?? FALLBACK_SPRINGS.spatialDefault!
    );
};

export interface FlipTrackerOptions {
    readonly registry?: Pick<WebRegistry, "vars"> | undefined;
    readonly role?: SpringRoleName;
    readonly anchor?: FlipAnchor;
    readonly reducedMotion?: boolean;
    readonly fade?: boolean;
}

export interface FlipTracker {
    /** Snapshot `element`'s current visual rect right before a state/variant layout change. */
    readonly capture: (element: Element | null | undefined) => Rect | null;
    /** Play the FLIP animation from the last captured rect to `element`'s new layout rect. */
    readonly play: (
        element: HTMLElement | null | undefined,
        overrides?: Partial<FlipTrackerOptions>,
    ) => FlipHandle | null;
    /** Cancel any active animation and discard the captured rect. */
    readonly reset: () => void;
}

interface Transform2d {
    readonly sx: number;
    readonly sy: number;
    readonly tx: number;
    readonly ty: number;
}

const parseTransform2d = (value: string | undefined): Transform2d | null => {
    if (!value || value === "none") return null;
    const m2 = /^matrix\(([^)]+)\)$/.exec(value.trim());
    if (m2) {
        const parts = m2[1]!.split(",").map((s) => Number(s.trim()));
        if (parts.length === 6 && parts.every(Number.isFinite)) {
            return {
                sx: parts[0]!,
                sy: parts[3]!,
                tx: parts[4]!,
                ty: parts[5]!,
            };
        }
    }
    const m3 = /^matrix3d\(([^)]+)\)$/.exec(value.trim());
    if (m3) {
        const parts = m3[1]!.split(",").map((s) => Number(s.trim()));
        if (parts.length === 16 && parts.every(Number.isFinite)) {
            return {
                sx: parts[0]!,
                sy: parts[5]!,
                tx: parts[12]!,
                ty: parts[13]!,
            };
        }
    }
    return null;
};

const readActiveTransform = (element: Element): Transform2d | null => {
    const view = element.ownerDocument?.defaultView ?? globalThis;
    if (typeof view.getComputedStyle === "function") {
        try {
            const parsed = parseTransform2d(
                view.getComputedStyle(element).transform,
            );
            if (parsed) return parsed;
        } catch {
            // Non-DOM mock elements in unit tests may throw in getComputedStyle.
        }
    }
    const inline = (element as Partial<HTMLElement>).style?.transform;
    return parseTransform2d(inline);
};

const applyTransformToRect = (
    rect: Rect,
    t: Transform2d,
    anchor: FlipAnchor,
): Rect => {
    const width = rect.width * t.sx;
    const height = rect.height * t.sy;
    if (anchor === "top-left") {
        return { x: rect.x + t.tx, y: rect.y + t.ty, width, height };
    }
    return {
        x: rect.x + rect.width / 2 + t.tx - width / 2,
        y: rect.y + rect.height / 2 + t.ty - height / 2,
        width,
        height,
    };
};

const readScrollOffset = (
    element: Element,
): { readonly x: number; readonly y: number } => {
    const fixed =
        typeof Element !== "undefined" &&
        element instanceof Element &&
        typeof getComputedStyle === "function" &&
        getComputedStyle(element).position === "fixed";
    const doc =
        element.ownerDocument ??
        (typeof document !== "undefined" ? document : null);
    const win =
        doc?.defaultView ?? (typeof window !== "undefined" ? window : null);
    let x = fixed || !win ? 0 : win.scrollX;
    let y = fixed || !win ? 0 : win.scrollY;
    if (!fixed) {
        const scrollingElement = doc?.scrollingElement ?? null;
        const documentElement = doc?.documentElement ?? null;
        let node = element.parentElement;
        while (node) {
            if (node !== scrollingElement && node !== documentElement) {
                x += node.scrollLeft;
                y += node.scrollTop;
            }
            node = node.parentElement;
        }
    }
    return { x, y };
};

/** Stateful FLIP tracker for container bounds changes (e.g. `NavigationRail`, `ButtonGroup`,
 *  extended `Fab`). Shared by React Web and Solid Web bindings. */
export const createFlipTracker = (
    defaults: FlipTrackerOptions = {},
): FlipTracker => {
    let lastRect: Rect | null = null;
    let lastScroll: { readonly x: number; readonly y: number } | null = null;
    let active: FlipHandle | null = null;
    let activeAnchor: FlipAnchor = defaults.anchor ?? "center";
    let running = false;

    return {
        capture(element) {
            if (!element) {
                lastRect = null;
                lastScroll = null;
                return null;
            }
            lastRect = measureRect(element);
            lastScroll = readScrollOffset(element);
            return lastRect;
        },
        play(element, overrides) {
            if (!element || !lastRect) return null;
            const currentScroll = readScrollOffset(element);
            const prevRect: Rect = lastScroll
                ? {
                      x: lastRect.x - (currentScroll.x - lastScroll.x),
                      y: lastRect.y - (currentScroll.y - lastScroll.y),
                      width: lastRect.width,
                      height: lastRect.height,
                  }
                : lastRect;
            // Reconstruct the pre-layout-change visual rect from the scroll-adjusted previous
            // resting geometry and the running animation's current transform, instead of measuring
            // the already mutated layout combined with the previous animation's transform.
            let from = prevRect;
            if (running) {
                const currentTransform = readActiveTransform(element);
                if (currentTransform) {
                    from = applyTransformToRect(
                        prevRect,
                        currentTransform,
                        activeAnchor,
                    );
                }
            }
            active?.cancel();
            running = false;
            lastRect = measureRect(element);
            lastScroll = currentScroll;
            const opts = { ...defaults, ...overrides };
            const anchor = opts.anchor ?? "center";
            const spring = resolveThemeSpring(
                element,
                opts.registry,
                opts.role ?? "spatialDefault",
            );
            const handle = runFlip(element, from, {
                spring,
                ...(opts.anchor === undefined ? {} : { anchor: opts.anchor }),
                ...(opts.reducedMotion === undefined
                    ? {}
                    : { reducedMotion: opts.reducedMotion }),
                ...(opts.fade === undefined ? {} : { fade: opts.fade }),
            });
            active = handle;
            activeAnchor = anchor;
            running = !handle.delta.isIdentity;
            void handle.finished.then(() => {
                if (active === handle) running = false;
            });
            return handle;
        },
        reset() {
            active?.cancel();
            active = null;
            running = false;
            lastRect = null;
            lastScroll = null;
        },
    };
};

export interface WebContainerTransformOptions {
    /** Source rect (e.g. from a `SearchBar` or `Fab` trigger) captured before opening. */
    readonly from: Rect;
    /** Newly opened destination container element. */
    readonly target: HTMLElement;
    /** Optional inner content element to counter-scale while the container morphs. */
    readonly content?: HTMLElement | null;
    readonly registry?: Pick<WebRegistry, "vars"> | undefined;
    readonly role?: SpringRoleName;
    readonly anchor?: FlipAnchor;
    readonly reducedMotion?: boolean;
    readonly fade?: boolean;
}

/** Run an M3 Expressive GPU-composited container transform on the web using the active theme's
 *  spatial spring role. */
export const playContainerTransform = (
    options: WebContainerTransformOptions,
): FlipHandle => {
    const spring = resolveThemeSpring(
        options.target,
        options.registry,
        options.role ?? "spatialDefault",
    );
    return runContainerTransform({
        from: options.from,
        target: options.target,
        ...(options.content === undefined ? {} : { content: options.content }),
        spring,
        ...(options.anchor === undefined ? {} : { anchor: options.anchor }),
        ...(options.reducedMotion === undefined
            ? {}
            : { reducedMotion: options.reducedMotion }),
        fade: options.fade ?? true,
    });
};
