import { createMachine } from "@pureform/fsm-core";
import { act, fireEvent, render } from "@testing-library/react";
import {
    StrictMode,
    Suspense,
    startTransition,
    useLayoutEffect,
    useState,
} from "react";
import { describe, expect, it, vi } from "vitest";

import { useBaseMachine, usePartRef } from "./index";

describe("@pureform/fsm-react", () => {
    it("survives React 19 StrictMode double-effect mount/unmount/remount cleanly", () => {
        const effectStarts = vi.fn();
        const effectStops = vi.fn();

        const toggleMachine = createMachine<{
            props: { defaultOn?: boolean | undefined };
            context: { on: boolean };
            event: { type: "TOGGLE" };
            state: "ready";
        }>({
            initialState: () => "ready",
            context({ prop, bindable }) {
                return {
                    on: bindable<boolean>(() => ({
                        defaultValue: prop("defaultOn") ?? false,
                    })),
                };
            },
            effects: [
                () => {
                    effectStarts();
                    return () => effectStops();
                },
            ],
            on: {
                TOGGLE: {
                    actions: [
                        ({ context }) => {
                            context.set("on", !context.get("on"));
                        },
                    ],
                },
            },
        });

        function Toggle() {
            const service = useBaseMachine(toggleMachine, { defaultOn: false });
            const triggerRef = usePartRef(service, "trigger");
            return (
                <button
                    ref={triggerRef}
                    type="button"
                    data-testid="btn"
                    onClick={() => service.send({ type: "TOGGLE" })}
                >
                    {service.context.get("on") ? "ON" : "OFF"}
                </button>
            );
        }

        const { getByTestId, unmount } = render(
            <StrictMode>
                <Toggle />
            </StrictMode>,
        );

        // StrictMode runs mount -> cleanup -> remount: 2 starts, 1 stop, currently active!
        expect(effectStarts).toHaveBeenCalledTimes(2);
        expect(effectStops).toHaveBeenCalledTimes(1);
        expect(getByTestId("btn").textContent).toBe("OFF");

        act(() => {
            fireEvent.click(getByTestId("btn"));
        });
        expect(getByTestId("btn").textContent).toBe("ON");

        unmount();
        expect(effectStops).toHaveBeenCalledTimes(2);
    });

    it("keeps pending concurrent-render props out of the committed service without looping on inline callbacks", async () => {
        const seenLabels: string[] = [];

        const probeMachine = createMachine<{
            props: {
                label: string;
                onPing?: ((label: string) => void) | undefined;
            };
            event: { type: "PING" };
            state: "idle";
        }>({
            initialState: () => "idle",
            on: {
                PING: {
                    actions: [
                        ({ prop }) => {
                            prop("onPing")?.(prop("label"));
                        },
                    ],
                },
            },
        });

        let pendingResolved = false;
        const gate: {
            resolve: (() => void) | null;
            promise: Promise<void> | null;
        } = {
            resolve: null,
            promise: null,
        };

        function Suspender({ suspend }: { suspend: boolean }) {
            if (suspend && !pendingResolved) {
                if (!gate.promise) {
                    gate.promise = new Promise<void>((resolve) => {
                        gate.resolve = () => {
                            pendingResolved = true;
                            resolve();
                        };
                    });
                }
                throw gate.promise;
            }
            return null;
        }

        function App() {
            const [label, setLabel] = useState("A");
            const service = useBaseMachine(probeMachine, {
                label,
                // Fresh inline callback each render must not trigger a render loop.
                onPing: (value) => {
                    seenLabels.push(value);
                },
            });
            return (
                <div>
                    <button
                        type="button"
                        data-testid="ping"
                        onClick={() => service.send({ type: "PING" })}
                    >
                        {service.prop("label")}
                    </button>
                    <button
                        type="button"
                        data-testid="switch"
                        onClick={() => {
                            startTransition(() => {
                                setLabel("B");
                            });
                        }}
                    >
                        switch
                    </button>
                    <Suspender suspend={label === "B"} />
                </div>
            );
        }

        const { getByTestId, unmount } = render(
            <Suspense fallback={null}>
                <App />
            </Suspense>,
        );

        expect(getByTestId("ping").textContent).toBe("A");

        // Trigger a transition to "B" that suspends after useBaseMachine runs.
        act(() => {
            fireEvent.click(getByTestId("switch"));
        });

        // The committed UI still displays "A", and clicking it must read "A", not pending "B".
        expect(getByTestId("ping").textContent).toBe("A");
        act(() => {
            fireEvent.click(getByTestId("ping"));
        });
        expect(seenLabels).toEqual(["A"]);

        // Resolve the suspended transition and verify the committed prop updates to "B".
        await act(async () => {
            gate.resolve?.();
            await gate.promise;
        });
        expect(getByTestId("ping").textContent).toBe("B");
        act(() => {
            fireEvent.click(getByTestId("ping"));
        });
        expect(seenLabels).toEqual(["A", "B"]);

        unmount();
    });

    it("starts synchronously in useLayoutEffect on React Native when document is undefined", async () => {
        const origDocument = Object.getOwnPropertyDescriptor(
            globalThis,
            "document",
        );
        const origNavigator = Object.getOwnPropertyDescriptor(
            globalThis,
            "navigator",
        );
        try {
            Object.defineProperty(globalThis, "document", {
                value: undefined,
                configurable: true,
                writable: true,
            });
            Object.defineProperty(globalThis, "navigator", {
                value: { product: "ReactNative" },
                configurable: true,
                writable: true,
            });
            vi.resetModules();
            const mod = await import("./index");
            // Restore document before calling React Testing Library's render
            if (origDocument) {
                Object.defineProperty(globalThis, "document", origDocument);
            }

            const onPing = vi.fn<() => void>();
            const simple = createMachine<{
                state: "idle";
                event: { type: "PING" };
            }>({
                initialState: () => "idle",
                on: {
                    PING: {
                        actions: [() => onPing()],
                    },
                },
            });

            function Probe() {
                const service = mod.useBaseMachine(simple);
                useLayoutEffect(() => {
                    service.send({ type: "PING" });
                }, [service]);
                return null;
            }

            const { unmount } = render(<Probe />);
            expect(onPing).toHaveBeenCalledTimes(1);
            unmount();
        } finally {
            if (origDocument) {
                Object.defineProperty(globalThis, "document", origDocument);
            }
            if (origNavigator) {
                Object.defineProperty(globalThis, "navigator", origNavigator);
            }
        }
    });
});
