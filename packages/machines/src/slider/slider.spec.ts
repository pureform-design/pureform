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

    it("handles scientific-notation steps including extreme exponents without NaN", () => {
        const s1 = createService(slider.machine, {
            props: {
                id: "sci-1",
                min: 0,
                max: 1e-6,
                step: 1e-7,
                defaultValue: [0],
            },
        });
        s1.start();
        slider.createApi(s1).increment(0);
        expect(slider.createApi(s1).value).toEqual([1e-7]);
        s1.stop();

        const s2 = createService(slider.machine, {
            props: {
                id: "sci-2",
                min: 0,
                max: 1e-308,
                step: 1e-309,
                defaultValue: [0],
            },
        });
        s2.start();
        expect(Number.isNaN(slider.createApi(s2).value[0])).toBe(false);
        s2.stop();
    });

    it("supports setThumbPercent and thumbCollisionBehavior: push and swap", () => {
        // setThumbPercent
        const sPct = createService(slider.machine, {
            props: {
                id: "pct",
                min: 0,
                max: 200,
                step: 10,
                defaultValue: [0],
            },
        });
        sPct.start();
        slider.createApi(sPct).setThumbPercent(0, 25);
        expect(slider.createApi(sPct).value).toEqual([50]);
        sPct.stop();

        // push collision behavior
        const sPush = createService(slider.machine, {
            props: {
                id: "push",
                min: 0,
                max: 100,
                step: 1,
                minStepsBetweenThumbs: 10,
                thumbCollisionBehavior: "push",
                defaultValue: [20, 40, 60],
            },
        });
        sPush.start();
        slider.createApi(sPush).setThumbValue(0, 50);
        expect(slider.createApi(sPush).value).toEqual([50, 60, 70]);
        // Respects max bound when pushing
        slider.createApi(sPush).setThumbValue(0, 95);
        expect(slider.createApi(sPush).value).toEqual([80, 90, 100]);
        // Pushing left
        slider.createApi(sPush).setThumbValue(2, 50);
        expect(slider.createApi(sPush).value).toEqual([30, 40, 50]);
        sPush.stop();

        // swap collision behavior
        const sSwap = createService(slider.machine, {
            props: {
                id: "swap",
                min: 0,
                max: 100,
                step: 1,
                thumbCollisionBehavior: "swap",
                defaultValue: [20, 60],
            },
        });
        sSwap.start();
        slider.createApi(sSwap).startDrag(20, 0);
        expect(slider.createApi(sSwap).focusedIndex).toBe(0);
        slider.createApi(sSwap).moveDrag(75);
        expect(slider.createApi(sSwap).value).toEqual([60, 75]);
        expect(slider.createApi(sSwap).focusedIndex).toBe(1);
        slider.createApi(sSwap).moveDrag(10);
        expect(slider.createApi(sSwap).value).toEqual([10, 60]);
        expect(slider.createApi(sSwap).focusedIndex).toBe(0);
        slider.createApi(sSwap).endDrag();
        sSwap.stop();
    });
});
