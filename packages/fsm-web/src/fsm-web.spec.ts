import { createPartRegistry } from "@pureform/fsm-core";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
    claimEvent,
    composeEventHandlers,
    createWebDismissLayer,
    createWebFocus,
    createWebFormControl,
    createWebPosition,
    createWebPresence,
    createWebScrollLock,
    isEventClaimed,
    isFieldsetDisabled,
    mergeWebProps,
} from "./index";

afterEach(() => {
    document.body.innerHTML = "";
});

describe("@pureform/fsm-web event & prop composition", () => {
    it("runs consumer handler first and cancels builtin on preventDefault()", () => {
        const order: string[] = [];
        const builtin = vi.fn(() => order.push("builtin"));
        const consumer = vi.fn(
            (e: { defaultPrevented: boolean; preventDefault(): void }) => {
                order.push("consumer");
                e.preventDefault();
            },
        );

        const merged = mergeWebProps(
            { onClick: builtin, className: "base" },
            { onClick: consumer, className: "extra" },
        );

        let prevented = false;
        const fakeEvent = {
            get defaultPrevented() {
                return prevented;
            },
            preventDefault() {
                prevented = true;
            },
        };

        (merged.onClick as (e: typeof fakeEvent) => void)(fakeEvent);
        expect(order).toEqual(["consumer"]);
        expect(builtin).not.toHaveBeenCalled();
        expect(merged.className).toBe("base extra");
    });

    it("runs builtin when consumer does not call preventDefault()", () => {
        const order: string[] = [];
        const composed = composeEventHandlers(
            () => order.push("consumer"),
            () => order.push("builtin"),
        );
        composed!({ defaultPrevented: false });
        expect(order).toEqual(["consumer", "builtin"]);
    });

    it("supports claimEvent / isEventClaimed", () => {
        const evt = {};
        expect(isEventClaimed(evt)).toBe(false);
        claimEvent(evt);
        expect(isEventClaimed(evt)).toBe(true);
    });
});

describe("Shadow DOM & duplicate-ID ref binding", () => {
    it("isolates two widgets with identical DOM IDs and Shadow DOM nodes via PartRegistry", () => {
        const host = document.createElement("div");
        const shadow = host.attachShadow({ mode: "open" });
        document.body.appendChild(host);

        const lightBtn = document.createElement("button");
        lightBtn.id = "dup-trigger";
        document.body.appendChild(lightBtn);

        const shadowBtn = document.createElement("button");
        shadowBtn.id = "dup-trigger";
        shadow.appendChild(shadowBtn);

        const partsA = createPartRegistry();
        const partsB = createPartRegistry();
        partsA.bind("trigger", lightBtn);
        partsB.bind("trigger", shadowBtn);

        const focusA = createWebFocus(partsA);
        const focusB = createWebFocus(partsB);

        focusB.focus("trigger");
        expect(shadow.activeElement).toBe(shadowBtn);
        expect(focusB.isFocusWithin("trigger")).toBe(true);
        expect(focusA.isFocusWithin("trigger")).toBe(false);

        focusA.focus("trigger");
        expect(document.activeElement).toBe(lightBtn);
        expect(focusA.isFocusWithin("trigger")).toBe(true);
    });
});

describe("Web formControl host", () => {
    it("respects <fieldset disabled> while exempting first <legend>", () => {
        const fieldset = document.createElement("fieldset");
        fieldset.disabled = true;

        const legend = document.createElement("legend");
        const legendInput = document.createElement("input");
        legend.appendChild(legendInput);

        const bodyInput = document.createElement("input");
        fieldset.appendChild(legend);
        fieldset.appendChild(bodyInput);
        document.body.appendChild(fieldset);

        expect(isFieldsetDisabled(legendInput)).toBe(false);
        expect(isFieldsetDisabled(bodyInput)).toBe(true);

        const parts = createPartRegistry();
        parts.bind("input", bodyInput);
        const host = createWebFormControl(parts);
        expect(host.isFieldsetDisabled?.("input")).toBe(true);
    });
});

describe("Web dismissLayer host", () => {
    it("dismisses only the top layer on Escape without mutating body.style.pointerEvents", () => {
        const parts1 = createPartRegistry();
        const parts2 = createPartRegistry();
        const port1 = createWebDismissLayer(parts1);
        const port2 = createWebDismissLayer(parts2);

        const onDismiss1 = vi.fn();
        const onDismiss2 = vi.fn();

        const unsub1 = port1.register({ onDismiss: onDismiss1 });
        const unsub2 = port2.register({ onDismiss: onDismiss2 });

        expect(document.body.style.pointerEvents).toBe("");

        document.dispatchEvent(
            new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
        );
        expect(onDismiss2).toHaveBeenCalledTimes(1);
        expect(onDismiss1).not.toHaveBeenCalled();

        unsub2();
        document.dispatchEvent(
            new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
        );
        expect(onDismiss1).toHaveBeenCalledTimes(1);
        unsub1();
    });
});

describe("Web scrollLock host", () => {
    it("reference-counts nested scroll locks", () => {
        const host = createWebScrollLock();
        const unlock1 = host.lock();
        const unlock2 = host.lock();
        expect(document.documentElement.style.overflow).toBe("hidden");
        unlock1();
        expect(document.documentElement.style.overflow).toBe("hidden");
        unlock2();
        expect(document.documentElement.style.overflow).toBe("");
    });
});

describe("Web presence host", () => {
    it("ignores pre-existing longer finite decorations and waits only for the exit animation", async () => {
        const parts = createPartRegistry();
        const el = document.createElement("div");
        parts.bind("content", el);

        let resolveDecoration!: () => void;
        let resolveExit!: () => void;

        const decorationAnim = {
            playState: "running",
            animationName: "shimmer",
            effect: { getComputedTiming: () => ({ iterations: 1 }) },
            finished: new Promise<void>((r) => {
                resolveDecoration = r;
            }),
        } as unknown as Animation;

        const exitAnim = {
            playState: "running",
            animationName: "fade-out",
            effect: { getComputedTiming: () => ({ iterations: 1 }) },
            finished: new Promise<void>((r) => {
                resolveExit = r;
            }),
        } as unknown as Animation;

        const active: Animation[] = [decorationAnim];
        el.getAnimations = () => [...active];

        const rafQueue: FrameRequestCallback[] = [];
        const origRaf = window.requestAnimationFrame;
        window.requestAnimationFrame = (cb) => {
            rafQueue.push(cb);
            return rafQueue.length;
        };

        try {
            const presence = createWebPresence(parts);
            const onExitComplete = vi.fn();

            const cancel = presence.waitForExit("content", onExitComplete);
            // Exit styles commit before the next animation frame and start the exit animation.
            active.push(exitAnim);

            expect(onExitComplete).not.toHaveBeenCalled();
            for (const cb of rafQueue.splice(0)) cb(16);
            expect(onExitComplete).not.toHaveBeenCalled();

            // Finishing only the exit animation completes presence even while decorationAnim is still running.
            resolveExit();
            await Promise.resolve();
            await Promise.resolve();
            expect(onExitComplete).toHaveBeenCalledTimes(1);

            resolveDecoration();
            cancel();
        } finally {
            window.requestAnimationFrame = origRaf;
        }
    });

    it("ignores a longer finite decoration even when both animations start after waitForExit", async () => {
        const parts = createPartRegistry();
        const el = document.createElement("div");
        parts.bind("content", el);

        let resolveDecoration!: () => void;
        let resolveExit!: () => void;

        const decorationAnim = {
            playState: "running",
            animationName: "shimmer",
            effect: { getComputedTiming: () => ({ iterations: 1 }) },
            finished: new Promise<void>((r) => {
                resolveDecoration = r;
            }),
        } as unknown as Animation;

        const exitAnim = {
            playState: "running",
            animationName: "fade-out",
            effect: { getComputedTiming: () => ({ iterations: 1 }) },
            finished: new Promise<void>((r) => {
                resolveExit = r;
            }),
        } as unknown as Animation;

        const active: Animation[] = [];
        el.getAnimations = () => [...active];

        const rafQueue: FrameRequestCallback[] = [];
        const origRaf = window.requestAnimationFrame;
        window.requestAnimationFrame = (cb) => {
            rafQueue.push(cb);
            return rafQueue.length;
        };

        try {
            const presence = createWebPresence(parts);
            const onExitComplete = vi.fn();

            const cancel = presence.waitForExit("content", onExitComplete);
            // Both a longer finite decoration and the exit animation start after waitForExit.
            active.push(decorationAnim, exitAnim);

            for (const cb of rafQueue.splice(0)) cb(16);
            expect(onExitComplete).not.toHaveBeenCalled();

            resolveExit();
            await Promise.resolve();
            await Promise.resolve();
            expect(onExitComplete).toHaveBeenCalledTimes(1);

            resolveDecoration();
            cancel();
        } finally {
            window.requestAnimationFrame = origRaf;
        }
    });

    it("waits for afterCommit even across long delays and without data-state", async () => {
        const parts = createPartRegistry();
        const el = document.createElement("div");
        parts.bind("content", el);

        let resolveExit!: () => void;
        const exitAnim = {
            playState: "running",
            animationName: "fade-out",
            effect: { getComputedTiming: () => ({ iterations: 1 }) },
            finished: new Promise<void>((r) => {
                resolveExit = r;
            }),
        } as unknown as Animation;

        let committed = false;
        el.getAnimations = () => (committed ? [exitAnim] : []);

        const commitRef: { flush: (() => void) | null } = { flush: null };
        const presence = createWebPresence(parts, {
            afterCommit(cb) {
                commitRef.flush = cb;
                return () => {
                    commitRef.flush = null;
                };
            },
        });

        const onExitComplete = vi.fn();
        const cancel = presence.waitForExit("content", onExitComplete);

        // Even after >70ms without any `data-state` attribute, waitForExit waits for `afterCommit`.
        await new Promise((r) => setTimeout(r, 70));
        expect(onExitComplete).not.toHaveBeenCalled();

        committed = true;
        commitRef.flush?.();
        expect(onExitComplete).not.toHaveBeenCalled();

        resolveExit();
        await Promise.resolve();
        await Promise.resolve();
        expect(onExitComplete).toHaveBeenCalledTimes(1);

        cancel();
    });
});

describe("createWebPosition", () => {
    it("aligns absolute positioning to a bordered offset parent's padding box", () => {
        const container = document.createElement("div");
        container.getBoundingClientRect = () =>
            ({
                left: 20,
                top: 30,
                right: 320,
                bottom: 230,
                width: 300,
                height: 200,
            }) as DOMRect;
        Object.defineProperty(container, "clientLeft", { value: 10 });
        Object.defineProperty(container, "clientTop", { value: 8 });
        Object.defineProperty(container, "scrollLeft", { value: 5 });
        Object.defineProperty(container, "scrollTop", { value: 7 });

        const anchor = document.createElement("button");
        anchor.getBoundingClientRect = () =>
            ({
                left: 50,
                top: 60,
                right: 150,
                bottom: 92,
                width: 100,
                height: 32,
            }) as DOMRect;

        const floating = document.createElement("div");
        floating.getBoundingClientRect = () =>
            ({
                left: 0,
                top: 0,
                right: 100,
                bottom: 40,
                width: 100,
                height: 40,
            }) as DOMRect;
        Object.defineProperty(floating, "offsetParent", { value: container });

        container.append(anchor, floating);
        document.body.appendChild(container);

        const parts = createPartRegistry();
        parts.bind("trigger", anchor);
        parts.bind("positioner", floating);

        const onUpdate = vi.fn();
        const position = createWebPosition(parts);
        const stop = position.track({
            anchorPart: "trigger",
            floatingPart: "positioner",
            placement: "bottom-start",
            strategy: "absolute",
            offset: 4,
            flip: false,
            shift: false,
            onUpdate,
        });

        expect(floating.style.position).toBe("absolute");
        // x = 50 - 20 (parentRect.left) - 10 (clientLeft) + 5 (scrollLeft) = 25
        // y = 96 - 30 (parentRect.top) - 8 (clientTop) + 7 (scrollTop) = 65
        expect(floating.style.left).toBe("25px");
        expect(floating.style.top).toBe("65px");
        expect(onUpdate).toHaveBeenLastCalledWith(
            expect.objectContaining({
                x: 25,
                y: 65,
                placement: "bottom-start",
            }),
        );

        stop();
    });

    it("computes --available-height / --available-width and flips to the larger side when fitViewport is enabled", () => {
        const origWidth = window.innerWidth;
        const origHeight = window.innerHeight;
        Object.defineProperty(window, "innerWidth", {
            value: 390,
            configurable: true,
        });
        Object.defineProperty(window, "innerHeight", {
            value: 600,
            configurable: true,
        });

        try {
            // Trigger near the bottom of a 600px viewport: 100px below, 430px above.
            // Floating menu wants 500px (fits neither side, but above has more space).
            const anchor = document.createElement("button");
            anchor.getBoundingClientRect = () =>
                ({
                    left: 16,
                    top: 444,
                    right: 374,
                    bottom: 488,
                    width: 358,
                    height: 44,
                }) as DOMRect;

            const floating = document.createElement("div");
            floating.getBoundingClientRect = () =>
                ({
                    left: 0,
                    top: 0,
                    right: 358,
                    bottom: 500,
                    width: 358,
                    height: 500,
                }) as DOMRect;

            document.body.append(anchor, floating);
            const parts = createPartRegistry();
            parts.bind("trigger", anchor);
            parts.bind("positioner", floating);

            const onUpdate = vi.fn();
            const position = createWebPosition(parts);
            const stop = position.track({
                anchorPart: "trigger",
                floatingPart: "positioner",
                placement: "bottom-start",
                strategy: "fixed",
                offset: 4,
                overflowPadding: 8,
                flip: true,
                shift: true,
                sameWidth: true,
                fitViewport: true,
                onUpdate,
            });

            // Flips to top-start because spaceAbove (444 - 8 - 4 = 432) > spaceBelow (600 - 488 - 8 - 4 = 100).
            expect(floating.getAttribute("data-placement")).toBe("top-start");
            expect(floating.style.getPropertyValue("--available-height")).toBe(
                "432px",
            );
            expect(floating.style.getPropertyValue("--available-width")).toBe(
                "374px",
            );
            expect(floating.style.getPropertyValue("--pf-same-width")).toBe(
                "358px",
            );
            expect(floating.style.width).toBe("358px");
            expect(floating.style.minWidth).toBe("358px");
            expect(floating.style.top).toBe("8px");
            expect(onUpdate).toHaveBeenLastCalledWith(
                expect.objectContaining({
                    placement: "top-start",
                    availableHeight: 432,
                    availableWidth: 374,
                    anchorWidth: 358,
                }),
            );

            stop();
        } finally {
            Object.defineProperty(window, "innerWidth", {
                value: origWidth,
                configurable: true,
            });
            Object.defineProperty(window, "innerHeight", {
                value: origHeight,
                configurable: true,
            });
        }
    });
});
