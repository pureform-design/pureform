import { createMachine } from "@pureform/fsm-core";
import { createRoot, createSignal, flush } from "solid-js";
import { describe, expect, it } from "vitest";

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
});
