// Material 3 press ripples.
//
// A press grows a ripple from the press point toward the center of the surface and holds it
// while the pointer stays down. Release fades it out, but never before a minimum press time,
// so a quick tap still shows most of the ripple. Touch presses wait briefly so a scroll does not
// ripple, and a keyboard click ripples from the center. The timing comes from the ripple
// layer's transition, so motion tokens drive it, and falls back to Material's ripple timing.
//
// Two variants share that press handling and differ only in how a ripple is drawn:
// - `ink-well`: Material's reference ripple, a soft-edged circle animated with CSS transforms.
// - `ink-sparkle`: Material's sparkle ripple (Flutter's `InkSparkle`), drawn on a canvas as a
//   faint fill with a shimmering ring of sparkles that expands with it and thins out as the
//   ripple reaches full size.

import {
    DEFAULT_RIPPLE_TIMING as SEMANTIC_RIPPLE_TIMING,
    TOUCH_DELAY_MS,
    rippleGeometry,
    ripplePress,
} from "./ripple-core";
import type {
    Point,
    RippleGeometry,
    RippleHandle,
    RippleTiming as SharedRippleTiming,
} from "./ripple-core";

/** Browser ripple timing carries the grow curve in CSS notation. */
export type RippleTiming<Curve = string> = SharedRippleTiming<Curve>;

/** Material's browser ripple timing, for a surface that declares none. */
export const DEFAULT_RIPPLE_TIMING: RippleTiming = {
    ...SEMANTIC_RIPPLE_TIMING,
    easing: `cubic-bezier(${SEMANTIC_RIPPLE_TIMING.easing.join(", ")})`,
};

// Split a computed list on top-level commas, keeping `cubic-bezier(a, b, c, d)` whole.
const splitList = (value: string): string[] => {
    const parts: string[] = [];
    let depth = 0;
    let current = "";
    for (const char of value) {
        if (char === "(") depth++;
        if (char === ")") depth--;
        if (char === "," && depth === 0) {
            parts.push(current.trim());
            current = "";
        } else {
            current += char;
        }
    }
    if (current.trim()) parts.push(current.trim());
    return parts;
};

const toMs = (value: string | undefined): number | undefined => {
    if (!value) return undefined;
    const n = Number.parseFloat(value);
    if (Number.isNaN(n)) return undefined;
    return value.endsWith("ms") ? n : n * 1000;
};

/** Read the timing a ripple layer declares through its transition: the `transform` entry
 *  times the grow and the `opacity` entry the fade. Missing entries keep `fallback`. */
export function readRippleTiming(
    style: Pick<
        CSSStyleDeclaration,
        "transitionProperty" | "transitionDuration" | "transitionTimingFunction"
    >,
    fallback: RippleTiming = DEFAULT_RIPPLE_TIMING,
): RippleTiming {
    const properties = splitList(style.transitionProperty);
    const durations = splitList(style.transitionDuration);
    const easings = splitList(style.transitionTimingFunction);
    // CSS repeats a shorter list to match the property count.
    const at = (list: string[], i: number) => list[i % list.length];
    const grow = properties.indexOf("transform");
    const fade = properties.indexOf("opacity");
    const ms = (i: number) => (i < 0 ? undefined : toMs(at(durations, i)));
    return {
        grow: ms(grow) || fallback.grow,
        fade: ms(fade) || fallback.fade,
        easing: (grow < 0 ? undefined : at(easings, grow)) || fallback.easing,
    };
}

type CssClasses = { [key: string]: boolean } | string | string[];

export type RippleVariant = "ink-well" | "ink-sparkle";

export type SparkleOptions = {
    /** Opacity of the fill behind the sparkles. Default `0.1`, the pressed state opacity. */
    fillOpacity?: number;
    /** Peak opacity of a sparkle. Default `0.3`. */
    sparkleOpacity?: number;
    /** Sparkles per pixel of the ring they ride, drawn fresh each frame. Default `0.2`. */
    density?: number;
};

export type RippleOptions = {
    /** How the ripple is drawn. Default `"ink-well"`. */
    variant?: RippleVariant;
    /** Classes for each ripple element, usually the preset's ripple slot class. */
    class?: CssClasses;
    /** The ripple color. Default: the ink well takes it from its class, and the sparkle uses
     *  the layer's text color. */
    color?: string;
    /** Element to use for each ink-well ripple. Default: a new `span`. */
    createElement?: () => HTMLElement;
    /** Style each decorative ink element before the renderer applies its geometry. */
    decorateElement?: (element: HTMLElement) => void;
    /** Find the layer the ripples are drawn in. Default: the `[data-ripple-layer]` child. */
    getRippleLayer?: (container: HTMLElement) => HTMLElement | null;
    /** Always grow from the center, as icon buttons do. */
    centerOrigin?: boolean;
    /** Skip ripples, for example while the control is disabled. A disabled form control is
     *  skipped without this. */
    disabled?: boolean | (() => boolean);
    /** Let an ancestor surface ripple for the same press too. By default the innermost
     *  surface claims the press. */
    allowPropagation?: boolean;
    /** Fixed timing. Default: read from the layer's transition (the preset's ripple layer
     *  declares the motion tokens there), falling back to Material's ripple timing. */
    timing?: Partial<RippleTiming>;
    /** Skip ripples when the user prefers reduced motion; the pressed state layer still
     *  shows the press. Default `true`. */
    respectReducedMotion?: boolean;
    /** Tuning for the `ink-sparkle` variant. */
    sparkle?: SparkleOptions;
};

function normalizeClass(cls: CssClasses): string[] {
    if (typeof cls === "string") return cls.split(" ").filter(Boolean);
    if (Array.isArray(cls)) return cls;
    return Object.keys(cls).filter((key) => cls[key]);
}

// Events already claimed by an inner surface, so nested surfaces ripple once per press.
const claimed = new WeakSet<Event>();

function claim(e: Event, allowPropagation: boolean): boolean {
    if (claimed.has(e)) return false;
    if (!allowPropagation) claimed.add(e);
    return true;
}

function isDisabled(container: HTMLElement, options: RippleOptions) {
    const disabled =
        typeof options.disabled === "function"
            ? options.disabled()
            : options.disabled;
    return (
        disabled === true ||
        container.matches(":disabled, [aria-disabled='true']")
    );
}

type Renderer = (
    layer: HTMLElement,
    geometry: RippleGeometry,
    timing: RippleTiming,
    options: RippleOptions,
) => RippleHandle;

const inkWell: Renderer = (
    layer,
    { size, scale, start, end },
    timing,
    options,
) => {
    const element = options.createElement?.() ?? document.createElement("span");
    options.decorateElement?.(element);
    element.dataset.ripple = "";
    if (options.class) element.classList.add(...normalizeClass(options.class));
    if (options.color) element.style.backgroundColor = options.color;
    element.style.width = `${size}px`;
    element.style.height = `${size}px`;
    layer.appendChild(element);

    element.animate(
        [
            { transform: `translate(${start.x}px, ${start.y}px) scale(1)` },
            {
                transform: `translate(${end.x}px, ${end.y}px) scale(${scale})`,
            },
        ],
        { duration: timing.grow, easing: timing.easing, fill: "forwards" },
    );

    return {
        release(delay) {
            const fade = element.animate([{ opacity: 1 }, { opacity: 0 }], {
                duration: timing.fade,
                delay,
                easing: "linear",
                fill: "forwards",
            });
            fade.finished.then(
                () => element.remove(),
                () => element.remove(),
            );
        },
    };
};

// The standard easing's deceleration, close enough for a per-frame canvas progress.
const decelerate = (t: number) => 1 - (1 - t) ** 3;

// Sparkles ride an expanding ring, are scattered around it by a fraction of its radius, and
// leave a short trail of fading earlier frames. The defaults keep them faint, as Material does.
const SPARKLE_RING = 0.77;
const SPARKLE_SCATTER = 1 / 6;
const SPARKLE_MAX = 2048;
const SPARKLE_TRAIL = [1, 0.5, 0.2];

const inkSparkle: Renderer = (
    layer,
    { size, scale, start, end },
    timing,
    options,
) => {
    const {
        fillOpacity = 0.1,
        sparkleOpacity = 0.3,
        density = 0.2,
    } = options.sparkle ?? {};
    const { width, height } = layer.getBoundingClientRect();
    const dpr = globalThis.devicePixelRatio || 1;

    const canvas = document.createElement("canvas");
    options.decorateElement?.(canvas);
    canvas.dataset.ripple = "";
    if (options.class) canvas.classList.add(...normalizeClass(options.class));
    // The class may paint the ink-well gradient; the canvas draws its own.
    canvas.style.backgroundImage = "none";
    canvas.style.borderRadius = "0";
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    canvas.width = Math.ceil(width * dpr);
    canvas.height = Math.ceil(height * dpr);
    layer.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    if (!ctx) return { release: () => canvas.remove() };
    ctx.scale(dpr, dpr);
    const color = options.color ?? getComputedStyle(layer).color;

    const startCenter = { x: start.x + size / 2, y: start.y + size / 2 };
    const endCenter = { x: end.x + size / 2, y: end.y + size / 2 };
    const startRadius = size / 2;
    const endRadius = (size * scale) / 2;
    // From the center, the ring has to reach the far corners to sweep the whole surface.
    const ringReach = Math.hypot(width, height) / 2 / SPARKLE_RING;

    // One preallocated buffer per trail frame, reused round-robin so drawing allocates
    // nothing per frame.
    const trail = SPARKLE_TRAIL.map(() => ({
        xs: new Float32Array(SPARKLE_MAX),
        ys: new Float32Array(SPARKLE_MAX),
        count: 0,
        alpha: 0,
    }));
    let head = 0;

    const began = performance.now();
    let fadeFrom: number | undefined;
    let frame = 0;

    const draw = (now: number) => {
        // A frame's timestamp can predate the press slightly, so clamp the progress at 0.
        const t = Math.min(Math.max((now - began) / timing.grow, 0), 1);
        const p = decelerate(t);
        const cx = startCenter.x + (endCenter.x - startCenter.x) * p;
        const cy = startCenter.y + (endCenter.y - startCenter.y) * p;
        const radius = startRadius + (endRadius - startRadius) * p;
        const fade =
            fadeFrom === undefined
                ? 1
                : 1 - Math.min(Math.max((now - fadeFrom) / timing.fade, 0), 1);

        ctx.clearRect(0, 0, width, height);

        // The fill: solid inside, softening toward the edge like the ink well.
        const fill = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
        fill.addColorStop(0, color);
        fill.addColorStop(Math.max(1 - 70 / radius, 0.65), color);
        fill.addColorStop(1, "transparent");
        ctx.globalAlpha = fillOpacity * fade;
        ctx.fillStyle = fill;
        ctx.fillRect(0, 0, width, height);

        // A fresh set of sparkles each frame, so they shimmer rather than sit still. They thin
        // out as the ripple reaches full size, so a held press settles into the plain fill.
        // The ring grows at a steady pace to just cover the surface, so a small control sees
        // the whole sweep instead of a ring that leaves it within a few frames.
        const ring = Math.max(ringReach * t, startRadius) * SPARKLE_RING;
        const scatter = ring * SPARKLE_SCATTER;
        const current = trail[head];
        if (current) {
            current.count =
                t < 1
                    ? Math.min(
                          Math.round(2 * Math.PI * ring * density),
                          SPARKLE_MAX,
                      )
                    : 0;
            for (let i = 0; i < current.count; i++) {
                const angle = Math.random() * Math.PI * 2;
                const r = ring + (Math.random() - Math.random()) * scatter;
                current.xs[i] = cx + Math.cos(angle) * r;
                current.ys[i] = cy + Math.sin(angle) * r;
            }
            const noise = (Math.random() - Math.random()) * 0.15;
            current.alpha = Math.min(Math.max(1 - t + noise, 0), 1);
        }

        ctx.fillStyle = color;
        for (let age = 0; age < trail.length; age++) {
            const set = trail[(head - age + trail.length) % trail.length];
            const alpha =
                (set?.alpha ?? 0) *
                (SPARKLE_TRAIL[age] ?? 0) *
                sparkleOpacity *
                fade;
            if (!set || alpha <= 0.01) continue;
            ctx.globalAlpha = alpha;
            for (let i = 0; i < set.count; i++) {
                ctx.fillRect(set.xs[i] ?? 0, set.ys[i] ?? 0, 1, 1);
            }
        }
        head = (head + 1) % trail.length;

        if (fade > 0) frame = requestAnimationFrame(draw);
        else canvas.remove();
    };
    frame = requestAnimationFrame(draw);

    return {
        release(delay) {
            if (fadeFrom !== undefined) return;
            fadeFrom = performance.now() + delay;
            // A detached layer stops drawing; make sure the canvas still goes away.
            setTimeout(
                () => {
                    cancelAnimationFrame(frame);
                    canvas.remove();
                },
                delay + timing.fade + 100,
            );
        },
    };
};

const RENDERERS: Record<RippleVariant, Renderer> = {
    "ink-well": inkWell,
    "ink-sparkle": inkSparkle,
};

/** One surface's ripples, driven by its presses rather than by events: what `ripple()` runs
 *  over a surface's pointer events, and what an indication runs over an interaction source. */
export interface RippleController {
    /** A press at `origin`, in viewport coordinates, or from the center (a key). A touch press
     *  waits briefly, so a scroll that starts there cancels it first. A new press releases the
     *  ripple before it. */
    press(origin: Point | "center", touch?: boolean): void;
    /** The press ended: the ripple fades once it has shown long enough. A touch released inside
     *  the delay still gets its full ripple, from `origin` when given. */
    release(origin?: Point): void;
    /** The press was cancelled, such as by a scroll: a waiting touch never ripples, and a drawn
     *  ripple fades. */
    cancel(): void;
}

/** Draws Material press ripples in the layer `layerOf()` returns, from presses its caller
 *  reports. It reads `options` at each press, so getters on it can change between presses. */
export function createRipple(
    layerOf: () => HTMLElement | null | undefined,
    options: RippleOptions = {},
): RippleController {
    const press = ripplePress(() => performance.now());
    let touchTimer: ReturnType<typeof setTimeout> | undefined;
    let waiting: Point | "center" | undefined;

    function begin(origin: Point | "center") {
        const layer = layerOf();
        if (!layer) return;
        end();
        if (
            typeof options.disabled === "function"
                ? options.disabled()
                : options.disabled
        ) {
            return;
        }
        if (
            options.respectReducedMotion !== false &&
            globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches
        ) {
            return;
        }

        const rect = layer.getBoundingClientRect();
        const geometry = rippleGeometry(
            rect,
            origin === "center" || options.centerOrigin
                ? { x: rect.width / 2, y: rect.height / 2 }
                : { x: origin.x - rect.left, y: origin.y - rect.top },
        );
        const render = RENDERERS[options.variant ?? "ink-well"];
        const timing = {
            ...readRippleTiming(getComputedStyle(layer)),
            ...options.timing,
        };
        press.begin(render(layer, geometry, timing, options), timing);
    }

    function stopWaiting() {
        clearTimeout(touchTimer);
        touchTimer = undefined;
        waiting = undefined;
    }

    function end() {
        stopWaiting();
        press.end();
    }

    return {
        press(origin, touch = false) {
            if (!touch) {
                begin(origin);
                return;
            }
            // Wait so a scroll that starts here cancels the press first.
            stopWaiting();
            waiting = origin;
            touchTimer = setTimeout(() => begin(origin), TOUCH_DELAY_MS);
        },
        release(origin) {
            if (waiting !== undefined) {
                const from = origin ?? waiting;
                stopWaiting();
                begin(from);
            }
            end();
        },
        cancel: end,
    };
}

/** Attach Material press ripples to `container`. Returns a function that detaches them. */
export function ripple(container: HTMLElement, options: RippleOptions = {}) {
    const controller = createRipple(
        () =>
            options.getRippleLayer?.(container) ??
            container.querySelector<HTMLElement>("[data-ripple-layer]"),
        options,
    );

    function onPointerDown(e: PointerEvent) {
        if (e.button !== 0 || isDisabled(container, options)) return;
        if (!claim(e, options.allowPropagation ?? false)) return;
        controller.press(
            { x: e.clientX, y: e.clientY },
            e.pointerType === "touch",
        );
    }

    function onPointerUp(e: PointerEvent) {
        controller.release({ x: e.clientX, y: e.clientY });
    }

    function onCancel() {
        controller.cancel();
    }

    // A click with no pointer behind it (Enter or Space) ripples from the center.
    function onClick(e: MouseEvent) {
        if (e.detail !== 0 || isDisabled(container, options)) return;
        if (!claim(e, options.allowPropagation ?? false)) return;
        controller.press("center");
        controller.release();
    }

    const listeners: [string, EventListener][] = [
        ["pointerdown", onPointerDown as EventListener],
        ["pointerup", onPointerUp as EventListener],
        ["pointerleave", onCancel],
        ["pointercancel", onCancel],
        ["click", onClick as EventListener],
    ];
    for (const [type, listener] of listeners) {
        container.addEventListener(type, listener);
    }

    return () => {
        for (const [type, listener] of listeners) {
            container.removeEventListener(type, listener);
        }
        onCancel();
    };
}
