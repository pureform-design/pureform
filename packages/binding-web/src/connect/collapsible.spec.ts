import { createService } from "@pureform/fsm-core";
import * as collapsible from "@pureform/machines/collapsible";
import { describe, expect, it, vi } from "vitest";

import { connectCollapsibleWeb } from "./collapsible";

describe("connectCollapsibleWeb", () => {
    it("wires trigger/content ARIA attributes and completes closing in jsdom without animation", async () => {
        const onExitComplete = vi.fn();
        const svc = createService(collapsible.machine, {
            props: { id: "col", onExitComplete },
        });
        svc.start();

        let api = connectCollapsibleWeb(svc);
        expect(api.getTriggerProps()["aria-expanded"]).toBe(false);
        expect(api.getTriggerProps()["aria-controls"]).toBe(
            "collapsible:col:content",
        );
        expect(api.getContentProps().hidden).toBe(true);

        (api.getTriggerProps().onClick as () => void)();
        api = connectCollapsibleWeb(svc);
        expect(api.open).toBe(true);
        expect(api.getTriggerProps()["aria-expanded"]).toBe(true);
        expect(api.getContentProps().hidden).toBe(false);

        (api.getTriggerProps().onClick as () => void)();
        connectCollapsibleWeb(svc);
        await Promise.resolve();
        api = connectCollapsibleWeb(svc);
        expect(api.state).toBe("closed");
        expect(api.getContentProps().hidden).toBe(true);
        expect(onExitComplete).toHaveBeenCalledTimes(1);

        svc.stop();
    });

    it("measures hidden content accurately and restores hidden attribute", () => {
        const svc = createService(collapsible.machine, {
            props: { id: "col-hidden" },
        });
        svc.start();

        const el = document.createElement("div");
        el.hidden = true;
        Object.defineProperty(el, "scrollHeight", {
            get: () => (el.hidden ? 0 : 180),
            configurable: true,
        });
        Object.defineProperty(el, "scrollWidth", {
            get: () => (el.hidden ? 0 : 320),
            configurable: true,
        });

        const api = connectCollapsibleWeb(svc);
        const ref = api.getContentProps().ref as (
            node: HTMLElement | null,
        ) => void;
        ref(el);

        expect(el.hidden).toBe(true);
        expect(connectCollapsibleWeb(svc).size).toEqual({
            height: 180,
            width: 320,
        });

        ref(null);
        svc.stop();
    });

    it("treats empty getAnimations() as authoritative even when computed animationName is set", async () => {
        const onExitComplete = vi.fn();
        const svc = createService(collapsible.machine, {
            props: { id: "col-no-anim", defaultOpen: true, onExitComplete },
        });
        svc.start();

        const el = document.createElement("div");
        el.style.animationName = "fade-out";
        el.getAnimations = () => [];
        document.body.appendChild(el);

        let api = connectCollapsibleWeb(svc);
        (api.getContentProps().ref as (node: HTMLElement | null) => void)(el);

        (api.getTriggerProps().onClick as () => void)();
        await Promise.resolve();

        api = connectCollapsibleWeb(svc);
        expect(api.state).toBe("closed");
        expect(onExitComplete).toHaveBeenCalledTimes(1);

        el.remove();
        svc.stop();
    });

    it("waits for running CSS transitions, ignores descendant events, and cancels exit on reopen", async () => {
        const onExitComplete = vi.fn();
        const svc = createService(collapsible.machine, {
            props: { id: "col-trans", defaultOpen: true, onExitComplete },
        });
        svc.start();

        const el = document.createElement("div");
        const child = document.createElement("span");
        el.appendChild(child);
        document.body.appendChild(el);

        let resolveAnim!: () => void;
        let running = true;
        const fakeAnim = {
            playState: "running",
            finished: new Promise<void>((r) => {
                resolveAnim = r;
            }),
        } as unknown as Animation;
        el.getAnimations = () => (running ? [fakeAnim] : []);

        let api = connectCollapsibleWeb(svc);
        (api.getContentProps().ref as (node: HTMLElement | null) => void)(el);

        // Close -> stays closing while CSS transition is running
        (api.getTriggerProps().onClick as () => void)();
        await Promise.resolve();
        expect(connectCollapsibleWeb(svc).state).toBe("closing");

        // Descendant transitionend does NOT finish exit
        child.dispatchEvent(new Event("transitionend", { bubbles: true }));
        expect(connectCollapsibleWeb(svc).state).toBe("closing");

        // Finishing the animation closes the collapsible
        running = false;
        resolveAnim();
        await Promise.resolve();
        await Promise.resolve();
        expect(connectCollapsibleWeb(svc).state).toBe("closed");
        expect(onExitComplete).toHaveBeenCalledTimes(1);

        // Re-open, start closing again, then re-open before animation finishes -> stale completion ignored
        (connectCollapsibleWeb(svc).getTriggerProps().onClick as () => void)();
        expect(connectCollapsibleWeb(svc).state).toBe("open");

        let resolveSecond!: () => void;
        running = true;
        const secondAnim = {
            playState: "running",
            finished: new Promise<void>((r) => {
                resolveSecond = r;
            }),
        } as unknown as Animation;
        el.getAnimations = () => (running ? [secondAnim] : []);

        (connectCollapsibleWeb(svc).getTriggerProps().onClick as () => void)();
        await Promise.resolve();
        expect(connectCollapsibleWeb(svc).state).toBe("closing");

        // Re-open mid-exit
        connectCollapsibleWeb(svc).setOpen(true);
        expect(connectCollapsibleWeb(svc).state).toBe("open");

        // Stale exit animation finishes -> must stay open
        running = false;
        resolveSecond();
        await Promise.resolve();
        await Promise.resolve();
        expect(connectCollapsibleWeb(svc).state).toBe("open");
        expect(onExitComplete).toHaveBeenCalledTimes(1);

        el.remove();
        svc.stop();
    });

    it("does not stall closing on configured transitions when getAnimations() is unavailable or throws", async () => {
        const onExitComplete = vi.fn();
        const svc = createService(collapsible.machine, {
            props: { id: "col-fallback", defaultOpen: true, onExitComplete },
        });
        svc.start();

        const el = document.createElement("div");
        el.style.transitionProperty = "height";
        el.style.transitionDuration = "300ms";
        el.getAnimations = () => {
            throw new Error("unsupported");
        };
        document.body.appendChild(el);

        const api = connectCollapsibleWeb(svc);
        (api.getContentProps().ref as (node: HTMLElement | null) => void)(el);

        (api.getTriggerProps().onClick as () => void)();
        await Promise.resolve();

        expect(connectCollapsibleWeb(svc).state).toBe("closed");
        expect(onExitComplete).toHaveBeenCalledTimes(1);

        el.remove();
        svc.stop();
    });

    it("waits for all fallback animation names and ignores unrelated transitionend when getAnimations() is unavailable", async () => {
        const onExitComplete = vi.fn();
        const svc = createService(collapsible.machine, {
            props: {
                id: "col-multi-fallback",
                defaultOpen: true,
                onExitComplete,
            },
        });
        svc.start();

        const el = document.createElement("div");
        el.style.animationName = "fade-out, fade-out";
        el.style.animationDuration = "200ms, 300ms";
        el.getAnimations = () => {
            throw new Error("unsupported");
        };
        document.body.appendChild(el);

        const api = connectCollapsibleWeb(svc);
        (api.getContentProps().ref as (node: HTMLElement | null) => void)(el);

        (api.getTriggerProps().onClick as () => void)();
        await Promise.resolve();
        expect(connectCollapsibleWeb(svc).state).toBe("closing");

        // Unrelated transitionend does not complete exit
        el.dispatchEvent(new Event("transitionend"));
        expect(connectCollapsibleWeb(svc).state).toBe("closing");

        // First occurrence completes -> still closing while second occurrence remains
        const ev1 = new Event("animationend");
        Object.defineProperty(ev1, "animationName", { value: "fade-out" });
        el.dispatchEvent(ev1);
        expect(connectCollapsibleWeb(svc).state).toBe("closing");

        // Second occurrence completes -> now closed
        const ev2 = new Event("animationend");
        Object.defineProperty(ev2, "animationName", {
            value: "fade-out",
        });
        el.dispatchEvent(ev2);
        expect(connectCollapsibleWeb(svc).state).toBe("closed");
        expect(onExitComplete).toHaveBeenCalledTimes(1);

        el.remove();
        svc.stop();
    });

    it("accounts for multi-iteration total duration with negative animation delay in fallback detection", async () => {
        const onExitComplete = vi.fn();
        const svc = createService(collapsible.machine, {
            props: {
                id: "col-neg-delay-fallback",
                defaultOpen: true,
                onExitComplete,
            },
        });
        svc.start();

        const el = document.createElement("div");
        el.style.animationName = "pulse";
        el.style.animationDuration = "100ms";
        el.style.animationDelay = "-150ms";
        el.style.animationIterationCount = "3";
        el.getAnimations = () => {
            throw new Error("unsupported");
        };
        document.body.appendChild(el);

        const api = connectCollapsibleWeb(svc);
        (api.getContentProps().ref as (node: HTMLElement | null) => void)(el);

        (api.getTriggerProps().onClick as () => void)();
        await Promise.resolve();
        // Total remaining duration is -150 + 100 * 3 = 150ms > 0, so it must wait for animationend
        expect(connectCollapsibleWeb(svc).state).toBe("closing");

        const ev = new Event("animationend");
        Object.defineProperty(ev, "animationName", { value: "pulse" });
        el.dispatchEvent(ev);
        expect(connectCollapsibleWeb(svc).state).toBe("closed");
        expect(onExitComplete).toHaveBeenCalledTimes(1);

        el.remove();
        svc.stop();
    });

    it("preserves positive animation delay for zero-duration and zero-iteration fallback animations", async () => {
        vi.useFakeTimers();
        try {
            for (const cfg of [
                {
                    id: "col-zero-dur",
                    duration: "0ms",
                    delay: "300ms",
                    iterations: "1",
                },
                {
                    id: "col-zero-iter",
                    duration: "100ms",
                    delay: "300ms",
                    iterations: "0",
                },
            ]) {
                const onExitComplete = vi.fn();
                const svc = createService(collapsible.machine, {
                    props: { id: cfg.id, defaultOpen: true, onExitComplete },
                });
                svc.start();

                const el = document.createElement("div");
                el.style.animationName = "delayed-exit";
                el.style.animationDuration = cfg.duration;
                el.style.animationDelay = cfg.delay;
                el.style.animationIterationCount = cfg.iterations;
                el.getAnimations = () => {
                    throw new Error("unsupported");
                };
                document.body.appendChild(el);

                const api = connectCollapsibleWeb(svc);
                (
                    api.getContentProps().ref as (
                        node: HTMLElement | null,
                    ) => void
                )(el);

                (api.getTriggerProps().onClick as () => void)();
                await Promise.resolve();
                expect(connectCollapsibleWeb(svc).state).toBe("closing");

                // Delay is preserved while the timer has not yet elapsed
                vi.advanceTimersByTime(300);
                expect(connectCollapsibleWeb(svc).state).toBe("closing");
                expect(onExitComplete).not.toHaveBeenCalled();

                // Fallback timer completes after delay + 50ms buffer
                vi.advanceTimersByTime(50);
                expect(connectCollapsibleWeb(svc).state).toBe("closed");
                expect(onExitComplete).toHaveBeenCalledTimes(1);

                el.remove();
                svc.stop();
            }
        } finally {
            vi.useRealTimers();
        }
    });
});
