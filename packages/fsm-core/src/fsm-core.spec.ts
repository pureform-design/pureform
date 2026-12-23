import { describe, expect, it, vi } from "vitest";

import {
    createListCollection,
    createMachine,
    createPartRegistry,
    createSelectionMemory,
    withDismissable,
    withHighlight,
    withInteraction,
    withPresence,
    withRovingFocus,
    withTypeahead,
} from "./index";
import { createFakePorts, createTestMachine } from "./testing";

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
        const machine = createMachine({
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

describe("ListCollection & SelectionMemory", () => {
    const items = [
        { value: "apple", label: "Apple" },
        { value: "apricot", label: "Apricot", disabled: true },
        { value: "banana", label: "Banana" },
        { value: "cherry", label: "Cherry" },
    ];

    it("navigates skipping disabled items and supports typeahead", () => {
        const col = createListCollection({ items });
        expect(col.firstValue).toBe("apple");
        expect(col.lastValue).toBe("cherry");
        expect(col.getNextValue("apple")).toBe("banana");
        expect(col.getPreviousValue("banana")).toBe("apple");
        expect(col.getByTypeahead("b", null)).toBe("banana");
        expect(col.getByTypeahead("c", "apple")).toBe("cherry");
    });

    it("retains selected items across filtered collections", () => {
        const full = createListCollection({ items });
        const memory = createSelectionMemory<(typeof items)[number]>();
        memory.remember(full, ["apple", "cherry"]);

        const filtered = full.filter((label) => label.startsWith("B"));
        expect(filtered.size).toBe(1);
        expect(memory.resolve(filtered, ["apple", "cherry"])).toEqual([
            items[0],
            items[3],
        ]);
    });
});

describe("Composable behaviors", () => {
    it("withInteraction emits press/release/hover/focus/reset cleanly", () => {
        const emitted: unknown[] = [];
        const ctrl = withInteraction(() => ({
            emit(interaction) {
                emitted.push(interaction);
            },
        }));

        const id = ctrl.press("mouse", { x: 10, y: 20 });
        ctrl.hoverEnter();
        ctrl.focus(true);
        ctrl.release(id);
        ctrl.reset();

        expect(emitted).toEqual([
            {
                type: "press",
                id: 1,
                origin: { x: 10, y: 20 },
                pointer: "mouse",
            },
            { type: "hoverEnter" },
            { type: "focus", visible: true },
            { type: "release", id: 1 },
            { type: "hoverExit" },
            { type: "blur" },
        ]);
    });

    it("withHighlight and withRovingFocus handle looping and RTL", () => {
        const col = createListCollection({
            items: [
                { value: "a", label: "A" },
                { value: "b", label: "B" },
                { value: "c", label: "C" },
            ],
        });

        expect(
            withHighlight({ collection: col, current: "c", loop: true }).next(),
        ).toBe("a");
        expect(
            withHighlight({
                collection: col,
                current: "c",
                loop: false,
            }).next(),
        ).toBe("c");

        const rtl = withRovingFocus({
            collection: col,
            current: "b",
            orientation: "horizontal",
            dir: "rtl",
        });
        expect(rtl.onKey("ArrowRight")).toBe("a");
        expect(rtl.onKey("ArrowLeft")).toBe("c");
        expect(rtl.onKey("Home")).toBe("a");
        expect(rtl.onKey("End")).toBe("c");
    });

    it("withTypeahead buffers characters and resets after timeout", () => {
        const ports = createFakePorts();
        const col = createListCollection({
            items: [
                { value: "ca", label: "Canada" },
                { value: "cl", label: "Chile" },
                { value: "cn", label: "China" },
            ],
        });

        const ta = withTypeahead({ timer: ports.timer, timeoutMs: 300 });
        expect(ta.push("c", col, null)).toBe("ca");
        expect(ta.push("h", col, "ca")).toBe("cl");
        expect(ta.push("i", col, "cl")).toBe("cl");
        expect(ta.push("n", col, "cl")).toBe("cn");

        ports.timer.advanceBy(350);
        expect(ta.push("c", col, "cn")).toBe("ca");
    });

    it("withDismissable and withPresence coordinate fake ports", () => {
        const ports = createFakePorts();
        const dismissed = vi.fn();
        const unsubDismiss = withDismissable(ports.dismissLayer, {
            onDismiss: dismissed,
        });
        ports.dismissLayer.triggerEscape();
        expect(dismissed).toHaveBeenCalledTimes(1);
        unsubDismiss();

        const exited = vi.fn();
        withPresence(ports.presence, "content", exited);
        expect(exited).not.toHaveBeenCalled();
        ports.presence.finishExit();
        expect(exited).toHaveBeenCalledTimes(1);
    });
});
