import { createTestMachine } from "@pureform/fsm-core/testing";
import { describe, expect, it, vi } from "vitest";

import { connect, machine, parse } from ".";

describe("color-picker machine", () => {
    it("parses and formats hex, rgba, hsla, and hsba colors", () => {
        const purple = parse("#6750a4");
        expect(purple.toString("hex")).toBe("#6750a4");
        expect(purple.getChannelValue("alpha")).toBe(1);

        const semi = parse("#6750a480");
        expect(semi.getChannelValue("alpha")).toBeCloseTo(0.5, 2);
        expect(semi.toString("hexa")).toBe("#6750a480");

        const rgb = parse("rgb(255, 0, 0)");
        expect(rgb.toString("hex")).toBe("#ff0000");
        expect(rgb.getChannelValue("hue")).toBe(0);
        expect(rgb.getChannelValue("saturation")).toBe(100);
        expect(rgb.getChannelValue("brightness")).toBe(100);
    });

    it("updates channels, drags area, and fires onValueChangeEnd on settle", () => {
        const onValueChange = vi.fn();
        const onValueChangeEnd = vi.fn();
        const t = createTestMachine(machine, {
            id: "cp",
            defaultValue: parse("#ff0000"),
            onValueChange,
            onValueChangeEnd,
        });

        t.service.send({
            type: "AREA.SET",
            xChannel: "saturation",
            yChannel: "brightness",
            x: 0.5,
            y: 0.5,
            dragging: true,
        });
        expect(connect(t.service).dragging).toBe(true);
        expect(onValueChange).toHaveBeenCalledTimes(1);
        expect(onValueChangeEnd).not.toHaveBeenCalled();

        t.service.send({ type: "AREA.DRAG_END" });
        expect(connect(t.service).dragging).toBe(false);
        expect(onValueChangeEnd).toHaveBeenCalledTimes(1);

        connect(t.service).setChannelValue("hue", 120);
        expect(connect(t.service).getChannelValue("hue")).toBe(120);
        expect(onValueChangeEnd).toHaveBeenCalledTimes(2);

        t.service.stop();
    });
});
