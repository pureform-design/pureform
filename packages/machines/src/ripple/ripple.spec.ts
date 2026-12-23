// Pure headless unit tests for the ripple state machine (zero DOM, zero Zag).

import { createTestMachine } from "@pureform/fsm-host/testing";
import { describe, expect, it } from "vitest";

import * as ripple from ".";

function setup(initialProps: Partial<ripple.Props> = {}) {
    let currentProps = { ...initialProps };
    const { service } = createTestMachine(ripple.machine, currentProps);
    return {
        service,
        setProps(next: Partial<ripple.Props>) {
            currentProps = { ...currentProps, ...next };
            service.updateProps(currentProps);
        },
        stop() {
            service.stop();
        },
    };
}

describe("ripple machine (headless)", () => {
    it("defaults to ink-well variant and active state", () => {
        const harness = setup({ id: "save" });
        const api = ripple.createApi(harness.service);
        expect(api.layerId).toBe("ripple:save:layer");
        expect(api.variant).toBe("ink-well");
        expect(api.active).toBe(true);
        expect(api.disabled).toBe(false);
        expect(api.centered).toBe(false);
        harness.stop();
    });

    it("becomes inactive when disabled or reducedMotion is true", () => {
        const harness = setup({ id: "save", disabled: true });
        expect(ripple.createApi(harness.service).active).toBe(false);

        harness.setProps({ disabled: false, reducedMotion: true });
        expect(ripple.createApi(harness.service).active).toBe(false);

        harness.setProps({ reducedMotion: false });
        expect(ripple.createApi(harness.service).active).toBe(true);
        harness.stop();
    });

    it("reflects updated variant, ids, and options dynamically", () => {
        const harness = setup({
            id: "save",
            ids: { layer: "custom-layer" },
            centered: true,
            rippleClass: "ink",
            allowPropagation: true,
        });
        expect(ripple.createApi(harness.service).layerId).toBe("custom-layer");
        expect(ripple.createApi(harness.service).centered).toBe(true);
        expect(ripple.createApi(harness.service).rippleClass).toBe("ink");
        expect(ripple.createApi(harness.service).allowPropagation).toBe(true);

        harness.setProps({ variant: "ink-sparkle" });
        expect(ripple.createApi(harness.service).variant).toBe("ink-sparkle");
        harness.stop();
    });
});
