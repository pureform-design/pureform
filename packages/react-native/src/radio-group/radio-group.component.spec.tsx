import type { ReactNode } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";

import { PureformProvider } from "..";
import type { TestRegistry } from "../testing/registry";
import { presetRegistry } from "../testing/registry";
import { byTestId, mount } from "../testing/render";
import { Radio, RadioGroup } from "./radio-group";

let registry: TestRegistry;

beforeAll(async () => {
    registry = await presetRegistry(["radioGroup", "radio", "ripple"]);
});

const render = (view: ReactNode) =>
    mount(
        <PureformProvider registry={registry} motion="reduce">
            {view}
        </PureformProvider>,
    );

describe("RadioGroup", () => {
    it("selects radios exclusively in uncontrolled mode and fires onValueChange", async () => {
        const onValueChange = vi.fn();
        await render(
            <RadioGroup defaultValue="a" onValueChange={onValueChange}>
                <Radio value="a" aria-label="Option A" />
                <Radio value="b" aria-label="Option B" />
                <Radio value="c" aria-label="Option C" disabled />
            </RadioGroup>,
        );
        const radios = [...document.querySelectorAll('[role="radio"]')];
        expect(radios).toHaveLength(3);
        expect(radios[0]?.getAttribute("aria-checked")).toBe("true");
        expect(radios[1]?.getAttribute("aria-checked")).toBe("false");

        await userEvent.click(radios[1]!);
        expect(onValueChange).toHaveBeenCalledWith({ value: "b" });
        expect(radios[0]?.getAttribute("aria-checked")).toBe("false");
        expect(radios[1]?.getAttribute("aria-checked")).toBe("true");

        await userEvent.click(radios[2]!, { force: true });
        expect(onValueChange).toHaveBeenCalledTimes(1);
        expect(radios[2]?.getAttribute("aria-checked")).toBe("false");
    });

    it("supports controlled value", async () => {
        const onValueChange = vi.fn();
        await render(
            <RadioGroup value="a" onValueChange={onValueChange}>
                <Radio value="a" aria-label="Option A" />
                <Radio value="b" aria-label="Option B" />
            </RadioGroup>,
        );
        const radios = [...document.querySelectorAll('[role="radio"]')];
        await userEvent.click(radios[1]!);
        expect(onValueChange).toHaveBeenCalledWith({ value: "b" });
        expect(radios[0]?.getAttribute("aria-checked")).toBe("true");
        expect(radios[1]?.getAttribute("aria-checked")).toBe("false");
    });

    it("disables all radios when the group is disabled", async () => {
        const onValueChange = vi.fn();
        await render(
            <RadioGroup defaultValue="a" disabled onValueChange={onValueChange}>
                <Radio value="a" aria-label="Option A" />
                <Radio value="b" aria-label="Option B" />
            </RadioGroup>,
        );
        const radios = [...document.querySelectorAll('[role="radio"]')];
        expect(radios[1]?.getAttribute("aria-disabled")).toBe("true");
        await userEvent.click(radios[1]!, { force: true });
        expect(onValueChange).not.toHaveBeenCalled();
    });

    it("renders standalone Radio with aria-checked", async () => {
        const onPress = vi.fn();
        await render(
            <Radio aria-label="Standalone" checked onPress={onPress} />,
        );
        const root = byTestId("pf-radio-root");
        expect(root.getAttribute("role")).toBe("radio");
        expect(root.getAttribute("aria-checked")).toBe("true");
        await userEvent.click(root);
        expect(onPress).toHaveBeenCalledTimes(1);
    });

    it("renders visible labels for items and selects when clicking the label", async () => {
        const onValueChange = vi.fn();
        await render(
            <RadioGroup
                aria-label="Size"
                defaultValue="s"
                onValueChange={onValueChange}
                items={[
                    { value: "s", label: "Small" },
                    { value: "m", label: "Medium" },
                    { value: "l", "aria-label": "Large" },
                ]}
            />,
        );
        const labels = [
            ...document.querySelectorAll(
                '[data-testid="pf-radio-group-label"]',
            ),
        ];
        expect(labels.map((el) => el.textContent)).toEqual(["Small", "Medium"]);
        await userEvent.click(labels[1]!);
        expect(onValueChange).toHaveBeenCalledWith({ value: "m" });
    });
});
