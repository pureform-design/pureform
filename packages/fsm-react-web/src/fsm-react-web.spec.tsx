import { createMachine } from "@pureform/fsm-core";
import { act, fireEvent, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { normalizeReactProps, useMachine, usePartRef } from "./index";

describe("@pureform/fsm-react-web", () => {
    it("wires fsm-web host and supports consumer preventDefault()", () => {
        const machine = createMachine<{
            context: { count: number };
            event: { type: "INC" };
            state: "ready";
        }>({
            initialState: () => "ready",
            context({ bindable }) {
                return {
                    count: bindable<number>(() => ({ defaultValue: 0 })),
                };
            },
            on: {
                INC: {
                    actions: [
                        ({ context }) =>
                            context.set("count", context.get("count") + 1),
                    ],
                },
            },
        });

        const preventSpy = vi.fn((e: React.MouseEvent) => e.preventDefault());

        function Counter({ cancel }: { cancel: boolean }) {
            const service = useMachine(machine);
            const ref = usePartRef(service, "button");
            const props = normalizeReactProps(
                {
                    class: "pf-btn",
                    ref,
                    onClick: () => service.send({ type: "INC" }),
                },
                cancel ? { onClick: preventSpy } : undefined,
            );
            return (
                <button type="button" data-testid="btn" {...props}>
                    {service.context.get("count")}
                </button>
            );
        }

        const { getByTestId, rerender } = render(<Counter cancel={false} />);
        expect(getByTestId("btn").className).toBe("pf-btn");
        act(() => {
            fireEvent.click(getByTestId("btn"));
        });
        expect(getByTestId("btn").textContent).toBe("1");

        rerender(<Counter cancel={true} />);
        act(() => {
            fireEvent.click(getByTestId("btn"));
        });
        expect(preventSpy).toHaveBeenCalledTimes(1);
        expect(getByTestId("btn").textContent).toBe("1");
    });
});
