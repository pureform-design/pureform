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
    fitViewport: boolean,
    sameWidth: boolean,
    overflowPadding?: number,
): PositionResult {
    const padding = overflowPadding ?? (fitViewport ? 8 : 0);
    const floatingWidth = sameWidth
        ? Math.max(floatingRect.width, anchorRect.width)
        : floatingRect.width;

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
                        viewportH - (anchorRect.bottom + offset) - padding,
                    ),
                ),
            };
        }
        if (side === "top") {
            return {
                availableWidth: maxViewportW,
                availableHeight: Math.min(
                    maxViewportH,
                    Math.max(0, anchorRect.top - offset - padding),
                ),
            };
        }
        if (side === "right") {
            return {
                availableWidth: Math.min(
                    maxViewportW,
                    Math.max(
                        0,
                        viewportW - (anchorRect.right + offset) - padding,
                    ),
                ),
                availableHeight: maxViewportH,
            };
        }
        return {
            availableWidth: Math.min(
                maxViewportW,
                Math.max(0, anchorRect.left - offset - padding),
            ),
            availableHeight: maxViewportH,
        };
    };

    const computeFor = (p: Placement) => {
        const [side, align] = p.split("-") as [string, string | undefined];
        let x = anchorRect.left;
        let y = anchorRect.bottom + offset;

        if (side === "top") {
            y = anchorRect.top - floatingRect.height - offset;
        } else if (side === "bottom") {
            y = anchorRect.bottom + offset;
        } else if (side === "left") {
            x = anchorRect.left - floatingWidth - offset;
            y = anchorRect.top;
        } else if (side === "right") {
            x = anchorRect.right + offset;
            y = anchorRect.top;
        }

        if (side === "top" || side === "bottom") {
            if (align === "end") {
                x = anchorRect.right - floatingWidth;
            } else if (!align) {
                x = anchorRect.left + (anchorRect.width - floatingWidth) / 2;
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
        if (
            side === "bottom" &&
            res.y + floatingRect.height > viewportH - padding
        ) {
            const flipped = computeFor(`top${suffix}` as Placement);
            if (
                flipped.y >= padding ||
                (fitViewport &&
                    availableFor(flipped.placement).availableHeight >
                        availableFor(res.placement).availableHeight)
            ) {
                res = flipped;
            }
        } else if (side === "top" && res.y < padding) {
            const flipped = computeFor(`bottom${suffix}` as Placement);
            if (
                flipped.y + floatingRect.height <= viewportH - padding ||
                (fitViewport &&
                    availableFor(flipped.placement).availableHeight >
                        availableFor(res.placement).availableHeight)
            ) {
                res = flipped;
            }
        } else if (
            side === "right" &&
            res.x + floatingWidth > viewportW - padding
        ) {
            const flipped = computeFor(`left${suffix}` as Placement);
            if (
                flipped.x >= padding ||
                (fitViewport &&
                    availableFor(flipped.placement).availableWidth >
                        availableFor(res.placement).availableWidth)
            ) {
                res = flipped;
            }
        } else if (side === "left" && res.x < padding) {
            const flipped = computeFor(`right${suffix}` as Placement);
            if (
                flipped.x + floatingWidth <= viewportW - padding ||
                (fitViewport &&
                    availableFor(flipped.placement).availableWidth >
                        availableFor(res.placement).availableWidth)
            ) {
                res = flipped;
            }
        }
    }

    const { availableWidth, availableHeight } = availableFor(res.placement);
    const effectiveWidth = fitViewport
        ? Math.min(floatingWidth, availableWidth)
        : floatingWidth;
    const effectiveHeight = fitViewport
        ? Math.min(floatingRect.height, availableHeight)
        : floatingRect.height;

    let x = res.x;
    let y = res.y;
    if (fitViewport) {
        const finalSide = res.placement.split("-")[0]!;
        if (finalSide === "top" && floatingRect.height > availableHeight) {
            y = anchorRect.top - offset - effectiveHeight;
        } else if (finalSide === "left" && floatingWidth > availableWidth) {
            x = anchorRect.left - offset - effectiveWidth;
        }
    }

    if (shift) {
        if (effectiveWidth <= viewportW - 2 * padding) {
            x = Math.max(
                padding,
                Math.min(x, viewportW - effectiveWidth - padding),
            );
        } else {
            x = Math.max(
                Math.min(0, viewportW - effectiveWidth),
                Math.min(x, Math.max(0, viewportW - effectiveWidth)),
            );
        }
        if (effectiveHeight <= viewportH - 2 * padding) {
            y = Math.max(
                padding,
                Math.min(y, viewportH - effectiveHeight - padding),
            );
        } else {
            y = Math.max(
                Math.min(0, viewportH - effectiveHeight),
                Math.min(y, Math.max(0, viewportH - effectiveHeight)),
            );
        }
    }

    return {
        x,
        y,
        placement: res.placement,
        anchorWidth: anchorRect.width,
        anchorHeight: anchorRect.height,
        availableWidth,
        availableHeight,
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

            let sizedFloating: HTMLElement | null = null;
            let savedWidth = "";
            let savedMinWidth = "";
            let savedSameWidth = "";

            const restoreSizing = () => {
                if (!sizedFloating) return;
                sizedFloating.style.width = savedWidth;
                sizedFloating.style.minWidth = savedMinWidth;
                if (savedSameWidth) {
                    sizedFloating.style.setProperty(
                        "--pf-same-width",
                        savedSameWidth,
                    );
                } else {
                    sizedFloating.style.removeProperty("--pf-same-width");
                }
                sizedFloating = null;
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
                floating.style.setProperty(
                    "--reference-width",
                    `${anchorRect.width}px`,
                );
                if (options.sameWidth) {
                    if (sizedFloating !== floating) {
                        restoreSizing();
                        sizedFloating = floating;
                        savedWidth = floating.style.width;
                        savedMinWidth = floating.style.minWidth;
                        savedSameWidth =
                            floating.style.getPropertyValue("--pf-same-width");
                    }
                    floating.style.minWidth = `${anchorRect.width}px`;
                    floating.style.width = `${anchorRect.width}px`;
                    floating.style.setProperty(
                        "--pf-same-width",
                        `${anchorRect.width}px`,
                    );
                } else {
                    restoreSizing();
                    floating.style.removeProperty("--pf-same-width");
                }

                const strategy = options.strategy ?? "fixed";
                const applyResult = (
                    rect: DOMRect,
                ): { result: PositionResult; x: number; y: number } => {
                    const result = computeCoordinates(
                        anchorRect,
                        rect,
                        options.placement ?? "bottom-start",
                        options.offset ?? 4,
                        win.innerWidth,
                        win.innerHeight,
                        options.flip !== false,
                        options.shift !== false,
                        options.fitViewport === true,
                        options.sameWidth === true,
                        options.overflowPadding,
                    );

                    let x = result.x;
                    let y = result.y;
                    if (strategy === "absolute") {
                        const offsetParent =
                            floating.offsetParent as HTMLElement | null;
                        if (offsetParent) {
                            const parentRect =
                                offsetParent.getBoundingClientRect();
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
                    if (
                        options.sameWidth &&
                        options.fitViewport &&
                        result.availableWidth !== undefined
                    ) {
                        const sameW = Math.min(
                            anchorRect.width,
                            result.availableWidth,
                        );
                        floating.style.minWidth = `${sameW}px`;
                        floating.style.width = `${sameW}px`;
                        floating.style.setProperty(
                            "--pf-same-width",
                            `${sameW}px`,
                        );
                    }
                    if (options.fitViewport) {
                        floating.style.setProperty(
                            "--available-width",
                            `${result.availableWidth}px`,
                        );
                        floating.style.setProperty(
                            "--available-height",
                            `${result.availableHeight}px`,
                        );
                    } else {
                        floating.style.removeProperty("--available-width");
                        floating.style.removeProperty("--available-height");
                    }
                    floating.dataset.placement = result.placement;
                    return { result, x, y };
                };

                const floatingRect = floating.getBoundingClientRect();
                let applied = applyResult(floatingRect);
                if (options.fitViewport) {
                    const nextRect = floating.getBoundingClientRect();
                    if (
                        Math.abs(nextRect.width - floatingRect.width) > 0.5 ||
                        Math.abs(nextRect.height - floatingRect.height) > 0.5
                    ) {
                        applied = applyResult(nextRect);
                    }
                }

                options.onUpdate?.({
                    ...applied.result,
                    x: applied.x,
                    y: applied.y,
                });
            };

            const unsubAnchor = parts.subscribe(options.anchorPart, update);
            const unsubFloating = parts.subscribe(options.floatingPart, update);

            update();

            return () => {
                unsubAnchor();
                unsubFloating();
                attachWindow(null);
                restoreSizing();
            };
        },
    };
}
