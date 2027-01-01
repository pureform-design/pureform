// A calendar page sliding in from the side the user moved toward, as Material's date pickers
// slide the month's days when the arrows step it: a Web Animation of the page's transform, so
// nothing is written to the element and server rendering and hydration see the markup as it is.
// The timing is the `transform` transition the page's style declares, so the motion tokens retime
// it, and reduced motion, which drops that transition, makes the change at once.

import { transformTiming } from "./slide";

/** The months a date is from year 0, to tell which way a step went. */
export const monthIndex = (year: number, month: number): number =>
    year * 12 + month;

// The slide, height, and size animations running on each element, to stop when another starts.
const running = new WeakMap<Element, Animation>();
const runningHeight = new WeakMap<Element, Animation>();
const runningSize = new WeakMap<Element, Animation>();

export interface ElementSize {
    readonly width: number;
    readonly height: number;
}

/** Animates `element`'s width and/or height from `from` to its current natural layout size over
 *  the `transform` transition its style declares. Stops any in-flight size animation and resumes
 *  from the current visual box. Does nothing under reduced motion or without Web Animations. */
export const animateSize = (
    element: HTMLElement,
    from?: ElementSize,
): ElementSize | undefined => {
    if (typeof element.animate !== "function") return undefined;
    const start = runningSize.has(element)
        ? element.getBoundingClientRect()
        : from;
    runningSize.get(element)?.cancel();
    runningSize.delete(element);
    const to = element.getBoundingClientRect();
    const next: ElementSize | undefined =
        to.width > 0 && to.height > 0
            ? { width: to.width, height: to.height }
            : undefined;
    if (!start || !next) return next;
    const widthChanged = Math.abs(start.width - next.width) > 0.5;
    const heightChanged = Math.abs(start.height - next.height) > 0.5;
    if (!widthChanged && !heightChanged) return next;
    const timing = transformTiming(getComputedStyle(element));
    if (!timing) return next;
    const fromFrame: Keyframe = { overflow: "hidden" };
    const toFrame: Keyframe = { overflow: "hidden" };
    if (widthChanged) {
        fromFrame.width = `${start.width}px`;
        toFrame.width = `${next.width}px`;
    }
    if (heightChanged) {
        fromFrame.height = `${start.height}px`;
        toFrame.height = `${next.height}px`;
    }
    const animation = element.animate([fromFrame, toFrame], {
        ...timing,
        fill: "backwards",
    });
    runningSize.set(element, animation);
    const forget = () => {
        if (runningSize.get(element) === animation) runningSize.delete(element);
    };
    animation.addEventListener("finish", forget);
    animation.addEventListener("cancel", forget);
    return next;
};

/** Slides `element` in from `distance` pixels toward the end (a later page, `1`) or the start
 *  (an earlier one, `-1`) of the line, the ends swapped under right to left, over the `transform`
 *  transition its style declares. When `fromHeight` is given and differs from the new height, the
 *  element's height animates over the same transition so the container resizes smoothly between
 *  months with different week counts. A slide already running is stopped. Does nothing without a
 *  transition or Web Animations. */
export const slidePage = (
    element: HTMLElement,
    direction: 1 | -1,
    distance: number,
    fromHeight?: number,
): number | undefined => {
    if (typeof element.animate !== "function") return undefined;
    const startHeight = runningHeight.has(element)
        ? element.getBoundingClientRect().height
        : fromHeight;
    running.get(element)?.cancel();
    running.delete(element);
    runningHeight.get(element)?.cancel();
    runningHeight.delete(element);
    const toHeight = element.getBoundingClientRect().height;
    const style = getComputedStyle(element);
    const timing = transformTiming(style);
    if (!timing) return toHeight > 0 ? toHeight : undefined;
    const from = distance * direction * (style.direction === "rtl" ? -1 : 1);
    const rest = style.transform === "none" ? "" : style.transform;
    const animation = element.animate(
        [
            { transform: `translateX(${from}px) ${rest}`.trim() },
            { transform: rest || "none" },
        ],
        { ...timing, fill: "backwards" },
    );
    running.set(element, animation);
    const forget = () => {
        if (running.get(element) === animation) running.delete(element);
    };
    animation.addEventListener("finish", forget);
    animation.addEventListener("cancel", forget);

    if (
        startHeight !== undefined &&
        startHeight > 0 &&
        toHeight > 0 &&
        Math.abs(startHeight - toHeight) > 0.5
    ) {
        const heightAnimation = element.animate(
            [
                { height: `${startHeight}px`, overflow: "hidden" },
                { height: `${toHeight}px`, overflow: "hidden" },
            ],
            { ...timing, fill: "backwards" },
        );
        runningHeight.set(element, heightAnimation);
        const forgetHeight = () => {
            if (runningHeight.get(element) === heightAnimation) {
                runningHeight.delete(element);
            }
        };
        heightAnimation.addEventListener("finish", forgetHeight);
        heightAnimation.addEventListener("cancel", forgetHeight);
    }
    return toHeight > 0 ? toHeight : undefined;
};
