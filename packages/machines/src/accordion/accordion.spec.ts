import { createService } from "@pureform/fsm-core";
import { describe, expect, it, vi } from "vitest";

import { createApi, machine } from ".";

describe("accordion machine", () => {
    it("toggles single item with collapsible=true and blocks collapse when collapsible=false", () => {
        const onValueChange = vi.fn();
        const service = createService(machine, {
            props: {
                id: "acc",
                collapsible: true,
                onValueChange,
            },
        });
        service.start();

        service.send({ type: "TRIGGER.CLICK", value: "a" });
        expect(createApi(service).value).toEqual(["a"]);
        expect(createApi(service).getItemState({ value: "a" }).expanded).toBe(
            true,
        );

        service.send({ type: "TRIGGER.CLICK", value: "a" });
        expect(createApi(service).value).toEqual([]);
        service.stop();

        const sticky = createService(machine, {
            props: {
                id: "acc-sticky",
                defaultValue: ["a"],
                collapsible: false,
            },
        });
        sticky.start();
        sticky.send({ type: "TRIGGER.CLICK", value: "a" });
        expect(createApi(sticky).value).toEqual(["a"]);
        sticky.send({ type: "TRIGGER.CLICK", value: "b" });
        expect(createApi(sticky).value).toEqual(["b"]);
        sticky.stop();
    });

    it("supports multiple expansion and disabled guard", () => {
        const service = createService(machine, {
            props: {
                id: "acc-multi",
                multiple: true,
            },
        });
        service.start();
        service.send({ type: "TRIGGER.CLICK", value: "a" });
        service.send({ type: "TRIGGER.CLICK", value: "b" });
        expect(createApi(service).value).toEqual(["a", "b"]);
        service.send({ type: "TRIGGER.CLICK", value: "a" });
        expect(createApi(service).value).toEqual(["b"]);
        service.stop();

        const disabled = createService(machine, {
            props: {
                id: "acc-disabled",
                disabled: true,
            },
        });
        disabled.start();
        disabled.send({ type: "TRIGGER.CLICK", value: "a" });
        expect(createApi(disabled).value).toEqual([]);
        disabled.stop();
    });

    it("transitions between idle and focused FSM states on trigger focus and blur", () => {
        const service = createService(machine, {
            props: { id: "acc-focus" },
        });
        service.start();

        expect(service.state.get()).toBe("idle");
        expect(createApi(service).focused).toBe(false);

        service.send({ type: "TRIGGER.FOCUS", value: "a" });
        expect(service.state.get()).toBe("focused");
        expect(createApi(service).focused).toBe(true);
        expect(createApi(service).focusedValue).toBe("a");

        service.send({ type: "TRIGGER.BLUR" });
        expect(service.state.get()).toBe("idle");
        expect(createApi(service).focused).toBe(false);
        expect(createApi(service).focusedValue).toBeNull();

        service.stop();
    });
});
