import { createMachine } from "@pureform/fsm-core";
import { describe, expect, it } from "vitest";

import type { Focus, Timer } from "./index";
import { createFakeHost, createTestMachine } from "./testing";

describe("@pureform/fsm-host", () => {
    it("provides controllable fake timers, focus, and dismissLayer for headless tests", () => {
        const host = createFakeHost();
        let fired = false;
        host.timer.setTimeout(() => {
            fired = true;
        }, 100);
        host.timer.advanceBy(50);
        expect(fired).toBe(false);
        host.timer.advanceBy(50);
        expect(fired).toBe(true);

        host.focus.focus("trigger");
        expect(host.focus.active).toBe("trigger");
        expect(host.focus.isFocusWithin("trigger")).toBe(true);

        const machine = createMachine<{
            state: "closed" | "open";
            event: { type: "OPEN" } | { type: "CLOSE" };
            host: { focus?: Focus; timer?: Timer };
        }>({
            initialState: () => "closed",
            states: {
                closed: {
                    on: {
                        OPEN: {
                            target: "open",
                            actions: [
                                ({ host: h }) => h.focus?.focus("content"),
                            ],
                        },
                    },
                },
                open: {
                    on: { CLOSE: "closed" },
                },
            },
        });

        const harness = createTestMachine(machine);
        harness.service.send({ type: "OPEN" });
        expect(harness.service.state.get()).toBe("open");
        expect(harness.host.focus.focused).toContain("content");
    });

    it("removes duplicate registrations by identity and tracks fieldsetDisabled per part", () => {
        const host = createFakeHost();
        const calls: string[] = [];
        const a = { onDismiss: () => calls.push("a") };
        const b = { onDismiss: () => calls.push("b") };

        const d1 = host.dismissLayer.register(a);
        const d2 = host.dismissLayer.register(b);
        const d3 = host.dismissLayer.register(a);
        d3();
        d3();
        host.dismissLayer.triggerEscape();
        expect(calls).toEqual(["b"]);
        d2();
        host.dismissLayer.triggerEscape();
        expect(calls).toEqual(["b", "a"]);
        d1();
        expect(host.dismissLayer.layers).toHaveLength(0);

        host.formControl.setFieldsetDisabled(true, "a");
        expect(host.formControl.isFieldsetDisabled?.("a")).toBe(true);
        expect(host.formControl.isFieldsetDisabled?.("b")).toBe(false);
        host.formControl.setFieldsetDisabled(false, "b");
        expect(host.formControl.isFieldsetDisabled?.("a")).toBe(true);
        host.formControl.setFieldsetDisabled(true);
        expect(host.formControl.isFieldsetDisabled?.("b")).toBe(true);
    });
});
