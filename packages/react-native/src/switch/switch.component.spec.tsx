import type { ReactNode } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";

import { PureformProvider } from "..";
import type { TestRegistry } from "../testing/registry";
import { presetRegistry } from "../testing/registry";
import { mount } from "../testing/render";
import { Switch } from "./switch";

let registry: TestRegistry;

beforeAll(async () => {
    registry = await presetRegistry(["switchControl", "ripple"]);
});

const render = (view: ReactNode) =>
    mount(
        <PureformProvider registry={registry} motion="reduce">
            {view}
        </PureformProvider>,
    );

describe("Switch", () => {
    it("toggles uncontrolled checked state on press and fires onCheckedChange", async () => {
        const onCheckedChange = vi.fn();
        await render(
            <Switch
                aria-label="Notifications"
                onCheckedChange={onCheckedChange}
            />,
        );
        const root = document.querySelector<HTMLElement>('[role="switch"]')!;
        expect(root.getAttribute("role")).toBe("switch");
        expect(root.getAttribute("aria-checked")).toBe("false");

        await userEvent.click(root);
        expect(root.getAttribute("aria-checked")).toBe("true");
        expect(onCheckedChange).toHaveBeenCalledWith({ checked: true });

        await userEvent.click(root);
        expect(root.getAttribute("aria-checked")).toBe("false");
        expect(onCheckedChange).toHaveBeenCalledWith({ checked: false });
    });

    it("respects defaultChecked and controlled checked", async () => {
        const onCheckedChange = vi.fn();
        await render(
            <Switch
                aria-label="Controlled"
                checked={false}
                onCheckedChange={onCheckedChange}
            />,
        );
        const root = document.querySelector<HTMLElement>('[role="switch"]')!;
        await userEvent.click(root);
        expect(onCheckedChange).toHaveBeenCalledWith({ checked: true });
        expect(root.getAttribute("aria-checked")).toBe("false");
    });

    it("does not toggle when disabled", async () => {
        const onCheckedChange = vi.fn();
        await render(
            <Switch
                aria-label="Disabled"
                defaultChecked
                disabled
                onCheckedChange={onCheckedChange}
            />,
        );
        const root = document.querySelector<HTMLElement>('[role="switch"]')!;
        expect(root.getAttribute("aria-checked")).toBe("true");
        expect(root.getAttribute("aria-disabled")).toBe("true");
        await userEvent.click(root, { force: true });
        expect(onCheckedChange).not.toHaveBeenCalled();
        expect(root.getAttribute("aria-checked")).toBe("true");
    });
});
