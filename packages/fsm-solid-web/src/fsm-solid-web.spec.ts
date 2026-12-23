import { createMachine } from "@pureform/fsm-core";
import { createEffect, createRoot, flush } from "solid-js";
import { describe, expect, it } from "vitest";

import { normalizeSolidProps, useMachine } from "./index";

describe("@pureform/fsm-solid-web", () => {
    it("isolates per-key Solid 2 signals so unrelated context writes do not re-run observers", () => {
        const dualMachine = createMachine<{
            context: { open: boolean; highlighted: string | null };
            event: { type: "OPEN" } | { type: "HIGHLIGHT"; value: string };
            state: "ready";
        }>({
            initialState: () => "ready",
            context({ bindable }) {
                return {
                    open: bindable<boolean>(() => ({ defaultValue: false })),
                    highlighted: bindable<string | null>(() => ({
                        defaultValue: null,
                    })),
                };
            },
            on: {
                OPEN: {
                    actions: [({ context }) => context.set("open", true)],
                },
                HIGHLIGHT: {
                    actions: [
                        ({ context, event }) => {
                            if (event.type === "HIGHLIGHT") {
                                context.set("highlighted", event.value);
                            }
                        },
                    ],
                },
            },
        });

        let openRuns = 0;
        let highlightRuns = 0;

        createRoot((dispose) => {
            const service = useMachine(dualMachine);
            service.start();

            createEffect(
                () => service.context.get("open"),
                () => {
                    openRuns += 1;
                },
            );

            createEffect(
                () => service.context.get("highlighted"),
                () => {
                    highlightRuns += 1;
                },
            );

            flush();
            expect(openRuns).toBe(1);
            expect(highlightRuns).toBe(1);

            // Highlighting an item must NOT re-run the `open` observer.
            service.send({ type: "HIGHLIGHT", value: "apple" });
            flush();
            expect(highlightRuns).toBe(2);
            expect(openRuns).toBe(1);

            // Opening must NOT re-run the `highlighted` observer.
            service.send({ type: "OPEN" });
            flush();
            expect(openRuns).toBe(2);
            expect(highlightRuns).toBe(2);

            dispose();
        });
    });

    it("normalizes className/htmlFor and merges consumer props", () => {
        const result = normalizeSolidProps(
            { className: "base", htmlFor: "id-1", "data-state": "open" },
            { class: "extra" },
        );
        expect(result.class).toBe("base extra");
        expect(result.for).toBe("id-1");
        expect(result["data-state"]).toBe("open");
    });

    it("defers presence waitForExit past Solid reactive commit so exit animations are observed", async () => {
        const presenceMachine = createMachine<{
            event: { type: "CLOSE" } | { type: "EXIT_DONE" };
            state: "open" | "closing" | "closed";
            host: {
                presence: {
                    waitForExit: (
                        part: string,
                        onExitComplete: () => void,
                    ) => () => void;
                };
            };
        }>({
            initialState: () => "open",
            states: {
                open: { on: { CLOSE: { target: "closing" } } },
                closing: {
                    effects: [
                        ({ host, send }) =>
                            host.presence.waitForExit("panel", () =>
                                send({ type: "EXIT_DONE" }),
                            ),
                    ],
                    on: { EXIT_DONE: { target: "closed" } },
                },
                closed: {},
            },
        });

        let resolveExit!: () => void;
        const exitAnim = {
            playState: "running",
            animationName: "panel-exit",
            effect: { getComputedTiming: () => ({ iterations: 1 }) },
            finished: new Promise<void>((r) => {
                resolveExit = r;
            }),
        } as unknown as Animation;

        const rafQueue: FrameRequestCallback[] = [];
        const origRaf = window.requestAnimationFrame;
        window.requestAnimationFrame = (cb) => {
            rafQueue.push(cb);
            return rafQueue.length;
        };

        try {
            let disposeRoot!: () => void;
            let stateGetter!: () => string;
            let sendClose!: () => void;

            createRoot((dispose) => {
                disposeRoot = dispose;
                const service = useMachine(presenceMachine);
                service.start();

                const el = document.createElement("div");
                el.getAnimations = () =>
                    el.dataset.state === "closing" ? [exitAnim] : [];
                service.parts.bind("panel", el);

                createEffect(
                    () => service.state.get(),
                    (nextState) => {
                        el.dataset.state = nextState;
                    },
                );
                flush();

                stateGetter = () => service.state.get();
                sendClose = () => service.send({ type: "CLOSE" });
            });

            expect(stateGetter()).toBe("open");
            sendClose();
            flush();
            expect(stateGetter()).toBe("closing");

            for (const cb of rafQueue.splice(0)) cb(16);
            await Promise.resolve();
            expect(stateGetter()).toBe("closing");

            resolveExit();
            await Promise.resolve();
            await Promise.resolve();
            flush();
            expect(stateGetter()).toBe("closed");

            disposeRoot();
        } finally {
            window.requestAnimationFrame = origRaf;
        }
    });
});
