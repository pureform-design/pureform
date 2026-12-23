import { describe, expect, it, vi } from "vitest";

import { createMachine, createPartRegistry, type MachineSchema } from "./index";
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
});
