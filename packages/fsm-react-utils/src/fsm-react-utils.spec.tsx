import { createMachine } from "@pureform/fsm-core";
import { act, fireEvent, render } from "@testing-library/react";
import { StrictMode } from "react";
import { describe, expect, it, vi } from "vitest";

import { useBaseMachine, usePartRef } from "./index";

describe("@pureform/fsm-react-utils", () => {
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
});
