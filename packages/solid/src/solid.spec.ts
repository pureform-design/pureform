import {
    createComponent,
    createRoot,
    flush,
    type Element as SolidElement,
} from "solid-js";
import { describe, expect, test } from "vitest";

import {
    createInteractionSource,
    createPartContext,
    ProvidedTokens,
    useControllable,
    useInteractionState,
    useProvidedTokens,
} from "./index";

const resolveTree = (node: unknown): SolidElement => {
    let current = node;
    while (typeof current === "function") {
        current = (current as () => unknown)();
    }
    return current as SolidElement;
};

describe("@pureform/solid", () => {
    test("useControllable tracks controlled vs uncontrolled state and reset reason", () => {
        createRoot((dispose) => {
            const changes: Array<{ checked: boolean; reason?: string }> = [];
            const state = useControllable<"checked", boolean>(
                "Checkbox",
                "checked",
                {
                    defaultChecked: true,
                    onCheckedChange: (d) => changes.push(d),
                },
            );
            expect(state.controlled()).toBe(false);
            expect(state.defaultValue).toBe(true);
            expect(state.resetsTo()).toBe(true);

            state.reset(() => {
                state.machineProps().onCheckedChange({ checked: false });
            });
            expect(changes).toEqual([{ checked: false, reason: "reset" }]);
            dispose();
        });
    });

    test("ProvidedTokens merges nested token maps per component", () => {
        createRoot((dispose) => {
            let observed: Readonly<Record<string, string | number>> | undefined;
            function Reader() {
                observed = useProvidedTokens("button")();
                return null;
            }
            resolveTree(
                createComponent(ProvidedTokens, {
                    tokens: { button: { gap: 8, padding: 12 } },
                    get children() {
                        return resolveTree(
                            createComponent(ProvidedTokens, {
                                tokens: { button: { gap: 16 } },
                                get children() {
                                    return resolveTree(
                                        createComponent(Reader, {}),
                                    );
                                },
                            }),
                        );
                    },
                }),
            );
            expect(observed).toEqual({ gap: 16, padding: 12 });
            dispose();
        });
    });

    test("createInteractionSource and useInteractionState track emitted interactions", () => {
        createRoot((dispose) => {
            const source = createInteractionSource();
            const state = useInteractionState(source);
            flush();
            expect(state().hovered).toBe(false);
            source.emit({ type: "hoverEnter" });
            flush();
            expect(state().hovered).toBe(true);
            dispose();
        });
    });

    test("createPartContext provides values inside Root and throws outside", () => {
        createRoot((dispose) => {
            const Ctx = createPartContext<{ id: string }>("Button");
            expect(() => Ctx.use("Label")).toThrow(
                "pureform: <Button.Label> must be inside <Button.Root>.",
            );
            let read: { id: string } | undefined;
            resolveTree(
                createComponent(Ctx.Provider, {
                    value: { id: "btn-1" },
                    get children() {
                        read = Ctx.use("Label");
                        return null;
                    },
                }),
            );
            expect(read).toEqual({ id: "btn-1" });
            dispose();
        });
    });
});
