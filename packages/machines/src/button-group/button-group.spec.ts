import { createService } from "@pureform/fsm-core";
import { describe, expect, it, vi } from "vitest";

import { createApi, machine } from "./index";

describe("button-group machine", () => {
    it("toggles single and multiple values and respects deselectable", () => {
        const onValueChange = vi.fn();
        const service = createService(machine, {
            props: {
                id: "bg",
                defaultValue: ["a"],
                deselectable: false,
                onValueChange,
            },
        });
        service.start();

        expect(createApi(service).value).toEqual(["a"]);
        createApi(service).toggleValue("a");
        expect(createApi(service).value).toEqual(["a"]);

        createApi(service).toggleValue("b");
        expect(createApi(service).value).toEqual(["b"]);
        expect(onValueChange).toHaveBeenLastCalledWith({ value: ["b"] });

        service.stop();

        const multi = createService(machine, {
            props: {
                id: "bg-multi",
                multiple: true,
            },
        });
        multi.start();
        createApi(multi).toggleValue("a");
        createApi(multi).toggleValue("b");
        expect(createApi(multi).value).toEqual(["a", "b"]);
        createApi(multi).toggleValue("a");
        expect(createApi(multi).value).toEqual(["b"]);
        multi.stop();
    });

    it("tracks item focus and exposes isWithinToolbar", () => {
        const service = createService(machine, {
            props: {
                id: "bg-toolbar",
                isWithinToolbar: true,
            },
        });
        service.start();

        expect(createApi(service).isWithinToolbar).toBe(true);
        createApi(service).focusItem("bold");
        expect(createApi(service).focusedValue).toBe("bold");
        expect(createApi(service).getItemState({ value: "bold" }).focused).toBe(
            true,
        );

        createApi(service).blurItem("bold");
        expect(createApi(service).focusedValue).toBeNull();
        expect(createApi(service).getItemState({ value: "bold" }).focused).toBe(
            false,
        );

        service.stop();
    });
});
