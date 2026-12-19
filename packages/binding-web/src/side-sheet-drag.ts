// Dragging a side sheet toward its edge, as MDC-Android's `SideSheetBehavior` lets a sheet be
// dragged sideways and dismissed by sliding it off the screen: a touch or a pen dragging mostly
// sideways anywhere on the sheet moves it (never in past open), and where it's let go, with how
// fast, picks whether it goes or settles back (`sideSheetRelease`). Leaving, it goes from where the
// drag let go of it; settling, it starts at the drag's speed (`settleTransition`). A drag that
// starts mostly up or down is left to the browser, which scrolls the sheet's content natively
// (`touch-action: pan-y`), and a mouse selects text as ever. An app asked whether to close
// (`onClose`) may answer later: the sheet holds where it was let go until then. A coplanar sheet
// sits in the page's layout: as it moves out, the element holding its place (`layout()`) gives
// the room up, so the content beside it widens as MDC's coplanar sheet lets it.

import type { CloseQuestion, SideSheetSide } from "@pureform/binding-core";
import { closeAsker, sideSheetRelease } from "@pureform/binding-core";
import type { CloseAsker } from "@pureform/binding-core";

import { settleTransition } from "./settle";
import { sidewaysDrag } from "./sideways-drag";

// Moves shorter than this are a press, not a drag.
const SLOP = 8;

/** Lets touch and pen drags move `sheet` toward the edge it's on (the end edge by default: right,
 *  or left when `rtl()`; flipped when `side()` is `"start"`), calling `dismiss` when a drag should
 *  close it. `dismiss` closes the sheet and, once the binding has rendered that, calls `kept` if
 *  the sheet is still open (the app kept it), which settles it back. Given `onClose`, it asks
 *  first, through `asker`: the sheet holds where it was let go until the answer, then leaves on
 *  `true` and settles back on `false` (or a rejection). Given `layout()` (a coplanar sheet's
 *  positioner, in the page's flow), its edge margin (`margin-inline-end` or `margin-inline-start`)
 *  follows the sheet out, so what's beside it takes the room. `spring` is the var of the spring it
 *  settles on (`springRoleVar(registry, "spatialDefault")`), so a settle samples it exactly.
 *  Returns what stops it. */
export const sideSheetDragToDismiss = (
    sheet: HTMLElement,
    rtl: () => boolean,
    dismiss: (kept: () => void) => void,
    onClose?: CloseQuestion,
    asker: CloseAsker = closeAsker(),
    layout: () => HTMLElement | null | undefined = () => undefined,
    spring?: string,
    side: () => SideSheetSide = () => "end",
): (() => void) => {
    // How far toward its edge it is, in pixels.
    let offset = 0;
    let stopSettle: (() => void) | undefined;
    // Toward the sheet's edge: right for end/LTR or start/RTL, left for end/RTL or start/LTR.
    const outward = () => (rtl() === (side() === "start") ? 1 : -1);
    const marginProperty = (): "margin-inline-start" | "margin-inline-end" =>
        side() === "start" ? "margin-inline-start" : "margin-inline-end";
    // The coplanar sheet's place in the layout, while a drag moves it, and whichever margin
    // property (and caller-owned value) this drag temporarily replaced.
    let holder: HTMLElement | undefined;
    let activeMargin: "margin-inline-start" | "margin-inline-end" | undefined;
    let savedMargin = "";
    const restoreMargin = (element: HTMLElement) => {
        if (!activeMargin) return;
        if (savedMargin) element.style.setProperty(activeMargin, savedMargin);
        else element.style.removeProperty(activeMargin);
        activeMargin = undefined;
        savedMargin = "";
    };
    const place = (at: number) => {
        if (at === 0) sheet.style.removeProperty("translate");
        else sheet.style.translate = `${at * outward()}px 0`;
        if (!holder) return;
        const property = marginProperty();
        if (activeMargin && activeMargin !== property) restoreMargin(holder);
        if (at === 0) {
            restoreMargin(holder);
        } else {
            if (!activeMargin) {
                savedMargin = holder.style.getPropertyValue(property);
                activeMargin = property;
            }
            holder.style.setProperty(property, `${-at}px`);
        }
    };
    const release = () => {
        if (!holder) return;
        restoreMargin(holder);
        holder.style.removeProperty("transition");
        holder = undefined;
    };
    const settleBack = (velocity: number) => {
        stopSettle?.();
        sheet.style.removeProperty("transition");
        // Back is inward: a release moving out still settles from its speed, the other way.
        const stopSheet = settleTransition(
            sheet,
            "translate",
            -offset,
            -velocity,
            spring,
        );
        const settling = holder;
        if (settling) {
            // The margin settles on the sheet's own curve.
            const transition = getComputedStyle(sheet).transition;
            const property = activeMargin ?? marginProperty();
            settling.style.transition = transition.replace(
                /\btranslate\b/g,
                property,
            );
            settling.addEventListener(
                "transitionend",
                () => {
                    if (holder === undefined)
                        settling.style.removeProperty("transition");
                },
                { once: true },
            );
        }
        stopSettle = () => {
            stopSheet();
            if (settling) settling.style.removeProperty("transition");
        };
        offset = 0;
        place(0);
        holder = undefined;
    };
    const leave = (velocity: number) =>
        asker.ask(
            onClose,
            () => dismiss(() => settleBack(0)),
            () => settleBack(velocity),
        );

    const stopDrag = sidewaysDrag(sheet, {
        slop: SLOP,
        accepts: (event) =>
            event.button === 0 &&
            event.pointerType !== "mouse" &&
            sheet.getAttribute("data-state") === "open",
        down: () => {
            asker.cancel();
            offset = 0;
        },
        start: () => {
            stopSettle?.();
            holder = layout() ?? undefined;
            if (holder) holder.style.transition = "none";
        },
        move: (dx) => {
            offset = Math.max(0, dx * outward());
            sheet.style.transition = "none";
            place(offset);
        },
        release: (_dx, alongScreen, cancelled) => {
            if (cancelled) {
                settleBack(0);
                return;
            }
            // In pixels per millisecond, toward the edge.
            const velocity = alongScreen * outward();
            const to = sideSheetRelease({
                offset,
                velocity,
                width: sheet.getBoundingClientRect().width,
            });
            if (to === "closed") leave(velocity);
            else settleBack(velocity);
        },
    });

    // Each time it opens again, it starts open, wherever a drag let it go last time.
    const opens = new MutationObserver((records) => {
        if (
            sheet.getAttribute("data-state") === "open" &&
            records.some((record) => record.oldValue !== "open")
        ) {
            stopSettle?.();
            offset = 0;
            sheet.style.removeProperty("translate");
            sheet.style.removeProperty("transition");
            release();
        }
    });
    opens.observe(sheet, {
        attributes: true,
        attributeFilter: ["data-state"],
        attributeOldValue: true,
    });
    // Sideways moves are the sheet's; up and down still scroll natively. The bindings render it
    // (`sideSheetContentLayout`), so a hydrated sheet doesn't change.
    const touchAction = sheet.style.touchAction;
    if (touchAction !== "pan-y") sheet.style.touchAction = "pan-y";
    return () => {
        stopDrag();
        opens.disconnect();
        if (touchAction !== "pan-y") sheet.style.touchAction = touchAction;
        stopSettle?.();
        asker.cancel();
        sheet.style.removeProperty("translate");
        sheet.style.removeProperty("transition");
        release();
    };
};
