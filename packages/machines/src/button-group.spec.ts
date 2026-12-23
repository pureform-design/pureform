import { createService } from "@pureform/fsm-core";
import { describe, expect, it, vi } from "vitest";

import * as buttonGroup from "./button-group";

describe("buttonGroup machine", () => {
    it("toggles single selection and respects deselectable", () => {
        const onValueChange = vi.fn();
        const service = createService(buttonGroup.machine, {
            props: {
                id: "view",
                defaultValue: ["week"],
                onValueChange,
            },
        });
        service.start();

        let api = buttonGroup.createApi(service);
        expect(api.getItemState({ value: "day" }).pressed).toBe(false);
        expect(api.getItemState({ value: "week" }).pressed).toBe(true);

        api.toggleValue("day");
        api = buttonGroup.createApi(service);
        expect(api.value).toEqual(["day"]);
        expect(onValueChange).toHaveBeenLastCalledWith({ value: ["day"] });

        // Deselectable by default
        api.toggleValue("day");
        api = buttonGroup.createApi(service);
        expect(api.value).toEqual([]);

        // Non-deselectable keeps the active item
        service.updateProps({ id: "view", deselectable: false, onValueChange });
        api = buttonGroup.createApi(service);
        api.toggleValue("week");
        api = buttonGroup.createApi(service);
        expect(api.value).toEqual(["week"]);
        api.toggleValue("week");
        api = buttonGroup.createApi(service);
        expect(api.value).toEqual(["week"]);

        service.stop();
    });

    it("presses several items at once in multiple mode", () => {
        const service = createService(buttonGroup.machine, {
            props: {
                id: "view",
                multiple: true,
            },
        });
        service.start();

        const api = buttonGroup.createApi(service);
        api.toggleValue("day");
        api.toggleValue("week");
        api.toggleValue("month");

        const next = buttonGroup.createApi(service);
        expect(next.value).toEqual(["day", "week", "month"]);
        expect(next.getItemState({ value: "day" }).pressed).toBe(true);
        expect(next.getItemState({ value: "week" }).pressed).toBe(true);
        expect(next.getItemState({ value: "month" }).pressed).toBe(true);

        next.toggleValue("week");
        expect(buttonGroup.createApi(service).value).toEqual(["day", "month"]);

        service.stop();
    });

    it("applies deselectable only to single selection", () => {
        const service = createService(buttonGroup.machine, {
            props: {
                id: "view",
                multiple: true,
                deselectable: false,
                defaultValue: ["day"],
            },
        });
        service.start();

        buttonGroup.createApi(service).toggleValue("day");
        expect(buttonGroup.createApi(service).value).toEqual([]);

        service.stop();
    });

    it("ignores toggles when group or item is disabled", () => {
        const service = createService(buttonGroup.machine, {
            props: {
                id: "view",
                defaultValue: ["day"],
            },
        });
        service.start();

        buttonGroup.createApi(service).toggleValue("week", true);
        expect(buttonGroup.createApi(service).value).toEqual(["day"]);

        service.updateProps({ id: "view", disabled: true });
        buttonGroup.createApi(service).toggleValue("week");
        expect(buttonGroup.createApi(service).value).toEqual(["day"]);

        service.stop();
    });
});
