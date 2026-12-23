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
});
