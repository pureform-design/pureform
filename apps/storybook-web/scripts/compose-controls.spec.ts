import { describe, expect, it } from "vitest";

import { composeStories } from "../src/renderers/compose";

describe("composeStories controls filtering", () => {
    it("sets parameters.controls.include to only active argTypes", () => {
        const stories = composeStories({
            component: "Dialog",
            renderers: {},
            shared: [{ args: { disabled: false } }],
            hooks: [],
            args: {},
            argTypes: {
                role: { control: "radio", options: ["dialog", "alertdialog"] },
                scrollable: { control: "boolean" },
                disabled: { control: false },
                hidden: { control: "text", table: { disable: true } },
            },
        });
        expect(stories.meta.parameters.controls).toEqual({
            include: ["role", "scrollable"],
        });
    });

    it("passes an empty include list when a component has no editable controls", () => {
        const stories = composeStories({
            component: "Scrim",
            renderers: {},
            shared: [{ args: { disabled: false } }],
            hooks: [],
            args: {},
            argTypes: {},
        });
        expect(stories.meta.parameters.controls).toEqual({ include: [] });
    });

    it("preserves explicit component controls parameter overrides", () => {
        const stories = composeStories({
            component: "Dialog",
            renderers: {},
            shared: [],
            hooks: [],
            args: {},
            argTypes: {
                role: { control: "radio", options: ["dialog", "alertdialog"] },
            },
            parameters: {
                controls: { sort: "alpha" },
            },
        });
        expect(stories.meta.parameters.controls).toEqual({
            include: ["role"],
            sort: "alpha",
        });
    });
});
