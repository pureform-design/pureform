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
});
