// Lightweight floating positioning host driver for @pureform/fsm-web.

import type { PartRegistry } from "@pureform/fsm-core";
import type { Placement, Position, PositionResult } from "@pureform/fsm-host";

function computeCoordinates(
    anchorRect: DOMRect,
    floatingRect: DOMRect,
    placement: Placement,
    offset: number,
    viewportW: number,
    viewportH: number,
    flip: boolean,
    shift: boolean,
): PositionResult {
    const computeFor = (p: Placement) => {
        const [side, align] = p.split("-") as [string, string | undefined];
        let x = anchorRect.left;
        let y = anchorRect.bottom + offset;

        if (side === "top") {
            y = anchorRect.top - floatingRect.height - offset;
        } else if (side === "bottom") {
            y = anchorRect.bottom + offset;
        } else if (side === "left") {
            x = anchorRect.left - floatingRect.width - offset;
            y = anchorRect.top;
        } else if (side === "right") {
            x = anchorRect.right + offset;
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
        } else {
            if (align === "end") {
                y = anchorRect.bottom - floatingRect.height;
            } else if (!align) {
                y =
                    anchorRect.top +
                    (anchorRect.height - floatingRect.height) / 2;
            }
        }

        return { x, y, placement: p };
    };

    let res = computeFor(placement);

    if (flip) {
        const [side, align] = placement.split("-") as [
            string,
            string | undefined,
        ];
        const suffix = align ? `-${align}` : "";
        if (side === "bottom" && res.y + floatingRect.height > viewportH) {
            const flipped = computeFor(`top${suffix}` as Placement);
            if (flipped.y >= 0) res = flipped;
        } else if (side === "top" && res.y < 0) {
            const flipped = computeFor(`bottom${suffix}` as Placement);
            if (flipped.y + floatingRect.height <= viewportH) res = flipped;
        } else if (side === "right" && res.x + floatingRect.width > viewportW) {
            const flipped = computeFor(`left${suffix}` as Placement);
            if (flipped.x >= 0) res = flipped;
        } else if (side === "left" && res.x < 0) {
            const flipped = computeFor(`right${suffix}` as Placement);
            if (flipped.x + floatingRect.width <= viewportW) res = flipped;
        }
    }

    let x = res.x;
    let y = res.y;
    if (shift) {
        x = Math.max(
            0,
            Math.min(x, Math.max(0, viewportW - floatingRect.width)),
        );
        y = Math.max(
            0,
            Math.min(y, Math.max(0, viewportH - floatingRect.height)),
        );
    }

    return {
        x,
        y,
        placement: res.placement,
        anchorWidth: anchorRect.width,
        anchorHeight: anchorRect.height,
    };
}

export function createWebPosition(parts: PartRegistry): Position {
    return {
        track(options) {
            let listenedWin: Window | null = null;

            const attachWindow = (win: Window | null) => {
                if (win === listenedWin) return;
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
            };

            const update = () => {
                const anchor = parts.get<HTMLElement>(options.anchorPart);
                const floating = parts.get<HTMLElement>(options.floatingPart);
                const win =
                    anchor?.ownerDocument.defaultView ??
                    (typeof window !== "undefined" ? window : null);
                attachWindow(win);
                if (!anchor || !floating || !win) return;

                const anchorRect = anchor.getBoundingClientRect();
                const floatingRect = floating.getBoundingClientRect();

                const result = computeCoordinates(
                    anchorRect,
                    floatingRect,
                    options.placement ?? "bottom-start",
                    options.offset ?? 4,
                    win.innerWidth,
                    win.innerHeight,
                    options.flip !== false,
                    options.shift !== false,
                );

                const strategy = options.strategy ?? "fixed";
                let x = result.x;
                let y = result.y;
                if (strategy === "absolute") {
                    const offsetParent =
                        floating.offsetParent as HTMLElement | null;
                    if (offsetParent) {
                        const parentRect = offsetParent.getBoundingClientRect();
                        x =
                            result.x -
                            parentRect.left -
                            offsetParent.clientLeft +
                            offsetParent.scrollLeft;
                        y =
                            result.y -
                            parentRect.top -
                            offsetParent.clientTop +
                            offsetParent.scrollTop;
                    } else {
                        x = result.x + win.scrollX;
                        y = result.y + win.scrollY;
                    }
                }

                floating.style.position = strategy;
                floating.style.left = `${x}px`;
                floating.style.top = `${y}px`;
                if (options.sameWidth) {
                    floating.style.minWidth = `${anchorRect.width}px`;
                }
                floating.dataset.placement = result.placement;

                options.onUpdate?.({ ...result, x, y });
            };

            const unsubAnchor = parts.subscribe(options.anchorPart, update);
            const unsubFloating = parts.subscribe(options.floatingPart, update);

            update();

            return () => {
                unsubAnchor();
                unsubFloating();
                attachWindow(null);
            };
        },
    };
}
