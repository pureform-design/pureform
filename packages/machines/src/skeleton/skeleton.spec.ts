// Pure headless unit tests for the skeleton state machine (zero DOM, zero Zag).

import { createTestMachine } from "@pureform/fsm-host/testing";
import { describe, expect, it, vi } from "vitest";

import * as skeleton from ".";

function setup(initialProps: Partial<skeleton.Props> = {}) {
    let currentProps = { ...initialProps };
    const { service } = createTestMachine(skeleton.machine, currentProps);
    return {
        service,
        setProps(next: Partial<skeleton.Props>) {
            currentProps = { ...currentProps, ...next };
            service.updateProps(currentProps);
        },
        stop() {
            service.stop();
        },
    };
}

describe("skeleton machine (headless)", () => {
    it("defaults to loading=true and transitions via setLoading / toggleLoading", () => {
        const onLoadingChange = vi.fn();
        const harness = setup({ id: "card", onLoadingChange });

        expect(harness.service.state.get()).toBe("loading");
        expect(skeleton.createApi(harness.service).loading).toBe(true);

        skeleton.createApi(harness.service).setLoading(false);
        expect(harness.service.state.get()).toBe("loaded");
        expect(skeleton.createApi(harness.service).loading).toBe(false);
        expect(onLoadingChange).toHaveBeenCalledWith({ loading: false });

        skeleton.createApi(harness.service).toggleLoading();
        expect(harness.service.state.get()).toBe("loading");
        expect(skeleton.createApi(harness.service).loading).toBe(true);
        expect(onLoadingChange).toHaveBeenLastCalledWith({ loading: true });

        harness.stop();
    });

    it("supports defaultLoading=false", () => {
        const harness = setup({ id: "card", defaultLoading: false });
        expect(harness.service.state.get()).toBe("loaded");
        expect(skeleton.createApi(harness.service).loading).toBe(false);
        harness.stop();
    });

    it("supports controlled loading prop", () => {
        const onLoadingChange = vi.fn();
        const harness = setup({
            id: "card",
            loading: true,
            onLoadingChange,
        });

        skeleton.createApi(harness.service).setLoading(false);
        expect(onLoadingChange).toHaveBeenCalledWith({ loading: false });
        expect(skeleton.createApi(harness.service).loading).toBe(true);

        harness.setProps({ loading: false });
        expect(harness.service.state.get()).toBe("loaded");
        expect(skeleton.createApi(harness.service).loading).toBe(false);
        harness.stop();
    });
});
