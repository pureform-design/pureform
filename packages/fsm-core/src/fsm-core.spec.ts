import { describe, expect, it, vi } from "vitest";

import {
    createMachine,
    createPartRegistry,
    createService,
    type MachineSchema,
} from "./index";
import { createTestMachine } from "./testing";

describe("@pureform/fsm-core runtime", () => {
    it("runs transitions synchronously and queues re-entrant sends in FIFO order", () => {
        const order: string[] = [];
        const machine = createMachine({
            initialState: () => "idle",
            states: {
                idle: {
                    on: {
                        START: {
                            target: "loading",
                            actions: [
                                ({ send }) => {
                                    order.push("start:action");
                                    send({ type: "STEP_A" });
                                    send({ type: "STEP_B" });
                                },
                            ],
                        },
                    },
                },
                loading: {
                    entry: [() => order.push("loading:entry")],
                    on: {
                        STEP_A: {
                            target: "stepA",
                            actions: [() => order.push("stepA:action")],
                        },
                    },
                },
                stepA: {
                    on: {
                        STEP_B: {
                            target: "done",
                            actions: [() => order.push("stepB:action")],
                        },
                    },
                },
                done: {
                    entry: [() => order.push("done:entry")],
                },
            },
        });

        const { service } = createTestMachine(machine);
        expect(service.state.get()).toBe("idle");

        service.send({ type: "START" });
        // Synchronous: already in "done" without awaiting a microtask.
        expect(service.state.get()).toBe("done");
        expect(order).toEqual([
            "start:action",
            "loading:entry",
            "stepA:action",
            "stepB:action",
            "done:entry",
        ]);
    });

    it("supports hierarchical states, tags, LCA exit/entry, and effect cleanup", () => {
        const log: string[] = [];
        interface HierarchicalSchema extends MachineSchema {
            state: "closed" | "open.idle" | "open.searching";
            tag: "inactive" | "active" | "busy";
            event: { type: "OPEN" } | { type: "SEARCH" } | { type: "CLOSE" };
        }
        const machine = createMachine<HierarchicalSchema>({
            initialState: () => "closed",
            states: {
                closed: {
                    tags: ["inactive"],
                    on: { OPEN: "open" },
                },
                open: {
                    initial: "idle",
                    tags: ["active"],
                    entry: [() => log.push("enter:open")],
                    exit: [() => log.push("exit:open")],
                    effects: [
                        () => {
                            log.push("effect:open:start");
                            return () => log.push("effect:open:stop");
                        },
                    ],
                    on: { CLOSE: "closed" },
                    states: {
                        idle: {
                            entry: [() => log.push("enter:open.idle")],
                            exit: [() => log.push("exit:open.idle")],
                            on: { SEARCH: "open.searching" },
                        },
                        searching: {
                            tags: ["busy"],
                            entry: [() => log.push("enter:open.searching")],
                            exit: [() => log.push("exit:open.searching")],
                        },
                    },
                },
            },
        });

        const { service } = createTestMachine(machine);
        expect(service.state.matches("closed")).toBe(true);
        expect(service.state.hasTag("inactive")).toBe(true);

        service.send({ type: "OPEN" });
        expect(service.state.get()).toBe("open.idle");
        expect(service.state.matches("open")).toBe(true);
        expect(service.state.matches("open.idle")).toBe(true);
        expect(service.state.hasTag("active")).toBe(true);

        service.send({ type: "SEARCH" });
        expect(service.state.get()).toBe("open.searching");
        expect(service.state.hasTag("active")).toBe(true);
        expect(service.state.hasTag("busy")).toBe(true);

        service.send({ type: "CLOSE" });
        expect(service.state.get()).toBe("closed");

        // Transition open.idle -> open.searching must NOT exit/re-enter parent `open`.
        expect(log).toEqual([
            "effect:open:start",
            "enter:open",
            "enter:open.idle",
            "exit:open.idle",
            "enter:open.searching",
            "effect:open:stop",
            "exit:open.searching",
            "exit:open",
        ]);
    });

    it("handles uncontrolled and controlled bindables without controlled echo", () => {
        const onChange = vi.fn();
        const machine = createMachine<{
            props: {
                checked?: boolean | undefined;
                defaultChecked?: boolean | undefined;
                onCheckedChange?: ((next: boolean) => void) | undefined;
            };
            context: { checked: boolean };
            computed: { label: string };
            event: { type: "TOGGLE" };
            state: "ready";
        }>({
            initialState: () => "ready",
            context({ prop, bindable }) {
                return {
                    checked: bindable<boolean>(() => ({
                        value: prop("checked"),
                        defaultValue: prop("defaultChecked") ?? false,
                        onChange(next) {
                            prop("onCheckedChange")?.(next);
                        },
                    })),
                };
            },
            computed: {
                label: ({ context }) => (context.get("checked") ? "on" : "off"),
            },
            on: {
                TOGGLE: {
                    actions: [
                        ({ context }) => {
                            context.set("checked", !context.get("checked"));
                        },
                    ],
                },
            },
        });

        // Uncontrolled
        const uncontrolled = createTestMachine(machine, {
            defaultChecked: false,
            onCheckedChange: onChange,
        });
        expect(uncontrolled.service.context.get("checked")).toBe(false);
        expect(uncontrolled.service.computed("label")).toBe("off");
        uncontrolled.service.send({ type: "TOGGLE" });
        expect(uncontrolled.service.context.get("checked")).toBe(true);
        expect(uncontrolled.service.computed("label")).toBe("on");
        expect(onChange).toHaveBeenCalledTimes(1);
        expect(onChange).toHaveBeenCalledWith(true);

        // Controlled
        onChange.mockClear();
        const controlled = createTestMachine(machine, {
            checked: false,
            onCheckedChange: onChange,
        });
        controlled.service.send({ type: "TOGGLE" });
        expect(controlled.service.context.get("checked")).toBe(false);
        expect(onChange).toHaveBeenCalledTimes(1);
        expect(onChange).toHaveBeenCalledWith(true);

        // Prop update does NOT re-fire onChange
        controlled.service.updateProps({
            checked: true,
            onCheckedChange: onChange,
        });
        expect(controlled.service.context.get("checked")).toBe(true);
        expect(onChange).toHaveBeenCalledTimes(1);
    });

    it("preserves prop object references and runs watch/track on changes", () => {
        const refObj = { id: 1 };
        const watched = vi.fn();

        const machine = createMachine<{
            props: {
                source?: { id: number } | undefined;
                disabled?: boolean | undefined;
            };
            state: "idle";
        }>({
            initialState: () => "idle",
            watch({ track, prop }) {
                track(
                    () => [prop("disabled")],
                    () => watched(prop("disabled")),
                );
            },
        });

        const { service } = createTestMachine(machine, {
            source: refObj,
            disabled: false,
        });
        expect(service.prop("source")).toBe(refObj);
        expect(watched).not.toHaveBeenCalled();

        service.updateProps({ source: refObj, disabled: true });
        expect(service.prop("source")).toBe(refObj);
        expect(watched).toHaveBeenCalledTimes(1);
        expect(watched).toHaveBeenCalledWith(true);
    });

    it("bubbles guarded events to ancestor and root handlers when child guards fail", () => {
        const rootHandled = vi.fn();

        const machine = createMachine<{
            state: "pressed" | "idle";
            event: { type: "BLUR"; fromKeyboard: boolean };
        }>({
            initialState: () => "pressed",
            on: {
                BLUR: {
                    actions: [() => rootHandled()],
                },
            },
            states: {
                pressed: {
                    on: {
                        BLUR: {
                            guard: ({ event }) =>
                                event.type === "BLUR" && event.fromKeyboard,
                            target: "idle",
                        },
                    },
                },
                idle: {},
            },
        });

        const { service } = createTestMachine(machine);
        service.send({ type: "BLUR", fromKeyboard: false });
        expect(service.state.get()).toBe("pressed");
        expect(rootHandled).toHaveBeenCalledTimes(1);

        service.send({ type: "BLUR", fromKeyboard: true });
        expect(service.state.get()).toBe("idle");
        expect(rootHandled).toHaveBeenCalledTimes(1);
    });
});

describe("PartRegistry", () => {
    it("binds, unbinds, and notifies subscribers without DOM IDs", () => {
        const parts = createPartRegistry();
        const seen: unknown[] = [];
        const unsub = parts.subscribe("trigger", (t) => seen.push(t));

        const el = { tag: "button" };
        parts.bind("trigger", el);
        expect(parts.get("trigger")).toBe(el);
        expect(parts.has("trigger")).toBe(true);

        // Re-binding same target is a no-op.
        parts.bind("trigger", el);
        // Unbinding a stale target does not clobber the current one.
        parts.unbind("trigger", { tag: "other" });
        expect(parts.get("trigger")).toBe(el);

        parts.unbind("trigger", el);
        expect(parts.get("trigger")).toBeNull();
        expect(seen).toEqual([el, null]);

        unsub();
    });
});

describe("createMachine strong typing", () => {
    it("narrows per-event payloads in on-handlers and rejects invalid keys at compile time", () => {
        interface TypedSchema extends MachineSchema {
            context: { selected: string | null };
            state: "closed" | "open.idle" | "open.filtering";
            tag: "open";
            part: "trigger" | "content";
            event:
                | { type: "OPEN" }
                | { type: "SELECT"; value: string }
                | { type: "CLOSE" };
            action: "clearSelection";
            guard: "hasSelection";
        }

        const picked: string[] = [];
        const machine = createMachine<TypedSchema>({
            initialState: () => "closed",
            context: ({ bindable }) => ({
                selected: bindable<string | null>(() => ({
                    defaultValue: null,
                })),
            }),
            states: {
                closed: {
                    on: { OPEN: "open" },
                },
                open: {
                    initial: "idle",
                    tags: ["open"],
                    states: {
                        idle: {
                            on: {
                                SELECT: {
                                    guard: ({ event }) =>
                                        event.value.length > 0,
                                    actions: [
                                        ({ context, event, parts }) => {
                                            // `event` is narrowed to `{ type: "SELECT"; value: string }`
                                            picked.push(event.value);
                                            context.set(
                                                "selected",
                                                event.value,
                                            );
                                            parts.get("trigger");
                                            if (false as boolean) {
                                                // @ts-expect-error unknown part name
                                                parts.get("nonexistent");
                                                // @ts-expect-error unknown context key
                                                context.get("typo");
                                            }
                                        },
                                    ],
                                    target: "closed",
                                },
                            },
                        },
                        filtering: {},
                    },
                    on: {
                        CLOSE: {
                            guard: "hasSelection",
                            actions: ["clearSelection"],
                            target: "closed",
                        },
                    },
                },
            },
            implementations: {
                actions: {
                    clearSelection: ({ context }) =>
                        context.set("selected", null),
                },
                guards: {
                    hasSelection: ({ context }) =>
                        context.get("selected") !== null,
                },
            },
        });

        const { service } = createTestMachine(machine);
        service.send({ type: "OPEN" });
        expect(service.state.get()).toBe("open.idle");
        service.send({ type: "SELECT", value: "apple" });
        expect(picked).toEqual(["apple"]);
        expect(service.context.get("selected")).toBe("apple");
        expect(service.state.get()).toBe("closed");

        // Compile-time rejection checks (never executed).
        if (false as boolean) {
            createMachine<TypedSchema>({
                initialState: () => "closed",
                states: {
                    // @ts-expect-error invalid state key
                    unknownState: {},
                    closed: {},
                },
                implementations: {
                    // @ts-expect-error missing declared action "clearSelection"
                    actions: {},
                    guards: { hasSelection: () => true },
                },
            });
            createMachine<TypedSchema>({
                initialState: () => "closed",
                states: {
                    closed: {
                        on: {
                            // @ts-expect-error invalid target state
                            OPEN: "nowhere",
                        },
                    },
                },
                implementations: {
                    actions: { clearSelection: () => {} },
                    guards: { hasSelection: () => true },
                },
            });
        }
    });

    it("re-runs watchers triggered during an active watcher pass", () => {
        const seenA: boolean[] = [];
        const machine = createMachine<{
            props: { enabled: boolean };
            context: { a: boolean };
            state: "idle";
            event: { type: "NOOP" };
        }>({
            initialState: () => "idle",
            context: ({ bindable, prop }) => ({
                a: bindable(() => ({ defaultValue: prop("enabled") })),
            }),
            watch: ({ track, context, prop }) => {
                track(
                    () => [context.get("a")],
                    () => seenA.push(context.get("a")),
                );
                track(
                    () => [prop("enabled")],
                    () => context.set("a", prop("enabled")),
                );
            },
            states: { idle: {} },
        });

        const service = createService(machine, { props: { enabled: false } });
        service.start();
        service.updateProps({ enabled: true });
        expect(seenA).toEqual([true]);
        service.stop();
    });

    it("handles effect setup errors, cleanup errors, stop during transition, and startup sends safely", () => {
        // 1. Setup error releases earlier effects.
        const released: string[] = [];
        const failingSetup = createMachine<{
            state: "a" | "b";
            event: { type: "GO" };
        }>({
            initialState: () => "a",
            states: {
                a: { on: { GO: "b" } },
                b: {
                    effects: [
                        () => () => released.push("first"),
                        () => {
                            throw new Error("boom");
                        },
                    ],
                },
            },
        });
        const s1 = createService(failingSetup);
        s1.start();
        expect(() => s1.send({ type: "GO" })).toThrow("boom");
        expect(released).toEqual(["first"]);

        // 2. Stop runs all cleanups even when one throws, and state-exit cleanup calling stop does not double-dispose.
        const disposed: string[] = [];
        let s2Ref: { stop(): void } | null = null;
        const stopDuringExit = createMachine<{
            state: "a" | "b";
            event: { type: "GO" };
        }>({
            initialState: () => "a",
            states: {
                a: {
                    effects: [
                        () => () => {
                            disposed.push("a1");
                            s2Ref?.stop();
                            throw new Error("cleanup1");
                        },
                        () => () => disposed.push("a2"),
                    ],
                    on: {
                        GO: {
                            target: "b",
                            actions: [() => s2Ref?.stop()],
                        },
                    },
                },
                b: {
                    effects: [() => () => disposed.push("b")],
                },
            },
        });
        const s2 = createService(stopDuringExit);
        s2Ref = s2;
        s2.start();
        expect(() => s2.send({ type: "GO" })).toThrow("cleanup1");
        expect(disposed).toEqual(["a1", "a2"]);

        // 3. Startup sends are queued until initial effects finish registering cleanups.
        const log: string[] = [];
        const startupSend = createMachine<{
            state: "init" | "ready";
            event: { type: "READY" };
        }>({
            initialState: () => "init",
            states: {
                init: {
                    effects: [
                        ({ send }) => {
                            send({ type: "READY" });
                            return () => log.push("init-cleanup");
                        },
                    ],
                    on: { READY: "ready" },
                },
                ready: {
                    entry: [() => log.push("ready-entry")],
                },
            },
        });
        const s3 = createService(startupSend);
        s3.start();
        expect(s3.state.get()).toBe("ready");
        expect(log).toEqual(["init-cleanup", "ready-entry"]);
        s3.stop();

        // 4. Aborted queued events are cleared when an action throws.
        const eventsSeen: string[] = [];
        const throwWithQueue = createMachine<{
            state: "idle";
            event: { type: "BOOM" } | { type: "STEP" } | { type: "CANCEL" };
        }>({
            initialState: () => "idle",
            states: {
                idle: {
                    on: {
                        BOOM: {
                            actions: [
                                ({ send }) => {
                                    send({ type: "STEP" });
                                    throw new Error("fail");
                                },
                            ],
                        },
                        STEP: { actions: [() => eventsSeen.push("STEP")] },
                        CANCEL: { actions: [() => eventsSeen.push("CANCEL")] },
                    },
                },
            },
        });
        const s4 = createService(throwWithQueue);
        s4.start();
        expect(() => s4.send({ type: "BOOM" })).toThrow("fail");
        s4.send({ type: "CANCEL" });
        expect(eventsSeen).toEqual(["CANCEL"]);
        s4.stop();

        // 5. StateMatchValue includes intermediate parent paths for deep states.
        const deepMachine = createMachine<{
            state: "closed" | "open.menu.idle" | "open.menu.active";
            event: { type: "OPEN" };
        }>({
            initialState: () => "closed",
            states: {
                closed: { on: { OPEN: "open.menu.idle" } },
                open: {
                    states: {
                        menu: {
                            states: {
                                idle: {},
                                active: {},
                            },
                        },
                    },
                },
            },
        });
        const s5 = createService(deepMachine);
        s5.start();
        s5.send({ type: "OPEN" });
        expect(s5.state.matches("open")).toBe(true);
        expect(s5.state.matches("open.menu")).toBe(true);
        expect(s5.state.matches("open.menu.idle")).toBe(true);
        s5.stop();
    });
});
