import { act, render, renderHook } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import {
    createPartContext,
    ProvidedTokens,
    useControllable,
    useInteractionSource,
    useInteractionState,
    useProvidedTokens,
} from "./index";

describe("@pureform/react", () => {
    test("useControllable tracks controlled vs uncontrolled state and reset reason", () => {
        const changes: Array<{ checked: boolean; reason?: string }> = [];
        const { result } = renderHook(() =>
            useControllable<"checked", boolean>("Checkbox", "checked", {
                defaultChecked: true,
                onCheckedChange: (d) => changes.push(d),
            }),
        );
        expect(result.current.controlled).toBe(false);
        expect(result.current.defaultValue).toBe(true);
        expect(result.current.resetsTo).toBe(true);

        result.current.reset(() => {
            result.current.machineProps.onCheckedChange({ checked: false });
        });
        expect(changes).toEqual([{ checked: false, reason: "reset" }]);
    });

    test("ProvidedTokens merges nested token maps per component", () => {
        let observed: Readonly<Record<string, string | number>> | undefined;
        function Reader() {
            observed = useProvidedTokens("button");
            return null;
        }
        render(
            <ProvidedTokens tokens={{ button: { gap: 8, padding: 12 } }}>
                <ProvidedTokens tokens={{ button: { gap: 16 } }}>
                    <Reader />
                </ProvidedTokens>
            </ProvidedTokens>,
        );
        expect(observed).toEqual({ gap: 16, padding: 12 });
    });

    test("useInteractionSource and useInteractionState track emitted interactions", () => {
        const { result } = renderHook(() => {
            const source = useInteractionSource();
            const state = useInteractionState(source);
            return { source, state };
        });
        expect(result.current.state.hovered).toBe(false);
        act(() => {
            result.current.source.emit({ type: "hoverEnter" });
        });
        expect(result.current.state.hovered).toBe(true);
    });

    test("createPartContext provides values inside Root and throws outside", () => {
        const Ctx = createPartContext<{ id: string }>("Button");
        expect(() => renderHook(() => Ctx.use("Label"))).toThrow(
            "pureform: <Button.Label> must be inside <Button.Root>.",
        );
        const { result } = renderHook(() => Ctx.use("Label"), {
            wrapper: ({ children }) => (
                <Ctx.Provider value={{ id: "btn-1" }}>{children}</Ctx.Provider>
            ),
        });
        expect(result.current).toEqual({ id: "btn-1" });
    });
});
