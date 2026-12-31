import { createService } from "@pureform/fsm-core";
import { describe, expect, it, vi } from "vitest";

import { createApi, machine } from ".";

describe("tabs machine", () => {
    it("selects tabs on click and supports automatic vs manual activation on focus", () => {
        const onValueChange = vi.fn();
        const service = createService(machine, {
            props: {
                id: "tabs",
                defaultValue: "a",
                activationMode: "automatic",
                onValueChange,
            },
        });
        service.start();

        expect(createApi(service).value).toBe("a");
        service.send({ type: "TAB.FOCUS", value: "b" });
        expect(createApi(service).value).toBe("b");
        expect(createApi(service).focusedValue).toBe("b");
        expect(onValueChange).toHaveBeenCalledWith({ value: "b" });

        service.stop();

        const manual = createService(machine, {
            props: {
                id: "tabs-manual",
                defaultValue: "a",
                activationMode: "manual",
            },
        });
        manual.start();
        manual.send({ type: "TAB.FOCUS", value: "b" });
        expect(createApi(manual).focusedValue).toBe("b");
        expect(createApi(manual).value).toBe("a");
        manual.send({ type: "TAB.CLICK", value: "b" });
        expect(createApi(manual).value).toBe("b");
        manual.stop();
    });

    it("supports deselectable mode and clearValue", () => {
        const service = createService(machine, {
            props: {
                id: "tabs-deselect",
                defaultValue: "a",
                deselectable: true,
            },
        });
        service.start();
        service.send({ type: "TAB.CLICK", value: "a" });
        expect(createApi(service).value).toBeNull();
        createApi(service).setValue("b");
        expect(createApi(service).value).toBe("b");
        createApi(service).clearValue();
        expect(createApi(service).value).toBeNull();
        service.stop();
    });

    it("transitions between idle and focused states and exposes composite/focus API", () => {
        const service = createService(machine, {
            props: {
                id: "tabs-focus",
                defaultValue: "a",
                composite: false,
                translations: { listLabel: "Sections" },
            },
        });
        service.start();

        expect(service.state.get()).toBe("idle");
        expect(createApi(service).focused).toBe(false);
        expect(createApi(service).composite).toBe(false);

        createApi(service).focus();
        expect(service.state.get()).toBe("focused");
        expect(createApi(service).focused).toBe(true);
        expect(createApi(service).focusedValue).toBe("a");

        service.send({ type: "TAB.BLUR" });
        expect(service.state.get()).toBe("idle");
        expect(createApi(service).focused).toBe(false);
        expect(createApi(service).focusedValue).toBeNull();

        service.stop();
    });
});
