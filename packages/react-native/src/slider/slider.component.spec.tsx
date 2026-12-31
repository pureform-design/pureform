import { testIds } from "@pureform/anatomy";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";

import { Slider } from ".";
import { PureformProvider } from "..";
import { presetRegistry } from "../testing/registry";
import type { TestRegistry } from "../testing/registry";
import { interact, mount } from "../testing/render";

const ids = testIds.slider;

let registry: TestRegistry;

beforeAll(async () => {
    registry = await presetRegistry(["slider", "ripple"]);
});

const withRegistry = (view: React.ReactNode) =>
    mount(
        <PureformProvider registry={registry} motion="reduce">
            {view}
        </PureformProvider>,
    );

const all = (id: string) => [
    ...document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`),
];

describe("Slider on React Native", () => {
    it("shows keyboard value feedback and removes it on blur", async () => {
        await withRegistry(
            <Slider valueIndicator defaultValue={[40]} aria-label="Volume" />,
        );
        const root = all(ids.root)[0]!;
        expect(all(ids.valueIndicator)).toHaveLength(0);
        await interact(() => root.focus());
        expect(all(ids.valueIndicator)).toHaveLength(1);
        await interact(() => userEvent.keyboard("{ArrowRight}"));
        expect(all(ids.valueIndicator)[0]!.textContent).toBe("41");
        await interact(() => root.blur());
        expect(all(ids.valueIndicator)).toHaveLength(0);
    });

    it("takes a function of each thumb and marker in their style and slotProps", async () => {
        await withRegistry(
            <Slider
                aria-label="Range"
                defaultValue={[1, 3]}
                min={0}
                max={4}
                stops
                style={{
                    handle: (thumb) =>
                        thumb.value === 3 ? { opacity: 0.5 } : undefined,
                    marker: (marker) => ({ opacity: marker.index / 4 }),
                    track: { opacity: 0.25 },
                }}
                slotProps={{
                    handle: (thumb) => ({
                        accessibilityHint: `thumb ${thumb.index}`,
                    }),
                }}
            />,
        );
        const handles = all(ids.handle);
        expect(handles.map((each) => getComputedStyle(each).opacity)).toEqual([
            "1",
            "0.5",
        ]);
        expect(all(ids.marker)[2]!.style.opacity).toBe("0.5");
        expect(getComputedStyle(all(ids.track)[0]!).opacity).toBe("0.25");
    });

    it("enforces readOnly on keyboard and pointer input", async () => {
        const onValueChange = vi.fn();
        await withRegistry(
            <Slider
                readOnly
                defaultValue={[40]}
                aria-label="Locked"
                onValueChange={onValueChange}
            />,
        );
        const root = all(ids.root)[0]!;
        await interact(() => root.focus());
        await interact(() => userEvent.keyboard("{ArrowRight}"));
        await interact(() => userEvent.keyboard("{End}"));
        expect(onValueChange).not.toHaveBeenCalled();
        expect(root.getAttribute("aria-valuenow")).toBe("40");
    });

    it("follows the swapped thumb while dragging with thumbCollisionBehavior='swap'", async () => {
        const changes: number[][] = [];
        await withRegistry(
            <Slider
                aria-label="Range"
                defaultValue={[30, 50]}
                min={0}
                max={100}
                step={10}
                thumbCollisionBehavior="swap"
                onValueChange={({ value }) => {
                    if (Array.isArray(value)) changes.push(value);
                }}
            />,
        );
        const root = all(ids.root)[0]!;
        const rect = root.getBoundingClientRect();
        const xOf = (pct: number) => rect.left + rect.width * (pct / 100);
        const y = rect.top + rect.height / 2;

        // Grab thumb 0 at 30, drag past thumb 1 to 60 ([50, 60]), then continue to 70 ([50, 70]).
        await interact(() => {
            root.dispatchEvent(
                new MouseEvent("mousedown", {
                    bubbles: true,
                    button: 0,
                    clientX: xOf(30),
                    clientY: y,
                    buttons: 1,
                }),
            );
            document.dispatchEvent(
                new MouseEvent("mousemove", {
                    bubbles: true,
                    button: 0,
                    clientX: xOf(60),
                    clientY: y,
                    buttons: 1,
                }),
            );
            document.dispatchEvent(
                new MouseEvent("mousemove", {
                    bubbles: true,
                    button: 0,
                    clientX: xOf(70),
                    clientY: y,
                    buttons: 1,
                }),
            );
            document.dispatchEvent(
                new MouseEvent("mouseup", {
                    bubbles: true,
                    button: 0,
                    clientX: xOf(70),
                    clientY: y,
                }),
            );
        });

        expect(changes.at(-2)).toEqual([50, 60]);
        expect(changes.at(-1)).toEqual([50, 70]);
    });

    it("does not leave dragging active when async measure resolves after release", async () => {
        const changes: number[][] = [];
        await withRegistry(
            <Slider
                aria-label="Async measure"
                defaultValue={[50]}
                max={100}
                min={0}
                onValueChange={({ value }) => {
                    if (Array.isArray(value)) changes.push(value);
                }}
                step={10}
            />,
        );

        const root = all(ids.root)[0]!;
        const rect = root.getBoundingClientRect();
        const xOf = (value: number) => rect.left + (value / 100) * rect.width;
        const y = rect.top + rect.height / 2;

        // Simulate a native device where getBoundingClientRect is absent and measure() resolves asynchronously.
        let pendingMeasure:
            | ((
                  x: number,
                  y: number,
                  width: number,
                  height: number,
                  left: number,
                  top: number,
              ) => void)
            | undefined;
        const originalGetRect = root.getBoundingClientRect.bind(root);
        Object.defineProperty(root, "getBoundingClientRect", {
            configurable: true,
            value: undefined,
        });
        Object.defineProperty(root, "measure", {
            configurable: true,
            value: (cb: typeof pendingMeasure) => {
                pendingMeasure = cb;
            },
        });

        try {
            await interact(() => {
                root.dispatchEvent(
                    new MouseEvent("mousedown", {
                        bubbles: true,
                        button: 0,
                        clientX: xOf(80),
                        clientY: y,
                        buttons: 1,
                    }),
                );
                document.dispatchEvent(
                    new MouseEvent("mouseup", {
                        bubbles: true,
                        button: 0,
                        clientX: xOf(80),
                        clientY: y,
                    }),
                );
            });

            expect(pendingMeasure).toBeTypeOf("function");

            // Late measure resolves after release: tap completes and returns machine to idle.
            await interact(() => {
                pendingMeasure!(
                    0,
                    0,
                    rect.width,
                    rect.height,
                    rect.left,
                    rect.top,
                );
            });
            expect(changes.at(-1)).toEqual([80]);

            // Keyboard input still works because the machine is not stuck in dragging.
            await interact(() => {
                root.focus();
                root.dispatchEvent(
                    new KeyboardEvent("keydown", {
                        bubbles: true,
                        key: "ArrowRight",
                    }),
                );
            });
            expect(changes.at(-1)).toEqual([90]);
        } finally {
            Object.defineProperty(root, "getBoundingClientRect", {
                configurable: true,
                value: originalGetRect,
            });
        }
    });
});
