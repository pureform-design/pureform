import type { ReactNode } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";

import { PureformProvider } from "..";
import type { TestRegistry } from "../testing/registry";
import { presetRegistry } from "../testing/registry";
import { byTestId, mount } from "../testing/render";
import { TagsInput } from "./tags-input";

let registry: TestRegistry;

beforeAll(async () => {
    registry = await presetRegistry(["tagsInput", "inputChip", "ripple"]);
});

const render = (view: ReactNode) =>
    mount(
        <PureformProvider registry={registry} motion="reduce">
            {view}
        </PureformProvider>,
    );

describe("TagsInput", () => {
    it("adds tags via delimiter and removes them via chip remove button", async () => {
        const onValueChange = vi.fn();
        await render(
            <TagsInput
                label="Tags"
                defaultValue={["alpha"]}
                onValueChange={onValueChange}
            />,
        );
        const input = byTestId("pf-tags-input-input");
        await userEvent.click(input);
        await userEvent.type(input, "beta,");

        expect(onValueChange).toHaveBeenCalledWith({
            value: ["alpha", "beta"],
        });
        const removeButtons = [
            ...document.querySelectorAll(
                '[data-testid="pf-input-chip-remove"]',
            ),
        ];
        expect(removeButtons).toHaveLength(2);

        await userEvent.click(removeButtons[0]!);
        expect(onValueChange).toHaveBeenLastCalledWith({ value: ["beta"] });
    });

    it("enforces allowDuplicates=false and max limit", async () => {
        const onValueChange = vi.fn();
        await render(
            <TagsInput
                label="Tags"
                defaultValue={["one"]}
                max={2}
                allowDuplicates={false}
                onValueChange={onValueChange}
            />,
        );
        const input = byTestId("pf-tags-input-input");
        await userEvent.click(input);
        await userEvent.type(input, "one,");
        expect(onValueChange).not.toHaveBeenCalled();

        await userEvent.clear(input);
        await userEvent.type(input, "two,three,");

        expect(onValueChange).toHaveBeenCalledTimes(1);
        expect(onValueChange).toHaveBeenCalledWith({ value: ["one", "two"] });
    });

    it("supports controlled value", async () => {
        const onValueChange = vi.fn();
        await render(
            <TagsInput
                label="Tags"
                value={["fixed"]}
                onValueChange={onValueChange}
            />,
        );
        const input = byTestId("pf-tags-input-input");
        await userEvent.click(input);
        await userEvent.type(input, "next,");

        expect(onValueChange).toHaveBeenCalledWith({
            value: ["fixed", "next"],
        });
        const labels = [
            ...document.querySelectorAll('[data-testid="pf-input-chip-label"]'),
        ].map((el) => el.textContent);
        expect(labels).toEqual(["fixed"]);
    });
});
