import { createMachine } from "@pureform/fsm-core";
import {
    createEffect,
    createMemo,
    createRoot,
    createSignal,
    flush,
} from "solid-js";
import { attribution } from "solid-js/attribution";
import { describe, expect, it, vi } from "vitest";

import { useBaseMachine } from "./index";

describe("@pureform/fsm-solid", () => {
    it("runs machine reactively with Solid 2 signals and zero DOM", () => {
        const counter = createMachine<{
            props: { step?: number | undefined };
            context: { count: number };
            state: "active";
            event: { type: "INC" };
        }>({
            initialState: () => "active",
            context: ({ bindable }) => ({
                count: bindable(() => ({ defaultValue: 0 })),
            }),
            states: {
                active: {
                    on: {
                        INC: {
                            actions: [
                                ({ context, prop }) => {
                                    context.set(
                                        "count",
                                        context.get("count") +
                                            (prop("step") ?? 1),
                                    );
                                },
                            ],
                        },
                    },
                },
            },
        });

        createRoot((dispose) => {
            const [step, setStep] = createSignal(1, { ownedWrite: true });
            const service = useBaseMachine(counter, () => ({ step: step() }));
            service.start();

            service.send({ type: "INC" });
            expect(service.context.get("count")).toBe(1);

            setStep(5);
            flush();
            service.send({ type: "INC" });
            expect(service.context.get("count")).toBe(6);

            dispose();
        });
    });

    it("untracks service.send so synchronous events inside a memo do not leak dependencies", () => {
        const toggle = createMachine<{
            props: { label?: string | undefined };
            state: "off" | "on";
            event: { type: "FLIP" };
        }>({
            initialState: () => "off",
            states: {
                off: {
                    on: {
                        FLIP: {
                            target: "on",
                            actions: [({ prop }) => void prop("label")],
                        },
                    },
                },
                on: {
                    on: {
                        FLIP: {
                            target: "off",
                            actions: [({ prop }) => void prop("label")],
                        },
                    },
                },
            },
        });

        createRoot((dispose) => {
            const [label, setLabel] = createSignal("a", { ownedWrite: true });
            const service = useBaseMachine(toggle, () => ({ label: label() }));
            service.start();

            let memoRuns = 0;
            const outer = createMemo(() => {
                memoRuns++;
                service.send({ type: "FLIP" });
                return memoRuns;
            });

            expect(outer()).toBe(1);
            expect(service.state.get()).toBe("on");

            setLabel("b");
            flush();
            expect(outer()).toBe(1);
            expect(memoRuns).toBe(1);

            dispose();
        });
    });

    it("updates controlled props in a single flush without EFFECT_RELAY_TEAR", () => {
        const dialogLike = createMachine<{
            props: { open?: boolean | undefined };
            state: "closed" | "open";
            event: { type: "CONTROLLED.OPEN" } | { type: "CONTROLLED.CLOSE" };
        }>({
            initialState: ({ prop }) => (prop("open") ? "open" : "closed"),
            watch({ track, prop, state, send }) {
                track(
                    () => [prop("open")],
                    () => {
                        const controlled = prop("open");
                        if (controlled === undefined) return;
                        const isOpen = state.matches("open");
                        if (controlled && !isOpen) {
                            send({ type: "CONTROLLED.OPEN" });
                        } else if (!controlled && isOpen) {
                            send({ type: "CONTROLLED.CLOSE" });
                        }
                    },
                );
            },
            states: {
                closed: {
                    on: {
                        "CONTROLLED.OPEN": { target: "open" },
                    },
                },
                open: {
                    on: {
                        "CONTROLLED.CLOSE": { target: "closed" },
                    },
                },
            },
        });

        const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
        const release = attribution.enable({ log: false, checks: false });
        try {
            createRoot((dispose) => {
                const [open, setOpen] = createSignal(false, {
                    ownedWrite: true,
                });
                const service = useBaseMachine(dialogLike, () => ({
                    open: open(),
                }));
                let runs = 0;
                const api = createMemo(() => {
                    runs++;
                    return {
                        propOpen: service.prop("open"),
                        stateOpen: service.state.matches("open"),
                    };
                });
                createEffect(api, () => {});

                flush();
                expect(api()).toEqual({ propOpen: false, stateOpen: false });
                runs = 0;

                for (const next of [true, false, true, false]) {
                    setOpen(next);
                    flush();
                    expect(api()).toEqual({
                        propOpen: next,
                        stateOpen: next,
                    });
                }

                expect(runs).toBe(4);
                dispose();
            });
        } finally {
            release();
        }

        const relays = warn.mock.calls.filter(([message]) =>
            String(message).startsWith("[EFFECT_RELAY_TEAR]"),
        );
        warn.mockRestore();
        expect(relays).toEqual([]);
    });

    it("syncs bindable-only readers without subscribing them to unrelated props", () => {
        const dialogLike = createMachine<{
            props: {
                open?: boolean | undefined;
                label?: string | undefined;
            };
            state: "closed" | "open";
            event: { type: "CONTROLLED.OPEN" } | { type: "CONTROLLED.CLOSE" };
        }>({
            initialState: ({ prop }) => (prop("open") ? "open" : "closed"),
            watch({ track, prop, state, send }) {
                track(
                    () => [prop("open")],
                    () => {
                        const controlled = prop("open");
                        if (controlled === undefined) return;
                        if (controlled && !state.matches("open")) {
                            send({ type: "CONTROLLED.OPEN" });
                        } else if (!controlled && state.matches("open")) {
                            send({ type: "CONTROLLED.CLOSE" });
                        }
                    },
                );
            },
            states: {
                closed: { on: { "CONTROLLED.OPEN": { target: "open" } } },
                open: { on: { "CONTROLLED.CLOSE": { target: "closed" } } },
            },
        });

        const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
        const release = attribution.enable({ log: false, checks: false });
        try {
            createRoot((dispose) => {
                const [open, setOpen] = createSignal(false, {
                    ownedWrite: true,
                });
                const [label, setLabel] = createSignal("a", {
                    ownedWrite: true,
                });
                const service = useBaseMachine(dialogLike, () => ({
                    open: open(),
                    label: label(),
                }));

                let combinedRuns = 0;
                const combined = createMemo(() => {
                    combinedRuns++;
                    return {
                        open: open(),
                        stateOpen: service.state.matches("open"),
                    };
                });
                let stateOnlyRuns = 0;
                const stateOnly = createMemo(() => {
                    stateOnlyRuns++;
                    return service.state.matches("open");
                });
                createEffect(combined, () => {});
                createEffect(stateOnly, () => {});

                flush();
                combinedRuns = 0;
                stateOnlyRuns = 0;

                for (const next of [true, false, true, false]) {
                    setOpen(next);
                    flush();
                    expect(combined()).toEqual({ open: next, stateOpen: next });
                }
                expect(combinedRuns).toBe(4);
                expect(stateOnlyRuns).toBe(4);

                // Changing an unrelated prop must not re-run a memo that only reads state.
                setLabel("b");
                flush();
                expect(stateOnlyRuns).toBe(4);

                dispose();
            });
        } finally {
            release();
        }

        const relays = warn.mock.calls.filter(([message]) =>
            String(message).startsWith("[EFFECT_RELAY_TEAR]"),
        );
        warn.mockRestore();
        expect(relays).toEqual([]);
    });

    it("runs watch side effects and user signal writes without owned-scope errors or relay tears", () => {
        const selectLike = createMachine<{
            props: {
                value?: string | undefined;
                onSync?: ((value: string) => void) | undefined;
            };
            context: {
                value: string;
                highlighted: string | null;
            };
            state: "idle";
            event: { type: "NOOP" };
        }>({
            initialState: () => "idle",
            context: ({ bindable, prop }) => ({
                value: bindable(() => ({
                    defaultValue: "",
                    value: prop("value"),
                })),
                highlighted: bindable<string | null>(() => ({
                    defaultValue: "a",
                })),
            }),
            watch({ track, context, prop }) {
                track(
                    () => [context.get("value")],
                    () => {
                        const current = context.get("value");
                        context.set("highlighted", current);
                        prop("onSync")?.(current);
                    },
                );
            },
            states: { idle: {} },
        });

        const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
        const release = attribution.enable({ log: false, checks: false });
        try {
            createRoot((dispose) => {
                const [val, setVal] = createSignal("a", { ownedWrite: true });
                // Intentionally without ownedWrite to verify watch callbacks can write user signals.
                const [synced, setSynced] = createSignal("a");

                const service = useBaseMachine(selectLike, () => ({
                    value: val(),
                    onSync: (next) => setSynced(next),
                }));

                let runs = 0;
                const api = createMemo(() => {
                    runs++;
                    return {
                        value: service.context.get("value"),
                        highlighted: service.context.get("highlighted"),
                    };
                });
                createEffect(api, () => {});

                flush();
                runs = 0;

                for (const next of ["b", "c", "d", "e"]) {
                    setVal(next);
                    flush();
                    expect(api()).toEqual({ value: next, highlighted: next });
                    expect(synced()).toBe(next);
                }
                expect(runs).toBe(4);

                dispose();
            });
        } finally {
            release();
        }

        const relays = warn.mock.calls.filter(([message]) =>
            String(message).startsWith("[EFFECT_RELAY_TEAR]"),
        );
        warn.mockRestore();
        expect(relays).toEqual([]);
    });

    it("still flushes watch on prop changes when no memo reads the service", () => {
        const watched: string[] = [];
        const watcher = createMachine<{
            props: { tag?: string | undefined };
            state: "idle";
            event: { type: "NOOP" };
        }>({
            initialState: () => "idle",
            watch({ track, prop }) {
                track(
                    () => [prop("tag")],
                    () => {
                        const tag = prop("tag");
                        if (tag !== undefined) watched.push(tag);
                    },
                );
            },
            states: { idle: {} },
        });

        createRoot((dispose) => {
            const [tag, setTag] = createSignal("one", { ownedWrite: true });
            useBaseMachine(watcher, () => ({ tag: tag() }));

            flush();
            expect(watched).toEqual([]);

            setTag("two");
            flush();
            setTag("three");
            flush();
            expect(watched).toEqual(["two", "three"]);

            dispose();
        });
    });

    it("tracks controlled bindable values in watch across defined -> undefined -> defined transitions", () => {
        const watched: string[] = [];
        const controllable = createMachine<{
            props: { value?: string | undefined };
            context: { value: string };
            state: "idle";
            event: { type: "NOOP" };
        }>({
            initialState: () => "idle",
            context: ({ bindable, prop }) => ({
                value: bindable(() => ({
                    defaultValue: "default",
                    value: prop("value"),
                })),
            }),
            watch({ track, context }) {
                track(
                    () => [context.get("value")],
                    () => {
                        watched.push(context.get("value"));
                    },
                );
            },
            states: { idle: {} },
        });

        createRoot((dispose) => {
            const [val, setVal] = createSignal<string | undefined>("a", {
                ownedWrite: true,
            });
            const service = useBaseMachine(controllable, () => ({
                value: val(),
            }));
            const api = createMemo(() => service.context.get("value"));
            createEffect(api, () => {});

            flush();
            expect(api()).toBe("a");

            setVal(undefined);
            flush();
            expect(api()).toBe("a");

            setVal("b");
            flush();
            expect(api()).toBe("b");
            expect(watched).toEqual(["b"]);

            setVal("c");
            flush();
            expect(api()).toBe("c");
            expect(watched).toEqual(["b", "c"]);

            dispose();
        });
    });

    it("applies pending controlled prop changes before processing an event that throws", () => {
        const dialogLike = createMachine<{
            props: {
                open?: boolean | undefined;
                onClose?: (() => void) | undefined;
            };
            state: "closed" | "open";
            event:
                | { type: "CLOSE" }
                | { type: "CONTROLLED.OPEN" }
                | { type: "CONTROLLED.CLOSE" };
        }>({
            initialState: ({ prop }) => (prop("open") ? "open" : "closed"),
            watch({ track, prop, state, send }) {
                track(
                    () => [prop("open")],
                    () => {
                        const controlled = prop("open");
                        if (controlled === undefined) return;
                        if (controlled && !state.matches("open")) {
                            send({ type: "CONTROLLED.OPEN" });
                        } else if (!controlled && state.matches("open")) {
                            send({ type: "CONTROLLED.CLOSE" });
                        }
                    },
                );
            },
            states: {
                closed: {
                    on: {
                        "CONTROLLED.OPEN": { target: "open" },
                    },
                },
                open: {
                    on: {
                        CLOSE: {
                            actions: [({ prop }) => prop("onClose")?.()],
                        },
                        "CONTROLLED.CLOSE": { target: "closed" },
                    },
                },
            },
        });

        createRoot((dispose) => {
            const [open, setOpen] = createSignal(true, { ownedWrite: true });
            const service = useBaseMachine(dialogLike, () => ({
                open: open(),
                onClose: () => {
                    throw new Error("boom");
                },
            }));

            flush();
            expect(service.state.matches("open")).toBe(true);

            // Pending parent update is preserved even if an event dispatched
            // before flush throws.
            setOpen(false);
            expect(() => service.send({ type: "CLOSE" })).toThrow("boom");
            flush();
            expect(service.state.matches("closed")).toBe(true);

            dispose();
        });
    });
});
