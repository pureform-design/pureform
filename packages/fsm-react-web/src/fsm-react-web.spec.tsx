import { createMachine } from "@pureform/fsm-core";
import { act, fireEvent, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { normalizeReactProps, useMachine, usePartRef } from "./index";

describe("@pureform/fsm-react-web", () => {
    it("wires fsm-web host and supports consumer preventDefault()", () => {
        const machine = createMachine<{
            context: { count: number };
            event: { type: "INC" };
            state: "ready";
        }>({
            initialState: () => "ready",
            context({ bindable }) {
                return {
                    count: bindable<number>(() => ({ defaultValue: 0 })),
                };
            },
            on: {
                INC: {
                    actions: [
                        ({ context }) =>
                            context.set("count", context.get("count") + 1),
                    ],
                },
            },
        });

        const preventSpy = vi.fn((e: React.MouseEvent) => e.preventDefault());

        function Counter({ cancel }: { cancel: boolean }) {
            const service = useMachine(machine);
            const ref = usePartRef(service, "button");
            const props = normalizeReactProps(
                {
                    class: "pf-btn",
                    ref,
                    onClick: () => service.send({ type: "INC" }),
                },
                cancel ? { onClick: preventSpy } : undefined,
            );
            return (
                <button type="button" data-testid="btn" {...props}>
                    {service.context.get("count")}
                </button>
            );
        }

        const { getByTestId, rerender } = render(<Counter cancel={false} />);
        expect(getByTestId("btn").className).toBe("pf-btn");
        act(() => {
            fireEvent.click(getByTestId("btn"));
        });
        expect(getByTestId("btn").textContent).toBe("1");

        rerender(<Counter cancel={true} />);
        act(() => {
            fireEvent.click(getByTestId("btn"));
        });
        expect(preventSpy).toHaveBeenCalledTimes(1);
        expect(getByTestId("btn").textContent).toBe("1");
    });

    it("defers presence waitForExit past React commit so exit animations are observed", async () => {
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
                open: {
                    on: { CLOSE: { target: "closing" } },
                },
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
            function Panel() {
                const service = useMachine(presenceMachine);
                const panelRef = usePartRef(service, "panel");
                const state = service.state.get();
                return (
                    <div>
                        <button
                            type="button"
                            data-testid="close"
                            onClick={() => service.send({ type: "CLOSE" })}
                        >
                            close
                        </button>
                        <div
                            ref={(node) => {
                                panelRef(node);
                                if (node) {
                                    node.getAnimations = () =>
                                        node.dataset.state === "closing"
                                            ? [exitAnim]
                                            : [];
                                }
                            }}
                            data-testid="panel"
                            data-state={state}
                        >
                            {state}
                        </div>
                    </div>
                );
            }

            const { getByTestId, unmount } = render(<Panel />);
            expect(getByTestId("panel").dataset.state).toBe("open");

            act(() => {
                fireEvent.click(getByTestId("close"));
            });
            // React has committed `data-state="closing"` before the deferred RAF check runs.
            expect(getByTestId("panel").dataset.state).toBe("closing");

            await act(async () => {
                for (const cb of rafQueue.splice(0)) cb(16);
                await Promise.resolve();
            });
            // Still closing because the committed exit animation has not finished yet.
            expect(getByTestId("panel").dataset.state).toBe("closing");

            await act(async () => {
                resolveExit();
                await Promise.resolve();
                await Promise.resolve();
            });
            expect(getByTestId("panel").dataset.state).toBe("closed");
            unmount();
        } finally {
            window.requestAnimationFrame = origRaf;
        }
    });

    it("uses React's commit hook (afterCommit) even without data-state before checking exit animations", async () => {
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

        function Panel() {
            const service = useMachine(presenceMachine);
            const panelRef = usePartRef(service, "panel");
            const state = service.state.get();
            return (
                <div>
                    <button
                        type="button"
                        data-testid="close-no-data-state"
                        onClick={() => service.send({ type: "CLOSE" })}
                    >
                        close
                    </button>
                    {/* Intentionally omit `data-state` to prove commit synchronization uses `afterCommit`. */}
                    <div
                        ref={(node) => {
                            panelRef(node);
                            if (node) {
                                node.getAnimations = () =>
                                    node.className === "is-closing"
                                        ? [exitAnim]
                                        : [];
                            }
                        }}
                        data-testid="panel"
                        className={
                            state === "closing" ? "is-closing" : "is-idle"
                        }
                    >
                        {state}
                    </div>
                </div>
            );
        }

        const { getByTestId, unmount } = render(<Panel />);
        expect(getByTestId("panel").textContent).toBe("open");

        act(() => {
            fireEvent.click(getByTestId("close-no-data-state"));
        });

        // React committed `className="is-closing"`, and `afterCommit` observed `exitAnim`.
        await new Promise((r) => setTimeout(r, 70));
        expect(getByTestId("panel").textContent).toBe("closing");

        // Finishing the exit animation completes the exit transition.
        await act(async () => {
            resolveExit();
            await Promise.resolve();
            await Promise.resolve();
        });
        expect(getByTestId("panel").textContent).toBe("closed");

        unmount();
    });

    it("defers waitForExit until React commits a prop-watcher-driven closing state", async () => {
        const controlledMachine = createMachine<{
            props: { open: boolean };
            state: "open" | "closing" | "closed";
            event: { type: "CLOSE" } | { type: "EXIT_DONE" };
            parts: "panel";
            host: {
                presence: {
                    waitForExit: (
                        part: string,
                        onExitComplete: () => void,
                    ) => () => void;
                };
            };
        }>({
            props: ({ props }) => ({ open: true, ...props }),
            initialState: () => "open",
            watch({ track, prop, send }) {
                track(
                    () => [prop("open")],
                    () => {
                        if (!prop("open")) {
                            send({ type: "CLOSE" });
                        }
                    },
                );
            },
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

        const observedClassNames: string[] = [];

        function Panel({ open }: { open: boolean }) {
            const service = useMachine(controlledMachine, { open });
            const panelRef = usePartRef(service, "panel");
            const state = service.state.get();
            return (
                <div
                    ref={(node) => {
                        panelRef(node);
                        if (node) {
                            node.getAnimations = () => {
                                observedClassNames.push(node.className);
                                return node.className === "is-closing"
                                    ? [exitAnim]
                                    : [];
                            };
                        }
                    }}
                    data-testid="controlled-panel"
                    className={state === "closing" ? "is-closing" : "is-idle"}
                >
                    {state}
                </div>
            );
        }

        const { getByTestId, rerender, unmount } = render(
            <Panel open={true} />,
        );
        expect(getByTestId("controlled-panel").textContent).toBe("open");

        act(() => {
            rerender(<Panel open={false} />);
        });

        // waitForExit must not have resolved early before the closing render committed.
        expect(getByTestId("controlled-panel").textContent).toBe("closing");
        expect(observedClassNames).toContain("is-closing");

        await act(async () => {
            resolveExit();
            await Promise.resolve();
            await Promise.resolve();
        });
        expect(getByTestId("controlled-panel").textContent).toBe("closed");

        unmount();
    });
});
