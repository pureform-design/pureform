import { beforeAll, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { Autocomplete } from ".";
import { PureformProvider } from "..";
import { animated } from "../engine";
import { presetRegistry } from "../testing/registry";
import type { TestRegistry } from "../testing/registry";
import { byTestId, interact, mount, settle } from "../testing/render";

let registry: TestRegistry;

beforeAll(async () => {
    registry = await presetRegistry(["autocomplete", "menu", "ripple"]);
});

const items = [
    { value: "par", label: "Paris" },
    { value: "pra", label: "Prague" },
    { value: "rom", label: "Rome" },
];

describe("Autocomplete", () => {
    it("closes suggestions and loses focus when clicking outside the autocomplete", async () => {
        await mount(
            <div style={{ width: 600, height: 600, position: "relative" }}>
                <PureformProvider
                    registry={registry}
                    engine={animated}
                    motion="reduce"
                >
                    <Autocomplete label="City" items={items} />
                </PureformProvider>
                <button
                    type="button"
                    data-testid="outside-btn"
                    style={{ marginTop: 200 }}
                >
                    Outside
                </button>
            </div>,
        );
        const input = byTestId("pf-autocomplete-input") as HTMLInputElement;
        await interact(() => userEvent.type(input, "p"));
        await settle(50);
        expect(document.querySelectorAll('[role="option"]').length).toBe(2);
        expect(document.activeElement).toBe(input);

        await interact(() => userEvent.click(byTestId("outside-btn")));
        await settle(300);
        expect(input.getAttribute("aria-expanded")).toBe("false");
        expect(document.activeElement).not.toBe(input);
        expect(document.querySelectorAll('[role="option"]').length).toBe(0);
    });

    it("closes suggestions and loses focus when clicking empty canvas outside the portal host", async () => {
        await mount(
            <div style={{ width: 600, height: 600 }}>
                <div style={{ position: "relative" }}>
                    <PureformProvider
                        registry={registry}
                        engine={animated}
                        motion="reduce"
                    >
                        <Autocomplete label="City" items={items} />
                    </PureformProvider>
                </div>
                <div
                    data-testid="outside-area"
                    style={{ width: 200, height: 200, marginTop: 200 }}
                />
            </div>,
        );
        const input = byTestId("pf-autocomplete-input") as HTMLInputElement;
        await interact(() => userEvent.type(input, "p"));
        await settle(50);
        expect(document.querySelectorAll('[role="option"]').length).toBe(2);
        expect(document.activeElement).toBe(input);

        await interact(() => userEvent.click(byTestId("outside-area")));
        await settle(300);
        expect(input.getAttribute("aria-expanded")).toBe("false");
        expect(document.activeElement).not.toBe(input);
        expect(document.querySelectorAll('[role="option"]').length).toBe(0);
    });

    it("keeps suggestions open when clicking inside the input and toggles closed on the arrow", async () => {
        await mount(
            <div style={{ width: 600, height: 600 }}>
                <PureformProvider
                    registry={registry}
                    engine={animated}
                    motion="reduce"
                >
                    <Autocomplete label="City" items={items} />
                </PureformProvider>
            </div>,
        );
        const input = byTestId("pf-autocomplete-input") as HTMLInputElement;
        await interact(() => userEvent.type(input, "p"));
        await settle(50);
        expect(input.getAttribute("aria-expanded")).toBe("true");

        await interact(() => userEvent.click(input));
        await settle(50);
        expect(input.getAttribute("aria-expanded")).toBe("true");
        expect(document.activeElement).toBe(input);

        await interact(() =>
            userEvent.click(
                document.querySelector('[aria-label="Show suggestions"]')!,
            ),
        );
        await settle(300);
        expect(input.getAttribute("aria-expanded")).toBe("false");
        expect(document.querySelectorAll('[role="option"]').length).toBe(0);
    });

    it("closes suggestions when tabbing focus out to another control", async () => {
        await mount(
            <div style={{ width: 600, height: 600 }}>
                <button type="button" data-testid="prev-btn">
                    Prev
                </button>
                <PureformProvider
                    registry={registry}
                    engine={animated}
                    motion="reduce"
                >
                    <Autocomplete label="City" items={items} />
                </PureformProvider>
            </div>,
        );
        const input = byTestId("pf-autocomplete-input") as HTMLInputElement;
        await interact(() => userEvent.type(input, "p"));
        await settle(50);
        expect(input.getAttribute("aria-expanded")).toBe("true");

        await interact(() => userEvent.tab({ shift: true }));
        await settle(300);
        expect(document.activeElement).toBe(byTestId("prev-btn"));
        expect(input.getAttribute("aria-expanded")).toBe("false");
        expect(document.querySelectorAll('[role="option"]').length).toBe(0);
    });
});
