import { createService } from "@pureform/fsm-core";
import * as presence from "@pureform/machines/presence";
import { describe, expect, it, vi } from "vitest";

import { connectPresenceWeb } from "./presence";

function createFakeNode(options: {
    animationName?: string;
    animationDuration?: string;
    display?: string;
    visibilityState?: DocumentVisibilityState;
    runningAnimations?: Array<{ animationName?: string; playState: string }>;
}) {
    const listeners = new Map<string, Set<(event: unknown) => void>>();
    const dispatched: string[] = [];
    const rafQueue: Array<() => void> = [];

    const win = {
        getComputedStyle: () => ({
            animationName: options.animationName ?? "none",
            animationDuration: options.animationDuration ?? "0.2s",
            display: options.display ?? "block",
        }),
        requestAnimationFrame: (cb: () => void) => {
            rafQueue.push(cb);
            return rafQueue.length;
        },
        cancelAnimationFrame: (id: number) => {
            const idx = id - 1;
            if (idx >= 0 && idx < rafQueue.length) {
                rafQueue[idx] = () => {};
            }
        },
        CustomEvent: class FakeCustomEvent {
            type: string;
            constructor(type: string) {
                this.type = type;
            }
        },
    };

    const node = {
        style: { animationFillMode: "" },
        ownerDocument: {
            visibilityState: options.visibilityState ?? "visible",
            defaultView: win,
        },
        addEventListener: (type: string, cb: (event: unknown) => void) => {
            let set = listeners.get(type);
            if (!set) {
                set = new Set();
                listeners.set(type, set);
            }
            set.add(cb);
        },
        removeEventListener: (type: string, cb: (event: unknown) => void) => {
            listeners.get(type)?.delete(cb);
        },
        dispatchEvent: (event: { type: string }) => {
            dispatched.push(event.type);
            for (const cb of listeners.get(event.type) ?? []) cb(event);
            return true;
        },
        getAnimations: () => options.runningAnimations ?? [],
    } as unknown as HTMLElement;

    const flushRaf = () => {
        const pending = rafQueue.splice(0, rafQueue.length);
        for (const cb of pending) cb();
    };

    const setStyle = (next: {
        animationName?: string;
        animationDuration?: string;
        display?: string;
        runningAnimations?: Array<{
            animationName?: string;
            playState: string;
        }>;
    }) => {
        if (next.animationName !== undefined)
            options.animationName = next.animationName;
        if (next.animationDuration !== undefined)
            options.animationDuration = next.animationDuration;
        if (next.display !== undefined) options.display = next.display;
        if (next.runningAnimations !== undefined)
            options.runningAnimations = next.runningAnimations;
    };

    return { node, dispatched, flushRaf, setStyle };
}

describe("connectPresenceWeb", () => {
    it("unmounts immediately and dispatches exitcomplete when visibilityState is hidden", () => {
        const onExitComplete = vi.fn();
        const service = createService(presence.machine, {
            props: { present: true, onExitComplete },
        });
        service.start();
        const { node, dispatched } = createFakeNode({
            animationName: "fade-out",
            animationDuration: "0.3s",
            visibilityState: "hidden",
            runningAnimations: [
                { animationName: "fade-out", playState: "running" },
            ],
        });

        connectPresenceWeb(service).setNode(node);
        service.updateProps({ present: false, onExitComplete });
        connectPresenceWeb(service);

        expect(service.state.get()).toBe("unmounted");
        expect(onExitComplete).toHaveBeenCalledTimes(1);
        expect(dispatched).toContain("exitcomplete");
        service.stop();
    });

    it("unmounts when animationDuration is 0s", () => {
        const onExitComplete = vi.fn();
        const service = createService(presence.machine, {
            props: { present: true, onExitComplete },
        });
        service.start();
        const { node, dispatched, flushRaf, setStyle } = createFakeNode({
            animationName: "fade-in",
            animationDuration: "0.2s",
        });

        connectPresenceWeb(service).setNode(node);
        setStyle({
            animationName: "fade-out",
            animationDuration: "0s",
            runningAnimations: [
                { animationName: "fade-out", playState: "running" },
            ],
        });
        service.updateProps({ present: false, onExitComplete });
        connectPresenceWeb(service);
        flushRaf();

        expect(service.state.get()).toBe("unmounted");
        expect(onExitComplete).toHaveBeenCalledTimes(1);
        expect(dispatched).toContain("exitcomplete");
        service.stop();
    });

    it("stays mounted if present flips back to true before the raf check runs", () => {
        const onExitComplete = vi.fn();
        const service = createService(presence.machine, {
            props: { present: true, onExitComplete },
        });
        service.start();
        const { node, flushRaf, setStyle } = createFakeNode({
            animationName: "fade-in",
            animationDuration: "0.2s",
        });

        connectPresenceWeb(service).setNode(node);
        setStyle({
            animationName: "fade-out",
            animationDuration: "0.2s",
            runningAnimations: [],
        });
        service.updateProps({ present: false, onExitComplete });
        connectPresenceWeb(service);
        expect(service.state.get()).toBe("unmountSuspended");

        service.updateProps({ present: true, onExitComplete });
        connectPresenceWeb(service);
        flushRaf();

        expect(service.state.get()).toBe("mounted");
        expect(onExitComplete).not.toHaveBeenCalled();
        service.stop();
    });

    it("unmounts on raf check when declared exit animation is not actually running", () => {
        const onExitComplete = vi.fn();
        const service = createService(presence.machine, {
            props: { present: true, onExitComplete },
        });
        service.start();
        const { node, dispatched, flushRaf, setStyle } = createFakeNode({
            animationName: "fade-in",
            animationDuration: "0.2s",
        });

        connectPresenceWeb(service).setNode(node);
        setStyle({
            animationName: "fade-out",
            animationDuration: "0.2s",
            runningAnimations: [],
        });
        service.updateProps({ present: false, onExitComplete });
        connectPresenceWeb(service);
        expect(service.state.get()).toBe("unmountSuspended");

        flushRaf();
        expect(service.state.get()).toBe("unmounted");
        expect(onExitComplete).toHaveBeenCalledTimes(1);
        expect(dispatched).toContain("exitcomplete");
        service.stop();
    });

    it("fires onEnterComplete on enter after initial mount and skips initial mount", () => {
        const onEnterComplete = vi.fn();
        const service = createService(presence.machine, {
            props: { present: true, onEnterComplete },
        });
        service.start();
        const { node, flushRaf } = createFakeNode({
            animationName: "none",
        });

        connectPresenceWeb(service).setNode(node);
        flushRaf();
        expect(onEnterComplete).not.toHaveBeenCalled();

        service.updateProps({ present: false, onEnterComplete });
        connectPresenceWeb(service);
        flushRaf();
        expect(service.state.get()).toBe("unmounted");

        service.updateProps({ present: true, onEnterComplete });
        connectPresenceWeb(service);
        flushRaf();
        expect(onEnterComplete).toHaveBeenCalledTimes(1);
        service.stop();
    });
});
