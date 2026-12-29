// The motion of a drilled menu (`submenu="drill"`) moving between levels, for the web bindings'
// ready-made menus. Before the level changes, `menuDrillFrom` notes the content's size and where
// the row the motion starts from has its label; once the new level is drawn, `menuDrillTo`
// animates the content from the old size to its new one and moves the label (FLIP) from where it
// was to its place in the new level, while the other rows fade in. Going in, the pressed item's
// label goes into the submenu's header (the back row); going back, the header's label goes into
// the submenu's item in the level above. The step runs on the theme's spatial spring, read from
// the vars the web writes its parameters to (`menuDrillTiming`), as React Native springs it.
// Under reduced motion nothing moves.

import { sampleSpring } from "@pureform/core";
import { formatLinearEasing } from "@pureform/css-lowering";

import { springFromVars } from "./settle";

/** What a drill step moves from: the content's size, and the moving label's box. */
export interface MenuDrillSnapshot {
    readonly width: number;
    readonly height: number;
    readonly label: DOMRect | undefined;
    /** The row whose label it moves into, by value. */
    readonly to: string;
}

/** The drill motion's timing: a duration and a CSS easing. */
export interface MenuDrillTiming {
    readonly duration: number;
    readonly easing: string;
}

/** The timing without a theme's spring: Material's medium duration and emphasized curve. */
export const MENU_DRILL_TIMING: MenuDrillTiming = {
    duration: 300,
    easing: "cubic-bezier(0.2, 0, 0, 1)",
};

/** The drill step's timing: the spring whose parameters `element` inherits under `spring` (a
 *  spring token's var, `springRoleVar(registry, "spatialDefault")`), sampled into a duration
 *  and a `linear()` curve; `MENU_DRILL_TIMING` when it isn't set. */
export const menuDrillTiming = (
    element: Element | null,
    spring: string | undefined,
): MenuDrillTiming => {
    const found =
        element && spring ? springFromVars(element, spring) : undefined;
    if (!found) return MENU_DRILL_TIMING;
    const sampled = sampleSpring(found);
    return {
        duration: sampled.duration,
        easing: formatLinearEasing(sampled.points),
    };
};

const row = (content: Element, value: string): HTMLElement | null =>
    content.querySelector<HTMLElement>(
        `[data-part="item"][data-value="${CSS.escape(value)}"]`,
    );

const labelOf = (item: Element | null): HTMLElement | null =>
    item?.querySelector<HTMLElement>('[data-pf-part="item-label"]') ?? null;

const reduced = (view: Window | null) =>
    view?.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** Notes what a drill step moves from, before the level changes: `from` is the row whose label
 *  moves (the pressed item, or the back row going out), `to` the row it moves into in the next
 *  level (the back row going in, or the submenu's item going out). */
export const menuDrillFrom = (
    content: HTMLElement | null,
    from: string,
    to: string,
): MenuDrillSnapshot | undefined => {
    if (!content) return undefined;
    const box = content.getBoundingClientRect();
    return {
        width: box.width,
        height: box.height,
        label: labelOf(row(content, from))?.getBoundingClientRect(),
        to,
    };
};

/** Runs a drill step's motion once the new level is drawn; returns its animations (none under
 *  reduced motion). */
export const menuDrillTo = (
    content: HTMLElement | null,
    snapshot: MenuDrillSnapshot | undefined,
    timing: MenuDrillTiming = MENU_DRILL_TIMING,
): Animation[] => {
    if (!content || !snapshot || reduced(content.ownerDocument.defaultView))
        return [];
    const options = { duration: timing.duration, easing: timing.easing };
    const animations: Animation[] = [];
    // Measure target geometry before starting animations so animating `content`'s width never
    // squeezes children or skews the FLIP label delta.
    const box = content.getBoundingClientRect();
    const widthChanged = box.width !== snapshot.width;
    const target = row(content, snapshot.to);
    const label = labelOf(target);
    const labelNow =
        label && snapshot.label ? label.getBoundingClientRect() : undefined;
    const layoutChildren: { element: Element; width: number }[] = [];
    for (const child of content.children) {
        if (!child.matches('[data-part="item"], [data-pf-part="item-group"]'))
            continue;
        layoutChildren.push({
            element: child,
            width: widthChanged ? child.getBoundingClientRect().width : 0,
        });
    }
    if (widthChanged || box.height !== snapshot.height) {
        animations.push(
            content.animate(
                [
                    {
                        width: `${snapshot.width}px`,
                        height: `${snapshot.height}px`,
                        overflow: "hidden",
                    },
                    {
                        width: `${box.width}px`,
                        height: `${box.height}px`,
                        overflow: "hidden",
                    },
                ],
                options,
            ),
        );
    }
    if (label && snapshot.label && labelNow) {
        const dx = snapshot.label.left - labelNow.left;
        const dy = snapshot.label.top - labelNow.top;
        if (dx !== 0 || dy !== 0) {
            animations.push(
                label.animate(
                    [
                        { transform: `translate(${dx}px, ${dy}px)` },
                        { transform: "translate(0px, 0px)" },
                    ],
                    options,
                ),
            );
        }
    }
    // Pin direct children to their target width while `content`'s width animates so text doesn't
    // re-wrap or shift as the menu grows/shrinks, and fade the non-target rows and groups in.
    for (const { element, width } of layoutChildren) {
        const lock =
            widthChanged && width > 0
                ? {
                      width: `${width}px`,
                      minWidth: `${width}px`,
                      boxSizing: "border-box",
                  }
                : undefined;
        if (element === target) {
            if (lock) animations.push(element.animate([lock, lock], options));
            continue;
        }
        animations.push(
            element.animate(
                lock
                    ? [
                          { opacity: 0, ...lock },
                          { opacity: 1, ...lock },
                      ]
                    : [{ opacity: 0 }, { opacity: 1 }],
                options,
            ),
        );
    }
    return animations;
};
