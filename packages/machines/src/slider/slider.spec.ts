import { createService } from "@pureform/fsm-core";
import { describe, expect, it, vi } from "vitest";

import * as slider from ".";

describe("slider machine", () => {
    it("initializes value, percents, and bounds", () => {
        const service = createService(slider.machine, {
            props: {
                id: "volume",
                defaultValue: [40],
            },
        });
        service.start();
        const api = slider.createApi(service);
        expect(api.value).toEqual([40]);
        expect(api.percents).toEqual([40]);
        expect(api.dragging).toBe(false);
        expect(api.focused).toBe(false);
        expect(api.focusedIndex).toBe(-1);
        service.stop();
    });

    it("increments, decrements, and jumps to Home/End", () => {
        const onValueChange =
            vi.fn<(details: slider.ValueChangeDetails) => void>();
        const onValueChangeEnd =
            vi.fn<(details: slider.ValueChangeDetails) => void>();
        const service = createService(slider.machine, {
            props: {
                id: "volume",
                defaultValue: [40],
                onValueChange,
                onValueChangeEnd,
            },
        });
        service.start();
        slider.createApi(service).focus(0);
        slider.createApi(service).increment(0);
        expect(slider.createApi(service).value).toEqual([41]);
        slider.createApi(service).decrement(0);
        expect(slider.createApi(service).value).toEqual([40]);
        service.send({ type: "END", index: 0 });
        expect(slider.createApi(service).value).toEqual([100]);
        service.send({ type: "HOME", index: 0 });
        expect(slider.createApi(service).value).toEqual([0]);
        expect(onValueChange).toHaveBeenLastCalledWith({ value: [0] });
        expect(onValueChangeEnd).toHaveBeenLastCalledWith({ value: [0] });
        service.stop();
    });

    it("keeps range thumbs apart including minStepsBetweenThumbs", () => {
        const service = createService(slider.machine, {
            props: {
                id: "range",
                defaultValue: [20, 60],
                step: 5,
                minStepsBetweenThumbs: 2,
            },
        });
        service.start();
        expect(slider.createApi(service).percents).toEqual([20, 60]);
        service.send({ type: "HOME", index: 1 });
        expect(slider.createApi(service).value).toEqual([20, 30]);
        service.send({ type: "END", index: 0 });
        expect(slider.createApi(service).value).toEqual([20, 30]);
        service.stop();
    });

    it("handles pointer drag picking the nearest thumb", () => {
        const onValueChangeEnd =
            vi.fn<(details: slider.ValueChangeDetails) => void>();
        const service = createService(slider.machine, {
            props: {
                id: "range",
                defaultValue: [20, 80],
                onValueChangeEnd,
            },
        });
        service.start();
        slider.createApi(service).startDrag(72);
        expect(slider.createApi(service).dragging).toBe(true);
        expect(slider.createApi(service).focusedIndex).toBe(1);
        expect(slider.createApi(service).value).toEqual([20, 72]);
        slider.createApi(service).moveDrag(65);
        expect(slider.createApi(service).value).toEqual([20, 65]);
        slider.createApi(service).endDrag();
        expect(slider.createApi(service).dragging).toBe(false);
        expect(onValueChangeEnd).toHaveBeenCalledWith({ value: [20, 65] });
        service.stop();
    });

    it("ignores interactions when readOnly, disabled, or fieldset-disabled", () => {
        const ro = createService(slider.machine, {
            props: {
                id: "ro",
                defaultValue: [40],
                readOnly: true,
            },
        });
        ro.start();
        slider.createApi(ro).increment(0);
        slider.createApi(ro).startDrag(80);
        expect(slider.createApi(ro).value).toEqual([40]);
        expect(slider.createApi(ro).dragging).toBe(false);
        ro.stop();

        const fs = createService(slider.machine, {
            props: {
                id: "fs",
                defaultValue: [40],
            },
        });
        fs.start();
        fs.send({ type: "FIELDSET.DISABLED_CHANGE", disabled: true });
        expect(slider.createApi(fs).disabled).toBe(true);
        slider.createApi(fs).startDrag(80);
        expect(slider.createApi(fs).dragging).toBe(false);
        fs.stop();
    });

    it("exits dragging when disabled mid-drag", () => {
        const service = createService(slider.machine, {
            props: { id: "s", defaultValue: [30] },
        });
        service.start();
        slider.createApi(service).startDrag(50);
        expect(slider.createApi(service).dragging).toBe(true);
        service.updateProps({ id: "s", defaultValue: [30], disabled: true });
        expect(slider.createApi(service).dragging).toBe(false);
        expect(slider.createApi(service).focusedIndex).toBe(-1);
        service.stop();
    });
});
